// Runs one step the user approved, in the folder it was parked in.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

/**
 * The bash that runs an approved step. On Windows the plain name finds the bash of its Linux subsystem first, which works
 * on other files; the one meant is Git's, beside `git.exe`, or another on PATH outside the system's folders.
 */
export function bash({ platform = process.platform, path = process.env.PATH ?? '', exists = existsSync } = {}) {
  if (platform !== 'win32') return 'bash';
  const folders = path.split(';').filter((folder) => win32.isAbsolute(folder));
  const git = folders.filter((folder) => exists(win32.join(folder, 'git.exe'))).flatMap((folder) => [win32.join(folder, '..', 'bin', 'bash.exe'), win32.join(folder, '..', 'usr', 'bin', 'bash.exe')]);
  const own = folders.filter((folder) => !/\\(?:system32|windowsapps)\\?$/i.test(folder)).map((folder) => win32.join(folder, 'bash.exe'));
  return [...git, ...own].find((file) => exists(file)) ?? null;
}

export function exec(command, cwd, limit = 10 * 60000) {
  return new Promise((done) => {
    let output = '';
    let late = false;
    // Its own process group, so that the limit also stops what the command started.
    const windows = process.platform === 'win32';
    const shell = bash();
    if (!shell) return done({ code: 127, output: 'Windows needs the bash of Git for Windows to run this step.' });
    const child = spawn(shell, ['-c', command], { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: !windows, windowsHide: true });
    const end = (code) => {
      clearTimeout(timer);
      done({ code: late ? `stopped after ${limit / 60000} minutes` : code ?? 'killed', output: output.trim() });
    };
    const timer = setTimeout(() => {
      late = true;
      // Windows has no process groups: while bash runs, its children are found through it.
      if (windows) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
      else try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
    }, limit);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output = (output + data).slice(-2000); });
    child.on('error', (error) => { output += error.message; });
    child.on('close', end);
    // Something left in the background can hold the output open; the step itself is over a moment after its exit.
    child.on('exit', (code) => { setTimeout(end, 500, code); });
  });
}
