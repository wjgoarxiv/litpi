// `lit undo`: a picture of the project's files taken before a plan starts, and putting them back. A picture is plain
// copies outside the project. Git is only asked for names, so its index, branches and stash stay as they are.
import { spawnSync } from 'node:child_process';
import { chmodSync, constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { secretName } from './guard.mjs';

const MB = 2 ** 20;
/** file: the largest one that is copied; folder: an ignored folder above this is left out whole. */
export const LIMITS = { bytes: 1024 * MB, file: 50 * MB, folder: { files: 5000, bytes: 200 * MB }, ms: 20_000 };
const { COPYFILE_EXCL, COPYFILE_FICLONE } = constants;
const COPY = COPYFILE_EXCL | COPYFILE_FICLONE; // never over a file; shares the disk blocks where the disk can

const look = (path) => {
  try { return lstatSync(path, { bigint: true }); } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null;
    throw error;
  }
};
const mark = (s) => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs, s.mode].join(' ');
const rights = (s) => Number(s.mode & 0o777n);
const rest = () => new Promise((next) => { setImmediate(next); });

/** What git answers, or null when it cannot. It may not write, and settings of the caller's git do not reach it. */
export function askGit(cwd, ...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  const { status, stdout, stderr } = spawnSync('git', ['-c', 'core.fsmonitor=false', ...args], { cwd, encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * MB, env: { ...env, GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' } });
  return status === 0 ? { text: stdout, warned: stderr } : null;
}

/** The place a path belongs to: the innermost folder that is covered. */
const placeOf = (path, places) => places.filter((place) => path.startsWith(place + sep)).sort((a, b) => b.length - a.length)[0];
/** The first thing between the place and the path that is no plain folder, such as a link; null when the way is clear. */
function blocked(path, places) {
  let at = placeOf(path, places);
  for (const part of relative(at, dirname(path)).split(sep).filter(Boolean)) {
    at = join(at, part);
    const s = look(at);
    if (!s) return null;
    if (!s.isDirectory()) return at;
  }
  return null;
}

/** Reads a folder into `out`, or only names it when it is above the limit. */
function walk(top, limit, out) {
  const [files, left] = [[], []];
  let bytes = 0;
  const enter = (folder) => {
    let entries;
    try { entries = readdirSync(folder, { withFileTypes: true }); } catch (error) {
      if (error.code !== 'ENOENT') left.push(folder);
      return true;
    }
    return entries.every((entry) => {
      const path = join(folder, entry.name);
      if (entry.name === '.git') return true;
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && !look(join(path, '.git'))) return enter(path);
        left.push(path);
        return true;
      }
      files.push(path);
      bytes += Number(look(path)?.size ?? 0);
      return files.length <= limit.files && bytes <= limit.bytes;
    });
  };
  if (!enter(top)) out.left.add(top);
  else {
    for (const path of files) out.files.add(path);
    for (const path of left) out.left.add(path);
  }
}

/** The paths of the places: `files` to look at, `left` the files and folders that are not covered. */
function listing(places, { folder }) {
  const out = { files: new Set(), left: new Set() };
  const clean = (path) => (path.endsWith(sep) ? path.slice(0, -1) : path);
  for (const place of places) {
    const list = (...more) => askGit(place, 'ls-files', '-z', '--others', '--exclude-standard', ...more);
    const [own, ignored] = [list('--cached'), list('--ignored', '--directory')];
    if (own && ignored) {
      const paths = ({ text }) => text.split('\0').filter(Boolean).map((name) => join(place, name));
      for (const path of paths(own)) (path.endsWith(sep) || look(path)?.isDirectory() ? out.left : out.files).add(clean(path));
      for (const path of paths(ignored)) {
        if (!path.endsWith(sep)) out.files.add(path);
        else if (basename(path) === 'node_modules' || look(join(path, '.git'))) out.left.add(clean(path));
        else walk(clean(path), folder, out);
      }
      for (const [, name] of `${own.warned}${ignored.warned}`.matchAll(/could not open directory '(.+?)\/?'/gu)) out.left.add(join(place, name));
      continue;
    }
    let entries = [];
    try { entries = readdirSync(place, { withFileTypes: true }); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const entry of entries) {
      const path = join(place, entry.name);
      if (entry.name === '.git') continue;
      if (!entry.isDirectory()) out.files.add(path);
      else if (entry.name === 'node_modules' || look(join(path, '.git'))) out.left.add(path);
      else walk(path, folder, out);
    }
  }
  for (const place of places) out.left.delete(place);
  return out;
}

const REASONS = { ENOSPC: 'the disk is full', EDQUOT: 'the disk is full' };
export const why = (error) => REASONS[error?.code] ?? error?.message ?? String(error);

/**
 * Copies the files of the places into the new folder `picture`. `always` names files that are covered in any case, and
 * `about` is kept with the picture. Throws when it cannot be finished, and then leaves nothing behind.
 */
export async function take(picture, places, { limits = LIMITS, always = [], about = {} } = {}) {
  const until = Date.now() + limits.ms;
  const files = [];
  mkdirSync(picture, { recursive: true, mode: 0o700 });
  try {
    const found = listing(places, limits);
    let bytes = 0;
    let turn = 0;
    const late = () => { if (Date.now() > until) throw new Error(`it would take longer than ${limits.ms / 1000} seconds`); };
    for (const path of new Set([...found.files, ...always])) {
      if ((turn += 1) % 100 === 0) {
        await rest();
        late();
      }
      const s = blocked(path, places) ? null : look(path);
      if (!s) {
        if (path.includes('\uFFFD')) found.left.add(path); // a name that is no text
      } else if (secretName(basename(path)) || !(s.isFile() || s.isSymbolicLink()) || s.size > limits.file) found.left.add(path);
      else if (s.isSymbolicLink()) files.push({ path, link: readlinkSync(path) });
      else {
        bytes += Number(s.size);
        if (bytes > limits.bytes) throw new Error(`the files are more than ${Math.round(limits.bytes / MB)} MB`);
        const one = copyOf(path, picture, String(files.length));
        if (one) files.push(one);
        else if (look(path)) found.left.add(path);
      }
    }
    late();
    const all = { ...about, places, taken: Date.now(), left: [...found.left], files };
    writeFileSync(join(picture, 'picture.tmp'), JSON.stringify(all), { mode: 0o600, flush: true });
    renameSync(join(picture, 'picture.tmp'), join(picture, 'picture.json')); // only now it counts
    return all;
  } catch (error) {
    rmSync(picture, { recursive: true, force: true });
    throw new Error(why(error), { cause: error });
  }
}
/** One file for a picture, or null when it cannot be read, is gone, or does not hold still. */
function copyOf(path, picture, copy) {
  const to = join(picture, copy);
  for (let turn = 0; turn < 3; turn += 1) {
    const s = look(path);
    if (!s?.isFile()) return null;
    try { copyFileSync(path, to, COPY); } catch (error) {
      if (error.code === 'ENOENT' && look(picture)) return null;
      if (['EACCES', 'EPERM'].includes(error.code)) return null;
      throw error;
    }
    const now = look(path);
    if (now && mark(now) === mark(s)) return { path, copy, mode: rights(s), size: Number(s.size), mark: mark(s) };
    rmSync(to, { force: true });
  }
  return null;
}

const sameBytes = (one, other) => look(one).size === look(other).size && readFileSync(one).equals(readFileSync(other));
/** Whether a file is what the picture says; null when nothing stands there. */
function same(one, picture) {
  const s = look(one.path);
  if (!s) return null;
  if (one.link !== undefined) return s.isSymbolicLink() && readlinkSync(one.path) === one.link;
  if (!s.isFile()) return false;
  if (mark(s) === one.mark) return true;
  if (rights(s) !== one.mode || Number(s.size) !== one.size) return false;
  try { return sameBytes(one.path, join(picture, one.copy)); } catch (error) {
    if (['EACCES', 'EPERM'].includes(error.code)) return false; // its content is not known, so it goes aside
    throw error;
  }
}
export const readPicture = (picture) => {
  let text;
  try { text = readFileSync(join(picture, 'picture.json'), 'utf8'); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  return JSON.parse(text);
};
function onList(path, folders) {
  for (let at = path; at !== dirname(at); at = dirname(at)) if (folders.has(at)) return true;
  return false;
}

/**
 * What is different from the picture now: `changed` and `gone` files of it, `made` files that came since, `stays` those
 * that came after the run had `ended`, and `left`, what is not covered. `seen` changes when any of it does. It changes nothing.
 */
export async function compare(picture, { ended, limits = LIMITS } = {}) {
  const about = readPicture(picture);
  if (!about) throw new Error('there is no picture');
  for (const place of about.places) {
    let at = place;
    while (!look(at)) at = dirname(at);
    if (realpathSync(at) !== at || !look(at).isDirectory()) throw new Error(`${place} is another folder now`);
  }
  const [changed, gone, seen] = [[], [], []];
  const [known, ids, old] = [new Set(), new Set(), new Set(about.left)];
  const id = (s) => `${s.dev} ${s.ino}`;
  const note = (path) => { const s = look(path); seen.push(`${path} ${s && mark(s)}`); };
  let turn = 0;
  for (const one of about.files) {
    if ((turn += 1) % 50 === 0) await rest();
    if (one.copy && Number(look(join(picture, one.copy))?.size ?? -1) !== one.size) throw new Error('the picture is damaged');
    known.add(one.path);
    const answer = blocked(one.path, about.places) ? null : same(one, picture);
    if (answer !== null) ids.add(id(look(one.path) ?? {}));
    if (answer) continue;
    (answer === null ? gone : changed).push(one);
    note(one.path);
  }
  const now = listing(about.places, limits);
  const [made, stays] = [[], []];
  for (const path of now.files) {
    if (known.has(path) || onList(path, old) || secretName(basename(path)) || blocked(path, about.places)) continue;
    const s = look(path);
    // The same file under another spelling of its name is not a new one.
    if (!s || ids.has(id(s))) continue;
    if (!(s.isFile() || s.isSymbolicLink())) now.left.add(path);
    else if (ended && s.birthtimeMs > ended) stays.push(path);
    else {
      made.push(path);
      note(path);
    }
  }
  return { about, changed, gone, made, stays, left: [...new Set([...about.left, ...now.left])].filter((path) => look(path)), seen: seen.join('\n') };
}

/** Moves a file or a link to a name that is free. On another disk it is copied and compared before it is removed. */
function move(from, to) {
  if (look(to)) throw new Error(`${to} is there already`);
  try { renameSync(from, to); } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    const s = look(from);
    if (s.isSymbolicLink()) symlinkSync(readlinkSync(from), to);
    else {
      copyFileSync(from, to, COPYFILE_EXCL);
      if (!sameBytes(from, to) || mark(look(from)) !== mark(s)) throw new Error(`the copy of ${from} is not the same as the file`);
    }
    unlinkSync(from);
  }
}

/**
 * Puts the files of a comparison back. Nothing is written over and nothing is deleted: what stands in a place is moved
 * into the folder `aside` first. Answers { back, moved, skipped: [[path, why]] }; an error it throws carries the same as `done`.
 */
export async function putBack(picture, aside, { about, changed, gone, made }) {
  const { places } = about;
  const done = { back: 0, moved: 0, skipped: [] };
  /** Where a path goes in the folder: the same names, below another number when one of them is taken. */
  const free = (path) => {
    const place = placeOf(path, places);
    const number = places.indexOf(place);
    for (let turn = 1; ; turn += 1) {
      const top = join(aside, turn === 1 ? `${number}` : `${number}-${turn}`);
      const to = join(top, relative(place, path));
      let at = dirname(to);
      while (at !== aside && (look(at)?.isDirectory() ?? true)) at = dirname(at);
      if (at === aside && !look(to)) return to;
    }
  };
  const setAside = (path) => {
    const to = free(path);
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    try { move(path, to); } catch (error) {
      if (error.code === 'ENOENT' && !look(path)) return null; // it is gone already
      throw error;
    }
    done.moved += 1;
    return to;
  };
  /** Removes a folder that holds nothing but empty folders. */
  const clear = (folder) => {
    try {
      for (const entry of readdirSync(folder, { withFileTypes: true })) if (entry.isDirectory()) clear(join(folder, entry.name));
      rmdirSync(folder);
    } catch (error) { if (!['ENOTEMPTY', 'EEXIST', 'ENOENT', 'EACCES', 'EPERM', 'ENOTDIR'].includes(error.code)) throw error; }
  };
  const create = (one) => {
    mkdirSync(dirname(one.path), { recursive: true });
    if (one.link !== undefined) symlinkSync(one.link, one.path);
    else {
      copyFileSync(join(picture, one.copy), one.path, COPY);
      chmodSync(one.path, one.mode);
    }
  };
  try {
    writeFileSync(join(aside, 'list.txt'), [
      `Moved here before "lit undo" put the files back. 0 is ${places.map((place, at) => `${place}${at + 1 < places.length ? `, ${at + 1} is ` : ''}`).join('')}.`,
      ...changed.map(({ path }) => `was changed: ${path}`), ...gone.map(({ path }) => `was gone: ${path}`), ...made.map((path) => `was new: ${path}`), '',
    ].join('\n'), { flush: true, mode: 0o600 });
    let turn = 0;
    for (const path of made) {
      if ((turn += 1) % 50 === 0) await rest();
      const way = blocked(path, places);
      if (way || look(path)?.isDirectory()) done.skipped.push([path, `${way ?? 'a folder'} is in the way`]);
      else if (look(path)) setAside(path);
    }
    for (const path of made) {
      for (let at = dirname(path); !places.includes(at) && at !== dirname(at); at = dirname(at)) try { rmdirSync(at); } catch { break; }
    }
    for (const one of [...changed, ...gone]) {
      if ((turn += 1) % 50 === 0) await rest();
      const way = blocked(one.path, places);
      if (!way && look(one.path)?.isDirectory()) clear(one.path);
      if (way || look(one.path)?.isDirectory()) {
        done.skipped.push([one.path, `${way ?? 'a folder with files that are not covered'} is in the way`]);
        continue;
      }
      if (same(one, picture)) continue; // another undo was here
      const to = look(one.path) ? setAside(one.path) : null;
      try { create(one); } catch (error) {
        if (error.code === 'EEXIST') {
          if (!same(one, picture)) done.skipped.push([one.path, 'something new stands there']);
          continue;
        }
        if (look(one.path)) setAside(one.path); // the half of it that was written
        if (to && !look(one.path)) {
          move(to, one.path);
          done.moved -= 1;
        }
        throw error;
      }
      done.back += 1;
    }
    return done;
  } catch (error) {
    throw Object.assign(new Error(why(error), { cause: error }), { done });
  }
}
