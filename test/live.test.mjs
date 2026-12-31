import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { branchOf, costOf, createLive, gitOf, limitsOf, LOOP } from '../lib/live.mjs';

let id = 0;
const call = (live, toolName, args, isError = false) => {
  const event = { toolCallId: String(id += 1), toolName, args, isError };
  live.start(event);
  live.over(event);
};
const says = (text) => [{ role: 'user', content: 'x' }, { role: 'assistant', content: [{ type: 'text', text }] }];

test('the build loop moves only by calls that show the step', () => {
  const live = createLive();
  const step = () => `${LOOP[live.step.at]}${live.step.passed ? ' passed' : ''}`;
  live.prompt('lit fix the crash');
  assert.equal(step(), 'PIN');
  for (const [tool, args, then, failed] of [
    ['read', { path: 'src/a.js' }, 'PIN'],
    ['write', { path: 'test/a.test.js' }, 'RED'],
    ['bash', { command: 'npm test' }, 'RED', true],
    ['edit', { path: 'src/a.js' }, 'GREEN'],
    ['edit', { path: 'README.md' }, 'GREEN'],
    ['bash', { command: 'echo testing' }, 'GREEN'],
    ['bash', { command: 'cd x && npm test' }, 'VERIFY', true],
    ['bash', { command: 'node --test test/a.test.js' }, 'VERIFY passed'],
    ['edit', { path: 'src/b.js' }, 'GREEN'],
    ['task', { tasks: [{ name: 'code', agent: 'litpi-reviewer' }] }, 'REVIEW'],
  ]) {
    call(live, tool, args, failed);
    assert.equal(step(), then, `${tool} ${JSON.stringify(args)}`);
  }
  const other = createLive();
  other.prompt('lit fix it');
  call(other, 'edit', { path: 'src/a.js' }, true); // it did not work
  assert.equal(other.step.at, 0);
  other.prompt('lit research it');
  assert.equal(other.step, null);
});

test('words that answer a run open no skill, and earlier skills stay as chips', () => {
  const live = createLive();
  live.prompt('lit plan a page');
  live.prompt('lit approve x');
  live.prompt('lit undo');
  live.prompt('lit handoff auto on 40');
  live.prompt('thanks');
  live.prompt('lit adhd');
  assert.equal(live.route.skill, 'litpi-plan');
  live.prompt('lit start work');
  call(live, 'read', { path: '/x/skills/litpi-review/SKILL.md' });
  assert.deepEqual(live.skills, [{ id: 'review', now: true }, { id: 'start-work', now: true }, { id: 'now', now: false }, { id: 'plan', now: false }]);
});

test('the card knows a question, a saved plan and a finished one', () => {
  const live = createLive();
  live.prompt('lit plan a page');
  live.begin();
  live.end(says('1. JSON or CSV?\n\nAnswer with numbers.'));
  assert.equal(live.asks, true);
  live.prompt('1');
  assert.equal(live.asks, false);
  call(live, 'write', { path: 'plans/page.md' });
  live.end(says('Is it JSON? Yes.\nThe plan is saved.'));
  assert.deepEqual([live.planned, live.asks], ['page', false]);
  live.end(says('Shall I go on?'));
  assert.equal(live.asks, true);
  const run = { name: 'page', done: 1, total: 2 };
  live.seen(run);
  live.seen(null);
  assert.equal(live.finished, null); // cancelled
  live.seen({ ...run, done: 2 });
  live.seen(null);
  assert.equal(live.finished.total, 2);
});

test('a session that goes on shows its last skill and an open question', () => {
  const live = createLive();
  live.recall(['lit init', null, 'lit plan a page', 'lit now', 'lit adhd', 'lit 지금', 'lit 어디까지 자세히'], 'Which one?');
  assert.deepEqual([live.route.skill, live.asks, live.step], ['litpi-plan', true, null]);
  assert.deepEqual(live.skills, [{ id: 'now', now: false }, { id: 'plan', now: false }, { id: 'init', now: false }]);
});

