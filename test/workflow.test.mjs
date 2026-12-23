import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openRows, readRows } from '../lib/plan.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

const PLAN = '# Goal\n\n- [x] 1. First\n- [ ] 2. Second\n  Check: `true`\n- [ ] 3. Third\n';
function project(plans = { 'a.md': PLAN }) {
  const cwd = mkdtempSync(join(tmpdir(), 'litpi-'));
  mkdirSync(join(cwd, 'plans'));
  for (const [name, text] of Object.entries(plans)) writeFileSync(join(cwd, 'plans', name), text);
  return cwd;
}

test('rows: ticks, reasons, code blocks and stray lines', () => {
  const text = `${PLAN}  IMPOSSIBLE: no such file\n\n## Notes\n  BLOCKED: belongs to no row\n\`\`\`\n- [ ] 9. an example\n\`\`\`\n  - [ ] indented, no row\n`;
  assert.deepEqual(readRows(text), [
    { title: '1. First', done: true, blocked: null },
    { title: '2. Second', done: false, blocked: null },
    { title: '3. Third', done: false, blocked: 'IMPOSSIBLE: no such file' },
  ]);
  assert.deepEqual(openRows(text).map((row) => row.title), ['2. Second']);
});
test('lit plan names the plan skill, an ordinary prompt gets nothing', () => {
  const { agentStart, stop } = createWorkflow();
  const cwd = project();
  assert.match(agentStart({ prompt: 'lit plan a small tool', cwd }), /litpi-plan/u);
  for (const prompt of ['write a plan', 'split the file', 'lit planet', 'please lit start work']) assert.equal(agentStart({ prompt, cwd }), null);
  assert.equal(stop({ cwd }), null);
});
test('a started plan goes on until no row is open', () => {
  const { agentStart, stop } = createWorkflow();
  const cwd = project();
  assert.match(agentStart({ prompt: 'lit start work plans/a.md', cwd }), /litpi-start-work/u);
  assert.match(stop({ cwd }), /2 open row.*2\. Second/u);
  const path = join(cwd, 'plans', 'a.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace('- [ ] 2', '- [x] 2'));
  assert.match(stop({ cwd }), /1 open row.*3\. Third/u);
  writeFileSync(path, `${readFileSync(path, 'utf8')}  IMPOSSIBLE: no input\n`);
  assert.equal(stop({ cwd }), null);
});
test('a turn that changed nothing in the plan ends the run', () => {
  const { agentStart, stop } = createWorkflow();
  const cwd = project();
  agentStart({ prompt: 'lit start-work', cwd });
  assert.ok(stop({ cwd }));
  assert.equal(stop({ cwd }), null);
});
test('nothing starts without exactly one plan inside the project', () => {
  const two = project({ 'a.md': PLAN, 'b.md': PLAN });
  const outside = join(project(), 'plans', 'a.md');
  for (const [prompt, cwd] of [
    ['lit start work', two],
    ['lit start work', project({ 'done.md': '- [x] 1. Done\n' })],
    ['lit start work plans/none.md', two],
    [`lit start work ${outside}`, two],
  ]) {
    const { agentStart, stop } = createWorkflow();
    assert.match(agentStart({ prompt, cwd }), /nothing was started/u);
    assert.equal(stop({ cwd }), null);
  }
});
