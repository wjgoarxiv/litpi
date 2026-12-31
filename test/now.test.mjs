import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCore } from '../lib/core.mjs';
import { asksNow, wantsDetail } from '../lib/now.mjs';
import { connectOmp } from '../lib/omp.mjs';
import { connectPi } from '../lib/pi.mjs';
import { findRoute, listRoutes } from '../lib/routes.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

const PHRASES = JSON.parse(readFileSync(new URL('fixtures/now-phrases.json', import.meta.url), 'utf8'));
delete process.env.TERN_PANE; // in a pane of Tern a session leaves a file in the real home
const [PAGE, DETAIL] = ['SKILL.md', 'references/detail.md'].map((name) => fileURLToPath(new URL(`../skills/litpi-now/${name}`, import.meta.url)));
const WORDS = ['lit now', 'lit 지금', 'lit 현황', 'lit adhd', 'lit 어디까지', 'lit rewind', '현재 상황은?'];
const PLAN = '- [x] 1. First\n- [ ] 2. Second\n- [ ] 3. Third\n';
const WORK = [{ type: 'message', message: { role: 'user', content: 'fix the bug' } }];
const HOSTS = [['pi', connectPi], ['oh-my-pi', connectOmp]];

/** A project and one session in it, driven through the adapter of a host. `entries` is what the host remembers. */
function open(connect, { plans = {}, note, entries = [], at, session = 's1' } = {}) {
  const [cwd, home] = at ? [at.cwd, at.home] : [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  mkdirSync(join(cwd, 'plans'), { recursive: true });
  for (const [name, text] of Object.entries(plans)) writeFileSync(join(cwd, 'plans', name), text);
  if (note) writeFileSync(join(cwd, 'HANDOFF.md'), note);
  const said = [];
  let view = null;
  let idle = true;
  const ctx = {
    cwd,
    isIdle: () => idle,
    ui: { notify: (text) => said.push(text), setWidget: (name, make) => { if (name === 'litpi') view = make({ requestRender() {} }); } },
    sessionManager: { getSessionId: () => session, getBranch: () => entries },
  };
  const handlers = {};
  connect({ on: (name, handler) => { (handlers[name] ??= []).push(handler); }, sendMessage() {}, getAllTools: () => [], registerTool() {} },
    createCore(createWorkflow({ home, exec: async () => ({ code: 0, output: '' }) }), null));
  const fire = async (name, event) => {
    let answer;
    for (const handler of handlers[name] ?? []) answer = await handler(event, ctx) ?? answer;
    return answer;
  };
  return {
    cwd, home, said, entries,
    card: () => view.render(110).join('\n'),
    /** What the model gets beside a prompt typed while the agent rests, or null. */
    async ask(text, more = {}) {
      const input = await fire('input', { text, source: 'interactive', ...more });
      if (input?.handled || input?.action === 'handled') return null;
      return (await fire('before_agent_start', { prompt: input?.text ?? text, ...more }))?.message.content ?? null;
    },
    /** The text that joins the running turn. */
    async interrupt(text) {
      idle = false;
      const answer = await fire('input', { text, source: 'interactive' });
      idle = true;
      return answer.text;
    },
    start: (prompt) => fire('before_agent_start', { prompt }),
    bash: (command) => fire('tool_call', { toolName: 'bash', input: { command } }),
    /** What sends the agent back to work at the end of a turn, or null. */
    async stop() {
      const answer = await fire(connect === connectPi ? 'agent_before_settle' : 'session_stop', { entries: [] });
      return answer?.reason ?? answer?.entries[0].content ?? null;
    },
    /** Every file of LitPi's own record, and the plans. */
    files: () => [home, join(cwd, 'plans')].flatMap((folder) => readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => [path, readFileSync(path, 'utf8')])),
  };
}

test('only a whole prompt that asks where things stand counts', () => {
  for (const [kind, want] of [['plain', 'plain'], ['silent', null], ['now', 'word'], ['task', null]]) {
    for (const prompt of PHRASES[kind]) {
      assert.equal(asksNow(prompt), want, prompt);
      assert.ok(!want || !wantsDetail(prompt), prompt);
    }
  }
  for (const prompt of PHRASES.detail) assert.ok(asksNow(prompt) && wantsDetail(prompt), prompt);
  assert.equal(asksNow('현재 상황은? '.repeat(40)), null);
});

