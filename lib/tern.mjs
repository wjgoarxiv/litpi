// The list of chats in the sidebar of the Tern terminal: a small plugin, `tern/` in the package. Tern itself copies it
// and takes it out. LitPi remembers what its copy looked like, so that it never touches one that is not its own. In WSL the
// one yes also counts for Tern for Windows (tern-windows.mjs), whose window shows the WSL tabs.
import { existsSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashOf } from './extras.mjs';
import { find, quietly, reasonOf, RUN } from './hosts.mjs';
import { readState, settingsDir, ternDir, updateState } from './state.mjs';
import { ternForWindows } from './tern-windows.mjs';

const OWN = fileURLToPath(new URL('../tern', import.meta.url));
export const LIST_LATER = `${RUN} tern install`;

/** Where Tern is, or null. In a pane of it, `TERN_EXE` names the one that runs. */
export function ternOf(env = process.env, home = homedir()) {
  const folders = env.TERN_EXE ? [dirname(env.TERN_EXE)] : [
    env.PATH, '/Applications/Tern.app/Contents/MacOS', join(home, 'Applications/Tern.app/Contents/MacOS'),
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'Tern'),
  ];
  return find('tern', folders.filter(Boolean).join(delimiter));
}

/** Calls `work(source, folder)` with the plugin as this Tern gets it. */
const withPlugin = (at, { home, env }, work) => (at.staged ? at.staged(OWN, ternDir(env.LITPI_HOME || join(home, '.litpi')), work) : work(OWN, OWN));

/** How the list stands in one Tern: none (another program of this name), out, in, old (LitPi's own copy of another version), or kept (not LitPi's to change). */
async function look(one, place) {
  let dir = one.plugins;
  if (!dir) {
    const { stdout } = await quietly(one.tern, ['plugin', 'dir', '--json'], { env: place.env, limit: 20000 });
    try { ({ dir } = JSON.parse(stdout)); } catch { return { ...one, state: 'none' }; }
  }
  const at = join(dir, 'litpi');
  const kept = (why) => ({ ...one, at, state: 'kept', why: `the plugin litpi in ${one.name} ${why} and stays as it is` });
  if (existsSync(`${at}.path`)) return kept('is linked to a folder');
  const there = lstatSync(at, { throwIfNoEntry: false });
  const noted = readState(place.settings).tern?.[one.key];
  if (!there) return { ...one, at, state: 'out', noted };
  const hash = there.isDirectory() ? hashOf(at) : null;
  if (hash && hash === await withPlugin(one, place, (_, folder) => hashOf(folder))) return { ...one, at, hash, state: 'in' };
  return hash && hash === noted ? { ...one, at, state: 'old' } : kept('was changed or is not from LitPi');
}

/**
 * How the list stands in all the Terns whose windows show the chats of this computer: `state` for them together, `terns` one
 * by one. It is old also where a Tern lacks it that never had it, although the user has it in the other one.
 */
export async function lookList(place) {
  const own = ternOf(place.env, place.home);
  const other = await ternForWindows(place.env);
  const all = [...(own ? [{ name: 'Tern', key: 'hash', tern: own }] : []), ...(other ? [{ name: 'Tern for Windows', key: 'windows', ...other }] : [])];
  const terns = (await Promise.all(all.map((one) => look(one, place)))).filter(({ state }) => state !== 'none');
  const has = (...states) => terns.some(({ state }) => states.includes(state));
  const lacks = has('in', 'old') && terns.some(({ state, noted }) => state === 'out' && !noted);
  return {
    terns,
    state: has('old') || lacks ? 'old' : ['in', 'out', 'kept'].find((state) => has(state)) ?? 'none',
    why: terns.map(({ why }) => why).filter(Boolean).join('; '),
  };
}

export const listStep = (state) => (state === 'out' || state === 'old' ? `tern plugin install ${OWN}${state === 'old' ? ' --force' : ''}` : 'tern plugin remove litpi');

