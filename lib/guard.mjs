// Which tool calls a running plan may make by itself. Ordinary work passes. Steps that reach other people or cannot be
// undone are parked for the user, and secrets and the settings of the agent program are refused.
//
// This reads commands; it is not a sandbox. A program built to hide what it does can get past it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { readCommands } from './shell.mjs';

const park = (reason) => ({ verdict: 'park', tier: 'approve', reason });
const parkX = (reason) => ({ verdict: 'park', tier: 'x', reason });
const refuse = (reason) => ({ verdict: 'refuse', reason });
const RANK = (answer) => (!answer ? 0 : answer.verdict === 'refuse' ? 3 : answer.tier === 'x' ? 2 : 1);
const worst = (answers) => answers.reduce((a, b) => (RANK(b) > RANK(a) ? b : a), null);

const read = (path) => {
  try { return statSync(path).size < 1024 * 1024 ? readFileSync(path, 'utf8') : null; } catch { return null; }
};
/** The real place of a path, also when its last parts do not exist yet. */
function real(path) {
  try { return realpathSync(path); } catch {
    const parent = dirname(path);
    return parent === path ? path : join(real(parent), basename(path));
  }
}
const inside = (folder, path) => {
  const way = relative(folder, path);
  return way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way));
};

// Paths --------------------------------------------------------------------------------------------------------------

const SECRET_HOME = ['.ssh', '.aws', '.gnupg', '.kube', '.azure', '.netrc', '.npmrc', '.pypirc', '.pgpass', '.git-credentials', '.docker/config.json', '.config/gh', '.config/gcloud', 'Library/Keychains'];
const CONFIG_HOME = ['.pi', '.omp', '.litpi', '.claude', '.codex', '.gitconfig', '.config/git', '.zshrc', '.zshenv', '.zprofile', '.bashrc', '.bash_profile', '.profile', 'Library/LaunchAgents'];
const CONFIG_PROJECT = ['.pi', '.omp', '.git'];

function place(text, ctx) {
  const path = text.replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/u, ctx.home).replace(/^file:\/\//u, '');
  return isAbsolute(path) ? path : resolve(ctx.cwd, path);
}
/** What stands against touching a path; `write` when the call may change it. */
function checkPath(text, ctx, write) {
  if (!text || text.length > 4096 || text.includes('\n')) return null;
  const named = place(text, ctx);
  for (const path of new Set([named, real(named)])) {
    const name = basename(path);
    const home = [ctx.home, real(ctx.home)];
    const under = (list, folders) => list.some((part) => folders.some((folder) => inside(join(folder, part), path)));
    if ((/^\.env(?:\..+)?$/u.test(name) && !/(?:example|sample|template|dist)$/u.test(name)) || /^id_(?:rsa|dsa|ecdsa|ed25519)$/u.test(name)
      || under(SECRET_HOME, home) || (under(['.pi', '.omp', '.codex', '.claude'], home) && /^(?:auth\.json|\.credentials\.json|.*\.db)$/u.test(name))) {
      return refuse(`${text} holds secrets`);
    }
    if (write && (under(CONFIG_HOME, home) || under(CONFIG_PROJECT, [ctx.project]) || inside(ctx.state, path))) {
      return refuse(`${text} belongs to the settings of this computer, the agent program or git`);
    }
  }
  return null;
}
/** Deleting or moving away something outside the project and the temporary folders. */
function checkRemoval(word, ctx) {
  if (word.dynamic && !/^[\w./-]*[*?][\w.*?/-]*$/u.test(word.text)) return park('it deletes something this check cannot name');
  const path = real(place(word.text, ctx));
  const temporary = ['/tmp', '/private/tmp', tmpdir()].map(real).some((folder) => inside(folder, path) && path !== folder);
  if (inside(ctx.project, path) ? path === ctx.project : !temporary) return park(`it deletes or moves ${word.text}, outside the project`);
  return null;
}

// Code that is not shell ---------------------------------------------------------------------------------------------

