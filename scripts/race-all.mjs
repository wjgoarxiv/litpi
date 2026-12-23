// Eight processes change one state folder at the same time, first under Node and then under Bun; one more is killed.
// usage: node scripts/race-all.mjs <bun program> <scratch folder>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [bun, scratch] = process.argv.slice(2);
if (!bun || !scratch) throw new Error('usage: node scripts/race-all.mjs <bun program> <scratch folder>');
const race = fileURLToPath(new URL('race.mjs', import.meta.url));
const WRITERS = 8;
const CHANGES = 25;
const start = (program, args) => {
  const child = spawn(program, [race, ...args], { stdio: 'inherit' });
  const ended = new Promise((done) => { child.on('error', () => done('did not start')).on('close', (code, signal) => done(code ?? signal)); });
  return { child, ended };
};
mkdirSync(scratch, { recursive: true });
for (const [label, program] of [['Node', process.execPath], ['Bun', bun]]) {
  const began = Date.now();
  const dir = join(mkdtempSync(join(scratch, 'race-')), 'state');
  const codes = await Promise.all(Array.from({ length: WRITERS }, (_, at) => start(program, [dir, `w${at}`, String(CHANGES)]).ended));
  const checked = await start(program, [dir, 'check', String(WRITERS), String(CHANGES)]).ended;

  // A writer killed in the middle of its work must not hold up the next one.
  const doomed = start(program, [dir, 'doomed', '100000']);
  setTimeout(() => doomed.child.kill('SIGKILL'), 700);
  const killed = await doomed.ended;
  const next = Date.now();
  const after = await start(program, [dir, 'after', '1']).ended;
  const ok = codes.every((code) => code === 0) && checked === 0 && killed === 'SIGKILL' && after === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${label} | ${WRITERS} processes, ${CHANGES} changes each, ${Date.now() - began} ms | after a kill the next one took ${Date.now() - next} ms | ${codes.join(' ')} ${checked} ${killed} ${after}`);
  if (!ok) process.exitCode = 1;
}
