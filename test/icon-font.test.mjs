import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { addIconFont, iconFontPlan, ownIconFont, PINS, removeIconFont } from '../lib/icon-font.mjs';

const box = () => mkdtempSync(join(tmpdir(), 'litpi-'));
const sum = (bytes) => createHash('sha256').update(bytes).digest('hex');
const [FONT, LICENCE] = ['SymbolsNerdFontMono-Regular.ttf', 'SymbolsNerdFontMono-LICENSE.txt'];

/** A small archive in the place of the real one: some bytes, and in them the two packed files. */
function archive() {
  const [font, licence] = [Buffer.from('a font '.repeat(500)), Buffer.from('a licence')];
  const [one, two] = [font, licence].map((bytes) => deflateRawSync(bytes));
  const bytes = Buffer.concat([Buffer.from('head'), one, Buffer.from('between'), two]);
  return { bytes, pins: { ...PINS, sha256: sum(bytes), files: [
    { name: FONT, at: 4, packed: one.length, size: font.length, sha256: sum(font) },
    { name: LICENCE, at: 11 + one.length, packed: two.length, size: licence.length, sha256: sum(licence) },
  ] } };
}
const { bytes, pins } = archive();
function setup() {
  const home = box();
  const asked = [];
  const folder = join(home, '.local/share/fonts');
  const options = { home, env: { PATH: '' }, platform: 'linux', pins, shared: [], fetchImpl: async (url) => { asked.push(url); return new Response(bytes); } };
  return { home, folder, asked, options, add: (more) => addIconFont({ ...options, ...more }), receipt: join(home, '.litpi', 'fonts.json') };
}
const nothing = ({ home }) => assert.deepEqual(readdirSync(home, { recursive: true }).filter((name) => lstatSync(join(home, name)).isFile()), []);

test('the font and its licence are added, noted, and taken out again', async () => {
  const { folder, asked, options, add, receipt } = setup();
  assert.match(iconFontPlan(options), /Symbols Nerd Font Mono.*github\.com\/ryanoasis\/nerd-fonts/u);
  assert.ok(iconFontPlan(options).includes(folder));
  assert.deepEqual(asked, []);
  const { status, path } = await add();
  assert.deepEqual([status, path], ['added', join(folder, FONT)]);
  assert.deepEqual(asked, [PINS.url]);
  assert.deepEqual(readdirSync(folder).sort(), [LICENCE, FONT]);
  assert.equal(sum(readFileSync(path)), pins.files[0].sha256);
  assert.equal(lstatSync(receipt).mode & 0o777, 0o600);
  assert.equal((await add()).status, 'here');
  assert.match(iconFontPlan(options), /already/u);
  assert.equal(asked.length, 1);
  assert.deepEqual(ownIconFont(options), { files: [path, join(folder, LICENCE)], changed: [] });
  assert.deepEqual(removeIconFont(options), { status: 'removed', why: '', path });
  assert.deepEqual(readdirSync(folder), []);
  assert.equal(existsSync(receipt), false);
  assert.equal(ownIconFont(options), null);
  assert.equal(removeIconFont(options).status, 'none');
});

test('XDG_DATA_HOME moves the folder, and fc-cache is told', async () => {
  const { options, add } = setup();
  const [data, bin] = [box(), box()];
  writeFileSync(join(bin, 'fc-cache'), `#!/bin/sh\necho "$@" > "${bin}/said"\n`, { mode: 0o755 });
  const { status, path } = await add({ env: { ...options.env, PATH: `${bin}:/bin`, XDG_DATA_HOME: data } });
  assert.deepEqual([status, path], ['added', join(data, 'fonts', FONT)]);
  assert.equal(readFileSync(join(bin, 'said'), 'utf8').trim(), `-f ${join(data, 'fonts')}`);
});

test('macOS, Windows, WSL, SSH and a wish for square ends: nothing is fetched, and it says why', async () => {
  for (const [more, why] of [[{ platform: 'darwin' }, /Mac/u], [{ platform: 'win32' }, /Windows/u], [{ env: { WSL_DISTRO_NAME: 'Ubuntu' } }, /Windows/u], [{ env: { SSH_TTY: '/dev/pts/1' } }, /SSH/u], [{ env: { LITPI_HUD_GLYPHS: 'square' } }, /LITPI_HUD_GLYPHS/u]]) {
    const one = setup();
    const answer = await one.add(more);
    assert.equal(answer.status, 'skipped');
    assert.match(answer.why, why);
    assert.match(iconFontPlan({ ...one.options, ...more }), why);
    assert.deepEqual(one.asked, []);
    nothing(one);
  }
});

