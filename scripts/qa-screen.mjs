// The card and the status line on the real screens of pi and oh-my-pi, 120 and 52 columns wide, while a plan runs; and a run without a
// screen. A local stand-in model ticks one row and then keeps the program waiting until the screen is taken.
// usage: node scripts/qa-screen.mjs <folder with node_modules of both programs and bun> <scratch folder>
// Needs tmux. Pictures need Google Chrome; without it there are only the .html files.
// Each run gets a new HOME under the scratch folder and its own tmux server; no key, account or network is used.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'extensions', 'litpi.ts');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [hosts, scratch] = process.argv.slice(2);
if (!hosts || !scratch) throw new Error('usage: node scripts/qa-screen.mjs <hosts folder> <scratch folder>');
const modules = join(hosts, 'node_modules');
const bun = join(modules, 'bun/bin/bun.exe');
// A scratch folder inside a home with .agents/skills makes pi ask whether to trust the project, and the first line typed would answer that.
const PROGRAMS = {
  pi: { run: [process.execPath, join(modules, '@earendil-works/pi-coding-agent/dist/bundle/cli.js')], home: '.pi', models: 'models.json', settings: 'settings.json', flags: ['--no-approve'] },
  omp: { run: [bun, join(modules, '@oh-my-pi/pi-coding-agent/dist/cli.js')], home: '.omp', models: 'models.yml', settings: 'config.yml', flags: ['--yolo', '--no-title', '--no-lsp'] },
};
const plan = (second) => `# Signup page\n\n- [x] 1. Write the form\n- [${second}] 2. Check the e-mail address\n- [ ] 3. Show a clear error under each field\n`;
const LIMITS = Object.fromEntries([['5h', '0.12', 3], ['7d', '0.34', 50]].flatMap(([name, used, hours]) => [[`anthropic-ratelimit-unified-${name}-utilization`, used], [`anthropic-ratelimit-unified-${name}-reset`, String(Math.floor(Date.now() / 1000) + hours * 3600 + 1800)]]));
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
mkdirSync(scratch, { recursive: true });

