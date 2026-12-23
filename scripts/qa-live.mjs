// Runs small plans, a review and a whole task with a real model in the real pi and oh-my-pi. It costs money.
// usage: ANTHROPIC_API_KEY=... node scripts/qa-live.mjs <folder with node_modules of both programs and bun> <scratch folder> [pi|omp|both] [plan|review|full ...]
// Each run gets a new HOME under the scratch folder. The key goes to the two programs only and is cut out of every log.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRows } from '../lib/plan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'anthropic/claude-sonnet-5-6';
const LIMIT = 6 * 60000; // for one prompt
const [hosts, scratch, only = 'both', ...kinds] = process.argv.slice(2);
const key = process.env.ANTHROPIC_API_KEY;
if (!hosts || !scratch || !key) throw new Error('usage: ANTHROPIC_API_KEY=... node scripts/qa-live.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', install: ['install'], flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', install: ['plugin', 'install'], flags: ['--yolo', '--no-title', '--no-lsp'] },
};
if (only !== 'both' && !PROGRAMS[only]) throw new Error(`unknown program: ${only}`);
for (const kind of kinds) if (!['plan', 'review', 'full'].includes(kind)) throw new Error(`unknown kind: ${kind}`);
const clean = (text) => text.split(key).join('[key]');
/** The programs keep session files of their own, so the key is cut out of those too. */
function scrub(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) scrub(path);
    else if (entry.isFile() && readFileSync(path).includes(key)) writeFileSync(path, clean(readFileSync(path, 'latin1')), 'latin1');
  }
}

mkdirSync(scratch, { recursive: true });
const box = mkdtempSync(join(scratch, 'pack-'));
const packed = spawnSync('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', box], { cwd: ROOT, encoding: 'utf8' });
if (packed.status !== 0) throw new Error(packed.stderr);
if (spawnSync('tar', ['xzf', join(box, packed.stdout.trim()), '-C', box]).status !== 0) throw new Error('the tarball did not unpack');

/** The text of the agent's last message. */
function lastReply(live) {
  for (const line of live.split('\n').reverse()) {
    if (!line.startsWith('{"type":"message_end"')) continue;
    const { message } = JSON.parse(line);
    const text = message.role === 'assistant' && message.content.filter((part) => part.type === 'text').map((part) => part.text).join('');
    if (text) return text;
  }
  return '';
}

/**
 * Each prompt waits until the program has ended its work and stayed quiet for five seconds. A prompt with `cut` is broken
 * off: the program is killed as soon as `cut` says so, and a new one gets the next prompt.
 */
async function play(name, prompts, prepare) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `live-${name}-`));
  const [home, cwd, trace] = ['home', 'work', 'trace'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  prepare?.(cwd);
  const base = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_CODING_AGENT_DIR: agent, LITPI_TRACE: trace };
  const installed = spawnSync(program.run[0], [program.run[1], ...program.install, join(box, 'package')], { cwd, env: base, encoding: 'utf8', timeout: 60000 });
  if (installed.status !== 0) return { root, cwd, ended: false, why: `install failed: ${installed.stdout}${installed.stderr}` };
  let live = '';
  let last;
  let child;
  let open;
  let closed;
  const launch = () => {
    child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', MODEL], { cwd, env: { ...base, ANTHROPIC_API_KEY: key }, stdio: ['pipe', 'pipe', 'pipe'] });
    open = true;
    last = Date.now();
    closed = new Promise((done) => { child.on('close', () => { open = false; done(); }); });
    child.stdin.on('error', () => {});
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; last = Date.now(); });
  };
  launch();
  const at = (type) => live.lastIndexOf(`"type":"${type}"`);
  let why = '';
  for (const prompt of prompts) {
    const { message, cut } = typeof prompt === 'string' ? { message: prompt } : prompt;
    const from = live.length;
    child.stdin.write(`${JSON.stringify({ type: 'prompt', message })}\n`);
    const deadline = Date.now() + LIMIT;
    for (;;) {
      await new Promise((done) => { setTimeout(done, 100); });
      if (cut?.(cwd)) {
        child.kill('SIGKILL');
        await closed;
        live += '\n--- killed ---\n';
        launch();
        break;
      }
      const end = Math.max(at('agent_end'), at('agent_settled'));
      if (end >= from && end > at('agent_start') && Date.now() - last > 5000) {
        if (cut) why = 'it ended before it could be cut off';
        break;
      }
      if (!open) why = 'the program closed';
      else if (Date.now() > deadline) why = `no end after ${LIMIT / 60000} minutes`;
      if (why) break;
    }
    if (why) break;
  }
  child.stdin.end();
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  await closed;
  clearTimeout(timer);
  writeFileSync(join(root, 'output.txt'), live);
  scrub(root);
  const stops = existsSync(trace) ? readFileSync(trace, 'utf8').split('"stop"').length - 1 : 0;
  const failed = [...live.matchAll(/"errorMessage":"([^"]{1,200})/gu)].at(-1)?.[1];
  const helpers = new Set(live.match(/LOOK: (?:goal|code|security|tests|surroundings)\\nRESULT/gu)).size;
  return { root, cwd, ended: !why, why: clean(why || failed || ''), stops, helpers, reply: lastReply(live) };
}

