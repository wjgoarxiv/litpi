// The list of chats in the sidebar of the Tern terminal: a small plugin, `tern/` in the package. Tern itself copies it
// and takes it out. LitPi remembers what its copy looked like, so that it never touches one that is not its own.
import { existsSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashOf } from './extras.mjs';
import { find, quietly, reasonOf, RUN } from './hosts.mjs';
import { systemOf } from './round.mjs';
import { readState, settingsDir, updateState } from './state.mjs';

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

/** How the list stands: none (no Tern), out, in, old (LitPi's own copy of another version), or kept (not LitPi's to change). */
export async function lookList({ home, env, settings }) {
  const tern = ternOf(env, home);
  if (!tern) return { state: 'none' };
  const { stdout } = await quietly(tern, ['plugin', 'dir', '--json'], { env, limit: 20000 });
  let dir;
  try { ({ dir } = JSON.parse(stdout)); } catch { return { state: 'none' }; } // another program with this name
  const at = join(dir, 'litpi');
  const kept = (why) => ({ state: 'kept', why: `the plugin litpi in Tern ${why} and stays as it is` });
  if (existsSync(`${at}.path`)) return kept('is linked to a folder');
  const there = lstatSync(at, { throwIfNoEntry: false });
  if (!there) return { state: 'out', tern, at };
  const hash = there.isDirectory() ? hashOf(at) : null;
  if (hash && hash === hashOf(OWN)) return { state: 'in', tern, at };
  return hash && hash === readState(settings).tern?.hash ? { state: 'old', tern, at } : kept('was changed or is not from LitPi');
}

export const listStep = (state) => (state === 'out' || state === 'old' ? `tern plugin install ${OWN}${state === 'old' ? ' --force' : ''}` : 'tern plugin remove litpi');

/** Puts the list in or takes it out, and answers what came of it as a row: its kind and its words. */
export async function changeList(verb, place) {
  const { state, why, tern, at } = await lookList(place); // now, and not when the user was asked
  if (state === 'kept') return ['note', why];
  const change = async (words) => reasonOf((await quietly(tern, ['plugin', ...words], { env: place.env })).output ?? '');
  const note = (value) => updateState(place.settings, (all) => ({ ...all, tern: value }));
  if (verb === 'uninstall') {
    const said = state === 'out' ? '' : await change(['remove', 'litpi']);
    if (existsSync(at)) return ['fail', `still in it: ${said}`];
    await note(undefined);
    return ['ok', 'out'];
  }
  if (state !== 'in') {
    const said = await change(['install', OWN, ...(state === 'old' ? ['--force'] : [])]);
    if ((await lookList(place)).state !== 'in') return ['fail', `not ${state === 'old' ? 'renewed' : 'added'}: ${said}`];
  }
  await note({ hash: hashOf(at) });
  return ['ok', { in: 'in the sidebar', old: 'renewed', out: 'added to the sidebar' }[state]];
}
/** A no is kept, so that it is not asked again. */
export const refuseList = ({ settings }) => updateState(settings, (all) => ({ ...all, tern: { no: true } }));

/** `litpi tern`: puts the list in, takes it out, or tells how it stands. Answers the exit code. */
export async function ternCommand([verb = 'status', ...more], { home = homedir(), env = process.env, say = console.log } = {}) {
  if (!['install', 'uninstall', 'status'].includes(verb) || more.length > 0) throw new Error('tern takes install, uninstall or status');
  const place = { home, env, settings: settingsDir(env.LITPI_HOME || join(home, '.litpi')) };
  const { state, why } = await lookList(place);
  if (state === 'none') {
    say(`Tern was not found on this computer, and the list of chats is for its sidebar.${systemOf(env, '') ? ' From WSL, LitPi cannot add it to Tern for Windows.' : ''}`);
    return verb === 'install' ? 1 : 0;
  }
  if (state === 'kept') {
    say(`${why[0].toUpperCase()}${why.slice(1)}.`);
    return verb === 'status' ? 0 : 1;
  }
  if (verb !== 'status') {
    const [kind, text] = await changeList(verb, place);
    if (kind !== 'ok') {
      say(`The list of chats is ${text}`);
      return 1;
    }
    if (verb === 'uninstall') await refuseList(place);
  }
  const now = verb === 'status' ? state : { install: 'in', uninstall: 'out' }[verb];
  say({
    in: `The list of chats is in the sidebar of Tern. "${RUN} tern uninstall" takes it out.`,
    old: `An older list of chats is in the sidebar of Tern. "${LIST_LATER}" renews it.`,
    out: `The list of chats is not in Tern. "${LIST_LATER}" adds it.`,
  }[now]);
  return 0;
}
