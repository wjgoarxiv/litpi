import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GUIDE } from '../lib/agent-guide.mjs';
import { examine } from '../lib/doctor.mjs';
import { find, HOSTS } from '../lib/hosts.mjs';
import { setup } from '../lib/setup.mjs';
import { readState, settingsDir } from '../lib/state.mjs';

// Bun keeps a cache of its own in the home folder; that is not LitPi's work.
const inHome = (home) => readdirSync(home).filter((name) => !['Library', '.cache', '.bun'].includes(name));

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = join(ROOT, 'bin/litpi.mjs');
const HOST = join(ROOT, 'test/fixtures/stand-in-host.mjs');
const NPM = 'npm:@litfamily/litpi';
const put = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value));
};

/** A home of its own, and stand-in programs that are alone on the PATH. */
function box(...programs) {
  const top = mkdtempSync(join(tmpdir(), 'litpi-setup-'));
  const [home, bin, log] = ['home', 'bin', 'log'].map((name) => join(top, name));
  for (const folder of [home, bin]) mkdirSync(folder);
  for (const program of programs) {
    if (process.platform === 'win32') writeFileSync(join(bin, `${program}.cmd`), `@"${process.execPath}" "${HOST}" ${program} %*\r\n`);
    else writeFileSync(join(bin, program), `#!/bin/sh\nexec '${process.execPath}' '${HOST}' ${program} "$@"\n`, { mode: 0o755 });
  }
  const { SystemRoot, ComSpec } = process.env;
  // On Linux an install would fetch the icon font otherwise; icon-font.test.mjs has the font, without a network.
  const env = { HOME: home, USERPROFILE: home, PATH: bin, STAND_IN_LOG: log, LITPI_HUD_GLYPHS: 'square', TERN_EXE: join(bin, 'tern'), ...(SystemRoot && { SystemRoot, ComSpec }) };
  const cli = (...words) => cliWith({}, ...words);
  const cliWith = (more, ...words) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [BIN, ...words], { cwd: top, env: { ...env, ...more }, encoding: 'utf8' });
    return { status, text: stdout + stderr };
  };
  /** The same command with answers, as in a terminal. */
  const talk = async (word, answers, flags = {}) => {
    const { setup } = await import('../lib/setup.mjs');
    const [said, asked] = [[], []];
    const ask = async (question) => {
      asked.push(question);
      assert.ok(answers.length > 0, `one question too many: ${question}`);
      return answers.shift();
    };
    const status = await setup(word, flags, { home, env, say: (text) => said.push(text), ask });
    assert.deepEqual(answers, [], 'every answer was used');
    return { status, asked, text: said.join('\n') };
  };
  const ran = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);
  const packages = () => JSON.parse(readFileSync(join(home, '.pi/agent/settings.json'), 'utf8')).packages;
  return { top, home, bin, env, cli, cliWith, talk, ran, packages };
}
const INSTALLS = [`pi install ${NPM}`, 'omp plugin install @litfamily/litpi'];

