import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { EXTRAS, install, plan } from '../lib/extras.mjs';
import { findRoute, listRoutes, openSkill, ROUTES } from '../lib/routes.mjs';

const SKILLS = fileURLToPath(new URL('../skills/', import.meta.url));
const CORE = `lit-loop lit-plan start-work review-work litgoal lit-adhd lit-handoff handoff lit-humanizer lsp lsp-setup
  rules litwork lit-code lit-hijack deep-interview lit-brainstorm lit-crucible litresearch lit-commit lit-init comment-checker
  debugging refactor lit-burnoff lit-burnoff-file structural-search lit-team lit-comprehend browser-drive autoresearch
  autoconference wikify llm-wikify lit-fetch`.split(/\s+/u);

test('each core skill of the family has a skill, a word and a line in the list', () => {
  const list = listRoutes();
  for (const id of CORE) {
    const routes = ROUTES.filter(({ core }) => core.includes(id));
    assert.equal(routes.length, 1, `${id} has ${routes.length} routes`);
    const [{ skill, words, what }] = routes;
    assert.ok(existsSync(join(SKILLS, skill, 'SKILL.md')), `${id} has no skill`);
    assert.ok(words.length > 0 && list.includes(`lit ${words[0]}: ${what}`), `${id} is not in the list`);
  }
});

test('each skill folder has a route, a fitting header and working links', () => {
  let listed = 0;
  for (const name of readdirSync(SKILLS)) {
    assert.ok(ROUTES.some(({ skill }) => skill === name), `${name} has no route`);
    const file = join(SKILLS, name, 'SKILL.md');
    const text = readFileSync(file, 'utf8');
    const [, head] = /^---\n([\s\S]*?)\n---\n/u.exec(text);
    assert.match(head, new RegExp(`^name: ${name}$`, 'mu'));
    const [, description] = /^description: (.+)$/mu.exec(head);
    assert.ok(!description.includes(': '), `${name}: ": " breaks the header`);
    if (!head.includes('disable-model-invocation: true')) listed += description.length;
    for (const [, link] of text.matchAll(/`((?:\.\.\/|references\/)[^`\s]+)`/gu)) assert.ok(existsSync(resolve(dirname(file), link)), `${name}: ${link}`);
  }
  assert.ok(listed < 700, `${listed} letters of skill descriptions in every session`);
});

test('a word opens its own skill', () => {
  const seen = new Set();
  for (const { skill, words } of ROUTES) {
    for (const word of words) {
      assert.ok(!seen.has(word), `${word} is there twice`);
      seen.add(word);
      assert.equal(findRoute(`lit ${word}`).skill, skill, word);
      // A question about the state has no object: `lit now fix it` is a task.
      assert.equal(findRoute(`LIT  ${word.toUpperCase()} the thing`).skill, skill === 'litpi-now' ? 'litpi-loop' : skill, word);
    }
  }
  assert.match(openSkill(findRoute('lit debug the crash')), /litpi-debug\/SKILL\.md/u);
  assert.match(openSkill(findRoute('lit plan 옵션 추가')), /Answer in the language the user wrote in/u);
  assert.equal(findRoute('litresearch which queue').skill, 'litpi-research');
  assert.equal(findRoute('lit plan review plans/a.md').skill, 'litpi-review');
  assert.equal(findRoute('lit make the build faster').skill, 'litpi-loop');
  assert.equal(findRoute('lit planning tool is broken').skill, 'litpi-loop');
  assert.equal(findRoute('lit 커밋해줘').skill, 'litpi-commit');
  assert.equal(findRoute('lit 리뷰해주세요 이 브랜치').skill, 'litpi-review');
  assert.equal(findRoute('lit 계획대로 고쳐줘').skill, 'litpi-loop');
  assert.match(listRoutes(), /lit burnoff: /u);
});

test('a prompt without lit opens nothing', () => {
  for (const prompt of ['fix the bug', 'little changes', 'literally debug', 'the lit plan', 'litmus test', 'lit', '']) assert.equal(findRoute(prompt), null, prompt);
});

test('an extra is copied once and never over something that is there', (t) => {
  const box = mkdtempSync(join(tmpdir(), 'litpi-extras-test-'));
  t.after(() => rmSync(box, { recursive: true, force: true }));
  const [home, clone] = [join(box, 'home'), join(box, 'clone')];
  assert.throws(() => plan('../x', home), /not one of/u);
  assert.throws(() => plan('constructor', home), /not one of/u);
  assert.equal(plan('lit-pptx', home).taken, false);
  assert.throws(() => install('lit-pptx', clone, home), /has no/u);
  mkdirSync(join(clone, 'plugins/decks/skills/lit-pptx'), { recursive: true });
  writeFileSync(join(clone, 'plugins/decks/skills/lit-pptx/SKILL.md'), 'deck');
  const target = install('lit-pptx', clone, home);
  assert.equal(readFileSync(join(target, 'SKILL.md'), 'utf8'), 'deck');
  writeFileSync(join(target, 'SKILL.md'), 'mine');
  assert.throws(() => install('lit-pptx', clone, home), /left as it is/u);
  assert.equal(readFileSync(join(target, 'SKILL.md'), 'utf8'), 'mine');
  assert.deepEqual(readdirSync(join(home, '.agents/skills')), ['lit-pptx']);
  const page = readFileSync(join(SKILLS, 'litpi-extras/SKILL.md'), 'utf8');
  for (const id of Object.keys(EXTRAS)) assert.ok(page.includes(`\`${id}\``), id);
});