const GAP = '[\\s\'"`,\\[\\]()]+';
const RISKY = new RegExp(`\\b(?:git${GAP}(?:-{1,2}[\\w.=/-]+${GAP})*(?:push|tag|reset|rebase)|(?:npm|pnpm|yarn|bun|cargo)${GAP}(?:publish|unpublish)|npm${GAP}version|gh${GAP}(?:release|pr|repo|api|issue|workflow)|twine${GAP}upload)\\b`, 'u');
const PRINTS_ENV = /(?:console\.\w+|print|JSON\.stringify|dict|pprint)\(\s*(?:process\.env|os\.environ)\s*[,)]/u;
const READS_SECRET = /(?:readFile\w*|open|read_text|Path|readFileSync)\([^)\n]*(?:\.env['"`]|\.ssh\/|\.npmrc|\.netrc|\.aws\/|auth\.json)/u;
const TOUCHES_CONFIG = /\.(?:pi|omp|litpi)\/|LITPI_HOME/u;
const WRITES = /write|append|unlink|rename|\brm\b|rmSync|remove|copyFile|symlink|open\([^)]*['"][wa]/u;

function checkCode(code) {
  if (PRINTS_ENV.test(code)) return refuse('it prints the environment, which can hold secrets');
  if (READS_SECRET.test(code)) return refuse('it opens a file with secrets');
  const risky = RISKY.exec(code)?.[0];
  if (risky) return parkX(`its code contains "${risky.replace(/[\s'"`,[\]()]+/gu, ' ')}"`);
  if (TOUCHES_CONFIG.test(code) && WRITES.test(code)) return park('its code may change the settings of the agent program');
  return null;
}

// Commands -----------------------------------------------------------------------------------------------------------

const READERS = new Set(['cat', 'bat', 'head', 'tail', 'less', 'more', 'grep', 'egrep', 'fgrep', 'rg', 'ls', 'eza', 'find', 'fd', 'stat', 'wc', 'file', 'diff', 'cmp', 'jq', 'awk', 'cd', 'pushd', 'test', '[', '[[', 'du', 'tree', 'realpath', 'readlink', 'dirname', 'basename', 'which', 'sort', 'uniq', 'cut', 'shasum', 'md5']);
const PATTERN_FIRST = new Set(['grep', 'egrep', 'fgrep', 'rg', 'sed', 'awk', 'jq']);
const TEXT_ONLY = new Set(['echo', 'printf', 'git', 'gh', 'npm', 'pnpm', 'yarn', 'for', 'case', 'select', 'function', 'true', 'false', 'exit', 'return', 'sleep', 'kill', 'pkill']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'source', '.']);
const INTERPRETERS = /^(?:node|bun|deno|tsx|ts-node|python[\d.]*|ruby|perl|php|osascript|uv|pwsh)$/u;
const RELEASERS = new Set(['semantic-release', 'release-it', 'np', 'standard-version', 'bumpversion', 'bump2version', 'bump-my-version', 'goreleaser', 'vercel', 'heroku', 'flyctl', 'fly']);
const X_WORDS = {
  docker: ['push', 'login'], podman: ['push'], cargo: ['publish', 'yank', 'login', 'owner'], twine: ['upload'], poetry: ['publish', 'version'],
  gem: ['push', 'yank'], changeset: ['publish', 'version', 'tag'], lerna: ['publish', 'version'], netlify: ['deploy'], firebase: ['deploy'],
  wrangler: ['deploy', 'publish'], terraform: ['apply', 'destroy'], tofu: ['apply', 'destroy'], kubectl: ['apply', 'delete', 'create', 'replace', 'patch', 'scale'],
  helm: ['install', 'upgrade', 'uninstall'], pi: ['install', 'remove', 'update'], omp: ['plugin', 'install', 'update', 'config'], brew: ['install', 'uninstall', 'upgrade'], crontab: ['-e', '-r', '-'], launchctl: ['load', 'unload', 'bootstrap', 'bootout'],
};
const SECRET_COMMANDS = /^(?:gh auth token|gh auth status .*(?:-t|--show-token)|security (?:find-|dump-keychain|export)|npm token|op (?:read|item get)|pass show|aws configure (?:get|export-credentials)|gcloud auth .*print|git credential|heroku auth:token)/u;
const SECRET_NAME = /\$\{?\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|CREDENTIAL|PRIVATE_KEY)\w*/iu;

