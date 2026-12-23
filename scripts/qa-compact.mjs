// Two compactions in the real pi and oh-my-pi, one in the middle of a turn and one the user asks for, against a local
// stand-in model: does the request after each one name the plan's current row?
// usage: node scripts/qa-compact.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Each run gets a new HOME under the scratch folder; no key, account or network is used.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-compact.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', settings: 'settings.json', flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', settings: 'config.yml', flags: ['--yolo', '--no-title', '--no-lsp'] },
};
const plan = (second) => `# A plan\n\n- [x] 1. First\n- [${second}] 2. Second\n- [ ] 3. Third\n`;
const WINDOW = 128000;
// Much longer than the summary, or oh-my-pi finds that a compaction is no use and skips it; numbered, because oh-my-pi cuts off a reply that repeats itself.
const NOTES = Array.from({ length: 600 }, (_, at) => `Step ${at + 1} went as planned.`).join(' ');

/** Answers the second request of the agent with a command and a nearly full context, and every other one with text. */
async function standIn() {
  // What the agent sent, without the program's own requests for a summary: those offer no tools, or ask for a handoff document.
  const agent = [];
  const all = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      const { messages, tools } = JSON.parse(body);
      const text = JSON.stringify(messages);
      all.push({ tools: tools?.length ?? 0, messages });
      const own = !tools?.length || JSON.stringify(messages.at(-1)).includes('Write a handoff document');
      if (!own) agent.push(text);
      const act = !own && agent.length === 2;
      const delta = act
        ? { role: 'assistant', tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'bash', arguments: JSON.stringify({ command: 'cp ../half.md plans/a.md' }) } }] }
        : { role: 'assistant', content: tools?.length > 0 ? `Reply ${all.length}. ${NOTES}` : `Summary ${all.length}: the plan is being worked on.` };
      const used = act ? WINDOW - 1000 : 3000;
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: act ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: used, completion_tokens: 100, total_tokens: used + 100 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close(), agent, all };
}

async function play(name) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `compact-${name}-`));
  const [home, cwd] = ['home', 'work'].map((part) => join(root, part));
  const folder = join(home, program.home, 'agent');
  for (const path of [join(cwd, 'plans'), folder]) mkdirSync(path, { recursive: true });
  writeFileSync(join(cwd, 'plans', 'a.md'), plan(' '));
  writeFileSync(join(root, 'half.md'), plan('x'));
  const model = await standIn();
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: WINDOW, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(folder, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  writeFileSync(join(folder, program.settings), JSON.stringify({ compaction: { keepRecentTokens: 1 } }));
  const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: folder };
  const child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', 'local/stand-in', '-e', ENTRY], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise((done) => { child.on('close', done); });
  let live = '';
  let last = Date.now();
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; last = Date.now(); });
  /** Sends one message, then waits for `check` and a quiet moment. */
  const send = async (message, check) => {
    child.stdin.write(`${JSON.stringify(message)}\n`);
    for (const end = Date.now() + 25000; Date.now() < end;) {
      await new Promise((done) => { setTimeout(done, 100); });
      if (check() && Date.now() - last > 1200) return true;
    }
    return false;
  };
  const checks = [];
  const see = (label, ok, detail = '') => checks.push([label, Boolean(ok), detail]);
  const summaries = () => model.all.filter((request) => request.tools === 0).length;

  await send({ type: 'prompt', message: 'hello' }, () => model.agent.length >= 1);
  await send({ type: 'prompt', message: 'lit start work' }, () => model.agent.length >= 3);
  see('the first compaction happened inside the turn', summaries() >= 1 && model.agent[2] && !model.agent[2].includes('"hello"'), `${summaries()} summary, ${model.agent.length} agent requests`);
  see('the next request names the current row', /was shortened[^"]*is running[^"]*Current row: 3\. Third/u.test(model.agent[2] ?? ''));

  writeFileSync(join(cwd, 'HANDOFF.md'), 'a damaged note');
  see('the user’s compaction worked', await send({ id: 'compact', type: 'compact' }, () => /"command":"compact"[^\n]*"success":true|"success":true[^\n]*"command":"compact"/u.test(live)));
  see('a damaged note is ignored with one line', live.split('HANDOFF.md was ignored').length === 2, `${live.split('HANDOFF.md was ignored').length - 1} lines`);
  const before = model.agent.length;
  await send({ type: 'prompt', message: 'what now' }, () => model.agent.length > before);
  see('the next turn names the current row', /was shortened[^"]*Current row: 3\. Third/u.test(model.agent[before] ?? '') && !model.agent[before].includes('"hello"'));

  child.stdin.end();
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  await closed;
  clearTimeout(timer);
  model.close();
  writeFileSync(join(root, 'output.txt'), live);
  writeFileSync(join(root, 'requests.json'), JSON.stringify(model.all, null, 1));
  return [...checks.map(([label, ok, detail]) => `${ok ? 'PASS' : 'FAIL'} | ${name} | ${label}${detail ? ` | ${detail}` : ''}`), `  all output in ${root}`];
}

mkdirSync(scratch, { recursive: true });
const lines = (await Promise.all(Object.keys(PROGRAMS).map((name) => play(name)))).flat();
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
