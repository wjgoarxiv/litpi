// Each `lit` word in the real pi and oh-my-pi, against a local stand-in model that reads the file it is told to read.
// usage: node scripts/qa-routes.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Each run gets a new HOME under the scratch folder; no key, account or network is used.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from '../lib/routes.mjs';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-routes.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', flags: ['--yolo', '--no-title', '--no-lsp'] },
};
const PLAN = '# A plan\n\n- [ ] 1. Do nothing\n';

/** Answers the first request of a turn with a read of the skill the newest messages name, and the next with plain text. */
async function standIn() {
  const turns = [];
  let known = 0;
  let asked = 0;
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      asked += 1;
      const messages = JSON.parse(body).messages.filter(({ role }) => role !== 'system' && role !== 'developer');
      const news = JSON.stringify(messages.slice(known));
      known = messages.length;
      const reads = messages.at(-1).role !== 'tool';
      const path = reads ? /Read (\/[^" ]+\/SKILL\.md)/u.exec(news)?.[1] : null;
      if (reads) turns.push({ news, path, loaded: '' });
      else turns.at(-1).loaded += news;
      const delta = path
        ? { role: 'assistant', tool_calls: [{ index: 0, id: `call_${asked}`, type: 'function', function: { name: 'read', arguments: JSON.stringify({ path }) } }] }
        : { role: 'assistant', content: `Turn ${asked} is over.` };
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: path ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close(), turns };
}

async function play(name) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `routes-${name}-`));
  const [home, cwd] = ['home', 'work'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(cwd, 'plans', 'work.md'), PLAN);
  const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: agent };
  const model = await standIn();
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 1000000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(agent, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  const child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', 'local/stand-in', '-e', ENTRY], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise((done) => { child.on('close', done); });
  let live = '';
  let last = Date.now();
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; last = Date.now(); });
  /** Types a line and gives back what the model saw of it, or null when it was not asked. */
  const type = async (message) => {
    const before = model.turns.length;
    child.stdin.write(`${JSON.stringify({ type: 'prompt', message })}\n`);
    for (const end = Date.now() + 15000; Date.now() < end;) {
      await new Promise((done) => { setTimeout(done, 50); });
      if (model.turns.length > before && Date.now() - last > 400) break;
    }
    return model.turns[before] ?? null;
  };
  const wrong = [];
  // The plain prompts come first: nothing was loaded yet. The plan is started near the end, because it stays open; only `lit now` comes after it.
  const plain = [await type('rename the review column to comment'), await type('what is in this folder?')];
  const hint = await type('why does the login test fail on the build server?');
  for (const { skill, words } of [...ROUTES].reverse()) {
    const turn = await type(`lit ${words[0]}${['litpi-start-work', 'litpi-now'].includes(skill) ? '' : ' the thing'}`);
    if (!turn?.path?.includes(`/${skill}/`) || !turn.loaded.includes(`name: ${skill}`)) wrong.push(`${words[0]} -> ${turn?.path ?? 'nothing'}`);
  }
  child.stdin.end();
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  await closed;
  clearTimeout(timer);
  model.close();
  writeFileSync(join(root, 'output.txt'), live);
  writeFileSync(join(root, 'turns.json'), JSON.stringify(model.turns, null, 1));
  const checks = [
    [`${ROUTES.length} words each load their skill`, wrong.length === 0, wrong.join('; ')],
    ['a plain prompt gets nothing from LitPi', plain.every((turn) => turn && !turn.news.includes('LitPi:')), ''],
    ['a fitting prompt names one', hint && !hint.path && hint.news.includes('/litpi-debug/SKILL.md may fit'), ''],
  ];
  return [...checks.map(([label, ok, detail]) => `${ok ? 'PASS' : 'FAIL'} | ${name} | ${label}${detail ? ` | ${detail}` : ''}`), `  all output in ${root}`];
}

mkdirSync(scratch, { recursive: true });
const lines = (await Promise.all(Object.keys(PROGRAMS).map((name) => play(name)))).flat();
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