test('every skill gets a chip, whoever made it and however it was opened', () => {
  const opened = (take) => { const live = createLive(); take(live); return live.skills.map(({ id }) => id).join(); };
  for (const [path, id] of [
    ['/home/me/.agents/skills/lit-pptx/SKILL.md', 'lit-pptx'],
    ['.pi/skills/my-own/SKILL.md:1-80', 'my-own'],
    ['C:\\Users\\me\\.agents\\skills\\pdf-tools\\SKILL.md', 'pdf-tools'],
    ['skill://pdf-tools', 'pdf-tools'],
    ['skill://pdf-tools/SKILL.md:raw', 'pdf-tools'],
    ['skill://litpi-review', 'review'],
    ['/x/skills/pdf-tools/references/a.md', ''],
    ['skill://pdf-tools/references/a.md', ''],
    ['https://example.com/skills/pdf-tools/SKILL.md', ''],
  ]) assert.equal(opened((live) => call(live, 'read', { path })), id, path);
  assert.equal(opened((live) => call(live, 'read', { path: '/x/skills/gone/SKILL.md' }, true)), '', 'a page that could not be read');
  const typed = '<skill name="pdf-tools" location="/x/skills/pdf-tools/SKILL.md">\nBody\n</skill>\n\nextract it';
  for (const message of [
    { role: 'user', content: [{ type: 'text', text: typed }] }, { role: 'user', content: typed },
    { role: 'custom', customType: 'skill-prompt', content: 'Body', details: { name: 'pdf-tools' } },
  ]) assert.equal(opened((live) => live.message(message)), 'pdf-tools');
  for (const message of [{ role: 'assistant', content: typed }, { role: 'user', content: `See ${typed}` }, { role: 'custom', customType: 'other', details: { name: 'x' } }]) assert.equal(opened((live) => live.message(message)), '');
  assert.equal(opened((live) => live.recall([typed], '')), 'pdf-tools');
});

test('a skill of LitPi opened by its command is the work on the card, and another one leaves it', () => {
  const live = createLive();
  live.message({ role: 'custom', customType: 'skill-prompt', details: { name: 'litpi-plan' } });
  assert.equal(live.route.skill, 'litpi-plan');
  live.message({ role: 'custom', customType: 'skill-prompt', details: { name: 'pdf-tools' } });
  assert.deepEqual([live.route.skill, live.skills], ['litpi-plan', [{ id: 'pdf-tools', now: true }, { id: 'plan', now: true }]]);
});

test('a skill of LitPi opened by its command brings the picture, and a session that goes on does not show it again', () => {
  const typed = (name) => ({ role: 'user', content: `<skill name="${name}" location="/x/skills/${name}/SKILL.md">\nBody\n</skill>\n\na page` });
  const own = (name) => ({ role: 'custom', customType: 'skill-prompt', content: 'Body', details: { name } });
  const after = (prompt, message) => {
    const live = createLive(() => 7);
    live.prompt(prompt);
    live.message(message);
    return live.lit;
  };
  const plan = { name: 'lit-plan', at: 7 };
  assert.deepEqual(after('/skill:litpi-plan a page', typed('litpi-plan')), plan);
  assert.deepEqual(after('a page with /skill:litpi-plan please', own('litpi-plan')), plan);
  assert.deepEqual(after('lit plan a page', { role: 'user', content: 'lit plan a page' }), plan);
  for (const name of ['pdf-tools', 'litpi-now']) for (const message of [typed(name), own(name)]) assert.equal(after(`/skill:${name}`, message), null, name);
  const quoted = 'what does `/skill:litpi-plan` do?';
  assert.equal(after(quoted, { role: 'user', content: quoted }), null);
  const live = createLive();
  live.recall([typed('litpi-plan').content], 'Done.');
  assert.deepEqual([live.route.skill, live.lit], ['litpi-plan', null]);
});

