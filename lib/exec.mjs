// Runs one step the user approved, in the folder it was parked in.
import { spawn } from 'node:child_process';

export function exec(command, cwd, limit = 10 * 60000) {
  return new Promise((done) => {
    let output = '';
    let late = false;
    const child = spawn('bash', ['-c', command], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      late = true;
      child.kill('SIGKILL');
    }, limit);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output = (output + data).slice(-2000); });
    child.on('error', (error) => { output += error.message; });
    child.on('close', (code) => {
      clearTimeout(timer);
      done({ code: late ? `stopped after ${limit / 60000} minutes` : code ?? 'killed', output: output.trim() });
    });
  });
}
