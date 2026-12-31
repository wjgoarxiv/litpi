import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cells } from '../lib/card.mjs';
import { extensions } from '../lib/extras.mjs';
import { savedRound } from '../lib/round.mjs';
import { opening } from '../lib/mark.mjs';
import { screens, wrap } from '../lib/screens.mjs';
import { reasonOf } from '../lib/hosts.mjs';
import { setup } from '../lib/setup.mjs';
import { readState, settingsDir } from '../lib/state.mjs';

const HOST = fileURLToPath(new URL('./fixtures/stand-in-host.mjs', import.meta.url));
const COLOUR = { TERM: 'xterm-256color', COLORTERM: 'truecolor', LANG: 'en_US.UTF-8', LITPI_HUD_MOTION: 'off', LITPI_HUD_GLYPHS: 'square' };
const bare = (text) => text.replace(/\u001b\[[?\d;]*[A-Za-z]/gu, '');
const open = [];
afterEach(() => { for (const ui of open.splice(0)) ui?.close(); });

/** A screen of its own: what is written moves its cursor and stands in `lines()`, as in a terminal without wrapping. */
function desk({ cols = 104, rows = 44, env = {}, lock = 0, clamp = false } = {}) {
  const stdin = Object.assign(new PassThrough(), { isTTY: true, raw: [], setRawMode(on) { this.raw.push(on); } });
  const stdout = Object.assign(new EventEmitter(), { isTTY: true, columns: cols, rows, text: '', write(text) { this.text += text; widest = Math.max(widest, ...bare(text).split(/[\r\n]+/u).map(cells)); feed(text); } });
  const proc = Object.assign(new EventEmitter(), { pid: 4242, platform: 'linux', killed: [], kill(...what) { this.killed.push(what); } });
  const page = [];
  let [y, x, widest] = [0, 0, 0];
  const feed = (text) => {
    for (const [, count, code, letter] of text.matchAll(/\u001b\[([?\d;]*)([A-Za-z])|([\s\S])/gu)) {
      if (code === 'A') y = Math.max(clamp ? 0 : -1, y - Number(count));
      else if (code === 'J') { page.length = y; page[y] = ''; }
      else if (code === 'K') page[y] = (page[y] ?? '').slice(0, x);
      else if (letter === '\r') x = 0;
      else if (letter === '\n') { y += 1; page[y] ??= ''; }
      else if (letter) { page[y] = (page[y] ?? '').slice(0, x) + letter + (page[y] ?? '').slice(x + letter.length); x += letter.length; }
    }
    assert.ok(y >= 0, 'the cursor never leaves the page');
  };
  const ui = screens({ stdin, stdout, env: { ...COLOUR, ...env }, proc, lock });
  open.push(ui);
  return {
    ui, stdin, stdout, proc, widest: () => widest,
    lines: () => page.map((line) => line.trimEnd()), text: () => page.join('\n'),
    /** Presses keys one after another, each after the screen has settled. */
    async press(...keys) { for (const key of keys) { stdin.write(key); await new Promise((done) => { setTimeout(done, 5); }); } },
    async until(what) { for (const end = Date.now() + 15000; !what.test(page.join('\n')); await new Promise((done) => { setTimeout(done, 5); })) assert.ok(Date.now() < end, `${what} did not come:\n${page.join('\n')}`); },
  };
}
const [UP, DOWN, RIGHT, LEFT, ENTER, STOP] = ['\u001b[A', '\u001b[B', '\u001b[C', '\u001b[D', '\r', '\u0003'];
const THREE = { name: 'Programs', title: 'Where to?', step: '1/3', text: 'Both are here.', options: [{ value: 'a', label: 'both', about: 'all of it' }, { value: 'b', label: 'pi', about: '~/bin/pi' }, { value: 'c', label: 'oh-my-pi', about: '~/bin/omp' }] };
const YESNO = { name: 'Skills', title: 'Add them?', text: 'x', initial: 1, yesNo: ['all', 'later'] };

test('screens are for a person at a real terminal; everyone else gets the plain lines', () => {
  assert.ok(desk().ui);
  for (const env of [{ CI: '1' }, { TERM: 'dumb' }, { LANG: 'C' }, { LC_ALL: 'POSIX' }]) assert.equal(desk({ env }).ui, null, JSON.stringify(env));
  assert.equal(desk({ cols: 39 }).ui, null);
  assert.equal(desk({ rows: 11 }).ui, null);
  assert.ok(desk({ env: { LANG: '' } }).ui, 'nothing said about letters is no reason');
  assert.equal(screens({ stdin: new PassThrough(), stdout: process.stdout, env: {} }), null);
});
test('a choice: arrows, numbers and Enter, and one line is left of it', async () => {
  for (const [keys, value, told] of [[[ENTER], 'a', 'both'], [[DOWN, ENTER], 'b', 'pi'], [[UP, ENTER], 'c', 'oh-my-pi'], [['2', ENTER], 'b', 'pi'], [['9', 'x', ENTER], 'a', 'both']]) {
    const { ui, press, text, lines } = desk();
    const answer = ui.choose(THREE);
    assert.match(text(), /╭─.*LIT.* · Where to\? ─+.*YOUR TURN 1\/3.*─╮/u);
    assert.match(text(), /▸ 1 +both +all of it · default/u);
    await press(...keys);
    assert.equal(await answer, value);
    assert.deepEqual(lines().filter(Boolean), [` ✓ Programs      ${told}`]);
  }
});
test('yes and no answer at once, the default is marked, and Ctrl-C is no answer', async () => {
  for (const [key, value, told] of [['y', true, '✓ Skills        Yes'], ['n', false, '✓ Skills        No'], [ENTER, false, '✓ Skills        No'], [STOP, null, '✗ Skills        stopped']]) {
    const { ui, press, text } = desk();
    const answer = ui.choose(YESNO);
    assert.match(text(), /▸ n +No +later · default/u);
    await press(key);
    assert.equal(await answer, value);
    assert.ok(text().includes(told), text());
  }
});
test('the dial: five points, one point, a typed number and off, between 0 and 95', async () => {
  for (const [keys, initial, value] of [[[ENTER], 'off', 'off'], [[RIGHT, RIGHT, UP, ENTER], 'off', '11'], [['4', '0', ENTER], 'off', '40'], [['9', '9', ENTER], 'off', '95'], [[LEFT, ENTER], '42', '40'], [['o', ENTER], '42', 'off'], [[DOWN, ENTER], '1', 'off'], [[LEFT, LEFT, ENTER], '5', 'off'], [[STOP], '40', null]]) {
    const { ui, press } = desk();
    const answer = ui.dial({ name: 'Handoff note', title: 'When?', text: 'x', initial });
    await press(...keys);
    assert.equal(await answer, value, keys.join(' '));
  }
  const { ui, press, text } = desk();
  ui.dial({ name: 'Handoff note', title: 'When?', text: 'x', initial: 'off' });
  assert.match(text(), /│ off [\s\S]*40 is a good start/u);
  await press('4', '0');
  assert.match(text(), /40%[\s\S]*handoff@40%/u, 'the status line shows it as it will be');
});
test('a key that was typed before the question was there answers nothing', async () => {
  const { ui, press, text } = desk({ lock: 60 });
  const first = ui.choose(YESNO);
  await press('y', ENTER);
  assert.match(text(), /YOUR TURN/u);
  await new Promise((done) => { setTimeout(done, 70); });
  await press('y');
  assert.equal(await first, true);
  const second = ui.choose(YESNO);
  await press(ENTER); // the Enter that belongs to the y before
  assert.match(text(), /YOUR TURN/u);
  await press(STOP);
  assert.equal(await second, null, 'but Ctrl-C always counts');
});
test('no row is wider than the window, in any size and colour depth', async () => {
  for (const env of [{}, { COLORTERM: '' }, { NO_COLOR: '1' }]) {
    for (const [cols, rows] of [[40, 12], [47, 24], [60, 30], [80, 24], [104, 44], [160, 50]]) {
      for (const round of [true, false]) {
        const { ui, press, widest, text, stdout } = desk({ cols, rows, env });
        ui.round = round;
        await ui.open('It uses the programs\' own commands. Settings go into ~/.litpi.');
        const long = { ...THREE, title: 'Where should all of this go, and why is this title so long?', options: THREE.options.map((one) => ({ ...one, about: '/a/very/long/path/that/has/no/end/and/does/not/fit/in/a/small/window/bin/pi · LitPi 0.1.0 is in pi' })) };
        for (const ask of [() => ui.choose(long), () => ui.dial({ name: 'Note', title: 'When?', text: 'Some words about it.', initial: '40' })]) {
          const answer = ask();
          await press(ENTER);
          await answer;
        }
        const work = ui.work({ title: 'LitPi goes into pi and oh-my-pi', waits: true, steps: [{ name: 'pi', text: 'pi install npm:@litfamily/litpi', work: async () => 'ok' }, { name: 'oh-my-pi', text: 'omp plugin install @litfamily/litpi', work: async () => 'fail' }] });
        await press(ENTER);
        assert.equal(await work, true);
        ui.card({ title: 'LitPi is in', rows: [['ok', 'pi', 'LitPi 0.1.1 is in'], ['ok', 'round ends', ui.pill()]], last: 'Start again and type', command: 'lit doctor' });
        ui.note('Some more words that are too long for a small window and go on for a while, until it is enough.');
        assert.ok(widest() < cols, `${widest()} in ${cols}: ${text()}`);
        if (env.NO_COLOR) assert.doesNotMatch(stdout.text, /\u001b\[[\d;]*m/u);
        if (env.COLORTERM === '') assert.doesNotMatch(stdout.text, /[34]8;2;/u);
        ui.close();
      }
    }
  }
});
test('the opening fits every width, and a small window gets a smaller picture', () => {
  for (let cols = 38; cols <= 118; cols += 1) {
    for (const [rows, depth] of [[24, 24], [44, 24], [44, 0]]) for (const line of opening({ width: cols, rows, depth, version: '10.20.30' })) assert.ok(line.reduce((sum, { wide }) => sum + wide, 0) <= cols, `${cols}`);
  }
  const high = (width, rows) => opening({ width, rows, depth: 24, version: '1.0.0' }).length - 2;
  assert.deepEqual([high(100, 44), high(76, 44), high(75, 44), high(78, 24), high(43, 44)], [23, 23, 13, 13, 7]);
});
test('a window that changes its size gets the question again, whole', async () => {
  const { ui, press, stdout, text } = desk({ cols: 104, clamp: true }); // this page does not wrap its old rows, a terminal does
  const answer = ui.choose(THREE);
  stdout.columns = 50;
  stdout.text = '';
  stdout.emit('resize');
  assert.ok(bare(stdout.text).split('\r\n').every((line) => cells(line.replace('\r', '')) < 50));
  assert.match(text(), /Where to\?/u);
  await press(ENTER);
  assert.equal(await answer, 'a');
});
test('the terminal gets its cursor and its echo back at the end, at a signal and at Ctrl-C', async () => {
  const back = ({ stdin, stdout, proc }) => {
    assert.deepEqual([stdin.raw.at(-1), stdout.text.endsWith('\u001b[?25h')], [false, true]);
    assert.deepEqual([proc.eventNames(), stdout.eventNames(), stdin.listenerCount('keypress')], [[], [], 0]);
  };
  const one = desk();
  one.ui.choose(THREE);
  assert.equal(one.stdin.raw.at(-1), true);
  one.ui.close();
  one.ui.close();
  back(one);
  for (const name of ['SIGTERM', 'SIGHUP', 'SIGINT']) {
    const two = desk();
    two.ui.choose(THREE);
    two.proc.emit(name, name);
    back(two);
    assert.deepEqual(two.proc.killed, [[4242, name]]);
  }
  const three = desk();
  three.ui.work({ title: 'x', steps: [{ name: 'pi', text: 'pi install', work: () => new Promise(() => {}) }] });
  await three.press('y', ENTER, STOP);
  back(three);
  assert.deepEqual(three.proc.killed, [[0, 'SIGINT']], 'as the terminal itself would do it: to all that was started');
  assert.match(three.text(), /Stopped\./u);
});
test('while a program works the clock goes on', async () => {
  let time = 1000;
  const { stdin, stdout } = desk();
  const ui = screens({ stdin, stdout, env: COLOUR, proc: new EventEmitter(), now: () => time });
  open.push(ui);
  let end;
  const done = ui.work({ title: 'x', steps: [{ name: 'pi', text: 'pi install', work: () => new Promise((settle) => { end = settle; }) }] });
  assert.match(bare(stdout.text), /[-\\|/] pi  pi install · 0:00/u);
  time = 66000;
  stdout.emit('resize');
  assert.match(bare(stdout.text), /pi  pi install · 1:05/u);
  end('ok');
  assert.equal(await done, true);
  assert.match(bare(stdout.text), /✓ pi  pi install · 1:05/u);
});
test('wrap cuts only a word that is longer than the line', () => {
  assert.deepEqual(wrap('one two three', 7), ['one two', 'three']);
  assert.deepEqual(wrap('a /long/path/x b', 6), ['a', '/long/', 'path/x', 'b']);
  assert.deepEqual(wrap('한국어 글', 5), ['한국', '어 글']);
  assert.deepEqual(wrap('', 5), ['']);
});

// The whole way, with programs that stand in for pi and oh-my-pi.
const WINDOWS = process.platform === 'win32';
function box(...programs) {
  const top = mkdtempSync(join(tmpdir(), 'litpi-screens-'));
  const [home, bin, log] = ['home', 'bin', 'log'].map((name) => join(top, name));
  for (const folder of [home, bin]) mkdirSync(folder);
  for (const program of programs) {
    if (WINDOWS) writeFileSync(join(bin, `${program}.cmd`), `@"${process.execPath}" "${HOST}" ${program} %*\r\n`);
    else writeFileSync(join(bin, program), `#!/bin/sh\nexec '${process.execPath}' '${HOST}' ${program} "$@"\n`, { mode: 0o755 });
  }
  const { SystemRoot, ComSpec } = process.env;
  const env = { ...COLOUR, HOME: home, USERPROFILE: home, PATH: bin, STAND_IN_LOG: log, TERN_EXE: join(bin, 'tern'), ...(SystemRoot && { SystemRoot, ComSpec }) };
  return { home, env, ran: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []) };
}
test('install: four questions, the plan, the work and what came of it', async () => {
  const { home, env, ran } = box('pi', 'omp');
  const { ui, press, until, text } = desk();
  const done = setup('install', {}, { home, env, ui });
  await until(/YOUR TURN 1\/4/u);
  assert.match(text(), /no LitPi yet · \S/u);
  await press(ENTER);
  await until(/YOUR TURN 2\/4/u);
  await press('4', '0', ENTER);
  await until(/YOUR TURN 3\/4/u);
  assert.match(text(), /How should the answers be worded\?[\s\S]*▸ 1 +as they come[^\n]*default[\s\S]*2 +ELI5[\s\S]*3 +ASD-STE100/u);
  await press('2', ENTER);
  await until(/YOUR TURN 4\/4/u);
  assert.match(text(), /17 skills[\s\S]*from github\.com\/wjgoarxiv\/wjgoarxiv-skills[\s\S]*about 40 MB/u);
  await press(ENTER);
  await until(/Enter runs this/u);
  assert.match(text(), /○ pi +pi install npm:@litfamily\/litpi[\s\S]*○ oh-my-pi +omp plugin install @litfamily\/litpi/u);
  assert.deepEqual(ran(), [], 'nothing runs before the plan was seen');
  assert.ok(!existsSync(join(home, '.litpi')));
  await press(ENTER);
  assert.equal(await done, 0);
  assert.deepEqual(ran(), ['pi install npm:@litfamily/litpi', 'omp plugin install @litfamily/litpi']);
  assert.match(text(), /LitPi is in ─[\s\S]*✓ pi +LitPi 9\.9\.9 is in[\s\S]*✓ handoff note +at 40% of the context[\s\S]*✓ answers +ELI5: [\s\S]*· helper model +the one of the conversation\. To choose another, sign in[\s\S]*round ends[\s\S]*extensions install --all[\s\S]*Quit pi and oh-my-pi if open, start again and type +lit doctor/u);
  assert.deepEqual(readState(settingsDir(join(home, '.litpi'))).handoff, { on: true, percent: 40 });
  assert.equal(readState(settingsDir(join(home, '.litpi'))).style, 'eli5');
  assert.equal(JSON.parse(readFileSync(join(home, '.litpi/extensions.json'), 'utf8')).declined, true);
  // The second time it knows what is there, and does not ask for the skills again.
  const again = desk();
  const second = setup('install', {}, { home, env, ui: again.ui });
  await again.until(/YOUR TURN 1\/3/u);
  assert.match(again.text().replace(/[│\s]+/gu, ' '), /has LitPi 9\.9\.9/u);
  await again.press(STOP);
  assert.equal(await second, 1);
  assert.match(again.text(), /Stopped\. Nothing was changed\./u);
});
test('the list in Tern: a no is the default, a yes is a step of the plan', async () => {
  for (const [key, plan, row] of [[ENTER, /^(?![\s\S]*tern plugin install)/u, /· list in Tern +not added\. Later: /u], ['y', /○ list in Tern +tern plugin install /u, /✓ list in Tern +added to the sidebar/u]]) {
    const { home, env } = box('pi', 'tern');
    const { ui, press, until, text } = desk();
    const done = setup('install', { 'auto-handoff': '40', style: 'off' }, { home, env, ui });
    await until(/YOUR TURN 1\/2/u);
    assert.match(text(), /List the chats in the sidebar of Tern\?/u);
    await press(key);
    await until(/YOUR TURN 2\/2/u);
    await press('n');
    await until(/Enter runs this/u);
    assert.match(text(), plan);
    await press(ENTER);
    assert.equal(await done, 0, text());
    assert.match(text(), row);
  }
});
test('the pill is asked about where only the eye can settle it, and Enter without a look is the safe answer', async () => {
  const at = (home) => savedRound(settingsDir(join(home, '.litpi')));
  for (const [keys, saved, told] of [[[ENTER], 'square', /round ends +square: you did not see them in this terminal\. To change it, [\s\S]*run npx/u], [['y'], 'round', /✓ round ends +\ue0b6 LitPi \ue0b4/u], [[STOP], undefined, /round ends +square: over SSH/u]]) {
    const { home, env } = box('pi');
    const { ui, press, until, text } = desk();
    const there = { ...env, LITPI_HUD_GLYPHS: '', SSH_TTY: '/dev/ttys1' };
    const done = setup('install', { 'auto-handoff': '40', style: 'off' }, { home, env: there, ui });
    await until(/YOUR TURN/u);
    await press('n');
    await until(/Enter runs this/u);
    await press(ENTER);
    await until(/Are both ends of this pill round\?/u);
    assert.match(text(), /\ue0b6 LitPi \ue0b4[\s\S]*▸ n +No +boxes or something else · default/u);
    await press(...keys);
    assert.equal(await done, 0);
    assert.match(text().replace(/[│\s]+/gu, ' '), new RegExp(told.source.replaceAll(' +', ' '), 'u'));
    assert.equal(at(home)['ssh xterm-256color'], saved);
  }
});
test('a long list moves with the marked entry', async () => {
  const options = Array.from({ length: 40 }, (_, k) => ({ value: k, label: `model-${k}`, about: k % 2 ? 'fast' : 'slow' }));
  const { ui, press, text, lines } = desk({ rows: 20 });
  const answer = ui.choose({ name: 'Model', title: 'Which model?', text: 'x', options });
  assert.match(text(), /▸ +model-0 [\s\S]*1 of 40/u);
  assert.ok(lines().filter(Boolean).length < 20);
  await press(...Array(20).fill(DOWN));
  assert.match(text(), /model-16 [\s\S]*▸ +model-20 [\s\S]*21 of 40/u);
  await press(UP, ENTER);
  assert.equal(await answer, 19);
});
test('letters narrow a long list, and one that nothing fits is not taken', async () => {
  const options = Array.from({ length: 40 }, (_, k) => ({ value: k, label: `${k % 2 ? 'odd' : 'even'}/m-${k}`, about: '' }));
  const { ui, press, text } = desk({ rows: 24 });
  const answer = ui.choose({ name: 'Model', title: 'Which model?', text: 'x', options });
  await press('o', 'd', 'd');
  assert.match(text(), /▸ +odd\/m-1 [\s\S]*1 of 20 with "odd"/u);
  await press('q', '\u007f', DOWN);
  assert.match(text(), /2 of 20 with "od"/u);
  await press(ENTER);
  assert.equal(await answer, 3);
});
test('the model of the helpers: what each program offers, and what is chosen is kept', async () => {
  const { home, env } = box('pi', 'omp');
  const there = { ...env, STAND_IN_MODELS_PI: 'one/small one/large two/large', STAND_IN_MODELS_OMP: 'one/small one/large' };
  const { ui, press, until, text } = desk();
  const done = setup('install', { 'auto-handoff': 'off', style: 'off' }, { home, env: there, ui });
  await until(/YOUR TURN 1\/3/u);
  await press(ENTER);
  await until(/YOUR TURN 2\/3/u);
  assert.match(text(), /signed in to[\s\S]*▸ 1 +same as the conversation[^\n]*default[\s\S]*2 +one +2 models +│[\s\S]*3 +two +1 model, only in pi/u);
  await press('2', ENTER);
  await until(/Which model of one\?/u);
  assert.match(text(), /YOUR TURN 2\/3[\s\S]*▸ 1 +small[\s\S]*2 +large/u);
  await press(ENTER);
  await until(/YOUR TURN 3\/3/u);
  await press(ENTER);
  await until(/Enter runs this/u);
  await press(ENTER);
  assert.equal(await done, 0);
  assert.match(text(), /✓ helper model +one\/small/u);
  assert.equal(readState(settingsDir(join(home, '.litpi'))).helperModel, 'one/small');
  // The next install starts at that model; `same` takes it away again, and an update leaves it.
  const again = desk();
  const second = setup('install', { 'auto-handoff': 'off', style: 'off' }, { home, env: there, ui: again.ui });
  await again.until(/YOUR TURN 1\/2/u);
  await again.press(ENTER);
  await again.until(/YOUR TURN 2\/2/u);
  assert.match(again.text(), /▸ 2 +one[^\n]*default/u);
  await again.press(STOP);
  assert.equal(await second, 1);
  assert.equal(await setup('install', { yes: true, 'helper-model': 'same' }, { home, env: there, say() {} }), 0);
  assert.equal(readState(settingsDir(join(home, '.litpi'))).helperModel, null);
});
test('Ctrl-C at the plan changes nothing', async () => {
  const { home, env, ran } = box('pi');
  const { ui, press, until } = desk();
  const done = setup('install', { 'auto-handoff': '40', style: 'eli5', 'helper-model': 'a/b' }, { home, env, ui });
  await until(/YOUR TURN/u);
  await press('n');
  await until(/Enter runs this/u);
  await press(STOP);
  assert.equal(await done, 1);
  assert.deepEqual([ran(), existsSync(join(home, '.litpi'))], [[], false]);
});
test('a program that fails is named, and what it said is shown', async () => {
  const { home, env } = box('pi', 'omp');
  const { ui, text } = desk();
  assert.equal(await setup('install', { yes: true }, { home, env: { ...env, STAND_IN_FAILS: 'npm:' }, ui }), 1);
  assert.match(text(), /What pi said:\n +stand-in: no network[\s\S]*NOT DONE[\s\S]*✗ pi +LitPi is not in it: stand-in: no network[\s\S]*✓ oh-my-pi +LitPi 9\.9\.9 is in[\s\S]*To try again: +pi install npm:@litfamily\/litpi/u);
});
test('an install that fails over an older version says that the old one is still there, and still asks about the round ends', async () => {
  const { home, env } = box('pi', 'omp');
  const there = { ...env, LITPI_HUD_GLYPHS: '', SSH_TTY: '/dev/ttys1' };
  await setup('install', { yes: true }, { home, env: { ...there, STAND_IN_VERSION: '0.1.0' }, say() {} });
  const { ui, press, until, text } = desk();
  const done = setup('install', { 'auto-handoff': 'off', style: 'off' }, { home, env: { ...there, STAND_IN_FAILS: 'install' }, ui });
  await until(/YOUR TURN 1\/2/u);
  await press(ENTER);
  await until(/YOUR TURN 2\/2/u);
  await press('n');
  await until(/Enter runs this/u);
  await press(ENTER);
  await until(/Are both ends of this pill round\?/u);
  await press('y');
  assert.equal(await done, 1);
  assert.match(text(), /NOT DONE[\s\S]*✗ pi +still LitPi 0\.1\.0: stand-in: no network[\s\S]*✗ oh-my-pi +still LitPi 0\.1\.0: stand-in: no network[\s\S]*✓ round ends/u);
  assert.equal(savedRound(settingsDir(join(home, '.litpi')))['ssh xterm-256color'], 'round');
});
test('a program that ends with an error although the version is in: done, and the error is shown', async () => {
  const { home, env } = box('pi', 'omp');
  assert.equal(await setup('install', { yes: true }, { home, env, say() {} }), 0);
  const { ui, text } = desk();
  assert.equal(await setup('install', { yes: true, 'auto-handoff': '40' }, { home, env: { ...env, STAND_IN_FAILS: 'install' }, ui }), 0);
  assert.match(text().replace(/[│\s]+/gu, ' '), /What pi said: stand-in: no network.*DONE ✓.*✓ pi LitPi 9\.9\.9 is in, although pi ended with an error: stand-in: no network/u);
  assert.equal(readState(settingsDir(join(home, '.litpi'))).handoff.percent, 40);
  const lines = [];
  assert.equal(await setup('install', { yes: true }, { home, env: { ...env, STAND_IN_FAILS: 'install' }, say: (line) => lines.push(line) }), 0);
  assert.match(lines.join('\n'), /pi: LitPi 9\.9\.9 is in, although pi ended with an error\n/u);
});
test('--round-ends answers the question on the round ends, also with --yes', async () => {
  const { home, env } = box('pi');
  const there = { ...env, LITPI_HUD_GLYPHS: '', WSL_DISTRO_NAME: 'Ubuntu', TERM: 'xterm-256color' };
  const go = async (flags) => { const { ui, text } = desk(); assert.equal(await setup('install', { yes: true, ...flags }, { home, env: there, ui }), 0); return text().replace(/[│\s]+/gu, ' '); };
  assert.match(await go({}), /· round ends square: .* install --yes --round-ends round/u);
  assert.match(await go({ 'round-ends': 'round' }), /✓ round ends \ue0b6 LitPi \ue0b4/u);
  assert.match(await go({}), /✓ round ends/u);
  assert.match(await go({ 'round-ends': 'square' }), /· round ends square/u);
  await assert.rejects(go({ 'round-ends': 'oval' }), /round or square/u);
});
test('a program that ends well but keeps an older version is not called done', async () => {
  const { home, env } = box('pi');
  const { ui, text } = desk();
  assert.equal(await setup('install', { yes: true }, { home, env: { ...env, STAND_IN_VERSION: '0.1.1' }, ui }), 1);
  assert.match(text().replace(/[│\s]+/gu, ' '), /NOT DONE.*✗ pi still LitPi 0\.1\.1: npm does not hand out \d+\.\d+\.\d+ here yet\. Try again in a few minutes/u);
});
test('the round ends are asked about in a terminal that should draw them too, and a no counts there', async () => {
  const { home, env } = box('pi');
  const { ui, press, until, text } = desk();
  const there = { ...env, LITPI_HUD_GLYPHS: '', WT_SESSION: 'a' };
  const done = setup('install', { 'auto-handoff': 'off', style: 'off' }, { home, env: there, ui });
  await until(/YOUR TURN/u);
  await press('n');
  await until(/Enter runs this/u);
  await press(ENTER);
  await until(/Are both ends of this pill round\?/u);
  assert.match(text(), /▸ y +Yes +both ends are half circles · default/u);
  await press('n');
  assert.equal(await done, 0);
  assert.match(text().replace(/[│\s]+/gu, ' '), /round ends square: you did not see them in this terminal/u);
  assert.equal(savedRound(settingsDir(join(home, '.litpi')))['windows terminal'], 'square');
});
test('the reason in the card is the line that tells most', () => {
  assert.equal(reasonOf('npm warn old thing\nnpm error code ETARGET\nnpm error A complete log of this run is in: /x\n'), 'npm error code ETARGET');
  assert.equal(reasonOf('✘ Failed to install x: Error: bun install failed: Resolving\nerror: ConnectionRefused downloading x\n'), 'error: ConnectionRefused downloading x');
  assert.equal(reasonOf('Installing x...\nsomething odd\n\n'), 'something odd');
  assert.equal(reasonOf(''), '');
});
test('the icon font is a step of its own that never fails the install, and uninstall takes out what LitPi added', { skip: WINDOWS }, async (t) => {
  const { home, env } = box('pi');
  const own = Object.getOwnPropertyDescriptor(process, 'platform');
  t.after(() => { Object.defineProperty(process, 'platform', own); });
  Object.defineProperty(process, 'platform', { ...own, value: 'linux' });
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('no network here'); });
  const go = async (word) => {
    const { ui, text } = desk();
    assert.equal(await setup(word, { yes: true }, { home, env: { ...env, LITPI_HUD_GLYPHS: '' }, ui }), 0, text());
    return text();
  };
  assert.match(await go('install'), /LitPi is in ─[\s\S]*· icon font +failed, no network here/u);
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  const [folder, name] = [join(home, '.local/share/fonts'), 'SymbolsNerdFontMono-Regular.ttf'];
  for (const place of [folder, join(home, '.litpi')]) mkdirSync(place, { recursive: true });
  writeFileSync(join(folder, name), 'font');
  writeFileSync(join(home, '.litpi/fonts.json'), JSON.stringify({ files: [{ path: join(folder, name), sha256: createHash('sha256').update('font').digest('hex') }] }));
  assert.match(await go('uninstall'), /✓ icon font +removed, ~\/\.local/u);
  assert.equal(existsSync(join(folder, name)), false);
});
test('--yes asks nothing, a dry run runs nothing, and update and uninstall have the same card', async () => {
  const { home, env, ran } = box('pi', 'omp');
  const go = async (word, flags, more = {}) => {
    const { ui, text } = desk();
    assert.equal(await setup(word, flags, { home, env: { ...env, ...more }, ui }), 0, text());
    assert.doesNotMatch(text(), /YOUR TURN/u);
    return text();
  };
  assert.match(await go('install', { 'dry-run': true }), /pi install[\s\S]*Nothing was changed/u);
  assert.deepEqual(ran(), []);
  await go('install', { yes: true });
  assert.match(await go('update', { yes: true }, { STAND_IN_VERSION: '9.9.10' }), /LitPi 9\.9\.10 is in \(it was 9\.9\.9\)/u);
  assert.match(await go('uninstall', {}), /DONE ✓[\s\S]*✓ pi +LitPi is out[\s\S]*~\/\.litpi, and plans\//u);
});
test('the extra skills: the list by kind, and a no is the default', async () => {
  const { home, env } = box();
  const { ui, text } = desk({ rows: 60 });
  assert.equal(await extensions(['list'], {}, { home, env, ui }), 0);
  assert.match(text(), /17 SKILLS[\s\S]*○ lit-docx +Word documents[\s\S]*3d-plant/u);
  const two = desk();
  const done = extensions(['install', 'lit-docx'], {}, { home, env, ui: two.ui });
  await two.until(/Install 1 skill\?/u);
  await two.press(ENTER);
  assert.equal(await done, 0);
  assert.ok(!existsSync(join(home, '.agents')));
});
