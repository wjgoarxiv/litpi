// What LitPi draws in oh-my-pi inside the Tern terminal, in panes of several sizes: at the start, while a plan runs, and paused.
// Tern lays an add-on's part into a box of its own width, so a part drawn as rows for the whole pane is cut there.
// usage: node scripts/qa-tern.mjs <scratch folder>
// Needs `tern` and `omp`: on the PATH, or where the Tern app keeps them; without them it ends with 2. Keep the folder's path
// short, because it holds sockets. Each run gets a new HOME, settings and server under it; no window opens, and no key, account
// or running Tern is used.
import { execFile, spawn } from 'node:child_process';
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const SIZES = [[402, 874], [700, 900], [1100, 430], [1486, 900], [1100, 900]]; // the first is as narrow as a phone, the third as low as over its keyboard
const USUAL = SIZES.at(-1);
const scratch = process.argv[2] && resolve(process.argv[2]);
if (!scratch) throw new Error('usage: node scripts/qa-tern.mjs <scratch folder>');
const find = (name, ...places) => [...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((folder) => join(folder, name)), ...places].find((path) => {
  try { accessSync(path, constants.X_OK); return statSync(path).isFile(); } catch { return false; }
});
const tern = find('tern', '/Applications/Tern.app/Contents/MacOS/tern');
const omp = find('omp', join(homedir(), 'Library/Application Support/Tern/omp/bin/omp'));
for (const [name, path] of [['tern', tern], ['omp', omp]]) {
  if (path) continue;
  console.error(`${name} is not installed here, so nothing was checked`);
  process.exit(2);
}
const plan = (second) => `# Signup page\n\n- [x] 1. Write the form\n- [${second}] 2. Check the e-mail address\n- [ ] 3. Show a clear error under each field\n`;
const LIMITS = Object.fromEntries([['5h', '0.12', 3], ['7d', '0.74', 50]].flatMap(([name, used, hours]) => [[`anthropic-ratelimit-unified-${name}-utilization`, used], [`anthropic-ratelimit-unified-${name}-reset`, String(Math.floor(Date.now() / 1000) + hours * 3600 + 1800)]]));
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const until = async (ready, limit) => {
  for (const end = Date.now() + limit; Date.now() < end; await pause(200)) if (await ready()) return true;
  return false;
};

/** A model that ticks one row and then keeps the program waiting. */
async function standIn() {
  let asked = 0;
  let release;
  const free = new Promise((done) => { release = done; });
  const server = createServer((request, response) => {
    request.resume();
    request.on('end', async () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      asked += 1;
      const act = asked === 1;
      if (!act) await free;
      const delta = act
        ? { role: 'assistant', tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'bash', arguments: JSON.stringify({ command: 'cp ../half.md plans/signup-page.md' }) } }] }
        : { role: 'assistant', content: 'That is all for now.' };
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'stand-in', choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream', ...LIMITS });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: act ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 53000, completion_tokens: 100, total_tokens: 53100 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, asked: () => asked, release, close: () => { server.closeAllConnections(); server.close(); } };
}

