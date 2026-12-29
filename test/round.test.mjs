import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { looksOf } from '../lib/card.mjs';
import { examine } from '../lib/doctor.mjs';
import { iconFontHere, PILL_LEFT, PILL_RIGHT, roundHere as here, roundState as stateOf, savedRound, saveRound, terminalKey } from '../lib/round.mjs';
import { settingsDir, updateState } from '../lib/state.mjs';

const box = () => mkdtempSync(join(tmpdir(), 'litpi-'));
const put = (path) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, 'x'); };
const ITERM = { TERM: 'xterm-256color', TERM_PROGRAM: 'iTerm.app' };
const SSH = { SSH_CONNECTION: '1 2 3 4', TERM: 'xterm-256color' };
const none = () => assert.fail('the fonts were looked at');
// The computer that runs the tests must not decide them.
const roundHere = (env, more) => here(env, { platform: 'linux', ...more });
const roundState = (env, more) => stateOf(env, { platform: 'linux', ...more });

test('the two ends are the characters the card draws', () => {
  assert.deepEqual([PILL_LEFT, PILL_RIGHT].map((letter) => letter.codePointAt(0).toString(16)), ['e0b6', 'e0b4']);
});

test('terminals that draw the ends themselves', () => {
  for (const env of [
    { TERM_PROGRAM: 'ghostty', TERM: 'xterm-ghostty' }, { TERM_PROGRAM: 'WezTerm' }, { TERM_PROGRAM: 'vscode' },
    { TERM: 'xterm-kitty' }, { KITTY_WINDOW_ID: '1', TERM: 'xterm-256color' }, { WEZTERM_PANE: '0' }, { GHOSTTY_RESOURCES_DIR: '/x' }, { WT_SESSION: 'a' },
    // ssh hands TERM on, and an editor sets its own name on the far side
    { ...SSH, TERM: 'xterm-kitty' }, { ...SSH, TERM: 'xterm-ghostty' }, { ...SSH, TERM_PROGRAM: 'vscode' },
  ]) {
    assert.equal(roundState(env, { iconFont: none }).state, 'ready', JSON.stringify(env));
    assert.equal(roundHere(env, { saved: { [terminalKey(env)]: 'square' }, iconFont: none }), false, JSON.stringify(env)); // an old version of it does not
  }
  for (const env of [
    ITERM, { TERM_PROGRAM: 'Apple_Terminal' }, { TERM_PROGRAM: 'WarpTerminal' }, { TERM_PROGRAM: 'zed' }, { TERM: 'alacritty' }, { TERM: 'foot' }, {},
    // started from another terminal, whose own variables they still carry
    { TERM: 'alacritty', KITTY_WINDOW_ID: '1' }, { ...ITERM, GHOSTTY_RESOURCES_DIR: '/x' }, { TERM_PROGRAM: 'mintty', WT_SESSION: 'a' },
  ]) assert.equal(roundHere(env, { iconFont: false }), false, JSON.stringify(env));
});

test('the order: the variable, no colour, the terminal, the saved answer, the font', () => {
  const ghost = { TERM_PROGRAM: 'ghostty' };
  assert.equal(roundHere({ ...ghost, LITPI_HUD_GLYPHS: 'square' }, { iconFont: true }), false);
  assert.equal(roundHere({ ...ITERM, LITPI_HUD_GLYPHS: 'Round', NO_COLOR: '1' }, { saved: { 'iterm.app': 'square' }, iconFont: false }), true);
  assert.equal(roundHere({ ...ghost, LITPI_HUD_GLYPHS: 'odd' }, { iconFont: none }), true);
  for (const plain of [{ NO_COLOR: '1' }, { TERM: 'dumb' }]) assert.equal(roundHere({ ...ghost, ...plain }, { iconFont: none }), false);
  assert.equal(roundHere({ ...ghost, NO_COLOR: '' }, { iconFont: none }), true);
  assert.equal(roundHere(ITERM, { saved: { 'iterm.app': 'square' }, iconFont: none }), false);
  assert.equal(roundHere(ITERM, { saved: { 'iterm.app': 'round' }, iconFont: none }), true);
  assert.equal(roundHere(ITERM, { saved: { apple_terminal: 'square', 'ssh iterm.app': 'square' }, iconFont: true }), true);
  assert.equal(roundHere(ITERM, { iconFont: () => false }), false);
  assert.equal(roundHere({ TERM: 'linux' }, { iconFont: none }), false); // the console of a Linux machine uses no font files
});

