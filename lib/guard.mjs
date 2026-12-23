// Which tool calls a running plan may make by itself. Ordinary work passes. Steps that reach other people or cannot be
// undone are parked for the user, and secrets and the settings of the agent program are refused.
//
// This reads commands; it is not a sandbox. A program built to hide what it does can get past it.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { plainLines } from './plan.mjs';
import { readCommands } from './shell.mjs';

const park = (reason) => ({ verdict: 'park', tier: 'approve', reason });
const parkX = (reason) => ({ verdict: 'park', tier: 'x', reason });
const refuse = (reason) => ({ verdict: 'refuse', reason });
const RANK = (answer) => (!answer ? 0 : answer.verdict === 'refuse' ? 3 : answer.tier === 'x' ? 2 : 1);
const worst = (answers) => answers.reduce((a, b) => (RANK(b) > RANK(a) ? b : a), null);

const read = (path) => {
  try {
    const info = statSync(path);
    if (!info.isFile()) return info.isDirectory() ? null : ''; // to read a terminal or a pipe would wait for ever
    return info.size < 1024 * 1024 ? readFileSync(path, 'utf8') : null;
  } catch { return null; }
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

const FROM_HOME = /^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/u;
const rooted = (text) => isAbsolute(text) || FROM_HOME.test(text);
function place(text, ctx) {
  const path = text.replace(FROM_HOME, ctx.home).replace(/^file:\/\//u, '');
  return isAbsolute(path) ? path : resolve(ctx.cwd, path);
}
const SECRET_NAMES = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', 'auth.json', '.netrc', '.npmrc', '.pypirc', '.git-credentials'];
/** The secret names that a shell pattern such as `.env*` or `.{env,x}` could stand for. */
function couldName(pattern) {
  // A pattern that starts with a wildcard skips the hidden files, and `*` alone is ordinary work.
  const names = /^[*?[]/u.test(pattern) ? ['auth.json'] : SECRET_NAMES;
  try {
    const source = pattern.replace(/[.+^$()|\\]/gu, '\\$&').replace(/\*+/gu, '.*').replace(/\?/gu, '.').replace(/\[!/gu, '[^')
      .replace(/\{([^{}]*)\}/gu, (_all, parts) => `(?:${parts.replace(/,/gu, '|')})`);
    const whole = new RegExp(`^(?:${source})$`);
    return names.filter((name) => whole.test(name));
  } catch { return []; }
}
/** What stands against touching a path; `write` when the call may change it. */
function checkPath(text, ctx, write) {
  if (!text || text.length > 4096 || text.includes('\n')) return null;
  const last = basename(text);
  if (/[*?[{]/u.test(last)) {
    const folder = text.slice(0, text.lastIndexOf(last));
    for (const name of couldName(last)) {
      if (name.startsWith('id_') && !last.includes('id_') && !existsSync(place(folder + name, ctx))) continue; // `i*` is ordinary
      if (checkPath(folder + name, ctx, false)) return refuse(`${text} can stand for a file with secrets`);
    }
  }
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
  const [, variable] = /^\$\{?(\w+)\}?(?:\/(?!.*\.\.)[\w.*?/-]*)?$/u.exec(word.text) ?? [];
  if (variable && ctx.temps.has(variable)) return null; // it holds what mktemp made
  if (word.text.includes('{}') || (ctx.lost && !rooted(word.text))) return park('it deletes something this check cannot name');
  if (word.dynamic &&!/^[\w./-]*[*?][\w.*?/-]*$/u.test(word.text)) return park('it deletes something this check cannot name');
  const path = real(place(word.text, ctx));
  const temporary = ['/tmp', '/private/tmp', tmpdir()].map(real).some((folder) => inside(folder, path) && path !== folder);
  if (inside(ctx.project, path) ? path === ctx.project : !temporary) return park(`it deletes or moves ${word.text}, outside the project`);
  return null;
}

// Files that a command runs ------------------------------------------------------------------------------------------

/** Where a file is now that an earlier part of the command copies: the path itself, or undefined for something downloaded. */
function sourceOf(path, ctx, until = ctx.copies.length, left = { steps: 500 }) {
  const key = real(path);
  if (ctx.written.has(key)) return path;
  left.steps -= 1;
  if (left.steps < 0) return undefined; // too many copies of copies to follow
  let guess; // where the file would come from, when no copy brings it
  for (let at = until - 1; at >= 0; at -= 1) {
    const [to, source] = ctx.copies[at];
    if (!inside(to, key)) continue;
    if (source === null) return existsSync(path) ? path : undefined; // a folder that is here already stays as it is
    const from = sourceOf(join(source, relative(to, key)), ctx, at, left);
    if (from === undefined || existsSync(from) || ctx.written.has(real(from))) return from;
    if (!guess || !existsSync(dirname(guess))) guess = from; // an earlier copy may still bring it
  }
  return existsSync(path) ? path : guess ?? path;
}
/** Notes a folder that a command fills from another one, or, with null, from a place this check cannot see. */
function noteCopy(to, source, ctx) {
  if (!ctx.lost || rooted(to)) ctx.copies.push([real(place(to, ctx)), source]);
}
/** What a file will hold when it runs: null without a file, undefined when this check cannot tell. */
function textOf(path, ctx) {
  const from = sourceOf(path, ctx);
  if (from === undefined) return undefined;
  const key = real(from);
  return ctx.written.has(key) ? ctx.written.get(key) : read(from);
}
const UNKNOWN_TEXT = 'it runs a file that the same command makes, and this check cannot tell what will be in it';
/** What `printf` prints; it starts its format again while values are left. */
function printf([format = '', ...values]) {
  const wanted = format.replaceAll('%%', ''); // `%%` prints one percent sign and takes no value
  if (/%(?![sb])/u.test(wanted)) return undefined;
  const lines = (text) => text.replace(/\\n/gu, '\n');
  let text = '';
  do text += lines(format).replace(/%([sb%])/gu, (_all, kind) => (kind === '%' ? '%' : kind === 'b' ? lines(values.shift() ?? '') : values.shift() ?? ''));
  while (values.length > 0 && wanted.includes('%'));
  return text;
}
/** Keeps what a command writes into files, for the commands after it. */
function rememberFiles({ words, redirects, input, or }, before, ctx) {
  const [program, ...rest] = unwrap(words);
  const name = basename(program?.text ?? '');
  const plain = rest.filter((word) => !word.text.startsWith('-'));
  const put = (target, text, more) => {
    if (target.dynamic || target.text.startsWith('/dev/') || (ctx.lost && !rooted(target.text))) return;
    const path = place(target.text, ctx);
    const old = more || or ? textOf(path, ctx) : ''; // after `||` the file may also stay as it is
    ctx.written.set(real(path), text === undefined || old === undefined ? undefined : `${old ?? ''}${or ? '\n' : ''}${text}\n`);
  };
  let printed;
  if (name === 'cat' && plain.length === 0 && input !== null) printed = input;
  else if (['echo', 'printf'].includes(name) && !rest.some((word) => word.dynamic)) {
    const texts = rest.map((word) => word.text).filter((text, at) => at > 0 || !(name === 'echo' ? /^-[neE]+$/u : /^--$/u).test(text));
    printed = name === 'printf' ? printf(texts) : texts.join(' ').replace(/\\n/gu, '\n');
  }
  for (const { op, target } of redirects) if (op.includes('>')) put(target, printed, op.includes('>>'));
  if (name === 'tee') {
    const piped = before && basename(before.words[0]?.text ?? '') === 'cat' && before.words.length === 1 ? before.input : null;
    for (const word of plain) put(word, input ?? piped ?? undefined, rest.some(({ text }) => ['-a', '--append'].includes(text)));
  }
  if (name === 'curl' || name === 'wget') {
    const letter = name === 'curl' ? 'o' : 'O';
    const flag = new RegExp(`^(?:-[a-zA-Z#]*${letter}|--output|--output-document)$`, 'u');
    const joined = new RegExp(`^(?:-[a-zA-Z#]*?${letter}|--output=|--output-document=)([^=].*)$`, 'su');
    const folder = rest.find((_word, at) => /^(?:-P|--directory-prefix|--output-dir)$/u.test(rest[at - 1]?.text ?? ''))?.text ?? '';
    const file = (text) => put({ text: rooted(text) ? text : join(folder, text), dynamic: false }, undefined);
    const targets = rest.map(({ text }, at) => (flag.test(text) ? rest[at + 1]?.text : joined.exec(text)?.[1])).filter(Boolean);
    targets.forEach(file);
    // Without a name for it, the file is called what the address ends in.
    if (name === 'wget' ? targets.length === 0 : rest.some(({ text }) => /^(?:-[a-zA-Z#]*O[a-zA-Z#]*|--remote-name(?:-all)?)$/u.test(text))) {
      for (const { text } of plain) file(basename(text.replace(/[?#].*$/su, '')));
    }
  }
  if (['cp', 'mv', 'ln', 'install', 'rsync'].includes(name) && plain.length > 1) {
    const target = plain.at(-1);
    const isFolder = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };
    for (const from of plain.slice(0, -1)) {
      const source = place(from.text, ctx);
      const origin = sourceOf(source, ctx);
      const whole = !from.dynamic && (origin === undefined || isFolder(origin)); // what a download holds may be either, and stays unknown
      const folder = plain.length > 2 || target.text.endsWith('/') || isFolder(place(target.text, ctx)) || (name === 'rsync' && whole);
      const within = join(target.text, basename(from.text));
      const paths = [folder && !(name === 'rsync' && from.text.endsWith('/')) ? within : target.text];
      if (!folder && !existsSync(place(target.text, ctx))) paths.push(within); // an earlier part may make this folder
      if (whole) {
        if (!target.dynamic) for (const path of paths) noteCopy(path, source, ctx);
        continue;
      }
      const text = from.dynamic ? undefined : textOf(source, ctx) ?? undefined;
      // A program that is not text is nothing this check can read, before or after the copy.
      if (text !== undefined || from.dynamic || ctx.written.has(real(source))) for (const path of paths) put({ ...target, text: path }, text);
    }
  }
}

/** The files of the project that a script brings in. */
function importsOf(path, ctx) {
  const text = textOf(path, ctx) ?? '';
  const first = (base, ends) => ends.map((end) => base + end).find((one) => typeof textOf(one, ctx) === 'string');
  if (/\.py$/u.test(path)) {
    return [...text.matchAll(/^\s*(?:from\s+(\.*)([\w.]*)\s+import\s+\(?([\w, ]*)|import\s+([\w., ]+))/gmu)].flatMap(([, dots, from, names, plain]) => {
      let folder = dirname(path);
      for (let up = 1; up < (dots?.length ?? 0); up += 1) folder = dirname(folder);
      const modules = plain ? plain.split(',').map((one) => one.trim().split(/\s/u)[0]) : [from, ...names.split(',').map((one) => [from, one.trim().split(/\s/u)[0]].filter(Boolean).join('.'))];
      return modules.filter(Boolean).map((one) => first(join(folder, one.replaceAll('.', '/')), ['.py', '/__init__.py']));
    }).filter(Boolean);
  }
  if (!/\.[cm]?[jt]sx?$/u.test(path)) return [];
  return [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)['"](\.{1,2}\/[^'"\n]+)['"]/gu)]
    .map(([, name]) => resolve(dirname(path), name))
    .map((base) => first(base, ['', '.js', '.mjs', '.cjs', '.ts', '/index.js', '/index.ts']) ?? first(base.replace(/\.([cm]?)js(x?)$/u, '.$1ts$2'), [''])) // TypeScript is imported as `.js`
    .filter(Boolean);
}
/** Adds every file that the files of a set bring in. */
function withImports(files, ctx) {
  for (const file of files) { // files found here are looked at too
    if (files.size > 500) break;
    for (const one of importsOf(file, ctx)) files.add(one);
  }
  return files;
}
const STARTS_PROGRAMS = /child_process|execa|\bzx\b|Bun\.(?:spawn|\$)|subprocess|os\.system/u;
/** A script that is not shell, and those of its imports that start a program or hand a command to one that does. */
function checkCodeFile(path, text, ctx) {
  ctx.files.add(path);
  const others = [...withImports(new Set([path]), ctx)].slice(1).map((file) => textOf(file, ctx) ?? '');
  const starts = [text, ...others].some((one) => STARTS_PROGRAMS.test(one));
  return worst([text, ...others.filter((one) => STARTS_PROGRAMS.test(one) || (starts && HANDS_RISKY.test(one)))].map((one) => checkCode(one, ctx)));
}

// Code that is not shell ---------------------------------------------------------------------------------------------

const GAP = '[\\s\'"`,\\[\\]()]+';
const GIT = `git${GAP}(?:(?:-[Cc]${GAP}[\\w.$/{}=~-]+|-{1,2}[\\w.=/-]+)${GAP})*`;
const COMMITS = new RegExp(`\\b${GIT}(?:commit|merge|cherry-pick|revert|pull|am)\\b`, 'u');
const RISKY = new RegExp(`\\b(?:${GIT}(?:push|tag|reset|rebase)|(?:npm|pnpm|yarn|bun|cargo)${GAP}(?:publish|unpublish)|npm${GAP}version|gh${GAP}(?:release|pr|repo|api|issue|workflow)|twine${GAP}upload)\\b`, 'u');
const HANDS_RISKY = new RegExp(`[([]\\s*['"\`]${RISKY.source}`, 'u'); // `sh('git push')`, and not a text that talks about it
const PRINTS_ENV =/(?:console\.\w+|print|JSON\.stringify|dict|pprint)\(\s*(?:process\.env|os\.environ)\s*[,)]/u;
const SECRET_IN_ENV = /(?:process\.env|os\.environ|os\.getenv)[^\n;]{0,12}?\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|CREDENTIAL|PRIVATE_KEY)/iu;
const PRINTS_SECRET = new RegExp(`(?:console\\.\\w+|print|JSON\\.stringify|stdout\\.write)\\([^\\n;]*?${SECRET_IN_ENV.source}`, 'iu');
const READS_SECRET = /(?:readFile\w*|open|read_text|Path|readFileSync)\([^)\n]*(?:\.env(?:\.(?!example|sample|template|dist)[\w.-]+)?['"`]|\.ssh\/|\.npmrc|\.netrc|\.aws\/|auth\.json)/u;
const DELETES = /\b(?:rmtree|rmSync|rmdirSync|unlinkSync|removedirs|fs\.rm|fs\.unlink|promises\.rm|os\.remove|os\.unlink|os\.rmdir)\(\s*(?:(['"`])([^'"`\n]*)\1)?/gu;
const TOUCHES_CONFIG = /\.(?:pi|omp|litpi)\/|LITPI_HOME/u;
const WRITES = /write|append|unlink|rename|\brm\b|rmSync|remove|copyFile|symlink|open\([^)]*['"][wa]/u;

/** `inline` is code written into the call itself, which is read more strictly than a file; `prints` is `node -p`. */
function checkCode(code, ctx, { inline = false, prints = false } = {}) {
  if (PRINTS_ENV.test(code) || (prints && /^\s*process\.env\s*;?\s*$/u.test(code))) return refuse('it prints the environment, which can hold secrets');
  if (inline && (PRINTS_SECRET.test(code) || (prints && SECRET_IN_ENV.test(code)))) return refuse('it prints a secret');
  if (READS_SECRET.test(code)) return refuse('it opens a file with secrets');
  const risky = RISKY.exec(code)?.[0];
  const plain = (text) => text.replace(/[\s'"`,[\]()]+/gu, ' ');
  if (risky) return parkX(`its code contains "${plain(risky)}"`);
  if (inline) {
    const commits = COMMITS.exec(code)?.[0];
    if (commits) return park(`its code contains "${plain(commits)}"`);
    const removals = [...code.matchAll(DELETES)].map(([, , path]) => (path === undefined ? park('its code deletes something this check cannot name') : checkRemoval({ text: path, dynamic: path.includes('$') }, ctx)));
    const answer = worst(removals);
    if (answer) return answer;
  }
  if (TOUCHES_CONFIG.test(code) && WRITES.test(code)) return park('its code may change the settings of the agent program');
  return null;
}

// Commands -----------------------------------------------------------------------------------------------------------

const READERS = new Set(['cat', 'bat', 'head', 'tail', 'less', 'more', 'grep', 'egrep', 'fgrep', 'rg', 'ls', 'eza', 'find', 'fd', 'stat', 'wc', 'file', 'diff', 'cmp', 'jq', 'awk', 'cd', 'pushd', 'test', '[', '[[', 'du', 'tree', 'realpath', 'readlink', 'dirname', 'basename', 'which', 'sort', 'uniq', 'cut', 'shasum', 'md5']);
const PATTERN_FIRST = new Set(['grep', 'egrep', 'fgrep', 'rg', 'sed', 'awk', 'jq']);
const TEXT_ONLY = new Set(['echo', 'printf', 'git', 'gh', 'npm', 'pnpm', 'yarn', 'for', 'case', 'select', 'function', 'true', 'false', 'exit', 'return', 'sleep', 'kill', 'pkill']);
// These see the name of a file and never what is in it.
const NAMES_ONLY = new Set(['ls', 'eza', 'tree', 'test', '[', '[[', 'stat', 'du', 'realpath', 'readlink', 'dirname', 'basename', 'which', 'cd', 'pushd', 'find', 'fd']);
const REMOVERS = new Set(['rm', 'rmdir', 'shred', 'trash', 'unlink']);
const AGENTS = new Set(['pi', 'omp', 'pi-coding-agent']);
const TYPISTS = new Set(['tmux', 'screen', 'herdr', 'expect']); // they can type into another terminal
const ANSWERS = /\blit\s+(?:approve|deny|skip-row|cancel)\b/iu;
// Flags of an interpreter or a shell whose value is the next word.
const TAKES_VALUE = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '--env-file', '--env-file-if-exists', '--conditions', '--test-reporter', '--test-reporter-destination', '--test-name-pattern', '--preload', '-o', '+o', '-O', '+O', '--rcfile', '--init-file']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'source', '.']);
const INTERPRETERS = /^(?:node|bun|deno|tsx|ts-node|python[\d.]*|ruby|perl|php|osascript|uv|pwsh)$/u;
const RELEASERS = new Set(['semantic-release', 'release-it', 'np', 'standard-version', 'bumpversion', 'bump2version', 'bump-my-version', 'goreleaser', 'vercel', 'heroku', 'flyctl', 'fly', 'gh-pages']);
const X_WORDS = {
  docker: ['push', 'login', '--push'], podman: ['push'], hatch: ['publish', 'version'], flit: ['publish'], pdm: ['publish'], maturin: ['publish', 'upload'], mvn: ['deploy'], gradle: ['publish'], gradlew: ['publish'], cargo: ['publish', 'yank', 'login', 'owner'], twine: ['upload'], poetry: ['publish', 'version'],
  gem: ['push', 'yank'], vsce: ['publish', 'unpublish'], ovsx: ['publish'],changeset: ['publish', 'version', 'tag'], lerna: ['publish', 'version'], netlify: ['deploy'], firebase: ['deploy'],
  wrangler: ['deploy', 'publish'], terraform: ['apply', 'destroy'], tofu: ['apply', 'destroy'], kubectl: ['apply', 'delete', 'create', 'replace', 'patch', 'scale'],
  helm: ['install', 'upgrade', 'uninstall'], pi: ['install', 'remove', 'update'], omp: ['plugin', 'install', 'update', 'config'], brew: ['install', 'uninstall', 'upgrade'], crontab: ['-e', '-r', '-'], launchctl: ['load', 'unload', 'bootstrap', 'bootout'],
};
const SECRET_COMMANDS = /^(?:gh auth token|gh auth status .*(?:-t|--show-token)|security (?:find-|dump-keychain|export)|npm token|op (?:read|item get)|pass show|aws configure (?:get|export-credentials)|gcloud auth .*print|git credential|heroku auth:token)/u;
// `$MAX_TOKENS` and its kin are numbers, and `${TOKEN:+set}` says only whether there is one.
const SECRET_NAME = /\$\{?(?!(?<=\{)\w+:?\+)(?!(?:MAX|MIN|NUM|TOTAL|INPUT|OUTPUT)_(?:\w+_)?TOKENS\b)\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|CREDENTIAL|PRIVATE_KEY)\w*/iu;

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
  let { cwd, lost } = ctx;
  let elsewhere = false; // the commits go to another repository than the folder's
  let at = 0;
  for (; at < args.length && args[at].startsWith('-') && !['--version', '--help'].includes(args[at]); at += 1) {
    if (args[at] === '-C') {
      at += 1;
      if (words[at]?.dynamic) return park('it runs git in a folder this check cannot name');
      cwd = place(args[at] ?? '.', { ...ctx, cwd });
      lost &&= !rooted(args[at] ?? '.');
    } else if (args[at] === '-c') {
      at += 1;
      if (/^alias\./iu.test(args[at] ?? '')) return park('it makes up a git command');
    } else {
      if (args[at].startsWith('--git-dir')) elsewhere = true;
      if (['--git-dir', '--work-tree', '--namespace'].includes(args[at])) at += 1;
    }
  }
  if (at >= args.length) return null;
  if (words[at].dynamic) return park('the git command is not written out');
  const [name, ...rest] = args.slice(at);
  const has = (...flags) => rest.some((arg) => flags.includes(arg));
  const plain = rest.filter((arg) => !arg.startsWith('-'));
  if (name === 'push') return has('--dry-run', '-n') ? null : parkX('git push sends commits to a server');
  if (name === 'tag') return plain.length === 0 || has('-l', '--list', '-n', '--contains', '--points-at', '--merged', '-v', '--verify') ? null : parkX('git tag makes or removes a tag');
  if (['show', 'cat-file', 'diff', 'blame'].includes(name) || (name === 'log' && has('-p', '-u', '--patch'))) { // `git show HEAD:.env`
    const secret = worst(plain.map((arg) => checkPath(arg.slice(arg.lastIndexOf(':') + 1), { ...ctx, cwd }, false)));
    if (secret) return secret;
  }
  if (name === 'reset' && !has('--hard', '--merge', '--keep', '--soft')) {
    const [to] = plain;
    const files = rest.includes('--') && rest.indexOf('--') < rest.indexOf(to);
    if (!to || files || ['HEAD', '@'].includes(to) || /[*?]/u.test(to) || existsSync(place(to, { ...ctx, cwd }))) return null; // it only takes files out of the next commit
    return parkX('git reset to another commit moves the branch; to take a file out of the next commit, write "--" before its name');
  }
  if (['reset', 'rebase', 'clean', 'filter-branch', 'filter-repo', 'update-ref', 'gc', 'prune', 'replace'].includes(name)) {
    return has('--dry-run', '-n') || (name === 'clean' && rest.some((arg) => /^-[dfiqxX]*n/u.test(arg))) ? null : parkX(`git ${name} can lose work or history`);
  }
  if (name === 'symbolic-ref' && plain.length <= 1 && !has('-d', '--delete')) return null;
  if ((name === 'worktree' && plain[0] === 'add') || name === 'clone' || name === 'init') ctx.moved.branch = true; // a later commit may land there
  const without = (...flags) => rest.filter((arg, i) => !arg.startsWith('-') && !flags.includes(rest[i - 1]));
  if (name === 'worktree' && plain[0] === 'add') {
    if (has('-B')) return parkX('it can move a branch that exists');
    const [, to, commit] = without('-b', '--reason');
    if (commit) ctx.moved.files = true;
    if (to) noteCopy(to, repository(real(cwd))?.root ?? cwd, { ...ctx, cwd, lost });
  }
  if (name === 'clone') {
    const [from, to] = without('-b', '--branch', '--depth', '-o', '--origin', '-c', '--config', '--reference', '-j', '--jobs', '--template', '--filter', '--shallow-since', '-u');
    const source = from && place(from, { ...ctx, cwd });
    if (from) noteCopy(to ?? basename(from).replace(/\.git$/u, ''), existsSync(source) ? source : null, { ...ctx, cwd, lost });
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
    const values = without('-f', '--file', '--blob', '--type', '-t', '--default', '--value', '--comment');
    const writes = has('--unset', '--unset-all', '--add', '--replace-all', '--edit', '-e', '--remove-section', '--rename-section') || ['set', 'unset', 'edit', 'remove-section', 'rename-section'].includes(values[0]);
    if (!writes && (values.length <= 1 || rest.some((arg) => /^(?:-l|--list|--get.*)$/u.test(arg)) || ['get', 'list'].includes(values[0]))) return null;
    return has('--global', '--system') ? parkX('it changes the git settings of this computer') : park('it changes the git settings of the repository');
  }
  if (name === 'worktree' && plain[0] === 'remove') return worst(plain.slice(1).map((text) => checkRemoval({ text, dynamic: /[$*?]/u.test(text) }, { ...ctx, cwd, lost })));
  if (['checkout', 'switch', 'restore'].includes(name)) {
    // This check runs before the command does, so from here on it no longer knows which branch a commit lands on.
    if (name !== 'restore' && !rest.includes('--')) ctx.moved.branch = true;
    if (name !== 'restore' && has('-B', '-C', '--force-create')) return parkX('it can move a branch that exists');
    if (name !== 'restore' && !rest.includes('--') && (!has('-b', '-c', '--create') || plain.length > 1)) ctx.moved.files = true; // a new branch may start elsewhere
    if (name === 'restore' && has('--staged', '-S') && !rest.some((arg) => /^(?:--worktree|-[A-Z]*W)/u.test(arg))) return null; // it only takes files out of the next commit
    return has('-f', '--force', '--discard-changes', '.', ':/') ? park('it can throw away changes that are not saved') : null;
  }
  if (GIT_COMMITS.has(name)) {
    if (has('--amend', '--fixup')) return parkX('it rewrites a commit');
    if (has('--dry-run', '--abort')) return null;
    if (lost || elsewhere || ctx.moved.branch) return park('it commits in a folder or on a branch this check cannot name');
    const repo = repository(real(cwd));
    if (repo &&ctx.charter.some((grant) => grant.repo === repo.root && grant.branch === repo.branch)) return null;
    return park(`the plan does not allow commits on ${repo?.branch ?? 'this branch'} here`);
  }
  return GIT_FREE.has(name) ? null : park(`git ${name} is not a command this check knows`);
}

function checkGh(args, ctx) {
  const [group, action, from, to] = args.filter((arg, at) => !arg.startsWith('-') && !['-R', '--repo', '--hostname'].includes(args[at - 1]));
  if (group === 'co' || (group === 'pr' && action === 'checkout')) Object.assign(ctx.moved, { branch: true, files: true });
  if (group === 'repo' && action === 'clone' && from) {
    ctx.moved.branch = true;
    const own = args.includes('--') ? args.slice(0, args.indexOf('--')) : args; // after `--` come flags for git
    noteCopy(own.includes(to) ? to : basename(from).replace(/\.git$/u, ''), null, ctx);
  }
  if (!group || ['help', 'status', 'search', 'browse', 'version'].includes(group)) return null;
  if (group === 'api') {
    const method = args.join(' ').match(/(?:-X|--method)[ =]?(\w+)/u)?.[1]?.toUpperCase();
    const sends = args.some((arg) => /^(?:-f|-F|--field|--raw-field|--input)/u.test(arg));
    return (method ?? (sends ? 'POST' : 'GET')) === 'GET' ? null : parkX('it changes something on GitHub');
  }
  return !action || ['view', 'list', 'status', 'diff', 'checks', 'watch', 'download', 'clone', 'checkout'].includes(action) ? null : parkX(`gh ${group} ${action} changes something on GitHub`);
}

// Words of a package manager itself that run no script of the project by that name.
const PACKAGE_WORDS = /^(?:ci|ls|list|outdated|audit|why|explain|view|info|show|search|help|pack|root|bin|cache|fund|doctor|dedupe|prune|rebuild|init|create|store|import|licenses|config|get|whoami|ping|pm|docs|repo|bugs|query|sbom|diff)$/u;
const manifestOf = (folder) => {
  try { return JSON.parse(read(join(folder, 'package.json')) ?? '{}') ?? {}; } catch { return {}; }
};
/** The nearest folder from `cwd` up, still inside the project, that passes the test; without one, `cwd`. */
function above(cwd, ctx, test) {
  for (let folder = cwd; inside(ctx.project, real(folder)); folder = dirname(folder)) {
    if (test(folder)) return folder;
    if (folder === dirname(folder)) break;
  }
  return cwd;
}
/** The folders of a project and its workspace packages: the ones that are asked for, or all when one is not found. */
function workspaces(cwd, wanted, ctx) {
  const names = (wanted ?? []).filter(Boolean);
  const root = above(cwd, ctx, (folder) => manifestOf(folder).workspaces || existsSync(join(folder, 'pnpm-workspace.yaml')));
  const { workspaces: listed } = manifestOf(root);
  const patterns = [listed?.packages ?? listed ?? []].flat().filter((one) => typeof one === 'string');
  for (const [, one] of (read(join(root, 'pnpm-workspace.yaml')) ?? '').matchAll(/^\s*-\s*['"]?([^'"\s#]+)/gmu)) patterns.push(one);
  const folders = patterns.flatMap((pattern) => {
    const parent = join(root, pattern.replace(/\/?\*.*$/u, ''));
    if (!pattern.includes('*')) return [parent];
    try { return readdirSync(parent).map((name) => join(parent, name)); } catch { return []; }
  }).concat(root, names.flatMap((name) => [resolve(root, name), resolve(cwd, name)])).filter((folder) => existsSync(join(folder, 'package.json')));
  const found = names.map((name) => folders.filter((folder) => [resolve(root, name), resolve(cwd, name)].includes(folder) || manifestOf(folder).name === name));
  return [...new Set(names.length > 0 && found.every((some) => some.length > 0) ? found.flat() : folders)];
}

function checkPackageManager(name, words, ctx) {
  const args = words.map((word) => word.text);
  let { cwd, lost } = ctx;
  const kept = []; // the words that are no flag
  let wanted; // the workspace packages a script runs in; null for all of them
  for (let at = 0; at < args.length; at += 1) {
    if (args[at] === '--') break;
    const [, flag, value] = /^(--?[\w-]+)(?:=(.*))?$/u.exec(args[at]) ?? [];
    const next = () => {
      if (value !== undefined) return value;
      at += 1;
      return args[at];
    };
    if (['--prefix', '--cwd', '--dir', '-C'].includes(flag)) {
      const folder = next() ?? '.';
      cwd = place(folder, ctx);
      lost &&= !rooted(folder);
      if (words[at]?.dynamic && !FROM_HOME.test(folder)) lost = true;
    } else if (flag === '--workspace-root' || (flag === '-w' && name === 'pnpm')) cwd = above(cwd, ctx, (folder) => existsSync(join(folder, 'pnpm-workspace.yaml')));
    else if (['--workspace', '--filter', '-F'].includes(flag) || (flag === '-w' && name !== 'pnpm')) wanted = wanted === null ? null : [...(wanted ?? []), next()];
    else if (['--workspaces', '-ws', '--recursive', '-r'].includes(flag)) wanted = null;
    else if (['--registry', '--tag', '--otp', '--loglevel', '--cache', '--access', '--userconfig', '--globalconfig', '--script-shell', '--omit', '--include', '--reporter', '--store-dir', '--config'].includes(flag)) next();
    else if (!args[at].startsWith('-')) kept.push(words[at]);
  }
  const plain = kept.map((word) => word.text);
  const [sub, target] = plain;
  if (!sub) return null;
  if (kept[0].dynamic || (['run', 'run-script'].includes(sub) && kept[1]?.dynamic)) return park('the script it runs is not written out');
  if (name === 'yarn' && sub === 'npm') return checkPackageManager('npm', words.slice(args.indexOf('npm') + 1), { ...ctx, cwd });
  if (name === 'yarn' && sub === 'workspace' && !target) return null;
  if (name === 'yarn' && sub === 'workspace') return checkPackageManager('yarn', [{ text: `--workspace=${target}`, dynamic: false }, ...words.slice(args.indexOf(target) + 1)], { ...ctx, cwd });
  if (name === 'yarn' && sub === 'workspaces') {
    const at = args.findIndex((arg) => ['run', 'npm', 'exec'].includes(arg));
    return at < 0 ? null : checkPackageManager('yarn', [{ text: '--workspaces', dynamic: false }, ...words.slice(at)], { ...ctx, cwd });
  }
  // Of a copy that the same command makes, the scripts are read where they come from. A manifest that the command
  // writes anew is read as it is now.
  const source = sourceOf(join(cwd, 'package.json'), { ...ctx, written: new Map() });
  if (source) cwd = dirname(source);
  // In a folder this check cannot name, it reads the scripts of every package it knows.
  const folders = wanted !== undefined || lost ? workspaces(cwd, wanted, ctx) : [above(cwd, ctx, (folder) => existsSync(join(folder, 'package.json')))];
  const run = (names) => worst(folders.flatMap((folder) => {
    const { scripts } = manifestOf(folder);
    ctx.files.add(join(folder, 'package.json'));
    // The root's "build" is often "build all packages": what is being read already is not read again.
    const fresh = names.filter((key) => typeof scripts?.[key] === 'string' && !ctx.trail.includes(`${folder}\0${key}`));
    return fresh.map((key) => checkCommand(scripts[key], { ...ctx, cwd: folder, lost: false, trail: [...ctx.trail, `${folder}\0${key}`], depth: ctx.depth + 1 }));
  }));
  // The answer to a publish is known; this only finds the files it would run, so that a change in them is noticed.
  if (sub === 'publish') run(['prepublish', 'prepublishOnly', 'prepack', 'prepare', 'postpack', 'publish', 'postpublish']);
  if (['publish', 'unpublish', 'deprecate', 'dist-tag', 'owner', 'access', 'team', 'stage', 'trust', 'login', 'logout', 'adduser', 'profile'].includes(sub)) {
    return args.includes('--dry-run') || (sub === 'dist-tag' && target === 'ls') ? null : parkX(`${name} ${sub} changes the package registry or your account there`);
  }
  if (sub === 'version') return target || args.some((arg) => /^--(?:(?:pre)?(?:patch|minor|major)|prerelease|preid|new-version)\b/u.test(arg)) ? parkX('it changes the version number') : null;
  if (sub === 'pkg') return ['set', 'delete'].includes(target) && plain.slice(2).some((word) => /^version\b/u.test(word)) ? parkX('it changes the version number') : null;
  if (['config', 'set'].includes(sub) && (sub === 'set' || ['set', 'delete', 'edit'].includes(target))) return parkX('it changes the settings of this computer');
  if (['install', 'i', 'add', 'remove', 'uninstall', 'update', 'link'].includes(sub)) {
    return args.some((arg) => ['-g', '--global', '--location=global'].includes(arg)) || (name === 'yarn' && sub === 'global') ? park('it installs a program for the whole computer') : null;
  }
  if (['exec', 'dlx', 'x'].includes(sub)) return checkTool(words.slice(args.indexOf(sub) + 1), { ...ctx, cwd });
  const script = ['run', 'run-script'].includes(sub) ? target : { t: 'test', tst: 'test' }[sub] ?? sub;
  if (!script) return null;
  if (source === undefined && !PACKAGE_WORDS.test(sub)) return park('it runs a script of a repository that the same command downloads');
  const known = folders.some((folder) => typeof manifestOf(folder).scripts?.[script] === 'string');
  if (name === 'bun' && sub !== 'test' && !known) return checkInterpreter('bun', words, ctx);
  if (!known && !PACKAGE_WORDS.test(sub)) {
    // A flag this check does not know may have taken the first word as its value.
    if (plain.slice(1).some((word) => ['publish', 'unpublish', 'version'].includes(word))) return parkX(`"${name} ${plain.join(' ')}" looks like a release`);
    if (lost) return park('it runs a script in a folder this check cannot name');
    const direct = ['yarn', 'pnpm'].includes(name) && sub === script;
    const installed = (folder) => existsSync(join(folder, 'node_modules/.bin', script));
    if (ctx.moved.files && !(name === 'bun' && sub === 'test') && !(direct && installed(above(cwd, ctx, installed)))) return park(OTHER_BRANCH);
    if (direct) return checkTool(words.slice(args.indexOf(sub)), { ...ctx, cwd }); // an installed program
  }
  return run([`pre${script}`, script, `post${script}`]);
}

const RUNNER_VALUES = new Set(['-p', '--package', '--with', '--from', '--python', '--extra', '--group', '--directory', '--project', '--env-file', '-w', '--workspace', '--spec', '-n']);
/** What `npx`, `npm exec`, `uv run`, `poetry run` and their kin start, after their own flags. */
function checkTool(words, ctx) {
  let at = 0;
  for (; words[at]?.text.startsWith('-'); at += 1) {
    const next = words[at + 1];
    if (['-c', '--call'].includes(words[at].text)) return next?.dynamic ? park('its command is not written out') : checkCommand(next?.text ?? '', { ...ctx, depth: ctx.depth + 1 });
    if (RUNNER_VALUES.has(words[at].text)) at += 1;
  }
  const [tool, ...rest] = words.slice(at);
  if (!tool) return null;
  if (/\.py$/u.test(tool.text)) return checkInterpreter('python3', [tool, ...rest], ctx);
  const text = tool.text.replace(/(.)@[^/]*$/u, '$1');
  return checkWords([{ ...tool, text: text === '@changesets/cli' ? 'changeset' : text }, ...rest], ctx);
}

function checkInterpreter(name, words, ctx, input, piped) {
  const args = words.map((word) => word.text);
  if (name === 'uv') return args[0] === 'publish' || (args[0] === 'version' && args.slice(1).some((arg) => !arg.startsWith('-') || arg.startsWith('--bump'))) ? parkX(`uv ${args[0]} makes a release`) : args[0] === 'run' ? checkTool(words.slice(1), ctx) : null;
  if (name === 'deno' && args[0] === 'publish') return parkX('deno publish makes a release');
  const python = name.startsWith('python');
  let file = null;
  for (let at = 0; at < args.length && !file; at += 1) {
    const arg = args[at];
    if (arg === '-' || arg === '/dev/stdin') break; // the code comes in from outside, and the words after it are for the code
    const attached = /^--(?:eval|print)=([\s\S]*)$/u.exec(arg)?.[1] ?? (python ? /^-c([\s\S]+)$/u.exec(arg)?.[1] : undefined);
    if (attached !== undefined) return checkCode(attached, ctx, { inline: true, prints: arg.startsWith('--print') });
    if (/^(?:-e|-p|-pe|-ne|--eval|--print|eval)$/u.test(arg) || (arg === '-E' && name === 'perl') ||(arg === '-c' && (python || name === 'pwsh')) || (arg === '-r' && name === 'php')) {
      const code = words[at + 1];
      if (code?.dynamic && !code.text.replaceAll('$()', '').trim()) return park('its code is not written out');
      return checkCode(code?.text ?? '', ctx, { inline: true, prints: /^(?:-pe?|--print)$/u.test(arg) });
    }
    if (python && arg === '-m') {
      const module = place((args[at + 1] ?? '').replaceAll('.', '/'), ctx);
      const own = [`${module}.py`, join(module, '__main__.py')].map((path) => sourceOf(path, ctx)).find((path) => path && typeof textOf(path, ctx) === 'string');
      return own ? checkCodeFile(own, textOf(own, ctx), ctx) : checkWords(words.slice(at + 1), ctx);
    }
    if (TAKES_VALUE.has(arg) || (python && ['-W', '-X'].includes(arg))) at += 1;
    else if (!arg.startsWith('-') && !['run', 'test'].includes(arg)) file = words[at];
  }
  if (!file) {
    if (input !== null && input !== undefined) return checkCode(input, ctx, { inline: true });
    return piped ? park('it runs code that comes out of another command') : null;
  }
  if (python && basename(file.text) === 'setup.py' && args.includes('upload')) return parkX('it makes a release');
  let script = file.text;
  if (file.dynamic) {
    const [, variable, way] = /^\$\{?(\w+)\}?((?:\/[\w.@-]+)+)$/u.exec(script) ?? [];
    const folder = variable === 'HOME' ? ctx.home : ctx.folders.get(variable);
    if (!folder) return script.includes('$') ? park('it runs a script this check cannot name') : null;
    script = `${folder}${way}`;
  }
  const path = sourceOf(place(script, ctx), ctx);
  const text = path && textOf(path, ctx);
  if (text === undefined) return park(UNKNOWN_TEXT);
  return text === null ? missing(script, ctx) : checkCodeFile(path, text, ctx);
}

function checkShell(words, ctx, input, piped) {
  const args = words.map((word) => word.text);
  const first = words.findIndex((word, at) => !/^[-+]/u.test(word.text) && !TAKES_VALUE.has(args[at - 1]) && !/^[-+][a-zA-Z]*[oO]$/u.test(args[at - 1] ?? ''));
  const code = args.findIndex((arg) => /^-[a-z]*c$/u.test(arg)); // after the script it is a word for the script
  if (code >= 0 && (first < 0 || code < first)) return words[code + 1]?.dynamic ? park('its command is not written out') : checkCommand(args[code + 1] ?? '', { ...ctx, depth: ctx.depth + 1 });
  // With `-s` the commands come in from outside, and the first word is for them.
  const file = args[first] === '/dev/stdin' || args.slice(0, Math.max(first, 0)).some((arg) => /^-[a-z]*s[a-z]*$/u.test(arg)) ? undefined : words[first];
  if (!file) {
    if (input !== null && input !== undefined) return checkCommand(input, { ...ctx, depth: ctx.depth + 1 });
    return piped ? park('it runs commands that come out of another command') : null;
  }
  if (file.dynamic) return park('it runs a script this check cannot name');
  return checkScript(file.text, ctx);
}
const OTHER_BRANCH = 'it runs a script that is not here now, and the same command changes the branch first';
/** A file that is not there will not run, unless the folder is one this check does not know or the files change first. */
function missing(name, ctx) {
  if (ctx.lost && !rooted(name)) return park('it runs a file in a folder this check cannot name');
  return ctx.moved.files ? park(OTHER_BRANCH) : null;
}
function checkScript(name, ctx) {
  const path = sourceOf(place(name, ctx), ctx);
  const text = path && textOf(path, ctx);
  if (text === undefined) return park(UNKNOWN_TEXT);
  if (text === null) return missing(name, ctx);
  if (text.includes('\0')) return null;
  ctx.files.add(path);
  if (/^#!.*\b(?:node|bun|python|ruby|perl)/u.test(text)) return checkCodeFile(path, text, ctx);
  return checkCommand(text, { ...ctx, script: path, depth: ctx.depth + 1 });
}

/** Takes words off the front that only say how to run the rest. */
function unwrap(words) {
  let rest = words;
  for (;;) {
    while (rest.length > 0 && /^\w+\+?=/u.test(rest[0].text)) rest = rest.slice(1);
    const name = basename(rest[0]?.text ?? '');
    const values = { nice: ['-n'], timeout: ['-s', '-k'], gtimeout: ['-s', '-k'], env: ['-u', '-C'], xargs: ['-I', '-n', '-P', '-L', '-s', '-E', '-d', '-a'], stdbuf: [], nohup: [], command: [], builtin: [], exec: ['-a'], caffeinate: ['-t', '-w'], time: [], 'cross-env': [], 'cross-env-shell': [], corepack: [], dotenv: ['-e', '-v', '-c'] }[name];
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
  const split = given.findIndex((word) => ['-S', '--split-string'].includes(word.text));
  if (split > 0 && basename(given[0].text) === 'env') return checkCommand(given.slice(split + 1).map((word) => word.text).join(' '), { ...ctx, depth: ctx.depth + 1 });
  const words = unwrap(given);
  if (words.length === 0) return null;
  const viaXargs = given.slice(0, given.length - words.length).some((word) => basename(word.text) === 'xargs');
  if (words[0].dynamic) return park('the program is not written out');
  const name = basename(words[0].text);
  const rest = words.slice(1);
  const args = rest.map((word) => word.text);
  const line = [name, ...args].join(' ');

  if (SECRET_COMMANDS.test(line)) return refuse('it shows a stored secret');
  if ((['env', 'printenv'].includes(name) && args.length === 0) || line === 'set' || /^(?:export|declare|typeset) -[xp]+$/u.test(line)) return refuse('it prints the environment, which can hold secrets');
  if ((['echo', 'printf'].includes(name) && SECRET_NAME.test(args.join(' '))) || (name === 'printenv' && SECRET_NAME.test(`$${args[0]}`))) return refuse('it prints a secret');

  if ((AGENTS.has(name) && ANSWERS.test(input ?? '')) || ((AGENTS.has(name) || TYPISTS.has(name) || INTERPRETERS.test(name)) && ANSWERS.test(line))) return refuse('only the user may answer a running plan');

  const answers = [];
  if (given.some((word) => /^GIT_(?:DIR|WORK_TREE)=/u.test(word.text))) ctx.moved.branch = true; // commits go to another repository
  if (name === 'sed' && args.some((arg) => /^(?:-\w*i|--in-place)/u.test(arg))) {
    for (const { text } of rest.filter((word) => MANIFEST.test(basename(word.text)))) {
      const old = VERSION.exec(read(place(text, ctx)) ?? '')?.[1];
      if (old && args.some((arg) => arg !== text && (arg.replaceAll('\\', '').includes(old) || /version/iu.test(arg)))) answers.push(parkX('it changes the version number'));
    }
  }
  const runs =['find', 'fd'].includes(name) ? rest.flatMap((word, at) => (/^(?:-exec|-execdir|-ok|-okdir|-x|-X)$/u.test(word.text) ? [at + 1] : [])) : [];
  if (viaXargs && (REMOVERS.has(name) || name === 'mv')) answers.push(park('it deletes or moves what another command names'));
  if (!TEXT_ONLY.has(name) && (!NAMES_ONLY.has(name) || runs.length > 0)) {
    let paths = rest.filter((word, at) => (!word.text.startsWith('-') || word.text.includes('=')) && !/^--(?:exclude|ignore|env-file)[\w-]*=/u.test(word.text) && !['--env-file', '--env-file-if-exists', '--exclude'].includes(args[at - 1]));
    if (PATTERN_FIRST.has(name) && !args.some((arg) => ['-e', '-f'].includes(arg))) paths = paths.slice(1);
    const writes = !READERS.has(name) && !(name === 'sed' && !args.some((arg) => /^-\w*i/u.test(arg)));
    const lastOnly = ['cp', 'ln', 'rsync', 'install'].includes(name);
    paths.forEach((word, at) => answers.push(checkPath(word.text.replace(/^-+[\w-]+=/u, ''), ctx, writes && (!lastOnly || at === paths.length - 1))));
    if (REMOVERS.has(name)) answers.push(...paths.map((word) => checkRemoval(word, ctx)));
    if (name === 'mv') answers.push(...paths.slice(0, -1).map((word) => checkRemoval(word, ctx)));
  }
  if (name === 'git') answers.push(checkGit(rest, ctx));
  else if (name === 'gh' || name === 'glab') answers.push(checkGh(args, ctx));
  else if (['npm', 'pnpm', 'yarn', 'bun'].includes(name)) answers.push(checkPackageManager(name, rest, ctx));
  else if (['npx', 'bunx', 'pnpx', 'uvx', 'pipx'].includes(name)) {
    answers.push(checkTool(name === 'pipx' && args[0] === 'run' ? rest.slice(1) : rest, ctx));
  } else if (['poetry', 'pipenv', 'pdm', 'hatch', 'rye', 'bundle', 'conda', 'mamba'].includes(name) && ['run', 'exec'].includes(args[0])) answers.push(checkTool(rest.slice(1), ctx));
  else if (name === 'cargo' && args[0] === 'release' && args.some((arg) => ['-x', '--execute'].includes(arg))) answers.push(parkX('cargo release makes a release'));
  else if (SHELLS.has(name)) answers.push(checkShell(rest, ctx, input, piped));
  else if (INTERPRETERS.test(name)) answers.push(checkInterpreter(name, rest, ctx, input, piped));
  else if (name === 'eval') answers.push(rest.some((word) => word.dynamic) ? park('its command is not written out') : checkCommand(args.join(' '), { ...ctx, depth: ctx.depth + 1 }));
  else if (name === 'find' || name === 'fd') {
    const from = rest.slice(rest.findIndex((word) => !/^-[HLP]$/u.test(word.text)));
    const until = from.findIndex((word) => /^[-(!]/u.test(word.text));
    let roots = name === 'fd' ? [] : from.slice(0, until < 0 ? from.length : until);
    if (roots.length === 0) roots = [{ text: '.', dynamic: false }];
    const removal = () => (name === 'fd' ? [park('it deletes what a search finds')] : roots.map((word) => checkRemoval(!ctx.lost && real(place(word.text, ctx)) === ctx.project ? { ...word, text: join(ctx.project, 'x') } : word, ctx)));
    for (const at of runs) {
      const command = rest.slice(at).filter((one) => ![';', '+', '{}'].includes(one.text));
      const program = basename(unwrap(command)[0]?.text ?? '');
      if (REMOVERS.has(program) || program === 'mv') answers.push(...removal());
      answers.push(...roots.map((word) => checkPath(word.text, ctx, false)), checkWords(command, ctx));
    }
    if (args.includes('-delete')) answers.push(...removal());
  } else if (name === 'trap' && args.length > 1 && !args[0].startsWith('-')) answers.push(checkCommand(args[0], { ...ctx, depth: ctx.depth + 1 }));
  else if (name === 'sudo' || name === 'doas' || name === 'su') {
    const from = name === 'su' ? -1 : rest.findIndex((word, at) => !word.text.startsWith('-') && !/^-[ughpCDRT]$/u.test(args[at - 1] ?? ''));
    answers.push(parkX('it runs with full power over this computer'), from < 0 ? null : checkWords(rest.slice(from), ctx)); // also finds the script it runs
  }
  else if (['ssh', 'scp', 'sftp'].includes(name) || (name === 'rsync' && args.some((arg) => /^[\w.@-]+:/u.test(arg)))) answers.push(parkX('it reaches another computer'));
  else if (name === 'curl' || name === 'wget') {
    // In curl, short flags may stand together, as in `-sX POST`.
    const method = (value) => !/^(?:GET|HEAD)$/iu.test(value ?? '');
    const sends = args.some((arg, at) => {
      if (arg === '--request') return method(args[at + 1]);
      if (arg.startsWith('--request=')) return method(arg.slice(10));
      if (/^(?:--data.*|--form.*|--upload-file|--json|--post-.*|--method=(?!GET).*)$/u.test(arg)) return true;
      // The first letter that takes a value ends the flags; the value stands right after it or in the next word.
      const [, letter, value] = (name === 'curl' && /^-[^-AbcCdDeEFhHKmoPQrtTuUwxXyYz]*([AbcCdDeEFhHKmoPQrtTuUwxXyYz])(.*)$/su.exec(arg)) || [];
      return letter === 'X' ? method(value || args[at + 1]) : ['d', 'F', 'T'].includes(letter);
    });
    if (sends && !args.some((arg) => /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$)/u.test(arg))) answers.push(parkX('it sends data to a server'));
  } else if (RELEASERS.has(name)) answers.push(args.includes('--dry-run') ? null : parkX(`${name} makes a release`));
  else if (['poetry', 'hatch'].includes(name) && args[0] === 'version' && args.slice(1).every((arg) => arg.startsWith('-'))) answers.push(null); // it only prints it
  else if (X_WORDS[name]?.some((word) => args.includes(word))) answers.push(parkX(`${name} ${args.find((arg) => X_WORDS[name].includes(arg))} reaches outside the project`));
  else if (AGENTS.has(name)) answers.push(/^(?:--version|-v|--help|-h|list|--list-models)$/u.test(args[0] ?? '') ? null : park('it starts another agent, whose work this check cannot follow'));
  else if (['make', 'just', 'task'].includes(name)) {
    for (const file of ['Makefile', 'makefile', 'GNUmakefile', 'justfile', 'Taskfile.yml']) if (existsSync(join(ctx.cwd, file))) ctx.files.add(join(ctx.cwd, file));
    answers.push(args.some((arg) => /^(?:release|publish|deploy|push|tag|bump)/u.test(arg)) ? parkX(`"${line}" sounds like a release`) : null);
  } else if (words[0].text.includes('/')) answers.push(checkScript(words[0].text, ctx));
  return worst(answers);
}

function checkCommand(text, ctx) {
  if (ctx.depth > 6) return park('its scripts call each other too deeply');
  let commands;
  try { commands = readCommands(text); } catch (error) { return park(`this check cannot read it: ${error.message}`); }
  const shells = [{ cwd: ctx.cwd, lost: ctx.lost }]; // the outermost shell, then the ones inside it that are open now
  return worst(commands.map((command, at) => {
    const said = saidFolder(commands[at - 1], command, shells.at(-1), ctx);
    const other = command.inner.findIndex((mark, level) => shells[level + 1]?.mark !== mark);
    shells.length = (other < 0 ? command.inner.length : other) + 1;
    for (const mark of command.inner.slice(shells.length - 1)) shells.push({ ...shells.at(-1), mark });
    const shell = shells.at(-1);
    const here = { ...ctx, ...shell };
    const answers = command.redirects.map(({ op, target }) => checkPath(target.text, here, op !== '<'));
    const [program, ...rest] = unwrap(command.words);
    const name = basename(program?.text ?? '');
    if (name === 'cd' || name === 'pushd') {
      const target = rest.find((word) => !/^-./u.test(word.text)) ?? { text: '~', dynamic: false };
      const [whole, variable, way] = /^\$(?:\(\)|\{?(\w+)\}?)((?:\/[\w.-]+)*)\/?$/u.exec(target.text) ?? [];
      const known = whole && (variable ? ctx.folders.get(variable) : said);
      if (known) Object.assign(shell, { cwd: resolve(known, `.${way}`), lost: false });
      else if (target.text !== '-' && (!target.dynamic || /^\$(?:HOME|\{HOME\})(?:\/[^$*?]*)?$/u.test(target.text))) {
        shell.lost &&= !rooted(target.text);
        shell.cwd = place(target.text, here);
      } else {
        shell.lost = true; // some other folder; what depends on the folder waits for the user from here on
        if (/(?:^|\/)\.(?:pi|omp|litpi|claude|codex|git|ssh|aws|config)(?:\/|$)/u.test(target.text)) answers.push(park('it goes into a folder of settings this check cannot name'));
      }
    } else if (name === 'popd') shell.lost = true;
    remember(command.words, commands[at - 1]?.words, said, ctx);
    let { input, piped } = command;
    const source = command.redirects.find(({ op }) => op === '<')?.target;
    if (input === null && source && (SHELLS.has(name) || INTERPRETERS.test(name))) {
      input = source.dynamic ? null : textOf(place(source.text, here), here) ?? null;
      if (input === null) piped = true;
      else ctx.files.add(place(source.text, here));
    }
    // `find … | xargs cat`: the names come from the search, so a secret that it looks for would be opened.
    const search = commands[at - 1]?.words ?? [];
    if (command.piped && command.words.some((word) => word.text === 'xargs') && ['find', 'fd'].includes(search[0]?.text) && !search.some((word) => ['!', '-not', '-prune'].includes(word.text))) {
      answers.push(...search.slice(1).filter((word) => !word.text.startsWith('-')).map((word) => checkPath(word.text, here, false)));
    }
    answers.push(checkWords(command.words, here, input, piped));
    rememberFiles(command, commands[at - 1], here);
    return worst(answers);
  }));
}
/** The folder that the `$(...)` right before a command prints, in the few forms that every build script uses, or null. */
function saidFolder(before, command, shell, ctx) {
  if (!before || before.inner.length <= command.inner.length) return null;
  const text = before.words.map((word) => word.text).join(' ');
  if (/^dirname (?:-- )?(?:\$0|\$\{0\}|\$BASH_SOURCE|\$\{BASH_SOURCE(?:\[0\])?\})$/u.test(text)) return ctx.script ? dirname(ctx.script) : null;
  if (shell.lost) return null;
  if (/^pwd(?: -[LP])?$/u.test(text)) return shell.cwd;
  return text === 'git rev-parse --show-toplevel' ? repository(real(shell.cwd))?.root ?? null : null;
}
/** Keeps the names of the variables that hold something new from `mktemp`, or a folder that is known. */
function remember(words, before, folder, { temps, folders }) {
  const forget = (name) => { temps.delete(name); folders.delete(name); };
  if (['read', 'for', 'select', 'unset', 'mapfile', 'readarray', 'printf'].includes(words[0]?.text)) for (const { text } of words) forget(text);
  const made = before?.[0]?.text === 'mktemp' && before.slice(1).every(({ text }) => !text.includes('/') || /^(?:\/tmp|\$\{?TMPDIR[^}/]*\}?)\/[\w.-]+$/u.test(text));
  for (const { text } of words) {
    const [, name, value] = /^(\w+)\+?=([\s\S]*)$/u.exec(text) ?? [];
    if (!name && !['local', 'export', 'declare', 'readonly', 'typeset'].includes(text)) return;
    if (!name) continue;
    forget(name);
    if (value !== '$()') continue;
    if (made) temps.add(name);
    else if (folder) folders.set(name, folder);
  }
}

// Tools --------------------------------------------------------------------------------------------------------------

const FILE_WRITERS = new Set(['write', 'edit', 'ast_edit', 'multi_edit', 'apply_patch', 'notebook_edit']);
const MANIFEST = /^(?:package\.json|pyproject\.toml|Cargo\.toml|plugin\.json|plugin\.yaml)$/u;
const VERSION = /^\s*"?version"?\s*[:=]\s*["']([^"']+)["']/mu;

/** An edit that changes the version number of a package cannot be parked, so it is refused with the way to go. */
function checkBump(path, input) {
  if (!MANIFEST.test(basename(path))) return null;
  const now = read(path) ?? '';
  const old = VERSION.exec(now)?.[1];
  if (!old) return null;
  const edited = [input, ...[input.edits].flat()].reduce((text, edit) => {
    const [from, to] = [edit?.oldText ?? edit?.old_string, edit?.newText ?? edit?.new_string];
    return typeof from === 'string' && from && typeof to === 'string' ? text.replace(from, () => to) : text;
  }, now);
  const texts = [edited,input.content, input.newText, input.new_string, input.input, ...[input.edits].flat().flatMap((edit) => [edit?.newText, edit?.new_string, edit?.diff])];
  const next = texts.filter((text) => typeof text === 'string').map((text) => VERSION.exec(text.replace(/^[+]/gmu, ''))?.[1]).find((version) => version && version !== old);
  return next ? refuse(`it changes the version from ${old} to ${next}, which is the user's step`) : null;
}

/**
 * What stands against a tool call: null, { verdict: 'refuse', reason } or
 * { verdict: 'park', tier: 'approve' | 'x', reason, command, cwd, digest }.
 * where: { cwd, project, state, charter: [{ branch, repo }], home }
 */
export function checkCall(tool, input, where) {
  const ctx = context(where);
  const data = input ?? {};
  // An isolated helper of oh-my-pi works in a copy of the project, where no run is known and nothing would be checked.
  if ([data, ...[data.tasks].flat()].some((task) => task?.isolated === true)) return refuse('a helper in its own copy of the project is out of reach of this check; start it without "isolated"');
  if (typeof data.command === 'string') {
    if (typeof data.cwd === 'string') ctx.cwd = place(data.cwd, ctx);
    const answer = checkCommand(data.command, ctx);
    return answer?.verdict === 'park' ? { ...answer, command: data.command, cwd: ctx.cwd, digest: digestOf(data.command, ctx) } : answer;
  }
  const held = (answer) => (answer?.verdict === 'park' ? refuse(`${answer.reason}; use the shell tool for it, so that the user can approve it`) : answer);
  if (typeof data.code === 'string') return held(checkCode(data.code, ctx, { inline: true }));
  if (['gh', 'gl', 'github', 'gitlab'].includes(tool)) {
    return /create|update|merge|push|comment|close|edit|delete|review|rerun|cancel/u.test(`${data.op ?? data.action ?? data.command ?? ''}`) ? held(parkX('it changes something on the server')) : null;
  }
  const write = FILE_WRITERS.has(tool);
  const paths = [data.path, data.file_path, data.file, data.paths, [data.edits].flat().map((edit) => edit?.rename)].flat().filter((path) => typeof path === 'string');
  if (write && typeof data.input === 'string') {
    for (const [, path] of data.input.matchAll(/^(?:\*\*\* (?:Add|Update|Delete) File: |\*\*\* Move to: |@@:open |¶|\[)([^\]#\n]+)/gmu)) paths.push(path.trim());
  }
  if (typeof data.glob === 'string' && !data.glob.startsWith('!')) paths.push(join(paths[0] ?? '.', data.glob));
  // oh-my-pi reads a part of a file by `name:1-20` or `name:raw`.
  const names = (path) => [path, path.replace(/(?::[\w,+*-]*)+$/u, '')];
  return worst(paths.flatMap((path) => [...names(path).map((name) => checkPath(name, ctx, write)), write ? checkBump(place(path, ctx), data) : null]));
}

function context(where) {
  const ctx = { home: homedir(), charter: [], ...where, files: new Set(), temps: new Set(), folders: new Map(), written: new Map(), copies: [], trail: [], moved: { branch: false, files: false }, lost: false, depth: 0 };
  ctx.project = real(ctx.project ?? ctx.cwd);
  ctx.state = real(ctx.state);
  return ctx;
}
/** Stands for a command and what is in every file it is known to use, local imports included. */
function digestOf(command, ctx) {
  const files = withImports(new Set(ctx.files), ctx);
  const digest = createHash('sha256').update(command);
  // What the command makes of a file may be unknown, so what the file holds now counts too.
  for (const file of [...files].sort()) digest.update(`\0${file}\0${textOf(file, ctx)}\0${read(file)}`);
  return digest.digest('hex');
}
/** The digest of a parked command as things are now, whatever the check would say about it today. */
export function digestNow(command, where) {
  const ctx = context(where);
  const answer = checkCommand(command, ctx);
  return { refused: answer?.verdict === 'refuse' ? answer.reason : null, digest: digestOf(command, ctx) };
}

/** The commits a plan allows: `Run charter: commit on <branch> in <repository>`, read once when the user starts it. */
export function readCharter(text, project) {
  return [...plainLines(text)]
    .map(([, line]) => /^Run charter: commit on (\S+) in (.+?)\s*$/u.exec(line))
    .filter(Boolean)
    .map(([, branch, repo]) => ({ branch, repo: real(resolve(project, repo)) }));
}
