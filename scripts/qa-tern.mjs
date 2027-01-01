// What LitPi draws in oh-my-pi inside the Tern terminal, in panes of several sizes, chat looks and font sizes: at the start,
// while a plan runs, paused, beside a tray with a job and a helper, and when a skill is opened by its command.
// Tern lays an add-on's part into a box of its own width, so a part drawn as rows for the whole pane is cut there.
// usage: node scripts/qa-tern.mjs <scratch folder>
// Needs `tern` and `omp`: on the PATH, or where the Tern app keeps them; without them it ends with 2. Keep the folder's path
// short, because it holds sockets. Each run gets a new HOME, settings and server under it; no window opens, and no key, account
// or running Tern is used.
import { execFile, spawn } from 'node:child_process';
import { accessSync, constants, cpSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const SIZES = [[402, 874], [700, 900], [1100, 430], [1486, 900], [1920, 1000], [1100, 900]]; // the first is as narrow as a phone, the third as low as over its keyboard
const USUAL = SIZES.at(-1);
const WIDE = [1920, 1000];
const LOOKS = ['Reader', 'Spine', 'Console'].flatMap((look) => ['Standard', 'Wide', 'Full'].map((width) => [look, width]));
const FREE = 16; // px before the zoom that a line wider than the card leaves on both sides of its pane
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
const [TRAY, HELPER] = ['Read the form in the background', 'Read the form and say what it asks for.'];
const MODEL = 'stand-in-with-a-long-name'; // so that the line needs more than the card's width
const LIMITS = Object.fromEntries([['5h', '0.12', 3], ['7d', '0.74', 50]].flatMap(([name, used, hours]) => [[`anthropic-ratelimit-unified-${name}-utilization`, used], [`anthropic-ratelimit-unified-${name}-reset`, String(Math.floor(Date.now() / 1000) + hours * 3600 + 1800)]]));
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const until = async (ready, limit) => {
  for (const end = Date.now() + limit; Date.now() < end; await pause(200)) if (await ready()) return true;
  return false;
};

/** A model that ticks one row and then keeps the program waiting. Asked for a tray, it starts a job and a helper that wait too. */
async function standIn() {
  let asked = 0;
  const [free, over] = [Promise.withResolvers(), Promise.withResolvers()]; // the main agent, the helper
  const CALLS = {
    tick: [['bash', { command: 'cp ../half.md plans/signup-page.md' }]],
    tray: [['bash', { command: 'sleep 20 &' }], ['task', { context: '# Goal\nRead the form.', tasks: [{ name: 'FormReader', task: HELPER, solutionSpace: 'one look' }] }]],
  };
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', async () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      asked += 1;
      const { messages } = JSON.parse(body);
      const said = JSON.stringify(messages.at(-1).content);
      if (messages.every(({ role }) => role !== 'assistant') && said.includes(HELPER)) await over.promise;
      const calls = asked === 1 ? CALLS.tick : messages.at(-1).role === 'user' && said.includes(TRAY) ? CALLS.tray : null;
      if (asked === 2) await free.promise;
      const delta = calls
        ? { role: 'assistant', tool_calls: calls.map(([name, input], index) => ({ index, id: `call_${asked}_${index}`, type: 'function', function: { name, arguments: JSON.stringify(input) } })) }
        : { role: 'assistant', content: 'That is all for now.' };
      const send = (choice, extra = {}) => response.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: MODEL, choices: [choice], ...extra })}\n\n`);
      response.writeHead(200, { 'content-type': 'text/event-stream', ...LIMITS });
      send({ index: 0, delta, finish_reason: null });
      send({ index: 0, delta: {}, finish_reason: calls ? 'tool_calls' : 'stop' }, { usage: { prompt_tokens: 53000, completion_tokens: 100, total_tokens: 53100 } });
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, asked: () => asked, release: free.resolve, finish: over.resolve, close: () => { server.closeAllConnections(); server.close(); } };
}

mkdirSync(scratch, { recursive: true });
const root = mkdtempSync(join(scratch, 't-'));
const [home, cwd, config, shots] = ['home', 'work', 'conf', 'shots'].map((part) => join(root, part));
const agent = join(home, '.omp', 'agent');
for (const folder of [join(cwd, 'plans'), agent, config]) mkdirSync(folder, { recursive: true });
cpSync(join(dirname(ENTRY), '..', 'skills'), join(agent, 'skills'), { recursive: true }); // for `/skill:`
const [control, daemon] = ['c.sock', 'd.sock'].map((name) => join(root, name));
if (Buffer.byteLength(control) > 90) throw new Error(`${scratch} is too long for a socket; take a folder such as /tmp/litpi-qa-tern`);
writeFileSync(join(cwd, 'plans', 'signup-page.md'), plan(' '));
writeFileSync(join(root, 'half.md'), plan('x'));
writeFileSync(join(config, 'settings.json'), JSON.stringify({ font_size: 14, onboarding: false }));
// The settings of a chat's look cannot be typed, so a package of commands sets them.
const looks = join(root, 'qalooks');
mkdirSync(looks);
writeFileSync(join(looks, 'plugin.toml'), 'schema = 1\nid = "qalooks"\nname = "Looks"\nversion = "1"\nwindow = "window.luau"\n');
writeFileSync(join(looks, 'window.luau'), LOOKS.map(([look, width]) => `tern.command({ id = "${look}${width}", title = "${look} ${width}", run = function(cx) cx.settings:set_many({ surface_chat = "${look}", chat_width = "${width}" }) end })\n`).join(''));
const model = await standIn();
const entry = { id: MODEL, name: MODEL, contextWindow: 128000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
writeFileSync(join(agent, 'models.yml'), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
writeFileSync(join(agent, 'config.yml'), JSON.stringify({ startup: { setupWizard: false, checkUpdate: false } }));
const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`;
const start = join(root, 'omp.sh'); // Tern without a window gives its shells a HOME of its own
writeFileSync(start, `cd ${quote(cwd)} && git init -q -b feat/sign-up-form-errors && HOME=${quote(home)} PI_CODING_AGENT_DIR=${quote(agent)} PI_OFFLINE=1 OMP_SKIP_SETUP=1 exec ${quote(omp)} --yolo --no-title --no-lsp --no-extensions --model local/${MODEL} -e ${quote(ENTRY)} 2>${quote(join(root, 'omp.err'))}\n`);
const env = { PATH: `${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin:/usr/sbin`, HOME: home, TMPDIR: root, LANG: 'en_US.UTF-8', SHELL: '/bin/sh', TERN_CONFIG_DIR: config, TERN_DAEMON_SOCKET: daemon };

