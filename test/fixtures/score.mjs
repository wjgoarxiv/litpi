import { readFileSync } from 'node:fs';
import { suggest } from '../../lib/suggest.mjs';

export const load = (name) => JSON.parse(readFileSync(new URL(`./suggest-${name}.json`, import.meta.url), 'utf8'));
export function score(cases) {
  const wanted = cases.filter(({ want }) => want);
  const plain = cases.filter(({ want }) => !want);
  return {
    recall: wanted.filter(({ prompt, want }) => suggest(prompt) === want).length / wanted.length,
    falsePositives: plain.filter(({ prompt }) => suggest(prompt)).length / plain.length,
  };
}
