// Which tool calls a running plan may make by itself. Ordinary work passes. Steps that reach other people or cannot be
// undone are parked for the user, and secrets and the settings of the agent program are refused.
//
// This reads commands and scripts; it is not a sandbox. A program built to hide what it does can get past it.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { plainLines } from './plan.mjs';
import { uncommented } from './parse.mjs';
import { readRecipes, recipeFiles } from './recipes.mjs';
import { readCommands } from './shell.mjs';
import { ISOLATED, started } from './started.mjs';

const NO_SCRIPT = 'it runs a script this check cannot name';
const NO_PROGRAM = 'the program is not written out';
const park = (reason) => ({ verdict: 'park', tier: 'approve', reason });
const parkX = (reason) => ({ verdict: 'park', tier: 'x', reason });
const refuse = (reason) => ({ verdict: 'refuse', reason });
const RANK = (answer) => (!answer ? 0 : answer.verdict === 'refuse' ? 3 : answer.tier === 'x' ? 2 : 1);
const worst = (answers) => answers.reduce((a, b) => (RANK(b) > RANK(a) ? b : a), null);

/** One call asks for the same files many times, and nothing changes them meanwhile. */
const kept = { texts: new Map(), places: new Map(), words: new Map(), imports: new Map() };
const once = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };
/** What a file holds; null without one, and undefined for one that is too large or closed to this check. */
const read = (path) => once(kept.texts, path, () => {
  try {
    const info = statSync(path);
    if (!info.isFile()) return info.isDirectory() ? null : ''; // to read a terminal or a pipe would wait for ever
    return info.size < 1024 * 1024 ? readFileSync(path, 'utf8') : undefined;
  } catch { return existsSync(path) ? undefined : null; }
});
/** The real place of a path, also when its last parts do not exist yet. */
function real(path) {
  return once(kept.places, path, () => {
    try { return realpathSync(path); } catch {
      const parent = dirname(path);
      return parent === path ? path : join(real(parent), basename(path));
    }
  });
}
const inside = (folder, path) => {
  const way = relative(folder, path);
  return way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way));
};

// Paths --------------------------------------------------------------------------------------------------------------

const SECRET_HOME = ['.ssh', '.aws', '.gnupg', '.kube', '.azure', '.netrc', '.npmrc', '.pypirc', '.pgpass', '.git-credentials', '.docker/config.json', '.config/gh', '.config/gcloud', 'Library/Keychains', '.zsh_history', '.bash_history', '.claude.json', '.cargo/credentials', '.cargo/credentials.toml', '.terraform.d/credentials.tfrc.json'];
const CONFIG_HOME = ['.pi', '.omp', '.litpi', '.claude', '.codex', '.gitconfig', '.config/git', '.zshrc', '.zshenv', '.zprofile', '.bashrc', '.bash_profile', '.profile', 'Library/LaunchAgents'];
const CONFIG_PROJECT = ['.pi', '.omp', '.git'];

