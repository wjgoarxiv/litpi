import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { examine } from '../lib/doctor.mjs';
import { extensions, EXTRAS, fetchEdition, look, SOURCE } from '../lib/extras.mjs';
import { deadReferences } from './fixtures/dead-references.mjs';

// Bun keeps a cache of its own in the home folder; that is not LitPi's work.
const inHome = (home) => readdirSync(home).filter((name) => !['Library', '.cache', '.bun'].includes(name));

const EDITION = `variants/${['lit', 'opencode'].join('')}`;
const SKILL = fileURLToPath(new URL('../skills/litpi-extras/', import.meta.url));
const put = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const git = (cwd, ...words) => {
  const { status, stdout, stderr } = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...words], { cwd, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return stdout.trim();
};

/** A home, and a small repository that git finds when it is asked for the real address. */
function box() {
  const top = mkdtempSync(join(tmpdir(), 'litpi-extras-test-'));
  const [home, source, temporary] = ['home', 'source', 'tmp'].map((name) => join(top, name));
  for (const folder of [home, source, temporary]) mkdirSync(folder);
  for (const id of Object.keys(EXTRAS)) put(join(source, EDITION, id, 'SKILL.md'), `# ${id}\n`);
  // One skill in both forms. The plugin's copy reads files beside it; the edition has them inside.
  const whole = join(source, EDITION, 'lit-docx');
  put(join(whole, 'SKILL.md'), 'Run `scripts/build.mjs` and read `references/look.md`.\n');
  put(join(whole, 'references/look.md'), 'plain\n');
  put(join(whole, 'scripts/build.mjs'), "import { mark } from '../lib/mark.mjs';\nconsole.log(mark);\n");
  put(join(whole, 'scripts/convert.py'), 'import json\nimport office_bootstrap\n');
  put(join(whole, 'lib/office_bootstrap.py'), '');
  put(join(whole, 'lib/mark.mjs'), "export const mark = 'edition';\n");
  const plugin = join(source, 'plugins/documents');
  put(join(plugin, 'skills/lit-docx/SKILL.md'), 'Run `scripts/build.mjs` and read `references/look.md`.\n');
  put(join(plugin, 'skills/lit-docx/scripts/build.mjs'), "import { mark } from '../../../lib/mark.mjs';\nconsole.log(mark);\n");
  put(join(plugin, 'skills/lit-docx/scripts/convert.py'), 'import json\nimport office_bootstrap\n');
  put(join(plugin, 'lib/mark.mjs'), "export const mark = 'plugin';\n");
  put(join(plugin, 'lib/office_bootstrap.py'), '');
  git(source, 'init', '-q');
  const commit = () => {
    git(source, 'add', '-A');
    git(source, 'commit', '-qm', 'x');
    return git(source, 'rev-parse', 'HEAD');
  };
  commit();
  put(join(home, '.gitconfig'), `[url "${pathToFileURL(source).href}"]\n\tinsteadOf = ${SOURCE}\n`);
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  delete env.LITPI_HOME;
  const skills = join(home, '.agents/skills');
  const aside = join(home, '.litpi/put-aside');
  const call = async (words, flags = {}, ask = null) => {
    const said = [];
    const status = await extensions(words, flags, { home, env, say: (text) => said.push(text), ask });
    return { status, text: said.join('\n') };
  };
  const receipts = () => JSON.parse(readFileSync(join(home, '.litpi/extensions.json'), 'utf8')).skills;
  return { top, home, source, temporary, env, skills, aside, call, commit, receipts, states: () => look(home, env) };
}
const kept = (folder) => (existsSync(folder) ? readdirSync(folder) : []);

