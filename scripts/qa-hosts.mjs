// Runs the packed LitPi in the real pi and oh-my-pi against a local stand-in model.
// usage: node scripts/qa-hosts.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Each run gets a new HOME under the scratch folder; no key or account is used.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-hosts.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', install: ['install'], flags: [] },
  omp: { run: [join(modules, 'bun/bin/bun.exe'), join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', install: ['plugin', 'install'], flags: ['--yolo', '--no-title', '--no-lsp'] },
};

mkdirSync(scratch, { recursive: true });
const box = mkdtempSync(join(scratch, 'pack-'));
const packed = spawnSync('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', box], { cwd: ROOT, encoding: 'utf8' });
if (packed.status !== 0) throw new Error(packed.stderr);
if (spawnSync('tar', ['xzf', join(box, packed.stdout.trim()), '-C', box]).status !== 0) throw new Error('the tarball did not unpack');
const PACKAGE = join(box, 'package');

// Long enough to compact; numbered, because oh-my-pi cuts off a reply that repeats itself.
const NOTES = Array.from({ length: 200 }, (_, at) => `Step ${at + 1} went as planned.`).join(' ');

/** The stand-in model: the first request of a run asks for `command`, every later one gets a plain reply. */
async function standIn(command) {
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      const { messages, tools } = JSON.parse(body);
      const wantsTool = tools?.length > 0 && !messages.some((message) => message.role === 'tool');
      const delta = wantsTool
        ? { role: 'assistant', tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'bash', arguments: JSON.stringify({ command }) } }] }
        : { role: 'assistant', content: `Finished. ${NOTES}` };
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: wantsTool ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close() };
}

async function until(check, ms = 40000) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (check()) return true;
    await new Promise((done) => { setTimeout(done, 100); });
  }
  return false;
}

/** One session over the program's RPC mode: a prompt, then a compaction. */
async function play(name, { installed, extension }) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `${name}-`));
  const [home, cwd, marker, trace] = ['home', 'work', 'marker', 'trace'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [cwd, agent]) mkdirSync(folder, { recursive: true });
  const model = await standIn(`touch '${marker}'`);
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 128000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(agent, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  const settings = JSON.stringify({ compaction: { keepRecentTokens: 1 } });
  writeFileSync(join(agent, name === 'pi' ? 'settings.json' : 'config.yml'), settings);
  const env = { PATH: `${dirname(PROGRAMS.omp.run[0])}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: agent, LITPI_TRACE: trace };
  let output = '';
  if (installed) {
    const done = spawnSync(program.run[0], [program.run[1], ...program.install, PACKAGE], { cwd, env, encoding: 'utf8', timeout: 60000 });
    output += `${done.stdout}${done.stderr}install exit ${done.status}\n`;
  }
  const args = [program.run[1], '--mode', 'rpc', ...program.flags, '--model', 'local/stand-in', ...(extension ? ['-e', extension] : [])];
  const child = spawn(program.run[0], args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise((done) => { child.on('close', done); });
  let live = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; });
  const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
  // Two turns, because a one-turn session is too small to compact.
  let ended = true;
  for (const turn of [1, 2]) {
    send({ id: `prompt-${turn}`, type: 'prompt', message: 'do the work' });
    ended = ended && await until(() => live.split('"type":"agent_end"').length > turn);
    await new Promise((done) => { setTimeout(done, 500); });
  }
  send({ id: 'compact', type: 'compact' });
  const compacted = await until(() => /"command":"compact"/u.test(live));
  child.stdin.end();
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  await closed;
  clearTimeout(timer);
  model.close();
  writeFileSync(join(root, 'output.txt'), output + live);
  const events = existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').map((line) => JSON.parse(line).event) : [];
  return { root, events, ran: existsSync(marker), ended, compacted, output: output + live.slice(-1500) };
}

const broken = join(box, 'broken.ts');
writeFileSync(broken, `import { connectOmp } from './package/lib/omp.mjs';
import { connectPi } from './package/lib/pi.mjs';
import { createCore } from './package/lib/core.mjs';
export default function (pi: any) {
  (pi.zod ? connectOmp : connectPi)(pi, createCore({ toolCall: () => { throw new Error('broken check'); } }));
}
`);
const EXPECTED = ['sessionStart', 'prompt', 'agentStart', 'toolCall', 'stop', 'beforeCompact', 'afterCompact'];
const CASES = [
  ['the installed package gets every event', { installed: true }, (run) => run.ran && EXPECTED.every((event) => run.events.includes(event))],
  ['a check that throws blocks the call', { extension: broken }, (run) => !run.ran && run.events.includes('toolCall')],
  ['control: without LitPi the call runs, no event', {}, (run) => run.ran && run.events.length === 0],
];
const results = await Promise.all(Object.keys(PROGRAMS).map(async (name) => {
  const lines = [];
  for (const [label, options, check] of CASES) {
    const run = await play(name, options);
    const ok = run.ended && check(run);
    lines.push(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${label} | command ${run.ran ? 'ran' : 'did not run'} | ${run.events.join(' ') || 'no events'}`);
    if (!ok) { lines.push(`  ended ${run.ended}, compact answered ${run.compacted}, all output in ${run.root}\n${run.output}`); process.exitCode = 1; }
  }
  return lines;
}));
console.log(results.flat().join('\n'));