test('install, update and uninstall hand over to the programs that are there', () => {
  for (const programs of [['pi', 'omp'], ['pi'], ['omp']]) {
    const { cli, cliWith, ran } = box(...programs);
    const wanted = [];
    const follows = ({ status, text }, ...lines) => {
      assert.equal(status, 0, text);
      wanted.push(...lines.filter((line) => programs.includes(line.split(' ')[0])));
      assert.deepEqual(ran(), wanted);
      return text;
    };
    follows(cli('install', '--yes'), ...INSTALLS);
    const text = follows(cliWith({ STAND_IN_VERSION: '9.9.10' }, 'update'), `pi update ${NPM}`, 'omp plugin upgrade @litfamily/litpi');
    assert.match(text, /LitPi 9\.9\.10 is in \(it was 9\.9\.9\)/u);
    follows(cli('uninstall'), `pi remove ${NPM}`, 'omp plugin uninstall @litfamily/litpi');
    assert.equal(cli('update').status, 1);
    follows(cli('uninstall'));
  }
});
test('--pi and --omp choose one, and a program that is not there is said', () => {
  const both = box('pi', 'omp');
  assert.equal(both.cli('install', '--omp', '--yes').status, 0);
  assert.deepEqual(both.ran(), [INSTALLS[1]]);
  const one = box('pi');
  const { status, text } = one.cli('install', '--omp', '--yes');
  assert.equal(status, 1);
  assert.match(text, /omp was not found[\s\S]*npmjs\.com\/package\/@oh-my-pi/u);
  assert.deepEqual(one.ran(), []);
  const none = box().cli('install', '--yes');
  assert.equal(none.status, 1);
  assert.match(none.text, /pi and omp were not found[\s\S]*@earendil-works[\s\S]*@oh-my-pi/u);
});
test('a dry run, and a run without a terminal and without --yes, show the commands and write nothing', () => {
  for (const words of [['install', '--dry-run'], ['install', '--dry-run', '--yes'], ['install'], ['install', '--auto-handoff', '40']]) {
    const { cli, ran, home } = box('pi', 'omp');
    const { status, text } = cli(...words);
    assert.equal(status, 0, text);
    for (const line of INSTALLS) assert.ok(text.includes(line), line);
    assert.match(text, words.includes('--dry-run') ? /Nothing was changed\./u : /Add --yes to go on/u);
    assert.deepEqual([ran(), inHome(home)], [[], []]);
  }
});
test('a folder copy in pi is replaced after the published one is in, and it is said', () => {
  const { cli, cliWith, ran, packages, home, top } = box('pi', 'omp');
  const copy = join(top, 'my copy');
  put(join(copy, 'package.json'), { name: '@litfamily/litpi', version: '0.1.0' });
  put(join(home, '.pi/agent/settings.json'), { theme: 'dark', packages: ['npm:other', '../../../my copy'] });
  mkdirSync(join(home, '.omp/plugins/node_modules/@litfamily'), { recursive: true });
  symlinkSync(copy, join(home, '.omp/plugins/node_modules/@litfamily/litpi'), 'junction');
  assert.match(cli('update').text, /runs from .*my copy, which is updated by hand/u);
  assert.deepEqual(ran(), []);
  assert.equal(cliWith({ STAND_IN_FAILS: 'install' }, 'install', '--yes').status, 1);
  assert.deepEqual(packages(), ['npm:other', '../../../my copy'], 'a failed install leaves the old copy');
  const before = ran().length;
  const { status, text } = cli('install', '--yes');
  assert.equal(status, 0, text);
  assert.match(text, /pi runs LitPi from .*my copy now\. The published package takes its place/u);
  assert.deepEqual(ran().slice(before), [INSTALLS[0], `pi remove ${copy}`, INSTALLS[1]]);
  assert.deepEqual(packages(), ['npm:other', NPM]);
  assert.ok(existsSync(join(copy, 'package.json')), 'the folder itself stays');
});
test('a pinned version is unpinned, and a copy from git is replaced too', () => {
  const { cli, ran, packages, home } = box('pi');
  put(join(home, '.pi/agent/settings.json'), { packages: [`${NPM}@0.1.0`] });
  assert.equal(cli('update').status, 0);
  assert.deepEqual([ran(), packages()], [[INSTALLS[0]], [NPM]]);
  put(join(home, '.pi/agent/settings.json'), { packages: ['git:github.com/wjgoarxiv/litpi', 'git:github.com/someone/litpi-notes'] });
  assert.match(cli('install', '--dry-run').text, /pi remove git:github\.com\/wjgoarxiv\/litpi\n/u);
});
test('a program that fails is named, the other one is still served, and nothing is claimed', () => {
  const { cliWith, ran, home } = box('pi', 'omp');
  const { status, text } = cliWith({ STAND_IN_FAILS: 'npm:' }, 'install', '--yes', '--auto-handoff', '40');
  assert.equal(status, 1);
  assert.deepEqual(ran(), INSTALLS);
  assert.match(text, /pi: LitPi is not in it\nomp: LitPi 9\.9\.9 is in/u);
  assert.match(text, /Not done: pi install/u);
  assert.equal(readState(settingsDir(join(home, '.litpi'))).handoff.percent, 40);
});
test('in a terminal it asks at most three things, and --yes is no yes to the skills', async () => {
  const { talk, ran, home, cli } = box('pi', 'omp');
  const { status, asked, text } = await talk('install', ['', 'much', '40', 'n']);
  assert.equal(status, 0, text);
  assert.equal(new Set(asked).size, 3);
  assert.match(asked[0], /both, pi or omp\? \[both\]/u);
  assert.match(asked.at(-1), /\[y\/N\]/u);
  assert.match(text, /decks[\s\S]*github\.com\/wjgoarxiv\/wjgoarxiv-skills[\s\S]*40 MB[\s\S]*Other agent programs that read this folder will see them too/u);
  assert.deepEqual(ran(), INSTALLS);
  assert.deepEqual(readState(settingsDir(join(home, '.litpi'))).handoff, { on: true, percent: 40 });
  assert.ok(!existsSync(join(home, '.agents')));
  // The no is kept: neither an update nor another install asks for the skills again.
  assert.deepEqual((await talk('update', [])).asked, []);
  assert.deepEqual((await talk('install', ['pi', ''])).asked.length, 2);
  assert.deepEqual(readState(settingsDir(join(home, '.litpi'))).handoff, { on: true, percent: 40 }, 'Enter keeps what is set');
  const fresh = box('pi');
  const done = fresh.cli('install', '--yes');
  assert.match(done.text, /To add them: npx @litfamily\/litpi@latest extensions install --all/u);
  assert.ok(!existsSync(join(fresh.home, '.agents')) && !existsSync(join(fresh.home, '.litpi')), '--yes adds no skill and keeps no answer');
  assert.doesNotMatch(cli('update').text, /To add them/u);
});
test('Ctrl-C at a question changes nothing, and at the last one it is no answer', async () => {
  const { talk, ran, home } = box('pi', 'omp');
  for (const answers of [[null], ['', null]]) assert.equal((await talk('install', answers)).status, 1);
  assert.deepEqual([ran(), inHome(home)], [[], []]);
  assert.equal((await talk('install', ['omp', '', null])).status, 0);
  assert.deepEqual(ran(), [INSTALLS[1]]);
  assert.equal((await talk('update', ['n'])).asked.length, 1);
});
test('the skills question names what is the user\'s own', async () => {
  const { talk, home } = box('pi');
  put(join(home, '.agents/skills/lit-docx/SKILL.md'), 'mine');
  const { text } = await talk('install', ['', 'n']);
  assert.match(text, /add 16 skills[\s\S]*Your own lit-docx stays as it is/u);
});
test('wrong words end with a message', () => {
  const { cli, ran } = box('pi');
  for (const words of [['instal'], ['install', '--force'], ['install', 'pi'], ['install', '--yes', '--auto-handoff', '100'], ['install', '--yes', '--auto-handoff', '0'], ['extensions', 'install'], ['extensions', 'remove', 'x'], ['extensions', 'list', '--yes']]) {
    const { status, text } = cli(...words);
    assert.equal(status, 1, words.join(' '));
    assert.match(text, /^litpi: /u);
  }
  assert.deepEqual(ran(), []);
  assert.match(cli('--version').text, /^\d+\.\d+\.\d+\n$/u);
});
test('doctor speaks JSON, names the package when it runs from npm, and sees two copies in pi', () => {
  const { cli, home, env, top } = box('pi', 'omp', 'git', 'bash');
  const { version, lines } = JSON.parse(cli('doctor', '--json').text);
  assert.match(version, /^\d/u);
  assert.ok(lines.every(({ state, text }) => ['ok', 'note', 'fail'].includes(state) && text));
  const notes = (root) => examine({ cwd: top, env: { ...env, TERM_PROGRAM: 'ghostty' }, home, node: '24.0.0', root }).filter(([state]) => state === 'note').map(([, text]) => text).join('\n');
  const cache = notes(join(home, '.npm/_npx/0a1b/node_modules/@litfamily/litpi/'));
  assert.match(cache, /Add it with: pi install npm:@litfamily\/litpi\n[\s\S]*Add it with: omp plugin install @litfamily\/litpi$/u);
  assert.match(notes(join(top, 'copy/')), /Add it with: pi install .*copy\n/u);
  put(join(top, 'copy/package.json'), { name: '@litfamily/litpi' });
  put(join(home, '.pi/agent/settings.json'), { packages: [NPM, '../../../copy'] });
  const twice = cli('doctor');
  assert.equal(twice.status, 1);
  assert.match(twice.text, /fail {2}pi: .* loads LitPi 2 times: npm:@litfamily\/litpi, .*copy\. Keep one/u);
});
test('the guide, the help and both READMEs name the same commands', () => {
  const { cli } = box();
  assert.equal(cli('install', '--agent').text, `${GUIDE}\n`);
  const help = cli('help').text;
  const command = /npx @litfamily\/litpi@latest(?: [a-z][a-z-]*)+(?: --[a-z-]+(?: \d+)?)*/gu;
  for (const page of ['README.md', 'README_ko-KR.md']) {
    const text = readFileSync(join(ROOT, page), 'utf8');
    for (const [line] of GUIDE.matchAll(command)) assert.ok(text.includes(line), `${page}: ${line}`);
    for (const [line] of text.matchAll(command)) assert.ok(help.includes(line.split(' ')[2]), line);
  }
});

