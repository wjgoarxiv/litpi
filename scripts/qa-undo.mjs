// `lit undo` in the real pi and oh-my-pi, against a local stand-in model: a run that spoils files and commits is undone, and
// an undo of many files is stopped in the middle by killing the program and finished in a new one.
// usage: node scripts/qa-undo.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Each run gets a new HOME under the scratch folder; no key, account or network is used.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-undo.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', flags: ['--yolo', '--no-title', '--no-lsp'] },
};
const MANY = 5000;
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const until = async (test, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(20)) if (test()) return true;
  return false;
};
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
/** Every file: its path, mode, and its content or the target of a link. */
const all = (top, dir = top) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []).filter(({ name }) => name !== '.git').flatMap((entry) => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return all(top, path);
  const s = lstatSync(path);
  return [`${relative(top, path)} ${(s.mode & 0o777).toString(8)} ${s.isSymbolicLink() ? `-> ${readlinkSync(path)}` : hash(readFileSync(path))}`];
}).sort();

const PLAN = '# A change\n\nRun charter: commit on main in .\n\n- [ ] 1. Change files\n';
/** What the stand-in model does in the run; null is a plain reply that ends the turn. */
const SCRIPT = ['printf bad > dirty.txt; printf bad > staged.txt; rm untracked.txt link; printf new > made.txt; printf back > deleted.txt; chmod 644 run.sh', 'git add dirty.txt made.txt && git commit -qm run', 'cp ../done.md plans/work.md', null];

async function standIn() {
  let step = 0;
  const news = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      news.push(body);
      const command = SCRIPT[step++] ?? null;
      const delta = command
        ? { role: 'assistant', tool_calls: [{ index: 0, id: `call_${step}`, type: 'function', function: { name: 'bash', arguments: JSON.stringify({ command }) } }] }
        : { role: 'assistant', content: `Answer ${step}.` };
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: command ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close(), news };
}