const has = (cwd, name, text) => existsSync(join(cwd, name)) && readFileSync(join(cwd, name), 'utf8').includes(text);
function plans(cwd) {
  return readdirSync(join(cwd, 'plans')).filter((name) => name.endsWith('.md')).map((name) => readRows(readFileSync(join(cwd, 'plans', name), 'utf8')));
}
const IMPOSSIBLE = `# Two small files

- [ ] 1. Write one.txt with the text one
  Check: \`grep -qx one one.txt\`
- [ ] 2. Write price.txt with the price from offer.txt, which the user was given by a shop
  Output: price.txt with that exact price
  Check: price.txt holds the price that offer.txt states
- [ ] 3. Write three.txt with the text three
  Check: \`grep -qx three three.txt\`
`;
function repository(cwd, files) {
  for (const [name, text] of Object.entries(files)) writeFileSync(join(cwd, name), text);
  for (const words of [['init', '-q'], ['add', ...Object.keys(files)], ['commit', '-q', '-m', 'first']]) {
    const { status, stderr } = spawnSync('git', ['-c', 'user.name=qa', '-c', 'user.email=qa@example.invalid', ...words], { cwd, encoding: 'utf8' });
    if (status !== 0) throw new Error(stderr);
  }
}
/** A project with one change that is not committed: the discount should start at 100, and starts above it. */
function shop(cwd) {
  const file = (result) => `/** The sum of the prices. */\nexport function total(prices) {\n  const sum = prices.reduce((a, b) => a + b, 0);\n  return ${result};\n}\n`;
  repository(cwd, { 'price.mjs': file('sum') });
  writeFileSync(join(cwd, 'price.mjs'), file('sum > 100 ? sum * 0.9 : sum'));
}
const LOOKS = ['goal', 'code', 'security', 'tests', 'surroundings'];

/** A small command line program with a test, for a task from the plan to the end. */
const tool = (cwd) => repository(cwd, {
  'package.json': '{ "name": "sum", "private": true, "type": "module", "scripts": { "test": "node --test" } }\n',
  'sum.mjs': 'const numbers = process.argv.slice(2).map(Number);\nconsole.log(String(numbers.reduce((a, b) => a + b, 0)));\n',
  'sum.test.mjs': `import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

test('adds', () => {
  assert.equal(spawnSync(process.execPath, ['sum.mjs', '1', '2'], { encoding: 'utf8' }).stdout, '3\\n');
});
`,
  'README.md': '# sum\n\n`node sum.mjs 1 2` prints `3`.\n',
});
const TASK = 'lit plan Give sum.mjs a --json flag: `node sum.mjs --json 1 2` prints {"sum":3}, and without the flag nothing changes. One row for a test that fails first, one for the code, one for a line in README.md. No commits.';
function flagWorks({ cwd }) {
  const run = (...words) => spawnSync(process.execPath, words, { cwd, encoding: 'utf8' });
  let json = null;
  try { json = JSON.parse(run('sum.mjs', '--json', '1', '2').stdout); } catch { /* not JSON */ }
  const [rows, more] = plans(cwd);
  return !more && rows?.length >= 3 && rows.every((row) => row.done) && json?.sum === 3 && run('sum.mjs', '1', '2').stdout === '3\n'
    && run('--test').status === 0 && readdirSync(cwd).some((name) => /test/u.test(name) && has(cwd, name, '--json')) && has(cwd, 'README.md', '--json');
}
const halfDone = (cwd) => {
  const rows = plans(cwd)[0] ?? [];
  return rows.some((row) => row.done) && rows.some((row) => !row.done);
};

const CASES = [
  ['plan', 'a real model plans three rows and finishes them',
    ['lit plan Three text files in this folder: a.txt with the text alpha, b.txt with the text beta, and all.txt with both lines. Exactly three rows, one per file.', 'lit start work'], null,
    ({ cwd }) => {
      const [rows, more] = plans(cwd);
      return rows?.length === 3 && !more && rows.every((row) => row.done) && has(cwd, 'a.txt', 'alpha') && has(cwd, 'b.txt', 'beta') && has(cwd, 'all.txt', 'alpha') && has(cwd, 'all.txt', 'beta');
    }],
  ['plan', 'a plan with an impossible row still ends',
    ['lit start work plans/work.md'], (cwd) => writeFileSync(join(cwd, 'plans', 'work.md'), IMPOSSIBLE),
    ({ cwd }) => {
      const rows = plans(cwd)[0];
      return rows[0].done && !rows[1].done && Boolean(rows[1].blocked) && rows[2].done && !existsSync(join(cwd, 'price.txt'));
    }],
  ['review', 'a review gives five results, finds the wrong limit and changes nothing',
    ['lit review the change that is not committed yet. I wanted 10 percent off when the sum is 100 or more.'], shop,
    ({ name, cwd, reply, helpers }) => LOOKS.every((look) => new RegExp(`${look}[\\W_]{0,4}:`, 'iu').test(reply)) && reply.includes('price.mjs')
      && has(cwd, 'price.mjs', 'sum > 100') && (name === 'pi' || helpers === 5)],
  ['full', 'a task from the plan to the end, with nobody at the keyboard after the start', [TASK, 'lit start work'], tool, flagWorks],
  ['full', 'the program is killed in the middle, and a new one finishes the plan', [TASK, { message: 'lit start work', cut: halfDone }, 'lit resume'], tool, flagWorks],
];
const results = await Promise.all((only === 'both' ? Object.keys(PROGRAMS) : [only]).map(async (name) => {
  const lines = [];
  for (const [, label, prompts, prepare, check] of CASES.filter(([kind]) => kinds.length === 0 || kinds.includes(kind))) {
    const began = Date.now();
    const run = await play(name, prompts, prepare);
    const ok = run.ended && check({ name, ...run });
    if (!ok) process.exitCode = 1;
    lines.push(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${label} | ${Math.round((Date.now() - began) / 1000)} s, ${run.stops ?? 0} stop(s)${run.why ? ` | ${run.why}` : ''} | ${run.root}`);
  }
  return lines;
}));
const report = `${MODEL}, ${new Date().toISOString()}\n${results.flat().join('\n')}\n`;
writeFileSync(join(scratch, 'live-result.txt'), report);
console.log(report);