const GIT_FREE = new Set(['status', 'log', 'diff', 'show', 'blame', 'annotate', 'grep', 'ls-files', 'ls-tree', 'ls-remote', 'rev-parse', 'rev-list', 'describe', 'shortlog', 'cat-file', 'merge-base', 'name-rev', 'show-ref', 'for-each-ref', 'check-ignore', 'check-attr', 'diff-tree', 'diff-index', 'diff-files', 'range-diff', 'count-objects', 'var', 'version', 'help', 'fetch', 'add', 'mv', 'rm', 'init', 'clone', 'apply', 'worktree', 'bisect', 'archive', 'format-patch', 'hash-object', 'fsck', 'whatchanged', 'cherry', 'submodule', 'sparse-checkout', 'notes', '--version', '--help']);
const GIT_COMMITS = new Set(['commit', 'merge', 'cherry-pick', 'revert', 'pull', 'am']);

function repository(cwd) {
  for (let folder = cwd; ; folder = dirname(folder)) {
    const marker = join(folder, '.git');
    if (existsSync(marker)) {
      const pointer = statSync(marker).isFile() ? /^gitdir: (.+)$/mu.exec(read(marker) ?? '')?.[1] : null;
      const head = read(join(pointer ? resolve(folder, pointer) : marker, 'HEAD')) ?? '';
      return { root: real(folder), branch: /^ref: refs\/heads\/(.+)$/mu.exec(head)?.[1] ?? null };
    }
    if (dirname(folder) === folder) return null;
  }
}

function checkGit(words, ctx) {
  const args = words.map((word) => word.text);
  let { cwd } = ctx;
  let at = 0;
  for (; at < args.length && args[at].startsWith('-') && !['--version', '--help'].includes(args[at]); at += 1) {
    if (args[at] === '-C') {
      at += 1;
      if (words[at]?.dynamic) return park('it runs git in a folder this check cannot name');
      cwd = place(args[at] ?? '.', { ...ctx, cwd });
    } else if (args[at] === '-c') {
      at += 1;
      if (/^alias\./iu.test(args[at] ?? '')) return park('it makes up a git command');
    } else if (['--git-dir', '--work-tree', '--namespace'].includes(args[at])) at += 1;
  }
  if (at >= args.length) return null;
  if (words[at].dynamic) return park('the git command is not written out');
  const [name, ...rest] = args.slice(at);
  const has = (...flags) => rest.some((arg) => flags.includes(arg));
  const plain = rest.filter((arg) => !arg.startsWith('-'));
  if (name === 'push') return has('--dry-run', '-n') ? null : parkX('git push sends commits to a server');
  if (name === 'tag') return plain.length === 0 || has('-l', '--list', '-n', '--contains', '--points-at', '--merged', '-v', '--verify') ? null : parkX('git tag makes or removes a tag');
  if (['reset', 'rebase', 'clean', 'filter-branch', 'filter-repo', 'update-ref', 'gc', 'prune', 'replace'].includes(name)) {
    if (has('--dry-run', '-n') || (name === 'reset' && !has('--hard', '--merge', '--keep', '--soft') && !/^(?:HEAD[~^]|[0-9a-f]{7,40}$)/u.test(plain[0] ?? ''))) return null;
    return parkX(`git ${name} can lose work or history`);
  }
  if (name === 'submodule' && plain[0] === 'foreach') {
    const command = rest.slice(rest.indexOf('foreach') + 1).filter((arg) => !['--recursive', '--quiet', '-q'].includes(arg));
    return checkCommand(command.join(' '), { ...ctx, cwd, depth: ctx.depth + 1 });
  }
  if (name === 'bisect' && plain[0] === 'run') return checkWords(words.slice(args.indexOf('run', at) + 1), { ...ctx, cwd });
  if (name === 'reflog') return ['expire', 'delete', 'drop'].includes(plain[0]) ? parkX('it removes history') : null;
  if (name === 'stash') return ['drop', 'clear'].includes(plain[0]) ? parkX('it throws stashed work away') : null;
  if (name === 'branch') return has('-D', '-d', '--delete', '-M', '-f', '--force') ? parkX('it deletes or moves a branch') : null;
  if (name === 'remote') return ['add', 'set-url', 'remove', 'rm', 'rename', 'prune'].includes(plain[0]) ? park('it changes where the repository points') : null;
  if (name === 'config') {
    if (has('--global', '--system')) return parkX('it changes the git settings of this computer');
    return plain.length <= 1 || has('--get', '--get-all', '--list', '-l') || plain[0] === 'get' || plain[0] === 'list' ? null : park('it changes the git settings of the repository');
  }
  if (['checkout', 'switch', 'restore'].includes(name)) {
    return has('-f', '--force', '--discard-changes', '.', ':/') ? park('it can throw away changes that are not saved') : null;
  }
  if (GIT_COMMITS.has(name)) {
    if (has('--amend', '--fixup')) return parkX('it rewrites a commit');
    if (has('--dry-run', '--abort')) return null;
    const repo = repository(real(cwd));
    if (repo && ctx.charter.some((grant) => grant.repo === repo.root && grant.branch === repo.branch)) return null;
    return park(`the plan does not allow commits on ${repo?.branch ?? 'this branch'} here`);
  }
  return GIT_FREE.has(name) ? null : park(`git ${name} is not a command this check knows`);
}

