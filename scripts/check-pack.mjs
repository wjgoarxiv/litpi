// What npm would publish must be exactly the tracked files of the package folders, and the pages beside them. So nothing
// that git does not know can leave with it, and nothing that is needed can stay behind.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const run = (program, ...words) => {
  const { status, stdout, stderr, error } = spawnSync(program, words, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (status !== 0) throw new Error(`${program}: ${stderr || error?.message}`);
  return stdout;
};
const FOLDERS = ['agents', 'bin', 'extensions', 'lib', 'skills', 'tern'];
const PAGES = ['CHANGELOG.md', 'LICENSE', 'README.md', 'README_ko-KR.md', 'SECURITY.md', 'TRADEMARK.md', 'package.json'];
const LIMIT = 420 * 1024;

const [{ files, size }] = JSON.parse(run('npm', 'pack', '--dry-run', '--json', '--ignore-scripts'));
const packed = new Set(files.map(({ path }) => path));
const wanted = new Set(run('git', 'ls-files', '-z').split('\0').filter((path) => PAGES.includes(path) || FOLDERS.includes(path.split('/')[0])));
const wrong = [
  ...[...packed].filter((path) => !wanted.has(path)).map((path) => `${path} would be published, but git does not know it or it is no part of the package`),
  ...[...wanted].filter((path) => !packed.has(path)).map((path) => `${path} would not be published`),
  ...PAGES.filter((path) => !wanted.has(path)).map((path) => `${path} is missing`),
];
const { dependencies, scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
if (dependencies) wrong.push('the package has dependencies');
for (const name of ['preinstall', 'install', 'postinstall']) if (scripts[name]) wrong.push(`the package has a ${name} script`);
if (size > LIMIT) wrong.push(`the package has ${size} bytes, more than ${LIMIT}`);
for (const line of wrong) console.error(`FAIL: ${line}`);
if (wrong.length > 0) process.exit(1);
console.log(`package: ${packed.size} files, ${size} bytes`);
