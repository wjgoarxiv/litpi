import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hashOf } from '../lib/extras.mjs';
import { setup } from '../lib/setup.mjs';
import { readState, settingsDir, updateState } from '../lib/state.mjs';
import { ternOf } from '../lib/tern.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const HOST = join(ROOT, 'test/fixtures/stand-in-host.mjs');
const QUESTION = /sidebar of Tern\? \[y\/N\]/u;

/** A home of its own with stand-ins for these programs, or with the real Tern and settings of its own for it. */
function box(programs, real = null) {
  const top = mkdtempSync(join(tmpdir(), 'litpi-list-'));
  const [home, bin, log] = ['home', 'bin', 'log'].map((name) => join(top, name));
  for (const folder of [home, bin]) mkdirSync(folder);
  for (const program of programs) {
    if (process.platform === 'win32') writeFileSync(join(bin, `${program}.cmd`), `@"${process.execPath}" "${HOST}" ${program} %*\r\n`);
    else writeFileSync(join(bin, program), `#!/bin/sh\nexec '${process.execPath}' '${HOST}' ${program} "$@"\n`, { mode: 0o755 });
  }
  const { SystemRoot, ComSpec } = process.env;
  const config = join(home, 'tern-settings');
  const env = {
    HOME: home, USERPROFILE: home, PATH: bin, STAND_IN_LOG: log, LITPI_HUD_GLYPHS: 'square', TERN_EXE: real ?? join(bin, 'tern'),
    TERN_CONFIG_DIR: config, TERN_DAEMON_SOCKET: join(top, 'd.sock'), ...(SystemRoot && { SystemRoot, ComSpec }),
  };
  const cli = (words, more = {}) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(ROOT, 'bin/litpi.mjs'), ...words], { cwd: top, env: { ...env, ...more }, encoding: 'utf8' });
    return { status, text: stdout + stderr };
  };
  /** A command with answers, as in a terminal. */
  const talk = async (word, answers, flags = {}, more = {}) => {
    const [said, asked] = [[], []];
    const ask = async (question) => {
      asked.push(question);
      assert.ok(answers.length > 0, `one question too many: ${question}`);
      return answers.shift();
    };
    const status = await setup(word, flags, { home, env: { ...env, ...more }, say: (text) => said.push(text), ask });
    assert.deepEqual(answers, [], 'every answer was used');
    return { status, asked, text: said.join('\n') };
  };
  const ran = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter((line) => line.startsWith('tern')) : []);
  const settings = settingsDir(join(home, '.litpi'));
  return { home, cli, talk, ran, settings, list: join(config, 'plugins/litpi'), link: join(config, 'plugins/litpi.path'), there: join(home, 'windows/plugins/litpi') };
}
const same = (list) => hashOf(list) === hashOf(join(ROOT, 'tern'));

test('the list is one question with No as the answer of Enter, and a no is kept', async () => {
  const { talk, ran, list } = box(['pi', 'tern']);
  const first = await talk('install', ['', '', 'n']);
  assert.equal(first.status, 0, first.text);
  assert.match(first.asked[1], QUESTION);
  assert.match(first.text, /list in Tern: not added.*tern install/u);
  assert.ok(!existsSync(list));
  for (const word of ['install', 'update']) {
    const { asked } = await talk(word, word === 'install' ? [''] : []);
    assert.ok(!asked.some((one) => QUESTION.test(one)), word);
  }
  assert.deepEqual(ran(), []);
});

for (const real of [false, true]) {
  const tern = real ? ternOf({ PATH: process.env.PATH }) : null;
  test(`${real ? 'the real Tern' : 'a stand-in for Tern'}: a yes adds the list, a second install leaves it, and uninstall takes it out`, { skip: real && !tern && 'no Tern here' }, async () => {
    const { talk, cli, list, settings } = box(real ? ['pi'] : ['pi', 'tern'], tern);
    const { status, text } = await talk('install', ['', 'y', 'n']);
    assert.equal(status, 0, text);
    assert.match(text, /list in Tern: added/u);
    assert.ok(same(list));
    const again = await talk('install', ['']);
    assert.equal(again.asked.length, 1);
    assert.ok(same(list));
    assert.match(cli(['tern']).text, /is in the sidebar of Tern/u);
    const out = cli(['uninstall']);
    assert.equal(out.status, 0, out.text);
    assert.match(out.text, /list in Tern: out/u);
    assert.ok(!existsSync(list));
    assert.equal(readState(settings).tern, undefined, 'after a new install the question comes again');
  });
}

