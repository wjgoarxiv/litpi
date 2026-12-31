// What LitPi remembers about a project, shared by every session that is open in it.
//
// There is no lock, so there is no dead holder to judge and nothing to take over. Each save makes the next numbered
// file, and the file system lets only one writer make a given number. A writer that comes second reads again and
// redoes its change. The newest file is never removed, so the highest number is always the true state.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const KEEP = 8; // older files stay a while for a reader that has already listed them
const HISTORY = 64; // ids of the last saves, so that a writer can tell whether its own save counts
const LEFTOVER_MS = 10 * 60000;

const HOME = () => process.env.LITPI_HOME || join(homedir(), '.litpi');
/** The user's own choices, the same in every project. */
export const settingsDir = (home = HOME()) => join(home, 'settings');
/** Where the sessions tell the list in Tern how they stand. */
export const ternDir = (home = HOME()) => join(home, 'tern');
/** The private folder for a project. It is outside the project, so it can never be committed. */
export function stateDir(cwd, home = HOME()) {
  return join(home, 'projects', createHash('sha256').update(realpathSync(cwd)).digest('hex').slice(0, 16));
}

const numbers = (dir) => readdirSync(dir).flatMap((name) => /^(\d+)\.json$/u.exec(name)?.[1] ?? []).map(Number).sort((a, b) => a - b);

function latest(dir) {
  for (;;) {
    let last;
    try { last = numbers(dir).at(-1); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (last === undefined) return { number: 0, saves: [], state: {} };
    let text;
    try { text = readFileSync(join(dir, `${last}.json`), 'utf8'); } catch (error) {
      if (error.code === 'ENOENT') continue; // newer saves pushed it out after the listing
      throw error;
    }
    try {
      const { saves, state } = JSON.parse(text);
      if (!Array.isArray(saves) || state === null || typeof state !== 'object') throw new Error('not a LitPi record');
      return { number: last, saves, state };
    } catch (error) {
      throw new Error(`LitPi's state file ${join(dir, `${last}.json`)} is damaged: ${error.message}`);
    }
  }
}

export const readState = (dir) => latest(dir).state;

/** Moves a damaged record out of the way, so that the project starts anew. Answers where it is now. */
export function setAside(dir) {
  const place = `${dir}.damaged-${Date.now()}`;
  renameSync(dir, place);
  return place;
}

export function makePrivate(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw new Error(`LitPi's state folder ${dir} is not a plain folder`);
}

/** Best effort: a failure here loses nothing. Never touches the newest files. */
function tidy(dir) {
  try {
    for (const number of numbers(dir).slice(0, -KEEP)) rmSync(join(dir, `${number}.json`), { force: true });
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (name.endsWith('.tmp') && Date.now() - statSync(path).mtimeMs > LEFTOVER_MS) rmSync(path, { force: true });
    }
  } catch { /* another session is tidying too */ }
}

/**
 * One try at a change. `change` gets a copy of the state and returns the new one, or null to leave it as it is.
 * Answers { state } when that settled it, or null when another writer was first.
 */
export function tryUpdate(dir, change, deadline = Infinity) {
  makePrivate(dir);
  const base = latest(dir);
  const state = change(structuredClone(base.state));
  if (state === null) return { state: base.state };
  const id = randomUUID();
  const number = base.number + 1;
  const temporary = join(dir, `${id}.tmp`);
  try {
    const file = openSync(temporary, 'wx', 0o600);
    try {
      writeFileSync(file, JSON.stringify({ saves: [...base.saves, id].slice(-HISTORY), state }));
      fsyncSync(file);
    } finally { closeSync(file); }
    if (Date.now() > deadline) return null;
    linkSync(temporary, join(dir, `${number}.json`));
  } catch (error) {
    if (error.code === 'EEXIST' || error.code === 'ENOENT') return null;
    throw error;
  } finally { rmSync(temporary, { force: true }); }
  // A writer that slept through many saves can make a number again that was tidied away. Such a file is below the
  // newest one and nobody reads it, so the save counts only when the newest file knows it.
  const now = latest(dir);
  if (!now.saves.includes(id)) {
    if (now.number - number >= HISTORY) throw new Error('LitPi cannot tell whether its last change was saved');
    return null;
  }
  tidy(dir);
  return { state };
}

/** Changes the state and answers the new one. After `wait` ms without success it throws, and has saved nothing. */
export async function updateState(dir, change, wait = 5000) {
  const deadline = Date.now() + wait;
  for (let turn = 1; ; turn += 1) {
    const done = tryUpdate(dir, change, deadline);
    if (done) return done.state;
    if (Date.now() > deadline) throw new Error(`LitPi could not save its state in ${wait} ms; nothing was changed`);
    await new Promise((next) => { setTimeout(next, Math.random() * Math.min(turn * 2, 50)); });
  }
}
