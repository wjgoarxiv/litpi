import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { examine, report } from '../lib/doctor.mjs';
import { stateDir } from '../lib/state.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

function setup(programs) {
  const [cwd, home, bin] = [1, 2, 3].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  for (const program of programs) writeFileSync(join(bin, program), '', { mode: 0o755 });
  const look = (more = {}) => examine({ cwd, home, env: { PATH: bin, TERM_PROGRAM: 'ghostty' }, node: '24.0.0', ...more });
  return { cwd, home, bin, look };
}
const put = (path, value) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
};
const states = (lines, state) => lines.filter(([one]) => one === state).map(([, text]) => text);

test('a clean home with both programs: nothing fails, nothing is written, and it says how to add LitPi', () => {
  const { look, home } = setup(['bash', 'git', 'pi', 'omp']);
  const lines = look();
  assert.deepEqual(states(lines, 'fail'), []);
  const [pi, omp] = states(lines, 'note');
  const root = join(import.meta.dirname, '..'); // whatever this folder is called
  assert.ok(pi.endsWith(`Add it with: pi install ${root}`), pi);
  assert.ok(omp.endsWith(`Add it with: omp plugin install ${root}`), omp);
  assert.deepEqual(readdirSync(home), []);
  assert.match(report(lines), /^LitPi \d+\.\d+\.\d+\n {2}ok/u);
});
test('a missing program is named', () => {
  const [fail, ...more] = states(setup(['bash', 'pi']).look(), 'fail');
  assert.match(fail, /^git is missing/u);
  assert.deepEqual(more, []);
  assert.match(states(setup(['bash', 'git', 'pi']).look(), 'note').join('\n'), /omp is missing. That is fine/u);
  assert.match(states(setup(['bash', 'git']).look(), 'fail').join('\n'), /Neither pi nor omp/u);
});
test('an old Node fails, and versions are compared as numbers', () => {
  const { look } = setup(['bash', 'git', 'pi']);
  assert.match(states(look({ node: '22.9.0' }), 'fail').join('\n'), /needs 22\.19\.0/u);
  for (const node of ['22.19.0', '22.20.1', '100.0.0']) assert.deepEqual(states(look({ node }), 'fail'), [], node);
});
test('LitPi is found in both programs, by name and by folder', () => {
  const { look, home } = setup(['bash', 'git', 'pi', 'omp']);
  put(join(home, '.omp/plugins/node_modules/@litfamily/litpi/package.json'), { name: '@litfamily/litpi' });
  put(join(home, 'copy/package.json'), { name: '@litfamily/litpi' });
  for (const source of ['npm:@litfamily/litpi', '../../copy', { source: '../../copy' }]) {
    put(join(home, '.pi/agent/settings.json'), { packages: ['npm:other', source] });
    assert.deepEqual(states(look(), 'note'), []);
  }
  put(join(home, '.pi/agent/settings.json'), { packages: 'odd' });
  assert.equal(states(look(), 'note').length, 1);
});
test('an open plan is named, and a damaged record is a failure', async () => {
  const { look, cwd, home } = setup(['bash', 'git', 'pi']);
  mkdirSync(join(cwd, 'plans'));
  writeFileSync(join(cwd, 'plans', 'a.md'), '- [ ] 1. One\n');
  await createWorkflow({ home: join(home, '.litpi') }).agentStart({ prompt: 'lit start work', cwd, session: 's', say() {} });
  assert.match(states(look(), 'ok').join('\n'), /open plan: plans\/a\.md \(active\)/u);
  writeFileSync(join(stateDir(cwd, join(home, '.litpi')), '99.json'), '{');
  assert.match(states(look(), 'fail').join('\n'), /99\.json is damaged/u);
});
test('lit doctor answers in the session', async () => {
  const { cwd, home } = setup([]);
  const said = [];
  const answer = await createWorkflow({ home }).prompt({ text: 'lit doctor', source: 'interactive', cwd, session: 's', say: (text) => said.push(text) });
  assert.deepEqual(answer, { handled: true });
  assert.match(said[0], /^LitPi \d/u);
});
