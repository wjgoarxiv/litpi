// Runs one step the user approved, in the folder it was parked in.
import { spawn } from 'node:child_process';

export function exec(command, cwd, limit = 10 * 60000) {
  return new Promise((done) => {
    let output = '';
    let late = false;
    // Its own process group, so that the limit also stops what the command started.
    const child = spawn('bash', ['-c', command], { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const end = (code) => {
      clearTimeout(timer);
      done({ code: late ? `stopped after ${limit / 60000} minutes` : code ?? 'killed', output: output.trim() });
    };
    const timer = setTimeout(() => {
      late = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
    }, limit);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output = (output + data).slice(-2000); });
    child.on('error', (error) => { output += error.message; });
    child.on('close', end);
    // Something left in the background can hold the output open; the step itself is over a moment after its exit.
    child.on('exit', (code) => { setTimeout(end, 500, code); });
  });
}
