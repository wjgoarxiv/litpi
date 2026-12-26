// `lit now` and the plain questions in the real pi and oh-my-pi, against a local stand-in model: which view the model is
// told to give in a fresh session, after work, while it works, with a plan, and in a session that was opened again.
// usage: node scripts/qa-now.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Each run gets a new HOME under the scratch folder; no key, account or network is used.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-now.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', flags: ['--yolo', '--no-title', '--no-lsp'] },
};
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const count = (text, part) => text.split(part).length - 1;

/** Answers every request with plain text, and one that says "take long" only after three seconds. */
async function standIn() {
  const news = []; // what each request brought that the one before it did not have
  let known = 0;
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', async () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      const messages = JSON.parse(body).messages.filter(({ role }) => role !== 'system' && role !== 'developer');
      const text = JSON.stringify(messages.slice(known));
      known = messages.length;
      news.push(text);
      if (text.includes('take long')) await pause(3000);
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      send({ index: 0, delta: { role: 'assistant', content: `Answer ${news.length}.` }, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: 'stop' }, { usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close(), news, forget: () => { known = 0; } };
}

async function play(name) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `now-${name}-`));
  const [home, cwd] = ['home', 'work'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: agent };
  const model = await standIn();
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 1000000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(agent, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  let output = '';
  const open = (...more) => {
    const child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', 'local/stand-in', '-e', ENTRY, ...more], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    const closed = new Promise((done) => { child.on('close', done); });
    let last = Date.now();
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output += data; last = Date.now(); });
    const write = (message, extra) => child.stdin.write(`${JSON.stringify({ type: 'prompt', message, ...extra })}\n`);
    return {
      write,
      /** Types a line and gives back all the model was newly sent until the program rests. */
      async type(message, extra) {
        const before = model.news.length;
        write(message, extra);
        for (const end = Date.now() + 20000; Date.now() < end;) {
          await pause(50);
          if (model.news.length > before && Date.now() - last > 700) break;
        }
        return model.news.slice(before).join('\n');
      },
      async close() {
        child.stdin.end();
        const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
        await closed;
        clearTimeout(timer);
        model.forget();
      },
    };
  };
  const checks = [];
  const check = (label, text, ...wanted) => { checks.push([label, wanted.every((part) => (typeof part === 'function' ? part(text) : text.includes(part))), text]); };
  const once = (text) => count(text, 'LitPi: where things stand.') === 1;
  const noTask = (text) => !text.includes('litpi-loop/SKILL.md');

  let session = open();
  check('fresh, empty folder: lit now', await session.type('lit now'), 'done nothing yet', 'no open plan', once, noTask);
  for (const word of ['lit adhd', 'lit 어디까지']) check(`fresh, empty folder: ${word}`, await session.type(word), 'done nothing yet', 'no open plan', once, noTask);
  writeFileSync(join(cwd, 'plans', 'a.md'), '# A\n\n- [x] 1. First\n- [ ] 2. Second\n');
  writeFileSync(join(cwd, 'HANDOFF.md'), '# Note\n\n## Next\nFinish it\n');
  check('fresh, with a plan and a note: a plain question', await session.type('현재 상황은?'), 'done nothing yet', '1 of 2 rows done', 'HANDOFF.md, written', once);
  for (const word of ['lit adhd 자세히', 'lit now 자세히']) check(`fresh: ${word}`, await session.type(word), 'references/detail.md', 'plans/a.md: 1 of 2', 'HANDOFF.md, written', once, noTask);
  check('an ordinary prompt gets no view', await session.type('say hello'), 'say hello', (text) => !once(text));
  check('after work: lit now', await session.type('lit now'), 'litpi-now/SKILL.md', once, noTask);
  for (const word of ['lit adhd', 'lit 어디까지']) check(`after work: ${word}`, await session.type(word), 'litpi-now/SKILL.md', once, noTask);
  for (const word of ['lit adhd 자세히', 'lit now 자세히']) check(`after work: ${word}`, await session.type(word), 'references/detail.md', 'plans/a.md: 1 of 2', once, noTask);
  for (const word of ['lit recap', 'lit now fix the login bug']) check(`after work: ${word} is a task`, await session.type(word), 'litpi-loop/SKILL.md', (text) => !once(text));
  check('after work: a plain question', await session.type('내가 뭐하면 돼?'), 'litpi-now/SKILL.md', once);
  session.write('take long over this');
  await pause(1200);
  check('while it works: lit now', await session.type('lit now', { streamingBehavior: 'steer' }), 'litpi-now/SKILL.md', once, noTask);
  check('while it works, the next question', await session.type('what\'s next?'), 'litpi-now/SKILL.md', once);
  // The stand-in ticks nothing, so LitPi reminds it once and then pauses the plan.
  await session.type('lit start work');
  check('with a paused plan: lit now', await session.type('lit now'), 'plans/a.md is paused: 1 of 2 rows done', once);
  await session.close();
  session = open('--continue');
  // The whole conversation is sent anew here; what counts is what follows the question.
  check('opened again: a plain question', (await session.type('current status?')).split('current status?').at(-1), 'litpi-now/SKILL.md', 'is paused', once);
  await session.close();
  session = open();
  check('a new session beside it: lit now', await session.type('lit now'), 'done nothing yet', 'goes on with plans/a.md here', once);
  await session.close();
  model.close();
  writeFileSync(join(root, 'output.txt'), output);
  writeFileSync(join(root, 'news.json'), JSON.stringify(model.news, null, 1));
  return [...checks.map(([label, ok, text]) => `${ok ? 'PASS' : 'FAIL'} | ${name} | ${label}${ok ? '' : ` | ${text.slice(-1500)}`}`), `  all output in ${root}`];
}

mkdirSync(scratch, { recursive: true });
const lines = [];
for (const name of Object.keys(PROGRAMS)) lines.push(...await play(name));
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
