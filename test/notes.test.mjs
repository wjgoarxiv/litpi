import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { progress, readNote } from '../lib/notes.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

const PLAN = '- [x] 1. First\n- [ ] 2. Second\n- [ ] 3. Third\n';
const NOTE = '# Handoff\n## Now\nhalf\n## Next\n1. Finish it\n\n### Then\nrest\n## Watch out\nnothing\n';

function setup({ plan = PLAN, note } = {}) {
  const [cwd, home] = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  mkdirSync(join(cwd, 'plans'));
  writeFileSync(join(cwd, 'plans', 'a.md'), plan);
  if (note !== undefined) writeFileSync(join(cwd, 'HANDOFF.md'), note);
  const said = [];
  const open = (session) => {
    const parts = createWorkflow({ home });
    const event = { cwd, session, say: (text) => said.push(text) };
    return {
      ask: (prompt) => parts.agentStart({ prompt, ...event }),
      type: (text) => parts.prompt({ text, source: 'interactive', ...event }),
      begin: () => parts.sessionStart(event),
      compacted: () => parts.afterCompact(event),
    };
  };
  return { cwd, said, open };
}

test('the next part of a note, up to the next heading of its level', () => {
  const { next, date } = readNote(setup({ note: NOTE }).cwd);
  assert.equal(next, '1. Finish it\n\n### Then\nrest');
  assert.match(date, /^\d{4}-\d\d-\d\d$/u);
  assert.equal(readNote(setup({ note: '## Next Steps\nlast part' }).cwd).next, 'last part');
  assert.ok(readNote(setup({ note: `## Next\n${'a'.repeat(9000)}` }).cwd).next.length < 1600);
  assert.equal(readNote(setup().cwd), null);
});
test('a note that cannot be used has a reason', () => {
  for (const note of ['', '# Handoff\n', '## Next\n\n## Watch out\nx', '## Next\na\0b', Buffer.from([0x23, 0xff, 0xfe]), 'x'.repeat(300 * 1024)]) {
    assert.ok(readNote(setup({ note }).cwd).problem);
  }
  const { cwd } = setup();
  writeFileSync(join(cwd, 'other'), NOTE);
  symlinkSync(join(cwd, 'other'), join(cwd, 'HANDOFF.md'));
  assert.ok(readNote(cwd).problem);
});
test('progress names the current row, a waiting one, or the end', () => {
  assert.equal(progress('a.md', PLAN), 'a.md: 1 of 3 rows done. Current row: 2. Second');
  assert.match(progress('a.md', '- [x] 1. A\n- [ ] 2. B\n  BLOCKED: a key\n'), /1 of 2.*"2\. B" has BLOCKED: a key/u);
  assert.match(progress('a.md', '- [x] 1. A\n'), /1 of 1 rows done\. No row is left/u);
});
test('after a compaction the session of the run hears the current row; another one does not', async () => {
  const { open } = setup({ note: NOTE });
  const one = open('s1');
  assert.equal(await one.compacted(), null);
  await one.ask('lit start work');
  const text = await one.compacted();
  assert.match(text, /was shortened.*is running/u);
  assert.match(text, /Current row: 2\. Second/u);
  assert.match(text, /Finish it/u);
  assert.equal(await open('s2').compacted(), null);
  await one.type('lit pause');
  assert.match(await one.compacted(), /is paused\. Do not go on/u);
});
test('a damaged note is ignored with one line and the plan still counts', async () => {
  const { open, said } = setup({ note: 'broken' });
  const one = open('s1');
  await one.ask('lit start work');
  said.length = 0;
  assert.match(await one.compacted(), /Current row: 2\. Second$/u);
  assert.equal(said.length, 1);
  assert.match(said[0], /^LitPi: HANDOFF\.md was ignored[^\n]*$/u);
});
test('a new session says nothing about a HANDOFF.md of another kind', async () => {
  const { open, said } = setup({ note: '# Our release handoff' });
  const one = open('s1');
  await one.begin();
  assert.equal(await one.ask('hello'), null);
  assert.deepEqual(said, []);
});
test('a new session is told about the note once, and lit resume brings the row back', async () => {
  const { open } = setup({ note: NOTE });
  await open('s1').ask('lit start work');
  const two = open('s2');
  await two.begin();
  assert.match(await two.ask('hello'), /an earlier session left HANDOFF\.md/u);
  assert.equal(await two.ask('hello'), null);
  assert.match((await two.type('lit resume')).text, /Current row: 2\. Second\n.*Finish it/u);
});
test('lit handoff names its skill, lit recap answers without a model', async () => {
  const { open, said } = setup({ note: NOTE });
  const one = open('s1');
  assert.match(await one.ask('lit handoff'), /litpi-handoff/u);
  assert.deepEqual(await one.type('lit recap'), { handled: true });
  assert.match(said.at(-1), /plans\/a\.md: 1 of 3 rows done\. Current row: 2\. Second[\s\S]*Finish it/u);
  await one.ask('lit start work');
  await one.type('lit recap');
  assert.match(said.at(-1), /\[active\] plans\/a\.md/u);
  assert.equal(await one.type('lit recap of the film'), null);
  const empty = setup({ plan: 'nothing' });
  await empty.open('s1').type('lit recap');
  assert.match(empty.said.at(-1), /No plan is open/u);
});