test('an update renews an older list of LitPi without a question, and so does an install', async () => {
  const tern = ternOf({ PATH: process.env.PATH });
  for (const [word, real] of [['update'], ['install'], ...(tern ? [['update', tern]] : [])]) {
    const { cli, ran, list, settings } = box(real ? ['pi'] : ['pi', 'tern'], real);
    cli(['install', '--yes']);
    mkdirSync(list, { recursive: true });
    writeFileSync(join(list, 'plugin.toml'), 'id = "litpi"\nversion = "0.9.0"\n');
    await updateState(settings, (state) => ({ ...state, extrasLater: true, tern: { hash: hashOf(list) } }));
    const { status, text } = cli([word, ...(word === 'install' ? ['--yes'] : [])]);
    assert.equal(status, 0, text);
    assert.match(text, /list in Tern: renewed/u);
    if (!real) assert.deepEqual(ran(), ['tern plugin install --force']);
    assert.ok(same(list));
  }
});

test('a list that is linked, changed or of someone else stays, and it is said', async () => {
  const cases = {
    linked: ({ link, list }) => { mkdirSync(join(list, '..'), { recursive: true }); writeFileSync(link, '/work/my-litpi'); },
    foreign: ({ list }) => { mkdirSync(list, { recursive: true }); writeFileSync(join(list, 'plugin.toml'), 'id = "litpi"\n'); },
    async changed({ list, settings }) {
      cpSync(join(ROOT, 'tern'), list, { recursive: true });
      await updateState(settings, (state) => ({ ...state, tern: { hash: hashOf(list) } }));
      appendFileSync(join(list, 'list.css'), '.head { color: red; }\n');
    },
  };
  for (const [name, put] of Object.entries(cases)) {
    const one = box(['pi', 'tern']);
    await put(one);
    const before = existsSync(one.list) ? hashOf(one.list) : null;
    const { asked, text } = await one.talk('install', ['', 'n']);
    assert.ok(!asked.some((question) => QUESTION.test(question)), name);
    assert.match(text, /list in Tern: .*stays as it is/u, name);
    for (const words of [['tern', 'install'], ['tern', 'uninstall'], ['update'], ['uninstall']]) assert.match(one.cli(words).text, /stays as it is/u, `${name}: ${words.join(' ')}`);
    assert.deepEqual(one.ran(), [], name);
    assert.equal(existsSync(one.list) ? hashOf(one.list) : null, before, name);
  }
});

test('--yes is no answer to it, and a run without a terminal never waits', () => {
  const { cli, ran, list } = box(['pi', 'tern']);
  const { status, text } = cli(['install', '--yes']);
  assert.equal(status, 0, text);
  assert.match(text, /list in Tern: not added.*tern install/u);
  assert.equal(cli(['update']).status, 0);
  assert.equal(cli(['install', '--dry-run']).status, 0);
  assert.deepEqual([ran(), existsSync(list)], [[], false]);
});

test('the command puts the list in, takes it out and tells how it stands', async () => {
  const { cli, talk, list, ran } = box(['pi', 'tern']);
  assert.match(cli(['tern']).text, /is not in Tern.*tern install/u);
  const added = cli(['tern', 'install']);
  assert.equal(added.status, 0, added.text);
  assert.ok(same(list));
  assert.match(cli(['tern', 'status']).text, /is in the sidebar of Tern/u);
  assert.match(cli(['tern', 'install']).text, /is in the sidebar of Tern/u);
  assert.equal(cli(['tern', 'uninstall']).status, 0);
  assert.ok(!existsSync(list));
  assert.deepEqual(ran(), ['tern plugin install', 'tern plugin remove']);
  const { asked } = await talk('install', ['', 'n']);
  assert.ok(!asked.some((one) => QUESTION.test(one)), 'who took it out is not asked');
  assert.equal(cli(['tern', 'fly']).status, 1);
});

test('the list stays while one of the two programs keeps LitPi', () => {
  const { cli, list } = box(['pi', 'omp', 'tern']);
  cli(['install', '--yes']);
  cli(['tern', 'install']);
  cli(['uninstall', '--pi']);
  assert.ok(existsSync(list));
  cli(['uninstall']);
  assert.ok(!existsSync(list));
});

test('the files the chats wrote for the list go with the last program that had LitPi, and only those', () => {
  const { cli, home } = box(['pi', 'omp']);
  const folder = join(home, '.litpi/tern');
  cli(['install', '--yes']);
  mkdirSync(folder, { recursive: true });
  for (const name of ['2.json', '2.json.55.tmp', 'mine.txt']) writeFileSync(join(folder, name), '');
  cli(['uninstall', '--dry-run']);
  assert.equal(cli(['uninstall', '--pi']).status, 0);
  assert.equal(readdirSync(folder).length, 3);
  assert.equal(cli(['uninstall']).status, 0);
  assert.deepEqual(readdirSync(folder), ['mine.txt']);
});

