// Runs one step the user approved, in the folder it was parked in.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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

// Git's bash lists the Windows number of every process with the step's mark in its environment.
const LIST = 'for f in $(/usr/bin/grep -lsF "$1" /proc/[0-9]*/environ); do read -r pid < "${f%environ}winpid" && echo "$pid"; done';
/**
 * Ends a step on Windows, which has no process groups. `taskkill /t` goes from parent to child, but Git's programs replace
 * a process when they start another one, and what comes after has a parent that is gone: the mark finds those.
 */
export function endTree(pid, mark, shell, run = spawnSync) {
  const kill = (ids) => run('taskkill', [...ids.flatMap((id) => ['/pid', `${id}`]), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
  kill([pid]);
  // A killed program can let its shell start the next one first, so it looks three times.
  for (let round = 0; round < 3; round += 1) {
    const { stdout } = run(shell, ['-c', LIST, 'bash', mark], { encoding: 'utf8', timeout: 1000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const left = `${stdout ?? ''}`.split(/\s+/u).filter((id) => /^\d+$/u.test(id));
    if (left.length === 0) return;
    kill(left);
  }
}

export function exec(command, cwd, limit = 10 * 60000) {
  return new Promise((done) => {
    let output = '';
    let late = false;
    // Its own process group, so that the limit also stops what the command started.
    const windows = process.platform === 'win32';
    const shell = bash();
    if (!shell) return done({ code: 127, output: 'Windows needs the bash of Git for Windows to run this step.' });
    const mark = windows ? randomUUID() : null;
    const child = spawn(shell, ['-c', command], { cwd, ...(mark && { env: { ...process.env, LITPI_STEP: mark } }), stdio: ['ignore', 'pipe', 'pipe'], detached: !windows, windowsHide: true });
    const end = (code) => {
      clearTimeout(timer);
      done({ code: late ? `stopped after ${limit / 60000} minutes` : code ?? 'killed', output: output.trim() });
    };
    const timer = setTimeout(() => {
      late = true;
      if (windows) endTree(child.pid, `LITPI_STEP=${mark}`, shell);
      else try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
    }, limit);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output = (output + data).slice(-2000); });
    child.on('error', (error) => { output += error.message; });
    child.on('close', end);
    // Something left in the background can hold the output open; the step itself is over a moment after its exit.
    child.on('exit', (code) => { setTimeout(end, 500, code); });
  });
}
