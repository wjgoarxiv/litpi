#!/usr/bin/env node
// The same answers as `lit doctor` and `lit help`, for when the agent program itself does not start.
import { examine, report, VERSION } from '../lib/doctor.mjs';
import { listRoutes } from '../lib/routes.mjs';

const [word = 'help', ...more] = process.argv.slice(2);
if (word === 'doctor' && more.length === 0) {
  const lines = examine({ cwd: process.cwd() });
  console.log(report(lines));
  if (lines.some(([state]) => state === 'fail')) process.exitCode = 1;
} else if (word === 'list' && more.length === 0) console.log(listRoutes());
else if (['--version', '-v'].includes(word)) console.log(VERSION);
else {
  console.log('usage: litpi doctor | list | --version\n\nLitPi itself works inside pi or oh-my-pi. Type "lit help" there.');
  if (!['help', '--help', '-h'].includes(word)) process.exitCode = 1;
}