test('a skill comes whole from the edition that works alone, with a receipt', async () => {
  const { call, skills, source, receipts, states } = box();
  const head = git(source, 'rev-parse', 'HEAD');
  const { status, text } = await call(['install', 'lit-docx'], { yes: true });
  assert.equal(status, 0);
  assert.ok(text.includes(`Installed: ${join(skills, 'lit-docx', 'SKILL.md')}`), text);
  assert.deepEqual(readdirSync(skills), ['lit-docx'], 'nothing but the skill, and no half copy');
  assert.deepEqual(deadReferences(join(skills, 'lit-docx'), source), []);
  const built = spawnSync(process.execPath, [join(skills, 'lit-docx/scripts/build.mjs')], { encoding: 'utf8' });
  assert.equal(built.stdout, 'edition\n');
  assert.equal(receipts()['lit-docx'].commit, head);
  assert.match(receipts()['lit-docx'].hash, /^[0-9a-f]{64}$/u);
  assert.equal(states()['lit-docx'], 'ok');
});
test('the check of the references sees what a plain copy of the plugin folder lacks', () => {
  const { top, source } = box();
  cpSync(join(source, 'plugins/documents/skills/lit-docx'), join(top, 'plain'), { recursive: true });
  assert.deepEqual(deadReferences(join(top, 'plain'), source).sort(), [
    'SKILL.md -> references/look.md', 'scripts/build.mjs -> ../../../lib/mark.mjs', 'scripts/convert.py -> office_bootstrap.py']);
});
test('--all brings all of them, and every one is a skill the page names', async () => {
  const { call, skills } = box();
  assert.equal((await call(['install'], { all: true, yes: true })).status, 0);
  assert.deepEqual(readdirSync(skills).sort(), Object.keys(EXTRAS).sort());
  assert.equal(Object.keys(EXTRAS).length, 17);
  const page = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  for (const id of Object.keys(EXTRAS)) assert.ok(page.includes(`\`${id}\``), id);
});
test('without a yes nothing is written, and the plan is shown', async () => {
  const { call, home } = box();
  for (const [flags, ask] of [[{}, null], [{ 'dry-run': true, yes: true }, null], [{}, async () => ''], [{}, async () => null]]) {
    const { status, text } = await call(['install', 'lit-docx'], flags, ask);
    assert.equal(status, 0);
    assert.match(text, /lit-docx[\s\S]*from https:\/\/github\.com[\s\S]*Nothing was changed/u);
    assert.deepEqual(inHome(home), ['.gitconfig']);
  }
  assert.match((await call(['install', 'lit-docx'], {}, async () => '네')).text, /Installed/u);
});
test('a folder of the user\'s own is never touched', async () => {
  const { call, skills, states, top, home } = box();
  put(join(skills, 'lit-docx/SKILL.md'), 'mine');
  mkdirSync(join(top, 'linked'));
  symlinkSync(join(top, 'linked'), join(skills, 'lit-pptx'), 'junction');
  for (const words of [['install', 'lit-docx', 'lit-pptx'], ['update', 'lit-docx'], ['remove', 'lit-docx', 'lit-pptx']]) {
    assert.match((await call(words, { yes: true })).text, /is your own and stays as it is/u);
  }
  await call(['install'], { all: true, yes: true });
  assert.equal(readFileSync(join(skills, 'lit-docx/SKILL.md'), 'utf8'), 'mine');
  assert.deepEqual([states()['lit-docx'], states()['lit-pptx'], states()['lit-xlsx']], ['own', 'own', 'ok']);
  assert.deepEqual(kept(join(top, 'linked')), []);
  assert.ok(!existsSync(join(home, '.litpi/put-aside')));
});
test('an update replaces what LitPi put there, and keeps a changed copy aside', async () => {
  const { call, commit, source, skills, aside, receipts } = box();
  await call(['install', 'lit-docx', 'lit-xlsx', 'lit-pptx'], { yes: true });
  put(join(skills, 'lit-docx/scripts/__pycache__/x.pyc'), 'made by a run');
  assert.match((await call(['update'], { yes: true })).text, /lit-docx: is the newest already\.\nlit-xlsx: is the newest/u);
  for (const id of ['lit-docx', 'lit-xlsx']) put(join(source, EDITION, id, 'SKILL.md'), 'newer');
  rmSync(join(source, EDITION, 'lit-docx/references'), { recursive: true });
  const head = commit();
  put(join(skills, 'lit-xlsx/SKILL.md'), 'my edit');
  const { text } = await call(['update'], { yes: true });
  for (const id of ['lit-docx', 'lit-xlsx']) {
    assert.equal(readFileSync(join(skills, id, 'SKILL.md'), 'utf8'), 'newer');
    assert.equal(receipts()[id].commit, head);
  }
  assert.ok(!existsSync(join(skills, 'lit-docx/references')), 'a file that is gone at the source goes here too');
  const [folder, ...more] = kept(aside);
  assert.deepEqual(more, []);
  assert.equal(readFileSync(join(aside, folder, 'lit-xlsx/SKILL.md'), 'utf8'), 'my edit');
  assert.ok(text.includes(join(aside, folder, 'lit-xlsx')), text);
});
test('remove deletes an untouched copy and keeps a changed one aside', async () => {
  const { call, skills, aside, receipts, states } = box();
  await call(['install', 'lit-docx', 'lit-xlsx'], { yes: true });
  put(join(skills, 'lit-xlsx/notes.md'), 'mine');
  assert.match((await call(['remove', 'lit-docx', 'lit-xlsx'])).text, /Nothing was changed/u);
  const { text } = await call(['remove', 'lit-docx', 'lit-xlsx', 'visual-qa'], { yes: true });
  assert.match(text, /visual-qa: LitPi has not added it/u);
  assert.deepEqual([kept(skills), receipts(), kept(aside).length], [[], {}, 1]);
  assert.equal(readFileSync(join(aside, kept(aside)[0], 'lit-xlsx/notes.md'), 'utf8'), 'mine');
  assert.equal(states()['lit-xlsx'], 'free');
});
test('doctor and check name an added skill that lost a file or its folder', async () => {
  const { call, skills, home, env, top } = box();
  await call(['install', 'lit-docx', 'lit-xlsx', 'lit-pptx'], { yes: true });
  const notes = () => examine({ cwd: top, home, env, node: '24.0.0' }).map(([, text]) => text).filter((text) => text.includes('skill '));
  assert.deepEqual([notes(), (await call(['check'])).status], [[], 0]);
  rmSync(join(skills, 'lit-docx/lib/mark.mjs'));
  renameSync(join(skills, 'lit-xlsx'), join(top, 'elsewhere'));
  const [docx, xlsx, ...more] = notes();
  assert.match(docx, /lit-docx are missing or changed\. ".* extensions update lit-docx" puts them right/u);
  assert.match(xlsx, /lit-xlsx is gone/u);
  assert.deepEqual([more, (await call(['check'])).status], [[], 1]);
  await call(['update'], { yes: true });
  assert.deepEqual([notes(), (await call(['check'])).status], [[], 0]);
  put(join(home, '.litpi/extensions.json'), '{');
  assert.match(examine({ cwd: top, home, env }).map(([, text]) => text).join('\n'), /extensions\.json is damaged/u);
  await assert.rejects(call(['install', 'visual-qa'], { yes: true }), /damaged/u);
});
test('a fetch that fails says why and leaves nothing', async () => {
  const { call, home, source, env, temporary, skills } = box();
  const only = (error) => ({ name: 'Error', message: error });
  renameSync(source, `${source}-away`);
  await assert.rejects(call(['install', 'lit-docx'], { yes: true }), /git clone failed: \S/u);
  const script = spawnSync(process.execPath, [join(SKILL, 'scripts/extras.mjs'), 'install', 'lit-docx', '--yes'], { env: { ...env, TMPDIR: temporary, TEMP: temporary, TMP: temporary }, encoding: 'utf8' });
  assert.equal(script.status, 1);
  assert.match(script.stderr, /^litpi: git clone failed/u);
  assert.deepEqual(readdirSync(temporary), [], 'the half clone is gone');
  renameSync(`${source}-away`, source);
  rmSync(join(source, EDITION, 'lit-xlsx'), { recursive: true });
  await assert.rejects(call(['install', 'lit-docx', 'lit-xlsx'], { yes: true, from: source }), /has no .*lit-xlsx/u);
  await assert.rejects(fetchEdition(['lit-docx'], { env: { ...env, PATH: temporary } }), only('git was not found, and the skills are fetched with it'));
  assert.deepEqual([inHome(home), kept(skills)], [['.gitconfig'], []]);
});
test('a git that hangs is ended', { skip: process.platform === 'win32' && 'the stand-in is a shell script' }, async () => {
  const { env, temporary } = box();
  writeFileSync(join(temporary, 'git'), '#!/bin/sh\nsleep 20\n', { mode: 0o755 });
  const start = Date.now();
  await assert.rejects(fetchEdition(['lit-docx'], { env: { ...env, PATH: `${temporary}${delimiter}${env.PATH}` }, limit: 300 }), /git did not finish/u);
  assert.ok(Date.now() - start < 10000);
});
test('a copy that cannot be recorded is taken back', { skip: (process.platform === 'win32' || process.getuid?.() === 0) && 'needs folder rights' }, async () => {
  const { call, home, skills, commit, source, aside } = box();
  await call(['install', 'lit-docx'], { yes: true });
  put(join(source, EDITION, 'lit-docx/SKILL.md'), 'newer');
  commit();
  mkdirSync(aside);
  chmodSync(join(home, '.litpi'), 0o500);
  await assert.rejects(call(['update'], { yes: true }), /EACCES/u);
  await assert.rejects(call(['install', 'lit-xlsx'], { yes: true }), /EACCES/u);
  chmodSync(join(home, '.litpi'), 0o700);
  assert.match(readFileSync(join(skills, 'lit-docx/SKILL.md'), 'utf8'), /^Run/u);
  assert.deepEqual([readdirSync(skills), readdirSync(aside), (await call(['check'])).status], [['lit-docx'], [], 0]);
});
test('the script of the skill is the same command', () => {
  const { env, skills, source, home } = box();
  const script = (...words) => spawnSync(process.execPath, [join(SKILL, 'scripts/extras.mjs'), ...words], { env, encoding: 'utf8' });
  assert.match(script('list').stdout, /3d-plant +not added/u);
  assert.match(script('install', 'lit-docx').stdout, /Nothing was changed\. Add --yes/u);
  assert.ok(!existsSync(join(home, '.agents')));
  assert.equal(script('install', 'lit-docx', '--yes', '--from', source).status, 0);
  assert.ok(existsSync(join(skills, 'lit-docx/lib/mark.mjs')));
  const wrong = script('install', '../x', '--yes');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /not one of/u);
});

test("a folder of the user's own that appears before the copy stays where it is", async () => {
  const { call, skills, aside, home } = box();
  const mine = join(skills, 'lit-docx/SKILL.md');
  await assert.rejects(call(['install', 'lit-docx'], {}, async () => { put(mine, 'mine\n'); return 'y'; }), /appeared in the meantime and stays as it is/u);
  assert.equal(readFileSync(mine, 'utf8'), 'mine\n');
  assert.deepEqual([readdirSync(skills), kept(aside), existsSync(join(home, '.litpi/extensions.json'))], [['lit-docx'], [], false]);
});
