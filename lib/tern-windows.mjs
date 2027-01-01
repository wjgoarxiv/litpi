// Tern for Windows as a program in WSL reaches it. Its window draws the WSL tabs with the plugins of Windows, so a list that is
// only in a Tern inside WSL never shows there. Outside WSL the answer is null, and no program is started.
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { find, quietly } from './hosts.mjs';
import { systemOf } from './round.mjs';

const USERS = '/mnt/c/Users';

/** Where WSL hands on the PATH of Windows, Tern is on it. Elsewhere the one Windows account with a Tern counts. */
function program(env) {
  const onPath = find('tern.exe', env.PATH ?? '');
  if (onPath || !existsSync(USERS)) return onPath;
  const all = readdirSync(USERS).map((name) => join(USERS, name, 'AppData/Local/Programs/Tern/tern.exe')).filter((file) => existsSync(file));
  return all.length === 1 ? all[0] : null;
}

/**
 * `{ tern, cwd, plugins, staged }`, or null. `plugins` is its plugin folder as WSL sees it. `staged(own, files, work)` calls
 * `work(source, folder)` with a copy of the plugin that reads the chats' files in WSL; `source` is its path for Windows.
 */
export async function ternForWindows(env) {
  const tern = systemOf(env, '') ? program(env) : null;
  if (!tern) return null;
  const cwd = dirname(tern); // a program of Windows cannot start in a folder of WSL
  const answer = async (file, words) => {
    const { ok, stdout } = await quietly(file, words, { env, cwd, limit: 20000 });
    if (!ok) throw new Error(`${basename(file)} gave no answer`);
    return stdout.trim();
  };
  // wslpath names only what is there.
  const windowsPath = async (path) => (existsSync(path)
    ? (await answer('wslpath', ['-w', path])).replaceAll('\\', '/').replace(/\/$/u, '')
    : `${await windowsPath(dirname(path))}/${basename(path)}`);
  try {
    const plugins = await answer('wslpath', ['-u', JSON.parse(await answer(tern, ['plugin', 'dir', '--json'])).dir]);
    return {
      tern,
      cwd,
      plugins,
      async staged(own, files, work) {
        const folder = mkdtempSync(join(tmpdir(), 'litpi-tern-'));
        try {
          cpSync(own, folder, { recursive: true });
          writeFileSync(join(folder, 'config.json'), `${JSON.stringify({ folder: await windowsPath(files), wsl: true })}\n`);
          return await work(await windowsPath(folder), folder);
        } finally {
          rmSync(folder, { recursive: true, force: true });
        }
      },
    };
  } catch {
    return null;
  }
}
