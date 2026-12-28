// `npx @litfamily/litpi install`, `update` and `uninstall`. LitPi copies nothing into pi or oh-my-pi itself: each has its
// own command for a package, and those are run here, after they were shown.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { asker } from './ask.mjs';
import { look, offerPack } from './extras.mjs';
import { find, HOSTS, run, RUN } from './hosts.mjs';
import { readState, settingsDir, updateState } from './state.mjs';

const PERCENT = /^(?:off|[1-9]|[1-8]\d|9[0-5])$/u;

/** The commands one program needs for a word, as lists of its own words. */
function steps(word, { program, copies, install, update, uninstall }) {
  if (word === 'uninstall') return program === 'pi' ? copies.map(({ at, npm }) => uninstall(npm ? undefined : at)) : [uninstall()];
  // The programs' own update skips a version that is pinned; an install takes the pin away.
  if (word === 'update') return [copies.some(({ pinned }) => pinned) ? install : update];
  // The old copy goes last, so that a failed download leaves it in place. oh-my-pi replaces a linked folder by itself.
  return [install, ...(program === 'pi' ? copies.filter(({ npm }) => !npm).map(({ at }) => uninstall(at)) : [])];
}

/** Answers the exit code. `flags` are those of the command line; `ask` is null where nobody can answer. */
export async function setup(word, flags = {}, { home = homedir(), env = process.env, say = console.log, ask = asker(env) } = {}) {
  if (flags['auto-handoff'] !== undefined && !PERCENT.test(flags['auto-handoff'])) throw new Error('--auto-handoff takes a percent from 1 to 95, or off');
  const all = HOSTS.map((host) => ({ ...host, file: find(host.program, env.PATH ?? ''), copies: host.copies(home, env) }));
  const named = all.filter(({ program }) => flags[program]);
  const absent = named.filter(({ file }) => !file);
  let hosts = all.filter((host) => host.file && (named.length === 0 || named.includes(host)));
  if (hosts.length === 0 || absent.length > 0) {
    const lacking = absent.length > 0 ? absent : all;
    say(`${lacking.map(({ program }) => program).join(' and ')} ${lacking.length > 1 ? 'were' : 'was'} not found on this computer. LitPi works inside pi or oh-my-pi. How to get ${lacking.length > 1 ? 'one' : 'it'}:\n${lacking.map(({ program, page }) => `  ${program.padEnd(4)} ${page}`).join('\n')}`);
    return 1;
  }
  if (word !== 'install') {
    for (const { program, copies } of hosts) if (copies.length === 0) say(`${program}: LitPi is not in it.`);
    hosts = hosts.filter(({ copies }) => copies.length > 0);
  }
  if (word === 'update') {
    for (const { program, copies } of hosts) for (const { at, npm } of copies) if (!npm) say(`${program}: LitPi runs from ${at}, which is updated by hand. "${RUN} install" puts the published package in its place.`);
    hosts = hosts.filter(({ copies }) => copies.some(({ npm }) => npm));
  }
  if (hosts.length === 0) return word === 'uninstall' ? 0 : 1;

  const typed = (host, words) => [host.program, ...words].join(' ');
  say(`To ${word} LitPi:\n${hosts.flatMap((host) => steps(word, host).map((words) => `  ${typed(host, words)}`)).join('\n')}`);
  if (word === 'install') for (const { program, copies } of hosts) for (const { at, npm } of copies) if (!npm) say(`${program} runs LitPi from ${at} now. The published package takes its place; the files there stay.`);
  if (flags['dry-run']) {
    say('Nothing was changed.');
    return 0;
  }
  const settings = settingsDir(env.LITPI_HOME || join(home, '.litpi'));
  let percent = flags['auto-handoff'];
  if (word === 'install' && !flags.yes) {
    if (!ask) {
      say(`Nothing was changed, because there is no terminal to ask in. Add --yes to go on, or --agent for a guide.`);
      return 0;
    }
    const stopped = () => { say('\nStopped. Nothing was changed.'); return 1; };
    if (hosts.length > 1 && named.length === 0) {
      let answer;
      do answer = await ask('Add it to which program: both, pi or omp? [both] '); while (answer !== null && !/^(?:both|pi|omp)?$/iu.test(answer));
      if (answer === null) return stopped();
      if (/pi|omp/iu.test(answer)) hosts = hosts.filter(({ program }) => program === answer.toLowerCase());
    }
    if (percent === undefined) {
      const { handoff } = readState(settings);
      const now = handoff?.on ? `${handoff.percent}` : 'off';
      do percent = await ask(`Write a handoff note by itself when this much of the context is used: 1 to 95 percent, or off? [${now}] `); while (percent && !PERCENT.test(percent));
      if (percent === null) return stopped();
      if (percent === '') percent = undefined;
    }
  }

  const failed = [];
  for (const host of hosts) {
    for (const words of steps(word, host)) {
      say(`\n$ ${typed(host, words)}`);
      if (run(host.file, words, env)) continue;
      failed.push(typed(host, words));
      break;
    }
  }
  if (percent !== undefined && failed.length < hosts.length) await updateState(settings, (state) => ({ ...state, handoff: percent === 'off' ? { ...state.handoff, on: false } : { on: true, percent: Number(percent) } }));

  // What the programs' own files say now, and not what was hoped for.
  say('');
  for (const { program, copies } of hosts) {
    const now = HOSTS.find((host) => host.program === program).copies(home, env);
    const [before, after] = [copies, now].map((list) => list.find(({ npm }) => npm)?.version);
    if (word === 'uninstall') say(`${program}: LitPi ${now.length === 0 ? 'is out' : 'is still in it'}`);
    else say(`${program}: ${now.some(({ npm }) => npm) ? `LitPi ${after ?? ''} is in${before && before !== after ? ` (it was ${before})` : ''}` : 'LitPi is not in it'}`);
    if (word === 'uninstall' ? now.length > 0 : !now.some(({ npm }) => npm)) failed.push(`${program} does not show the change`);
  }
  if (percent !== undefined) say(percent === 'off' ? 'The automatic handoff note is off.' : `At ${percent}% of the context the agent writes a handoff note.`);
  if (failed.length > 0) {
    say(`Not done: ${[...new Set(failed)].join('; ')}. The message above says why.`);
    return 1;
  }
  if (word === 'uninstall') {
    const skills = Object.entries(look(home, env)).filter(([, state]) => ['ok', 'changed'].includes(state)).map(([id]) => id);
    say(`These stay, and you can delete them: ${env.LITPI_HOME || join(home, '.litpi')}, and plans/ in your projects.${skills.length > 0 ? `\nThe added skills stay too: ${skills.join(', ')}. "${RUN} extensions remove <skill>" takes one out.` : ''}`);
    return 0;
  }
  const code = await offerPack({ home, env, say, ask: flags.yes ? null : ask });
  say(`\nQuit ${hosts.map(({ program }) => program).join(' and ')} if open, start again and type: lit doctor`);
  return code;
}