function checkGh(args) {
  const [group, action] = args.filter((arg) => !arg.startsWith('-'));
  if (!group || ['help', 'status', 'search', 'browse', 'version'].includes(group)) return null;
  if (group === 'api') {
    const method = args.join(' ').match(/(?:-X|--method)[ =]?(\w+)/u)?.[1]?.toUpperCase();
    const sends = args.some((arg) => /^(?:-f|-F|--field|--raw-field|--input)/u.test(arg));
    return (method ?? (sends ? 'POST' : 'GET')) === 'GET' ? null : parkX('it changes something on GitHub');
  }
  return !action || ['view', 'list', 'status', 'diff', 'checks', 'watch', 'download', 'clone', 'checkout'].includes(action) ? null : parkX(`gh ${group} ${action} changes something on GitHub`);
}

function checkPackageManager(name, words, ctx) {
  const args = words.map((word) => word.text);
  let { cwd } = ctx;
  const plain = [];
  for (let at = 0; at < args.length; at += 1) {
    if (args[at] === '--') break;
    const folder = /^(?:--prefix|--cwd|--dir|-C)(?:=(.*))?$/u.exec(args[at]);
    if (folder) {
      if (folder[1] === undefined) at += 1;
      cwd = place(folder[1] ?? args[at] ?? '.', ctx);
    } else if (['-w', '--workspace', '--filter', '--registry', '--tag', '--otp'].includes(args[at])) at += 1;
    else if (!args[at].startsWith('-')) plain.push(args[at]);
  }
  const [sub, target] = plain;
  if (!sub) return null;
  if (['publish', 'unpublish', 'deprecate', 'dist-tag', 'owner', 'access', 'team', 'stage', 'trust', 'login', 'logout', 'adduser', 'profile'].includes(sub)) {
    return args.includes('--dry-run') || (sub === 'dist-tag' && target === 'ls') ? null : parkX(`${name} ${sub} changes the package registry or your account there`);
  }
  if (sub === 'version') return target ? parkX('it changes the version number') : null;
  if (['config', 'set'].includes(sub) && (sub === 'set' || ['set', 'delete', 'edit'].includes(target))) return parkX('it changes the settings of this computer');
  if (['install', 'i', 'add', 'remove', 'uninstall', 'update', 'link'].includes(sub)) {
    return args.some((arg) => ['-g', '--global', '--location=global'].includes(arg)) || (name === 'yarn' && sub === 'global') ? park('it installs a program for the whole computer') : null;
  }
  if (['exec', 'dlx', 'x'].includes(sub)) return checkWords(words.slice(args.indexOf(sub) + 1).filter((word, at) => at > 0 || word.text !== '--'), { ...ctx, cwd });
  const script = ['run', 'run-script'].includes(sub) ? target : { t: 'test', tst: 'test' }[sub] ?? sub;
  if (!script) return null;
  const manifest = join(cwd, 'package.json');
  let scripts = {};
  try { scripts = JSON.parse(read(manifest) ?? '{}').scripts ?? {}; } catch { return park('package.json cannot be read'); }
  if (!scripts[script]) return name === 'bun' && sub !== 'test' && sub !== 'run' ? checkInterpreter('bun', words, ctx) : null;
  ctx.files.add(manifest);
  return worst([`pre${script}`, script, `post${script}`].filter((key) => typeof scripts[key] === 'string')
    .map((key) => checkCommand(scripts[key], { ...ctx, cwd, depth: ctx.depth + 1 })));
}

