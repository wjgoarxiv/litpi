import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import * as undo from '../lib/undo.mjs';

const { LIMITS, take } = undo;
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const folder = () => realpathSync(mkdtempSync(join(tmpdir(), 'litpi-undo-')));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
/** Every file under a folder: its path, mode, and its content or the target of a link. */
function all(top, dir = top) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter(({ name }) => name !== '.git').flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return all(top, path);
    const s = lstatSync(path);
    return [`${relative(top, path)} ${(s.mode & 0o777).toString(8)} ${s.isSymbolicLink() ? `-> ${readlinkSync(path)}` : hash(readFileSync(path))}`];
  }).sort();
}
/** The contents alone, for "nothing is lost". */
const contents = (...tops) => new Set(tops.flatMap((top) => all(top)).map((line) => line.split(' ').slice(-1)[0]));
const gitState = (top) => ({
  index: hash(readFileSync(join(top, '.git', 'index'))), head: git(top, 'rev-parse', 'HEAD'), branch: git(top, 'symbolic-ref', 'HEAD'),
  refs: git(top, 'for-each-ref'), stash: git(top, 'stash', 'list'), objects: git(top, 'count-objects', '-v'),
});
/** Swaps functions of node:fs while `work` runs, for the module under test too. */
async function faked(changes, work) {
  const real = Object.fromEntries(Object.keys(changes).map((name) => [name, fs[name]]));
  Object.assign(fs, Object.fromEntries(Object.entries(changes).map(([name, make]) => [name, make(real[name])])));
  syncBuiltinESMExports();
  try { return await work(); } finally {
    Object.assign(fs, real);
    syncBuiltinESMExports();
  }
}
const failing = (code) => Object.assign(new Error(code), { code });

/** A folder with `put`; `repo` makes it a git repository with one commit of what `first` wrote. */
function project(first = {}, repo = true) {
  const root = folder();
  const w = join(root, 'work');
  mkdirSync(w);
  const put = (name, text, mode) => {
    const path = join(w, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { mode });
  };
  for (const [name, text] of Object.entries(first)) put(name, text);
  if (repo) {
    git(w, 'init', '-q', '-b', 'main');
    git(w, 'add', '-A');
    git(w, 'commit', '-qm', 'one', '--allow-empty');
  }
  const picture = join(root, 'pictures', 'one');
  return {
    root, w, put, picture, at: (name) => join(w, name), aside: join(root, 'aside'),
    snap: (more = {}) => take(picture, [w, ...(more.places ?? [])], more),
  };
}
const names = (w, list) => list.map((one) => relative(w, one.path ?? one)).sort();

// Taking -------------------------------------------------------------------------------------------------------------