test('over ssh only the terminal itself and a saved answer count', () => {
  for (const mark of ['SSH_CONNECTION', 'SSH_TTY', 'SSH_CLIENT']) assert.equal(roundHere({ TERM: 'xterm-256color', [mark]: 'x' }, { iconFont: none }), false);
  assert.equal(roundHere(SSH, { saved: { 'ssh xterm-256color': 'round' }, iconFont: none }), true);
  assert.equal(roundHere(SSH, { saved: { 'xterm-256color': 'round' }, iconFont: none }), false);
  const { state, why, fix } = roundState(SSH, { iconFont: none });
  assert.equal(state, 'square');
  assert.match(why, /SSH/u);
  assert.match(fix, /Nerd Font.*install --yes --round-ends round$/u);
});

test('in tmux the marks of the terminal can be old, so a saved answer goes before them', () => {
  const tmux = { TERM_PROGRAM: 'tmux', TERM: 'tmux-256color', GHOSTTY_RESOURCES_DIR: '/x' };
  assert.equal(roundHere(tmux, { iconFont: none }), true);
  assert.equal(roundState(tmux, { iconFont: none }).state, 'check');
  assert.equal(roundHere(tmux, { saved: { tmux: 'square' }, iconFont: none }), false);
  assert.equal(roundHere({ ...tmux, SSH_CONNECTION: 'x' }, { iconFont: none }), false);
  assert.equal(roundHere({ TERM_PROGRAM: 'ghostty', TERM: 'screen-256color' }, { saved: { ghostty: 'square' }, iconFont: none }), false); // an older tmux
  assert.equal(roundHere({ TERM_PROGRAM: 'tmux', TERM: 'xterm-256color' }, { iconFont: false }), false);
});

test('the name of a terminal', () => {
  assert.equal(terminalKey(ITERM), 'iterm.app');
  assert.equal(terminalKey({ TERM: 'xterm-256color' }), 'xterm-256color');
  assert.equal(terminalKey({ ...SSH, TERM_PROGRAM: 'WezTerm' }), 'ssh wezterm');
  assert.equal(terminalKey({}), 'unknown');
  // Its own mark names it where TERM is the same for many, but not in tmux, which carries old marks.
  assert.equal(terminalKey({ WT_SESSION: 'a' }), 'windows terminal');
  assert.equal(terminalKey({ KITTY_WINDOW_ID: '1', TERM: 'xterm-256color' }), 'kitty');
  assert.equal(terminalKey({ KITTY_WINDOW_ID: '1', TERM: 'alacritty' }), 'alacritty');
  assert.equal(terminalKey({ WT_SESSION: 'a', TERM: 'tmux-256color' }), 'tmux-256color');
  assert.ok(terminalKey({ TERM: 'x'.repeat(900) }).length < 80);
});

test('an answer is kept for each terminal, beside the other settings', async () => {
  const dir = settingsDir(box());
  await updateState(dir, () => ({ handoff: { on: true, percent: 40 } }));
  await saveRound(dir, ITERM, 'round');
  await saveRound(dir, { TERM: '__proto__' }, 'square');
  await saveRound(dir, { TERM_PROGRAM: 'Apple_Terminal' }, 'square');
  const saved = savedRound(dir);
  assert.deepEqual(Object.entries(saved), [['iterm.app', 'round'], ['__proto__', 'square'], ['apple_terminal', 'square']]);
  assert.equal(roundState(ITERM, { saved, iconFont: none }).state, 'ready');
  const no = roundState({ TERM_PROGRAM: 'Apple_Terminal' }, { saved, iconFont: none });
  assert.deepEqual([no.state, no.ask], ['square', true]);
  assert.match(no.fix, /Nerd Font.*install --yes --round-ends round$/u);
  assert.doesNotMatch(no.fix, /LITPI_/u);
  assert.equal(roundHere({ TERM: 'toString' }, { saved, iconFont: false }), false);
  await assert.rejects(saveRound(dir, ITERM, 'oval'), /round or square/u);
});

test('settings that cannot be read count as no answer', () => {
  const dir = settingsDir(box());
  assert.deepEqual(savedRound(dir), {});
  put(join(dir, '9.json'));
  assert.deepEqual(savedRound(dir), {});
});

