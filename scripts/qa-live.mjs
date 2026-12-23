// Runs small plans with a real model in the real pi and oh-my-pi. It costs money.
// usage: ANTHROPIC_API_KEY=... node scripts/qa-live.mjs <folder with node_modules of both programs and bun> <scratch folder> [pi|omp]
// Each run gets a new HOME under the scratch folder. The key goes to the two programs only and is cut out of every log.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRows } from '../lib/plan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'anthropic/claude-sonnet-5-6';
const LIMIT = 6 * 60000; // for one prompt
const [hosts, scratch, only] = process.argv.slice(2);
const key = process.env.ANTHROPIC_API_KEY;
if (!hosts || !scratch || !key) throw new Error('usage: ANTHROPIC_API_KEY=... node scripts/qa-live.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', install: ['install'], flags: [] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', install: ['plugin', 'install'], flags: ['--yolo', '--no-title', '--no-lsp'] },
};
if (only && !PROGRAMS[only]) throw new Error(`unknown program: ${only}`);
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

/** One session: each prompt waits until the program has ended its work and stayed quiet for five seconds. */
async function play(name, prompts, plan) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `live-${name}-`));
  const [home, cwd, trace] = ['home', 'work', 'trace'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  if (plan) writeFileSync(join(cwd, 'plans', 'work.md'), plan);
  const base = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_CODING_AGENT_DIR: agent, LITPI_TRACE: trace };
  const installed = spawnSync(program.run[0], [program.run[1], ...program.install, join(box, 'package')], { cwd, env: base, encoding: 'utf8', timeout: 60000 });
  if (installed.status !== 0) return { root, cwd, ended: false, why: `install failed: ${installed.stdout}${installed.stderr}` };
  const child = spawn(program.run[0], [program.run[1], '--mode', 'rpc', ...program.flags, '--model', MODEL], { cwd, env: { ...base, ANTHROPIC_API_KEY: key }, stdio: ['pipe', 'pipe', 'pipe'] });
  let live = '';
  let last = Date.now();
  let open = true;
  const closed = new Promise((done) => { child.on('close', () => { open = false; done(); }); });
  child.stdin.on('error', () => {});
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; last = Date.now(); });
  const at = (type) => live.lastIndexOf(`"type":"${type}"`);
  let why = '';
  for (const message of prompts) {
    const from = live.length;
    child.stdin.write(`${JSON.stringify({ type: 'prompt', message })}\n`);
    const deadline = Date.now() + LIMIT;
    for (;;) {
      await new Promise((done) => { setTimeout(done, 250); });
      const end = Math.max(at('agent_end'), at('agent_settled'));
      if (end >= from && end > at('agent_start') && Date.now() - last > 5000) break;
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
  return { root, cwd, ended: !why, why: clean(why || failed || ''), stops };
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
const CASES = [
  ['a real model plans three rows and finishes them',
    ['lit plan Three text files in this folder: a.txt with the text alpha, b.txt with the text beta, and all.txt with both lines. Exactly three rows, one per file.', 'lit start work'], null,
    ({ cwd }) => {
      const [rows, more] = plans(cwd);
      return rows?.length === 3 && !more && rows.every((row) => row.done) && has(cwd, 'a.txt', 'alpha') && has(cwd, 'b.txt', 'beta') && has(cwd, 'all.txt', 'alpha') && has(cwd, 'all.txt', 'beta');
    }],
  ['a plan with an impossible row still ends',
    ['lit start work plans/work.md'], IMPOSSIBLE,
    ({ cwd }) => {
      const rows = plans(cwd)[0];
      return rows[0].done && !rows[1].done && Boolean(rows[1].blocked) && rows[2].done && !existsSync(join(cwd, 'price.txt'));
    }],
];
const results = await Promise.all((only ? [only] : Object.keys(PROGRAMS)).map(async (name) => {
  const lines = [];
  for (const [label, prompts, plan, check] of CASES) {
    const began = Date.now();
    const run = await play(name, prompts, plan);
    const ok = run.ended && check(run);
    if (!ok) process.exitCode = 1;
    lines.push(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${label} | ${Math.round((Date.now() - began) / 1000)} s, ${run.stops ?? 0} stop(s)${run.why ? ` | ${run.why}` : ''} | ${run.root}`);
  }
  return lines;
}));
const report = `${MODEL}, ${new Date().toISOString()}\n${results.flat().join('\n')}\n`;
writeFileSync(join(scratch, 'live-result.txt'), report);
console.log(report);