test('a picture holds tracked, dirty, untracked and ignored files as they are on disk, and changes nothing in git', async () => {
  const { w, put, at, snap, picture } = project({ 'a.txt': 'a\n', 'gone.txt': 'g', 'dirty.txt': 'x', '.gitattributes': '*.txt text eol=crlf\n', '.gitignore': 'cache/\n*.db\n' });
  put('stashed', 's');
  git(w, 'stash', 'push', '-qu');
  put('dirty.txt', 'one');
  git(w, 'add', 'dirty.txt');
  put('dirty.txt', 'two\r\nmixed\n');
  rmSync(at('gone.txt'));
  put('new/한글 이름\n.txt', 'k');
  put('cache/deep/c', 'c');
  put('only/ignored.db', 'db');
  symlinkSync('a.txt', at('link'));
  const [files, state] = [all(w), gitState(w)];
  const about = await snap();
  assert.deepEqual(names(w, about.files), ['.gitattributes', '.gitignore', 'a.txt', 'cache/deep/c', 'dirty.txt', 'link', 'new/한글 이름\n.txt', 'only/ignored.db']);
  assert.equal(readFileSync(join(picture, about.files.find(({ path }) => path === at('dirty.txt')).copy), 'utf8'), 'two\r\nmixed\n');
  assert.equal(about.files.find(({ path }) => path === at('link')).link, 'a.txt');
  assert.deepEqual(about.left, []);
  assert.deepEqual(all(w), files);
  assert.deepEqual(gitState(w), state);
  assert.equal(statSync(picture).mode & 0o777, 0o700);
});
test('what a picture leaves out is named: secrets, large files, large ignored folders, other repositories', async () => {
  const { w, put, at, snap } = project({ 'a.txt': 'a', '.gitignore': 'big/\nheavy/\nsmall/\n.env\n' });
  for (const name of ['.env', 'conf/id_rsa', 'large', 'nested/n', 'small/inner/x', 'small/s']) put(name, 'x'.repeat(name === 'large' ? 2000 : 1));
  for (let i = 0; i < 4; i += 1) put(`big/${i}`, '');
  put('heavy/h', 'x'.repeat(900));
  for (const name of ['nested', 'small/inner']) git(at(name), 'init', '-q');
  const { files, left } = await snap({ limits: { ...LIMITS, file: 1000, folder: { files: 3, bytes: 800 } } });
  assert.deepEqual(names(w, files), ['.gitignore', 'a.txt', 'small/s']);
  assert.deepEqual(names(w, left), ['.env', 'big', 'conf/id_rsa', 'heavy', 'large', 'nested', 'small/inner']);
});
test('a second repository is covered, also inside the project; a submodule is not', async () => {
  const { root, w, put, at, snap } = project({ 'a.txt': 'a' });
  const other = join(root, 'other');
  mkdirSync(other);
  git(other, 'init', '-q');
  writeFileSync(join(other, 'o'), 'o');
  put('inner/i', 'i');
  git(at('inner'), 'init', '-q');
  git(other, 'add', '-A');
  git(other, 'commit', '-qm', 'one');
  git(w, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', other, 'sub');
  const { files, left } = await snap({ places: [other, at('inner')] });
  assert.deepEqual(names(w, files), ['../other/o', '.gitmodules', 'a.txt', 'inner/i']);
  assert.deepEqual(names(w, left), ['sub']);
});
test('without a repository, or without git, the folders are read, and node_modules and large ones are left out', async () => {
  const { w, put, at, snap, root } = project({ 'a.txt': 'a', 'src/deep/b': 'b', 'node_modules/m': 'm', 'src/node_modules/n': 'n', '.env': 'S' }, false);
  for (let i = 0; i < 4; i += 1) put(`big/${i}`, '');
  put('repo/r', 'r');
  git(at('repo'), 'init', '-q');
  const limits = { ...LIMITS, folder: { files: 3, bytes: 800 } };
  const { files, left } = await snap({ limits });
  assert.deepEqual(names(w, files), ['a.txt', 'src/deep/b']);
  assert.deepEqual(names(w, left), ['.env', 'big', 'node_modules', 'repo', 'src/node_modules']);
  const path = process.env.PATH;
  process.env.PATH = root;
  try { assert.deepEqual(names(w, (await take(join(root, 'pictures', 'two'), [w], { limits })).files), ['a.txt', 'src/deep/b']); } finally { process.env.PATH = path; }
});
test('a project inside an ignored folder of another repository is read like one without', async () => {
  const { root, at, put } = project({ '.gitignore': 'sub/\n' });
  put('sub/work/x', 'x');
  const { files } = await take(join(root, 'pictures', 'one'), [at('sub/work')]);
  assert.deepEqual(names(at('sub/work'), files), ['x']);
});
test('a file or folder that cannot be read, and a pipe, are named and do not hang it', async () => {
  const { w, put, at, snap } = project({ 'a.txt': 'a' });
  put('closed', 'x', 0o000);
  put('shut/x', 'x');
  chmodSync(at('shut'), 0o000);
  execFileSync('mkfifo', [at('pipe')]);
  try {
    const { files, left } = await snap();
    assert.deepEqual(names(w, files), ['a.txt']);
    assert.ok(['closed', 'shut'].every((name) => names(w, left).includes(name)), names(w, left).join());
  } finally { chmodSync(at('shut'), 0o755); }
});
test('a folder that is a link is never read through', async () => {
  const { root, w, at, snap } = project({ 'dir/x': 'mine' });
  mkdirSync(join(root, 'outside'));
  writeFileSync(join(root, 'outside', 'x'), 'not mine');
  rmSync(at('dir'), { recursive: true });
  symlinkSync(join(root, 'outside'), at('dir'));
  assert.deepEqual((await snap()).files, [{ path: join(w, 'dir'), link: join(root, 'outside') }]);
});
test('the plan is always covered, also in an ignored folder that is left out', async () => {
  const { w, put, at, snap } = project({ '.gitignore': 'plans/\n' });
  for (const name of ['a.md', '1', '2', '3']) put(`plans/${name}`, name);
  const { files, left } = await snap({ always: [at('plans/a.md')], limits: { ...LIMITS, folder: { files: 3, bytes: 800 } } });
  assert.deepEqual(names(w, files), ['.gitignore', 'plans/a.md']);
  assert.deepEqual(names(w, left), ['plans']);
});
test('a picture that cannot be finished leaves nothing behind and says why', async () => {
  const { picture, snap, w } = project({ a: 'a', b: 'b' });
  const before = all(w);
  let copies = 0;
  await faked({ copyFileSync: (real) => (...args) => { copies += 1; if (copies === 2) throw failing('ENOSPC'); real(...args); } }, async () => {
    await assert.rejects(snap(), /disk is full/u);
  });
  assert.equal(existsSync(picture), false);
  await assert.rejects(snap({ limits: { ...LIMITS, ms: -1 } }), /longer than/u);
  await assert.rejects(snap({ limits: { ...LIMITS, bytes: 1 } }), /more than/u);
  assert.equal(existsSync(picture), false);
  assert.deepEqual(all(w), before);
});
test('a file that changes while it is copied is copied again', async () => {
  const { picture, snap, at } = project({ a: 'one' });
  let first = true;
  const about = await faked({ copyFileSync: (real) => (...args) => {
    real(...args);
    if (first) writeFileSync(at('a'), 'other');
    first = false;
  } }, () => snap());
  assert.equal(readFileSync(join(picture, about.files[0].copy), 'utf8'), 'other');
});

// Putting back -------------------------------------------------------------------------------------------------------

const { compare, putBack } = undo;
const counts = ({ changed, gone, made, stays }) => [changed.length, gone.length, made.length, stays.length];
/** Undoes, and checks the one promise: each content that was there is still in the project or in the put-aside folder. */
async function undone({ w, root, picture }, { more = [], ended, expect = () => {} } = {}) {
  const aside = mkdtempSync(join(root, 'aside-'));
  const before = contents(w, ...more);
  const diff = await compare(picture, { ended });
  let answer;
  let error;
  try { answer = await putBack(picture, aside, diff); } catch (one) { error = one; }
  const after = contents(root);
  assert.deepEqual([...before].filter((one) => !after.has(one)), [], 'something was lost');
  await expect(error);
  if (!expect.length) assert.ifError(error);
  return { aside, diff, ...answer };
}

test('all files come back byte for byte, git stays as it is, and nothing the run left is lost', async () => {
  const all1 = project({ 'tracked.txt': 'a\nb\n', 'staged.txt': 'one', 'dirty.txt': 'x', 'deleted.txt': 'd', 'run.sh': '#!/bin/sh\n', 'dir/한글 이름.txt': 'k', 'a -\nb.txt': 'odd', 'dir/deep/x': 'x', '.gitattributes': '*.txt text eol=crlf\n', '.gitignore': 'cache/\n*.db\n.env\n' });
  const { root, w, put, at, picture, snap } = all1;
  const second = join(root, 'second');
  mkdirSync(second);
  git(second, 'init', '-q');
  writeFileSync(join(second, 's'), 's');
  git(second, 'add', '-A');
  git(second, 'commit', '-qm', 'one');
  chmodSync(at('run.sh'), 0o755);
  symlinkSync('tracked.txt', at('link'));
  git(w, 'add', '-A');
  git(w, 'commit', '-qm', 'two');
  put('stashed', 's');
  git(w, 'stash', 'push', '-qu');
  put('staged.txt', 'two');
  git(w, 'add', 'staged.txt');
  put('staged.txt', 'three\r\nmixed\n');
  put('dirty.txt', Buffer.from([0, 255, 13, 10, 10]));
  rmSync(at('deleted.txt'));
  for (const [name, text] of Object.entries({ 'untracked.bin': Buffer.from([1, 2, 0]), 'local.db': 'db', 'cache/c': 'c', '.env': 'S=1' })) put(name, text);
  utimesSync(at('tracked.txt'), 1e9, 1e9);
  const [before, beforeSecond] = [all(w), all(second)];
  await snap({ places: [second] });
  assert.deepEqual(counts(await compare(picture)), [0, 0, 0, 0]);

  for (const name of ['tracked.txt', 'staged.txt', 'dir/한글 이름.txt']) put(name, `bad ${name}`);
  for (const name of ['untracked.bin', 'local.db', 'link', 'cache', 'dir/deep']) rmSync(at(name), { recursive: true });
  chmodSync(at('run.sh'), 0o644);
  execFileSync('touch', ['-r', at('dirty.txt'), join(root, 'date')]);
  put('dirty.txt', Buffer.from([0, 255, 13, 10, 11]));
  execFileSync('touch', ['-r', join(root, 'date'), at('dirty.txt')]); // same size, same date
  symlinkSync('/nowhere', at('link'));
  put('cache', 'a file now');
  put('.env', 'S=2');
  put('deleted.txt', 'again');
  put('new/deep/n', 'new');
  mkdirSync(join(root, 'outside'));
  writeFileSync(join(root, 'outside', 'x'), 'not yours');
  symlinkSync(join(root, 'outside'), at('dir/deep'));
  renameSync(at('a -\nb.txt'), at('moved'));
  writeFileSync(join(second, 's'), 'bad s');
  git(second, 'commit', '-qam', 'run');
  git(w, 'add', 'tracked.txt');
  git(w, 'commit', '-qm', 'run');
  const state = gitState(w);

  const { diff, aside, skipped } = await undone(all1, { more: [second] });
  assert.deepEqual(counts(diff), [7, 5, 5, 0]);
  const open = (list) => list.filter((line) => !line.startsWith('.env '));
  assert.deepEqual(open(all(w)), open(before));
  assert.deepEqual(all(second), beforeSecond);
  assert.equal(readFileSync(at('.env'), 'utf8'), 'S=2');
  assert.deepEqual(all(join(root, 'outside')).length, 1);
  assert.equal(existsSync(at('new')), false);
  assert.deepEqual(skipped, []);
  assert.deepEqual(gitState(w), state);
  assert.match(readFileSync(join(aside, 'list.txt'), 'utf8'), /new\/deep\/n/u);
  assert.deepEqual(counts(await compare(picture)), [0, 0, 0, 0]);
  assert.ok(Date.now() - statSync(at('tracked.txt')).mtimeMs < 60_000); // a build sees that it changed
});
test('a file and a folder that changed places change back', async () => {
  const all1 = project({ one: 'a file', 'two/x': 'in a folder' });
  const { w, put, at, snap } = all1;
  const before = all(w);
  await snap();
  for (const name of ['one', 'two']) rmSync(at(name), { recursive: true });
  put('one/deep/er', 'folder now');
  put('two', 'file now');
  await undone(all1);
  assert.deepEqual(all(w), before);
});
test('a folder with something uncovered where a file was stays, and it is said', async () => {
  const all1 = project({ one: 'a file', two: '2' });
  const { put, at, snap } = all1;
  await snap();
  rmSync(at('one'));
  put('one/.env', 'S');
  put('two', 'bad');
  const { skipped } = await undone(all1);
  assert.deepEqual(skipped.map(([path]) => path), [at('one')]);
  assert.equal(readFileSync(at('one/.env'), 'utf8'), 'S');
  assert.equal(readFileSync(at('two'), 'utf8'), '2');
});
test('nothing is written or moved behind a link, also when git does not name the link', async () => {
  const all1 = project({ 'dir/x': 'mine', '.gitignore': '' });
  const { root, at, snap, picture } = all1;
  await snap();
  mkdirSync(join(root, 'outside'));
  writeFileSync(join(root, 'outside', 'x'), 'not mine');
  rmSync(at('dir'), { recursive: true });
  const diff = await compare(picture);
  symlinkSync(join(root, 'outside'), at('dir')); // after the list was made
  const aside = join(root, 'aside');
  mkdirSync(aside);
  const { skipped } = await putBack(picture, aside, diff);
  assert.deepEqual(skipped.map(([path]) => path), [at('dir/x')]);
  assert.deepEqual(all(join(root, 'outside')), [`x 644 ${hash('not mine')}`]);
});
test('a file made after the run ended stays, and one made during it goes aside', async () => {
  const all1 = project({ a: 'a' });
  const { put, at, snap } = all1;
  await snap();
  put('during', 'd');
  await new Promise((next) => { setTimeout(next, 30); });
  const ended = Date.now();
  await new Promise((next) => { setTimeout(next, 30); });
  put('after', 'mine');
  const { diff } = await undone(all1, { ended });
  assert.deepEqual([diff.made, diff.stays], [[at('during')], [at('after')]]);
  assert.deepEqual([existsSync(at('during')), readFileSync(at('after'), 'utf8')], [false, 'mine']);
});
test('a file under another spelling of its name is not taken for a new one', async () => {
  for (const repo of [true, false]) {
    const all1 = project({ 'Readme.md': 'r', ['caf\u00e9'.normalize('NFD')]: 'c' }, repo);
    const { w, at, snap, picture } = all1;
    await snap();
    renameSync(at('Readme.md'), at('README.md'));
    const kept = existsSync(at('Readme.md')); // false where names differ by case
    const { made, gone } = await compare(picture);
    assert.deepEqual([made.length, gone.length], kept ? [0, 0] : [1, 1]);
    await undone(all1);
    assert.ok(existsSync(at('Readme.md')));
    assert.equal(all(w).length, 2);
  }
});
test('what was left out at the start, or is too large now, is not touched', async () => {
  const all1 = project({ a: 'a', '.gitignore': 'big/\nnode_modules/\n' });
  const { put, at, snap } = all1;
  const limits = { ...LIMITS, folder: { files: 3, bytes: 800 } };
  for (let i = 0; i < 4; i += 1) put(`big/${i}`, `${i}`);
  await snap({ limits });
  rmSync(at('big/0'));
  put('big/new', 'n');
  put('node_modules/m', 'm');
  rmSync(at('.gitignore'));
  put('.gitignore', 'node_modules/\n');
  const { diff } = await undone(all1);
  assert.deepEqual([diff.made, diff.changed.length], [[], 1]);
  assert.ok(existsSync(at('big/new')) && existsSync(at('node_modules/m')));
  assert.ok(diff.left.includes(at('node_modules')));
});
test('a full disk stops it with the file in its place, and it goes on later', async () => {
  const all1 = project({ a: 'a', b: 'b', c: 'c' });
  const { w, put, snap, picture } = all1;
  const before = all(w);
  await snap();
  for (const name of ['a', 'b', 'c']) put(name, `bad ${name}`);
  let copies = 0;
  await faked({ copyFileSync: (real) => (from, to, how) => {
    copies += 1;
    if (copies !== 2) return real(from, to, how);
    writeFileSync(to, 'ha'); // half of it
    throw failing('ENOSPC');
  } }, () => undone(all1, { expect: (error) => { assert.match(error.message, /disk is full/u); } }));
  assert.deepEqual(all(w).filter((line) => !before.includes(line)).length, 2);
  assert.equal(readFileSync(join(w, 'b'), 'utf8'), 'bad b');
  assert.deepEqual(counts(await compare(picture)), [2, 0, 0, 0]);
  await undone(all1);
  assert.deepEqual(all(w), before);
});
test('nothing is changed when the list cannot be written', async () => {
  const all1 = project({ a: 'a' });
  const { w, put, snap } = all1;
  await snap();
  put('a', 'bad');
  put('new', 'n');
  const before = all(w);
  await faked({ writeFileSync: (real) => (path, ...rest) => { if (String(path).endsWith('list.txt')) throw failing('ENOSPC'); return real(path, ...rest); } },
    () => undone(all1, { expect: (error) => { assert.match(error.message, /disk is full/u); } }));
  assert.deepEqual(all(w), before);
});
test('across two disks a file is copied, compared and only then removed', async () => {
  const across = (real) => (from, to) => { if (dirname(from) !== dirname(to) || !String(to).includes('picture')) throw failing('EXDEV'); return real(from, to); };
  for (const broken of [false, true]) {
    const all1 = project({ a: 'a', b: 'b' });
    const { w, put, at, snap } = all1;
    const before = all(w);
    await snap();
    put('a', 'bad a');
    put('new', 'n');
    symlinkSync('a', at('made-link'));
    const changes = { renameSync: across };
    if (broken) changes.copyFileSync = (real) => (from, to, how) => { real(from, to, how); if (from === at('new')) writeFileSync(to, 'torn'); };
    await faked(changes, () => undone(all1, broken ? { expect: (error) => { assert.match(error.message, /not the same/u); } } : {}));
    if (broken) assert.equal(readFileSync(at('new'), 'utf8'), 'n');
    else assert.deepEqual(all(w), before);
  }
});
test('stopped at any moment, it can be done again and nothing is lost', async () => {
  for (const name of ['renameSync', 'copyFileSync', 'chmodSync', 'symlinkSync', 'rmdirSync']) {
    for (let stop = 1; stop < 6; stop += 1) {
      for (const after of [false, true]) {
        const all1 = project({ a: 'a', b: 'b', 'dir/c': 'c' });
        const { root, w, put, at, snap, picture } = all1;
        symlinkSync('a', at('link'));
        const before = all(w);
        await snap();
        for (const one of ['a', 'b', 'new/n', 'new/deep/m']) put(one, `bad ${one}`);
        for (const one of ['dir', 'link']) rmSync(at(one), { recursive: true });
        const had = contents(w);
        const diff = await compare(picture);
        // From here on no function works any more, as if the program had been closed.
        let dead = false;
        let calls = 0;
        const dies = (real, one) => (...args) => {
          if (dead) throw new Error('closed');
          if (one === name) calls += 1;
          if (one === name && calls === stop) {
            dead = true;
            if (after) real(...args);
            throw new Error('closed');
          }
          return real(...args);
        };
        const aside = mkdtempSync(join(root, 'aside-'));
        await faked(Object.fromEntries(['renameSync', 'copyFileSync', 'chmodSync', 'symlinkSync', 'rmdirSync', 'rmSync', 'unlinkSync', 'mkdirSync'].map((one) => [one, (real) => dies(real, one)])),
          () => putBack(picture, aside, diff).catch(() => {}));
        await undone(all1);
        const label = `${name} ${stop} ${after}`;
        assert.deepEqual(all(w), before, label);
        const has = contents(root);
        assert.deepEqual([...had].filter((one) => !has.has(one)), [], label);
      }
    }
  }
});
test('two at once lose nothing', async () => {
  const files = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`f${i}`, `${i}`]));
  const { root, w, put, snap, picture } = project(files);
  const before = all(w);
  await snap();
  for (const name of Object.keys(files)) put(name, `bad ${name}`);
  put('new', 'n');
  const had = contents(w);
  const diffs = [await compare(picture), await compare(picture)];
  await Promise.all(diffs.map((diff, i) => { mkdirSync(join(root, `aside${i}`)); return putBack(picture, join(root, `aside${i}`), diff); }));
  assert.deepEqual(all(w), before);
  const has = contents(root);
  assert.deepEqual([...had].filter((one) => !has.has(one)), []);
});
test('something that appears in the place of a file is not written over', async () => {
  const { root, w, put, at, snap, picture } = project({ a: 'a' });
  await snap();
  put('a', 'bad');
  const diff = await compare(picture);
  const aside = join(root, 'aside');
  mkdirSync(aside);
  const { skipped } = await faked({ copyFileSync: (real) => (from, to, how) => { writeFileSync(to, 'just now'); return real(from, to, how); } }, () => putBack(picture, aside, diff));
  assert.deepEqual([readFileSync(at('a'), 'utf8'), skipped.length, contents(aside).has(hash('bad'))], ['just now', 1, true]);
  assert.equal(all(w).length, 1);
});
test('a damaged picture changes nothing', async () => {
  const all1 = project({ a: 'a', b: 'b' });
  const { w, put, snap, picture } = all1;
  const { files } = await snap();
  put('a', 'bad');
  const before = all(w);
  writeFileSync(join(picture, files[0].copy), 'shorter or longer');
  await assert.rejects(compare(picture), /damaged/u);
  rmSync(join(picture, files[0].copy));
  await assert.rejects(compare(picture), /damaged/u);
  assert.deepEqual(all(w), before);
});
test('a covered folder that is gone comes back, and one that became a link is left alone', async () => {
  const { root, w, at, snap, picture } = project({ a: 'a' });
  const second = join(root, 'second');
  mkdirSync(second);
  writeFileSync(join(second, 's'), 's');
  await snap({ places: [second] });
  rmSync(second, { recursive: true });
  const aside = join(root, 'aside');
  mkdirSync(aside);
  await putBack(picture, aside, await compare(picture));
  assert.equal(readFileSync(join(second, 's'), 'utf8'), 's');
  rmSync(second, { recursive: true });
  symlinkSync(w, second);
  await assert.rejects(compare(picture), /second/u);
  assert.equal(readFileSync(at('a'), 'utf8'), 'a');
});