test('an icon font is found by its file name, in the folders of Linux', () => {
  const home = box();
  const folder = join(home, '.local/share/fonts');
  const look = (env = {}, platform = 'linux') => iconFontHere({ home, env, platform, shared: [] });
  assert.equal(look(), false);
  for (const name of ['Menlo.ttf', 'DejaVuSansMono for Powerline.ttf', 'Nerd Font notes.txt', 'InfiniteNF.ttf']) put(join(folder, name));
  assert.equal(look(), false);
  symlinkSync(join(home, 'gone.ttf'), join(folder, 'HackNerdFont-Regular.ttf'));
  assert.equal(look(), false);
  put(join(folder, 'a/b/MesloLGS NF Regular.ttf'));
  assert.equal(look(), true);
  const data = box();
  assert.equal(look({ XDG_DATA_HOME: data }), false);
  put(join(data, 'fonts/SymbolsNerdFontMono-Regular.ttf'));
  assert.equal(look({ XDG_DATA_HOME: data }), true);
  assert.equal(look({ XDG_DATA_HOME: 'not/absolute' }), true);
  // These two take no other font than the one that is set in the terminal.
  put(join(home, 'Library/Fonts/HackNerdFont-Regular.ttf'));
  for (const platform of ['darwin', 'win32']) assert.equal(look({}, platform), false);
});

test('a font folder that cannot be read, or has no end, counts as none', () => {
  const home = box();
  const folder = join(home, '.local/share/fonts');
  put(join(folder, 'HackNerdFont-Regular.ttf'));
  const look = (more) => iconFontHere({ home, env: {}, platform: 'linux', shared: [], ...more });
  assert.equal(look({ most: 0 }), false);
  chmodSync(folder, 0);
  try { if (process.getuid?.() !== 0) assert.equal(look(), false); } finally { chmodSync(folder, 0o755); }
  assert.equal(look(), true);
  assert.equal(roundState(ITERM, { home, env: {} }).state, 'check'); // the home that was given is the one that is looked at
});

test('on macOS an installed font never decides, and is not looked for', () => {
  const mac = (env, more) => stateOf(env, { platform: 'darwin', iconFont: none, ...more });
  for (const env of [ITERM, { TERM_PROGRAM: 'Apple_Terminal' }, { TERM: 'alacritty' }, { TERM_PROGRAM: 'tmux' }]) {
    const { state, ask } = mac(env);
    assert.deepEqual([state, ask], ['square', true]);
    assert.equal(here(env, { platform: 'darwin', iconFont: none }), false);
  }
  assert.equal(mac({ TERM_PROGRAM: 'ghostty' }).state, 'ready');
  assert.equal(mac(ITERM, { saved: { 'iterm.app': 'round' } }).state, 'ready');
  assert.match(mac(ITERM).fix, /^turn on "Use built-in Powerline glyphs" .*, then run npx @litfamily\/litpi@latest install --yes --round-ends round$/u);
  assert.match(mac({ TERM_PROGRAM: 'Apple_Terminal' }).fix, /brew install --cask font-meslo-lg-nerd-font.*"MesloLGS Nerd Font".*--round-ends round$/u);
});

test('a Windows console without a name may be Windows Terminal, so the user is asked', () => {
  const { state, why, fix, ask } = roundState({}, { platform: 'win32', iconFont: none });
  assert.deepEqual([state, ask], ['square', true]);
  assert.match(why, /Windows Terminal.*1\.21/u);
  assert.equal(fix, 'run npx @litfamily/litpi@latest install --yes --round-ends round');
  // After a no there is something to change first.
  assert.match(roundState({}, { platform: 'win32', saved: { unknown: 'square' } }).fix, /^use Windows Terminal 1\.21 or newer, or .*Nerd Font.*--round-ends round$/u);
});

test('in WSL the terminal is a Windows program, so a font of Linux decides nothing', () => {
  const home = box();
  put(join(home, '.local/share/fonts/HackNerdFont-Regular.ttf'));
  for (const mark of [{ WSL_DISTRO_NAME: 'Ubuntu' }, { WSL_INTEROP: '/run/WSL/1_interop' }]) {
    const env = { TERM: 'xterm-256color', ...mark };
    assert.equal(iconFontHere({ home, env, platform: 'linux', shared: [] }), false);
    const { state, why, ask } = roundState(env, { iconFont: none });
    assert.deepEqual([state, ask], ['square', true]);
    assert.match(why, /Windows Terminal/u);
    assert.equal(roundState({ ...env, WT_SESSION: 'a' }, { iconFont: none }).state, 'ready');
    assert.equal(roundState(env, { saved: { 'xterm-256color': 'round' }, iconFont: none }).state, 'ready');
  }
});