/** Text with colour codes, as `tmux capture-pane -e` gives it, as a page. */
function page(text) {
  const base = ['#15161e', '#f7768e', '#9ece6a', '#e0af68', '#7aa2f7', '#bb9af7', '#7dcfff', '#a9b1d6', '#565f89', '#ff899d', '#9fe044', '#faba4a', '#8db0ff', '#c7a9ff', '#a4daff', '#c0caf5'];
  const from256 = (n) => {
    if (n < 16) return base[n];
    if (n > 231) return `rgb(${Array(3).fill(8 + (n - 232) * 10).join()})`;
    return `rgb(${[36, 6, 1].map((step) => [0, 95, 135, 175, 215, 255][Math.floor((n - 16) / step) % 6]).join()})`;
  };
  let style = {};
  const body = text.split(/(\u001b\[[\d;:]*m)/u).map((part) => {
    const codes = /^\u001b\[([\d;:]*)m$/u.exec(part)?.[1].split(/[;:]/u).map(Number);
    if (!codes) {
      const [ink, back] = style.swap ? [style.back ?? '#1a1b26', style.ink ?? '#c0caf5'] : [style.ink, style.back];
      const css = [ink && `color:${ink}`, back && `background:${back}`, style.bold && 'font-weight:bold', style.dim && 'opacity:.6'].filter(Boolean).join(';');
      return `<span style="${css}">${part.replace(/&/gu, '&amp;').replace(/</gu, '&lt;')}</span>`;
    }
    while (codes.length > 0) {
      const code = codes.shift();
      const side = code === 38 ? 'ink' : code === 48 ? 'back' : null;
      if (side) style[side] = codes.shift() === 5 ? from256(codes.shift()) : `rgb(${codes.splice(0, 3).join()})`;
      else if (code === 0) style = {};
      else if (code === 1) style.bold = true;
      else if (code === 2) style.dim = true;
      else if (code === 7) style.swap = true;
      else if (code === 22) Object.assign(style, { bold: false, dim: false });
      else if (code === 27) style.swap = false;
      else if (code === 39) delete style.ink;
      else if (code === 49) delete style.back;
      else if (code >= 30 && code < 38) style.ink = base[code - 30];
      else if (code >= 40 && code < 48) style.back = base[code - 40];
      else if (code >= 90 && code < 98) style.ink = base[code - 82];
      else if (code >= 100 && code < 108) style.back = base[code - 92];
    }
    return '';
  }).join('');
  return `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1a1b26;color:#c0caf5"><pre style="margin:16px;font:14px/18px 'JetBrainsMono Nerd Font Mono','D2CodingLigature Nerd Font Mono',Menlo,monospace">${body}</pre>`;
}

async function standIn() {
  let asked = 0;
  let noted = false;
  let release;
  const free = new Promise((done) => { release = done; });
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', async () => {
      if (!request.url.endsWith('/chat/completions')) { response.writeHead(404).end(); return; }
      asked += 1;
      noted ||= body.includes('the user wants a note at 40%');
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
  return { url: `http://127.0.0.1:${server.address().port}/v1`, asked: () => asked, noted: () => noted, release, close: () => { server.closeAllConnections(); server.close(); } };
}

async function setup(name, label) {
  const program = PROGRAMS[name];
  const root = mkdtempSync(join(scratch, `screen-${name}-${label}-`));
  const [home, cwd] = ['home', 'work'].map((part) => join(root, part));
  const agent = join(home, program.home, 'agent');
  for (const folder of [join(cwd, 'plans'), agent]) mkdirSync(folder, { recursive: true });
  cpSync(join(dirname(ENTRY), '..', 'skills'), join(agent, 'skills'), { recursive: true }); // for `/skill:`
  writeFileSync(join(cwd, 'plans', 'signup-page.md'), plan(' '));
  writeFileSync(join(root, 'half.md'), plan('x'));
  const model = await standIn();
  const entry = { id: 'stand-in', name: 'stand-in', contextWindow: 128000, maxTokens: 1024, input: ['text'], reasoning: false, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  writeFileSync(join(agent, program.models), JSON.stringify({ providers: { local: { baseUrl: model.url, api: 'openai-completions', apiKey: 'not-a-key', models: [entry] } } }));
  if (name === 'omp') writeFileSync(join(agent, program.settings), JSON.stringify({ startup: { setupWizard: false, checkUpdate: false } }));
  const env = { PATH: `${dirname(bun)}:${join(modules, '.bin')}:${process.env.PATH}`, HOME: home, TMPDIR: root, LANG: 'en_US.UTF-8', PI_OFFLINE: '1', OMP_SKIP_SETUP: '1', PI_CODING_AGENT_DIR: agent };
  return { root, cwd, env, model, args: [...program.run, ...program.flags, '--model', 'local/stand-in', '-e', ENTRY] };
}

async function screen(name, width) {
  const { root, cwd, env, model, args } = await setup(name, width);
  const socket = `litpi-${process.pid}-${name}-${width}`;
  const tmux = (...words) => spawnSync('tmux', ['-L', socket, '-f', '/dev/null', ...words], { encoding: 'utf8' });
  const see = (...words) => tmux('capture-pane', '-p', '-t', 'one', ...words).stdout;
  /** Waits until the screen has not changed for a second and `ready` agrees. */
  const settled = async (ready, limit) => {
    let before = null;
    let since = Date.now();
    for (const end = Date.now() + limit; Date.now() < end;) {
      const now = see();
      if (now !== before) { before = now; since = Date.now(); }
      if (ready(now) && Date.now() - since > 1000) return true;
      await pause(200);
    }
    return false;
  };
  const shots = [];
  const shoot = (label) => {
    const file = join(root, `${name}-${width}-${label}`);
    writeFileSync(`${file}.txt`, see());
    writeFileSync(`${file}.html`, page(see('-e')));
    if (existsSync(CHROME)) {
      spawnSync(CHROME, ['--headless=new', '--use-mock-keychain', '--password-store=basic', '--no-first-run', `--user-data-dir=${join(root, 'chrome')}`, '--hide-scrollbars', '--force-device-scale-factor=2',
        `--window-size=${Math.ceil(width * 8.43) + 40},${34 * 18 + 40}`, `--screenshot=${file}.png`, `file://${file}.html`], { timeout: 20000 });
    }
    shots.push(existsSync(`${file}.png`) ? `${file}.png` : `${file}.html`);
  };
  const vars = Object.entries({ ...env, TERM: 'screen-256color', COLORTERM: 'truecolor', LITPI_HUD_GLYPHS: 'round' }).map(([key, value]) => `${key}=${value}`);
  const checks = [];
  try {
    const started = tmux('new-session', '-d', '-s', 'one', '-x', String(width), '-y', '34', '-c', cwd, 'env', '-i', ...vars, ...args);
    if (started.status !== 0) throw new Error(`tmux: ${started.stderr}`);
    await settled((text) => text.trim().length > 0, 15000);
    for (const words of ['lit handoff auto on 40', 'lit start work']) {
      tmux('send-keys', '-t', 'one', '-l', words);
      await pause(500);
      tmux('send-keys', '-t', 'one', 'Enter');
      await pause(500);
    }
    // The wait animation never stands still, so this waits for the second question to the model instead.
    for (const end = Date.now() + 20000; Date.now() < end && model.asked() < 2;) await pause(100);
    await pause(1000);
    const running = see();
    shoot('running');
    const [one, two] = [see('-e'), (await pause(500), see('-e'))].map((text) => text.split('\n').filter((line) => /signup-page|skills/u.test(line)).join('\n'));
    checks.push(['the card moves while the plan runs', one !== two]);
    checks.push(['the running plan is on the screen', /signup-page ─+ WORK ●[\s\S]*task 2\/3[\s\S]*next ▸ 3\. Show/u.test(running)]);
    checks.push(['the status line has the context, the note and both windows', /ctx .*41%\/128k[\s\S]*handoff@40%[\s\S]*5h .*12% ↻ 3h[\s\S]*1w .*34% ↻ 2d/u.test(running)]);
    checks.push(['no note before the turn ends', !model.noted()]);
    model.release();
    await settled((text) => /PAUSED ●/u.test(text), 15000);
    const paused = see();
    checks.push(['the agent was asked for the note at 40%', model.noted()]);
    shoot('paused');
    await pause(20000); // it draws attention to itself for a while, then stands still
    const [then, later] = [see('-e'), (await pause(600), see('-e'))];
    checks.push(['a paused card comes to rest', then === later]);
    checks.push(['a paused plan is on the screen', /signup-page ─+ PAUSED ●[\s\S]*lit resume/u.test(paused)]);
    tmux('send-keys', '-t', 'one', '-l', '/skill:litpi-plan a page');
    await pause(500);
    tmux('send-keys', '-t', 'one', 'Enter');
    await pause(2000); // the picture stays for six seconds
    checks.push(['a skill opened by its command brings the picture', /LIT IGNITED · lit-plan/u.test(see())]);
    shoot('command');
  } finally {
    tmux('kill-server');
    model.close();
  }
  return [...checks.map(([label, ok]) => `${ok ? 'PASS' : 'FAIL'} | ${name} | ${width} columns | ${label}`), ...shots.map((shot) => `  ${shot}`)];
}

/** A single question in print mode, where nothing can be drawn. */
async function noScreen(name) {
  const { root, cwd, env, model, args } = await setup(name, 'none');
  model.release();
  const child = spawn(args[0], [...args.slice(1), '-p', 'lit debug the thing'], { cwd, env: { ...env, TERM: 'dumb' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output += data; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 25000);
  const code = await new Promise((done) => { child.on('close', done); });
  clearTimeout(timer);
  model.close();
  writeFileSync(join(root, 'output.txt'), output);
  const ok = code === 0 && output.includes('That is all for now.') && !/error|LitPi:/iu.test(output);
  return [`${ok ? 'PASS' : 'FAIL'} | ${name} | without a screen it works and says no error | exit ${code}`, `  ${join(root, 'output.txt')}`];
}

const lines = [];
lines.push(...(await Promise.all(Object.keys(PROGRAMS).flatMap((name) => [screen(name, 120), screen(name, 52), noScreen(name)]))).flat());
console.log(lines.join('\n'));
if (lines.some((line) => line.startsWith('FAIL'))) process.exitCode = 1;