test('helpers are named at once and followed by what the tool reports', () => {
  const live = createLive();
  live.start({ toolCallId: 'h', toolName: 'task', args: { tasks: [{ name: 'code' }, {}] } });
  const helpers = () => live.tools.get('h').helpers.map(({ name, state, steps }) => `${name} ${state} ${steps}`);
  assert.deepEqual(helpers(), ['code waiting 0', 'helper 2 waiting 0']);
  live.update({ toolCallId: 'h', partialResult: { details: { progress: [{ id: 'code', status: 'running', toolCount: 3 }, { id: 'b', status: 'failed', toolCount: 1 }] } } });
  assert.deepEqual(helpers(), ['code running 3', 'b failed 1']);
  live.update({ toolCallId: 'h', partialResult: { content: [] } });
  live.update({ toolCallId: 'gone', partialResult: null });
  assert.equal(helpers().length, 2);
});

test('branch and cost come from the files and the answers', () => {
  const root = mkdtempSync(join(tmpdir(), 'litpi-'));
  assert.equal(branchOf(root), null);
  mkdirSync(join(root, 'main/.git/worktrees/w'), { recursive: true });
  mkdirSync(join(root, 'main/src'));
  mkdirSync(join(root, 'w'));
  writeFileSync(join(root, 'main/.git/HEAD'), 'ref: refs/heads/feat/one\n');
  writeFileSync(join(root, 'main/.git/worktrees/w/HEAD'), '0123456789abcdef\n');
  writeFileSync(join(root, 'w/.git'), `gitdir: ${join(root, 'main/.git/worktrees/w')}\n`);
  assert.equal(branchOf(join(root, 'main/src')), 'feat/one');
  assert.equal(branchOf(join(root, 'w')), '0123456');
  assert.equal(costOf([{ type: 'message', message: { role: 'assistant', usage: { cost: { total: 0.1 } } } }, { type: 'message', message: { role: 'assistant' } }, { type: 'message', message: { role: 'user' } }, { type: 'compaction' }]), 0.1);
  assert.equal(costOf([{ type: 'compaction', usage: { cost: { total: 0.25 } } }, { type: 'message', message: { role: 'toolResult', details: { usage: { cost: { total: 0.5 } } } } }, { type: 'message', message: { role: 'toolResult' } }]), 0.75);
});

test('the windows of a Claude plan come from the headers, and only what was told', () => {
  const at = (name, used, reset) => ({ [`anthropic-ratelimit-unified-${name}-utilization`]: used, [`anthropic-ratelimit-unified-${name}-reset`]: reset });
  assert.deepEqual(limitsOf({ ...at('5h', '0.125', '1800000000'), ...at('7d', '1.02', '1800500000') }), { five: { percent: 13, reset: 1800000000000 }, week: { percent: 102, reset: 1800500000000 } });
  assert.deepEqual(limitsOf(at('7d', '0', 'soon')), { five: null, week: { percent: 0, reset: null } });
  for (const none of [undefined, {}, at('5h', 'x', '1'), { 'anthropic-ratelimit-requests-remaining': '5' }]) assert.equal(limitsOf(none), null);
});

test('git says the branch, the changed files and the distance to the branch it follows', async () => {
  const [far, near] = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  assert.equal(await gitOf(near), null);
  assert.equal(await gitOf(join(near, 'gone')), null);
  const git = (cwd, ...words) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...words], { cwd, stdio: 'pipe' });
  git(far, 'init', '-q', '-b', 'main');
  git(far, 'commit', '-q', '--allow-empty', '-m', 'one');
  assert.equal(await gitOf(far), 'main ✓');
  git(near, 'clone', '-q', far, '.');
  git(near, 'commit', '-q', '--allow-empty', '-m', 'two');
  writeFileSync(join(near, 'a'), '');
  writeFileSync(join(near, 'b'), '');
  assert.equal(await gitOf(near), 'main +2 ↑1');
  git(near, 'checkout', '-q', '--detach');
  assert.equal(await gitOf(near), null);
});