for (const [name, connect] of HOSTS) {
  test(`${name}: each phrase, in a session with work and in a fresh one`, async () => {
    const [busy, fresh] = [open(connect, { entries: WORK }), open(connect)];
    for (const prompt of [...PHRASES.plain, ...PHRASES.now]) {
      const text = await busy.ask(prompt);
      assert.ok(text?.includes(`Read ${PAGE}`), prompt);
      assert.ok(Buffer.byteLength(text.replace(PAGE, '')) < 600, prompt);
      assert.match(await fresh.ask(prompt), /done nothing yet.*no open plan/su, prompt);
    }
    for (const prompt of [...PHRASES.silent, ...PHRASES.task]) assert.doesNotMatch(await busy.ask(prompt) ?? '', /where things stand/u, prompt);
    for (const prompt of PHRASES.task.filter((text) => /^lit/iu.test(text))) assert.match(await busy.ask(prompt), /litpi-loop\/SKILL\.md/u, prompt);
    for (const prompt of PHRASES.detail) for (const one of [busy, fresh]) assert.ok((await one.ask(prompt))?.includes(`Read ${DETAIL}`), prompt);
    assert.deepEqual(fresh.said, []);
  });

  test(`${name}: every word gives the same answer, also with a detail word`, async () => {
    const fresh = open(connect, { plans: { 'a.md': PLAN, 'b.md': PLAN, 'c.md': PLAN }, note: '## Next\nFinish it\n' });
    const busy = open(connect, { plans: { 'a.md': PLAN }, entries: WORK });
    await busy.ask('lit start work');
    for (const one of [fresh, busy]) {
      for (const more of ['', ' 자세히']) {
        const answers = [];
        for (const word of WORDS) answers.push(await one.ask(`${word}${more}`));
        assert.match(answers[0], /where things stand/u);
        assert.equal(new Set(answers).size, 1, `${more}: ${answers.join('\n')}`);
      }
    }
  });

  test(`${name}: the detail names every plan, step and result, from any session`, async () => {
    const plans = Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => [`${id}.md`, PLAN]));
    const one = open(connect, { plans: { ...plans, 'e.md': '- [ ] 1. A\n  BLOCKED: needs the key\n', 'f.md': '- [ ] 1. A\n  IMPOSSIBLE: no such file\n' }, note: '## Next\nFinish it\n' });
    await one.ask('lit start work plans/a.md');
    await one.bash('git push origin main');
    const before = one.files();
    for (const session of ['s1', 's2']) {
      const text = await open(connect, { at: one, session }).ask('lit adhd 자세히');
      for (const id of ['a', 'b', 'c', 'd']) assert.match(text, new RegExp(`plans/${id}\\.md.*: 1 of 3 rows done, now at "2\\. Second"`, 'u'));
      assert.match(text, /plans\/e\.md: 0 of 1 rows done, the rows left wait for the user/u);
      assert.doesNotMatch(text, /f\.md/u);
      assert.match(text, /1\. \[x\] git push origin main/u);
      assert.match(text, /HANDOFF\.md, written/u);
    }
    assert.deepEqual(one.files(), before);
  });

  test(`${name}: a fresh session gets the open plans and the note of the folder`, async () => {
    const one = open(connect, { plans: { 'a.md': PLAN, 'done.md': '- [x] 1. A\n' }, note: '## Next\nFinish it\n' });
    const text = await one.ask('lit now');
    assert.match(text, /plans\/a\.md: 1 of 3 rows done, now at "2\. Second"/u);
    assert.match(text, /"lit start work plans\/a\.md"/u);
    assert.match(text, /HANDOFF\.md, written \d{4}-\d\d-\d\d/u);
    assert.doesNotMatch(text, /done\.md/u);
    assert.doesNotMatch(text, /now\.md|SKILL\.md/u);
    const blocked = await open(connect, { plans: { 'a.md': '- [ ] 1. A\n  BLOCKED: needs the key\n' } }).ask('lit now');
    assert.match(blocked, /0 of 1 rows done, the rows left wait for the user\./u);
    assert.doesNotMatch(blocked, /lit start work/u);
    const many = open(connect, { plans: Object.fromEntries(Array.from({ length: 9 }, (_, at) => [`${at}${'long-name'.repeat(9)}.md`, `- [ ] 1. ${'가'.repeat(200)}\n`])), note: 'broken' });
    const long = await many.ask('현재 상황은?');
    assert.ok(Buffer.byteLength(long) < 1000, `${Buffer.byteLength(long)}`);
    assert.match(long, /7 more/u);
  });

  test(`${name}: a question that is no such phrase may still point to the page`, async () => {
    assert.ok((await open(connect).ask('remind me what we were doing before lunch')).includes(`${PAGE} may fit`));
  });

  test(`${name}: what counts as work`, async () => {
    const user = (content) => ({ type: 'message', message: { role: 'user', content } });
    const isFresh = async (entries) => /done nothing yet/u.test(await open(connect, { entries }).ask('lit now'));
    const asked = [
      user('lit now'), { type: 'custom_message', customType: 'litpi', content: 'LitPi: where things stand. x' },
      { type: 'message', message: { role: 'assistant', content: [] } }, user([{ type: 'text', text: '현재 상황은?' }]), user('lit adhd'), user('lit 어디까지 자세히'),
      user('lit now\n\nLitPi: where things stand. x'),
    ];
    assert.ok(await isFresh([]));
    assert.ok(await isFresh(asked));
    for (const entry of [
      ...WORK, user([{ type: 'text', text: '현재 상황은?' }, { type: 'image' }]), { type: 'compaction' }, { type: 'branch_summary' },
      { type: 'custom_message', customType: 'skill-prompt', content: 'x' },
      { type: 'custom_message', customType: 'litpi', content: 'LitPi: the user approved steps of plans/a.md.' },
    ]) assert.ok(!await isFresh([...asked, entry]), JSON.stringify(entry));
  });

  test(`${name}: a question with a picture is about the picture`, async () => {
    const one = open(connect, { entries: WORK });
    assert.equal(await one.ask('What should I do now?', { images: ['i'] }), null);
    assert.match(await one.ask('lit now', { images: ['i'] }), /where things stand/u);
  });

  test(`${name}: a question changes nothing in a run and does not pause it`, async () => {
    const one = open(connect, { plans: { 'a.md': PLAN } });
    await one.ask('lit start work');
    await one.bash('git push origin main');
    let before = one.files();
    let text = await one.ask('lit now');
    assert.match(text, /plans\/a\.md is running: 1 of 3 rows done, now at "2\. Second"/u);
    assert.match(text, /1 step\(s\) wait for the user: "lit approve" shows them first\./u);
    assert.deepEqual(one.files(), before);
    assert.match(one.card(), /task .*1.*\/3/u); // the card still shows the run
    assert.match(await one.stop(), /still has 2 open row/u);
    // The reminder was given and the user stopped the turn. The answer to a question is not a turn without progress.
    await one.ask('내가 뭐하면 돼?');
    assert.match(await one.stop(), /still has 2 open row/u);
    assert.equal(await one.stop(), null);
    assert.match(one.said.at(-1), /is paused/u);
    before = one.files();
    text = await one.ask('현재 상황은?');
    assert.match(text, /plans\/a\.md is paused.*"lit resume" goes on/su);
    assert.match(text, /"lit approve x" runs/u);
    assert.equal(await one.stop(), null);
    assert.deepEqual(one.files(), before);
    await one.ask('lit deny');
    assert.match(await one.ask('lit now'), /is running(?!.*step\(s\) wait)/su);
    // The next real prompt is an ordinary turn again.
    await one.ask('lit now');
    await one.ask('hello');
    await one.stop();
    assert.equal(await one.stop(), null);
    const other = open(connect, { at: one, session: 's2' });
    assert.match(await other.ask('lit now'), /done nothing yet.*plans\/a\.md is open in another session: 1 of 3.*"lit resume" goes on with plans\/a\.md here/su);
  });

  test(`${name}: a question while the agent works joins the turn once`, async () => {
    const one = open(connect, { plans: { 'a.md': PLAN } });
    await one.ask('lit start work');
    for (const prompt of ['lit now', '현재 상황은?']) {
      const text = await one.interrupt(prompt);
      assert.ok(text.startsWith(`${prompt}\n\nLitPi: where things stand.`));
      assert.match(text, /go on with the work/u);
      // oh-my-pi asks again when it hands the joined text to the model.
      assert.equal(await one.start(text), undefined);
    }
  });

  test(`${name}: a damaged record is said, and the neighbours do what they did`, async () => {
    const one = open(connect, { plans: { 'a.md': PLAN }, entries: WORK });
    await one.ask('lit start work');
    const [record] = one.files().find(([path]) => path.includes('/projects/'));
    writeFileSync(record, 'broken');
    assert.match(await one.ask('lit now'), /damaged.*"lit cancel"/su);
    const two = open(connect, { plans: { 'a.md': PLAN }, entries: WORK });
    assert.match(await two.ask('lit recap'), /litpi-loop\/SKILL\.md/u);
    assert.deepEqual(two.said, []);
    assert.match(await two.ask('lit handoff'), /litpi-handoff\/SKILL\.md/u);
    for (const prompt of ['continue', 'go', '계속', 'yes', '1']) assert.equal(await two.ask(prompt), null, prompt);
  });
}

test('the list and the page name it', () => {
  assert.match(listRoutes(), /^LitPi words:\n {2}lit now: .*lit adhd/u);
  assert.doesNotMatch(listRoutes(), /recap/u);
  for (const word of WORDS.slice(0, -1)) assert.equal(findRoute(word).skill, 'litpi-now', word);
  const page = readFileSync(PAGE, 'utf8');
  assert.ok(Buffer.byteLength(page) < 5000);
  assert.match(readFileSync(PAGE, 'utf8'), /^description: .*`?lit now/mu);
});
