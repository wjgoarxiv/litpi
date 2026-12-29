// `lit doctor` and `litpi doctor`: what LitPi needs, and whether it is there. It reads only and starts no program.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { troubles } from './extras.mjs';
import { ENGINES, find, HOSTS, RUN, VERSION } from './hosts.mjs';
import { roundState, savedRound } from './round.mjs';
import { pathOf, ROUTES } from './routes.mjs';
import { readState, settingsDir, stateDir } from './state.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

export { VERSION };

const older = (one, other) => {
  const [a, b] = [one, other].map((text) => text.match(/\d+/gu).map(Number));
  const at = a.findIndex((number, index) => number !== b[index]);
  return at >= 0 && a[at] < b[at];
};

/** Lines of [state, text]; state is ok, note or fail. */
export function examine({ cwd, env = process.env, home = homedir(), node = process.versions.node, root = ROOT }) {
  const path = env.PATH ?? '';
  const lines = [];
  const say = (state, text) => lines.push([state, text]);
  const least = ENGINES.node.replace(/^\D+/u, '');
  // Inside oh-my-pi this runs under Bun, which names the Node version it stands for.
  say(older(node, least) ? 'fail' : 'ok', `Node ${node}${older(node, least) ? `, but LitPi needs ${least} or newer` : ''}`);
  for (const [program, why] of [['bash', 'runs the steps you approve'], ['git', 'is needed for commits and for adding an extra skill']]) {
    const file = find(program, path);
    say(file ? 'ok' : 'fail', file ? `${program}: ${file}` : `${program} is missing. It ${why}.`);
  }
  const hosts = HOSTS.map((host) => ({ ...host, file: find(host.program, path) }));
  if (!hosts.some(({ file }) => file)) say('fail', 'Neither pi nor omp (oh-my-pi) was found. LitPi works inside one of them.');
  // Inside node_modules this copy came from npm, perhaps into npx's cache, and that folder is nothing to install from.
  const published = /[\\/]node_modules[\\/]/u.test(root);
  for (const { program, folder, install, copies, file } of hosts) {
    const found = copies(home, env);
    if (!file) say('note', `${program} is missing. That is fine if you use the other one.`);
    else if (found.length > 1) say('fail', `${program}: ${file} loads LitPi ${found.length} times: ${found.map(({ at }) => at).join(', ')}. Keep one: ${RUN} install`);
    else if (found.length === 1) say('ok', `${program}: ${file}, LitPi is added`);
    else say('note', `${program}: ${file}, but LitPi is not added to it. Add it with: ${published ? [program, ...install].join(' ') : `${folder} ${root.replace(/[\\/]$/u, '')}`}`);
  }
  const gone = ROUTES.map(({ skill }) => pathOf(skill)).concat(join(ROOT, 'agents', 'litpi-reviewer.md')).filter((file) => !existsSync(file));
  say(gone.length ? 'fail' : 'ok', gone.length ? `Files of LitPi are missing: ${gone.join(', ')}` : `${ROUTES.length} skills and the review helper are there`);
  const { state, why, fix } = roundState(env, { home, saved: savedRound(settingsDir(env.LITPI_HOME || join(home, '.litpi'))) });
  // What the user set by a variable is no trouble.
  say(state === 'ready' || env.NO_COLOR || env.LITPI_HUD_GLYPHS ? 'ok' : 'note', `Round ends: ${state}, ${why}${fix && `. ${state === 'check' ? 'If you see boxes' : 'To change it'}: ${fix}`}`);
  try { for (const text of troubles(home, env)) say('note', text); } catch (error) { say('fail', error.message); }
  try {
    const { run } = readState(stateDir(cwd, env.LITPI_HOME || join(home, '.litpi')));
    say('ok', run ? `This project has an open plan: ${run.plan} (${run.status})` : 'No plan is open in this project');
  } catch (error) { say('fail', error.message); }
  return lines;
}

export const report = (lines) => [`LitPi ${VERSION}`, ...lines.map(([state, text]) => `  ${state.padEnd(4)}  ${text}`)].join('\n');
