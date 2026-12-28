// The two programs LitPi works in: where they are, their own commands for a package, and which copies of LitPi they load.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, lstatSync, readFileSync, statSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';

const WINDOWS = process.platform === 'win32';
export const json = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};
export const { name: NAME, version: VERSION, engines: ENGINES } = json(new URL('../package.json', import.meta.url));
/** How LitPi's own commands are typed; without `@latest` npx may take an old copy from its cache. */
export const RUN = `npx ${NAME}@latest`;

/** Where a program is on the PATH, or null. */
export function find(program, path) {
  for (const folder of path.split(delimiter).filter(Boolean)) {
    for (const end of WINDOWS ? ['.exe', '.cmd', ''] : ['']) {
      const file = join(folder, program + end);
      try {
        accessSync(file, constants.X_OK);
        if (statSync(file).isFile()) return file;
      } catch { /* not here */ }
    }
  }
  return null;
}

/** Runs one of the host's own commands before the user's eyes. Answers whether it ended well. */
export function run(file, words, env) {
  const options = { env, stdio: 'inherit', timeout: 10 * 60000 };
  // Windows starts a .cmd file only through its shell, which takes one line.
  const { status } = WINDOWS ? spawnSync([file, ...words].map((word) => `"${word}"`).join(' '), { ...options, shell: true }) : spawnSync(file, words, options);
  return status === 0;
}

// `copies` answers one { at, npm, pinned, version } for each copy of LitPi the program loads: from npm, or from elsewhere.
export const HOSTS = [
  {
    program: 'pi',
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
    page: 'https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent',
    folder: 'omp plugin install',
    install: ['plugin', 'install', NAME],
    update: ['plugin', 'upgrade', NAME],
    uninstall: () => ['plugin', 'uninstall', NAME],
    copies(home) {
      const at = join(home, '.omp', 'plugins', 'node_modules', NAME);
      const found = json(join(at, 'package.json'));
      return found?.name === NAME ? [{ at, npm: !lstatSync(at).isSymbolicLink(), version: found.version }] : [];
    },
  },
];
