// Stands in for pi, omp and tern in the installer's tests: writes its words to a log and keeps its package list as they do.
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const [program, ...words] = process.argv.slice(2);
if (!program) process.exit(); // `node --test` starts every file under test/
const { HOME: home, STAND_IN_LOG: log, STAND_IN_FAILS: fails, STAND_IN_VERSION: version = '9.9.9', npm_config_prefer_online: fresh } = process.env;
const NAME = '@litfamily/litpi';
if (/models/u.test(words[0])) { // it only tells, so the log of what changed something leaves it out
  const models = (process.env[`STAND_IN_MODELS_${program.toUpperCase()}`] ?? '').split(' ').filter(Boolean);
  if (program === 'omp') console.log(JSON.stringify({ models: models.map((selector) => ({ kind: 'chat', selector })) }));
  else console.log(models.length === 0 ? 'No models available' : ['provider  model  context', ...models.map((one) => `${one.replace('/', '  ')}  200K`)].join('\n'));
  process.exit();
}
if (program === 'wslpath') { // names a path of WSL as Windows does, if it is there, and the other way round
  if (words[0] === '-w' && !existsSync(words[1])) throw new Error(`wslpath: ${words[1]}`);
  console.log(words[0] === '-w' ? `//wsl.localhost/Test${words[1]}`.replaceAll('/', '\\') : words[1].replace(/^C:/u, ''));
  process.exit();
}
if (program === 'tern.exe') { // Tern for Windows knows only paths of Windows
  const root = '//wsl.localhost/Test';
  if (words[1] === 'install' && !words[2].startsWith(`${root}/`)) throw new Error('no such folder in Windows');
  words[2] = words[2]?.replace(root, '');
}
if (/^tern/u.test(program)) { // it copies a plugin as Tern does, and writes to the log only what changes something
  const windows = program === 'tern.exe';
  const plugins = join(home, windows ? 'windows/plugins' : 'tern-settings/plugins');
  if (words[1] === 'dir') console.log(JSON.stringify({ dir: windows ? `C:${plugins}` : plugins }));
  else {
    appendFileSync(log, `${program} plugin ${words[1]}${words.includes('--force') ? ' --force' : ''}\n`);
    if (fails === program) throw new Error('stand-in: the disk is full');
    if (existsSync(join(plugins, 'litpi.path'))) throw new Error('litpi is linked');
    const at = join(plugins, 'litpi');
    if (words[1] === 'install' && existsSync(at) && !words.includes('--force')) throw new Error('litpi is already installed');
    if (words[1] === 'remove' && !existsSync(at)) throw new Error('no plugin litpi');
    rmSync(at, { recursive: true, force: true });
    if (words[1] === 'install') cpSync(words[2], at, { recursive: true });
  }
  process.exit();
}
appendFileSync(log, `${[program, ...words].join(' ')}\n`);
if (Object.keys(process.env).some((name) => /^npm_config_allow.scripts$/iu.test(name))) throw new Error('npm error code EALLOWSCRIPTS');
if (fresh !== 'true') throw new Error('npm may answer from an old list');
if (fails && words.join(' ').includes(fails)) {
  console.error('stand-in: no network');
  process.exit(1);
}
const put = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
};
if (program === 'omp') {
  const folder = join(home, '.omp/plugins/node_modules', NAME);
  if (words[1] === 'uninstall') rmSync(folder, { recursive: true, force: true });
  else {
    rmSync(folder, { recursive: true, force: true }); // a linked folder too, and only the link
    put(join(folder, 'package.json'), { name: NAME, version });
  }
} else {
  const agent = join(home, '.pi/agent');
  const settings = join(agent, 'settings.json');
  const { packages = [], ...rest } = existsSync(settings) ? JSON.parse(readFileSync(settings, 'utf8')) : {};
  const [word, source] = words;
  const npm = source.startsWith('npm:');
  const same = (one) => (npm ? one.startsWith(source) : !one.startsWith('npm:') && relative(resolve(agent, one), source) === '');
  if (word === 'remove') put(settings, { ...rest, packages: packages.filter((one) => !same(one)) });
  else {
    put(settings, { ...rest, packages: [...packages.filter((one) => !same(one)), source] });
    put(join(agent, 'npm/node_modules', NAME, 'package.json'), { name: NAME, version });
  }
}
