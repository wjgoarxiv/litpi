// One writer of a race for the state: start several at once on one folder, then check that no change was lost.
// usage: node scripts/race.mjs <state folder> <name> <changes>
//        node scripts/race.mjs <state folder> check <writers> <changes>
import { readState, updateState } from '../lib/state.mjs';

const [dir, name, ...rest] = process.argv.slice(2);
if (name === 'check') {
  const [writers, changes] = rest.map(Number);
  const { total, by } = readState(dir);
  const ok = total === writers * changes && Object.keys(by).length === writers && Object.values(by).every((count) => count === changes);
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${total} of ${writers * changes} changes, ${Object.keys(by).length} of ${writers} writers`);
  if (!ok) process.exitCode = 1;
} else {
  for (let turn = 0; turn < Number(rest[0]); turn += 1) {
    await updateState(dir, (state) => ({ total: (state.total ?? 0) + 1, by: { ...state.by, [name]: (state.by?.[name] ?? 0) + 1 } }), 30000);
  }
}
