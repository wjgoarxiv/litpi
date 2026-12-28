// npm runs this before it publishes. Only what stands on the public main branch may leave, so that every published version
// can be found there: no file that is not committed, no commit that is not pushed, no change without a version.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...words) => {
  const { status, stdout, stderr, error } = spawnSync('git', words, { cwd, encoding: 'utf8', timeout: 60000 });
  if (status !== 0) throw new Error(`git ${words[0]}: ${stderr || error?.message}`);
  return stdout.trim();
};
const wrong = [];
if (git('status', '--porcelain') !== '') wrong.push('there are changes that are not committed');
const [main] = git('ls-remote', 'origin', 'refs/heads/main').split('\t');
if (git('rev-parse', 'HEAD') !== main) wrong.push(`this commit is not the main branch of ${git('remote', 'get-url', 'origin')}`);
if (/^## Unreleased$/mu.test(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'))) wrong.push('the changelog still has an Unreleased part');
for (const line of wrong) console.error(`FAIL: ${line}`);
if (wrong.length > 0) process.exit(1);
console.log('publish: this is the public main branch');
