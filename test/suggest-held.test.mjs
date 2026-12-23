import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load, score } from './fixtures/score.mjs';

// Written by someone who had not seen the rules. Print the score only: a rule made to fit one of these prompts spoils the
// set. A few prompts happen to be in a tuning set as well; they are left out here.
test('the held-out set', (t) => {
  const known = new Set(['tune', 'tune-2', 'tune-3', 'tune-4'].flatMap(load).map(({ prompt }) => prompt));
  const cases = load('held-2').filter(({ prompt }) => !known.has(prompt));
  assert.ok(cases.length >= 165, `${cases.length} prompts`);
  const result = score(cases);
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.recall >= 0.85, `recall ${result.recall}`);
  assert.ok(result.falsePositives <= 0.1, `false positives ${result.falsePositives}`);
});
