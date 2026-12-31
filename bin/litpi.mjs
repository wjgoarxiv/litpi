#!/usr/bin/env node
// Puts LitPi into pi and oh-my-pi and takes it out again. It also answers `lit doctor` and `lit help` when the agent
// program itself does not start.
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { GUIDE } from '../lib/agent-guide.mjs';
import { examine, report, VERSION } from '../lib/doctor.mjs';
import { extensions, USAGE } from '../lib/extras.mjs';
import { RUN } from '../lib/hosts.mjs';
import { listRoutes } from '../lib/routes.mjs';
import { screens } from '../lib/screens.mjs';
import { roundLine, roundNow, setup } from '../lib/setup.mjs';
import { ternCommand } from '../lib/tern.mjs';

const HELP = `usage: ${RUN} <command>

  install     add LitPi to pi, oh-my-pi or both   [--pi] [--omp] [--dry-run] [--yes] [--auto-handoff <1-95|off>]
                                                  [--style <eli5|asd-ste100|off>] [--helper-model <provider/model|same>]
                                                  [--round-ends <round|square>]
  install --agent   print a guide for a coding agent that installs LitPi for you
  update      bring the newest LitPi              [--pi] [--omp] [--dry-run]
  uninstall   take LitPi out                      [--pi] [--omp] [--dry-run]
  doctor      what LitPi needs, and what is there [--json]
  list        every lit word
  tern install | uninstall | status   the list of chats in the sidebar of the Tern terminal
  ${USAGE}
  --version

LitPi itself works inside pi or oh-my-pi. Type "lit help" there.`;
const VALUES = ['auto-handoff', 'style', 'helper-model', 'round-ends'];
const SETUP = ['pi', 'omp', 'dry-run', 'yes'];
let ui = null;
const shown = () => {
  ui = screens();
  if (ui) ui.round = roundNow(homedir(), process.env).state === 'ready';
  return { ui };
};
const COMMANDS = {
  install: [[...SETUP, 'agent', ...VALUES], ({ agent, ...flags }) => (agent ? console.log(GUIDE) : setup('install', flags, shown()))],
  update: [SETUP, (flags) => setup('update', flags, shown())],
  uninstall: [SETUP, (flags) => setup('uninstall', flags, shown())],
  doctor: [['json'], ({ json }) => {
    const lines = examine({ cwd: process.cwd() });
    if (json) console.log(JSON.stringify({ version: VERSION, lines: lines.map(([state, text]) => ({ state, text })) }, null, 2));
    else if (shown().ui) {
      const bad = lines.some(([state]) => state === 'fail');
      ui.card({ title: `LitPi ${VERSION}`, rows: lines.map(([state, text]) => [state, '', text.replaceAll(homedir(), '~')]), ...(bad ? { state: 'fail', label: 'NOT WELL' } : { last: 'Inside pi or oh-my-pi type', command: 'lit help' }) });
    } else console.log(`${report(lines)}\n${roundLine(roundNow(homedir(), process.env))}`);
    return lines.some(([state]) => state === 'fail') ? 1 : 0;
  }],
  list: [[], () => console.log(listRoutes())],
  tern: [[], (flags, words) => ternCommand(words)],
  extensions: [['all', 'yes', 'dry-run', 'from'], (flags, words) => extensions(words, flags, shown())],
};

const [word = 'help', ...more] = process.argv.slice(2);
try {
  if (['help', '--help', '-h'].includes(word) || more.includes('--help') || more.includes('-h')) console.log(HELP);
  else if (['--version', '-v'].includes(word)) console.log(VERSION);
  else if (!Object.hasOwn(COMMANDS, word)) throw new Error(`"${word}" is not a command\n\n${HELP}`);
  else {
    const [flags, go] = COMMANDS[word];
    const options = Object.fromEntries(flags.map((flag) => [flag, { type: ['from', ...VALUES].includes(flag) ? 'string' : 'boolean' }]));
    const { values, positionals } = parseArgs({ args: more, options, allowPositionals: ['extensions', 'tern'].includes(word) });
    process.exitCode = (await go(values, positionals)) ?? 0;
  }
} catch (error) {
  ui?.close();
  console.error(`litpi: ${error.message}`);
  process.exitCode = 1;
} finally { ui?.close(); }
