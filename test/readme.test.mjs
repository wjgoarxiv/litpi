// The pages a visitor reads: npm shows README.md too, so there is no second card to keep in step.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { EXTRAS } from '../lib/extras.mjs';
import { listRoutes, ROUTES } from '../lib/routes.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const READMES = ['README.md', 'README_ko-KR.md'];
const DOCS = ['docs/reference.md', 'docs/reference_ko-KR.md'];
const PAGES = [...READMES, ...DOCS];
const read = (page) => readFileSync(join(ROOT, page), 'utf8');
const bare = (text) => text.replace(/^```[\s\S]*?^```$/gmu, ''); // without the code blocks
const headings = (text) => [...bare(text).matchAll(/^(#{2,}) (.+)$/gmu)].map(([, marks, title]) => ({ level: marks.length, title }));
/** The anchor GitHub gives a heading. */
const anchor = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replaceAll(' ', '-');
const RUN = 'npx @litfamily/litpi@latest';

test('every link, picture and anchor of the pages resolves', () => {
  for (const page of PAGES) {
    const links = [...bare(read(page)).matchAll(/\]\(([^)\s]+)\)|(?:href|src|srcset)="([^"]+)"/gu)].map(([, one, other]) => one ?? other);
    assert.ok(links.length > 5, page);
    for (const link of links.filter((one) => !/^https:/u.test(one))) {
      const [path, part] = link.split('#');
      const target = path ? resolve(ROOT, dirname(page), path) : join(ROOT, page);
      assert.ok(existsSync(target), `${page}: ${link}`);
      if (part) assert.ok(headings(readFileSync(target, 'utf8')).some(({ title }) => anchor(title) === decodeURIComponent(part)), `${page}: ${link}`);
    }
  }
});

test('a README says what it is, then how to put it in, look first and take it out, before anything else', () => {
  for (const page of READMES) {
    const text = read(page);
    const steps = ['<h1', 'oh-my-pi</a>', `\`\`\`bash\n${RUN} install\n`, `\`${RUN} install --dry-run\``, `\`${RUN} uninstall\``, '`lit doctor`', 'pi-alone.webp', 'pi-with-litpi.webp', 'lit plan ', 'card-states.webp', 'CHANGELOG.md', 'TRADEMARK.md'];
    const places = steps.map((step) => text.indexOf(step));
    assert.ok(places.every((place, k) => place > (places[k - 1] ?? 0)), `${page}: ${steps.map((step, k) => `${step} at ${places[k]}`).join(', ')}`);
  }
  assert.match(read('README.md'), /not made or endorsed by the makers of pi or oh-my-pi/u);
  assert.match(read('README_ko-KR.md'), /독립 프로젝트입니다\. pi나 oh-my-pi를 만든 사람들이 만들거나 보증한 것이 아닙니다/u);
});

test('the push that waits is promised only for a plan that runs', () => {
  assert.match(read('README.md'), /only while a\s+plan that you started with LitPi runs\. At other times nothing is held back/u);
  assert.match(read('README_ko-KR.md'), /LitPi로 시작한 계획이 도는\s+동안에만 그렇습니다\. 그 밖의 때에는 아무것도 붙잡지 않습니다/u);
});

test('a table of a README fits a phone: two columns', () => {
  for (const page of READMES) for (const line of read(page).split('\n').filter((one) => one.startsWith('|'))) assert.equal(line.split('|').length, 4, `${page}: ${line}`);
});

test('English and Korean have the same parts, commands and pictures', () => {
  const commands = (text) => [...text.matchAll(/npx @litfamily\/litpi@latest(?: [a-z][a-z-]*)*(?: --[a-z-]+(?: (?:\d+|round))?)*/gu)].map(([one]) => one);
  const pictures = (text) => [...text.matchAll(/docs\/assets\/[\w.-]+/gu)].map(([one]) => one.replace(/\.(?:en|ko)\./u, '.'));
  const words = (text) => [...new Set([...text.matchAll(/`(lit(?: [a-z][a-z0-9-]*)+)/gu)].map(([, one]) => one).filter((one) => !/^lit (?:fix|src)/u.test(one)))].sort(); // the task on src/dates.js is no word
  for (const [english, korean] of [READMES, DOCS]) {
    const [one, other] = [english, korean].map(read);
    assert.deepEqual(headings(other).map(({ level }) => level), headings(one).map(({ level }) => level), korean);
    assert.deepEqual(commands(other).sort(), commands(one).sort(), korean);
    assert.deepEqual(pictures(other), pictures(one), korean);
    if (english === 'README.md') assert.deepEqual(words(other), words(one), korean);
  }
});

test('every `lit` word on the pages is one that LitPi knows', () => {
  const known = [...ROUTES.flatMap(({ words }) => words), 'approve', 'deny', 'skip-row', 'pause', 'resume', 'cancel', 'undo', 'style', 'spinner', 'doctor', 'help'];
  for (const word of ['approve', 'deny', 'skip-row', 'pause', 'resume', 'cancel', 'undo', 'style', 'spinner', 'doctor']) assert.ok(listRoutes().includes(word), word);
  for (const page of PAGES) {
    const used = [...read(page).matchAll(/`lit ([^`<\n]+)/gu)].map(([, rest]) => rest.trim());
    assert.ok(used.length > 10, page);
    // A task has no word of its own; the pages show one, on src/dates.js.
    for (const rest of used.filter((one) => !one.includes('src/dates.js'))) assert.ok(known.some((word) => rest === word || rest.startsWith(`${word} `)), `${page}: lit ${rest}`);
  }
});

test('the pages count the extra skills right and name one that is there', () => {
  const count = Object.keys(EXTRAS).length;
  for (const page of PAGES) {
    assert.match(read(page), new RegExp(`(?:the ${count} skills|스킬 ${count}개)`, 'u'), page);
    for (const [, id] of read(page).matchAll(/extensions (?:install|remove) ([a-z][\w-]*)/gu)) assert.ok(EXTRAS[id], `${page}: ${id}`);
  }
});