const ran = promisify(execFile);
const ctl = async (...words) => JSON.parse((await ran(tern, ['ctl', '--control', control, ...words], { env, maxBuffer: 1 << 26 })).stdout);
const boxes = async (selector) => (await ctl('dump', selector)).elements.filter(({ visible }) => visible);
const words = async (selector) => (await ctl('tree', selector)).nodes.map(({ text }) => text ?? '').join(' ').replaceAll(/\s+/gu, ' ');
const lines = [];
const check = (label, wrong) => { lines.push(`${wrong.length ? 'FAIL' : 'PASS'} | ${label}${wrong.length ? ` | ${wrong.join('; ')}` : ''}`); };

/** Where the row of facts begins and ends, and how much Tern enlarges it. */
async function ends() {
  const [first] = await boxes('[data-role="litpi.row"] [data-role="litpi.pill-lit"]');
  const facts = await boxes('[data-role="litpi.row"] [data-role="litpi.piece"]');
  return [first.rect[0], Math.max(...facts.map(({ rect: [at, , long] }) => at + long)), first.rect[3] / 16.5];
}
/** The frame of the input. The look Console draws it narrower than its part of the chat, which is as wide as the pane. */
async function frame() {
  const [region] = await boxes('.sf-dock');
  return (await boxes(region.path.includes('sf-chat-console') ? '[data-role="omp.composer.line"]' : '[data-role^="omp.editor"]'))[0];
}
/** What is wrong with LitPi's parts as they stand on the screen now. `one`: whether the pane has room for all facts in one row. */
async function faults(height, one = null) {
  const wrong = [];
  const [input] = await boxes('[data-role^="omp.editor"]');
  const [pane] = await boxes('.tn-body');
  const [card] = await boxes('[data-role="litpi.card"]');
  const [first] = await boxes('[data-role="litpi.row"] [data-role="litpi.pill-lit"]');
  const zoom = (first?.rect[3] ?? 16.5) / 16.5;
  if (card && card.rect[1] + card.rect[3] > input.rect[1]) wrong.push('litpi.card lies under the input');
  for (const { rect: [, top, wide] } of await boxes('.sf-dock .sf-rows')) wrong.push(`the ${top < input.rect[1] ? 'card above' : 'line below'} the input is drawn as terminal rows and cut at ${wide} px`);
  for (const part of ['card', 'row']) {
    const [box] = await boxes(`[data-role="litpi.${part}"]`);
    if (!box) { wrong.push(`litpi.${part} is not there`); continue; }
    const [, y, , high] = box.rect;
    // The box of the line begins three cells left of its first letter, where the bars before its rows are cut off, and ends as far
    // left of the room for its last one.
    const [x, end] = [box.rect[0], box.rect[0] + box.rect[2] + (part === 'row' ? 23.4 * zoom : 0)];
    if (height < 460 && high > 32) wrong.push(`litpi.${part} is ${high} px high in a low window, and one row is enough`);
    if (y < 0 || y + high > height) wrong.push(`litpi.${part} leaves the window`);
    const out = (await boxes(`[data-role="litpi.${part}"] *`))
      .filter(({ path }) => !/\.sf-spin[^>]*>/u.test(path)) // the frames of a waiting sign stand in a row behind a window of one
      .filter(({ rect: [left, up, w, h] }) => left < x - 1 || up < y - 1 || left + w > end + 1 || up + h > y + high + 1)
      .filter(({ rect: [, up] }) => height >= 460 || up < y + high - 1); // in a low window the rows below the first are cut off whole
    if (out.length > 0) wrong.push(`${out.length} pieces leave litpi.${part}, the first is ${out[0].path.split('>').at(-1)}`);
  }
  if (!first || !card) return wrong;
  const facts = await boxes('[data-role="litpi.piece"]');
  const [[from, to], cardFrom, own] = [await ends(), card.rect[0], await frame()];
  const [left, right] = [from - pane.rect[0], pane.rect[0] + pane.rect[2] - to];
  const rows = new Set(facts.map(({ rect }) => Math.round(rect[1]))).size;
  if (first.rect[1] < input.rect[1] + input.rect[3]) wrong.push('the line does not stand below the input');
  const bar = Math.max(...(await boxes('[data-role^="omp.editor"] > .sf-row')).map(({ rect: [, top, , long] }) => top + long));
  if (first.rect[1] < bar) wrong.push(`the line begins ${Math.round(bar - first.rect[1])} px above the end of the bar under the input`);
  if (own.path !== input.path && Math.max(Math.abs(cardFrom - own.rect[0]), Math.abs(cardFrom + card.rect[2] - own.rect[0] - own.rect[2])) > 2) {
    wrong.push(`the card goes from ${Math.round(cardFrom)} to ${Math.round(cardFrom + card.rect[2])}, the input from ${Math.round(own.rect[0])} to ${Math.round(own.rect[0] + own.rect[2])}`);
  }
  if (left < 0 || right < 0) wrong.push('the line leaves the window');
  if (from > cardFrom + 1.5) wrong.push(`the line begins ${Math.round(from - cardFrom)} px right of the card's left edge`);
  if (one === false && rows === 1) wrong.push('the facts stand in one row, and the pane has no room for it');
  if (one && rows > 1) wrong.push(`the facts take ${rows} rows, and the pane has room for one`);
  if (rows > 1 && Math.abs(from - cardFrom) > 1.5) wrong.push('facts in several rows do not begin at the card\'s left edge');
  if (rows === 1 && to - from > card.rect[2] + 1.5) {
    if (Math.abs((from + to) / 2 - (own.rect[0] + own.rect[2] / 2)) > 1.5) wrong.push(`the line's middle is ${Math.round((from + to) / 2)}, the input's ${Math.round(own.rect[0] + own.rect[2] / 2)}`);
    if (Math.min(left, right) < FREE * zoom - 1.5) wrong.push(`the line leaves ${Math.round(Math.min(left, right))} px free, less than ${FREE}`);
  } else if (Math.abs(from - cardFrom) > 1.5) wrong.push(`the line begins at ${Math.round(from)}, the card at ${Math.round(cardFrom)}`);
  const [last] = await boxes('[data-role="litpi.last"] [data-role="litpi.corner"]');
  if (last && Math.abs(last.rect[0] - from) > 1.5) wrong.push('the last request does not begin where the facts begin');
  return wrong;
}
async function shoot(label, [width, height] = USUAL, one = null) {
  await ctl('size', String(width), String(height), '1');
  await pause(700); // the program answers the new size
  const name = `${label}-${width}x${height}`;
  const { png } = await ctl('shot', name);
  check(name, await faults(height, one));
  lines.push(`  ${png}`);
}
async function dressed(look, width) {
  await ctl('plugins', 'run', `plugin.qalooks.${look}${width}`);
  const there = await until(async () => {
    const [{ path }] = await boxes('.sf-dock');
    return path.includes(`sf-chat-${look.toLowerCase()}`) && (look === 'Console' || (/sf-width-(\w+)/u.exec(path)?.[1] ?? 'standard') === width.toLowerCase()); // Console has one width
  }, 5000);
  await pause(500); // the parts glide to their places
  return there;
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
  await ctl('plugins', 'load', looks);
  await dressed('Console', 'Standard');
  await shoot('console-start', WIDE, true); // facts that fit the card
  await dressed('Reader', 'Standard');

  await type('lit start work');
  if (!await until(() => model.asked() > 1, 20000)) throw new Error('the plan did not start');
  await pause(7000); // the picture of a `lit` prompt has gone by then
  for (const size of SIZES) await shoot('running', size, size[0] >= 1100);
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

  for (const font of [13, 15, 18]) {
    await ctl('font', String(font));
    for (const [look, width] of LOOKS) {
      if (!await dressed(look, width)) check(`${look} ${width}`, ['Tern did not take the look']);
      await shoot(`${look}-${width}-${font}`.toLowerCase(), WIDE, true);
      if (look === 'Console' && width !== 'Standard') await shoot(`${look}-${width}-${font}`.toLowerCase(), [700, 900]);
      if (width !== 'Standard') continue;
      // Just enough room for a line wider than the card, and a little less. The input's middle is not always the pane's.
      const [[from, to, zoom], own, [pane]] = [await ends(), await frame(), await boxes('.tn-body')];
      const off = Math.abs(own.rect[0] + own.rect[2] / 2 - pane.rect[0] - pane.rect[2] / 2);
      const need = Math.ceil(to - from + 2 * (FREE * zoom + off)) + 2; // the window is 2 px wider than the pane
      await shoot(`${look}-room-${font}`.toLowerCase(), [need + 3, 900], true);
      await shoot(`${look}-short-${font}`.toLowerCase(), [need - 3, 900], false);
      await shoot(`${look}-${width}-${font}`.toLowerCase(), [700, 900]);
    }
  }
  await ctl('font', '13');
  await dressed('Reader', 'Standard');

  model.release();
  await until(async () => (await words('[data-role="litpi.card"]')).includes('PAUSED'), 8000);
  await shoot('paused');

  await type(TRAY);
  const tray = async () => (await boxes('.sf-tray, .sf-tray-dots, .sf-tray-dotted')).length > 0;
  check('a job and a helper bring a tray', await until(tray, 15000) ? [] : ['there is none']);
  await pause(1500);
  await shoot('tray', WIDE, true);
  await shoot('tray');
  await shoot('tray', SIZES[0]);
  model.finish();
  check('what is done folds to dots', await until(async () => (await boxes('.sf-tray-dots')).length > 0, 40000) ? [] : ['there are none']);
  await pause(1500);
  await shoot('dots', WIDE, true);
  await shoot('dots', SIZES[0]);

  // A skill opened by its command brings the picture, in the middle of a sentence too; a quoted name does not.
  await ctl('size', ...USUAL.map(String), '1');
  for (const [label, prompt, name] of [
    ['a quoted command', 'what does `/skill:litpi-plan` do?', null],
    ['a command', '/skill:litpi-plan a page', 'plan'],
    ['a command in a sentence', 'look at the form with /skill:litpi-debug please', 'debug'],
  ]) {
    const asked = model.asked();
    await type(prompt);
    const read = await until(() => model.asked() > asked, 8000);
    await pause(1000);
    // Tern gives this part no role and paints its letters, so the name is read from the card's skills.
    const there = (await boxes('.sf-dock .sf-ansi')).length > 0;
    const card = await words('[data-role="litpi.card"]');
    const { png } = await ctl('shot', label.replaceAll(' ', '-'));
    check(`${label} brings ${name ? `the picture of ${name}` : 'no picture'}`, [!read && 'the model was not asked', name ? !there && 'there is none' : there && 'there is one', name && !card.includes(name) && `the card does not name ${name}`].filter(Boolean));
    lines.push(`  ${png}`);
  }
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
