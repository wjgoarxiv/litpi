// The font with the round ends, for a Linux computer that has none, from one release that is pinned byte for byte. Only
// the installer comes here; nothing in a session loads this file.
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { linkSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fontFolder, glyphs, iconFontHere, overSsh, systemOf } from './round.mjs';

const LIMIT = 60000;
/** `at` is where a file stands in the archive: its bytes are always the same. */
export const PINS = {
  url: 'https://github.com/ryanoasis/nerd-fonts/releases/download/v3.5.1/NerdFontsSymbolsOnly.zip',
  sha256: 'fdca3682534f6f65e1ccb2345b0362ccf67d9b8eca7c8025330946e93e2473bc',
  most: 4 << 20,
  files: [
    { name: 'SymbolsNerdFontMono-Regular.ttf', at: 1437378, packed: 1613259, size: 2610012, sha256: 'fe471e538392f51910faab985fa8e192a39dd3426125edd15b71b3680df0e749' },
    { name: 'SymbolsNerdFontMono-LICENSE.txt', at: 3050702, packed: 638, size: 1082, sha256: '84a7a98c82140fb12c37fe42b93805baa16024cb3e5acc599b7ffe612c55d847' },
  ],
};
const NAMES = PINS.files.map(({ name }) => name);

const sum = (bytes) => createHash('sha256').update(bytes).digest('hex');
const check = (bytes, sha256) => { if (sum(bytes) !== sha256) throw new Error('the download is not the expected file'); };
const isThere = (path) => {
  try { return lstatSync(path); } catch { return null; }
};
const receiptOf = (home, env) => join(env.LITPI_HOME || join(home, '.litpi'), 'fonts.json');
/** The first folder on the way from the home to the fonts that is a link to somewhere else. */
function linked(folder, { home, env }) {
  const top = isAbsolute(env.XDG_DATA_HOME ?? '') ? env.XDG_DATA_HOME : home;
  for (let at = folder; at.length > top.length; at = dirname(at)) if (isThere(at)?.isSymbolicLink()) return at;
  return null;
}
/** Why no font is added here, though there is none. */
function skip({ env, platform }) {
  const system = { darwin: 'Mac', win32: 'Windows' }[systemOf(env, platform)];
  if (system) return `a ${system} terminal uses only the font that is set in it`;
  if (overSsh(env)) return 'over SSH a font on this machine changes nothing on your screen';
  if (glyphs(env) === 'square') return 'LITPI_HUD_GLYPHS=square asks for square ends';
  return null;
}
const filled = (given) => ({ home: homedir(), env: process.env, platform: process.platform, ...given });

export function iconFontPlan(given) {
  const options = filled(given);
  const why = skip(options);
  if (why) return `No icon font is added: ${why}.`;
  if (iconFontHere(options)) return 'An icon font is already here, so none is added.';
  return `The font "Symbols Nerd Font Mono" (2.6 MB, for round ends) and its licence go to ${fontFolder(options)}, from github.com/ryanoasis/nerd-fonts v3.5.1.`;
}

async function download(pins, fetchImpl, limit) {
  const stop = new AbortController();
  let timer;
  const late = new Promise((_done, fail) => {
    timer = setTimeout(() => { fail(new Error(`the download took longer than ${limit / 1000} seconds`)); stop.abort(); }, limit);
  });
  const load = async () => {
    const answer = await fetchImpl(pins.url, { signal: stop.signal });
    if (!answer.ok) throw new Error(`github.com answered ${answer.status}`);
    const parts = [];
    let size = 0;
    for await (const part of answer.body) {
      size += part.length;
      if (size > pins.most) throw new Error('the download is too large');
      parts.push(part);
    }
    return Buffer.concat(parts);
  };
  try { return await Promise.race([load(), late]); } finally { clearTimeout(timer); stop.abort(); }
}

/** Gives the file its name only when the name is free, and never half written. Answers whether it was. */
function claim(path, bytes) {
  const half = join(dirname(path), `.litpi-${randomUUID()}.tmp`);
  try {
    writeFileSync(half, bytes, { flag: 'wx', mode: 0o644 });
    linkSync(half, path);
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  } finally { rmSync(half, { force: true }); }
}