test('what Tern refuses is told, and never called added', async () => {
  const { talk, cli, settings } = box(['pi', 'tern']);
  const { status, text } = await talk('install', ['', 'y', 'n'], {}, { STAND_IN_FAILS: 'tern' });
  assert.equal(status, 1);
  assert.match(text, /pi: LitPi 9\.9\.9 is in/u);
  assert.match(text, /list in Tern: not added: .*the disk is full/u);
  assert.equal(readState(settings).tern, undefined);
  assert.equal(cli(['tern', 'install'], { STAND_IN_FAILS: 'tern' }).status, 1);
});

test('without Tern nobody hears of it, and the command says why', async () => {
  const { talk, cli } = box(['pi']);
  const { text, asked } = await talk('install', ['', 'n']);
  assert.doesNotMatch(text + asked.join(''), /Tern/u);
  const alone = cli(['tern', 'install']);
  assert.equal(alone.status, 1);
  assert.match(alone.text, /Tern was not found/u);
});

// In WSL the window that shows the chats is Tern for Windows, which reads only the plugins of Windows.
const WSL = { WSL_DISTRO_NAME: 'Test' };
const posix = { skip: process.platform === 'win32' && 'the stand-ins are shell scripts' };
function isThere({ there, home }) {
  const { folder, wsl } = JSON.parse(readFileSync(join(there, 'config.json'), 'utf8'));
  assert.deepEqual([folder, wsl], [`//wsl.localhost/Test${home}/.litpi/tern`, true]);
  for (const name of readdirSync(join(ROOT, 'tern'))) assert.equal(readFileSync(join(there, name), 'utf8'), readFileSync(join(ROOT, 'tern', name), 'utf8'), name);
}

test('in WSL one yes puts the list into Tern for Windows too, and uninstall takes it out of both', posix, async () => {
  for (const own of [true, false]) {
    const one = box(['pi', 'tern.exe', 'wslpath', ...(own ? ['tern'] : [])]);
    const first = await one.talk('install', ['', 'y', 'n'], {}, WSL);
    assert.equal(first.status, 0, first.text);
    assert.match(first.text, /list in Tern: .*Tern for Windows: added to the sidebar/u);
    isThere(one);
    assert.equal(existsSync(one.list), own);
    const again = await one.talk('install', [''], {}, WSL);
    assert.equal(again.asked.length, 1);
    assert.match(one.cli(['tern'], WSL).text, /sidebar of Tern for Windows.*WSL tabs you open from now on/u);
    assert.deepEqual(one.ran(), [...(own ? ['tern plugin install'] : []), 'tern.exe plugin install']);
    assert.equal(one.cli(['uninstall'], WSL).status, 0);
    assert.deepEqual([existsSync(one.list), existsSync(one.there)], [false, false]);
    assert.equal(readState(one.settings).tern, undefined);
  }
});

test('an update brings the list to Tern for Windows, renews it there, and leaves it out once it was taken out', posix, async () => {
  const one = box(['pi', 'tern', 'tern.exe', 'wslpath']);
  one.cli(['install', '--yes']);
  one.cli(['tern', 'install']); // as a LitPi that did not look for Windows left it
  assert.ok(!existsSync(one.there));
  assert.match(one.cli(['update'], WSL).text, /Tern for Windows: added/u);
  isThere(one);
  writeFileSync(join(one.there, 'plugin.toml'), 'id = "litpi"\nversion = "0.9.0"\n');
  await updateState(one.settings, (state) => ({ ...state, tern: { ...state.tern, windows: hashOf(one.there) } }));
  assert.match(one.cli(['update'], WSL).text, /Tern for Windows: renewed/u);
  isThere(one);
  rmSync(one.there, { recursive: true });
  one.cli(['update'], WSL);
  assert.deepEqual([existsSync(one.there), same(one.list)], [false, true]);
  assert.equal(one.cli(['tern', 'install'], WSL).status, 0);
  isThere(one);
  assert.equal(one.cli(['tern', 'uninstall'], WSL).status, 0);
  assert.deepEqual([existsSync(one.there), existsSync(one.list)], [false, false]);
});

test('a plugin of someone else in Tern for Windows stays, and what Tern for Windows refuses is told', posix, () => {
  const foreign = box(['pi', 'tern', 'tern.exe', 'wslpath']);
  mkdirSync(foreign.there, { recursive: true });
  writeFileSync(join(foreign.there, 'plugin.toml'), 'id = "litpi"\n');
  assert.match(foreign.cli(['tern', 'install'], WSL).text, /litpi in Tern for Windows .*stays as it is/u);
  assert.deepEqual([readdirSync(foreign.there), same(foreign.list)], [['plugin.toml'], true]);
  const broken = box(['pi', 'tern', 'tern.exe', 'wslpath']);
  const { status, text } = broken.cli(['tern', 'install'], { ...WSL, STAND_IN_FAILS: 'tern.exe' });
  assert.equal(status, 1);
  assert.match(text, /Tern for Windows: not added: .*the disk is full/u);
  assert.ok(same(broken.list));
});
