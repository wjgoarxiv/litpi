// Whether the labels of the card get round ends, and why. Few fonts have these two characters, and a terminal that finds
// them nowhere shows boxes. A program cannot see that, so the user's own answer is kept.
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { RUN } from './hosts.mjs';
import { readState, updateState } from './state.mjs';

export const PILL_LEFT = '\ue0b6';
export const PILL_RIGHT = '\ue0b4';

export const overSsh = (env) => Boolean(env.SSH_CONNECTION || env.SSH_TTY || env.SSH_CLIENT);
export const glyphs = (env) => /^(?:round|square)$/iu.exec(env.LITPI_HUD_GLYPHS ?? '')?.[0].toLowerCase();
/** A program between the terminal and LitPi, which can move to another terminal while the session goes on. */
const between = (env) => env.TERM_PROGRAM === 'tmux' || /^(?:tmux|screen)/u.test(env.TERM) || Boolean(env.ZELLIJ);

/** Terminals that draw the two characters by themselves as they come, whatever the font. */
function drawsThem(env) {
  // ssh hands on TERM and nothing else, so these two names tell the terminal from any distance.
  if (/^xterm-(?:kitty|ghostty)$/u.test(env.TERM)) return true;
  if (env.TERM_PROGRAM && env.TERM_PROGRAM !== 'tmux') return /^(?:ghostty|wezterm|kitty|vscode)$/iu.test(env.TERM_PROGRAM);
  return Boolean(markOf(env));
}
/** Which of these terminals left its mark. One that was started from them carries the mark too, and is known by another TERM. */
const markOf = (env) => /^(?:$|xterm|tmux|screen)/u.test(env.TERM ?? '')
  && ((env.GHOSTTY_RESOURCES_DIR && 'ghostty') || (env.KITTY_WINDOW_ID && 'kitty') || (env.WEZTERM_PANE && 'wezterm') || (env.WT_SESSION && 'windows terminal'));

/** The short name of a terminal, under which the user's answer is kept. */
export const terminalKey = (env) => `${overSsh(env) ? 'ssh ' : ''}${(env.TERM_PROGRAM || (!between(env) && markOf(env)) || env.TERM || 'unknown').toLowerCase().slice(0, 64)}`;

/** The system the terminal runs on: that of WSL is a Windows program. */
export const systemOf = (env, platform) => (env.WSL_DISTRO_NAME || env.WSL_INTEROP ? 'win32' : platform);

/** The user's font folder, or null where a terminal takes only the font that is set in it. */
export function fontFolder({ home = homedir(), env = process.env, platform = process.platform } = {}) {
  if (['darwin', 'win32'].includes(systemOf(env, platform))) return null;
  return join(isAbsolute(env.XDG_DATA_HOME ?? '') ? env.XDG_DATA_HOME : join(home, '.local', 'share'), 'fonts');
}

/** Whether a font with these characters is installed, by its file name. Links are not followed. */
export function iconFontHere({ home = homedir(), env = process.env, platform = process.platform, most = 4000,
  shared = [join(home, '.fonts'), '/usr/local/share/fonts', '/usr/share/fonts'] } = {}) {
  const own = fontFolder({ home, env, platform });
  if (!own) return false;
  const folders = [own, ...shared].map((path) => ({ path, depth: 0 }));
  let seen = 0;
  for (const { path, depth } of folders) {
    let entries = [];
    try { entries = readdirSync(path, { withFileTypes: true }); } catch { /* not there, or not ours to read */ }
    for (const entry of entries) {
      seen += 1;
      if (seen > most) return false;
      if (entry.isDirectory() && depth < 3) folders.push({ path: join(path, entry.name), depth: depth + 1 });
      if (entry.isFile() && /nerd ?font.*\.(?:ttf|otf|ttc)$|[ _-]NF[MP]?[ _.-].*(?:ttf|otf|ttc)$/iu.test(entry.name)) return true;
    }
  }
  return false;
}

/** What gives this terminal the two characters. */
function setting(env, platform) {
  const name = platform === 'darwin' && env.TERM_PROGRAM;
  if (name === 'iTerm.app') return 'turn on "Use built-in Powerline glyphs" in iTerm2 under Settings > Profiles > Text';
  if (name === 'Apple_Terminal') return 'run "brew install --cask font-meslo-lg-nerd-font", pick "MesloLGS Nerd Font" in Terminal under Settings > Profiles > Text';
  const first = overSsh(env) ? '' : { linux: 'restart the terminal, or ', win32: 'use Windows Terminal 1.21 or newer, or ' }[platform] ?? '';
  return `${first}set the font of the terminal to a Nerd Font (nerdfonts.com)`;
}

/**
 * { state, why, fix, ask }: `ready`, `check` (round, but nobody has seen it yet) or `square`. `ask` is true where only the
 * user's eye can settle it. `saved` is what savedRound answers, `iconFont` a yes or no or a function that finds out, and
 * `fontWhy` why an icon font could not be added.
 */
export function roundState(env = process.env, { home, platform: own = process.platform, saved, iconFont = () => iconFontHere({ home, env, platform: own }), fontWhy } = {}) {
  const platform = systemOf(env, own);
  const known = (state, why, fix = '') => ({ state, why, fix, ask: false });
  const ask = (state, why, first = `${setting(env, platform)}, then `) => ({ state, why, fix: `${first}run ${RUN} install --yes --round-ends round`, ask: true });
  if (env.NO_COLOR) return known('square', 'NO_COLOR is set', 'unset NO_COLOR');
  if (env.TERM === 'dumb') return known('square', 'TERM is dumb', 'use a terminal with colour');
  if (glyphs(env)) return glyphs(env) === 'round' ? known('ready', 'LITPI_HUD_GLYPHS is round') : known('square', 'LITPI_HUD_GLYPHS is square', 'unset LITPI_HUD_GLYPHS');
  const draws = drawsThem(env);
  const answer = saved && Object.hasOwn(saved, terminalKey(env)) ? saved[terminalKey(env)] : null;
  if (answer === 'square') return ask('square', 'you did not see them in this terminal');
  if (draws && !between(env)) return known('ready', 'this terminal draws them itself');
  if (answer === 'round') return known('ready', 'you saw them here');
  if (overSsh(env)) return ask('square', 'over SSH LitPi cannot know what your terminal shows');
  if (draws) return ask('check', 'the terminal around tmux or the like seems to draw them');
  if (platform === 'darwin') return ask('square', 'a Mac terminal shows them only when it is set up for them');
  if (platform === 'win32') return ask('square', 'this may be Windows Terminal, which draws them from 1.21 on but does not always give its name', '');
  if (env.TERM === 'linux') return known('square', 'the console of Linux has no icons', 'use a terminal window');
  if (typeof iconFont === 'function' ? iconFont() : iconFont) return ask('check', 'an icon font is installed, but nobody has seen it in this terminal');
  const none = fontWhy ? `the icon font could not be added: ${fontWhy}` : 'no icon font is installed here';
  return between(env) ? ask('square', none) : known('square', none, `run ${RUN} update`);
}
export const roundHere = (env = process.env, more = {}) => glyphs(env) === 'round' || roundState(env, more).state !== 'square';

/** The answers by terminalKey; none when the settings cannot be read, because a card must not fail for that. */
export function savedRound(dir) {
  try { return readState(dir).round ?? {}; } catch { return {}; }
}
export async function saveRound(dir, env, answer) {
  if (!['round', 'square'].includes(answer)) throw new Error('the answer is round or square');
  await updateState(dir, (state) => ({ ...state, round: { ...state.round, [terminalKey(env)]: answer } }));
}
