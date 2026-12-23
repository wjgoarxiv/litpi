// The review helper in the real oh-my-pi, installed from the tarball, against a local stand-in model: does one call start
// five helpers with LitPi's own instructions, and do five results come back? (pi has no helpers; there the agent does the
// five looks itself, which only a real model can show.)
// usage: node scripts/qa-lanes.mjs <folder with node_modules of oh-my-pi and bun> <scratch folder>
// The run gets a new HOME under the scratch folder; no key, account or network is used.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-lanes.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
const cli = join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js');
const LOOKS = ['goal', 'code', 'security', 'tests', 'surroundings'];

mkdirSync(scratch, { recursive: true });
const root = mkdtempSync(join(scratch, 'lanes-omp-'));
const [home, cwd, box] = ['home', 'work', 'pack'].map((part) => join(root, part));
const agent = join(home, '.omp', 'agent');
for (const folder of [cwd, agent, box]) mkdirSync(folder, { recursive: true });
const packed = spawnSync('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', box], { cwd: ROOT, encoding: 'utf8' });
if (packed.status !== 0) throw new Error(packed.stderr);
if (spawnSync('tar', ['xzf', join(box, packed.stdout.trim()), '-C', box]).status !== 0) throw new Error('the tarball did not unpack');

const helpers = []; // the look each helper was asked for
const all = [];
let offered = false;
let back = null; // what the main agent sees after the helpers
const server = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => { body += chunk; });
  request.on('end', () => {
    if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
    const { messages, tools = [] } = JSON.parse(body);
    all.push({ tools: tools.map((tool) => tool.function?.name), messages });
    const text = JSON.stringify(messages);
    const task = tools.find((tool) => tool.function?.name === 'task')?.function;
    let delta = { role: 'assistant', content: 'Over.' };
    if (text.includes('You do one look of a code review')) {
      const look = [...text.matchAll(/the look named (\w+)/gu)].at(-1)?.[1];
      helpers.push(look);
      delta = { role: 'assistant', content: `LOOK: ${look}\nRESULT: pass\nNOT CHECKED: nothing` };
    } else if (task && messages.at(-1).role === 'tool') back = text;
    else if (task) {
      offered = JSON.stringify(task).includes('litpi-reviewer');
      const orders = LOOKS.map((look) => ({ name: `Look${look}`, agent: 'litpi-reviewer', task: `Do the look named ${look}.`, solutionSpace: 'one look, form given' }));
      const batch = Boolean(task.parameters?.properties?.tasks);
      const calls = batch ? [{ context: '# Goal\nReview the change.', tasks: orders }] : orders;
      delta = { role: 'assistant', tool_calls: calls.map((call, index) => ({ index, id: `call_${index}`, type: 'function', function: { name: 'task', arguments: JSON.stringify(call) } })) };
    }
    const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    send({ index: 0, delta, finish_reason: null });
    send({ index: 0, delta: {}, finish_reason: delta.tool_calls ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } });
    response.end('data: [DONE]\n\n');
  });
});
await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 1000000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
writeFileSync(join(agent, 'models.yml'), JSON.stringify({ providers: { local: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, TERM: 'dumb', PI_OFFLINE: '1', PI_CODING_AGENT_DIR: agent };
const installed = spawnSync(bun, [cli, 'plugin', 'install', join(box, 'package')], { cwd, env, encoding: 'utf8', timeout: 60000 });
if (installed.status !== 0) throw new Error(`install failed: ${installed.stdout}${installed.stderr}`);

const child = spawn(bun, [cli, '--mode', 'rpc', '--yolo', '--no-title', '--no-lsp', '--model', 'local/stand-in'], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
const closed = new Promise((done) => { child.on('close', done); });
let live = '';
for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { live += data; });
child.stdin.write(`${JSON.stringify({ type: 'prompt', message: 'lit review the change' })}\n`);
for (const end = Date.now() + 40000; Date.now() < end && !back;) await new Promise((done) => { setTimeout(done, 100); });
child.stdin.end();
const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
await closed;
clearTimeout(timer);
server.close();
writeFileSync(join(root, 'output.txt'), live);
writeFileSync(join(root, 'requests.json'), JSON.stringify(all, null, 1));

const results = LOOKS.filter((look) => back?.includes(`LOOK: ${look}`));
const checks = [
  ['the installed package offers the helper', offered, ''],
  ['each look got its own helper with LitPi’s instructions', LOOKS.every((look) => helpers.includes(look)), helpers.join(' ')],
  ['five results came back', results.length === 5, results.join(' ')],
];
for (const [label, ok, detail] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'} | omp | ${label}${detail ? ` | ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
}
console.log(`  all output in ${root}`);