test('ssh from Windows Terminal: its mark stays behind, so the ends are square and the user is asked', () => {
  const { state, why, ask } = roundState(SSH, { iconFont: none });
  assert.deepEqual([state, ask], ['square', true]);
  assert.match(why, /SSH/u);
});

test('each state says why, what to do, and whether only the eye can tell', () => {
  const state = (env, more) => {
    const { state, why, fix, ask } = roundState(env, { iconFont: false, ...more });
    return `${state}${ask ? ' ask' : ''}: ${why}; ${fix}`;
  };
  const xterm = { TERM: 'xterm-256color' };
  assert.equal(state({ TERM_PROGRAM: 'ghostty' }), 'ready: this terminal draws them itself; ');
  assert.match(state(xterm, { saved: { 'xterm-256color': 'round' } }), /^ready: /u);
  assert.match(state({ LITPI_HUD_GLYPHS: 'round' }), /^ready: LITPI_HUD_GLYPHS/u);
  assert.match(state(xterm, { iconFont: true }), /^check ask: .*restart.*Nerd Font/u);
  assert.match(state({ TERM: 'tmux-256color', KITTY_WINDOW_ID: '1' }), /^check ask: /u);
  assert.match(state({ TERM: 'tmux-256color' }), /^square ask: /u);
  assert.match(state(SSH), /^square ask: /u);
  assert.match(state(xterm, { saved: { 'xterm-256color': 'square' }, iconFont: true }), /^square ask: /u);
  assert.match(state({}, { platform: 'win32' }), /^square ask: .*Windows Terminal/u);
  assert.match(state(xterm), /^square: no icon font.*; run npx @litfamily\/litpi@latest update$/u);
  assert.match(state(xterm, { fontWhy: 'no network' }), /^square: .*no network.*update$/u);
  assert.match(state({ NO_COLOR: '1', LITPI_HUD_GLYPHS: 'round' }), /^square: NO_COLOR/u);
  assert.match(state({ TERM: 'dumb' }), /^square: TERM/u);
  assert.match(state({ LITPI_HUD_GLYPHS: 'square' }), /^square: LITPI_HUD_GLYPHS/u);
  assert.match(state({ TERM: 'linux' }, { iconFont: true }), /^square: .*console/u);
});

test('the card takes the saved answer and the font, and no answer without colour', () => {
  assert.equal(looksOf(ITERM, { saved: { 'iterm.app': 'round' }, iconFont: none }).round, true);
  assert.equal(looksOf(ITERM, { saved: {}, iconFont: true, platform: 'linux' }).round, true);
  assert.equal(looksOf(ITERM, { saved: {}, iconFont: true, platform: 'darwin' }).round, false);
  assert.equal(looksOf({ LITPI_HUD_GLYPHS: 'round', NO_COLOR: '1' }).round, false);
});

test('doctor has one line on round ends, with one thing to do', async () => {
  const [cwd, home] = [box(), box()];
  const look = (env) => examine({ cwd, home, env: { PATH: '', ...env }, node: '24.0.0' }).filter(([, text]) => text.startsWith('Round ends'));
  assert.deepEqual(look({ TERM_PROGRAM: 'ghostty' }), [['ok', 'Round ends: ready, this terminal draws them itself']]);
  assert.equal(look({ LITPI_HUD_GLYPHS: 'square' })[0][0], 'ok'); // that was the user's own choice
  const [[state, text], ...more] = look(SSH);
  assert.deepEqual([state, more.length], ['note', 0]);
  assert.match(text, /^Round ends: square, .*SSH.*\. To change it: /u);
  await saveRound(settingsDir(join(home, '.litpi')), SSH, 'round');
  assert.equal(look(SSH)[0][0], 'ok');
});

test('nothing a session loads can fetch the font', () => {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, next] of readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'(\.[^']+)'/gu)) walk(join(dirname(file), next));
  };
  walk(join(import.meta.dirname, '../extensions/litpi.ts'));
  assert.ok(seen.size > 10);
  assert.deepEqual([...seen].filter((file) => file.endsWith('icon-font.mjs')), []);
});