mkdirSync(scratch, { recursive: true });
const root = mkdtempSync(join(scratch, 't-'));
const [home, cwd, config, shots] = ['home', 'work', 'conf', 'shots'].map((part) => join(root, part));
const agent = join(home, '.omp', 'agent');
for (const folder of [join(cwd, 'plans'), agent, config]) mkdirSync(folder, { recursive: true });
const [control, daemon] = ['c.sock', 'd.sock'].map((name) => join(root, name));
if (Buffer.byteLength(control) > 90) throw new Error(`${scratch} is too long for a socket; take a folder such as /tmp/litpi-qa-tern`);
writeFileSync(join(cwd, 'plans', 'signup-page.md'), plan(' '));
writeFileSync(join(root, 'half.md'), plan('x'));
writeFileSync(join(config, 'settings.json'), JSON.stringify({ font_size: 14, onboarding: false }));
const model = await standIn();
const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 128000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
writeFileSync(join(agent, 'models.yml'), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
writeFileSync(join(agent, 'config.yml'), JSON.stringify({ startup: { setupWizard: false, checkUpdate: false } }));
const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`;
const start = join(root, 'omp.sh'); // Tern without a window gives its shells a HOME of its own
writeFileSync(start, `cd ${quote(cwd)} && git init -q -b main && HOME=${quote(home)} PI_CODING_AGENT_DIR=${quote(agent)} PI_OFFLINE=1 OMP_SKIP_SETUP=1 exec ${quote(omp)} --yolo --no-title --no-lsp --no-extensions --model local/stand-in -e ${quote(ENTRY)} 2>${quote(join(root, 'omp.err'))}\n`);
const env = { PATH: `${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin:/usr/sbin`, HOME: home, TMPDIR: root, LANG: 'en_US.UTF-8', SHELL: '/bin/sh', TERN_CONFIG_DIR: config, TERN_DAEMON_SOCKET: daemon };

const ran = promisify(execFile);
const ctl = async (...words) => JSON.parse((await ran(tern, ['ctl', '--control', control, ...words], { env, maxBuffer: 1 << 26 })).stdout);
const boxes = async (selector) => (await ctl('dump', selector)).elements.filter(({ visible }) => visible);
const words = async (selector) => (await ctl('tree', selector)).nodes.map(({ text }) => text ?? '').join(' ').replaceAll(/\s+/gu, ' ');
const lines = [];
const check = (label, wrong) => { lines.push(`${wrong.length ? 'FAIL' : 'PASS'} | ${label}${wrong.length ? ` | ${wrong.join('; ')}` : ''}`); };

/** What is wrong with LitPi's parts as they stand on the screen now. */
async function faults(height) {
  const wrong = [];
  const [input] = await boxes('[data-role^="omp.editor"]');
  const [card] = await boxes('[data-role="litpi.card"]');
  if (card && card.rect[1] + card.rect[3] > input.rect[1]) wrong.push('litpi.card lies under the input');
  for (const { rect: [, top, wide] } of await boxes('.sf-dock .sf-rows')) wrong.push(`the ${top < input.rect[1] ? 'card above' : 'line below'} the input is drawn as terminal rows and cut at ${wide} px`);
  for (const part of ['card', 'row']) {
    const [box] = await boxes(`[data-role="litpi.${part}"]`);
    if (!box) { wrong.push(`litpi.${part} is not there`); continue; }
    const [, y, , high] = box.rect;
    // The line begins three cells left of the card, where the bars before its rows are cut off, and may go as far as the card.
    const [x, end] = [card, box].filter(Boolean).reduce(([from, to], { rect: [at, , long] }) => [Math.min(from, at), Math.max(to, at + long)], [Infinity, 0]);
    if (height < 460 && high > 32) wrong.push(`litpi.${part} is ${high} px high in a low window, and one row is enough`);
    if (y < 0 || y + high > height) wrong.push(`litpi.${part} leaves the window`);
    const out = (await boxes(`[data-role="litpi.${part}"] *`))
      .filter(({ path }) => !/\.sf-spin[^>]*>/u.test(path)) // the frames of a waiting sign stand in a row behind a window of one
      .filter(({ rect: [left, up, w, h] }) => left < x - 1 || up < y - 1 || left + w > end + 1 || up + h > y + high + 1)
      .filter(({ rect: [, up] }) => height >= 460 || up < y + high - 1); // in a low window the rows below the first are cut off whole
    if (out.length > 0) wrong.push(`${out.length} pieces leave litpi.${part}, the first is ${out[0].path.split('>').at(-1)}`);
  }
  return wrong;
}
async function shoot(label, [width, height] = USUAL) {
  await ctl('size', String(width), String(height), '1');
  await pause(700); // the program answers the new size
  const name = `${label}-${width}x${height}`;
  const { png } = await ctl('shot', name);
  check(name, await faults(height));
  lines.push(`  ${png}`);
}
async function type(text) {
  await ctl('type', JSON.stringify(text));
  await pause(500);
  await ctl('key', 'Enter');
}

const serve = spawn(tern, ['serve', '--control', control, '--out', shots], { env, stdio: 'ignore' });
const ended = new Promise((done) => { serve.on('close', done); serve.on('error', done); });
try {
  if (!await until(() => ctl('state').then(() => true, () => false), 15000)) throw new Error('tern did not start');
  await ctl('appearance', 'dark');
  await ctl('size', '1100', '900', '1');
  await pause(1000);
  await type(`exec sh ${quote(start)}`);
  if (!await until(async () => (await boxes('[data-role="litpi.row"], .sf-dock .sf-rows')).length > 0, 30000)) throw new Error(`oh-my-pi showed nothing of LitPi; see ${join(root, 'omp.err')}`);
  await pause(1500);
  for (const size of SIZES) await shoot('start', size);

  await type('lit start work');
  if (!await until(() => model.asked() > 1, 20000)) throw new Error('the plan did not start');
  await pause(7000); // the picture of a `lit` prompt has gone by then
  for (const size of SIZES) await shoot('running', size);
  const card = await words('[data-role="litpi.card"]');
  check('the running plan is on the card', ['signup-page', 'WORK', 'task 2/3', '3. Show a clear error'].filter((text) => !card.includes(text)).map((text) => `${text} is missing`));
  const [edge] = await boxes('[data-role="litpi.card"] [data-role="litpi.line"]');
  check('the card wears its frame', edge?.rect[2] > 100 ? [] : ['Tern did not take the style sheet']);
  const clock = () => words('[data-role="litpi.card"] .sf-elapsed');
  const before = await clock();
  await pause(2100);
  check('the clock runs', before && before !== await clock() ? [] : [`it stands at "${before}"`]);
  await ctl('appearance', 'light');
  await shoot('light');
  await ctl('appearance', 'dark');

  model.release();
  await until(async () => (await words('[data-role="litpi.card"]')).includes('PAUSED'), 8000);
  await shoot('paused');
} catch (error) {
  lines.push(`FAIL | ${error.message}`, `  ${(await ctl('shot', 'failed').catch(() => ({ png: 'no picture' }))).png}`);
} finally {
  await ctl('quit').catch(() => serve.kill());
  await Promise.race([ended, pause(5000).then(() => serve.kill('SIGKILL'))]);
  model.close();
  for (const path of [home, config]) rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