const FROM_HOME = /^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/u;
const rooted = (text) => isAbsolute(text) || FROM_HOME.test(text);
/** The path as `cd` takes it, where `..` only drops the last name. */
function spell(text, ctx) {
  const path = text.replace(FROM_HOME, ctx.home).replace(/^file:\/\//u, '');
  return isAbsolute(path) ? path : resolve(ctx.cwd, path);
}
/** The path as a program opens it: behind a link, `..` is the folder that holds what the link stands for. */
function place(text, ctx) {
  const path = spell(text, ctx);
  if (!/(?:^|\/)\.\.(?:\/|$)/u.test(text) || text.length > 4096 || text.startsWith('file:')) return path;
  let at = rooted(text) ? '/' : ctx.cwd;
  for (const part of text.replace(FROM_HOME, ctx.home).split('/')) at = part === '..' ? dirname(real(at)) : join(at, part);
  return real(at) === real(resolve(path)) ? path : at;
}
const SECRET_NAMES = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', 'auth.json', '.netrc', '.npmrc', '.pypirc', '.git-credentials'];
/** The secret names that a shell pattern such as `.env*` or `.{env,x}` could stand for. */
function couldName(pattern, dots) {
  // A pattern that starts with a wildcard skips the hidden files, and `*` alone is ordinary work.
  const names = /^[*?[]/u.test(pattern) && !dots ? ['auth.json'] : SECRET_NAMES;
  try {
    const source = pattern.replace(/[.+^$()|\\]/gu, '\\$&').replace(/\*+/gu, '.*').replace(/\?/gu, '.').replace(/\[!/gu, '[^')
      .replace(/\{([^{}]*)\}/gu, (_all, parts) => `(?:${parts.replace(/,/gu, '|')})`);
    const whole = new RegExp(`^(?:${source})$`);
    return names.filter((name) => whole.test(name));
  } catch { return []; }
}
/** Whether a pattern with a wildcard for a folder, as in `~/.config/*` and a name, can lead into one of these places. */
function couldReach(pattern, places) {
  const wanted = pattern.split('/');
  return places.some((one) => {
    const parts = one.split('/');
    return wanted.length >= parts.length && parts.every((part, at) => wanted[at] === part || (/[*?[]/u.test(wanted[at]) && !(part.startsWith('.') && /^[*?[]/u.test(wanted[at])) && !wanted[at].includes('[')
      && new RegExp(`^${wanted[at].replace(/[.+^$(){}|\\]/gu, '\\$&').replace(/\*+/gu, '.*').replace(/\?/gu, '.')}$`, 'u').test(part)));
  });
}
export const secretName = (name) => !/(?:example|sample|template|dist)(?:\.json)?$/u.test(name) && (/^(?:\.env(?:rc|\..+)?|\.dev\.vars(?:\..+)?|(?:credentials|client_secrets?(?:[-_.].*)?|service[-_]account(?:[-_.].*)?|serviceAccountKey)\.json|secrets\.(?:json|ya?ml)|\.pypirc|\.git-credentials|\.netrc|master\.key|id_(?:rsa|dsa|ecdsa|ed25519))$/u.test(name) || /\.(?:jks|keystore|p12|pfx|kdbx|ppk)$/iu.test(name));
/** Whether a name fits a pattern with `*` and `?`, in one pass over both. */
function fits(pattern, name) {
  let [at, i, star, from] = [0, 0, -1, 0];
  while (i < name.length) {
    if (pattern[at] === '*') { star = at; at += 1; from = i; } else if (pattern[at] === '?' || (at < pattern.length && pattern[at] === name[i])) { at += 1; i += 1; } else if (star >= 0) { at = star + 1; from += 1; i = from; } else return false;
  }
  return /^\**$/u.test(pattern.slice(at));
}
/** What stands against touching a path; `write` when the call may change it. */
function checkPath(text, ctx, write) {
  if (!text || text.length > 4096 || text.includes('\n')) return null;
  const last = basename(text);
  if (/[*?[{]/u.test(last)) {
    const folder = text.slice(0, text.lastIndexOf(last));
    for (const name of couldName(last, ctx.shell.dots)) {
      if (name.startsWith('id_') && !last.includes('id_') && !existsSync(place(folder + name, ctx))) continue; // `i*` is ordinary
      if (checkPath(folder + name, ctx, false)) return refuse(`${text} can stand for a file with secrets`);
    }
  }
  const named = place(text, ctx);
  if (/[*?[].*\//u.test(text) && couldReach(named, SECRET_HOME.map((part) => join(ctx.home, part)))) return refuse(`${text} can stand for a file with secrets`);
  for (const path of new Set([named, real(named)])) {
    const name = basename(path);
    const home = [ctx.home, real(ctx.home)];
    const under = (list, folders) => list.some((part) => folders.some((folder) => inside(join(folder, part), path)));
    if (secretName(name) || under(SECRET_HOME, home) || (under(['.pi', '.omp', '.codex', '.claude'], home) && /^(?:auth\.json|\.credentials\.json|.*\.db)$/u.test(name))) {
      return refuse(`${text} holds secrets`);
    }
    if (write && (under(CONFIG_HOME, home) || under(CONFIG_PROJECT, [ctx.project]) || inside(ctx.state, path))) {
      return refuse(`${text} belongs to the settings of this computer, the agent program or git`);
    }
  }
  return null;
}
const TEMPORARY = ['/tmp', '/private/tmp', tmpdir()];
const isTemporary = (path) => TEMPORARY.map(real).some((folder) => inside(folder, path) && path !== folder);
const isOwn = (path, ctx) => inside(ctx.project, real(path)) || isTemporary(real(path));
/** Changing a file: also nothing outside the project and the temporary folders. */
function checkWrite(text, ctx) {
  text = text.replace(/^\$(?:PWD|\{PWD\})(?=\/.*\.\.)/u, (pwd) => (ctx.lost ? pwd : ctx.cwd));
  const answer = checkPath(text, ctx, true);
  const [, name] = /^(?!file:)([a-z][\w+.-]*):\/\//iu.exec(text) ?? [];
  if (name && !answer) return name === 'cfg' ? refuse(`${text} is a setting of the agent`) : /^(?:local|conflict|proc|agent(?!:..\d)):/iu.test(text) ? null : parkX(`it writes ${text}, outside the project`);
  if (answer || !text || text.startsWith('/dev/') || text.startsWith('$') || (ctx.lost && !rooted(text))) return answer;
  const path = real(place(text, ctx));
  return inside(ctx.project, path) || isTemporary(path) ? null : park(`it writes ${text}, outside the project`);
}
/** A template copied to an `.env` shows nothing: null when none is there yet, undefined when it is about another file. */
function checkTemplate(text, ctx, keeps = false) {
  const path = place(text, ctx);
  if (ctx.lost || !/^\.env(?:\..+)?$/u.test(basename(path)) || /[$*?]/u.test(text) || !inside(ctx.project, real(dirname(path)))) return undefined;
  try { lstatSync(path); } catch { return null; }
  return keeps ? null : park(`it replaces ${text}, which is there already`);
}
/** Whether a pattern stands for everything at the top of the project, as `*` and `.[!.]*` do. */
const sweeps = (text, ctx) => !ctx.lost && /^[*?.[\]!^{},]*[*?][*?.[\]!^{},]*$/u.test(basename(text)) && real(dirname(place(text, ctx))) === ctx.project;
const EVERYTHING = 'it deletes what is in the project, with what is not committed';
/** Whether the folder is the one that this command made with `mktemp -d`. */
const inTemps = (text, ctx) => ctx.lost && !rooted(text) && !text.includes('..') && ctx.temps.has(/^\$\{?(\w+)\}?$/u.exec(ctx.named ?? '')?.[1]);
/** Deleting or moving away something outside the project and the temporary folders. */
function checkRemoval(word, ctx, moves = false) {
  if (word.text.length > 4096) return park('it deletes something this check cannot name');
  if (!moves && sweeps(word.text, ctx)) return park(EVERYTHING);
  const [, variable] = /^\$\{?(\w+)\}?(?:\/(?!.*\.\.)[\w.*?/-]*)?$/u.exec(word.text) ?? [];
  if (variable && ctx.temps.has(variable)) return null; // it holds what mktemp made
  if (inTemps(word.text, ctx) && !word.text.startsWith('$')) return null;
  if (word.text.includes('{}') || (ctx.lost && !rooted(word.text))) return park('it deletes something this check cannot name');
  if (word.dynamic && !/^[\w./-]*[*?][\w.*?/-]*$/u.test(word.text)) return park('it deletes something this check cannot name');
  const path = real(place(word.text, ctx));
  if (inside(ctx.project, path) ? path === ctx.project : !isTemporary(path)) return park(`it deletes or moves ${word.text}, outside the project`);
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
/** The same for a file that is going to run. */
function runText(path, ctx) {
  const own = inside(ctx.project, real(path)) && !ctx.written.has(real(path));
  if (own && (ctx.shell.loose || (ctx.shell.swapped && ctx.trail.length === 0))) return undefined;
  const text = textOf(path, ctx);
  return text === undefined && !isNew(path, ctx) ? null : text; // a large program that was here before the run
}
const UNKNOWN_TEXT = 'it runs a file that the same command makes or that is too large, and this check cannot tell what is in it';
/** What `printf` prints; it starts its format again while values are left. */
function printf([format = '', ...values]) {
  const wanted = format.replaceAll('%%', ''); // `%%` prints one percent sign and takes no value
  if (/%(?![sb])/u.test(wanted)) return undefined;
  const lines = (text) => text.replace(/\\n/gu, '\n').replace(/\\t/gu, '\t');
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
  // `sed -i 's/x/git push/' a.sh`: a file edited in place is unknown when the edit brings in the name of a program.
  if ((name === 'sed' || name === 'perl') && rest.some(({ text }) => /^-[a-zA-Z]*i|^--in-place/u.test(text)) && rest.some(({ text, dynamic }) => dynamic || /\b(?:git|gh|npm|push|publish|exec\w*|spawn\w*|system|subprocess|child_process|eval|sh|bash|rm|env)\b/u.test(text))) {
    for (const word of plain) if (!word.dynamic && typeof textOf(place(word.text, ctx), ctx) === 'string') put(word, undefined);
  }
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
  if (name === 'dd' || name === 'sort') for (const text of targetsOf(name, rest.map((word) => word.text))) put({ text, dynamic: text.includes('$') }, undefined);
  const tool = name === 'npx' ? rest.find((word) => !word.text.startsWith('-'))?.text : name;
  if (COMPILERS.has(tool)) {
    ctx.shell.built ??= new Map();
    const from = plain.filter((word) => /\.[cm]?[jt]sx?$/u.test(word.text)).map((word) => place(word.text, ctx));
    for (const [at, { text }] of rest.entries()) {
      const out = /^--(?:outfile|out-file|file)=(.+)$/u.exec(text)?.[1] ?? (/^(?:-o|--file|--out-file)$/u.test(rest[at - 1]?.text ?? '') ? text : null);
      if (out) ctx.shell.built.set(real(place(out, ctx)), from.filter((path) => path !== place(out, ctx)));
    }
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
    // `-t folder` names the folder first.
    const into = rest[rest.findIndex(({ text }) => /^(?:-[a-zA-Z]*t|--target-directory)$/u.test(text)) + 1];
    const target = name !== 'rsync' && plain.includes(into) && into !== rest[0] ? into : plain.at(-1);
    const isFolder = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };
    for (const from of plain.filter((word) => word !== target)) {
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
      if (text !== undefined || from.dynamic || ctx.written.has(real(source)) || !existsSync(origin ?? source)) for (const path of paths) put({ ...target, text: path }, text);
    }
  }
}

const first = (base, ends, ctx) => ends.map((end) => base + end).find((one) => typeof textOf(one, ctx) === 'string');
/** The file that a script means by `import './name'`: TypeScript is imported as `.js`. */
const ENDS = ['.js', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts', '.jsx'];
function scriptAt(base, ctx) {
  const { main } = existsSync(join(base, 'package.json')) ? manifestOf(base) : {};
  return first(base, ['', ...ENDS], ctx) ?? (typeof main === 'string' && resolve(base, main) !== resolve(base) ? scriptAt(resolve(base, main), ctx) : undefined)
    ?? first(base, ENDS.map((end) => `/index${end}`), ctx) ?? first(base.replace(/\.([cm]?)js(x?)$/u, '.$1ts$2'), [''], ctx);
}
const moduleAt = (base, ctx) => first(base, ['.py', '/__init__.py'], ctx);
/** The files of the project that a script brings in. */
function importsOf(path, ctx) {
  const text = textOf(path, ctx) ?? '';
  if (/\.py$/u.test(path)) {
    return [...text.matchAll(/^[ \t]*(?:from\s+(\.*)([\w.]*)\s+import\s+\(?([\w, ]*)|import\s+([\w., ]+))/gmu)].flatMap(([, dots, from, names, plain]) => {
      let folder = dirname(path);
      for (let up = 1; up < (dots?.length ?? 0); up += 1) folder = dirname(folder);
      const modules = plain ? plain.split(',').map((one) => one.trim().split(/\s/u)[0]) : [from, ...names.split(',').map((one) => [from, one.trim().split(/\s/u)[0]].filter(Boolean).join('.'))];
      return modules.filter(Boolean).map((one) => moduleAt(join(folder, one.replaceAll('.', '/')), ctx));
    }).filter(Boolean);
  }
  if (!/\.[cm]?[jt]sx?$/u.test(path)) return [];
  return once(kept.imports, text, () => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)['"](\.{1,2}\/[^'"\n]+)['"]/gu)].map(([, name]) => name))
    .map((name) => resolve(dirname(path), name))
    .map((base) => scriptAt(base, ctx))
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
/**
 * Whether a file is new or changed since the run started, or made by this very command. Without a start time every file is.
 * What an installer put into a folder of packages is not the agent's work.
 */
function isNew(path, ctx) {
  if (ctx.since === undefined || ctx.written.has(real(path))) return true;
  if (/\/(?:node_modules|site-packages)\//u.test(path)) return false;
  try { return statSync(path).ctimeMs >= ctx.since; } catch { return true; }
}
/** A script that is not shell. With new parts it is followed; an older one of the user's keeps a check of its words. */
function checkCodeFile(path, text, ctx, args = [], name = '') {
  ctx.files.add(path);
  const files = [...withImports(new Set([path]), ctx)];
  const language = languageOf(path, text, name);
  if (files.some((file) => isNew(file, ctx))) {
    if (language) {
      let said;
      const words = () => { said ??= [soften(checkOldCode(files, text, ctx))]; return said[0]; };
      ctx.shell.words.push(words);
      return worst([follow(text, ctx, { file: real(path), language, args, words }), isNew(path, ctx) ? null : words()]);
    }
    if (isNew(path, ctx) && OTHER_STARTS.test(text)) return worst([checkCode(text, ctx), park('it may start a program, and this check does not read its language')]);
  }
  const answer = checkOldCode(files, text, ctx);
  if (answer?.verdict !== 'refuse' || !language) return answer;
  const seen = follow(text, ctx, { file: real(path), language, args });
  return seen?.verdict === 'refuse' ? seen : soften(answer);
}
/** The words of a script, and of those of its imports that start a program or hand a command to one that does. */
function checkOldCode(files, text, ctx) {
  const others = files.slice(1).map((file) => textOf(file, ctx) ?? '');
  const starts = [text, ...others].some((one) => STARTS_PROGRAMS.test(one));
  const said = others.map((one, at) => [one, files[at + 1]]).filter(([one]) => STARTS_PROGRAMS.test(one) || (starts && HANDS_RISKY.test(one)));
  return worst([[text, files[0]], ...said].map(([one, file]) => checkWordsOf(one, file, ctx)));
}
/** The words of a file without its comments, which never run. When the file cannot be read to its end, all of its words count. */
const checkWordsOf = (text, file, ctx) => once(kept.words, text, () => {
  const answer = checkCode(text, ctx);
  const language = answer && languageOf(file, text, '');
  if (!language) return answer;
  try { return checkCode(uncommented(text, language === 'python' ? 'python' : /\.[cm]?tsx?$/u.test(file) ? 'typed' : 'js', ctx.budget.until), ctx); } catch { return answer; }
});
/** Nobody can approve a refusal, so words alone only hold a script; what it is seen to open or print refuses it. */
const soften = (answer) => (answer?.verdict === 'refuse' ? park(`${answer.reason}, going by its words`) : answer);

// Code that is not shell ---------------------------------------------------------------------------------------------

const OTHER_STARTS = /\b(?:system|exec|spawn|popen\d?|shell_exec|passthru|proc_open|do shell script|Open3|qx|eval)\b|`/u; // Ruby, Perl, PHP and the like
const CODE_LIMIT = 800_000; // characters of scripts in one call
// What the words alone of a followed script say counts once the call is held for something: `shell.words`.
function languageOf(path, text, name) {
  if (/\.py$/u.test(path) || /^python/u.test(name) || (!/\.\w+$/u.test(path) && /^#!.*\b(?:python|uv\b)/u.test(text))) return 'python';
  return /\.[cm]?[jt]sx?$/u.test(path) || /^(?:node|bun|deno|tsx|ts-node)$/u.test(name) || /^#!.*\b(?:node|bun|deno|tsx)\b/u.test(text) ? 'js' : null;
}
/** Whether `tmp_path` is what pytest gives a test: its own new folder, unless this file or a `conftest.py` may say otherwise. */
const OWN_FIXTURE = /def\s+tmp_path\b|['"]tmp_path['"]|import[^\n]*(?:\*|\btmp_path\b)|^\s*tmp_path\s*(?:,|=|:|$)|pytest_plugins/mu;
function isPytest(file, code, ctx) {
  if (!/(?:^test_.*|_test)\.py$/u.test(basename(file)) || OWN_FIXTURE.test(code)) return false;
  for (let folder = dirname(file); inside(ctx.project, folder); folder = dirname(folder)) {
    const text = textOf(join(folder, 'conftest.py'), ctx);
    if (text !== null && OWN_FIXTURE.test(text ?? 'import *')) return false;
  }
  return inside(ctx.project, file);
}
/** Goes through a script, and judges what it does as if it had been typed. */
let local; // whether cells opened local pages only
function follow(code, ctx, { file = null, language, args = [], prints = false, cell = false, words = () => null }) {
  const { budget } = ctx;
  budget.code += code.length;
  if (budget.code > CODE_LIMIT) return park('its scripts are too large for this check');
  if (!file) ctx.shell.words.push(() => soften(checkCode(code, ctx, { inline: true, prints })));
  const here = { ...ctx, inits: new Set(), depth: ctx.depth + 1 };
  const inFolder = (path) => (isAbsolute(path) ? path : resolve(ctx.cwd, path));
  let found;
  try {
    found = started(code, {
      kind: language, file, args, prints, cell, local, pytest: Boolean(file) && isPytest(file, code, ctx), home: ctx.home, tmp: tmpdir(), until: budget.until, old: Boolean(file) && !isNew(file, ctx),
      read: (path) => (ctx.lost || checkPath(path, ctx, false) ? null : textOf(place(path, ctx), ctx)),
      bring: (name, from, python, more = []) => {
        const folders = [from ? dirname(from) : ctx.cwd, ctx.cwd, ...more.map((folder) => place(folder, ctx))];
        let path;
        if (python) {
          const [, dots, rest] = /^(\.*)(.*)$/u.exec(name);
          if (dots) folders.splice(0, 2, resolve(folders[0], '../'.repeat(dots.length - 1) || '.'));
          path = folders.map((folder) => moduleAt(join(folder, rest.replaceAll('.', '/')), here)).find(Boolean);
        } else if (name.startsWith('#')) {
          const folder = above(folders[0], ctx, (one) => existsSync(join(one, 'package.json')));
          const { imports } = manifestOf(folder);
          const to = JSON.stringify(imports?.[name] ?? Object.entries(imports ?? {}).find(([key]) => key.endsWith('*') && name.startsWith(key.slice(0, -1)))?.[1] ?? '').match(/"(\.\/[^"]*)"/u)?.[1];
          path = to && scriptAt(resolve(folder, to.replace('*', () => name.slice(name.indexOf('/') + 1))), here);
        } else path = python === null ? inFolder(name) : scriptAt(resolve(folders[0], name), here);
        if (!path) return null;
        const text = textOf(path, here);
        if (text === null) return null;
        ctx.files.add(path);
        if (!budget.seen.has(path)) budget.code += text?.length ?? 0;
        budget.seen.add(path);
        return { path, text: budget.code > CODE_LIMIT ? undefined : text, old: !isNew(path, ctx) };
      },
    });
  } catch (error) {
    if (language === 'python' && ctx.expands) return follow(code.replace(/\$\{?(\w+)\}?/gu, ' shell_$1 '), { ...ctx, expands: false }, { file, language, args, prints });
    return park(`this check cannot follow its code: ${error.message}`);
  }
  ctx.local = found.local;
  let named; // the first secret file that the script names, looked for once
  const secret = () => (named ??= [...found.texts].find((text) => text && !/\s/u.test(text) && checkPath(text, ctx, false)) ?? '');
  const left = found.partly ? words() : null; // not all of it was gone through, so its words count too
  return worst([left, ...found.deeds.map((deed) => (performance.now() > budget.until ? park('it is too large for this check') : judge(deed, here, secret, found.texts)))]);
}
/** Of an imported function that nobody calls, a step that depends on what it would be given is no step yet. */
function judge(deed, ctx, secret, texts) {
  const answer = checkDeed(deed, ctx, secret, texts);
  return deed.idle && answer?.tier === 'approve' && /\$UNKNOWN/u.test(deed.command ?? deed.path ?? '') ? null : answer;
}
/** The files with secrets in and under a folder of the project, or null when this check cannot tell what will be there. */
function secretsIn(path, ctx) {
  const from = path.slice(0, path.search(/[$*]/u));
  const top = place(from.endsWith('/') || !from ? from || '.' : dirname(from), ctx);
  if (path.includes('$') || path.includes('..') || ctx.lost || !inside(ctx.project, real(top)) || ctx.written.size > 0 || ctx.copies.length > 0 || ctx.shell.loose || ctx.shell.swapped) return null;
  const names = [];
  const folders = [top];
  let left = 3000;
  try {
    for (const folder of folders) {
      for (const one of readdirSync(folder, { withFileTypes: true })) {
        if ((left -= 1) < 0) return null;
        if (one.isDirectory() && !['.git', 'node_modules'].includes(one.name)) folders.push(join(folder, one.name));
        if (!one.isDirectory() && checkPath(join(folder, one.name), ctx, false)) names.push(one.name);
      }
    }
  } catch { return null; }
  return names;
}
/** `grep -r API_KEY .` prints the lines of `.env` too. Only what is there now and would be shown counts. */
function checkSearch(name, words, ctx, piped) {
  const rg = name === 'rg';
  const flags = [];
  const [patterns, kept, skipped, roots] = [[], [], [], []];
  const args = words.map((word) => word.text);
  for (let at = 0; at < args.length; at += 1) {
    const [, long, joined] = /^--([\w-]+)(?:=([^]*))?$/u.exec(args[at]) ?? [];
    let [flag, value] = [long, joined];
    if (!long && /^-[^-]/u.test(args[at])) {
      const cut = args[at].slice(1).search(rg ? /[efgmtTABCMEjr]/u : /[efmABCdD]/u);
      flags.push(...args[at].slice(1, cut < 0 ? undefined : cut + 1));
      if (cut < 0) continue;
      [flag, value] = [args[at][cut + 1], args[at].slice(cut + 2) || undefined];
    } else if (!long) { if (args[at] !== '--') roots.push(args[at]); continue; }
    if (value === undefined && (flag.length === 1 || /^(?:regexp|file|glob|iglob|type|type-not|include|exclude|exclude-dir|max-count|context|after-context|before-context)$/u.test(flag))) value = args[at += 1] ?? '';
    if (flag === 'e' || flag === 'regexp') patterns.push(value);
    else if (/^(?:g|i?glob)$/u.test(flag)) (value.startsWith('!') ? skipped : kept).push(value.replace(/^!/u, ''));
    else if (flag === 'include') kept.push(value);
    else if (flag === 'exclude') skipped.push(value);
    else flags.push(flag);
  }
  const has = (...some_) => some_.some((flag) => flags.includes(flag));
  const all = flags.filter((flag) => ['u', 'unrestricted'].includes(flag)).length;
  if (rg ? !(all > 1 || (has('hidden', '.') && (all > 0 || has('no-ignore', 'no-ignore-vcs')))) || has('t', 'type') : !has('r', 'R', 'recursive', 'dereference-recursive')) return null;
  if (has('l', 'L', 'c', 'q', 'files-with-matches', 'files-without-match', 'count', 'quiet', 'silent', 'files')) return null;
  if (patterns.length === 0) patterns.push(roots.shift() ?? '');
  const any = has('i', 'ignore-case', 'S', 'smart-case');
  if (!patterns.some((one) => /^[\s.*^$=]*$/u.test(one) || (any ? /(?:api|access|private|secret)[-_. ]?key|token|secret|passw|_url/iu : /KEY|TOKEN|SECRET|PASSW|CREDENTIAL|_URL/u).test(one))) return null;
  if (rg && piped && roots.length === 0) return null; // it reads what comes in
  const folders = (roots.length > 0 ? roots : ['.']).map((root) => place(root.replace(/^\$(?:PWD|\{PWD\})(?=\/|$)/u, '.'), ctx)).filter(isFolder);
  let left = 5000;
  for (const folder of ctx.lost ? [] : folders) {
    let inIt;
    try { inIt = readdirSync(folder, { withFileTypes: true }); } catch { continue; }
    for (const one of inIt) {
      if ((left -= 1) < 0) return null;
      if (one.isDirectory()) { if (!['.git', 'node_modules'].includes(one.name)) folders.push(join(folder, one.name)); } else if (secretName(one.name) && !skipped.some((skip) => fits(basename(skip), one.name)) && (kept.length === 0 || kept.some((keep) => fits(basename(keep), one.name)))) {
        return refuse(`it also searches ${relative(ctx.project, join(folder, one.name))}, which holds secrets; leave it out with ${rg ? `-g '!${one.name}'` : `--exclude='${one.name}'`}, or name the folder to search`);
      }
    }
  }
  return null;
}
function checkDeed(deed, ctx, secret, texts) {
  const { path, command } = deed;
  if (deed.do === 'lost') return (deed.never ? refuse : park)(deed.why);
  if (deed.do === 'run') {
    const answer = checkCommand(command, { ...ctx, started: true, sure: deed.sure });
    return answer ?? (/^(?:cat|head|tail|less|bat|base64|xxd|strings) .*"\$UNKNOWN\d*"/u.test(command) && secret() ? park(`it may open ${secret()}, which it names`) : null);
  }
  if (deed.do === 'talk') {
    // Only a look: nothing says that these words are run.
    const apart = { ...ctx, written: new Map(ctx.written), copies: [...ctx.copies], moved: { ...ctx.moved }, temps: new Set(ctx.temps), folders: new Map(ctx.folders), files: new Set() };
    const answer = checkCommand(deed.verb && !command.startsWith(deed.verb) ? `${deed.verb} ${command}` : command, apart);
    return answer?.tier === 'x' || (answer?.verdict === 'park' && COMMITS.test(command)) ? { ...answer, reason: `it hands "${command.slice(0, 80)}" to something this check cannot see: ${answer.reason}` } : null;
  }
  const dynamic = /[$*?]/u.test(path);
  const own = path.includes('litpi-made-') && !path.includes('..') && isTemporary(real(place(path, ctx))); // in a folder the script just made
  if (own && deed.do !== 'write') return null;
  // `startsWith('.e')` over the names of a folder picks a secret out by its first letters.
  const start = deed.do === 'read' && path.endsWith('*') && [...texts].find((text) => /^\.[a-z]+$/u.test(text) && text !== '.git' && SECRET_NAMES.some((name) => name !== text && name.startsWith(text)));
  if (start) {
    const found = secretsIn(path, ctx);
    if (found !== null && found.length === 0) return null; // it can only pick what is there
    const said = `it opens files whose names it picks by "${start}", which fits a file with secrets`;
    return found?.some((name) => name.startsWith(start)) ? refuse(said) : park(said);
  }
  if (deed.do === 'read') return checkPath(path, ctx, false) ?? (deed.whole && secret() ? park(`it may open ${secret()}, which it names`) : null);
  if (deed.do === 'remove') {
    if (deed.moves && path.startsWith('$')) return null; // it is still there under its new name, and that is checked too
    // `data.json.$pid.tmp`: moved into place, or cleaned up by the script that wrote it.
    if (path.includes('$') && !path.includes('..') && (deed.moves || (deed.made && /\.(?:tmp|temp|part)$/u.test(path)))) {
      const start = path.slice(0, path.indexOf('$'));
      if (!start || inTemps(start, ctx) || (!ctx.lost && isOwn(place(`${start}x`, ctx), ctx))) return checkPath(path, ctx, true);
    }
    return checkPath(path, ctx, true) ?? checkRemoval({ text: path, dynamic }, ctx);
  }
  const fresh = deed.copies ? checkTemplate(path, ctx) : undefined;
  const answer = own ? null : fresh !== undefined ? fresh : checkWrite(path, ctx) ?? (deed.whole && secret() ? park(`it may change ${secret()}, which it names`) : null);
  if (answer || deed.keeps) return answer;
  if (dynamic || (ctx.lost && !rooted(path))) {
    // It may have written any file, so what this command runs afterwards is unknown when there is something to fear in it.
    ctx.shell.loose ||= (deed.body === undefined ? [...texts] : [deed.body]).some((text) => STARTS_PROGRAMS.test(text) || RISKY.test(text));
    return null;
  }
  const to = real(place(path, ctx));
  const old = deed.more ? textOf(to, ctx) ?? '' : '';
  const body = deed.body === undefined || old === undefined ? undefined : old + deed.body;
  if (MANIFEST.test(basename(to)) && body) {
    const [now, next] = [read(to) ?? '', body].map((text) => VERSION.exec(text)?.[1]);
    if (now && next && now !== next) return parkX(`it changes the version from ${now} to ${next}`);
  }
  ctx.written.set(to, body);
  return null;
}

const GAP = '[\\s\'"`,\\[\\]()]+';
const GIT = `git${GAP}(?:(?:-[Cc]${GAP}[\\w.$/{}=~][\\w.$/{}=~-]*|-[\\w.=/-]+)${GAP})*`;
const COMMITS = new RegExp(`\\b${GIT}(?:commit|merge|cherry-pick|revert|pull|am)\\b`, 'u');
const RISKY = new RegExp(`\\b(?:${GIT}(?:push|tag|reset|rebase)|(?:npm|pnpm|yarn|bun|cargo)${GAP}(?:publish|unpublish)|npm${GAP}version|gh${GAP}(?:release|pr|repo|api|issue|workflow)|twine${GAP}upload)\\b`, 'u');
const HANDS_RISKY = new RegExp(`[([]\\s*['"\`]${RISKY.source}`, 'u'); // `sh('git push')`, and not a text that talks about it
const PRINTS_ENV = /(?:console\.\w+|print|JSON\.stringify|pprint|json\.dumps(?=\(\s*dict\())\(\s*(?:(?:json\.dumps|JSON\.stringify|dict)\(\s*)*(?:process\.env|os\.environ)\s*[,)]/u;
const SECRET_IN_ENV = /(?:process\.env|os\.environ|os\.getenv)[^\n;]{0,12}?\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|CREDENTIAL|PRIVATE_KEY)/iu;
const PRINTS_SECRET = new RegExp(`(?:console\\.\\w+|print|JSON\\.stringify|stdout\\.write)\\([^\\n;]{0,2000}?${SECRET_IN_ENV.source}`, 'iu');
const READS_SECRET = /(?:readFile\w*|open|read_text|Path|readFileSync)\([^)\n]{0,2000}(?:\.env(?:\.(?!example|sample|template|dist)[\w.-]+)?['"`]|\.ssh\/|\.npmrc|\.netrc|\.aws\/|auth\.json)/u;
const DELETES = /\b(?:rmtree|rmSync|rmdirSync|unlinkSync|removedirs|fs\.rm|fs\.unlink|promises\.rm|os\.remove|os\.unlink|os\.rmdir)\(\s*(?:(['"`])([^'"`\n]*)\1)?/gu;
const TOUCHES_CONFIG = /\.(?:pi|omp|litpi)\/|LITPI_HOME/u;
const WRITES = /write|append|unlink|rename|\brm\b|rmSync|remove|copyFile|symlink|open\([^)]*['"][wa]/u;

/**
 * The words of code that is not followed: older scripts, other languages, and code that could not be read.
 * `inline` is code written into the call itself, which is read more strictly than a file; `prints` is `node -p`.
 */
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
const WRITERS = new Set(['tee', 'touch', 'mkdir', 'cp', 'mv', 'ln', 'install', 'rsync', 'truncate']);
const HOLDS = new Set(['git', 'gh', 'npm', 'pnpm', 'yarn', 'npx', 'env', 'sudo', 'eval', 'cargo', 'docker', 'make']);
const REMOVERS = new Set(['rm', 'rmdir', 'shred', 'trash', 'unlink', 'rimraf', 'del', 'del-cli', 'trash-cli']);
/** The files and folders that a program changes besides those that every word of it names. */
function targetsOf(name, args) {
  const after = (flags) => args.flatMap((arg, at) => (flags.test(args[at - 1] ?? '') ? [arg] : []));
  const plain = args.filter((arg) => arg && !arg.startsWith('-'));
  if (name === 'dd') return args.filter((arg) => arg.startsWith('of=')).map((arg) => arg.slice(3));
  if (name === 'curl') return [...after(/^(?:-[a-zA-Z#]*o|--output|--output-dir)$/u), ...args.flatMap((arg) => /^--output(?:-dir)?=(.+)$/u.exec(arg)?.[1] ?? [])];
  if (name === 'wget') return [...after(/^(?:-[a-zA-Z]*[OP]|--output-document|--directory-prefix)$/u), ...args.flatMap((arg) => /^--(?:output-document|directory-prefix)=(.+)$/u.exec(arg)?.[1] ?? [])];
  if (['tar', 'bsdtar', 'gtar'].includes(name)) return /^-?[a-zA-Z]*x|^--extract/u.test(args[0] ?? '') ? [...after(/^(?:-C|--directory)$/u), ...args.flatMap((arg) => /^--directory=(.+)$/u.exec(arg)?.[1] ?? [])] : [];
  if (name === 'unzip') return after(/^-d$/u);
  if (name === 'sort') return after(/^(?:-o|--output)$/u);
  if (name === 'sed' && args.some((arg) => /^(?:-\w*i|--in-place)/u.test(arg))) return args.some((arg) => /^-\w*[ef]$/u.test(arg)) ? plain.filter((arg) => !after(/^-\w*[ef]$/u).includes(arg)) : plain.slice(1);
  if (name === 'perl' && args.some((arg) => /^-\w*i/u.test(arg))) return plain.filter((arg) => !after(/^-\w*e$/u).includes(arg));
  if (name === 'chmod' || name === 'chown') return plain.slice(1);
  if (name === 'patch') return plain;
  return name === 'prettier' && args.some((arg) => ['--write', '-w'].includes(arg)) ? plain : [];
}
const AGENTS = new Set(['pi', 'omp', 'pi-coding-agent', 'claude', 'claude-code', 'codex', 'gemini', 'gemini-cli', 'opencode', 'opencode-ai', 'aider', 'aider-chat', 'cursor-agent', 'grok', 'hermes', 'agy', 'muse', 'goose', 'amp', 'qwen', 'crush', 'copilot', 'droid', 'auggie', 'cline']);
const AGENT_CALM = /^(?:--version|-v|-V|--help|-h|help|list|--list-models|version|doctor|completion|(?:mcp|plugins?|extensions?|skills?|features|agents) (?:list|ls|get|validate|--help))\b/u; // they start no work
const TYPISTS = new Set(['tmux', 'screen', 'herdr', 'expect']); // they can type into another terminal
const ANSWERS = /\blit\s+(?:approve|deny|skip-row|cancel|undo)\b/iu;
// Flags of an interpreter or a shell whose value is the next word.
const TAKES_VALUE = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '--env-file', '--env-file-if-exists', '--conditions', '--test-reporter', '--test-reporter-destination', '--test-name-pattern', '--preload', '-o', '+o', '-O', '+O', '--rcfile', '--init-file']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'source', '.']);
const INTERPRETERS = /^(?:node|bun|deno|tsx|ts-node|python[\d.]*|ruby|perl|php|osascript|uv|pwsh)$/u;
const RELEASERS = new Set(['semantic-release', 'release-it', 'np', 'standard-version', 'bumpversion', 'bump2version', 'bump-my-version', 'goreleaser', 'vercel', 'heroku', 'flyctl', 'fly', 'gh-pages']);
// `__proto__: null` here and in `unwrap`: a program may be called `constructor` or `toString`, names every object already has.
const X_WORDS = {
  __proto__: null,
  docker: ['push', 'login', '--push'], podman: ['push'], hatch: ['publish', 'version'], flit: ['publish'], pdm: ['publish'], maturin: ['publish', 'upload'], mvn: ['deploy'], gradle: ['publish'], gradlew: ['publish'], cargo: ['publish', 'yank', 'login', 'owner'], twine: ['upload'], poetry: ['publish', 'version'],
  gem: ['push', 'yank'], vsce: ['publish', 'unpublish'], ovsx: ['publish'],changeset: ['publish', 'version', 'tag'], lerna: ['publish', 'version'], netlify: ['deploy'], firebase: ['deploy'],
  wrangler: ['deploy', 'publish'], terraform: ['apply', 'destroy'], tofu: ['apply', 'destroy'], kubectl: ['apply', 'delete', 'create', 'replace', 'patch', 'scale'],
  helm: ['install', 'upgrade', 'uninstall'], pi: ['install', 'remove', 'update'], omp: ['plugin', 'install', 'update', 'config'], brew: ['install', 'uninstall', 'upgrade'], crontab: ['-e', '-r', '-'], launchctl: ['load', 'unload', 'bootstrap', 'bootout'],
};
const SECRET_COMMANDS = /^(?:gh auth token|gh auth status .*(?:-t|--show-token)|security (?:find-|dump-keychain|export)|npm token|op (?:read|item get)|pass show|aws configure (?:get|export-credentials)|gcloud auth .*print|gcloud secrets versions access|(?:npm|pnpm|yarn) config (?:get .*(?:_auth|token|password)|(?:ls|list) .*(?:-l|--long))|kubectl get secrets?\b|aws (?:secretsmanager get-secret|sts get-session-token|ssm get-parameter.*--with-decryption)|vault (?:kv get|read)|doppler secrets|az account get-access-token|docker(?: |-)compose (?:--?(?:[pf]|file|profile|project-name|project-directory|env-file|ansi|parallel|progress) \S+ |-(?!-?(?:[pf]|file|profile|project-name|project-directory|env-file|ansi|parallel|progress) )\S+ )*config(?! .*(?:-q|--quiet|--services|--images|--volumes|--profiles)\b)|launchctl getenv .*(?:TOKEN|SECRET|PASSW|KEY)|git credential|heroku auth:token)/u;
// `$MAX_TOKENS` and its kin are numbers, and `${TOKEN:+set}` says only whether there is one.
const SECRET_NAME = /\$\{?(?!(?<=\{)\w+:?\+)(?!(?:MAX|MIN|NUM|TOTAL|INPUT|OUTPUT)_(?:\w+_)?TOKENS\b)\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|CREDENTIAL|PRIVATE_KEY)\w*/iu;

const GIT_FREE = new Set(['status', 'log', 'diff', 'show', 'blame', 'annotate', 'grep', 'ls-files', 'ls-tree', 'ls-remote', 'rev-parse', 'rev-list', 'describe', 'shortlog', 'cat-file', 'merge-base', 'name-rev', 'show-ref', 'for-each-ref', 'check-ignore', 'check-attr', 'diff-tree', 'diff-index', 'diff-files', 'range-diff', 'count-objects', 'var', 'version', 'help', 'fetch', 'add', 'stage', 'mv', 'rm', 'init', 'clone', 'apply', 'worktree', 'bisect', 'archive', 'format-patch', 'hash-object', 'fsck', 'whatchanged', 'cherry', 'submodule', 'sparse-checkout', 'notes', '--version', '--help']);
// Settings of git that name a program to start.
const GIT_RUNS = /^(?:alias\..*|pager\..*|core\.(?:pager|editor|sshcommand|fsmonitor|hookspath|askpass|gitproxy|alternaterefscommand)|sequence\.editor|diff\..*(?:external|textconv|command)|diff\.external|difftool\..*|mergetool\..*|merge\..*\.driver|filter\..*|credential\..*|gpg\..*program|browser\..*|include(?:if)?\..*|url\..*|remote\..*\.(?:uploadpack|receivepack|vcs|proxy)|uploadpack\..*|protocol\..*|init\.templatedir|interactive\.difffilter|man\..*|web\..*|ssh\.variant|trailer\..*|submodule\..*update|receive\..*|sendemail\..*)$/iu;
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
  let named = lost ? ctx.named : null; // a folder that has only a variable for its name
  let at = 0;
  for (; at < args.length && args[at].startsWith('-') && !['--version', '--help'].includes(args[at]); at += 1) {
    if (args[at] === '-C') {
      at += 1;
      if (words[at]?.dynamic && !(words[at].quoted && /^\$UNKNOWN\d/u.test(args[at])) && !(ctx.started && args[at].startsWith('$'))) return park('it runs git in a folder this check cannot name');
      if (words[at]?.dynamic) [lost, named] = [true, args[at]];
      else {
        cwd = place(args[at] ?? '.', { ...ctx, cwd });
        if (lost && rooted(args[at] ?? '.')) lost = false;
        else if (lost) named = `${named}/${args[at]}`;
      }
    } else if (args[at] === '-c') {
      at += 1;
      if (/^alias\./iu.test(args[at] ?? '')) return park('it makes up a git command');
      const [, key, value] = /^([^=]*)=?(.*)$/su.exec(args[at] ?? '');
      if (GIT_RUNS.test(key) && !/^(?:|cat|less|true|false|:|\/dev\/null)$/u.test(value)) return park('it lets git start another program');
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
  if (rest.some((arg) => /^--(?:upload-pack|receive-pack|exec)\b/u.test(arg)) && ['fetch', 'pull', 'clone', 'ls-remote', 'push', 'archive'].includes(name)) return name === 'push' ? parkX('git push sends commits to a server') : park('it lets git start another program');
  if (ctx.started) {
    // A script that makes a repository in a new or an unnamed folder, as tests do, may commit there.
    const at_ = lost ? named : real(cwd);
    const target = rest.filter((arg, i) => !arg.startsWith('-') && !['-b', '--initial-branch', '--template', '--object-format', '--depth', '--branch', '-c', '-o'].includes(rest[i - 1])).at(name === 'clone' ? 1 : 0);
    const folder = !target || target === '.' ? at_ : target.startsWith('$') ? target : lost ? `${at_}/${target}` : real(place(target, { ...ctx, cwd }));
    if ((name === 'init' || (name === 'clone' && target)) && ctx.sure && /^\$UNKNOWN|\/[^/]*litpi-made-/u.test(folder ?? '')) {
      ctx.inits.add(folder);
      return null;
    }
    if (ctx.inits?.has(at_) && !elsewhere && !['push', 'config', 'submodule', 'bisect'].includes(name)) return null;
    if (ctx.inits?.has(at_) && name === 'config' && !has('--global', '--system', '--file', '-f') && !GIT_RUNS.test(plain[0] ?? '')) return null;
  }
  if (['checkout', 'restore', 'switch', 'rm', 'mv', 'apply', 'stash', 'clean'].includes(name) && !lost && !isOwn(cwd, ctx) && !(name === 'stash' && ['list', 'show'].includes(plain[0]))) return park(`it changes files in ${cwd}, outside the project`);
  if (name === 'rm' && !has('--cached') && rest.some((arg) => arg === '--force' || /^-[a-z]*f/u.test(arg))) return park('it deletes files even when their changes are not saved');
  if (name === 'apply') {
    const files = plain.flatMap((file) => [...(textOf(place(file, { ...ctx, cwd }), ctx) ?? '').matchAll(/^\+\+\+ (?:b\/)?(\S+)/gmu)].map(([, one]) => one));
    for (const file of files) ctx.written.set(real(place(file, { ...ctx, cwd })), undefined);
    if (files.length === 0) ctx.shell.swapped = true;
  }
  if (name === 'stash' && ['pop', 'apply'].includes(plain[0])) { ctx.moved.files = true; ctx.shell.swapped = true; }
  if (['add', 'stage'].includes(name)) return plain.length > 5000 ? park('it is too large for this check') : worst(plain.map((arg) => checkPath(arg, { ...ctx, cwd }, false)));
  if (name === 'push') return has('--dry-run', '-n') ? null : parkX('git push sends commits to a server');
  if (name === 'tag') return !has('-d', '--delete', '-f', '--force', '-a', '--annotate', '-s', '--sign', '-m', '-F', '-u') && (plain.length === 0 || has('-l', '--list', '-n', '--contains', '--points-at', '--merged', '-v', '--verify')) ? null : parkX('git tag makes or removes a tag');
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
    if (!writes && (values.length <= 1 || rest.some((arg) => /^(?:-l|--list|--get.*)$/u.test(arg)) || ['get', 'list'].includes(values[0]))) {
      const keys = ['get', 'list'].includes(values[0]) ? values.slice(1) : values;
      if (keys.some((key) => /extraheader|passw|token|secret|credential|cookie|helper/iu.test(key))) return refuse('git keeps secrets under that name');
      const all = has('-l', '--list') || values[0] === 'list' || (has('--get-regexp', '--regexp') && !/[a-z]{3}/iu.test(keys[0] ?? ''));
      if (all && !has('-f', '--file', '--name-only') && !rest.some((arg) => arg.startsWith('--file='))) return refuse('all git settings together can hold secrets; read one by its name');
      return keys.length > 1 ? park('it asks git for more than one setting') : null;
    }
    return has('--global', '--system') ? parkX('it changes the git settings of this computer') : park('it changes the git settings of the repository');
  }
  if (name === 'worktree' && plain[0] === 'remove') return worst(plain.slice(1).map((text) => checkRemoval({ text, dynamic: /[$*?]/u.test(text) }, { ...ctx, cwd, lost })));
  if (['checkout', 'switch', 'restore'].includes(name)) {
    // This check runs before the command does, so from here on it no longer knows which branch a commit lands on.
    if (name !== 'restore' && !rest.includes('--')) ctx.moved.branch = true;
    if (name !== 'restore' && has('-B', '-C', '--force-create')) return parkX('it can move a branch that exists');
    if (name !== 'restore' && !rest.includes('--') && (!has('-b', '-c', '--create') || plain.length > 1)) ctx.moved.files = true; // a new branch may start elsewhere
    if (name === 'restore' && has('--staged', '-S') && !rest.some((arg) => /^(?:--worktree|-[A-Z]*W)/u.test(arg))) return null; // it only takes files out of the next commit
    if (has('--force', '--discard-changes', '.') || rest.some((arg) => /^(?:-[a-zA-Z]*f|:|--pathspec-from-file)/u.test(arg))) return park('it can throw away changes that are not saved');
    const named = rest.includes('--') ? rest.slice(rest.indexOf('--') + 1) : name === 'restore' ? plain : null;
    // Without `--` a word may be a branch or a file; git takes what is there.
    const files = named ?? (name === 'switch' || has('-b', '--orphan', '-t', '--track', '--detach') ? [] : plain);
    for (const file of files) {
      const path = place(file, { ...ctx, cwd });
      const here = existsSync(path);
      if (named || here) ctx.written.set(real(path), undefined);
      // Git alone knows whether the file has changes, and whose they are. A file that is gone has none.
      const unsure = lost || /[*?[]/u.test(file) || (named && file.includes('$'));
      if ((here || unsure) && !(lost ? !named || rooted(file) || inTemps(file, { ...ctx, lost, named: ctx.named }) : isTemporary(real(path)))) return park(`it can throw away changes in ${file} that are not saved`);
    }
    return null;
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
/** The scripts of a package as this command leaves them, or undefined when it changes the file in a way this check cannot see. */
function scriptsOf(folder, ctx) {
  const path = real(join(folder, 'package.json'));
  if (!ctx.written.has(path)) return manifestOf(folder).scripts ?? {};
  try { return { ...JSON.parse(ctx.written.get(path)).scripts }; } catch { return undefined; }
}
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

/** `npm pkg set scripts.x=y`: the scripts as they are afterwards. */
function setScripts([, ...sets], folders, ctx) {
  for (const folder of folders) {
    const scripts = scriptsOf(folder, ctx);
    if (!sets.some((word) => /^scripts\b/u.test(word.text) || word.dynamic)) continue;
    const known = scripts && sets.every((word) => !word.dynamic && /^(?:(?!scripts\b)[\w.-]+|scripts\.[\w:-]+)=/u.test(word.text));
    if (known) for (const { text } of sets) { const [, key, value] = /^scripts\.([^=]+)=([^]*)$/u.exec(text) ?? []; if (key) scripts[key] = value; }
    ctx.written.set(real(join(folder, 'package.json')), known ? JSON.stringify({ scripts }) : undefined);
  }
  return null;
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
  if (!sub) return name === 'yarn' && !args.some((arg) => /^(?:-v|-h|--version|--help)$/u.test(arg)) ? checkPackageManager('yarn', [{ text: 'install', dynamic: false }, ...words], ctx) : null;
  if (kept[0].dynamic || (['run', 'run-script'].includes(sub) && kept[1]?.dynamic)) return park('the script it runs is not written out');
  if (name === 'yarn' && sub === 'npm') return checkPackageManager('npm', words.slice(args.indexOf('npm') + 1), { ...ctx, cwd });
  if (name === 'yarn' && sub === 'workspace' && !target) return null;
  if (name === 'yarn' && sub === 'workspace') return checkPackageManager('yarn', [{ text: `--workspace=${target}`, dynamic: false }, ...words.slice(args.indexOf(target) + 1)], { ...ctx, cwd });
  if (name === 'yarn' && sub === 'workspaces') {
    const at = args.findIndex((arg) => ['run', 'npm', 'exec'].includes(arg));
    return at < 0 ? null : checkPackageManager('yarn', [{ text: '--workspaces', dynamic: false }, ...words.slice(at)], { ...ctx, cwd });
  }
  // Of a copy that the same command makes, the scripts are read where they come from.
  const source = sourceOf(join(cwd, 'package.json'), ctx);
  if (source) cwd = dirname(source);
  // In a folder this check cannot name, it reads the scripts of every package it knows.
  const folders = wanted !== undefined || lost ? workspaces(cwd, wanted, ctx) : [above(cwd, ctx, (folder) => existsSync(join(folder, 'package.json')))];
  const run = (names) => worst(folders.flatMap((folder) => {
    const scripts = scriptsOf(folder, ctx);
    ctx.files.add(join(folder, 'package.json'));
    if (!scripts) return [park(UNKNOWN_TEXT)];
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
  if (sub === 'pkg') return ['set', 'delete'].includes(target) && plain.slice(2).some((word) => /^version\b/u.test(word)) ? parkX('it changes the version number') : setScripts(kept.slice(1), folders, ctx);
  if (['config', 'set'].includes(sub) && (sub === 'set' || ['set', 'delete', 'edit'].includes(target))) return parkX('it changes the settings of this computer');
  const installs = ['install', 'i', 'add', 'remove', 'uninstall', 'update', 'link', 'rm', 'up', 'upgrade'].includes(sub) || (['npm', 'pnpm'].includes(name) && ['in', 'r', 'un', 'unlink', 'ln'].includes(sub));
  if (name === 'yarn' && sub === 'global') return ['add', 'remove', 'upgrade', 'upgrade-interactive'].includes(target) ? park('it installs a program for the whole computer') : null;
  if (installs) {
    if (args.some((arg) => ['-g', '--global', '--location=global'].includes(arg)) || (['link', 'ln'].includes(sub) && !target)) return park('it installs a program for the whole computer');
    if (!lost && !isOwn(cwd, ctx)) return park(`it changes ${cwd}, outside the project`);
  }
  // An install without a name also runs the project's own scripts.
  if ((['install', 'i'].includes(sub) && !target) || ['ci', 'install-test', 'it', 'rebuild'].includes(sub)) return args.includes('--ignore-scripts') ? null : run(['preinstall', 'install', 'postinstall', 'prepublish', 'preprepare', 'prepare', 'postprepare']);
  if (sub === 'pack') run(['prepare']);
  if (installs) return null;
  if (['exec', 'dlx', 'x'].includes(sub)) return checkTool(words.slice(args.indexOf(sub) + 1), { ...ctx, cwd });
  const script = ['run', 'run-script'].includes(sub) ? target : { t: 'test', tst: 'test' }[sub] ?? sub;
  if (!script) return null;
  if (source === undefined && !PACKAGE_WORDS.test(sub)) return park('it runs a script of a repository that the same command downloads');
  const known = folders.some((folder) => { const scripts = scriptsOf(folder, ctx); return !scripts || typeof scripts[script] === 'string'; });
  if (sub === 'start' && !known && existsSync(join(folders[0], 'server.js'))) return checkInterpreter('node', [{ text: join(folders[0], 'server.js'), dynamic: false }], ctx);
  if (name === 'bun' && (sub === 'test' || !known)) return checkInterpreter('bun', words, { ...ctx, cwd });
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
/** The files there are now for a pattern such as `test/*.test.mjs`; a word that is no pattern stays as it is. */
function filled(words, ctx) {
  return words.flatMap((word) => {
    const { text } = word;
    if (!/[*?]/u.test(text) || /[$`{}[\]]/u.test(text) || text.startsWith('-') || ctx.lost) return [word];
    const parts = text.split('/');
    const at = parts.findIndex((part) => /[*?]/u.test(part));
    let found = [parts.slice(0, at).join('/')];
    for (const part of parts.slice(at)) {
      const next = [];
      const look = (folder, deep) => {
        let names;
        try { names = readdirSync(place(folder || '.', ctx), { withFileTypes: true }); } catch { return; }
        if (deep) next.push(folder);
        for (const one of names) {
          if (next.length > 1000 || one.name.startsWith('.') || one.name === 'node_modules') continue;
          const path = [folder, one.name].filter(Boolean).join('/');
          if (deep ? one.isDirectory() : fits(part, one.name)) { if (deep) look(path, true); else next.push(path); }
        }
      };
      for (const folder of found) look(text.startsWith('/') ? `/${folder}` : folder, part === '**');
      found = next;
    }
    return found.length > 0 ? found.map((path) => ({ ...word, text: path, dynamic: false, holes: [] })) : [word];
  });
}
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

function checkInterpreter(name, given_, ctx, input, piped) {
  const words = given_.flatMap((word) => { const [, flag, value] = /^(--(?:require|import|loader|experimental-loader|preload|run))=([^]+)$/u.exec(word.text) ?? []; return flag ? [{ ...word, text: flag }, { ...word, text: value }] : [word]; });
  const args = words.map((word) => word.text);
  const python = name.startsWith('python');
  const language = python ? 'python' : /^(?:node|bun|deno|tsx|ts-node)$/u.test(name) ? 'js' : null;
  const given = (from) => words.slice(from).map((word) => (word.dynamic ? null : word.text));
  const inline = (code, word, from, prints = false) => {
    if (!language) return worst([checkCode(code, ctx, { inline: true, prints }), OTHER_STARTS.test(code) ? park('it may start a program, and this check does not read its language') : null]);
    return follow(code, { ...ctx, expands: Boolean(word?.dynamic) }, { language, prints, args: given(from) });
  };
  if (name === 'uv') return args[0] === 'publish' || (args[0] === 'version' && args.slice(1).some((arg) => !arg.startsWith('-') || arg.startsWith('--bump'))) ? parkX(`uv ${args[0]} makes a release`) : args[0] === 'run' ? checkTool(words.slice(1), ctx) : null;
  if (name === 'deno' && args[0] === 'publish') return parkX('deno publish makes a release');
  if (name === 'node' && args[0] === '--run') return checkPackageManager('npm', [{ text: 'run', dynamic: false }, ...words.slice(1)], ctx);
  if (name === 'deno' && args[0] === 'task') {
    const file = ['deno.json', 'deno.jsonc'].map((one) => join(ctx.cwd, one)).find((one) => existsSync(one) || ctx.written.has(real(one)));
    if (file) ctx.files.add(file);
    const [, task] = (file && new RegExp(`"${(args[1] ?? '').replace(/[^\\w:-]/gu, '.')}"\\s*:\\s*(?:\\{[^{}]*"command"\\s*:\\s*)?("(?:[^"\\\\]|\\\\.)*")`, 'u').exec(textOf(file, ctx) ?? '')) || [];
    return task ? checkCommand(JSON.parse(task), { ...ctx, depth: ctx.depth + 1 }) : checkPackageManager('npm', [{ text: 'run', dynamic: false }, ...words.slice(1)], ctx);
  }
  // `node --import ./x.mjs` runs that file first, whatever comes after it.
  const early = args.flatMap((arg, at) => (['-r', '--require', '--import', '--loader', '--experimental-loader', '--preload'].includes(arg) && /^\.{0,2}\//u.test(args[at + 1] ?? '') ? [words[at + 1]] : []));
  if (language === 'js' && early.length > 0) {
    const rest = words.filter((word, at) => !early.includes(word) && !early.includes(words[at + 1]));
    return worst([...early.map((word) => checkInterpreter(name, [word], ctx, null, false)), checkInterpreter(name, rest, ctx, input, piped)]);
  }
  if (args.slice(0, args.findIndex((arg) => !arg.startsWith('-'))).includes('--test') || (name === 'bun' && args[0] === 'test')) {
    const files = filled(words, ctx).filter((word) => /\.[cm]?[jt]sx?$/u.test(word.text) && !word.dynamic);
    if (files.length > 1 || name === 'bun' || words.some((word) => /[*?]/u.test(word.text))) return worst(files.map((word) => checkInterpreter('node', [word], ctx, null, false)));
  }
  let file = null;
  for (let at = 0; at < args.length && !file; at += 1) {
    const arg = args[at];
    if (arg === '-' || arg === '/dev/stdin') break; // the code comes in from outside, and the words after it are for the code
    const attached = /^--(?:eval|print)=([\s\S]*)$/u.exec(arg)?.[1] ?? (python ? /^-c([\s\S]+)$/u.exec(arg)?.[1] : undefined);
    if (attached !== undefined) return inline(attached, words[at], at + 1, arg.startsWith('--print'));
    if (/^(?:-e|-p|-pe|-ne|--eval|--print|eval)$/u.test(arg) || (arg === '-E' && name === 'perl') ||(arg === '-c' && (python || name === 'pwsh')) || (arg === '-r' && name === 'php')) {
      const code = words[at + 1];
      if (code?.dynamic && !code.text.replace(/\$\(\)|\$\w+|\$\{\w+\}/gu, '').trim()) return park('its code is not written out');
      if (!code && piped) return park('its code comes out of another command');
      return inline(code?.text ?? '', code, at + 2, /^(?:-pe?|--print)$/u.test(arg));
    }
    if (python && arg === '-m') {
      const module = place((args[at + 1] ?? '').replaceAll('.', '/'), ctx);
      if (args[at + 1] === 'unittest') {
        const tests = words.slice(at + 2).filter((word) => !word.dynamic && !word.text.startsWith('-')).map(({ text }) => (text.endsWith('.py') ? text : text.split('.').map((_part, i, all) => `${all.slice(0, all.length - i).join('/')}.py`).find((one) => typeof textOf(place(one, ctx), ctx) === 'string'))).filter(Boolean);
        return worst(tests.map((text) => checkInterpreter('python3', [{ text, dynamic: false }], ctx, null, false)));
      }
      const own = [`${module}.py`, join(module, '__main__.py')].map((path) => sourceOf(path, ctx)).find((path) => path && typeof textOf(path, ctx) === 'string');
      if (own) return checkCodeFile(own, textOf(own, ctx), ctx, given(at + 2), name);
      const named = args[at + 1] === 'pytest' ? filled(words.slice(at + 2), ctx).filter((word) => /\.py(?:::.*)?$/u.test(word.text) && !word.dynamic).map((word) => sourceOf(place(word.text.replace(/::.*$/u, ''), ctx), ctx)) : [];
      return worst([checkWords(words.slice(at + 1), ctx), ...named.map((path) => (typeof (path && textOf(path, ctx)) === 'string' ? checkCodeFile(path, textOf(path, ctx), ctx, [], 'python') : null))]);
    }
    if (TAKES_VALUE.has(arg) || (python && ['-W', '-X'].includes(arg))) at += 1;
    else if (!arg.startsWith('-') && !(name !== 'node' && ['run', 'test', 'watch'].includes(arg) && !existsSync(place(arg, ctx)))) file = words[at];
  }
  if (!file) {
    if (input !== null && input !== undefined) return inline(input, null, args.findIndex((arg) => arg === '-' || arg === '/dev/stdin') + 1 || args.length);
    return piped && !(name === 'node' && args.length === 1 && args[0] === '--check') ? park('it runs code that comes out of another command') : null;
  }
  const flags = args.slice(0, words.indexOf(file));
  if (name === 'node' && flags.some((arg) => ['--check', '-c'].includes(arg)) && flags.every((arg) => /^(?:--check|-c|--no-warnings)$/u.test(arg))) return null; // it only looks for mistakes
  if (python && basename(file.text) === 'setup.py' && args.includes('upload')) return parkX('it makes a release');
  let script = file.text;
  if (file.dynamic) {
    const [, variable, way] = /^\$\{?(\w+)\}?((?:\/[\w.@-]+)+)$/u.exec(script) ?? [];
    const folder = variable === 'HOME' ? ctx.home : ctx.folders.get(variable);
    if (!folder) return script.includes('$') ? park(NO_SCRIPT) : null;
    script = `${folder}${way}`;
  }
  if (python && flags.some((arg) => /^-[a-zA-Z]*i/u.test(arg)) && (piped || input)) return park('it runs commands that come out of another command');
  const base = place(script, ctx);
  const path = sourceOf(!python && language ? scriptAt(base, ctx) ?? base : python && isFolder(base) ? join(base, '__main__.py') : base, ctx);
  const text = path && runText(path, ctx);
  const sources = ctx.shell.built && inside(ctx.project, real(base)) ? sourcesOf(base, ctx) : [];
  const built = worst(sources.map((one) => checkCodeFile(one, textOf(one, ctx), ctx, given(words.indexOf(file) + 1), name)));
  if (ctx.shell.built?.has(real(base)) || (ctx.shell.built && text === null && inside(ctx.project, real(base)))) return sources.length > 0 ? built : park(UNKNOWN_TEXT);
  if (text === undefined) return park(UNKNOWN_TEXT);
  if (text === null) return missing(script, ctx);
  const after = words.slice(words.indexOf(file) + 1);
  return worst([built, checkCodeFile(path, text, ctx, given(words.indexOf(file) + 1), name), isNew(path, ctx) ? null : checkNamed(after, ctx)]); // an old script may start the words after it
}

/** The files that a compiler of the same command makes a script out of. */
function sourcesOf(path, ctx) {
  const named = ctx.shell.built.get(real(path));
  if (named) return named.filter((one) => typeof textOf(one, ctx) === 'string');
  const bare = path.replace(/\.[cm]?js$/u, '');
  const places = [bare, ...['src', '.', 'lib', 'source'].map((folder) => bare.replace(/\/(?:dist|build|out|lib|output)\//u, `/${folder}/`))];
  return places.flatMap((one) => ENDS.map((end) => one + end)).filter((one) => one !== path && typeof textOf(one, ctx) === 'string').slice(0, 1);
}
const COMPILERS = new Set(['tsc', 'esbuild', 'tsup', 'swc', 'rollup', 'babel', 'tsdown', 'ncc']);
// They read or change a script and never run it.
const LOOKS_ONLY = new Set([...COMPILERS, 'eslint', 'oxlint', 'prettier', 'biome', 'dprint', 'standard', 'xo', 'ruff', 'black', 'flake8', 'pylint', 'isort', 'mypy', 'pyright', 'shellcheck', 'shfmt', 'code', 'open', 'man', 'chmod', 'chown', 'patch', 'dd', 'zip', 'unzip', 'tar', 'gzip', 'sponge', 'cloc', 'ast-grep', 'sg', 'codespell', 'hexdump', 'xxd', 'strings', 'base64', 'curl', 'wget', 'type', 'hash', 'mktemp', 'ps', 'pgrep', 'killall', 'brew', 'pip', 'pip3', 'apt', 'apt-get', 'date', 'sha256sum', 'md5sum', 'nl', 'tac', 'comm', 'paste', 'column', 'sed', 'tr', 'seq', 'export', 'local', 'declare', 'typeset', 'readonly', 'unset', 'read', 'set', 'shift', 'wait', 'alias', 'trap', 'pushd', 'popd', 'let', 'act']);
const isRunner = (name) => ![READERS, TEXT_ONLY, NAMES_ONLY, WRITERS, REMOVERS, LOOKS_ONLY].some((set) => set.has(name));
/** The words after a program this check does not know: a new script among them is looked at, and a known program starts a command. */
function checkNamed(given, ctx, name = 'test') {
  const words = filled(given, ctx);
  const answers = [];
  for (const [at, word] of words.entries()) {
    const { text } = word;
    if (word.dynamic || text.length > 300) continue;
    if (/^(?:git|gh|npm|pnpm|yarn|npx|bunx|twine|cargo|docker)$/u.test(text) || (SHELLS.has(text) && !['.', 'source'].includes(text)) || INTERPRETERS.test(text)) { answers.push(checkWords(words.slice(at), ctx)); break; }
    const [, file] = /^([^:]*\.(?:[cm]?[jt]sx?|py|sh|bash|zsh|rb|pl|php))(?:::?.*)?$/u.exec(text) ?? [];
    const path = file && sourceOf(place(file, ctx), ctx);
    if (!path || !isNew(path, ctx) || /\.config\.\w+$/u.test(file)) continue;
    const said = runText(path, ctx);
    if (typeof said === 'string') answers.push(/\.(?:ba|z)?sh$/u.test(file) ? checkScript(file, ctx) : checkCodeFile(path, said, ctx));
    else if (said === undefined) answers.push(park(UNKNOWN_TEXT));
  }
  // `cdk deploy`: the first words after a program say what it does; after a test runner they pick tests.
  const sub = words.slice(0, 3).map((word) => word.text);
  const until = sub.findIndex((text) => !/^[a-z][\w:-]*$/u.test(text));
  if (!/test|jest|mocha|playwright|cypress|spec/u.test(name) && !words.some((word) => word.text === '--dry-run') && (until < 0 ? sub : sub.slice(0, until)).some((text) => /^(?:push|publish|deploy|submit)$/u.test(text))) answers.push(parkX('it seems to send something to a server'));
  return worst(answers);
}

/** `make x`, `just x` and `task x`: the commands behind the target and behind those that it needs. */
function checkRecipes(name, words, ctx) {
  const args = words.map((word) => word.text);
  let { cwd } = ctx;
  let file = null;
  const wanted = [];
  const given = [];
  for (let at = 0; at < args.length; at += 1) {
    const [, flag, joined] = /^(-C|-f|-d|--directory|--file|--makefile|--justfile|--taskfile|--dir|--working-directory)=?([^]*)$/u.exec(args[at]) ?? [];
    if (flag) {
      const value = joined || args[at += 1] || '.';
      if (/^(?:-C|-d|--dir|--working)/u.test(flag)) cwd = place(value, ctx); else file = value;
    } else if (/^\w+=/u.test(args[at])) given.push([args[at].slice(0, args[at].indexOf('=')), args[at].slice(args[at].indexOf('=') + 1)]);
    else if (/^-[jl]$/u.test(args[at]) && /^\d+$/u.test(args[at + 1] ?? '')) at += 1;
    else if (!args[at].startsWith('-')) wanted.push(args[at]);
  }
  const names = recipeFiles(name);
  const here = (folder) => names.map((one) => join(folder, one)).find((one) => textOf(one, ctx) !== null);
  const path = file ? place(file, { ...ctx, cwd }) : here(name === 'make' ? cwd : above(cwd, ctx, here));
  if (!path) return null;
  if (name !== 'make') cwd = dirname(path);
  let text = runText(path, ctx);
  ctx.files.add(path);
  if (text === undefined) return park(UNKNOWN_TEXT);
  if (text === null) return null;
  const fresh = isNew(path, ctx);
  for (const [, more] of name === 'make' ? text.matchAll(/^-?include[ \t]+([\w./-]+)[ \t]*$/gmu) : []) {
    const at = place(more, { ...ctx, cwd });
    ctx.files.add(at);
    text += `\n${textOf(at, ctx) ?? ''}`;
  }
  const recipes = readRecipes(name, text, given);
  const answers = [];
  // What an older file leaves open was the user's to write; only a step that is written out counts there.
  const ask = (line, use = checkCommand) => { const answer = use(line, { ...ctx, cwd, lost: false, trail: [...ctx.trail, path], depth: ctx.depth + 1 }); if (fresh || answer?.tier !== 'approve' || !line.includes('$')) answers.push(answer); };
  const queue = name === 'make' || wanted.length === 0 ? (wanted.length > 0 ? wanted : [recipes.first]) : [...wanted];
  for (const target of queue) { // the ones they need are added on the way
    if (queue.length > 300) return park('it is too large for this check');
    for (const one of (ctx.trail.includes(`${path}\0${target}`) ? null : recipes.find(target)) ?? []) {
      for (const dep of one.deps) if (!queue.includes(dep)) queue.push(dep);
      for (const line of one.lines) ask(line, (said, inner) => checkCommand(said, { ...inner, trail: [...ctx.trail, `${path}\0${target}`] }));
      if (one.script) ask(one.script, (said, inner) => (/^#!.*\b(?:sh|bash|zsh)\b/u.test(said) ? checkCommand(said, inner) : checkCodeFile(path, said, inner)));
    }
  }
  for (const line of recipes.shells) ask(line);
  return worst(answers);
}

function checkShell(words, ctx, input, piped) {
  const args = words.map((word) => word.text);
  const first = words.findIndex((word, at) => !/^[-+]/u.test(word.text) && !TAKES_VALUE.has(args[at - 1]) && !/^[-+][a-zA-Z]*[oO]$/u.test(args[at - 1] ?? ''));
  const code = args.findIndex((arg) => /^-[a-z]*c$/u.test(arg)); // after the script it is a word for the script
  if (code >= 0 && (first < 0 || code < first) && !words[code + 1] && piped) return park('its command comes out of another one');
  if (code >= 0 && (first < 0 || code < first)) return words[code + 1]?.dynamic ? park('its command is not written out') : checkCommand(args[code + 1] ?? '', { ...ctx, depth: ctx.depth + 1 });
  // With `-s` the commands come in from outside, and the first word is for them.
  const file = args[first] === '/dev/stdin' || args.slice(0, Math.max(first, 0)).some((arg) => /^-[a-z]*s[a-z]*$/u.test(arg)) ? undefined : words[first];
  if (!file) {
    if (input !== null && input !== undefined) return checkCommand(input, { ...ctx, depth: ctx.depth + 1 });
    return piped ? park('it runs commands that come out of another command') : null;
  }
  if (file.dynamic) return park(NO_SCRIPT);
  // `bash -n` only looks for mistakes, unless a later flag takes that back.
  const flags = args.slice(0, first);
  if (flags.some((arg, at) => /^-[a-z]*n[a-z]*$/u.test(arg) || (arg === 'noexec' && flags[at - 1] === '-o')) && !flags.some((arg) => arg.startsWith('+'))) return null;
  return checkScript(file.text, ctx, words.slice(first + 1));
}
const OTHER_BRANCH = 'it runs a script that is not here now, and the same command changes the branch first';
/** A file that is not there will not run, unless the folder is one this check does not know or the files change first. */
function missing(name, ctx) {
  if (ctx.lost && !rooted(name)) return park('it runs a file in a folder this check cannot name');
  return ctx.moved.files ? park(OTHER_BRANCH) : null;
}
function checkScript(name, ctx, words = []) {
  const path = sourceOf(place(name, ctx), ctx);
  const text = path && runText(path, ctx);
  if (text === undefined) return park(UNKNOWN_TEXT);
  if (text === null) return missing(name, ctx);
  if (text.includes('\0')) return null;
  ctx.files.add(path);
  if (/^#!.*\b(?:node|bun|deno|tsx|python|uv|ruby|perl)/u.test(text)) return checkCodeFile(path, text, ctx, words.map((word) => (word.dynamic ? null : word.text)));
  return checkCommand(text, { ...ctx, script: path, depth: ctx.depth + 1 });
}

/** Takes words off the front that only say how to run the rest. */
function unwrap(words) {
  let rest = words;
  for (;;) {
    const from = rest.findIndex((word) => !/^\w+\+?=/u.test(word.text));
    rest = from < 0 ? [] : rest.slice(from);
    const name = basename(rest[0]?.text ?? '');
    const values = { __proto__: null, nice: ['-n'], timeout: ['-s', '-k'], gtimeout: ['-s', '-k'], env: ['-u', '-C', '--chdir', '--unset'], xargs: ['-I', '-n', '-P', '-L', '-s', '-E', '-d', '-a'], stdbuf: [], nohup: [], command: [], builtin: [], exec: ['-a'], caffeinate: ['-t', '-w'], time: [], 'cross-env': [], 'cross-env-shell': [], corepack: [], dotenv: ['-e', '-v', '-c'] }[name];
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

/** The folder that `env -C` starts a program in: null when it is not written out, undefined without one. */
function folderOf(given, words) {
  const front = given.slice(0, given.length - words.length);
  const from = front.findIndex((word) => basename(word.text) === 'env');
  const at = from < 0 ? -1 : front.findIndex((word, i) => i > from && /^(?:-C|--chdir(?:=|$))/u.test(word.text));
  if (at < 0) return undefined;
  const word = /^(?:-C|--chdir)$/u.test(front[at].text) ? front[at + 1] : front[at];
  return !word || word.dynamic ? null : word === front[at] ? word.text.replace(/^(?:-C|--chdir=)/u, '') : word.text;
}

const SETS_NAMES = new Set(['export', 'declare', 'local', 'typeset', 'readonly']);
// The shell runs these itself, whatever PATH says.
const BUILTINS = new Set([...SETS_NAMES, 'alias', 'cd', 'pushd', 'popd', 'echo', 'printf', 'test', '[', '[[', 'true', 'false', ':', 'read', 'set', 'unset', 'shift', 'exit', 'return', 'eval', 'source', '.', 'exec', 'trap', 'hash', 'enable', 'for', 'case', 'select', 'pwd', 'type', 'wait', 'kill', 'shopt', 'setopt', 'mapfile', 'readarray', 'getopts', 'let', 'umask', 'ulimit', 'jobs', 'break', 'continue']);
/** Notes what a command makes of the names of programs: an alias, a file that `hash` ties to a name, another PATH. */
function noteNames(given, words, ctx) {
  const { aliases, path } = ctx.shell;
  const [program, ...rest] = words;
  const name = program?.text ?? '';
  const [, key, value] = /^(?:BASH_CMDS|BASH_ALIASES|\w*aliases)\[["']?([^\]"']+)["']?\]=([\s\S]*)$/u.exec(name) ?? [];
  const tie = (one, text) => { try { aliases.set(one, readCommands(text).at(-1)?.words ?? []); } catch { aliases.set(one, []); } };
  if (key) tie(key, value);
  if (name === 'alias') for (const { text } of rest) if (text.includes('=')) tie(text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1));
  if (name === 'hash') for (const [at, { text }] of rest.entries()) {
    if (text === '-p' && rest[at + 2]) aliases.set(rest[at + 2].text, [rest[at + 1]]);
    else if (/^[^-=]+=/u.test(text)) tie(text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1));
  }
  // null stands for a folder that this check cannot name.
  if (name === 'enable' && rest.some(({ text }) => text === '-f')) path.push(null);
  if (name === 'unset' && rest.some(({ text }) => text === 'PATH')) path.push('.');
  if (['read', 'for', 'select', 'mapfile', 'readarray', 'printf', 'getopts'].includes(name) && rest.some(({ text }, at) => text === 'PATH' && (name !== 'printf' || rest[at - 1]?.text === '-v') && (name !== 'for' || at === 0))) path.push(null);
  if (SETS_NAMES.has(name) && rest.some((word) => word.dynamic && /^\$/u.test(word.text))) path.push(null);
  for (const { text } of [...given.slice(0, given.length - words.length), ...(SETS_NAMES.has(name) ? rest : [])]) {
    const [, more, list] = /^PATH(\+?)=([\s\S]*)$/u.exec(text) ?? [];
    if (list === undefined) continue;
    for (const folder of (more ? list.replace(/^:/u, '') : list).split(':')) {
      if (/^\$(?:PATH|\{PATH\})$/u.test(folder)) continue;
      const known = folder.replace(/^\$(?:PWD|\{PWD\})(?=\/|$)/u, ctx.cwd).replace(FROM_HOME, ctx.home);
      path.push(known.includes('$') ? null : known || '.');
    }
  }
}
/** What stands behind the name of a program, when the command gave it another meaning. */
function checkName(words, ctx) {
  const [{ text }, ...rest] = words;
  const { aliases, path } = ctx.shell;
  const seen = ctx.seen ?? [];
  const alias = seen.includes(text) ? undefined : aliases.get(text);
  if (alias) return alias.length > 0 ? checkWords([...alias, ...rest], { ...ctx, seen: [...seen, text] }) : park(NO_PROGRAM);
  if (text.includes('/') || BUILTINS.has(text)) return null;
  let unsure = false;
  const answers = some(path).map((folder) => {
    if (folder === null) { unsure = true; return null; }
    const file = join(place(folder, ctx), text);
    // Only a folder of the project or a temporary one can hold a program that the run wrote; an installer fills these two.
    if (!isOwn(file, ctx) || /\/(?:node_modules\/\.bin|\.?venv\/bin)$/u.test(dirname(file))) return null;
    if (runText(file, ctx) !== null) return checkScript(file, ctx, rest);
    unsure = true;
    return null;
  });
  if (unsure && rest.some((word) => !word.text.startsWith('-') && checkWrite(word.text, ctx))) answers.push(park('PATH was changed, so another program may stand behind that name'));
  return worst(answers);
}
function checkWords(given, ctx, input = null, piped = false) {
  if (performance.now() > ctx.budget.until) return park('it is too large for this check');
  const split = given.findIndex((word) => ['-S', '--split-string'].includes(word.text));
  if (split > 0 && basename(given[0].text) === 'env') return checkCommand(given.slice(split + 1).map((word) => word.text).join(' '), { ...ctx, depth: ctx.depth + 1 });
  const words = unwrap(given);
  noteNames(given, words, ctx);
  if (words.length === 0) return null;
  const viaXargs = given.slice(0, given.length - words.length).some((word) => basename(word.text) === 'xargs');
  if (words[0].dynamic) return park(NO_PROGRAM);
  const name = basename(words[0].text);
  const rest = words.slice(1);
  const args = rest.map((word) => word.text);
  const line = [name, ...args].join(' ');

  if (SECRET_COMMANDS.test(line)) return refuse('it shows a stored secret');
  if ((['env', 'printenv'].includes(name) && args.length === 0) || /^(?:set|export|declare|typeset)$|^(?:export|declare|typeset) -[xp]+$/u.test(line)) return refuse('it prints the environment, which can hold secrets');
  if ((['echo', 'printf'].includes(name) && SECRET_NAME.test(args.join(' '))) || (name === 'printenv' && SECRET_NAME.test(`$${args[0]}`))) return refuse('it prints a secret');

  if ((AGENTS.has(name) && ANSWERS.test(input ?? '')) || ((AGENTS.has(name) || TYPISTS.has(name) || INTERPRETERS.test(name)) && ANSWERS.test(line))) return refuse('only the user may answer a running plan');

  const answers = [checkSettings(given.slice(0, given.length - words.length).concat(name === 'export' ? rest : []), ctx), checkName(words, ctx)];
  // What xargs reads becomes the rest of the command.
  if (viaXargs && rest.length === 0 && (HOLDS.has(name) || SHELLS.has(name) || INTERPRETERS.test(name))) answers.push(park('it runs what another command names'));
  if (name === 'awk' && args.some((arg) => /\bsystem\s*\(|\|\s*(?:getline|"(?:ba|z)?sh\b)/u.test(arg))) answers.push(park('its awk program starts another program'));
  if (name === 'sed' && args.some((arg, at) => !arg.startsWith('-') && !/^-[fi]$/u.test(args[at - 1] ?? '') && /(?:^|[\d$;{}/]\s*)e(?:\s+\S|$)|\/[gpI\d]*e[gpI\d]*(?:$|[;}\s])/u.test(arg) && !existsSync(place(arg, ctx)))) answers.push(park('its sed script may start another program'));
  if ((['ed', 'ex'].includes(name) && piped) || (name === 'make' && args.some((arg, at) => arg === '-f-' || (arg === '-' && args[at - 1] === '-f')) && (piped || input !== null))) answers.push(park('it runs commands that come out of another command'));
  if (/^(?:g?[ef]?grep|rg)$/u.test(name)) { const found = checkSearch(name, rest, ctx, piped); if (found) return found; }
  if (name === 'alias') for (const word of rest) answers.push(checkCommand(word.text.replace(/^[^=]*=?/u, ''), { ...ctx, depth: ctx.depth + 1 }));
  if (name === 'sqlite3' && input !== null) {
    const run = [...input.matchAll(/^\s*\.(?:shell|system)\s+(.*)$/gmu)].map(([, command]) => checkCommand(command, { ...ctx, depth: ctx.depth + 1 }));
    answers.push(...run);
  }
  if (given.some((word) => /^GIT_(?:DIR|WORK_TREE)=/u.test(word.text))) ctx.moved.branch = true; // commits go to another repository
  if (['sed', 'perl'].includes(name) && args.some((arg) => /^(?:-\w*i|--in-place)/u.test(arg))) {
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
    if (paths.length > 5000) { answers.push(park('it is too large for this check')); paths = []; }
    paths.forEach((word, at) => {
      const path = word.text.replace(/^-+[\w-]+=/u, '');
      const fresh = name === 'cp' && at > 0 && at === paths.length - 1 ? checkTemplate(path, ctx, args.some((arg) => /^(?:-[a-zA-Z]*n|--no-clobber$|--update=none$)/u.test(arg))) : undefined;
      if (fresh !== undefined) { answers.push(fresh); return; }
      const changes = writes && (!lastOnly || at === paths.length - 1);
      answers.push(changes && WRITERS.has(name) && (name !== 'mv' || at === paths.length - 1) ? checkWrite(path, ctx) : checkPath(path, ctx, changes));
    });
    answers.push(...targetsOf(name, args).map((text) => checkWrite(text, ctx)));
    if (REMOVERS.has(name)) answers.push(...paths.map((word) => checkRemoval(word, ctx)));
    if (name === 'mv') answers.push(...paths.slice(0, -1).map((word) => checkRemoval(word, ctx, true)));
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
    // `-path "*/.git/*" -delete`: what is looked for by name counts like the folder it is looked for in.
    const looked = rest.flatMap((word, at) => (/^-i?(?:path|wholename|name)$/u.test(args[at - 1] ?? '') && !['!', '-not'].includes(args[at - 2]) ? word.text.split('/').filter((part) => part && !/^\*+$/u.test(part)) : []));
    // Without a name to look for it finds everything, on each side of an `-o`.
    const narrow = args.join('\0').split(/\0-(?:o|or)\0/u).every((part) => /(?:^|\0)-empty(?:\0|$)/u.test(part) || [...part.matchAll(/(?:^|\0)((?:!|-not)\0)?-i?(?:name|path|wholename|regex)\0([^\0]*)/gu)].some(([, not, text]) => !not && /[^*?./]/u.test(text)));
    const all = (word) => !ctx.lost && (real(place(word.text, ctx)) === ctx.project || sweeps(word.text, ctx));
    const removal = () => [...looked, ...roots.map((word) => word.text)].map((text) => checkPath(text, ctx, true)).concat(name === 'fd' ? [park('it deletes what a search finds')] : roots.slice(0, 1000).map((word) => all(word) && !narrow ? park(EVERYTHING) : checkRemoval(all(word) ? { ...word, text: join(ctx.project, 'x') } : word, ctx)));
    if (runs.length === 0 && !args.includes('-delete')) looked.length = 0;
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
  else if (AGENTS.has(name)) answers.push(AGENT_CALM.test(args.join(' ')) || (name === 'goose' && !['run', 'session'].includes(args[0])) ? null : park('it starts another agent, whose work this check cannot follow'));
  else if (['make', 'just', 'task'].includes(name)) {
    answers.push(checkRecipes(name, rest, ctx), args.some((arg) => /^(?:release|publish|deploy|push|tag|bump)/u.test(arg)) ? parkX(`"${line}" sounds like a release`) : null);
  } else if (words[0].text.includes('/')) answers.push(checkScript(words[0].text, ctx));
  else if (isRunner(name)) answers.push(checkNamed(rest, ctx, name));
  if (/^(?:docker|podman) (?:volume (?:rm|remove|prune)|system prune .*--volumes)\b|^dropdb\b/u.test(line)) answers.push(parkX('it deletes stored data'));
  return worst(answers);
}

/** Settings before a command that make an ordinary program start another one. */
function checkSettings(words, ctx) {
  for (const { text } of words) {
    const [, name, value] = /^(\w+)=([\s\S]*)$/u.exec(text) ?? [];
    if (name === 'PATH' && ctx.started && value !== '$PATH') return park('it changes where programs are looked for');
    if (!/^(?:GIT_(?:SSH|SSH_COMMAND|EXTERNAL_DIFF|PAGER|EDITOR|SEQUENCE_EDITOR|ASKPASS|PROXY_COMMAND|EXEC_PATH|CONFIG_COUNT|CONFIG_PARAMETERS|TEMPLATE_DIR)|PAGER|NODE_OPTIONS|BASH_ENV|ENV|PYTHONSTARTUP|PYTHONPATH|PERL5OPT|RUBYOPT|LD_PRELOAD|DYLD_INSERT_LIBRARIES)$/u.test(name ?? '')) continue;
    const harmless = name === 'NODE_OPTIONS' ? !/(?:^|\s)(?:-r|--require|--import|--loader|--experimental-loader|--env-file)\b|\$UNKNOWN/u.test(value) : name === 'PYTHONPATH' ? !value.includes('$UNKNOWN') : value === `$${name}` || /^(?:|cat|less|true|:|0|\/dev\/null|ssh(?: -[\w=. -]+)?)$/u.test(value);
    if (!harmless) return park(`${name} can make it start another program`);
  }
  return null;
}
const CALM_GIT = /^(?:status|log|diff|show|add|branch|rev-parse|ls-files|blame|grep)$/u;
/** Whether a command leaves the folders alone, so that a folder that is here now is still here after it. */
function isCalm(command) {
  const [program, next] = unwrap(command.words);
  const name = basename(program?.text ?? '');
  return !program || READERS.has(name) || ['mkdir', 'echo', 'printf', 'true', 'pwd', 'set', 'export', 'pushd', 'for', 'touch', 'sleep', 'node', 'python3', 'mktemp', 'tee'].includes(name) || (name === 'git' && CALM_GIT.test(next?.text ?? ''));
}
const isFolder = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };
const some = (list) => [...new Set(list)];
// Names that the shell sets by itself, or that change how it reads a line.
const SHELL_OWN = /^(?:IFS|PWD|OLDPWD|HOME|PATH|CDPATH|TMPDIR|SHELL|RANDOM|SECONDS|LINENO|REPLY|FUNCNAME|DIRSTACK|GROUPS|HISTCMD|PIPESTATUS|OPTARG|OPTIND|E?UID|PPID|BASH\w*|ZSH\w*|EPOCH\w*|SRANDOM|status|pipestatus|path|argv|options|commands|functions|_|\d+)$/u;
const PLAIN_VALUE = /^[\w.,:@%+/-]+$/u;

/** A command with its variables filled in where `valueOf` knows a value; the others stay in it. */
function fillIn(command, valueOf) {
  const fill = (word) => {
    if (word.holes.length === 0) return word;
    const holes = [];
    let text = '';
    let from = 0;
    for (const hole of word.holes) {
      const value = valueOf(hole, word);
      text += word.text.slice(from, hole.at);
      if (value === undefined) holes.push({ ...hole, at: text.length });
      from = hole.at + hole.length;
      text += value ?? word.text.slice(hole.at, from);
    }
    return { ...word, text: text + word.text.slice(from), dynamic: Boolean(word.odd) || holes.length > 0, holes };
  };
  return { ...command, words: command.words.map(fill), redirects: command.redirects.map(({ op, target }) => ({ op, target: fill(target) })) };
}
/** A command once for every value that its variables are known to have. */
function variants(command, ctx) {
  const words = [...command.words, ...command.redirects.map(({ target }) => target)];
  const fits = (hole) => ctx.vars.get(hole.name)?.every((value) => hole.quoted || PLAIN_VALUE.test(value));
  const names = some(words.flatMap((word) => word.holes.filter(fits).map(({ name }) => name)));
  let ways = [new Map()];
  for (const name of names) ways = ways.flatMap((way) => ctx.vars.get(name).map((value) => new Map(way).set(name, value)));
  if (names.length === 0 || ways.length > 16 || /^(?:npm|pnpm|yarn|bun)$/u.test(words[0].text)) return [command]; // a script by a changing name waits, as it always did
  return ways.map((way) => fillIn(command, (hole) => (fits(hole) ? way.get(hole.name) : undefined)));
}
const NAMES_VALUES = new Set([...SETS_NAMES, 'read', 'unset', 'mapfile', 'readarray', 'getopts', 'let', 'vared', 'zparseopts', 'integer', 'float']);
const OF_THE_FOLDER = /(?<![\w$]|\$\{)(?:PWD|CDPATH|HOME|IFS)\b|\$\{PWD[^}]/u; // named, and not only used as `$PWD`
const usesPwd = ({ holes }) => holes.some(({ name }) => name === 'PWD');
/** Whether `$PWD` surely is the folder that this check has for a command, all through the line: nothing sets it, and the folder changes in plain sight. */
function keepsPwd(commands, text) {
  if (!text.includes('PWD') || OF_THE_FOLDER.test(text) || /\w\s*\(\s*\)|\bfunction\s/u.test(text)) return false; // a function runs later, maybe in another folder
  return commands.every(({ words, redirects, blocks }) => {
    if ([...words, ...redirects.map(({ target }) => target)].some((word) => word.text.includes('..') && usesPwd(word))) return false; // a way up can lead elsewhere through a link
    const [program, ...rest] = unwrap(words);
    const name = basename(program?.text ?? '');
    if (words.some((word) => OF_THE_FOLDER.test(word.text)) || ['eval', 'source', '.', 'trap', 'alias', 'pushd', 'popd', 'setopt', 'shopt'].includes(name)) return false;
    if ((NAMES_VALUES.has(name) || (name === 'printf' && rest[0]?.text.startsWith('-v'))) && !rest.every(({ text: one }) => /^(?:-?\w+$|\w+\+?=)/u.test(one))) return false;
    if (name === 'set' && rest.some(({ text: one }) => /^-\w*P|^physical$/u.test(one))) return false;
    return name !== 'cd' || (program === words[0] && blocks.length === 0 && rest.length < 2 && !rest[0]?.text.startsWith('-') && !/(?:^|[\s;&|(])!\s/u.test(text));
  });
}
/** A command with `$PWD` in it, judged by the folder of the shell. Only a script that had no name before may run now: any other step waits as it did. */
function checkAtPwd(command, before, ctx) {
  const { cwd } = ctx;
  const answer = checkOne(command, before, ctx);
  if (![...command.words, ...command.redirects.map(({ target }) => target)].some(usesPwd)) return answer;
  const known = fillIn(command, ({ name, quoted, at, length }, { text }) => (name === 'PWD' && (quoted || PLAIN_VALUE.test(cwd)) && !/[:[]/u.test(text[at + length] ?? '') ? cwd : undefined));
  return [answer?.reason === NO_SCRIPT || answer?.reason === NO_PROGRAM ? null : answer, checkOne(known, before, ctx)];
}
/** Keeps the values that names are certain to have for the commands after this one. */
function track(command, forms, ctx, { inLoop, lists }) {
  const { vars } = ctx;
  const { words } = command;
  for (const word of words) for (const [, name] of word.text.matchAll(/\$\{(\w+):?=/gu)) vars.delete(name);
  const sets = words.length > 0 && words.every((word) => /^\w+\+?=/u.test(word.text));
  const [program, ...rest] = unwrap(words);
  const name = basename(program?.text ?? '');
  if (words.some((word) => /^IFS\+?=/u.test(word.text)) || rest.some(({ text }) => /^IFS/u.test(text))) ctx.shell.split = true;
  if (['eval', 'source', '.', 'trap'].includes(name) || ctx.shell.split) { vars.clear(); return; }
  if (words[0]?.text === 'for' && !words[0].quoted) {
    for (const { text } of words) vars.delete(text);
    const values = words[2]?.text === 'in' ? forms.flatMap((form) => form.words.slice(3)) : [];
    if (values.length > 0 && values.length <= 12 && values.every((word) => !word.dynamic && (PLAIN_VALUE.test(word.text) || word.quoted)) && !SHELL_OWN.test(words[1].text) && !inLoop.has(words[1].text)) {
      vars.set(words[1].text, some(values.map(({ text }) => text)));
      lists.add(command.opens);
      command.opens.names = [words[1].text];
    }
    return;
  }
  if (!sets) {
    if (['read', 'select', 'unset', 'mapfile', 'readarray', 'printf', 'getopts', 'let', 'export', 'local', 'declare', 'typeset', 'readonly', 'vared', 'zparseopts', 'integer', 'float'].includes(name)) for (const { text } of rest) vars.delete(text.split(/\W/u)[0]);
    return;
  }
  const sure = !command.out && !command.piped && !command.apart && command.inner.length === 0 && ['', ';', '\n'].includes(command.link) && command.blocks.every((block) => lists.has(block));
  words.forEach((word, at) => {
    const [, key, more] = /^(\w+)(\+?)=/u.exec(word.text);
    const values = forms.map((form) => form.words[at]);
    vars.delete(key);
    if (!sure || more || SHELL_OWN.test(key) || values.some((one) => one.dynamic) || (command.blocks.length === 0 ? inLoop.has(key) : false)) return;
    vars.set(key, some(values.map(({ text }) => text.slice(key.length + 1))));
    command.blocks.at(-1)?.names.push(key);
  });
}

function checkCommand(text, given) {
  const ctx = { ...given, vars: new Map() }; // another shell does not see the names of this one
  if (ctx.depth > 6) return park('its scripts call each other too deeply');
  if (performance.now() > ctx.budget.until) return park('it is too large for this check');
  let commands;
  try { commands = readCommands(text); } catch (error) { return park(`this check cannot read it: ${error.message}`); }
  // `here`: the folders a shell may be in; `after`: those that count again when a chain of `&&` ends.
  const shells = [{ here: [ctx.cwd], after: [], lost: ctx.lost, named: ctx.named, steady: true }]; // the outermost one, then the ones inside it that are open now
  const inLoop = new Set(commands.filter(({ blocks }) => blocks.length > 0).flatMap(({ words }) => words.flatMap((word) => /^(\w+)\+?=/u.exec(word.text)?.[1] ?? [])));
  const lists = new Set(); // the `for` loops whose values are known
  let open = [];
  let made = []; // folders that this command makes
  const stops = commands.some(({ words, blocks, inner }, at) => at === 0 && words[0]?.text === 'set' && words.slice(1).some((word) => /^-[a-z]*e/u.test(word.text)) && blocks.length + inner.length === 0);
  const later = /\bfunction\s+[\w-]+\s*\{|\w\s*\(\s*\)\s*\(/u.test(text) || commands.some(({ link, words }) => link === ')' && words.length > 0) ? [] : null; // a function runs in the folder of its call, so each command counts in every folder of the line
  const pwd = ctx.depth === 0 && keepsPwd(commands, text); // only for the command itself, for what it starts may have another folder
  const answers = commands.map((command, at) => {
    if (performance.now() > ctx.budget.until) return park('it is too large for this check');
    for (const block of open) if (!command.blocks.includes(block)) for (const name of block.names ?? []) ctx.vars.delete(name);
    open = command.blocks;
    const said = saidFolder(commands[at - 1], command, shells.at(-1), ctx);
    const other = command.inner.findIndex((mark, level) => shells[level + 1]?.mark !== mark);
    shells.length = (other < 0 ? command.inner.length : other) + 1;
    for (const mark of command.inner.slice(shells.length - 1)) shells.push({ ...shells.at(-1), steady: true, mark });
    const shell = shells.at(-1);
    if (!['&&', '|'].includes(command.link)) Object.assign(shell, { here: some([...shell.here, ...shell.after]), after: [], steady: command.link !== '||' });
    if (shell.here.length > 6) Object.assign(shell, { here: shell.here.slice(0, 1), lost: true });
    const forms = variants(command, ctx);
    const { here } = shell;
    const results = forms.flatMap((form) => here.flatMap((cwd) => (pwd && !shell.lost ? checkAtPwd : checkOne)(form, commands[at - 1], { ...ctx, cwd, lost: shell.lost, named: shell.named })));
    later?.push({ forms, here, before: commands[at - 1] });
    const [program, ...rest] = unwrap(command.words);
    const name = basename(program?.text ?? '');
    if ((name === 'cd' || name === 'pushd') && !command.out && !command.apart) {
      const places = forms.map((form) => goTo(unwrap(form.words).slice(1), said, shell, ctx));
      const next = commands[at + 1];
      const leaves = next?.link === '||' && ['exit', 'return'].includes(next.words[0]?.text);
      const certain = places.length === 1 && rest.length === 1 && command.blocks.length === 0 && !command.piped && shell.steady && places[0].paths.every((path) => (path === dirname(real(here[0])) && /^[./]+$/u.test(rest[0].text)) || made.includes(path) || (ctx.shell.calm && isFolder(path)));
      const to = some(places.flatMap(({ paths }) => paths));
      if (places.some(({ answer }) => answer)) results.push(...places.map(({ answer }) => answer));
      const repeats = command.blocks.some(({ kind }) => ['for', 'while', 'until'].includes(kind)) && !(shells.length > 1 && commands.some((one) => one !== command && one.inner.at(-1) === command.inner.at(-1) && one.blocks.length === 0));
      if (!certain && !leaves && !stops) {
        if (command.blocks.length > 0 || command.piped) shell.here = some([...here, ...to]);
        else Object.assign(shell, { after: some([...shell.after, ...here]), here: to, steady: false });
      } else shell.here = to;
      const lost = places.find((one) => one.lost);
      if (lost) Object.assign(shell, { lost: true, named: lost.named });
      else if (certain || leaves || stops || (places.every(({ rooted: fixed }) => fixed) && command.blocks.length === 0)) shell.lost = false;
      if (repeats && command.inner.length === 0 && !rooted(rest[0]?.text ?? '~')) shell.lost = true;
      if (at === commands.length - 1 && ctx.depth === 0 && command.inner.length === 0 && !shell.lost && to.some((path) => !inside(ctx.project, real(path)) && !isTemporary(real(path)))) results.push(park('it leaves the project, and some programs keep their terminal open for the next command'));
    } else {
      if (name === 'popd') shell.lost = true;
      if (name === 'eval' && !rest.some((word) => word.dynamic)) for (const one of parts(rest.map((word) => word.text).join(' '))) {
        const [verb, ...where] = unwrap(one.words);
        if (!['cd', 'pushd'].includes(verb?.text)) continue;
        const { paths, lost } = goTo(where, null, shell, ctx);
        Object.assign(shell, { here: some([...shell.here, ...paths]), lost: shell.lost || Boolean(lost) });
      }
      if (!['', ';', '\n'].includes(command.link) || name) shell.steady = false;
    }
    if (name === 'mkdir') made = [...made, ...rest.filter((word) => !word.dynamic && !word.text.startsWith('-')).map((word) => place(word.text, { ...ctx, cwd: here[0] }))];
    if (!isCalm(command)) { ctx.shell.calm = false; made = []; }
    if ((name === 'set' && rest.some((word) => /^-\d*4|globdots|dotglob/iu.test(word.text))) || (['shopt', 'setopt'].includes(name) && rest.some((word) => /glob_?dots|dot_?glob/iu.test(word.text)))) ctx.shell.dots = true;
    if (['tar', 'bsdtar', 'gtar'].includes(name) ? /^(?:-?[a-zA-Z]*x|--extract)/u.test(rest[0]?.text ?? '') : ['unzip', '7z', 'cpio', 'patch'].includes(name)) ctx.shell.loose = true;
    remember(command.words, commands[at - 1]?.words, said, ctx, !['&&', '||'].includes(command.link) && command.blocks.length === 0);
    track(command, forms, ctx, { inLoop, lists });
    return worst(results);
  });
  const folders = some([...(later ?? []).flatMap(({ here }) => here), ...shells.flatMap(({ here }) => here)]).slice(0, 6);
  for (const { forms, here, before } of later ?? []) for (const cwd of folders) if (!here.includes(cwd)) answers.push(...forms.map((form) => checkOne(form, before, { ...ctx, cwd })));
  return worst(answers);
}
/** The commands in a text, none when it cannot be read. */
const parts = (text) => { try { return readCommands(text); } catch { return []; } };
/** Where `cd` goes: { paths, rooted } or, for a folder this check cannot name, { paths, lost, named }. */
function goTo(rest, said, shell, ctx) {
  const target = rest.find((word) => !/^-./u.test(word.text)) ?? { text: '~', dynamic: false };
  const [whole, variable, way] = /^\$(?:\(\)|\{?(\w+)\}?)((?:\/[\w.-]+)*)\/?$/u.exec(target.text) ?? [];
  const known = whole && target.dynamic && (variable ? ctx.folders.get(variable) : said);
  if (known) return { paths: [resolve(known, `.${way}`)], rooted: true };
  if (target.text !== '-' && (!target.dynamic || /^\$(?:HOME|\{HOME\})(?:\/[^$*?]*)?$/u.test(target.text))) return { paths: shell.here.map((cwd) => spell(target.text, { ...ctx, cwd })), rooted: rooted(target.text), ...(shell.lost && !rooted(target.text) && { lost: true, named: `${shell.named}/${target.text}` }) };
  // Some other folder: what depends on the folder waits for the user from here on.
  return { paths: shell.here, lost: true, named: target.text, answer: /(?:^|\/)\.(?:pi|omp|litpi|claude|codex|git|ssh|aws|config)(?:\/|$)/u.test(target.text) ? park('it goes into a folder of settings this check cannot name') : null };
}
/** One command with its variables filled in, in one folder. */
function checkOne(command, before, ctx) {
  const answers = command.redirects.map(({ op, target }) => (op === '<' ? checkPath(target.text, ctx, false) : checkWrite(target.text, ctx)));
  const words = unwrap(command.words);
  const name = basename(words[0]?.text ?? '');
  const folder = folderOf(command.words, words);
  if (folder === null) answers.push(park('it starts in a folder this check cannot name'));
  const there = folder ? { ...ctx, cwd: place(folder, ctx) } : ctx;
  let { input, piped } = command;
  const source = command.redirects.find(({ op }) => op === '<')?.target;
  if (input === null && source && (SHELLS.has(name) || INTERPRETERS.test(name))) {
    input = source.dynamic ? null : textOf(place(source.text, ctx), ctx) ?? null;
    if (input === null) piped = true;
    else ctx.files.add(place(source.text, ctx));
  }
  // `find … | xargs cat`: the names come from the search, so a secret that it looks for would be opened.
  const search = before?.words ?? [];
  if (command.piped && command.words.some((word) => word.text === 'xargs') && ['find', 'fd'].includes(search[0]?.text) && !search.some((word) => ['!', '-not', '-prune'].includes(word.text))) {
    answers.push(...search.slice(1).filter((word) => !word.text.startsWith('-')).map((word) => checkPath(word.text, ctx, false)));
  }
  answers.push(checkWords(command.words, there, input, piped));
  rememberFiles(command, before, there);
  return worst(answers);
}
/** The folder that the `$(...)` right before a command prints, in the few forms that every build script uses, or null. */
function saidFolder(before, command, shell, ctx) {
  if (!before || before.inner.length <= command.inner.length) return null;
  const text = before.words.map((word) => word.text).join(' ');
  if (/^dirname (?:-- )?(?:\$0|\$\{0\}|\$BASH_SOURCE|\$\{BASH_SOURCE(?:\[0\])?\})$/u.test(text)) return ctx.script ? dirname(ctx.script) : null;
  if (shell.lost || shell.here.length > 1) return null;
  if (/^pwd(?: -[LP])?$/u.test(text)) return shell.here[0];
  return text === 'git rev-parse --show-toplevel' ? repository(real(shell.here[0]))?.root ?? null : null;
}
/** Keeps the names of the variables that hold something new from `mktemp`, or a folder that is known. */
function remember(words, before, folder, { temps, folders }, sure) {
  const forget = (name) => { temps.delete(name); folders.delete(name); };
  if (['read', 'for', 'select', 'unset', 'mapfile', 'readarray', 'printf'].includes(words[0]?.text)) for (const { text } of words) forget(text);
  const made = before?.[0]?.text === 'mktemp' && before.slice(1).every(({ text }) => !text.includes('/') || /^(?:\/tmp|\$\{?TMPDIR[^}/]*\}?)\/[\w.-]+$/u.test(text));
  for (const { text } of words) {
    const [, name, value] = /^(\w+)\+?=([\s\S]*)$/u.exec(text) ?? [];
    if (!name && !['local', 'export', 'declare', 'readonly', 'typeset'].includes(text)) return;
    if (!name) continue;
    forget(name);
    if (value !== '$()' || !sure) continue;
    if (made) temps.add(name);
    else if (folder) folders.set(name, folder);
  }
}

// Tools --------------------------------------------------------------------------------------------------------------

const FILE_WRITERS = new Set(['write', 'edit', 'ast_edit', 'multi_edit', 'apply_patch', 'notebook_edit']);
const MANIFEST = /^(?:package\.json|pyproject\.toml|Cargo\.toml|plugin\.json|plugin\.yaml)$/u;
const VERSION = /^\s*"?version"?\s*[:=]\s*["']([^"']+)["']/mu;

/** An edit that changes the version number of a package cannot be parked, so it is refused with the command that can. */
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
  return next ? refuse(`it changes the version from ${old} to ${next}, which is the user's step; put it in a shell command of its own, for a package.json "npm version ${next} --no-git-tag-version", so that the user can approve it`) : null;
}

/**
 * What stands against a tool call: null, { verdict: 'refuse', reason } or
 * { verdict: 'park', tier: 'approve' | 'x', reason, command, cwd, digest }.
 * where: { cwd, project, state, charter: [{ branch, repo }], home, since }; `since` is when the run started, in ms
 */
export function checkCall(tool, input, where) {
  const ctx = context(where);
  const data = input ?? {};
  // An isolated helper of oh-my-pi works in a copy of the project, where no run is known and nothing would be checked.
  if ([data, ...[data.tasks].flat()].some((task) => task?.isolated === true)) return refuse(ISOLATED);
  const held = (answer) => (answer?.verdict === 'park' ? refuse(`${answer.reason}; use the shell tool for it, so that the user can approve it`) : answer);
  const command = (...words) => held(checkCommand(words.map((word) => `'${`${word}`.replaceAll("'", "'\\''")}'`).join(' '), ctx));
  if (typeof data.cwd === 'string') ctx.cwd = place(data.cwd, ctx);
  if (tool === 'debug') {
    if (data.action !== 'launch') return held(checkCode(JSON.stringify(data), ctx, { inline: true }));
    return command(/\.py$/u.test(data.program) ? 'python3' : /\.[cm]?[jt]s$/u.test(data.program) ? 'node' : 'env', place(`${data.program}`, ctx), ...(data.args ?? []));
  }
  if (tool === 'lsp' && data.action === 'rename_file' && data.apply !== false) return command('mv', data.file, data.new_name);
  if (typeof data.command === 'string') {
    let answer = checkCommand(data.command, ctx);
    if (answer) answer = worst([answer, ...ctx.shell.words.map((said) => said())]);
    return answer?.verdict === 'park' ? { ...answer, command: data.command, cwd: ctx.cwd, digest: digestOf(data.command, ctx) } : answer;
  }
  if (typeof data.code === 'string') {
    const language = /^py/iu.test(data.language ?? '') ? 'python' : /^(?:js|javascript|ts|typescript|node|bun)/iu.test(data.language ?? '') ? 'js' : null;
    const answer = language ? follow(language === 'python' ? cellCode(data.code) : data.code, ctx, { language, cell: true }) : null;
    if (language && !answer) ({ local } = ctx);
    return held(language ? answer && worst([answer, ...ctx.shell.words.map((said) => said())]) : checkCode(data.code, ctx, { inline: true }));
  }
  if (['gh', 'gl'].includes(tool) || /git(?:hub|lab)/iu.test(tool)) {
    return /create|update|merge|push|comment|close|edit|delete|review|rerun|cancel|mr_note|_resolve|retry/u.test(`${data.op ?? data.action ?? data.command ?? ''} ${/^(?:github|gitlab)$/u.test(tool) ? '' : tool.replace(/^.*git(?:hub|lab)/iu, '')}`) ? held(parkX('it changes something on the server')) : null;
  }
  const write = FILE_WRITERS.has(tool) || (tool === 'lsp' && (data.apply ?? data.action === 'rename'));
  const paths = [data.path, data.file_path, data.file, data.paths, [data.edits].flat().map((edit) => edit?.rename)].flat().filter((path) => typeof path === 'string');
  if (write && typeof data.input === 'string') {
    for (const [, path] of data.input.matchAll(/^(?:\*\*\* (?:Add|Update|Delete) File: |\*\*\* Move to: |@@:open |¶|\[)([^\]#\n]+)/gmu)) paths.push(path.trim());
  }
  if (typeof data.glob === 'string' && !data.glob.startsWith('!')) paths.push(join(paths[0] ?? '.', data.glob));
  // oh-my-pi reads a part of a file by `name:1-20` or `name:raw`; also `[name#ab12]`.
  const names = (path) => [path, path.replace(/(?::[\w,+*-]*)+$/u, ''), path.replace(/^\[(.+?)(?:#\w{4})?\]$/u, '$1')];
  const typed = write && /^proc:/iu.test(data.path) && checkDeed({ do: 'talk', command: `${data.content}` }, ctx);
  return worst([held(typed), ...paths.flatMap((path) => [...names(path).map((name) => (write ? held(checkWrite(name, ctx)) : checkPath(name, ctx, write))), write ? checkBump(place(path, ctx), data) : null])]);
}

/** A Python cell with its lines for the shell, `!cmd` and `%pip`, as calls. */
const cellCode = (code) => (/^\s*%%(?:bash|sh)\b.*\n/u.test(code) ? `sh(${JSON.stringify(code.replace(/^\s*%%.*\n/u, ''))})`
  : code.replace(/^([ \t]*)(?:!(.*)|%(pip .*)|%matplotlib\b.*)$/gmu, (_all, space, line, pip) => `${space}${line ?? pip ? `sh(${JSON.stringify(line ?? pip)})` : 'pass'}`));

const TIME_LIMIT = 600; // ms for going through scripts; past it a step waits for the user
function context(where) {
  for (const map of Object.values(kept)) map.clear();
  const ctx = { home: homedir(), charter: [], ...where, files: new Set(), temps: new Set(), folders: new Map(), written: new Map(), copies: [], trail: [], moved: { branch: false, files: false }, lost: false, depth: 0, vars: new Map(), shell: { calm: true, dots: false, loose: false, swapped: false, built: null, words: [], aliases: new Map(), path: [] }, budget: { code: 0, seen: new Set(), until: performance.now() + TIME_LIMIT } };
  ctx.project = real(ctx.project ?? ctx.cwd);
  ctx.state = real(ctx.state);
  return ctx;
}
/** Stands for a command and what is in every file it is known to use, local imports included. */
function digestOf(command, ctx) {
  const files = withImports(new Set(ctx.files), ctx);
  const digest = createHash('sha256').update(command);
  // What the command makes of a file may be unknown, so what the file holds now counts too.
  const large = (file) => { try { const { size, mtimeMs } = statSync(file); return `${size} ${mtimeMs}`; } catch { return ''; } };
  for (const file of [...files].sort()) digest.update(`\0${file}\0${textOf(file, ctx)}\0${read(file) ?? large(file)}`);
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
  kept.places.clear();
  return [...plainLines(text)]
    .map(([, line]) => /^Run charter: commit on (\S+) in (.+?)\s*$/u.exec(line))
    .filter(Boolean)
    .map(([, branch, repo]) => ({ branch, repo: real(resolve(project, repo)) }));
}
