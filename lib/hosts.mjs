// The two programs LitPi works in: where they are, their own commands for a package, and which copies of LitPi they load.
import { execFile, spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';

const WINDOWS = process.platform === 'win32';
export const json = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};
export const { name: NAME, version: VERSION, engines: ENGINES } = json(new URL('../package.json', import.meta.url));
/** How LitPi's own commands are typed; without `@latest` npx may take an old copy from its cache. */
export const RUN = `npx ${NAME}@latest`;

/** Where a program is on the PATH, or null. Windows cannot start a file without an ending, such as a script for a Unix shell. */
export function find(program, path) {
  for (const folder of path.split(delimiter).filter(Boolean)) {
    for (const end of WINDOWS ? ['.exe', '.cmd'] : ['']) {
      const file = join(folder, program + end);
      try {
        accessSync(file, constants.X_OK);
        if (statSync(file).isFile()) return file;
      } catch { /* not here */ }
    }
  }
  return null;
}

const LONGEST = 10 * 60000;
// Windows starts a .cmd file only through its shell, which takes one line.
const lined = (file, words) => (WINDOWS && /\.cmd$/iu.test(file) ? [[file, ...words].map((word) => `"${word}"`).join(' '), [], { shell: true }] : [file, words, {}]);
/** Runs one of the host's own commands before the user's eyes. Answers whether it ended well. */
export function run(file, words, env) {
  const [program, list, more] = lined(file, words);
  return spawnSync(program, list, { env, stdio: 'inherit', timeout: LONGEST, ...more }).status === 0;
}

const running = new Set();
/** Runs a program unseen, so that the screen can go on meanwhile. */
export const quietly = (file, words, { env, cwd, limit = LONGEST }) => new Promise((done) => {
  const [program, list, more] = lined(file, words);
  const child = execFile(program, list, { env, cwd, timeout: limit, maxBuffer: 2 ** 26, windowsHide: true, ...more }, (error, stdout, stderr) => {
    running.delete(child);
    done({ ok: !error, stdout, error, output: `${stdout}${stderr}${error?.killed ? `\nIt did not finish in ${limit / 60000} minutes.` : ''}` || error?.message });
  });
  running.add(child);
  child.stdin.end();
});
/** Ends what runs unseen. On Windows its children do not end with it by themselves. */
export function endRunning() {
  for (const child of running) {
    if (WINDOWS) spawnSync('taskkill', ['/pid', `${child.pid}`, '/t', '/f']);
    else child.kill();
  }
}

export const linesOf = (output) => output.split(/[\r\n]+/u).filter((line) => line.trim());
/** The one line of a failed command that tells most: npm's or Bun's own error line, or one that names an error, or the last. */
export function reasonOf(output) {
  const lines = linesOf(output);
  return ([/^(?:npm error code|error:)/iu, /\b(?:error|failed|denied|cannot)\b/iu].map((sign) => lines.find((line) => sign.test(line))).find(Boolean) ?? lines.at(-1) ?? '').trim();
}

/** The folder where oh-my-pi keeps its packages, by the same settings and in the same order as oh-my-pi itself. */
function ompFolder(home, env) {
  const name = (env.OMP_PROFILE ?? env.PI_PROFILE ?? '').trim();
  const profile = name && name !== 'default' ? ['profiles', name] : [];
  const moved = !WINDOWS && env.XDG_DATA_HOME && (profile.length > 0 || !env.PI_CODING_AGENT_DIR) && join(env.XDG_DATA_HOME, 'omp', ...profile);
  return moved && existsSync(moved) ? moved : join(home, env.PI_CONFIG_DIR || '.omp', ...profile);
}

// `copies` answers one { at, npm, pinned, version } for each copy of LitPi the program loads: from npm, or from elsewhere.
export const HOSTS = [
  {
    program: 'pi',
    title: 'pi',
    page: 'https://www.npmjs.com/package/@earendil-works/pi-coding-agent',
    folder: 'pi install',
    install: ['install', `npm:${NAME}`],
    update: ['update', `npm:${NAME}`],
    uninstall: (at = `npm:${NAME}`) => ['remove', at],
    copies(home, env) {
      const folder = env.PI_CODING_AGENT_DIR || join(home, '.pi', 'agent');
      const packages = json(join(folder, 'settings.json'))?.packages;
      if (!Array.isArray(packages)) return [];
      return packages.map((one) => one?.source ?? one).filter((source) => typeof source === 'string').flatMap((source) => {
        if (source.startsWith('npm:')) {
          return source.slice(4).replace(/(?<=.)@.*$/u, '') === NAME ? [{ at: source, npm: true, pinned: source.slice(4) !== NAME, version: json(join(folder, 'npm', 'node_modules', NAME, 'package.json'))?.version }] : [];
        }
        if (/[/:]wjgoarxiv\/litpi(?:\.git)?(?:@[^/]*)?$/u.test(source) && /^(?:git[:@+]|https?:|ssh:)/u.test(source)) return [{ at: source, npm: false }];
        const at = resolve(folder, source.replace(/^~(?=[\\/])/u, home));
        return json(join(at, 'package.json'))?.name === NAME ? [{ at, npm: false }] : [];
      });
    },
  },
  {
    program: 'omp',
    title: 'oh-my-pi',
    page: 'https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent',
    folder: 'omp plugin install',
    install: ['plugin', 'install', NAME],
    update: ['plugin', 'upgrade', NAME],
    uninstall: () => ['plugin', 'uninstall', NAME],
    copies(home, env) {
      const at = join(ompFolder(home, env), 'plugins', 'node_modules', NAME);
      const found = json(join(at, 'package.json'));
      return found?.name === NAME ? [{ at, npm: !lstatSync(at).isSymbolicLink(), version: found.version }] : [];
    },
  },
];