/** Adds the font when none is here. Answers { status: 'here' | 'added' | 'skipped' | 'failed', why, path }, and never throws. */
export async function addIconFont(given) {
  const options = filled(given);
  const { home, env, pins = PINS, fetchImpl = globalThis.fetch, limit = LIMIT } = options;
  const added = [];
  try {
    const no = skip(options);
    if (no) return { status: 'skipped', why: no, path: null };
    if (iconFontHere(options)) return { status: 'here', why: 'an icon font is already installed', path: null };
    const folder = fontFolder(options);
    const [font] = pins.files.map(({ name }) => join(folder, name));
    const taken = () => { throw new Error(`something else is already at ${font}`); };
    const free = () => {
      const link = linked(folder, options);
      if (link) throw new Error(`${link} is a link to another place`);
      if (isThere(font)) taken();
    };
    free();
    const archive = await download(pins, fetchImpl, limit);
    check(archive, pins.sha256);
    const files = pins.files.map(({ name, at, packed, size, sha256 }) => {
      const bytes = inflateRawSync(archive.subarray(at, at + packed), { maxOutputLength: size });
      check(bytes, sha256);
      return { path: join(folder, name), bytes, sha256 };
    });
    mkdirSync(folder, { recursive: true });
    free();
    for (const { path, bytes, sha256 } of files) {
      if (claim(path, bytes)) added.push({ path, sha256 });
      else if (path === font) taken();
    }
    const receipt = receiptOf(home, env);
    mkdirSync(dirname(receipt), { recursive: true, mode: 0o700 });
    const half = `${receipt}.${randomUUID()}.tmp`;
    writeFileSync(half, `${JSON.stringify({ files: added }, null, 2)}\n`, { mode: 0o600 });
    renameSync(half, receipt);
    // Without fc-cache the font is found too, only later.
    await new Promise((done) => { execFile('fc-cache', ['-f', folder], { env, timeout: LIMIT }, () => { done(); }); });
    return { status: 'added', why: 'no icon font was here', path: font };
  } catch (error) {
    for (const { path } of added) rmSync(path, { force: true });
    return { status: 'failed', why: error.cause?.code ? `github.com cannot be reached (${error.cause.code})` : error.message, path: null };
  }
}

/** What LitPi added: { files } that are as they were, and { changed } ones, which are the user's now. Null when nothing is there. */
export function ownIconFont(given) {
  const options = filled(given);
  const own = { files: [], changed: [] };
  let noted = [];
  try { noted = JSON.parse(readFileSync(receiptOf(options.home, options.env), 'utf8')).files; } catch { /* no font was added */ }
  for (const one of Array.isArray(noted) ? noted : []) {
    if (typeof one?.path !== 'string' || !NAMES.includes(basename(one.path)) || !isThere(one.path)) continue;
    let same = false;
    try { same = isThere(one.path).isFile() && !linked(dirname(one.path), options) && sum(readFileSync(one.path)) === one.sha256; } catch { /* not readable, so not known */ }
    own[same ? 'files' : 'changed'].push(one.path);
  }
  return own.files.length + own.changed.length > 0 ? own : null;
}
/** Takes out what is unchanged and forgets the rest. Answers { status: 'removed' | 'kept' | 'none', why, path }, and never throws. */
export function removeIconFont(given) {
  const { home, env } = filled(given);
  const own = ownIconFont(given);
  try {
    for (const path of own?.files ?? []) rmSync(path);
    rmSync(receiptOf(home, env), { force: true });
  } catch (error) { return { status: 'kept', why: error.message, path: own?.files[0] ?? null }; } // the receipt stays for the next try
  if (!own) return { status: 'none', why: 'LitPi added no font', path: null };
  return own.changed.length > 0 ? { status: 'kept', why: 'it was changed since LitPi added it', path: own.changed[0] } : { status: 'removed', why: '', path: own.files[0] };
}
