// The version stands in package.json and in the newest release of the changelog. Both must be the same. Changes that wait
// for the next version may stand above it, under `## Unreleased`.
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const { version } = JSON.parse(read('package.json'));
const headings = [...read('CHANGELOG.md').matchAll(/^## (.*)$/gmu)].map(([, text]) => text);
const newest = headings[0] === 'Unreleased' ? headings[1] : headings[0];
const [, released] = /^(\d+\.\d+\.\d+) - \d{4}-\d{2}-\d{2}$/u.exec(newest ?? '') ?? [];
if (!released) {
  console.error(`FAIL: the changelog needs a heading like "## ${version} - 2026-01-31", it has "${newest ?? 'nothing'}"`);
  process.exit(1);
}
if (released !== version) {
  console.error(`FAIL: package.json says ${version}, the changelog says ${released}`);
  process.exit(1);
}
console.log(`version ${version}: package.json and CHANGELOG.md agree`);
