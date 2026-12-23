// Names that must not stand in any file of this repository: the family's other products, which this package must not
// depend on or point to, and an old project name. They are joined here so that this file passes its own check.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAMES = [...['claude', 'hermes', 'codex', 'opencode', 'grok', 'muse', 'gravity'].map((end) => ['lit', end].join('')), ['lazy', 'codex'].join('')];
const WORD = new RegExp(NAMES.join('|'), 'iu');

function files(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name === '.git' || (entry.isDirectory() && entry.name.startsWith('.lit'))) return [];
    const path = join(folder, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}
const all = files(ROOT);
const hits = all.flatMap((path) => {
  const name = relative(ROOT, path);
  const lines = readFileSync(path, 'utf8').split('\n');
  return [WORD.test(name) && name, ...lines.map((line, at) => WORD.test(line) && `${name}:${at + 1}`)].filter(Boolean);
});
if (all.length < 50) throw new Error(`only ${all.length} files were read`);
for (const hit of hits) console.error(`FAIL: ${hit}`);
if (hits.length > 0) process.exit(1);
console.log(`tokens: ${all.length} files are clean`);
