// The version stands in package.json and at the top of the changelog. Both must be the same.
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const { version } = JSON.parse(read('package.json'));
const [, top] = /^## (\S+)/mu.exec(read('CHANGELOG.md')) ?? [];
if (!/^\d+\.\d+\.\d+$/u.test(version) || top !== version) {
  console.error(`FAIL: package.json says ${version}, the changelog says ${top ?? 'nothing'}`);
  process.exit(1);
}
console.log(`version ${version}: package.json and CHANGELOG.md agree`);