const isWindows = ({ key }) => key === 'windows';
const inWords = (one, words) => (isWindows(one) ? `${one.name}: ${words}` : words);

/**
 * Puts the list in or takes it out, and answers what came of it as a row: its kind and its words. A copy that the user took
 * out of one of two Terns comes back there only when it is `asked` for.
 */
export async function changeList(verb, place, { asked = false } = {}) {
  const { state: before, terns } = await lookList(place); // now, and not when the user was asked
  const change = async ({ tern, cwd }, words) => reasonOf((await quietly(tern, ['plugin', ...words], { env: place.env, cwd })).output ?? '');
  const note = (key, hash) => updateState(place.settings, (all) => {
    const { [key]: _, no, ...rest } = all.tern ?? {};
    const tern = { ...rest, ...(hash && { [key]: hash }) };
    return { ...all, tern: Object.keys(tern).length > 0 ? tern : undefined };
  });
  const rows = [];
  for (const one of terns) {
    const { state, why, at, key, noted } = one;
    const say = (kind, words) => rows.push([kind, inWords(one, words)]);
    if (state === 'kept') rows.push(['note', why]);
    else if (verb === 'uninstall') {
      const said = state === 'out' ? '' : await change(one, ['remove', 'litpi']);
      if (existsSync(at)) say('fail', `still in it: ${said}`);
      else {
        await note(key);
        say('ok', 'out');
      }
    } else if (state !== 'out' || !noted || asked || before === 'out') {
      const said = state === 'in' ? '' : await withPlugin(one, place, (source) => change(one, ['install', source, ...(state === 'old' ? ['--force'] : [])]));
      const { state: after, hash } = await look(one, place);
      if (after !== 'in') say('fail', `not ${state === 'old' ? 'renewed' : 'added'}: ${said}`);
      else {
        await note(key, hash);
        say('ok', { in: 'in the sidebar', old: 'renewed', out: 'added to the sidebar' }[state]);
      }
    }
  }
  return [['fail', 'note', 'ok'].find((kind) => rows.some(([one]) => one === kind)) ?? 'note', rows.map(([, words]) => words).join('; ')];
}
/** A no is kept, so that it is not asked again. */
export const refuseList = ({ settings }) => updateState(settings, (all) => ({ ...all, tern: { no: true } }));

/** `litpi tern`: puts the list in, takes it out, or tells how it stands. Answers the exit code. */
export async function ternCommand([verb = 'status', ...more], { home = homedir(), env = process.env, say = console.log } = {}) {
  if (!['install', 'uninstall', 'status'].includes(verb) || more.length > 0) throw new Error('tern takes install, uninstall or status');
  const place = { home, env, settings: settingsDir(env.LITPI_HOME || join(home, '.litpi')) };
  const { state, terns } = await lookList(place);
  if (state === 'none') {
    say('Tern was not found on this computer, and the list of chats is for its sidebar.');
    return verb === 'install' ? 1 : 0;
  }
  if (verb !== 'status' && state !== 'kept') {
    const [kind, text] = await changeList(verb, place, { asked: true });
    if (kind === 'fail') {
      say(`The list of chats is ${text}`);
      return 1;
    }
    if (verb === 'uninstall') await refuseList(place);
  }
  for (const one of terns) {
    const now = one.state === 'kept' || verb === 'status' ? one.state : { install: 'in', uninstall: 'out' }[verb];
    say({
      kept: `${one.why?.[0].toUpperCase()}${one.why?.slice(1)}.`,
      in: `The list of chats is in the sidebar of ${one.name}. ${isWindows(one) ? 'It shows in the WSL tabs you open from now on. ' : ''}"${RUN} tern uninstall" takes it out.`,
      old: `An older list of chats is in the sidebar of ${one.name}. "${LIST_LATER}" renews it.`,
      out: `The list of chats is not in ${one.name}. "${LIST_LATER}" adds it.`,
    }[now]);
  }
  return verb !== 'status' && state === 'kept' ? 1 : 0;
}
