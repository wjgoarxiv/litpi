// `lit doctor` and `litpi doctor`: what LitPi needs, and whether it is there. It reads only and starts no program.
import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathOf, ROUTES } from './routes.mjs';
import { readState, stateDir } from './state.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const json = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};
const { name: NAME, version: VERSION, engines } = json(join(ROOT, 'package.json'));
export { VERSION };

/** Where a program is on the PATH, or null. */
function find(program, path) {
  for (const folder of path.split(delimiter).filter(Boolean)) {
    const file = join(folder, program);
    try {
      accessSync(file, constants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch { /* not here */ }
  }
  return null;
}
const older = (one, other) => {
  const [a, b] = [one, other].map((text) => text.match(/\d+/gu).map(Number));
  const at = a.findIndex((number, index) => number !== b[index]);
  return at >= 0 && a[at] < b[at];
};

const HOSTS = [
  {
    program: 'pi',
    add: 'pi install',
    has: (home, env) => {
      const folder = env.PI_CODING_AGENT_DIR || join(home, '.pi', 'agent');
      const packages = json(join(folder, 'settings.json'))?.packages;
      return Array.isArray(packages) && packages.map((one) => one?.source ?? one).some((source) => typeof source === 'string'
        && (source.includes(NAME) || json(join(resolve(folder, source), 'package.json'))?.name === NAME));
    },
  },
  {
    program: 'omp',
    add: 'omp plugin install',
    has: (home) => json(join(home, '.omp', 'plugins', 'node_modules', NAME, 'package.json'))?.name === NAME,
  },
];

/** Lines of [state, text]; state is ok, note or fail. */
export function examine({ cwd, env = process.env, home = homedir(), node = process.versions.node }) {
  const path = env.PATH ?? '';
  const lines = [];
  const say = (state, text) => lines.push([state, text]);
  const least = engines.node.replace(/^\D+/u, '');
  // Inside oh-my-pi this runs under Bun, which names the Node version it stands for.
  say(older(node, least) ? 'fail' : 'ok', `Node ${node}${older(node, least) ? `, but LitPi needs ${least} or newer` : ''}`);
  for (const [program, why] of [['bash', 'runs the steps you approve'], ['git', 'is needed for commits and for adding an extra skill']]) {
    const file = find(program, path);
    say(file ? 'ok' : 'fail', file ? `${program}: ${file}` : `${program} is missing. It ${why}.`);
  }
  const hosts = HOSTS.map((host) => ({ ...host, file: find(host.program, path) }));
  if (!hosts.some(({ file }) => file)) say('fail', 'Neither pi nor omp (oh-my-pi) was found. LitPi works inside one of them.');
  for (const { program, add, has, file } of hosts) {
    if (!file) say('note', `${program} is missing. That is fine if you use the other one.`);
    else if (has(home, env)) say('ok', `${program}: ${file}, LitPi is added`);
    else say('note', `${program}: ${file}, but LitPi is not added to it. Add it with: ${add} ${ROOT.replace(/[\\/]$/u, '')}`);
  }
  const gone = ROUTES.map(({ skill }) => pathOf(skill)).concat(join(ROOT, 'agents', 'litpi-reviewer.md')).filter((file) => !existsSync(file));
  say(gone.length ? 'fail' : 'ok', gone.length ? `Files of LitPi are missing: ${gone.join(', ')}` : `${ROUTES.length} skills and the review helper are there`);
  try {
    const { run } = readState(stateDir(cwd, env.LITPI_HOME || join(home, '.litpi')));
    say('ok', run ? `This project has an open plan: ${run.plan} (${run.status})` : 'No plan is open in this project');
  } catch (error) { say('fail', error.message); }
  return lines;
}

export const report = (lines) => [`LitPi ${VERSION}`, ...lines.map(([state, text]) => `  ${state.padEnd(4)}  ${text}`)].join('\n');