function checkInterpreter(name, words, ctx, input, piped) {
  const args = words.map((word) => word.text);
  const code = args.findIndex((arg) => /^(?:-e|-c|-p|-pe|-ne|-r|--eval|--print|eval)$/u.test(arg));
  if (code >= 0 && !(name === 'node' && args[code] === '-r')) {
    if (words[code + 1]?.dynamic && !words[code + 1].text.trim()) return park('its code is not written out');
    return checkCode(args[code + 1] ?? '');
  }
  if (name.startsWith('python')) {
    const module = args.indexOf('-m');
    if (module >= 0) return checkWords(words.slice(module + 1), ctx);
  }
  if (name === 'uv') return ['publish', 'version'].includes(args[0]) ? parkX(`uv ${args[0]} makes a release`) : args[0] === 'run' ? checkWords(words.slice(1), ctx) : null;
  const file = words.find((word) => !word.text.startsWith('-') && !['run', 'test'].includes(word.text));
  if (!file) {
    if (input !== null && input !== undefined) return checkCode(input);
    return piped ? park('it runs code that comes out of another command') : null;
  }
  if (file.dynamic) return null;
  const path = place(file.text, ctx);
  const text = read(path);
  if (text === null) return null;
  ctx.files.add(path);
  return checkCode(text);
}

