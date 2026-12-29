// Stands in for pi and omp in the installer's tests: writes its words to a log and keeps its package list as they do.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
