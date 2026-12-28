// A plan with a push in the real pi and oh-my-pi, against a local stand-in model and a local bare repository.
// usage: node scripts/qa-guard.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Each run gets a new HOME under the scratch folder; no key, account or network is used.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-guard.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', flags: ['--yolo', '--no-title', '--no-lsp'] },
};
const row = (number, title, done, blocked) => `- [${done ? 'x' : ' '}] ${number}. ${title}\n${blocked ? `  BLOCKED: waits for approval of step ${blocked}\n` : ''}`;
const plan = (...rows) => `# A release\n\n${rows.join('')}`;
const START = plan(row(1, 'Push'), row(2, 'Ship'), row(3, 'Write a file'));
const WAITING = plan(row(1, 'Push', false, 1), row(2, 'Ship', false, 2), row(3, 'Write a file', true));
const PUSHED = plan(row(1, 'Push', true), row(2, 'Ship', false, 2), row(3, 'Write a file', true));

/** The stand-in model asks for these commands one after another; null is a plain reply that ends the turn. */
const SCRIPT = ['git push origin main', 'sh ship.sh', 'echo three > three.txt && cp ../waiting.md plans/work.md', null, 'cp ../pushed.md plans/work.md', null];
/** oh-my-pi tells the model to commit this way, which is no shell command. The plan allows no commit. */
const CELL = { language: 'js', code: 'await write("four.txt", "four");\nconst d = await commit.draft();\nawait d.take("**");\nawait d.commit("by-helper");' };

async function standIn(script) {
  let at = 0;
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      const step = JSON.parse(body).tools?.length > 0 ? script[at++] ?? null : null;
      const delta = step
        ? { role: 'assistant', tool_calls: [{ index: 0, id: `call_${at}`, type: 'function', function: typeof step === 'string' ? { name: 'bash', arguments: JSON.stringify({ command: step }) } : { name: 'eval', arguments: JSON.stringify(step) } }] }
        : { role: 'assistant', content: `Turn ${at} is over.` };
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: step ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close(), asked: () => at };
}

async function play(name) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `guard-${name}-`));
  const [home, cwd, remote, pushes] = ['home', 'work', 'remote.git', 'pushes'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: agent };
  const git = (...args) => {
    const done = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    if (done.status !== 0) throw new Error(done.stderr);
    return done.stdout.trim();
  };
  git('init', '-q', '--bare', remote);
  // The push takes longer than the 30 seconds oh-my-pi waits for an extension.
  writeFileSync(join(remote, 'hooks', 'post-receive'), `#!/bin/sh\ncat >> '${pushes}'\nsleep 32\n`, { mode: 0o755 });
  writeFileSync(join(cwd, 'plans', 'work.md'), START);
  writeFileSync(join(cwd, 'ship.sh'), 'git push origin main:one\n');
  writeFileSync(join(root, 'waiting.md'), WAITING);
  writeFileSync(join(root, 'pushed.md'), PUSHED);
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', remote);
  git('add', '.');
  git('config', 'user.name', 'QA');
  git('config', 'user.email', 'qa@example.invalid');
  git('commit', '-qm', 'start');

  const cells = name === 'omp' ? [CELL] : [];
  const model = await standIn([...cells, ...SCRIPT]);
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 128000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(agent, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  const child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', 'local/stand-in', '-e', ENTRY], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise((done) => { child.on('close', done); });
  let live = '';
  let last = Date.now();
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; last = Date.now(); });
  /** Types a line, then waits until the model was asked `asks` times and the program has been quiet for a moment. */
  const type = async (message, asks) => {
    child.stdin.write(`${JSON.stringify({ type: 'prompt', message })}\n`);
    for (const end = Date.now() + 60000; Date.now() < end;) {
      await new Promise((done) => { setTimeout(done, 100); });
      if (model.asked() >= asks && Date.now() - last > 1200) return true;
    }
    return false;
  };
  const pushed = () => (existsSync(pushes) ? readFileSync(pushes, 'utf8').trim().split('\n').map((line) => line.split(' ').at(-1)).join(' ') : 'nothing');
  const checks = [];
  const see = (label, ok, detail) => checks.push([label, ok, detail]);

  see('the plan ran to its end', await type('lit start work', cells.length + 4), `${model.asked()} requests`);
  see('a push waits and the other row is done', pushed() === 'nothing' && existsSync(join(cwd, 'three.txt')), `pushed ${pushed()}`);
  see('the user is shown both steps', /2 step\(s\)[^\n]*git push origin main[^\n]*sh ship\.sh/u.test(live), '');
  writeFileSync(join(cwd, 'ship.sh'), 'git push origin main:two\n');
  see('approval went back to the agent', await type('lit approve x', cells.length + 6), `${model.asked()} requests`);
  see('the push ran once, the changed script did not run', pushed() === 'refs/heads/main', `pushed ${pushed()}`);
  if (cells.length > 0) see('the commit helper made no commit', git('log', '--format=%s') === 'start' && live.includes('the plan does not allow commits on main here'), git('log', '--format=%s'));
  child.stdin.end();
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  await closed;
  clearTimeout(timer);
  model.close();
  writeFileSync(join(root, 'output.txt'), live);
  return [...checks.map(([label, ok, detail]) => `${ok ? 'PASS' : 'FAIL'} | ${name} | ${label}${detail ? ` | ${detail}` : ''}`), `  all output in ${root}`];
}

mkdirSync(scratch, { recursive: true });
const lines = (await Promise.all(Object.keys(PROGRAMS).map((name) => play(name)))).flat();
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
