// Which files a skill points to that are not in it. `repository` is the folder the skill was copied from: a Python
// module counts as missing when a file of that name lies there and the skill has none, since nothing else tells it from
// one that is installed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const walk = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  if (entry.name === '.git' || entry.name === 'node_modules') return [];
  return entry.isDirectory() ? walk(join(folder, entry.name)) : [join(folder, entry.name)];
});
const JS = [/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)(['"])(\.{1,2}\/[^'"$]+)\1/gu, /new URL\(\s*(['"])(\.{1,2}\/[^'"$]+)\1,\s*import\.meta\.url/gu];
const ENDS = ['', '.js', '.cjs', '.json', '/index.js']; // `require` finds these by itself
const NAMED = /(?:[`(\s/]|^)((?:scripts|references|lib|templates|assets|vendor|agents)\/[\w./-]+\.(?:mjs|cjs|js|py|md|json|yaml|yml|css|html))\b/gmu;

export function deadReferences(skill, repository) {
  const files = walk(skill);
  const modules = new Set(files.map((file) => basename(file)));
  const elsewhere = new Set(walk(repository).map((file) => basename(file)));
  const dead = [];
  for (const file of files) {
    const miss = (name) => dead.push(`${relative(skill, file)} -> ${name}`);
    if (/\.(?:mjs|cjs|js|ts)$/u.test(file)) {
      const text = readFileSync(file, 'utf8');
      for (const [, , path] of JS.flatMap((one) => [...text.matchAll(one)])) if (!ENDS.some((end) => existsSync(resolve(dirname(file), path) + end))) miss(path);
    } else if (file.endsWith('.py')) {
      for (const [, name] of readFileSync(file, 'utf8').matchAll(/^\s*(?:from|import)\s+\.*(\w+)/gmu)) if (elsewhere.has(`${name}.py`) && !modules.has(`${name}.py`)) miss(`${name}.py`);
    } else if (file === join(skill, 'SKILL.md')) {
      for (const [, path] of readFileSync(file, 'utf8').matchAll(NAMED)) if (!files.some((one) => one.replaceAll('\\', '/').endsWith(`/${path}`))) miss(path); // some pages name a part's files from that part
    }
  }
  return dead;
}
