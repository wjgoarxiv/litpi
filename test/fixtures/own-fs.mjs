// Loads a module of lib/ for tests that change a function of node:fs, as in `fs.copyFileSync = …`. Node can pass such a
// change on to `import { copyFileSync } from 'node:fs'`, Bun never does. So this is a copy of lib/, the same but for the
// place it imports node:fs from: there each function looks up the changed one when it is called.
import fs, { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const package_ = fileURLToPath(new URL('../../', import.meta.url));
export async function load(name) {
  const top = realpathSync(mkdtempSync(join(tmpdir(), 'litpi-own-fs-')));
  after(() => rmSync(top, { recursive: true, force: true }));
  for (const one of ['agents', 'extensions', 'skills', 'package.json']) symlinkSync(join(package_, one), join(top, one));
  const lib = join(top, 'lib');
  mkdirSync(lib);
  for (const file of readdirSync(join(package_, 'lib'))) writeFileSync(join(lib, file), readFileSync(join(package_, 'lib', file), 'utf8').replace(" from 'node:fs';", " from './own-fs.mjs';"));
  writeFileSync(join(lib, 'own-fs.mjs'), ["import fs from 'node:fs';", ...Object.keys(fs).map((key) => (typeof fs[key] === 'function' ? `export const ${key} = (...args) => fs.${key}(...args);` : `export const { ${key} } = fs;`))].join('\n'));
  return import(pathToFileURL(join(lib, name)).href);
}