test('a wrong archive, a wrong file, a refusal or a flood leaves nothing behind', async () => {
  const endless = () => new Response(new ReadableStream({ pull(to) { to.enqueue(new Uint8Array(1 << 20)); } }));
  const files = [{ ...pins.files[0], sha256: '0'.repeat(64) }, pins.files[1]];
  for (const [more, why] of [
    [{ fetchImpl: async () => new Response('other bytes') }, /not the expected/u],
    [{ pins: { ...pins, files } }, /not the expected/u],
    [{ pins: { ...pins, files: [{ ...pins.files[0], at: 0 }] } }, /./u],
    [{ fetchImpl: async () => new Response('', { status: 503 }) }, /503/u],
    [{ fetchImpl: async () => endless() }, /too large/u],
    [{ fetchImpl: async () => { throw new TypeError('fetch failed', { cause: Object.assign(new Error('x'), { code: 'ENOTFOUND' }) }); } }, /ENOTFOUND/u],
    [{ fetchImpl: null }, /./u],
  ]) {
    const one = setup();
    const answer = await one.add(more);
    assert.equal(answer.status, 'failed');
    assert.match(answer.why, why);
    nothing(one);
  }
});

test('a download that hangs is given up, before and after its first byte', async () => {
  const hang = (_url, { signal }) => new Promise((_done, fail) => { signal.addEventListener('abort', () => { fail(signal.reason); }); });
  const deaf = () => new Promise(() => {}); // does not even hear that it shall stop
  const slow = async () => new Response(new ReadableStream({ start(to) { to.enqueue(new Uint8Array(3)); } }));
  for (const fetchImpl of [hang, deaf, slow]) {
    const one = setup();
    const { status, why } = await one.add({ fetchImpl, limit: 60 });
    assert.equal(status, 'failed');
    assert.match(why, /took longer/u);
    nothing(one);
  }
});

test('nothing that is there is replaced', async () => {
  for (const place of ['a folder', 'a link']) {
    const { folder, add, asked } = setup();
    mkdirSync(folder, { recursive: true });
    if (place === 'a folder') mkdirSync(join(folder, FONT));
    else symlinkSync(join(folder, 'gone'), join(folder, FONT));
    const { status, why } = await add();
    assert.equal(status, 'failed');
    assert.ok(why.includes(join(folder, FONT)));
    assert.deepEqual(asked, []);
    assert.deepEqual(readdirSync(folder), [FONT]);
  }
  // The licence of the user, or of another program, stays and is not LitPi's to remove.
  const { folder, add, options } = setup();
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, LICENCE), 'mine');
  assert.equal((await add()).status, 'added');
  assert.equal(removeIconFont(options).status, 'removed');
  assert.equal(readFileSync(join(folder, LICENCE), 'utf8'), 'mine');
});

test('a font that somebody else adds during the download stays theirs', async () => {
  const { folder, add, options } = setup();
  const { status } = await add({ fetchImpl: async () => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, FONT), 'theirs');
    return new Response(bytes);
  } });
  assert.equal(status, 'failed');
  assert.deepEqual(readdirSync(folder), [FONT]);
  assert.equal(ownIconFont(options), null);
  assert.equal(readFileSync(join(folder, FONT), 'utf8'), 'theirs');
});

test('a font folder that is a link is left alone', async () => {
  const { home, add, asked } = setup();
  const other = box();
  mkdirSync(join(home, '.local/share'), { recursive: true });
  symlinkSync(other, join(home, '.local/share/fonts'));
  const { status, why } = await add();
  assert.equal(status, 'failed');
  assert.match(why, /link/u);
  assert.deepEqual([asked, readdirSync(other)], [[], []]);
});

test('a receipt that cannot be written takes the font back out', async () => {
  const { home, folder, add } = setup();
  writeFileSync(join(home, '.litpi'), 'a file');
  assert.equal((await add()).status, 'failed');
  assert.deepEqual(readdirSync(folder), []);
});

test('uninstall keeps a changed file, and trusts no path that is not a font of LitPi', async () => {
  const { home, folder, add, options, receipt } = setup();
  await add();
  writeFileSync(join(folder, FONT), 'changed');
  assert.deepEqual(ownIconFont(options), { files: [join(folder, LICENCE)], changed: [join(folder, FONT)] });
  const { status, why, path } = removeIconFont(options);
  assert.deepEqual([status, path], ['kept', join(folder, FONT)]);
  assert.match(why, /changed/u);
  assert.deepEqual(readdirSync(folder), [FONT]);
  assert.equal(readFileSync(join(folder, FONT), 'utf8'), 'changed');

  const mine = join(home, 'mine.txt');
  writeFileSync(mine, 'mine');
  writeFileSync(receipt, JSON.stringify({ files: [{ path: mine, sha256: sum('mine') }, { path: 5 }, null] }));
  assert.equal(removeIconFont(options).status, 'none');
  assert.equal(readFileSync(mine, 'utf8'), 'mine');
  writeFileSync(receipt, '{');
  assert.equal(removeIconFont(options).status, 'none');

  // The folder became a link after the install: what is behind it is not LitPi's place.
  const two = setup();
  await two.add();
  const other = box();
  for (const name of [FONT, LICENCE]) writeFileSync(join(other, name), readFileSync(join(two.folder, name)));
  rmSync(two.folder, { recursive: true });
  symlinkSync(other, two.folder);
  assert.equal(removeIconFont(two.options).status, 'kept');
  assert.equal(readdirSync(other).length, 2);
});