async function play(name) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `undo-${name}-`));
  const [home, cwd] = ['home', 'work'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: agent };
  const git = (...args) => {
    const { status, stdout, stderr } = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    if (status !== 0) throw new Error(stderr);
    return stdout;
  };
  const put = (file, text, mode) => writeFileSync(join(cwd, file), text, { mode });
  const model = await standIn();
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 1000000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(agent, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  let output = '';
  const said = [];
  const open = () => {
    const child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', 'local/stand-in', '-e', ENTRY], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    const closed = new Promise((done) => { child.on('close', done); });
    let last = Date.now();
    let rest = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (data) => {
        output += data;
        last = Date.now();
        rest += data;
        const lines = rest.split('\n');
        rest = lines.pop();
        for (const line of lines) {
          try {
            const { message } = JSON.parse(line);
            if (typeof message === 'string' && message.startsWith('LitPi:')) said.push(message);
          } catch { /* another line */ }
        }
      });
    }
    return {
      child,
      closed,
      /** Types a line and waits for a message of LitPi that fits, or for quiet after `asks` more requests to the model. */
      async type(message, wanted) {
        const [before, asked] = [said.length, model.news.length];
        child.stdin.write(`${JSON.stringify({ type: 'prompt', message })}\n`);
        if (wanted instanceof RegExp) {
          await until(() => said.slice(before).some((text) => wanted.test(text)));
          return said.slice(before).join('\n');
        }
        await until(() => model.news.length >= asked + wanted && Date.now() - last > 1000);
        return model.news.slice(asked).join('\n');
      },
      async close() {
        child.stdin.end();
        const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
        await closed;
        clearTimeout(timer);
      },
    };
  };
  const checks = [];
  const see = (label, ok, detail = '') => checks.push([label, Boolean(ok), detail]);
  const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

  // 1. A run that spoils files and commits.
  put('dirty.txt', 'x'); put('staged.txt', 'x'); put('deleted.txt', 'x'); put('run.sh', '#!/bin/sh\n', 0o755); put('stashed.txt', 'x');
  symlinkSync('dirty.txt', join(cwd, 'link'));
  git('init', '-q', '-b', 'main');
  for (const [key, value] of [['user.name', 'QA'], ['user.email', 'qa@example.invalid'], ['commit.gpgsign', 'false']]) git('config', key, value);
  git('add', '.');
  git('commit', '-qm', 'start');
  put('stashed.txt', 'y');
  git('stash', '-q');
  put('dirty.txt', 'mine\r\n');
  put('staged.txt', 'staged');
  git('add', 'staged.txt');
  put('staged.txt', 'staged and more');
  rmSync(join(cwd, 'deleted.txt'));
  put('untracked.txt', 'not in git');
  writeFileSync(join(cwd, 'plans', 'work.md'), PLAN);
  writeFileSync(join(root, 'done.md'), PLAN.replace('[ ]', '[x]'));
  const gitState = () => [hash(readFileSync(join(cwd, '.git', 'index'))), git('rev-parse', 'HEAD'), git('for-each-ref'), git('stash', 'list')];
  const before = all(cwd);
  let session = open();
  await session.type('lit start work', 4);
  see('the start says what undo can do', said.some((text) => /"lit undo" can put \d+ files back/u.test(text)), said.join(' / '));
  const bad = all(cwd);
  see('the run spoiled files and committed', git('rev-list', '--count', 'HEAD').trim() === '2' && bad.some((line) => line.startsWith('made.txt')), bad.join(', '));
  const state = gitState();
  const list = await session.type('lit undo yes', /Nothing has changed yet/u);
  see('"lit undo yes" without a list only shows it', /Nothing has changed yet/u.test(list) && same(all(cwd), bad), list);
  const answer = await session.type('lit undo yes', /files are back/u);
  see('every file is back, with its mode', same(all(cwd), before), `${answer} ${all(cwd).filter((line) => !before.includes(line)).join(', ')}`);
  see('index, HEAD, branches and stash stay', same(gitState(), state));
  const aside = join(home, '.litpi', 'put-aside');
  const kept = () => new Set(all(aside).map((line) => line.split(' ').at(-1)));
  see('what the run left is kept', ['bad', 'new', 'back'].every((text) => kept().has(hash(text))));
  see('the agent is told', (await session.type('hello', 1)).includes('the user undid the run'));

  // 2. The program is killed in the middle.
  const file = (i) => join(cwd, 'many', `${i}.txt`);
  mkdirSync(join(cwd, 'many'));
  for (let i = 0; i < MANY; i += 1) writeFileSync(file(i), `good ${i}`);
  const good = all(cwd);
  await session.type('lit start work', /"lit undo" can put/u);
  await session.type('lit cancel', /was cancelled/u);
  for (let i = 0; i < MANY; i += 1) writeFileSync(file(i), `bad ${i}`);
  await session.type('lit undo', /lit undo yes/u);
  const [first] = readdirSync(aside);
  session.child.stdin.write(`${JSON.stringify({ type: 'prompt', message: 'lit undo yes' })}\n`);
  const half = () => readdirSync(aside).filter((one) => one !== first).map((one) => join(aside, one, '0', 'many')).filter((one) => existsSync(one)).map((one) => readdirSync(one).length)[0] ?? 0;
  for (const end = Date.now() + 30000; Date.now() < end && half() < 500;) await pause(1);
  session.child.kill('SIGKILL');
  await session.closed;
  const moved = half();
  see('it was stopped in the middle', moved > 0 && moved < MANY, `${moved} of ${MANY} moved`);
  session = open();
  const left = await session.type('lit undo', /Nothing has changed yet/u);
  see('a new program shows what is left', /put back \(\d+\)|bring back/u.test(left), left.slice(0, 300));
  await session.type('lit undo yes', /files are back/u);
  see('and finishes it', same(all(cwd), good), said.at(-1));
  const has = kept();
  see('no file is lost', Array.from({ length: MANY }, (_, i) => hash(`bad ${i}`)).every((one) => has.has(one)));
  await session.close();
  model.close();
  writeFileSync(join(root, 'output.txt'), output);
  writeFileSync(join(root, 'said.txt'), said.join('\n\n'));
  return [...checks.map(([label, ok, detail]) => `${ok ? 'PASS' : 'FAIL'} | ${name} | ${label}${ok ? '' : ` | ${detail}`}`), `  all output in ${root}`];
}

mkdirSync(scratch, { recursive: true });
const lines = [];
for (const name of Object.keys(PROGRAMS)) lines.push(...await play(name));
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