test('the percent of the handoff note is one that `lit handoff auto` takes too', async () => {
  for (const wrong of ['0', '96', '4o', '']) await assert.rejects(setup('install', { 'auto-handoff': wrong }, { say() {}, ask: null }), /1 to 95/u, wrong);
});

test('a style or a helper model that cannot be is refused before anything runs', async () => {
  await assert.rejects(setup('install', { style: 'poem' }, { say() {}, ask: null }), /eli5, asd-ste100 or off/u);
  for (const wrong of ['small', 'a/b c', '']) await assert.rejects(setup('install', { 'helper-model': wrong }, { say() {}, ask: null }), /provider\/model/u, wrong);
});

test('oh-my-pi keeps its packages elsewhere when its own settings say so', () => {
  const omp = HOSTS.find(({ program }) => program === 'omp');
  const home = mkdtempSync(join(tmpdir(), 'litpi-omp-'));
  const data = join(home, 'data');
  const at = (folder) => { put(join(folder, 'plugins/node_modules/@litfamily/litpi/package.json'), { name: '@litfamily/litpi', version: folder }); return folder; };
  const found = (env) => omp.copies(home, env).map(({ version }) => version);
  const usual = at(join(home, '.omp'));
  assert.deepEqual(found({ XDG_DATA_HOME: data }), [usual], 'only once the folder is there');
  const xdg = at(join(data, 'omp'));
  assert.deepEqual(found({}), [usual]);
  if (process.platform !== 'win32') assert.deepEqual(found({ XDG_DATA_HOME: data }), [xdg]);
  assert.deepEqual(found({ XDG_DATA_HOME: data, PI_CODING_AGENT_DIR: join(home, 'agent') }), [usual]);
  assert.deepEqual(found({ PI_CONFIG_DIR: '.mine' }), [], 'and not the usual place');
  const mine = at(join(home, '.mine'));
  assert.deepEqual(found({ PI_CONFIG_DIR: '.mine' }), [mine]);
  const work = at(join(home, '.omp/profiles/work'));
  assert.deepEqual([found({ OMP_PROFILE: 'work' }), found({ PI_PROFILE: 'work' }), found({ OMP_PROFILE: '', PI_PROFILE: 'work' }), found({ OMP_PROFILE: 'default' })], [[work], [work], [usual], [usual]]);
});

test('on Windows a file without an ending, which cannot be started there, does not hide the program', { skip: process.platform !== 'win32' }, () => {
  const top = mkdtempSync(join(tmpdir(), 'litpi-find-'));
  put(join(top, 'one/pi'), '#!/bin/sh\n');
  put(join(top, 'two/pi.cmd'), '@echo ok\r\n');
  assert.equal(find('pi', `${join(top, 'one')};${join(top, 'two')}`), join(top, 'two/pi.cmd'));
  assert.equal(find('pi', join(top, 'one')), null);
});

test('what npx hands on of the list of allowed install scripts does not reach the programs, whose npm would refuse it', async () => {
  const { home, env, cliWith } = box('pi', 'omp');
  assert.equal(cliWith({ npm_config_allow_scripts: 'esbuild' }, 'install', '--yes').status, 0);
  assert.equal(await setup('update', {}, { home, env: { ...env, NPM_CONFIG_ALLOW_SCRIPTS: 'esbuild' }, say() {} }), 0);
});
