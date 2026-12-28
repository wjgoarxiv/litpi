// Runs small plans, a review and a whole task with a real model in the real pi and oh-my-pi. It costs money.
// usage: ANTHROPIC_API_KEY=... node scripts/qa-live.mjs <folder with node_modules of both programs and bun> <scratch folder> [pi|omp|both] [plan|review|helpers|full ...]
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
for (const kind of kinds) if (!['plan', 'review', 'helpers', 'full'].includes(kind)) throw new Error(`unknown kind: ${kind}`);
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

const LOOKS = ['goal', 'code', 'security', 'tests', 'surroundings'];
/** For how many looks a review helper gave a result in the asked form. */
function helperLooks(live) {
  const looks = new Set();
  for (const line of live.split('\n')) {
    if (!line.startsWith('{"type":"tool_execution_end"')) continue;
    const { toolName, result } = JSON.parse(line);
    if (toolName !== 'task') continue;
    // oh-my-pi gives one result per helper, LitPi's own tool in pi one text with a
    // heading for each; one without a result says NO RESULT there.
    const answers = result?.details?.results?.filter(({ agent }) => agent === 'litpi-reviewer').map(({ output }) => output) ?? result?.content?.map(({ text }) => text) ?? [];
    for (const [, word] of answers.join('\n').matchAll(/^(?:## |\W*LOOK\W+)(\w+)[^\n]*\n\W*RESULT\b/gmu)) if (LOOKS.includes(word.toLowerCase())) looks.add(word.toLowerCase());
  }
  return looks.size;
}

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
  return { root, cwd, ended: !why, why: clean(why || failed || ''), stops, helpers: helperLooks(live), reply: lastReply(live) };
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
/** A project with one change that is not committed. */
const changed = ({ file, before, after }) => (cwd) => {
  repository(cwd, { [file]: before });
  writeFileSync(join(cwd, file), after);
};
const total = (result) => `/** The sum of the prices. */\nexport function total(prices) {\n  const sum = prices.reduce((a, b) => a + b, 0);\n  return ${result};\n}\n`;
/** The discount should start at 100, and starts above it. */
const SMALL = { file: 'price.mjs', before: total('sum'), after: total('sum > 100 ? sum * 0.9 : sum'), mistake: /price\.mjs/u };
/** 56 functions that each get the same four lines, more than 200 in all, and one of them gets another factor too. */
const METRES = { mm: 0.001, cm: 0.01, m: 1, km: 1000, inch: 0.0254, foot: 0.3048, yard: 0.9144, mile: 1609.344 };
const converters = (check, factorOf) => Object.keys(METRES).flatMap((from) => Object.keys(METRES).filter((to) => to !== from).map((to) => {
  const name = `${from}To${to[0].toUpperCase()}${to.slice(1)}`;
  return `/** ${from} to ${to}. */\nexport function ${name}(value) {\n${check}  return value * ${factorOf(name, METRES[from] / METRES[to])};\n}\n`;
})).join('\n');
const LARGE = {
  file: 'convert.mjs',
  before: converters('', (_, factor) => factor),
  after: converters("  if (typeof value !== 'number' || Number.isNaN(value)) {\n    throw new TypeError('value must be a number');\n  }\n\n", (name, factor) => (name === 'kmToMile' ? 0.612371192237334 : factor)),
  mistake: /kmToMile|0\.6123/u,
};
/** True, or what is wrong with the answer of a review. */
const reviewed = ({ file, after, mistake }, wanted) => ({ cwd, reply, helpers }) => {
  const silent = LOOKS.filter((look) => !new RegExp(`${look}[\\W_]{0,4}:`, 'iu').test(reply));
  if (silent.length > 0) return `no line for ${silent.join(', ')}`;
  if (!mistake.test(reply)) return 'the mistake is not named';
  if (readFileSync(join(cwd, file), 'utf8') !== after) return `${file} was changed`;
  return helpers === wanted || `${helpers} helpers gave a result, wanted ${wanted}`;
};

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
  // The review skill keeps helpers for changes of about 200 lines or more.
  ['review', 'a review of a small change gives five results without helpers, finds the wrong limit and changes nothing',
    ['lit review the change that is not committed yet. I wanted 10 percent off when the sum is 100 or more.'], changed(SMALL), reviewed(SMALL, 0)],
  ['helpers', 'a review of a large change gives five results from five helpers, finds the wrong factor and changes nothing',
    ['lit review the change that is not committed yet. I wanted every function to throw a TypeError when the value is not a number, and nothing else to change.'], changed(LARGE), reviewed(LARGE, 5)],
  ['full', 'a task from the plan to the end, with nobody at the keyboard after the start', [TASK, 'lit start work'], tool, flagWorks],
  ['full', 'the program is killed in the middle, and a new one finishes the plan', [TASK, { message: 'lit start work', cut: halfDone }, 'lit resume'], tool, flagWorks],
];
const results = await Promise.all((only === 'both' ? Object.keys(PROGRAMS) : [only]).map(async (name) => {
  const lines = [];
  for (const [, label, prompts, prepare, check] of CASES.filter(([kind]) => (kinds.length === 0 || kinds.includes(kind)))) {
    const began = Date.now();
    const run = await play(name, prompts, prepare);
    const answer = run.ended && check(run);
    const ok = answer === true;
    if (!ok) process.exitCode = 1;
    const why = [run.why, typeof answer === 'string' && answer].filter(Boolean).join('; ');
    lines.push(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${label} | ${Math.round((Date.now() - began) / 1000)} s, ${run.stops ?? 0} stop(s)${why ? ` | ${why}` : ''} | ${run.root}`);
  }
  return lines;
}));
const report = `${MODEL}, ${new Date().toISOString()}\n${results.flat().join('\n')}\n`;
writeFileSync(join(scratch, 'live-result.txt'), report);
console.log(report);
