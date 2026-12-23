import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suggest } from '../lib/suggest.mjs';
import { load, score } from './fixtures/score.mjs';

const TUNE = ['tune', 'tune-2', 'tune-3', 'tune-4'];

for (const name of TUNE) {
  test(`the rules were written with ${name}`, (t) => {
    const cases = load(name);
    for (const { prompt, want } of cases) if (suggest(prompt) !== want) t.diagnostic(`${want} / ${suggest(prompt)}: ${prompt}`);
    const result = score(cases);
    t.diagnostic(JSON.stringify(result));
    assert.ok(result.recall >= 0.85 && result.falsePositives <= 0.1);
  });
}