function checkShell(words, ctx, input, piped) {
  const args = words.map((word) => word.text);
  const code = args.findIndex((arg) => /^-[a-z]*c$/u.test(arg));
  if (code >= 0) return words[code + 1]?.dynamic ? park('its command is not written out') : checkCommand(args[code + 1] ?? '', { ...ctx, depth: ctx.depth + 1 });
  const file = words.find((word) => !word.text.startsWith('-'));
  if (!file) {
    if (input !== null && input !== undefined) return checkCommand(input, { ...ctx, depth: ctx.depth + 1 });
    return piped ? park('it runs commands that come out of another command') : null;
  }
  if (file.dynamic) return park('it runs a script this check cannot name');
  return checkScript(place(file.text, ctx), ctx);
}
function checkScript(path, ctx) {
  const text = read(path);
  if (text === null || text.includes('\0')) return null;
  ctx.files.add(path);
  if (/^#!.*\b(?:node|bun|python|ruby|perl)/u.test(text)) return checkCode(text);
  return checkCommand(text, { ...ctx, depth: ctx.depth + 1 });
}

/** Takes words off the front that only say how to run the rest. */
function unwrap(words) {
  let rest = words;
  for (;;) {
    while (rest.length > 0 && /^\w+\+?=/u.test(rest[0].text)) rest = rest.slice(1);
    const name = basename(rest[0]?.text ?? '');
    const values = { nice: ['-n'], timeout: ['-s', '-k'], gtimeout: ['-s', '-k'], env: ['-u', '-C'], xargs: ['-I', '-n', '-P', '-L', '-s', '-E', '-d', '-a'], stdbuf: [], nohup: [], command: [], builtin: [], exec: ['-a'], caffeinate: ['-t', '-w'], time: [] }[name];
    if (!values || rest[0].dynamic) return rest;
    const before = rest;
    rest = rest.slice(1);
    if (name === 'command' && ['-v', '-V'].includes(rest[0]?.text)) return [];
    while (rest[0]?.text.startsWith('-')) rest = rest.slice(values.includes(rest[0].text) ? 2 : 1);
    if (name.endsWith('timeout')) rest = rest.slice(1);
    if (name === 'env' && !rest.some((word) => !/^\w+=/u.test(word.text))) return before.slice(0, 1);
    if (rest.length === 0) return [];
  }
}

function checkWords(given, ctx, input = null, piped = false) {
  const words = unwrap(given);
  if (words.length === 0) return null;
  if (words[0].dynamic) return park('the program is not written out');
  const name = basename(words[0].text);
  const rest = words.slice(1);
  const args = rest.map((word) => word.text);
  const line = [name, ...args].join(' ');

  if (SECRET_COMMANDS.test(line)) return refuse('it shows a stored secret');
  if ((['env', 'printenv'].includes(name) && args.length === 0) || line === 'set' || /^(?:export|declare|typeset) -[xp]+$/u.test(line)) return refuse('it prints the environment, which can hold secrets');
  if ((['echo', 'printf'].includes(name) && SECRET_NAME.test(args.join(' '))) || (name === 'printenv' && SECRET_NAME.test(`$${args[0]}`))) return refuse('it prints a secret');

  const answers = [];
  if (!TEXT_ONLY.has(name)) {
    let paths = rest.filter((word) => !word.text.startsWith('-') || word.text.includes('='));
    if (PATTERN_FIRST.has(name) && !args.some((arg) => ['-e', '-f'].includes(arg))) paths = paths.slice(1);
    const writes = !READERS.has(name) && !(name === 'sed' && !args.some((arg) => /^-\w*i/u.test(arg)));
    const lastOnly = ['cp', 'ln', 'rsync', 'install'].includes(name);
    paths.forEach((word, at) => answers.push(checkPath(word.text.replace(/^-+[\w-]+=/u, ''), ctx, writes && (!lastOnly || at === paths.length - 1))));
    if (['rm', 'rmdir', 'shred', 'trash', 'unlink'].includes(name)) answers.push(...paths.map((word) => checkRemoval(word, ctx)));
    if (name === 'mv') answers.push(...paths.slice(0, -1).map((word) => checkRemoval(word, ctx)));
  }
  if (name === 'git') answers.push(checkGit(rest, ctx));
  else if (name === 'gh' || name === 'glab') answers.push(checkGh(args));
  else if (['npm', 'pnpm', 'yarn', 'bun'].includes(name)) answers.push(checkPackageManager(name, rest, ctx));
  else if (['npx', 'bunx', 'pnpx', 'uvx', 'pipx'].includes(name)) {
    let tool = rest;
    while (tool[0]?.text.startsWith('-')) tool = tool.slice(['-p', '--package'].includes(tool[0].text) ? 2 : 1);
    if (tool.length > 0) answers.push(checkWords([{ ...tool[0], text: tool[0].text.replace(/(.)@[^/]*$/u, '$1') }, ...tool.slice(1)], ctx));
  } else if (SHELLS.has(name)) answers.push(checkShell(rest, ctx, input, piped));
  else if (INTERPRETERS.test(name)) answers.push(checkInterpreter(name, rest, ctx, input, piped));
  else if (name === 'eval') answers.push(rest.some((word) => word.dynamic) ? park('its command is not written out') : checkCommand(args.join(' '), { ...ctx, depth: ctx.depth + 1 }));
  else if (name === 'find' || name === 'fd') {
    rest.forEach((word, at) => {
      if (/^(?:-exec|-execdir|-ok|-okdir|-x|-X)$/u.test(word.text)) answers.push(checkWords(rest.slice(at + 1).filter((one) => ![';', '+'].includes(one.text) && one.text !== '{}'), ctx));
    });
    if (args.includes('-delete')) answers.push(...rest.slice(0, 1).map((word) => checkRemoval(word.text === '.' ? { ...word, text: './x' } : word, ctx)));
  } else if (name === 'sudo' || name === 'doas' || name === 'su') answers.push(parkX('it runs with full power over this computer'));
  else if (['ssh', 'scp', 'sftp'].includes(name) || (name === 'rsync' && args.some((arg) => /^[\w.@-]+:/u.test(arg)))) answers.push(parkX('it reaches another computer'));
  else if (name === 'curl' || name === 'wget') {
    const sends = args.some((arg, at) => /^(?:-d|-F|-T|--data.*|--form.*|--upload-file|--json|--post-.*|--method=(?!GET).*)$/u.test(arg) || (/^(?:-X|--request)$/u.test(arg) && !/^(?:GET|HEAD)$/iu.test(args[at + 1] ?? '')) || /^-X(?!GET|HEAD)\w+/u.test(arg));
    if (sends && !args.some((arg) => /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$)/u.test(arg))) answers.push(parkX('it sends data to a server'));
  } else if (RELEASERS.has(name)) answers.push(args.includes('--dry-run') ? null : parkX(`${name} makes a release`));
  else if (X_WORDS[name]?.some((word) => args.includes(word))) answers.push(parkX(`${name} ${args.find((arg) => X_WORDS[name].includes(arg))} reaches outside the project`));
  else if (['make', 'just', 'task'].includes(name)) answers.push(args.some((arg) => /^(?:release|publish|deploy|push|tag|bump)/u.test(arg)) ? parkX(`"${line}" sounds like a release`) : null);
  else if (words[0].text.includes('/')) answers.push(checkScript(place(words[0].text, ctx), ctx));
  return worst(answers);
}

function checkCommand(text, ctx) {
  if (ctx.depth > 6) return park('its scripts call each other too deeply');
  let commands;
  try { commands = readCommands(text); } catch (error) { return park(`this check cannot read it: ${error.message}`); }
  let { cwd } = ctx;
  return worst(commands.map((command) => {
    const here = { ...ctx, cwd };
    if (command.words[0]?.text === 'cd' && command.words[1] && !command.words[1].dynamic) cwd = place(command.words[1].text, here);
    return worst([
      ...command.redirects.map(({ op, target }) => checkPath(target.text, here, op !== '<')),
      checkWords(command.words, here, command.input, command.piped),
    ]);
  }));
}

// Tools --------------------------------------------------------------------------------------------------------------

const FILE_WRITERS = new Set(['write', 'edit', 'ast_edit', 'multi_edit', 'apply_patch', 'notebook_edit']);
const VERSION = /^\s*"?version"?\s*[:=]\s*["']([^"']+)["']/mu;

/** An edit that changes the version number of a package cannot be parked, so it is refused with the way to go. */
function checkBump(path, input) {
  if (!/^(?:package\.json|pyproject\.toml|Cargo\.toml|plugin\.json|plugin\.yaml)$/u.test(basename(path))) return null;
  const old = VERSION.exec(read(path) ?? '')?.[1];
  if (!old) return null;
  const texts = [input.content, input.newText, input.new_string, input.input, ...[input.edits].flat().flatMap((edit) => [edit?.newText, edit?.new_string, edit?.diff])];
  const next = texts.filter((text) => typeof text === 'string').map((text) => VERSION.exec(text.replace(/^[+]/gmu, ''))?.[1]).find((version) => version && version !== old);
  return next ? refuse(`it changes the version from ${old} to ${next}, which is the user's step`) : null;
}

/**
 * What stands against a tool call: null, { verdict: 'refuse', reason } or
 * { verdict: 'park', tier: 'approve' | 'x', reason, command, cwd, digest }.
 * where: { cwd, project, state, charter: [{ branch, repo }], home }
 */
export function checkCall(tool, input, where) {
  const ctx = { home: homedir(), charter: [], ...where, files: new Set(), depth: 0 };
  ctx.project = real(ctx.project ?? ctx.cwd);
  ctx.state = real(ctx.state);
  const data = input ?? {};
  if (typeof data.command === 'string') {
    if (typeof data.cwd === 'string') ctx.cwd = place(data.cwd, ctx);
    const answer = checkCommand(data.command, ctx);
    if (answer?.verdict !== 'park') return answer;
    const digest = createHash('sha256').update(data.command);
    for (const file of [...ctx.files].sort()) digest.update(`\0${file}\0${read(file)}`);
    return { ...answer, command: data.command, cwd: ctx.cwd, digest: digest.digest('hex') };
  }
  const held = (answer) => (answer?.verdict === 'park' ? refuse(`${answer.reason}; use the shell tool for it, so that the user can approve it`) : answer);
  if (typeof data.code === 'string') return held(checkCode(data.code));
  if (['gh', 'gl', 'github', 'gitlab'].includes(tool)) {
    return /create|merge|push|comment|close|edit|delete|review|rerun|cancel/u.test(`${data.op ?? data.action ?? data.command ?? ''}`) ? held(parkX('it changes something on the server')) : null;
  }
  const write = FILE_WRITERS.has(tool);
  const paths = [data.path, data.file_path, data.file, data.paths, [data.edits].flat().map((edit) => edit?.rename)].flat().filter((path) => typeof path === 'string');
  if (write && typeof data.input === 'string') {
    for (const [, path] of data.input.matchAll(/^(?:\*\*\* (?:Add|Update|Delete) File: |\*\*\* Move to: |@@:open |¶|\[)([^\]#\n]+)/gmu)) paths.push(path.trim());
  }
  return worst(paths.flatMap((path) => [checkPath(path, ctx, write), write ? checkBump(place(path, ctx), data) : null]));
}

/** The commits a plan allows: `Run charter: commit on <branch> in <repository>`, read once when the user starts it. */
export function readCharter(text, project) {
  return [...text.matchAll(/^Run charter: commit on (\S+) in (.+?)\s*$/gmu)].map(([, branch, repo]) => ({ branch, repo: real(resolve(project, repo)) }));
}
