// What a JavaScript, TypeScript or Python script does when it runs: the programs it starts, each as the shell command it
// amounts to, and the files it opens, writes and removes. guard.mjs judges the answer; nothing is judged here.
//
// It goes through the script the way the program would, with values in place of data. A value it cannot know becomes
// `$UNKNOWN1`, which the guard reads like any other shell variable. Both sides of a branch count, a loop of unknown length
// counts until its values settle, and a function that nobody calls by name counts with unknown arguments. Where it cannot
// follow the way to a program at all, it says so, and the guard holds the script.
import { createHash } from 'node:crypto';
import { dirname, posix } from 'node:path';
import { parse } from './parse.mjs';

const MAX = { steps: 200_000, idle: 60_000, deeds: 1000, old: 3000, choices: 24, text: 300_000, calls: 24 };
const JS_FS = /^(?:access|append|chmod|chown|close|copy|cp|create|exists|link|lstat|lutimes|mkdir|mkdtemp|open|opendir|read|realpath|rename|rm|stat|symlink|truncate|unlink|unwatch|utimes|watch|write)[A-Z]?\w*$/u;
const JS_STARTS = /^(?:exec|execSync|execFile|execFileSync|spawn|spawnSync|fork)$/u;
const PY_STARTS = /^(?:run|call|check_call|check_output|Popen|getoutput|getstatusoutput)$/u;
const PY_OS_STARTS = /^(?:system|popen|exec[lv]\w*|spawn[lv]\w*|posix_spawnp?|startfile)$/u;
// Packages that start programs by themselves, or do what git and npm do.
const STARTERS = {
  js: /^(?:execa|zx|tinyexec|nano-spawn|node-pty|@lydell\/node-pty|cross-spawn|shelljs|simple-git|isomorphic-git|nodegit|dugite|libnpmpublish|npm|foreground-child|child-process-promise|concurrently|npm-run-all|@npmcli\/.*|just|gulp-shell)(?:\/|$)/u,
  python: /^(?:pexpect|ptyprocess|plumbum|sh|git|dulwich|pygit2|fabric|invoke|paramiko|twine|setuptools|distutils|pip|github|sarge|delegator|envoy|nox)(?:\.|$)/u,
};
const JS_MODULES = /^(?:assert|async_hooks|buffer|child_process|cluster|console|constants|crypto|dgram|diagnostics_channel|dns|domain|events|fs|http2?|https|inspector|module|net|os|path|perf_hooks|process|punycode|querystring|readline|repl|stream|string_decoder|sqlite|test|timers|tls|tty|url|util|v8|vm|wasi|worker_threads|zlib|bun)(?:\/.*)?$/u;
const HIDING = {
  js: /^(?:vm(?:\..*)?|repl\..*|inspector\..*|cluster\.fork|worker_threads\.Worker|module\.(?:_load|_compile|runMain|_extensions.*)|eval|Function|Proxy|process\.(?:binding|_linkedBinding|dlopen|mainModule|execve)|Deno\.(?:run|Command)|Bun\.(?:plugin|build)|WebAssembly.*)$/u,
  python: /^(?:exec|eval|compile|execfile|ctypes(?:\..*)?|pty(?:\..*)?|runpy\..*|code\..*|codeop\..*|imp\..*|timeit\..*|cProfile\..*|profile\..*|pdb\..*|trace\..*|typing\.get_type_hints|inspect\.get_annotations|pickle\.loads?|marshal\.loads?|os\.(?:fork|forkpty)|_posixsubprocess.*|_winapi.*|multiprocessing\.popen.*|sys\.(?:settrace|setprofile|meta_path|path_hooks)|gc\..*|builtins\.(?:exec|eval|compile))$/u,
};
const PRINTS = /^(?:console\.\w+|process\.std(?:out|err)\.write|print|pprint\.\w+|sys\.std(?:out|err)\.write|logging\.\w+)$/u;
const RUNNER = /^(?:run\w*|exec\w*|spawn\w*|sh|shell|system|call|check_\w+|[pP]open|command|cmd|git|npm|\$)$/iu;
const SHOWS = /^(?:s?echo|print(?:ln|f|_json|_exception)?|pprint|ic|log|debug|info|warn\w*|error|critical|exception|success|trace|dir|tabulate|display)$/u;
const SENDS = /^(?:write\w*|send\w*|dumps?|json|post|put|request)$/u; // of these only the whole environment is too much
const COMMAND = /^(?:git|gh|npm|pnpm|yarn|bun|npx|cargo|twine|docker|sudo)(?: \S[^\n]*)?$/u;
const TELLS = /^(?:test|it|describe|suite|expect|assert\w*|ok|equal|match|includes|log|info|warn\w*|error|debug|print|write\w*|say|echo)$/u;
// What acts on a page or a window; ACTS only when it is known to be one.
export const ISOLATED = 'a helper in its own copy of the project is out of reach of this check; start it without "isolated"';
const CLICKS = /^(?:\w*click(?:At)?|requestSubmit|uploadFile)$/iu;
const ACTS = /^(?:type|fill|press|(?:un)?check|select|drag|act|perform|setValue|key\w+|mouse(?:Down|Up))$/u;
const LOCAL = /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?:[:/?#]|$)|^(?:file|about):/iu;
const SENDS_OUT = /^(?:publish|deploy|(?:send|post_|create|merge)_?(?:e?mail|message|release|pull_?request|pr|issue)s?)$/iu;
const REPLACES = /(?:^|\.)(?:setattr|patch|object|spy|spyOn|mock\w*|method|stub|setitem)$/u; // a test puts its own function there

// Programs with a step that must wait for the user; words without one of them are no such step.
const WAITS = /\b(?:git|gh|npm|pnpm|yarn|bun|deno|uv|cargo|docker|podman|hatch|flit|pdm|maturin|mvn|gradlew?|twine|poetry|gem|vsce|ovsx|changeset|lerna|netlify|firebase|wrangler|terraform|tofu|kubectl|helm|pi|omp|brew|crontab|launchctl|sudo|doas|su|ssh|scp|sftp|rsync|curl|wget|make|just|task|semantic-release|release-it|np|standard-version|bump\S*|goreleaser|vercel|heroku|fly|flyctl|gh-pages|publish|release|deploy|push)\b/u;
const SECRET_FILE = /(?:^|\/)(?:\.env(?:rc|\.(?!example|sample|template|dist)[\w.-]+)?|\.dev\.vars|credentials\.json|\.npmrc|\.netrc|\.pypirc|auth\.json|id_(?:rsa|ed25519))$/u;
class Over extends Error {}
class Cut extends Error {}
class Enough extends Error {}
const constant = (c) => ({ c });
const NOTHING = constant(undefined);
const isHole = (v) => Boolean(v?.p) && v.p.length === 1 && typeof v.p[0] === 'object';

/** The parts of a text with neighbours joined. */
function text(parts, more) {
  const p = [];
  for (const part of parts) {
    if (typeof part === 'string' && typeof p.at(-1) === 'string') p[p.length - 1] += part;
    else if (part !== '') p.push(part);
  }
  return { ...more, p: p.length > 0 ? p : [''] };
}
/** The text of a value when nothing in it is unknown. */
const plain = (v) => (v?.p?.length === 1 && typeof v.p[0] === 'string' ? v.p[0] : typeof v?.c === 'number' || typeof v?.c === 'boolean' ? `${v.c}` : undefined);
const makeKey = (v) => (v.p ? JSON.stringify([v.p, v.path, v.file]) : v.o ? `o${v.o.id}` : v.alt ? v.alt.map(keyOf).join('|') : v.fn ? `f${v.fn.at}/${v.env?.id}` : v.nat ? `n${v.nat}${v.on ? keyOf(v.on) : ''}` : v.scope ? `s${v.scope.id}` : v.cls ? `c${v.cls.at}` : v.bound ? `b${keyOf(v.bound)}` : `c${typeof v.c}${v.c}`);
const keys = new WeakMap();
/** Equal for values that are the same. Values never change, only the cells that hold them do. */
function keyOf(v) {
  if (!keys.has(v)) {
    const key = makeKey(v);
    keys.set(v, key.length > 80 ? `#${createHash('sha1').update(key).digest('base64')}` : key);
  }
  return keys.get(v);
}

class Scope {
  static count = 0;
  constructor(up, mod, whole = false) {
    Scope.count += 1;
    Object.assign(this, { id: Scope.count, up, mod, whole, vars: new Map() });
  }
  find(name) {
    for (let scope = this; scope; scope = scope.up) if (scope.vars.has(name)) return scope.vars.get(name);
    return null;
  }
}

/** The names that a body gives a value to, without those of the functions in it. `vars`: only what `var` lifts out of blocks. */
function namesIn(body, python, vars) {
  const names = new Set();
  const outer = new Set();
  const target = (to) => {
    if (!to) return;
    if (to.k === 'name') names.add(to.v);
    else if (to.k === 'list') to.a.forEach(target);
    else if (to.k === 'dict') to.a.forEach(([, one]) => target(one));
    else if (to.k === 'spread') target(to.e);
    else if (to.k === 'set') target(to.to);
  };
  const walk = (node, top) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const one of node) walk(one, top); return; }
    if (python) {
      if (node.k === 'outer') node.names.forEach((name) => outer.add(name));
      if (node.k === 'set' || node.k === 'each') target(node.to);
      if (node.k === 'with') node.items.forEach(({ to }) => target(to));
      if (node.k === 'try') node.handlers.forEach(({ to }) => target(to));
      if (node.k === 'import') node.names.forEach(([, name]) => names.add(name));
      if (node.k === 'switch') node.cases.forEach((one) => one.names.forEach((name) => names.add(name)));
      if (node.k === 'def') names.add(node.name);
      if (['fn', 'class', 'comp'].includes(node.k) || (node.k === 'def' && walk(node.wraps, top) === undefined)) return;
    } else {
      if ((node.k === 'let' || node.k === 'each') && (node.kind === 'var' ? vars : !vars && top && node.k === 'let')) target(node.to);
      if (node.k === 'def' && (top || vars)) names.add(node.name);
      if (node.k === 'import' && top) node.names.forEach(([, name]) => names.add(name));
      if (node.k === 'export' && top) walk(node.def, true);
      if (['fn', 'class', 'def'].includes(node.k)) return;
    }
    const inner = top && !python && node.k !== 'many' ? false : top;
    for (const [key, one] of Object.entries(node)) if (key !== 'at' && typeof one === 'object') walk(one, inner);
  };
  walk(body, true);
  for (const name of outer) names.delete(name);
  return names;
}

/** The names of functions that a script calls somewhere. */
function callNames(node, names) {
  if (!node || typeof node !== 'object') return;
  if (node.k === 'call' && node.f?.k === 'name') names.add(node.f.v);
  for (const one of Object.values(node)) if (typeof one === 'object') callNames(one, names);
}

class Run {
  constructor(opts) {
    Object.assign(this, { opts, python: opts.kind === 'python', deeds: [], known: new Set(), wrote: new Set(), asked: new Set(), texts: new Set(), ids: new Map(), journal: [], idle: false, cells: 0, steps: 0, limit: Infinity, stack: [], place: '', modules: new Map(), made: new Map(), folders: [], pages: new Map(), local: opts.local });
    this.lang = this.python ? 'python' : 'js';
    this.cwd = this.cell(null);
    this.env = this.dict();
    this.filled = new Map(); // lists that a loop filled
    this.later = []; // what waits for `settle`
    this.classes = new Set(); // new ones that nobody made one of yet
  }
  tick() {
    this.steps += 1;
    if (this.steps > this.limit) throw new Cut();
    if (this.idle && (this.steps > this.spare.steps || (this.steps % 256 === 0 && performance.now() > this.spare.until))) { this.partly = true; throw new Enough(); }
    if (this.steps > MAX.steps || (this.steps % 256 === 0 && performance.now() > this.opts.until)) throw new Over('it is too large to follow');
  }

  // Values -----------------------------------------------------------------------------------------------------------
  number(id) {
    if (!this.ids.has(id)) this.ids.set(id, this.ids.size + 1);
    return this.ids.get(id);
  }
  /** Something unknown. The same `id` stands for the same value. */
  hole(id, more) { return { p: [{ h: this.number(id), ...(this.scope?.mod.old && { old: true }), ...more }] }; }
  here(node) { return this.hole(`${this.place}@${node?.at}`); }
  from(v, way) {
    const first = v.p?.find((part) => typeof part === 'object');
    return this.hole(`${keyOf(v)}${way}`.slice(0, 400), { ...(first?.old && { old: true }), ...(first?.env && { env: first.env }), ...(first?.page && { page: first.page }) });
  }
  cell(v) {
    this.cells += 1;
    return { id: this.cells, v };
  }
  put(cell, v) {
    if (v?.lists) (cell.past ??= new Set([cell.v])).add(v); // see `settle`
    const last = this.journal.at(-1);
    if (last && !last.has(cell)) last.set(cell, cell.v);
    cell.v = v;
  }
  list(items) {
    if (items.length > 20_000) throw new Over('it does too much to follow');
    return { o: this.cell({ lists: [items] }) };
  }
  dict(entries = [], more = null) { return { o: this.cell({ map: new Map(entries), more }) }; }
  join(values) {
    const all = new Map();
    for (const v of values.flatMap((one) => one?.alt ?? (one ? [one] : []))) all.set(keyOf(v), v);
    const alt = [...all.values()];
    return alt.length < 2 ? alt[0] ?? NOTHING : alt.length > MAX.choices ? this.hole(`join${this.number(alt.map(keyOf).join('|'))}`) : { alt };
  }
  joinContents(a, b) {
    if (a === b || !b) return a;
    if (!a) return b;
    if (a.lists && b.lists) {
      const lists = [...new Map([...a.lists, ...b.lists].map((one) => [one.map((v) => (v.rest ? `*${keyOf(v.rest)}` : keyOf(v))).join(), one])).values()];
      if (lists.length <= 12) return { lists };
      const id = `mix${this.steps}`;
      this.filled.set(id, { past: [a, b] });
      return { lists: [[{ rest: this.join(lists.flat().map((v) => v.rest ?? v)) }, { rest: this.hole(id, { list: id }) }]] };
    }
    if (a.map && b.map) {
      const map = new Map();
      for (const key of new Set([...a.map.keys(), ...b.map.keys()])) map.set(key, this.join([a.map.get(key) ?? a.more ?? NOTHING, b.map.get(key) ?? b.more ?? NOTHING]));
      return { map, more: a.more ?? b.more };
    }
    return this.isContents(a) || this.isContents(b) ? { map: new Map(), more: this.hole('mixed') } : this.join([a, b]);
  }
  isContents(v) { return Boolean(v?.lists || v?.map); }
  /** Runs each way from the same state and joins what they leave behind. Answers whether every way ends early. */
  branches(...ways) {
    const logs = ways.map((way) => {
      const log = new Map();
      this.journal.push(log);
      const gone = way();
      this.journal.pop();
      const after = new Map([...log.keys()].map((cell) => [cell, cell.v]));
      for (const [cell, v] of log) cell.v = v;
      return { after, gone };
    });
    for (const cell of new Set(logs.flatMap(({ after }) => [...after.keys()]))) {
      const [first, ...others] = logs.map(({ after }) => (after.has(cell) ? after.get(cell) : cell.v));
      this.put(cell, others.reduce((a, b) => this.joinContents(a, b), first));
    }
    return logs.every(({ gone }) => gone === true);
  }
  /** Runs a body as often as it may run. */
  loop(body) {
    const born = this.cells;
    for (let turn = 0; ; turn += 1) {
      const log = new Map();
      this.journal.push(log);
      this.branches(() => {}, () => { body(); });
      this.journal.pop();
      const changed = [...log].filter(([cell, old]) => cell.id <= born && old !== cell.v && this.print(old) !== this.print(cell.v));
      for (const [cell, old] of log) { const { v } = cell; cell.v = old; this.put(cell, v); }
      if (changed.length === 0 || turn > 2) return;
      if (turn === 1) {
        for (const [cell] of changed) {
          const { v } = cell;
          const more = this.hole(`loop${cell.id}`, v?.lists && { list: cell.id });
          this.filled.set(cell.id, cell);
          this.put(cell, v?.lists ? { lists: [...v.lists.map((one) => [...one, { rest: more }])] } : v?.map ? { map: v.map, more } : this.join([v, more]));
        }
      }
    }
  }
  print(v) { return !v ? '' : v.lists ? v.lists.map((one) => one.map((item) => (item.rest ? `*${keyOf(item.rest)}` : keyOf(item))).join()).join(';') : v.map ? [...v.map].map(([key, one]) => `${key}:${keyOf(one)}`).join() + Boolean(v.more) : keyOf(v); }

  toText(v) {
    if (v.p) return v;
    if (v.alt) return this.join(v.alt.map((one) => this.toText(one)));
    if (v.nat === 'process.env' || v.nat === 'os.environ' || v.o?.v.whole) return this.hole('env', { env: '*' });
    if (v.nat?.startsWith('text.')) return this.from(v.on, v.nat.slice(4));
    const known = plain(v);
    if (known !== undefined) return text([known]);
    if (v.o?.v.lists?.length === 1 && !this.python && v.o.v.lists[0].every((one) => !one.rest)) return this.over(v.o.v.lists[0], (all) => text(all.flatMap((one, at) => [at ? ',' : '', ...this.parts(one)])));
    return this.hole(`text${keyOf(v)}`);
  }
  /** The parts of one text; several that it may be count as unknown. */
  parts(v) {
    const said = this.toText(v);
    return said.p ?? this.hole(`any${keyOf(said)}`).p;
  }
  /** Calls `use` with every choice of the values that have more than one. */
  over(values, use) {
    let ways = [[]];
    for (const v of values) {
      const alt = v?.alt ?? [v];
      ways = ways.flatMap((way) => alt.map((one) => [...way, one]));
      if (ways.length > MAX.choices * 2) return use(values.map((one) => (one?.alt ? this.hole(`many${keyOf(one).slice(0, 200)}`) : one)), false);
    }
    return this.join(ways.map((way) => use(way, ways.length === 1)));
  }
  /** The items of a list, a text or a dict in order, or null when it is not known which there are. */
  items(v) {
    if (v.o?.v.lists) return v.o.v.lists.length === 1 && v.o.v.lists[0].every((one) => !one.rest) ? v.o.v.lists[0] : null;
    if (v.o?.v.map && !v.o.v.more) return this.python ? [...v.o.v.map.keys()].map((key) => text([key])) : null;
    const known = v.p && !v.path ? plain(v) : undefined;
    return known !== undefined && known.length < 60 ? [...known].map((one) => text([one])) : null;
  }
  /** Any one item of a value. */
  any(v) {
    if (v.alt) return this.join(v.alt.map((one) => this.any(one)));
    if (v.o?.v.lists) return this.join(v.o.v.lists.flat().map((one) => one.rest ?? one));
    if (v.o?.v.map) return this.join([...v.o.v.map.values(), ...(v.o.v.more ? [v.o.v.more] : []), ...(v.o.v.whole ? [this.hole('env', { env: '*' })] : [])]);
    return this.from(this.toText(v), '[]');
  }
  each(v, use) {
    if (v.o?.v.lists?.length > 1 && v.o.v.lists.length < 5) {
      this.branches(...v.o.v.lists.map((one) => () => { this.each(this.list(one), use); }));
      return;
    }
    const items = v.alt ? null : this.items(v);
    if (items && items.length > 0 && items.length <= 40) for (const item of items) use(item);
    // Of an empty list no item says anything, but what the body does with other values counts.
    else this.loop(() => use(items?.length === 0 ? this.hole('no item', { old: true }) : this.any(v)));
  }
  /** What a value is in JSON, or undefined when a part of it is unknown. */
  data(v) {
    if (v.p) return plain(v);
    if ('c' in v) return v.c ?? null;
    if (v.o?.v.lists) return this.items(v)?.map((one) => this.data(one));
    return v.o?.v.map && !v.o.v.more && !v.o.v.whole ? Object.fromEntries([...v.o.v.map].map(([key, one]) => [key, this.data(one)])) : undefined;
  }
  value(data) {
    this.tick();
    if (typeof data === 'string') return text([data]);
    if (Array.isArray(data)) return this.list(data.map((one) => this.value(one)));
    return data && typeof data === 'object' ? this.dict(Object.entries(data).map(([key, one]) => [key, this.value(one)])) : constant(data);
  }

  // What it does -----------------------------------------------------------------------------------------------------
  /** A text for the guard. `quote`: as one word of a shell command. */
  show(v, quote) {
    const parts = this.parts(v);
    let said = '';
    for (const part of parts) {
      if (typeof part === 'string') said += quote ? `'${part.replaceAll("'", "'\\''")}'` : part;
      else {
        if (part.old) this.sawOld = true; else this.sawNew = true;
        const name = part.name ? '*' : part.env && part.env !== '*' ? `$${part.env}` : `$UNKNOWN${part.h}`;
        said += quote && !part.name ? `"${name}"` : name;
      }
    }
    return quote ? said.replaceAll("''", '') || "''" : said;
  }
  /** An unknown value that only older code brought in is that code's business, which the guard checks in its own way. */
  deed(make) {
    this.sawOld = this.sawNew = false;
    const deed = make();
    if (this.sawOld && !this.sawNew) return;
    if (this.idle) { // a function that this run does not call: its parameters say nothing, only what is written out in it does
      if (/^(?:read|write|remove)$/u.test(deed.do) && deed.path.startsWith('$')) return;
      deed.idle = true;
    }
    if (deed.do === 'talk' && !deed.verb && !WAITS.test(deed.command)) return;
    const key = JSON.stringify(deed);
    if (this.known.has(key)) return; // the same thing again, with no file written since
    if (deed.do === 'write' && !deed.keeps) this.known.clear();
    this.known.add(key);
    this.deeds.push(deed);
    if (this.deeds.length > MAX.deeds) throw new Over('it does too much to follow');
  }
  lose(why, never) { if (!this.scope?.mod.old) this.deed(() => ({ do: 'lost', why, never })); }
  file(what, v, more) {
    this.over([v], ([one]) => {
      if (v.alt && 'c' in one && one.c === undefined) return NOTHING; // one of the ways leaves the name without a value, and no file has such a name
      const path = this.within(this.toText(one));
      if (what === 'remove' && path.p.some((part) => part.list)) { this.later.push({ path, more, scope: this.scope, idle: this.idle }); return NOTHING; }
      this.deed(() => ({ do: what, path: this.show(path), ...(what === 'remove' && this.wrote.has(this.show(this.toText(one))) && { made: true }), whole: isHole(path) && !path.p[0].name, known: plain(path) !== undefined, ...more }));
      return NOTHING;
    });
  }
  /**
   * Deleting an item of a list that a loop filled: at the end it is known what was ever put into the list, and each of
   * these is deleted. Something unknown among them stays unknown.
   */
  settle() {
    const items = (cell, seen = new Set()) => (seen.has(cell) ? [] : [...seen.add(cell) && (cell.past ?? [cell.v])].flatMap((v) => (v?.lists ?? [[{ rest: this.hole('gone') }]]).flat()).flatMap((one) => one.rest ?? one).flatMap((one) => one.alt ?? [one]).flatMap((one) => (isHole(one) && one.p[0].list ? items(this.filled.get(one.p[0].list), seen) : [one])));
    for (const { path, more, scope, idle } of this.later) {
      Object.assign(this, { scope, idle });
      let ways = [[]];
      for (const part of path.p) {
        const found = part.list && !this.partly && !this.short ? [...new Map(items(this.filled.get(part.list)).map((one) => [keyOf(one), one])).values()] : [];
        const known = found.length > 0 && found.length <= 40 && ways.length <= 40 && found.every((one) => one.p);
        ways = ways.flatMap((way) => (known ? found.map((one) => [...way, ...one.p]) : [[...way, part]]));
      }
      for (const way of ways) { const one = text(way); this.deed(() => ({ do: 'remove', path: this.show(one), whole: isHole(one), known: plain(one) !== undefined, ...more })); }
    }
  }
  /** A path as seen from where the script was started. */
  within(path) {
    const cwd = this.cwd.v;
    const first = path.p[0];
    return !cwd || typeof first !== 'string' || /^(?:[/~]|file:)/u.test(first) ? path : text([...this.parts(cwd), '/', ...path.p], { path: path.path });
  }
  /** Whether the script may have written a file of this name before, so that it no longer holds what it does now. */
  changed(path) {
    return [...this.wrote].some((one) => {
      const [, start, end] = /^([^$*]*)(?:[^]*[$*]\w*)?([^]*)$/u.exec(one);
      const name = posix.basename(end || start);
      return (path.includes('litpi-made-') || !start.includes('litpi-made-')) && (one === start || end.includes('/') ? posix.basename(path) === name : path.endsWith(end));
    });
  }
  write(v, body, more = false, copies = false) {
    if (body) this.prints([body], true);
    this.over([v], ([one]) => { this.wrote.add(this.show(this.toText(one))); return NOTHING; });
    const known = body && !body.alt ? plain(body) : undefined;
    this.file('write', v, { body: known, more, ...(copies && { copies }) });
  }
  /** One program. words: values and { rest } for any number of unknown ones; or `line`, for a shell. */
  start({ words, line, cwd, env, input, piped, shell }) {
    const lists = words ? this.spread(words) : [[line]];
    const where = cwd && !('c' in cwd) ? this.over([cwd], ([one]) => this.within(this.toText(one))) : this.cwd.v;
    let count = 0;
    const say = (all, sure) => {
      const [folder, ...rest] = all;
      count += 1;
      this.deed(() => {
        let command;
        if (line) command = this.show(rest[0]);
        else command = rest.map((one) => (one.rest ? `$UNKNOWN${this.hole('rest').p[0].h}${this.seen(one.rest)}` : this.show(one, !shell))).join(' ');
        const settings = this.settings(env);
        if (settings && !line) command = `${settings} ${command}`;
        else if (settings) command = `export ${settings}; ${command}`;
        const known = input ? plain(input) : undefined;
        if (known !== undefined) command = line || shell ? `printf %s "$UNKNOWN" | (${command}\n)` : `${command} <<'LITPI_END'\n${known}\nLITPI_END`;
        else if (piped || (input && !('c' in input))) command = `printf %s "$UNKNOWN" | (${command}\n)`;
        if (folder) command = `cd ${this.show(folder, true)} && ${command}`;
        return { do: 'run', command, sure };
      });
      return NOTHING;
    };
    for (const list of lists) this.over([where, ...list], (all, sure) => say(all, sure && lists.length === 1));
    return count;
  }
  seen(v) {
    for (const part of v.p ?? []) if (part.old) this.sawOld = true; else if (typeof part === 'object') this.sawNew = true;
    return '';
  }
  /** Changes of the environment that a program gets. */
  settings(env) {
    const all = new Map(this.env.o.v.map);
    for (const one of env ? env.alt ?? [env] : []) {
      if (one.o?.v.map) for (const [key, v] of one.o.v.map) all.set(key, v);
      if (one.o?.v.unsure) all.set('PATH', this.hole('path'));
    }
    return [...all].filter(([key]) => /^\w+$/u.test(key)).map(([key, v]) => `${key}=${this.show(v.alt ? this.hole(`any${keyOf(v).slice(0, 99)}`) : v, true)}`).join(' ');
  }
  /** The lists of words that a list value, or several, can stand for. */
  spread(words) {
    let lists = [[]];
    for (const word of words) {
      const more = word.flat ? word.flat.alt ? word.flat.alt.flatMap((one) => one.o?.v.lists ?? [[{ rest: this.toText(one) }]]) : word.flat.o?.v.lists ?? (this.items(word.flat) && !word.flat.p ? [this.items(word.flat)] : [[{ rest: this.toText(word.flat) }]]) : [[word]];
      lists = lists.flatMap((list) => more.map((one) => [...list, ...one]));
      if (lists.length > MAX.choices) throw new Over('it has too many ways to start a program');
    }
    return lists;
  }

  // Names and members ------------------------------------------------------------------------------------------------
  native(nat, on) { return on ? { nat, on } : { nat }; }
  module(name, node) {
    const id = name.replace(/^node:/u, '');
    if (this.python) return STARTERS.python.test(id) ? this.starter(id, node) : id === 'builtins' ? this.native('global') : this.native(id);
    if (id === 'bun') return this.native('Bun');
    if (JS_MODULES.test(id)) return this.native(id.replace(/^(fs|path|timers|stream|util|dns|readline|assert)\/.*/u, '$1'));
    return STARTERS.js.test(id) ? this.starter(id, node) : this.native(`pkg:${id}`);
  }
  starter(id) {
    this.lose(`it uses ${id}, which starts programs by itself`);
    return this.hole(`starter ${id}`);
  }
  global(name, node) {
    if (this.opts.cell && ['sh', 'write', 'read', 'env', 'tool'].includes(name)) return this.native(`cell.${name}`);
    if (this.opts.cell && /^(?:commit|browser|computer)$/u.test(name)) return this.hole(name, { page: name });
    if (this.opts.cell && ['print', 'display'].includes(name)) return this.native('print');
    if (this.python) {
      const { file } = this.scope.mod;
      if (name === '__name__') return text([this.scope.mod.main ? '__main__' : 'module']);
      if (name === '__file__') return file ? text([file]) : this.hole('file');
      if (name === '__builtins__') return this.native('global');
      if (['Path', 'PurePath', 'PosixPath'].includes(name)) return this.native('pathlib.Path');
      if (/^(?:subprocess|os|sys|shutil|json|tempfile|glob|re|io|pathlib|importlib|runpy|ctypes|pty)$/u.test(name)) return this.native(name);
      return /^(?:print|open|exec|eval|compile|execfile|getattr|setattr|vars|globals|locals|__import__|str|int|float|bool|len|list|tuple|set|frozenset|dict|sorted|reversed|enumerate|zip|map|filter|range|isinstance|super|type|iter|next|repr|bytes|bytearray|chr|format|breakpoint|input)$/u.test(name) ? this.native(name) : this.hole(`name ${name}`);
    }
    if (JS_STARTS.test(name)) return this.native(`child_process.${name}`);
    if (JS_FS.test(name) && /(?:Sync|File|Stream)$/u.test(name)) return this.native(`fs.${name}`);
    if (name === 'child_process' || name === 'fs') return this.native(name);
    if (['join', 'resolve', 'dirname', 'basename'].includes(name)) return this.native(`path.${name}`);
    if (['os', 'path', 'url'].includes(name)) return this.native(name);
    if (['tmpdir', 'homedir'].includes(name)) return this.native(`os.${name}`);
    if (['fileURLToPath', 'pathToFileURL'].includes(name)) return this.native(`url.${name}`);
    if (name === 'Worker') return this.native('worker_threads.Worker');
    if (name === 'globalThis' || name === 'global' || name === 'window') return this.native('global');
    const { file } = this.scope.mod;
    if (name === '__dirname') return text([file ? dirname(file) : '.']);
    if (name === '__filename') return file ? text([file]) : this.hole('file');
    if (name === 'NaN' || name === 'Infinity') return this.here(node);
    return /^(?:require|process|console|JSON|Object|Array|String|Number|Buffer|atob|btoa|Promise|Reflect|Proxy|eval|Function|Bun|Deno|URL|Map|Set|WeakMap|import\.meta|import\(\)|setTimeout|setInterval|setImmediate|queueMicrotask|structuredClone|encodeURIComponent|decodeURIComponent|WebAssembly|Symbol|Math|fetch|\$)$/u.test(name) ? this.native(name) : this.hole(`name ${name}`);
  }
  read(path) {
    const known = plain(path);
    const found = known === undefined || this.changed(known) ? undefined : this.opts.read(known);
    return typeof found === 'string' && found.length < MAX.text ? text([found]) : this.from(this.toText(path), ' text');
  }
  /** The member of something native; `made`: the script works its name out. */
  member(v, key, made) {
    const { nat } = v;
    const deep = `${nat}.${key}`;
    const guarded = this.python ? /^(?:os|sys|subprocess|global|sys\.modules|importlib|builtins)$/u : /^(?:child_process|process|global|fs|module|require)$/u;
    if (made && guarded.test(nat) && !(nat === 'fs' && !this.python)) this.lose('it looks a program starter up under a name it makes up');
    if (v.on) {
      if (nat === 'loaded') return key === 'loader' ? this.native('loader', v.on) : NOTHING;
      if (nat === 'loader') return this.native('loader.run', v.on);
      if (nat === 'file' && ['write', 'writelines', 'read', 'readlines', 'readline', 'text', 'json', 'name', 'buffer', 'close'].includes(key)) return key === 'name' ? v.on : key === 'buffer' ? v : { nat: `file.${key}`, on: v.on, mode: v.mode };
      return this.from(this.toText(v), `.${key}`);
    }
    if (this.python) {
      if (nat === 'global') return this.global(key);
      if (key === '__dict__') return v;
      if (/^__(?!name|file|doc|version|init__|class__)\w+__$/u.test(key)) this.lose('it goes behind the names of Python');
      if (nat === 'os.environ') return /^(?:items|keys|values|get|copy|update|pop|setdefault|clear)$/u.test(key) ? this.native(deep) : this.setting(key);
      if (nat === 'sys.modules') return key === '__main__' || key === 'module' ? { scope: this.scope.mod.scope } : this.module(key);
      if (deep === 'sys.executable') return text(['python3']);
      if (deep === 'sys.argv') return this.argv;
      if (deep === 'os.sep') return text(['/']);
      if (deep === 'os.pathsep') return text([':']);
      if (deep === 'os.linesep') return text(['\n']);
      if (deep === 'os.devnull') return text(['/dev/null']);
      return /^string\.\w+/u.test(deep) ? this.hole(deep) : this.native(deep);
    }
    if (key === 'default' || deep === 'fs.promises' || deep === 'path.posix') return v;
    if (nat === 'global') return this.global(key);
    if (nat === 'process.env') return this.setting(key);
    if (deep === 'process.argv') return this.argv;
    if (deep === 'process.execPath' || deep === 'process.argv0') return text(['node']);
    if (['process.platform', 'process.pid', 'process.version', 'process.versions', 'process.arch', 'process.stdin', 'process.exitCode'].includes(deep)) return this.hole(deep);
    const { file } = this.scope.mod;
    if (nat === 'import.meta') return { url: file ? text([`file://${file}`]) : this.hole('file'), dirname: text([file ? dirname(file) : '.']), filename: file ? text([file]) : this.hole('file'), main: constant(true) }[key] ?? this.native(deep);
    if (deep === 'path.sep') return text(['/']);
    if (deep === 'os.EOL') return text(['\n']);
    if (deep === 'process.mainModule' || deep === 'require.cache') { this.lose('it reaches for the loader of the program'); return this.hole(deep); }
    if (deep === 'require.main') return this.native('module');
    if (nat === 'module' && key === 'exports') return this.scope.mod.exports;
    return this.native(deep);
  }
  setting(key) {
    const own = this.env.o.v.map.get(key);
    if (own) return own;
    if (key === 'HOME') return text([this.opts.home]);
    if (key === 'TMPDIR') return text([this.opts.tmp]);
    return /^\w+$/u.test(key) ? this.hole(`env ${key}`, { env: key }) : this.hole(`env ${key}`);
  }
  classMember(cls, name) {
    for (let one = cls, turn = 0; one && turn < 20; one = one.base, turn += 1) {
      if (one.fields?.o.v.map.has(name)) return one.fields.o.v.map.get(name);
      if (one.fields && !one.base) return null;
      if (!one.fields) return this.hole(`base ${name}`);
    }
    return null;
  }
  bind(v, self, cls) {
    if (!v.fn || v.self) return v;
    const bound = { ...v, self: this.python ? (v.fn.fixed ? null : v.fn.ofClass ? cls : self) : self };
    return v.fn.lazy ? this.call(bound, [], new Map(), v.fn) : bound;
  }
  get(v, key, made = false, node = null) {
    this.tick();
    if (v.alt) return this.join(v.alt.map((one) => this.get(one, key, made, node)));
    if (key.alt) return this.join(key.alt.map((one) => this.get(v, one, made, node)));
    const name = plain(key);
    if (v.nat) {
      if (name === undefined) {
        const env = key.p?.find((part) => part.env);
        if (/^(?:process\.env|os\.environ)$/u.test(v.nat)) return this.hole(`env ${keyOf(key)}`, env && { env: '*' });
        if (/^(?:child_process|process|global|module|require|os|sys|sys\.modules|subprocess|importlib|Bun|cell\.tool)$/u.test(v.nat) && !v.on) this.lose('it looks a program starter up under a name this check cannot see');
        return this.from(this.toText(v.on ?? this.hole(v.nat)), `[${keyOf(key)}]`);
      }
      return this.member(v, name, made);
    }
    if (v.scope) {
      if (name === undefined) return this.join([...v.scope.vars.values()].map((cell) => cell.v));
      return v.scope.vars.get(name)?.v ?? (name === '__dict__' ? v : v.hollow ? this.hole(`in ${name}`) : NOTHING);
    }
    if (v.is) {
      if (name === undefined) return this.join([this.any(v), ...(v.is.fields ? [this.bindAll(v)] : [])]);
      const own = v.o.v.map.get(name);
      const shared = own ? null : this.classMember(v.is, name);
      return own ?? (shared && this.bind(shared, v, v.is)) ?? this.from({ p: [`${keyOf(v)}`] }, `.${name}`);
    }
    if (v.cls) {
      if (name === undefined) return this.join([...v.fields.o.v.map.values()]);
      const shared = this.classMember(v, name);
      return shared ? (shared.fn && this.python ? { ...shared, self: shared.fn.ofClass ? v : null } : shared.fn ? { ...shared, self: v } : shared) : this.hole(`${keyOf(v)}.${name}`);
    }
    if (v.o) {
      const { lists, map, more } = v.o.v;
      if (lists) {
        if (key.c !== undefined || (made && /^-?\d+$/u.test(name ?? ''))) {
          return this.join(lists.map((one) => {
            const until = one.findIndex((item) => item.rest);
            const at = Number(name) < 0 && this.python ? (until < 0 ? one.length + Number(name) : one.length) : Number(name);
            return until >= 0 && at >= until ? this.join(one.slice(until).map((item) => item.rest ?? item)) : one[at] ?? NOTHING;
          }));
        }
        if (name === 'length') return lists.length === 1 && lists[0].every((one) => !one.rest) ? constant(lists[0].length) : this.hole(`length${v.o.id}`);
        return name === undefined ? this.any(v) : this.native(`list.${name}`, v);
      }
      if (name === undefined) return this.any(v);
      if (map.has(name)) { const found = map.get(name); return !this.python && found.fn && !found.self && !found.fn.arrow ? { ...found, self: v } : found; }
      if (more) return more;
      if (v.o.v.whole && !/^(?:get|items|keys|values|pop|copy|update|setdefault)$/u.test(name)) return this.setting(name);
      return this.python || /^(?:get|set|has|keys|values|entries|forEach|add|delete|size|hasOwnProperty|toString)$/u.test(name) ? this.native(`dict.${name}`, v) : NOTHING;
    }
    if (v.fn || v.bound) return ['call', 'apply', 'bind'].includes(name) ? this.native(`fn.${name}`, v) : /^(?:__globals__|__code__|__closure__|constructor)$/u.test(name) ? (this.lose('it goes behind a function'), this.hole(name)) : this.hole(`${keyOf(v)}.${name}`);
    if (name === undefined) return this.from(this.toText(v), `[${keyOf(key)}]`);
    if (v.p && this.python && (v.path || v.dir || isHole(v))) {
      const known = plain(v);
      if (name === 'name' && v.dir) return v;
      if (['parent', 'name', 'stem', 'suffix'].includes(name) && known !== undefined) return text([{ parent: posix.dirname(known), name: posix.basename(known), stem: posix.parse(known).name, suffix: posix.extname(known) }[name]], { path: name === 'parent' });
      if (name === 'parent' && !isHole(v)) return this.cut(v);
    }
    if (/^(?:__globals__|__subclasses__|__builtins__|__bases__|__mro__|__base__|__getattribute__|__loader__|__code__)$/u.test(name)) this.lose('it goes behind the names of Python');
    if (name === 'constructor' && !this.python) return this.native('constructor');
    if (!this.python && ['href', 'pathname'].includes(name) && v.p && !isHole(v)) return v;
    if (name === 'length' && plain(v) !== undefined) return constant(plain(v).length);
    if (/^\d+$/u.test(name) && plain(v) !== undefined) return text([plain(v)[Number(name)] ?? '']);
    return this.native(`text.${name}`, this.toText(v));
  }
  bindAll(v) { return this.join([...v.is.fields.o.v.map.values()].map((one) => this.bind(one, v, v.is))); }
  /** The folder of a path with an unknown part. */
  cut(v) {
    const last = v.p.at(-1);
    const at = typeof last === 'string' ? last.replace(/\/+$/u, '').lastIndexOf('/') : -1;
    return at >= 0 ? text([...v.p.slice(0, -1), last.slice(0, at)], { path: v.path }) : typeof last === 'object' && last.name && typeof v.p.at(-2) === 'string' ? text([...v.p.slice(0, -2), v.p.at(-2).replace(/\/$/u, '')], { path: v.path }) : text([...v.p, '/..'], { path: v.path });
  }
  setMember(v, key, value) {
    if (v.alt) { this.branches(...v.alt.map((one) => () => { this.setMember(one, key, value); })); return; }
    const name = plain(key);
    if (v.nat === 'process.env' || v.nat === 'os.environ') this.setMember(this.env, name === undefined ? text(['PATH']) : key, value);
    else if (v.nat === 'module' && name === 'exports') this.scope.mod.exports = value;
    else if (v.nat === 'process' && name === 'env') this.lose('it replaces the environment');
    else if (v.scope && name !== undefined) this.put(v.scope.vars.get(name) ?? v.scope.vars.set(name, this.cell()).get(name), value);
    else if (v.cls) this.setMember(v.fields, key, value);
    else if (v.o?.v.map) {
      const { map, more } = v.o.v;
      if (name === undefined) this.put(v.o, { map: new Map([...map].map(([one, old]) => [one, this.join([old, value])])), more: more ? this.join([more, value]) : value, unsure: true });
      else this.put(v.o, { ...v.o.v, map: new Map(map).set(name, value) });
    } else if (v.o?.v.lists) {
      this.put(v.o, { lists: v.o.v.lists.map((one) => {
        if (name === 'length') return [...one, { rest: this.hole('cut') }];
        if (!/^\d+$/u.test(name ?? '') || one.slice(0, Number(name)).some((item) => item.rest) || Number(name) > one.length + 50) return [...one.map((item) => (item.rest ? item : this.join([item, value]))), { rest: value }];
        const next = [...one];
        while (next.length < Number(name)) next.push(NOTHING);
        next[Number(name)] = value;
        return next;
      }) });
    }
  }
  assign(to, value, declare = false) {
    if (!to) return;
    if (to.k === 'name') {
      let cell = declare ? this.scope.vars.get(to.v) : this.scope.find(to.v);
      if (!cell) {
        let { scope } = this;
        if (!declare) while (scope.up && !scope.whole) scope = scope.up;
        cell = this.cell();
        scope.vars.set(to.v, cell);
      }
      this.put(cell, value);
    } else if (to.k === 'get') this.setMember(this.eval(to.o), this.eval(to.p), value);
    else if (to.k === 'set') this.assign(to.to, value.c === undefined && 'c' in value ? this.eval(to.e) : isHole(value) ? this.join([value, this.eval(to.e)]) : value, declare);
    else if (to.k === 'list') {
      to.a.forEach((one, at) => {
        if (one?.k === 'spread') this.assign(one.e, this.call(this.get(value.o ? value : this.list([{ rest: this.any(value) }]), text(['slice'])), [constant(at)], new Map(), to), declare);
        else if (one) this.assign(one, value.o?.v.lists ? this.get(value, constant(at)) : value.alt ? this.join(value.alt.map((v) => (v.o?.v.lists ? this.get(v, constant(at)) : this.from(this.toText(v), `[${at}]`)))) : this.items(value)?.[at] ?? this.from(this.toText(value), `[${at}]`), declare);
      });
    } else if (to.k === 'dict') {
      const taken = [];
      for (const [key, one] of to.a) {
        if (key) {
          const name = this.eval(key);
          taken.push(plain(name));
          this.assign(one, this.get(value, name, key.k !== 'text', to), declare);
        } else this.assign(one, value.o?.v.map ? this.dict([...value.o.v.map].filter(([name]) => !taken.includes(name)), value.o.v.more) : value, declare);
      }
    }
  }

  // Functions --------------------------------------------------------------------------------------------------------
  closure(fn, self) {
    const v = { fn, env: this.scope, ...(self && { self }) };
    if (!this.made.has(fn)) this.made.set(fn, { v, called: false, handed: false, mod: this.scope.mod });
    else this.made.get(fn).v = v;
    return v;
  }
  /** Any function in these values may be called from now on by code that is not here. */
  hand(values, callee, node) {
    for (const v of values.flatMap((one) => one?.rest ?? one?.alt ?? [one]).filter(Boolean)) {
      const inner = v.o && !v.is ? [this.any(v)].flatMap((one) => one.alt ?? [one]) : [];
      for (const one of [v, ...inner]) {
        if (one.o?.v.lists && !TELLS.test(callee)) (one.o.past ??= new Set([one.o.v])).add(null); // it may put anything into the list
        if (one.fn) {
          const known = this.made.get(one.fn);
          if (known) known.handed = true;
          if (this.stack.length < MAX.calls) this.loop(() => this.loose(one));
        }
        const nat = one.bound?.nat ?? one.nat;
        if (nat && !REPLACES.test(callee) && (this.python ? /^(?:subprocess(?:\.(?:run|call|check_\w+|Popen|get\w+))?|os\.(?:system|popen|exec\w+|spawn\w+)|exec|eval|importlib(?:\.import_module)?|__import__)$/u : /^(?:child_process(?:\.\w+)?|require|eval|Function|global|Bun(?:\.(?:\$|spawn\w*))?)$/u).test(nat)) this.lose('it hands a program starter to something this check cannot see');
      }
    }
    void node;
  }
  /** Calls a function with arguments nobody knows. */
  loose(v) {
    const temp = (one) => this.opts.pytest && v.env.mod.main && one.to.v === 'tmp_path' && (/^test/u.test(v.fn.name ?? '') || v.fn.fixture);
    const args = v.fn.params.filter((one) => !one.rest && !one.both).map((one, at) => (temp(one) ? { ...this.temporary(text([`${this.opts.tmp}/`]), v.fn), path: true } : this.hole(`param${at}@${v.fn.at}`)));
    return this.call(v, [...args, { rest: this.hole(`params@${v.fn.at}`) }], new Map(), { at: `f${v.fn.at}` });
  }
  bindParams(fn, args, kw, more) {
    const until = args.findIndex((one) => one.rest);
    const known = until < 0 ? args.length : until;
    const any = until < 0 ? null : this.join(args.slice(until).map((one) => one.rest ?? one));
    const left = new Map(kw);
    let at = 0;
    for (const param of fn.params) {
      const { k, v } = param.to;
      const name = k === 'name' ? v : null;
      const spare = param.d ? this.eval(param.d) : null;
      let value;
      if (param.rest) value = this.list(args.slice(at));
      else if (param.both) value = this.dict([...left], more);
      else if (name && left.has(name) && this.python) { value = left.get(name); left.delete(name); at += param.named || at >= known ? 0 : 1; } else if (!param.named && at < known) { value = args[at]; at += 1; } else if (any && !param.named) value = spare ? this.join([any, spare]) : any;
      else if (more) value = spare ? this.join([more, spare]) : more;
      if (spare && (!value || ('c' in value && value.c === undefined && !this.python))) value = spare;
      this.assign(param.to, value ?? (this.python ? this.hole(`param@${param.to.at}`) : NOTHING), true);
    }
  }
  /** Goes only so far into an older file: it was here before the run, and the guard checks it in its own way too. */
  within_(steps, use) {
    const { scope, place, returns, limit } = this;
    const [depth, stack] = [this.journal.length, this.stack.length];
    this.limit = Math.min(limit, this.steps + steps);
    try { return use(); } catch (error) {
      if (!(error instanceof Cut) || limit !== Infinity) throw error;
      while (this.journal.length > depth) for (const [cell, old] of this.journal.pop()) { const log = this.journal.at(-1); if (log && !log.has(cell)) log.set(cell, old); }
      this.stack.length = stack;
      Object.assign(this, { scope, place, returns });
      // What the older file would still have called of a new one is looked at with unknown arguments instead.
      for (const one of this.made.values()) if (!one.mod.old) one.called = false;
      this.short = true;
      return null;
    } finally { this.limit = limit; }
  }
  call(v, args, kw = new Map(), node = null, more = null) {
    if (v.fn && v.env.mod.old && this.limit === Infinity) return this.within_(MAX.old, () => this.call(v, args, kw, node, more)) ?? this.here(node);
    this.tick();
    if (v.alt) {
      const results = [];
      this.branches(...v.alt.map((one) => () => { results.push(this.call(one, args, kw, node, more)); }));
      return this.join(results);
    }
    if (v.bound) return this.call(v.bound, [...v.args, ...args], new Map([...v.kw, ...kw]), node, more);
    if (v.nat) return this.native_(v, args, kw, node, more);
    if (v.cls) return this.make(v, args, kw, node, more);
    if (!v.fn) return this.unknown(v, args, kw, node);
    const { fn } = v;
    const known = this.made.get(fn);
    if (known) known.called = true;
    const again = this.stack.filter((one) => one === fn).length;
    if (again > 3 || this.stack.length > MAX.calls) return this.here(node);
    const [before, place] = [this.scope, this.place];
    // Deep down it goes on once with unknown arguments, which stand for all the calls that would follow.
    const cut = again === 3 || this.stack.length === MAX.calls;
    this.scope = new Scope(v.env, v.env.mod, true);
    this.place = `${place}/${node?.at}`.slice(-200);
    this.stack.push(fn);
    try {
      if (v.self && (!fn.arrow || this.python)) if (!this.python) this.assign({ k: 'name', v: 'this' }, v.self, true);
      const all = this.python && v.self ? [v.self, ...args] : args;
      const given = cut ? fn.params.map((_, at) => (this.python && v.self && at === 0 ? v.self : this.hole(`param${at}@${fn.at}`))) : all;
      if (!this.python && !fn.arrow) this.assign({ k: 'name', v: 'arguments' }, this.list(given), true);
      this.bindParams(fn, given, cut ? new Map() : kw, cut ? null : more);
      if (fn.e) return this.eval(fn.e);
      const outer = this.returns;
      this.returns = [];
      this.body(fn.body, true);
      const ends = this.returns.filter((one) => !one.given);
      const yielded = this.returns.filter((one) => one.given); // of a generator
      this.returns = outer;
      if (yielded.length > 0) return this.list(yielded.map((one) => ({ rest: one.given })));
      return ends.length > 0 ? this.join(ends) : NOTHING;
    } finally {
      this.stack.pop();
      [this.scope, this.place] = [before, place];
    }
  }
  make(cls, args, kw, node, more) {
    const self = { ...this.dict(), is: cls };
    for (let one = cls, chain = [], turn = 0; ; one = one.base, turn += 1) {
      if (one?.fields && turn < 20) { chain.push(one); this.classes.delete(one); continue; }
      for (const part of chain.reverse()) for (const [name, make] of part.own ?? []) this.setMember(self, text([name]), make(self));
      break;
    }
    const start = this.classMember(cls, this.python ? '__init__' : 'constructor');
    if (start?.fn) this.call({ ...start, self }, args, kw, node, more);
    else this.hand(args, 'class', node);
    return self;
  }
  /** Something from outside this script is called. */
  unknown(v, args, kw, node) {
    const name = v.nat?.split('.').at(-1) ?? (node?.f?.k === 'name' ? node.f.v : node?.f?.p?.v) ?? '';
    if (v.p?.[0]?.gone) this.lose('it calls a function of a file that is not here');
    this.hand([...args, ...kw.values()], name, node);
    const kept = this.opts.cell && this.helper(name, v.nat ? v.on : v, args, kw, node);
    if (kept && name === 'commit') return kept;
    for (const one of args) if (one.o?.v.lists && !one.is && v.p && !v.nat && !this.scope.mod.old && node?.f?.k === 'name') this.put(one.o, { lists: one.o.v.lists.map((list) => (list.some((item) => item.rest) ? list : [...list, { rest: this.hole(`added${one.o.id}`) }])) });
    const method = v.nat?.startsWith('text.');
    if (SHOWS.test(name) || SENDS.test(name)) this.prints([...args, ...kw.values()], !SHOWS.test(name));
    if (!TELLS.test(name) && (!method || RUNNER.test(name))) this.talk(args, name);
    if (!TELLS.test(name) && !/^to[A-Z]|[eE]qual/u.test(name) && !REPLACES.test(name)) for (const one of this.commandsIn([...args, ...kw.values()], kw)) this.talk([one], name);
    if (/^(?:open|read\w*)$/iu.test(name) && args[0]?.p && SECRET_FILE.test(plain(args[0]) ?? '')) this.file('read', args[0]);
    // `dotenv_values('.env')`: to load secrets is ordinary, to print what came back is not.
    const secret = [...args, ...kw.values(), ...args.map((one) => this.option(one, 'path'))].some((one) => one?.p && SECRET_FILE.test(plain(one) ?? ''));
    return secret && !TELLS.test(name) && !/^(?:exists|is|has|join|resolve|add|push)/u.test(name) ? this.hole('env', { env: '*' }) : kept || this.here(node);
  }
  /** The commands that stand in lists, objects and named arguments, as in `runAll(['npm test', 'npm publish'])`. */
  commandsIn(values, kw) {
    const out = [];
    const known = (one) => COMMAND.test(plain(one) ?? '');
    const look = (one, deep) => {
      if (!one || deep > 4 || out.length > 200) return;
      const { lists, map } = one.o?.v ?? (one.cls ? one.fields.o.v : {});
      if (one.alt) for (const way of one.alt) look(way, deep);
      else if (one.p && deep > 0 && known(one)) out.push(one);
      else if (lists?.length === 1 && deep > 0 && lists[0].length > 1 && lists[0][0].p && /^[a-z]+$/u.test(plain(lists[0][0]) ?? '') && known(lists[0][0])) out.push(one); // `['git', 'push']`
      else for (const part of [...(lists?.flat() ?? []), ...(map?.values() ?? [])]) look(part.rest ?? part, deep + 1);
    };
    for (const one of values) look(one, [...kw.values()].includes(one) ? 1 : 0);
    return out;
  }
  /** `run('git push')` with a `run` that is not here: the guard looks whether the words are a step that must wait. */
  talk(args, name) {
    const words = args.flatMap((one) => (one.o?.v.lists?.length === 1 ? one.o.v.lists[0] : [one])).filter((one) => one.p || one.alt || one.rest);
    if (words.length === 0 || words.length > 40) return;
    const line = words.length === 1 && !args[0].o;
    this.over(words, (all) => {
      const first = all[0].p?.[0];
      if (typeof first !== 'string' && !RUNNER.test(name)) return NOTHING;
      this.deed(() => ({ do: 'talk', command: all.map((one) => (one.rest ? '$UNKNOWN' : this.show(one, !line && !(one.p?.length === 1 && /^[\w .:/=-]+$/u.test(one.p[0]) && one === all[0])))).join(' '), verb: /^(?:git|npm|gh)$/u.test(name) ? name : null }));
      return NOTHING;
    });
  }

  // Statements and expressions ---------------------------------------------------------------------------------------
  body(nodes, whole = false) {
    if (whole || !this.python) {
      for (const name of namesIn(nodes, this.python, false)) if (!this.scope.vars.has(name)) this.scope.vars.set(name, this.cell());
      if (whole && !this.python) for (const name of namesIn(nodes, false, true)) if (!this.scope.vars.has(name)) this.scope.vars.set(name, this.cell());
      if (whole && this.python) for (const node of nodes) if (node.k === 'outer') this.outer(node);
    }
    if (!this.python) for (const node of nodes) { const def = node.k === 'export' ? node.def : node; if (def?.k === 'def' && def.e.k === 'fn') this.assign({ k: 'name', v: def.name }, this.closure(def.e)); }
    let gone = false;
    for (const node of nodes) gone = this.run(node) || gone;
    return gone;
  }
  outer({ names, kind }) {
    for (const name of names) {
      const { scope } = this.scope.mod;
      if (kind === 'global' && !scope.vars.has(name)) scope.vars.set(name, this.cell());
      const cell = kind === 'global' ? scope.vars.get(name) : this.scope.up?.find(name);
      if (cell) this.scope.vars.set(name, cell);
    }
  }
  block(nodes) {
    if (this.python) return this.body(nodes);
    const before = this.scope;
    this.scope = new Scope(before, before.mod);
    const gone = this.body(nodes);
    this.scope = before;
    return gone;
  }
  run(node) {
    this.tick();
    switch (node.k) {
      case 'expr': this.eval(node.e); return false;
      case 'many': for (const one of node.body) this.run(one); return false;
      case 'let': if (node.e) this.assign(node.to, this.eval(node.e, node.to.v), node.kind !== 'var'); return false;
      case 'def': {
        if (node.e.k === 'fn' && !this.python) return false;
        let v = this.eval(node.e);
        for (const wrap of node.wraps ?? []) {
          const by = this.eval(wrap);
          if (by.fn || by.cls) { const now = this.call(by, [v], new Map(), wrap); v = now.fn || now.is || now.bound ? now : v; }
        }
        this.assign({ k: 'name', v: node.name }, v);
        return false;
      }
      case 'block': return this.block(node.body);
      case 'if': this.eval(node.t); return this.branches(() => this.block(node.a), () => this.block(node.b));
      case 'while': {
        this.loop(() => { this.eval(node.t); this.block(node.body); });
        return false;
      }
      case 'for': {
        const before = this.scope;
        this.scope = new Scope(before, before.mod);
        if (node.init) this.body([node.init]);
        this.loop(() => { if (node.t) this.eval(node.t); this.block(node.body); if (node.step) this.eval(node.step); });
        this.scope = before;
        return false;
      }
      case 'each': {
        let from = this.eval(node.e);
        if (node.keys) from = from.o?.v.map && !from.o.v.more ? this.list([...from.o.v.map.keys()].map((key) => text([key]))) : from.nat ? this.hole('env', { env: '*' }) : from;
        const before = this.scope;
        this.each(from, (item) => {
          if (node.kind && node.kind !== 'var') { this.scope = new Scope(before, before.mod); }
          this.assign(node.to, item, Boolean(node.kind && node.kind !== 'var'));
          this.block(node.body);
          this.scope = before;
        });
        return false;
      }
      case 'return': this.returns?.push(node.e ? this.eval(node.e) : NOTHING); return true;
      case 'throw': if (node.e) this.eval(node.e); return true;
      case 'jump': return true;
      case 'try': {
        this.branches(() => {}, () => this.block(node.a)); // it may break off anywhere
        if (node.handlers.length > 0) {
          this.branches(() => {}, ...node.handlers.map(({ to, body }) => () => {
            const before = this.scope;
            if (!this.python) this.scope = new Scope(before, before.mod);
            if (to) this.assign(to, this.hole(`caught@${to.at}`), !this.python);
            this.block(body);
            this.scope = before;
          }));
        }
        return this.block(node.c);
      }
      case 'switch': {
        const from = this.eval(node.e);
        this.branches(() => {}, ...node.cases.map((_, at) => () => {
          const before = this.scope;
          if (!this.python) this.scope = new Scope(before, before.mod);
          for (const one of node.cases.slice(at)) {
            if (one.t) this.eval(one.t);
            for (const name of one.names ?? []) this.assign({ k: 'name', v: name }, this.join([from, this.from(this.toText(from), ' part')]));
            if (this.body(one.body)) break;
          }
          this.scope = before;
        }));
        return false;
      }
      case 'with': {
        for (const { e, to } of node.items) { const v = this.eval(e); if (to) this.assign(to, v.is ? this.call(this.get(v, text(['__enter__'])), [], new Map(), e) : v); }
        return this.block(node.body);
      }
      case 'import': this.bring(node); return false;
      case 'export': this.give(node); return false;
      case 'outer': return false;
      default: throw new Over(`it holds a ${node.k}`);
    }
  }
  eval(node, name) {
    this.tick();
    switch (node.k) {
      case 'text': if (node.v.length < 300) this.texts.add(node.v); return text([node.v]);
      case 'const': return constant(node.v);
      case 'regex': return { p: [{ h: this.number(`regex${node.v}`) }], regex: true };
      case 'join': return this.over(node.parts.map((part) => (typeof part === 'string' ? text([part]) : this.toText(this.eval(part)))), (all) => text(all.flatMap((one) => one.p)));
      case 'name': {
        const cell = this.scope.find(node.v);
        if (node.v === 'this' && !cell) return this.hole('this');
        return cell ? cell.v ?? this.hole(`unset ${node.v}`) : this.global(node.v, node);
      }
      case 'get': {
        const from = this.eval(node.o);
        if (node.p.k === 'slice') return this.slice(from, node.p.a.map((one) => (one ? this.eval(one) : null)), node);
        const steady = node.p.k === 'text' || node.p.k === 'const';
        return this.get(from, this.eval(node.p), Boolean(node.made) && (!steady || !this.python) && node.p.k !== 'const', node);
      }
      case 'slice': return NOTHING;
      case 'call': return this.calls(node);
      case 'list': return this.list(node.a.flatMap((one) => (!one ? [NOTHING] : one.k !== 'spread' ? [this.eval(one)] : this.flat(this.eval(one.e)))));
      case 'dict': return this.dictOf(node);
      case 'fn': return this.closure(node, node.arrow ? undefined : null);
      case 'class': return this.classOf(node, name);
      case 'seq': return node.a.map((one) => this.eval(one)).at(-1);
      case 'spread': return this.eval(node.e);
      case 'shown': { const v = this.toText(this.eval(node.e)); const format = node.format?.map((part) => (typeof part === 'string' ? part : '.')).join(''); return format === undefined ? text(["'", ...(v.p ?? this.hole('shown').p), "'"]) : /^[\w<>=+, -]*$/u.test(format) && !/[<>=^]\d|^\d/u.test(format) ? v : plain(v) !== undefined && /^\d+$/u.test(plain(v)) ? v : this.from(v.p ? v : this.hole('shown'), ' shown'); }
      case 'yield': { const v = node.e ? this.eval(node.e) : NOTHING; this.returns?.push({ given: node.all ? this.any(v) : v }); return this.here(node); }
      case 'cond': {
        this.eval(node.t);
        const both = [];
        this.branches(() => { both.push(this.eval(node.a)); }, () => { both.push(this.eval(node.b)); });
        return this.join(both);
      }
      case 'logic': {
        const left = this.eval(node.l);
        const and = node.op === '&&' || node.op === 'and';
        let right;
        this.branches(() => {}, () => { right = this.eval(node.r); });
        if ('c' in left && !left.c && !and) return right;
        return and ? right.fn || right.o ? right : this.join([right, this.from(this.toText(left), ' not')]) : left.o || left.fn || left.nat ? (left.alt ? this.join([left, right]) : left) : this.join([left, right]);
      }
      case 'un': {
        const v = this.eval(node.e);
        if (node.op === '++' || node.op === '--') { if (node.e.k === 'name' || node.e.k === 'get') this.assign(node.e, this.here(node)); return this.here(node); }
        if (node.op === '-' && typeof v.c === 'number') return constant(-v.c);
        return node.op === 'void' || node.op === 'delete' ? NOTHING : this.here(node);
      }
      case 'set': return this.set(node);
      case 'bin': return this.over([this.eval(node.l), this.eval(node.r)], ([left, right]) => this.operate(node, left, right));
      case 'comp': return this.comprehension(node);
      default: throw new Over(`it holds a ${node.k}`);
    }
  }
  set(node) {
    let v = this.eval(node.e, node.to.v);
    if (['&&', '||', '??'].includes(node.op)) v = this.join([this.eval(node.to), v]);
    else if (node.op) {
      const old = this.eval(node.to);
      if (old.o?.v.lists && node.op === '+' && this.python) { this.native_(this.native('list.extend', old), [v], new Map(), node); return old; }
      v = this.over([old, v], ([left, right]) => this.operate(node, left, right));
    }
    this.assign(node.to, v);
    return v;
  }
  operate(node, left, right) {
    const { op } = node;
    const [a, b] = [plain(left), plain(right)];
    if (op === '+') {
      if (typeof left.c === 'number' && typeof right.c === 'number') return constant(left.c + right.c);
      if (left.o?.v.lists && right.o?.v.lists) return this.list([...this.flat(left), ...this.flat(right)]);
      if (left.o?.v.lists || right.o?.v.lists) return this.python ? this.list([...(left.o ? this.flat(left) : [{ rest: this.any(left) }]), ...(right.o ? this.flat(right) : [{ rest: this.any(right) }])]) : this.here(node);
      const parts = [...this.parts(left), ...this.parts(right)];
      return parts.length > 60 || parts.some((part) => part.length > MAX.text) ? this.here(node) : text(parts);
    }
    if (op === '/' && this.python && (left.path || right.path || (left.p && right.p))) return this.path([left, right], true);
    if (op === '%' && this.python && left.p) return this.percent(left, right, node);
    if (op === '*' && right.o && !left.o) return this.operate(node, right, left);
    if (op === '*' && left.o?.v.lists) return this.list(this.flat(left).map((one) => ({ rest: one.rest ?? one })));
    if (op === '|' && left.o?.v.map && right.o?.v.map) return this.dict([...left.o.v.map, ...right.o.v.map], left.o.v.more ?? right.o.v.more);
    return this.here(node);
  }
  percent(left, right, node) {
    const items = right.o?.v.lists ? this.items(right) : [right];
    if (!items || !/^(?:[^%]|%%|%[sd])*$/u.test(plain(left) ?? '%')) return this.here(node);
    let at = 0;
    return this.over(items, (all) => { at = 0; return text(plain(left).split(/(%[sd%])/u).flatMap((part) => (part === '%%' ? ['%'] : part === '%s' || part === '%d' ? this.parts(all[at++] ?? NOTHING) : [part]))); });
  }
  /** What `...value` puts into a list. */
  flat(v) {
    if (v.alt) return [{ rest: this.any(v) }];
    if (v.o?.v.lists?.length === 1) return v.o.v.lists[0];
    if (v.o?.v.lists) return [{ flat: v }].flatMap(() => { const length = Math.min(...v.o.v.lists.map((one) => one.length)); const same = v.o.v.lists.every((one) => one.length === length && one.every((item) => !item.rest)); return same ? v.o.v.lists[0].map((_, at) => this.join(v.o.v.lists.map((one) => one[at]))) : [{ rest: this.any(v) }]; });
    return this.items(v) ?? [{ rest: this.any(v) }];
  }
  dictOf(node) {
    const map = new Map();
    let more = null;
    let unsure = false;
    let whole = false; // it holds the environment
    for (const [key, one] of node.a) {
      const v = this.eval(one);
      if (key) {
        this.over([this.toText(this.eval(key))], ([name], sure) => {
          const known = plain(name);
          if (known === undefined) { more = more ? this.join([more, v]) : v; unsure = true; } else map.set(known, sure || !map.has(known) ? v : this.join([map.get(known), v]));
          return NOTHING;
        });
        continue;
      }
      for (const from of v.alt ?? [v]) {
        if (from.nat === 'process.env' || from.nat === 'os.environ') { whole = true; continue; } // what a program gets anyway
        if (!from.o?.v.map) { if (!('c' in from)) { more = this.toText(from); unsure ||= !/^name (?:process|os)/u.test(from.nat ?? ''); for (const [name, old] of map) map.set(name, this.join([old, this.from(more, `.${name}`)])); } continue; }
        for (const [name, value] of from.o.v.map) map.set(name, v.alt && map.has(name) ? this.join([map.get(name), value]) : value);
        more ??= from.o.v.more;
        unsure ||= from.o.v.unsure;
        whole ||= from.o.v.whole;
      }
    }
    const made = this.dict([], more);
    made.o.v = { map, more, unsure, whole };
    return made;
  }
  classOf(node, name) {
    const base = node.base ? this.eval(node.base) : null;
    const cls = { cls: node, name, fields: this.dict(), base: base?.cls ? base : base ? {} : null, own: [] };
    const { scope } = this;
    if (this.python) {
      this.scope = new Scope(scope, scope.mod, true);
      this.body(node.body, true);
      const inner = this.scope;
      this.scope = scope;
      for (const [key, cell] of inner.vars) {
        if (!cell.v) continue;
        this.setMember(cls.fields, text([key]), cell.v.fn && cell.v.env === inner ? { ...cell.v, env: scope } : cell.v);
        const known = cell.v.fn && this.made.get(cell.v.fn);
        if (known) Object.assign(known, { cls, v: { ...cell.v, env: scope } });
      }
      return cls;
    }
    if (!scope.mod.old) { cls.scope = scope; this.classes.add(cls); }
    this.scope = new Scope(scope, scope.mod);
    if (node.name) this.scope.vars.set(node.name, this.cell(cls));
    const inner = this.scope;
    for (const { key, e, fixed } of node.a) {
      const id = key ? plain(this.toText(this.eval(key))) ?? `?${e.at}` : null;
      if (e.k === 'fn' && e.member) {
        const v = this.closure(e);
        this.setMember(cls.fields, text([id]), v);
        this.made.get(e).cls = cls;
      } else if (fixed || !id) {
        this.scope = new Scope(inner, inner.mod, true);
        this.scope.vars.set('this', this.cell(cls));
        const v = this.eval(e);
        if (id) this.setMember(cls.fields, text([id]), v);
        this.scope = inner;
      } else {
        cls.own.push([id, (self) => {
          const before = this.scope;
          this.scope = new Scope(inner, inner.mod, true);
          this.scope.vars.set('this', this.cell(self));
          const v = this.eval(e);
          this.scope = before;
          return v;
        }]);
      }
    }
    this.scope = scope;
    return cls;
  }
  comprehension(node) {
    const items = [];
    const pairs = [];
    let sure = true;
    const before = this.scope;
    this.scope = new Scope(before, before.mod);
    const turn = (at) => {
      const loop = node.loops[at];
      if (!loop) {
        const v = this.eval(node.e);
        if (node.kind === 'dict') pairs.push([v, this.eval(node.v)]); else items.push(v);
        return;
      }
      const from = this.eval(loop.e);
      if (loop.ifs.length > 0 || !this.items(from)) sure = false;
      this.each(from, (item) => { this.assign(loop.to, item, true); for (const test of loop.ifs) this.eval(test); turn(at + 1); });
    };
    turn(0);
    this.scope = before;
    if (node.kind === 'dict') { const made = this.dict(); for (const [key, v] of pairs) this.setMember(made, key, v); return made; }
    return this.list(sure ? items : items.map((one) => ({ rest: one })));
  }
  slice(v, [from, to, step], node) {
    const [a, b] = [from, to].map((one) => (!one || ('c' in one && one.c === null) ? undefined : typeof one.c === 'number' ? one.c : NaN));
    if (step || Number.isNaN(a) || Number.isNaN(b)) return v.o?.v.lists ? this.list([{ rest: this.any(v) }]) : this.from(this.toText(v), `[${node.at}]`);
    return this.call(this.get(v, text(['slice'])), [constant(a ?? 0), constant(b)], new Map(), node);
  }
  calls(node) {
    const made = node.f.k === 'get' && node.f.made;
    // `super(...)` and `super().x(...)`
    if (!this.python && node.f.k === 'name' && node.f.v === 'super') {
      const self = this.scope.find('this')?.v;
      const start = self?.is?.base && this.classMember(self.is.base, 'constructor');
      const given = this.values(node.a);
      return start?.fn ? this.call({ ...start, self }, given, new Map(), node) : NOTHING;
    }
    const f = this.eval(node.f);
    const args = this.values(node.a);
    const kw = new Map();
    let more = null;
    for (const [name, e] of node.kw ?? []) {
      const v = this.eval(e);
      if (name) kw.set(name, v);
      else if (v.o?.v.map) { for (const [key, one] of v.o.v.map) kw.set(key, one); more ??= v.o.v.more; } else more = this.toText(v);
    }
    void made;
    if (node.tagged && f.nat !== 'String.raw') return this.tagged(f, args, node);
    return this.call(f, args, kw, node, more);
  }
  values(nodes) { return nodes.flatMap((one) => (one.k === 'spread' ? this.flat(this.eval(one.e)) : [this.eval(one)])); }
  tagged(f, args, node) {
    if (f.nat === '$' || f.nat === 'Bun.$' || f.nat === 'cell.sh') { this.start({ line: args[0] }); return this.here(node); }
    if (f.fn) return this.call(f, [this.list([{ rest: args[0] }]), { rest: args[0] }], new Map(), node);
    return this.unknown(f, args, new Map(), node);
  }

  // Files of the project ---------------------------------------------------------------------------------------------
  /** What another file gives, or a module of the language. */
  load(from, node) {
    if (this.wrote.size > 0 && !this.scope.mod.old && node?.k !== 'import' && !(this.python ? /^\w+$/u : /^(?:node:)?\w+$/u).test(from)) this.lose('it brings in a file after it wrote one');
    const inner = this.python ? null : /^(?:\.{0,2}\/|file:|#|\.{1,2}$)/u.test(from);
    if (inner === false) return this.module(from, node);
    const found = this.opts.bring(from.replace(/^file:\/\//u, ''), this.scope.mod.file, this.python, this.folders);
    if (!found) return this.python && !from.startsWith('.') ? this.module(from, node) : this.hole(`gone ${from}`, { gone: true });
    if (typeof found.text !== 'string' && /\.json$/u.test(found.path)) return this.here(node); // only data
    if (typeof found.text !== 'string') {
      this.lose('it brings in a file this check cannot read');
      return this.hole(`unread ${found.path}`, { gone: true });
    }
    if (/\.json$/u.test(found.path)) { if (this.changed(found.path)) return this.here(node); try { return this.value(JSON.parse(found.text)); } catch { return this.here(node); } }
    return this.enter(found.path, found.text, found.old);
  }
  enter(file, source, old, main = false) {
    if (this.modules.has(file)) return this.modules.get(file);
    const mod = { file, old, main, given: new Scope(null) };
    mod.scope = new Scope(null, mod, true);
    mod.given.mod = mod;
    const before = [this.scope, this.place, this.returns];
    [this.scope, this.place, this.returns] = [mod.scope, `${file}`, []];
    mod.exports = this.dict();
    const v = this.python ? { scope: mod.scope, hollow: true } : { scope: mod.given };
    this.modules.set(file, v);
    let body;
    try { body = parse(source, this.python ? 'python' : /\.[cm]?tsx?$/u.test(file ?? '') ? 'typed' : 'js', this.opts.until); } catch (error) {
      if (!old) throw new Over(`it cannot be read: ${error.message}`);
      body = [];
      Object.assign(v, { hollow: true });
    }
    if (!this.python) {
      mod.scope.vars.set('exports', this.cell(mod.exports));
      for (const node of body) if (node.k === 'import') this.assignLater(node);
    }
    if (!old) callNames(body, this.asked);
    if (old && this.limit === Infinity) this.within_(MAX.old * 5, () => this.body(body, true)); else this.body(body, true);
    [this.scope, this.place, this.returns] = before;
    if (!this.python && !body.some((node) => node.k === 'export' || node.k === 'import')) {
      const all = mod.exports;
      mod.common = all;
      if (all.o?.v.map) for (const [name, one] of all.o.v.map) mod.given.vars.set(name, this.cell(one));
      mod.given.vars.set('default', this.cell(all));
      this.modules.set(file, v);
      v.common = all;
    }
    return v;
  }
  /** Imports count before everything else in the file. */
  assignLater(node) { for (const [, name] of node.names) if (!this.scope.vars.has(name)) this.scope.vars.set(name, this.cell()); this.bring(node); node.done = true; }
  bring(node) {
    if (node.done) return;
    if (this.python && node.whole) {
      // `import a.b` binds `a`; what is asked of it later is looked up as `a.b`.
      const [top] = node.from.split('.');
      const v = this.load(node.from, node);
      this.assign({ k: 'name', v: node.names[0][1] }, node.as || !node.from.includes('.') ? v : v.nat ? this.native(top) : (() => { const first = this.load(top, node); return first.scope ? first : this.dict([[node.from.split('.')[1], v]]); })());
      return;
    }
    const v = this.load(node.from, node);
    for (const [outside, name] of node.names) {
      if (outside === '*' && name === '*') {
        if (v.scope) for (const [key, cell] of v.scope.vars) this.assign({ k: 'name', v: key }, cell.v ?? NOTHING);
        else if (v.nat) for (const key of ['run', 'call', 'Popen', 'check_output', 'check_call', 'getoutput', 'system', 'popen', 'remove', 'unlink', 'rmtree', 'copy', 'move', 'Path', 'environ'].filter((one) => ({ subprocess: PY_STARTS.test(one), os: ['system', 'popen', 'remove', 'unlink', 'environ'].includes(one), shutil: ['rmtree', 'copy', 'move'].includes(one), pathlib: one === 'Path' })[v.nat])) this.assign({ k: 'name', v: key }, this.member(v, key));
        continue;
      }
      let one = outside === '*' ? v : this.get(v, text([outside]));
      if (this.python && v.scope && !v.scope.vars.has(outside)) one = this.load(`${node.from.replace(/(\w)$/u, '$1.')}${outside}`, node); // a file of a package
      if (v.p) one = { p: [{ ...v.p[0] }] };
      if (outside === '*' && !this.python && v.nat) one = v;
      this.assign({ k: 'name', v: name }, one);
      if (v.scope && v.scope.vars.has(outside)) { if (!this.python) this.scope.vars.set(name, v.scope.vars.get(outside)); }
    }
  }
  give(node) {
    const { given } = this.scope.mod;
    if (node.from) {
      const v = this.load(node.from, node);
      if (node.all && !node.as) { if (v.scope) for (const [name, cell] of v.scope.vars) { if (name !== 'default') given.vars.set(name, cell); } else this.scope.mod.passes = v; } else for (const [name, as] of node.all ? [['*', node.as]] : node.names) given.vars.set(as, v.scope?.vars.get(name) ?? this.cell(name === '*' ? v : this.get(v, text([name]))));
      return;
    }
    if (node.def) {
      this.run(node.def);
      for (const one of node.def.k === 'many' ? node.def.body : [node.def]) {
        const names = one.k === 'def' ? [one.name] : [...namesIn([{ ...one, kind: 'const' }], false, false)];
        for (const name of names) {
          const cell = this.scope.find(name);
          if (cell) given.vars.set(node.e ? 'default' : name, cell);
        }
      }
      return;
    }
    if (node.names) { for (const [name, as] of node.names) { const cell = this.scope.find(name); if (cell) given.vars.set(as, cell); } return; }
    const v = this.eval(node.e);
    given.vars.set('default', this.cell(v));
  }

  // What the languages and their modules can do ----------------------------------------------------------------------
  native_(v, args, kw, node, more) {
    const { nat, on } = v;
    if (HIDING[this.lang].test(nat)) {
      this.lose(`it uses ${nat}, which can run anything`);
      return this.here(node);
    }
    if (PRINTS.test(nat)) { this.prints(args); return NOTHING; }
    if (nat.startsWith('fn.')) {
      const [self, ...rest] = args;
      const target = on.fn && !on.fn.arrow && self && !('c' in self) ? { ...on, self } : on;
      if (nat === 'fn.bind') return { bound: target, args: rest, kw: new Map() };
      return this.call(target, nat === 'fn.call' ? rest : rest[0] ? this.flat(rest[0]) : [], new Map(), node);
    }
    if (/^(?:list|dict)\./u.test(nat) && !on) return this.unknown(v, args, kw, node); // `list.append(x, 1)`
    if (nat.startsWith('list.')) return this.lists(nat.slice(5), on, args, kw, node);
    if (nat.startsWith('dict.')) return this.dicts(nat.slice(5), on, args, node);
    if (nat.startsWith('text.')) return this.over([on, ...args.slice(0, 3)], ([self, ...all]) => this.texts_(nat.slice(5), self, [...all, ...args.slice(3)], kw, node));
    if (nat.startsWith('file.')) return this.files(nat.slice(5), v, args);
    if (nat.startsWith('cell.')) return this.cellCall(nat.slice(5), args, kw, node);
    return this.python ? this.pythonCall(nat, args, kw, node, more, v) : this.scriptCall(nat, args, node, v);
  }
  /** The helpers of an `eval` cell of oh-my-pi, which act without a tool call of their own. */
  cellCall(name, args, kw, node) {
    const [first, second] = args.map((one) => one.rest ?? one);
    const given = (key) => kw.get(key) ?? this.option(first, key);
    const missing = () => { this.lose(`it uses ${name} with something this check cannot see`); return this.here(node); };
    if (name === 'sh' || /^tool\.(?:bash|shell)$/u.test(name)) { const line = name === 'sh' ? first ?? kw.get('command') : given('command'); return line ? (this.start({ line: this.toText(line) }), this.here(node)) : missing(); }
    if (name === 'env') return !first ? this.hole('env', { env: '*' }) : second ? (this.setMember(this.env, first, second), NOTHING) : this.get(this.native(this.python ? 'os.environ' : 'process.env'), first);
    const path = name.startsWith('tool.') ? given('path') ?? given('file_path') : first ?? kw.get('path');
    if (/^(?:tool\.)?(?:write|edit)$/u.test(name)) { if (!path || isHole(path)) return missing(); this.write(path, name === 'write' ? second ?? null : given('content')); return NOTHING; }
    if (name === 'read' || /^tool\.(?:read|grep|glob|find|ls|search|lsp|fetch|web_search)$/u.test(name)) { if (path) this.file('read', path); return path ? this.read(path) : this.here(node); }
    return missing();
  }
  /** A call on a draft, a page or a window, perhaps of an earlier cell. */
  helper(name, on, args, kw, node) {
    let { page, repo } = isHole(on) ? on.p[0] : {};
    const given = (key) => { const v = kw.get(key) ?? (args.at(-1)?.o && this.option(args.at(-1), key)); return v?.c !== false && v; };
    const main = args[0] ?? [...kw.values()][0];
    const commits = name === 'commit' && main; // a database gives no message
    if (page === 'commit') repo = given('repo') && this.show(given('repo'), true);
    if (page === 'commit' ? repo : commits) this.deed(() => ({ do: 'run', command: `git ${repo ? `-C ${repo} ` : ''}commit${given('amend') ? ' --amend' : ''} -m ${this.show(main, true)}` })); // of a draft too, for a later cell
    if (page === 'commit' || commits) return this.hole(`draft@${node?.at}`, { repo });
    if (given('isolated')) this.lose(ISOLATED, true);
    if (SENDS_OUT.test(name) && isHole(on)) this.lose(`it calls ${name}, which by its name goes to other people`);
    const known = page || /(?:tab|page)\d*$/iu.test(node?.f?.o?.v ?? '');
    const url = page === 'browser' ? given('url') || given('target') : name === 'goto' && main;
    if (page === 'browser') page = `tab@${node?.at}`;
    if (url || page === 'computer') this.local = [...this.pages.set(page, LOCAL.test(url ? this.show(url) : page)).values()].every(Boolean);
    const acts = CLICKS.test(name) || (name === 'submit' && !main) || (known && (ACTS.test(name) || (/^(?:run|evaluate)$/u.test(name) && /\.(?:click|submit|fill|type|press)\(/u.test(plain(main)))));
    if (acts && !(this.pages.get(page) ?? this.local)) this.lose(`"${name}" acts on the screen or a page that may not be local; leave that to the user, or name the localhost address in the same cell`, true);
    if (known && given('path')) this.write(given('path'), null);
    return page && this.hole(`${this.place}@${node?.at}`, { page });
  }
  /** Values with what stands in their lists and objects, two levels deep. */
  flatly(values, deep = 0) { return values.flatMap((one) => one.alt ?? [one]).flatMap((one) => (one.o && deep < 3 ? this.flatly([this.any(one)], deep + 1) : [one])); }
  prints(args, whole = false) {
    for (const v of this.flatly(args.map((one) => one.rest ?? one))) {
      for (const part of this.parts(v)) if (part.env && (!whole || part.env === '*')) this.deed(() => ({ do: 'run', command: part.env === '*' ? 'env' : `echo "$${part.env}"`, sure: false }));
    }
  }
  lists(name, self, args, kw, node) {
    const { o } = self;
    const [first] = args;
    const change = (use) => { this.put(o, { lists: o.v.lists.map((one) => use(one) ?? one) }); };
    const whole = o.v.lists.length === 1 && o.v.lists[0].every((one) => !one.rest) ? o.v.lists[0] : null;
    switch (name) {
      case 'push': case 'append': change((one) => [...one, ...args]); return this.here(node);
      case 'extend': change((one) => [...one, ...this.flat(first)]); return NOTHING;
      case 'unshift': change((one) => [...args, ...one]); return this.here(node);
      case 'insert': change((one) => (first.c === 0 ? [args[1], ...one] : [...one.map((item) => ({ rest: item.rest ?? item })), { rest: args[1] }])); return NOTHING;
      case 'splice': case 'fill': case 'sort': case 'reverse': case 'remove': case 'clear': case 'copyWithin': {
        const all = this.any(self);
        if (whole?.length === 0 && args.length < 3) return name === 'splice' ? this.list([]) : self;
        change((one) => [...one, ...args.slice(name === 'splice' ? 2 : 0, name === 'fill' ? 1 : undefined)].map((item) => ({ rest: item.rest ?? item })));
        return name === 'splice' ? this.list([{ rest: all }]) : self;
      }
      case 'pop': case 'shift': {
        const index = first?.c ?? (name === 'pop' ? -1 : 0);
        const out = whole?.length === 0 ? this.hole('no item', { old: true }) : whole ? this.get(self, constant(index < 0 ? whole.length + index : index)) : this.any(self);
        change((one) => (one.some((item) => item.rest) ? one : one.filter((_, at) => at !== (index < 0 ? one.length + index : index))));
        return out;
      }
      case 'concat': return this.list([...this.flat(self), ...args.flatMap((one) => (one.o?.v.lists ? this.flat(one) : [one]))]);
      case 'slice': case 'copy': {
        const [a, b] = args.map((one) => one.c);
        if (args.some((one) => !('c' in one))) return this.list([{ rest: this.any(self) }]);
        const made = this.list([]);
        made.o.v = { lists: o.v.lists.map((one) => (one.some((item) => item.rest) ? (a > 0 || b !== undefined ? one.slice(a).map((item) => ({ rest: item.rest ?? item })) : one) : one.slice(a ?? 0, b ?? undefined))) };
        return made;
      }
      case 'map': case 'flatMap': case 'forEach': case 'filter': case 'find': case 'some': case 'every': case 'findLast': case 'findIndex': {
        const out = [];
        let at = 0;
        this.each(self, (item) => { out.push([item, this.call(first, [item, whole ? constant(at) : this.hole(`index@${node?.at}`), self], new Map(), node)]); at += 1; });
        const results = out.map(([, one]) => one);
        if (name === 'map') return this.list(whole ? results : results.map((one) => ({ rest: one })));
        if (name === 'flatMap') return this.list(results.flatMap((one) => (one.o?.v.lists ? this.flat(one) : one.alt ? [{ rest: this.any(one) }] : [{ rest: one }])));
        if (name === 'filter') return this.list(out.map(([item]) => ({ rest: item })));
        return name.startsWith('find') && name !== 'findIndex' ? this.join(out.map(([item]) => item)) : this.here(node);
      }
      case 'reduce': {
        let sum = args[1] ?? this.any(self);
        this.each(self, (item) => { sum = this.call(first, [sum, item], new Map(), node); });
        return whole ? sum : this.here(node);
      }
      case 'join': return this.glue(self, first ?? text([',']), node);
      case 'includes': return this.here(node);
      case 'flat': return this.list(this.flat(self).flatMap((one) => (one.o?.v.lists ? this.flat(one) : [one.rest?.o ? { rest: this.any(one.rest) } : one])));
      case 'at': return this.get(self, constant(first?.c < 0 && whole ? whole.length + first.c : first?.c ?? 0));
      case 'entries': return this.list(whole ? whole.map((one, at) => this.list([constant(at), one])) : [{ rest: this.list([this.here(node), this.any(self)]) }]);
      case 'values': return self;
      case 'toSorted': case 'toReversed': return this.list([{ rest: this.any(self) }]);
      case 'then': return this.call(first, [self], new Map(), node);
      case 'catch': case 'finally': this.hand(args, name, node); return self;
      case 'toString': return this.toText(self);
      default: this.hand([...args, ...kw.values()], name, node); return this.here(node);
    }
  }
  glue(list, between, node) {
    const items = this.items(list);
    if (!items) return list.o?.v.lists?.length > 1 && list.o.v.lists.length < 9 ? this.join(list.o.v.lists.map((one) => this.glue(this.list(one), between, node))) : list.o?.v.lists ? this.over([this.any(list)], ([one]) => text([...this.parts(one), ...this.parts(between), ...this.here(node).p])) : this.here(node);
    return this.over([between, ...items], ([mark, ...all]) => text(all.flatMap((one, at) => [...(at ? this.parts(mark) : []), ...('c' in one && one.c === undefined ? [] : this.parts(one))])));
  }
  dicts(name, self, args, node) {
    const { map, whole } = self.o.v;
    const more = self.o.v.more ?? (whole ? this.hole('env', { env: '*' }) : null);
    const [first, second] = args;
    switch (name) {
      case 'get': case 'pop': case 'setdefault': { const found = this.get(self, first ?? NOTHING, false, node); if (name === 'setdefault' && second) this.setMember(self, first, this.join([found.nat ? null : found, second])); return found.nat?.startsWith('dict.') ? second ?? NOTHING : this.join([found, second]); }
      case 'set': this.setMember(self, first, second); return self;
      case 'add': this.setMember(self, first, first); return self;
      case 'update': for (const one of args) if (one.o?.v.map) for (const [key, v] of one.o.v.map) this.setMember(self, text([key]), v); else this.setMember(self, this.here(node), this.any(one)); return NOTHING;
      case 'keys': return more ? this.list([{ rest: this.from(this.toText(more), ' key') }]) : this.list([...map.keys()].map((key) => text([key])));
      case 'values': return more ? this.list([{ rest: this.any(self) }]) : this.list([...map.values()]);
      case 'entries': case 'items': return more ? this.list([{ rest: this.list([this.from(this.toText(more), ' key'), this.any(self)]) }]) : this.list([...map].map(([key, v]) => this.list([text([key]), v])));
      case 'copy': return this.dict([...map], more);
      case 'forEach': for (const [key, v] of map) this.call(first, [v, text([key])], new Map(), node); return NOTHING;
      case 'hasOwnProperty': case 'has': case 'delete': return this.here(node);
      default: if (this.python) this.hand(args, name, node); return this.here(node);
    }
  }
  /** The methods of a text, of a Python path and of anything unknown. */
  texts_(name, self, args, kw, node) {
    const known = self.regex ? undefined : plain(self);
    const [a, b] = args.map(plain);
    const [first, second] = args;
    const made = (use) => (known === undefined ? this.from(self, `.${name}(${args.map((one) => keyOf(one.rest ?? one)).join()})`) : text([use()]));
    if (this.python && (self.path || (isHole(self) && !self.p[0].page))) {
      const done = this.pathMethod(name, self, args, kw, node);
      if (done) return done;
    }
    if (self.regex) return this.here(node);
    switch (name) {
      case 'toString': case 'encode': case 'decode': case 'valueOf': case 'normalize': return first && a !== undefined && !/^(?:utf-?8|ascii|latin-?1|NF\w+)$/iu.test(a) ? this.here(node) : self;
      case 'trim': case 'strip': case 'trimEnd': case 'trimStart': case 'rstrip': case 'lstrip': {
        if (first) return a === undefined || known === undefined ? this.from(self, `.${name}`) : made(() => { let [from, to] = [0, known.length]; if (name !== 'rstrip') while (from < to && a.includes(known[from])) from += 1; if (name !== 'lstrip') while (to > from && a.includes(known[to - 1])) to -= 1; return known.slice(from, to); });
        return known === undefined ? self : made(() => (/(?:End|^r)/u.test(name) ? known.trimEnd() : /(?:Start|^l)/u.test(name) ? known.trimStart() : known.trim()));
      }
      case 'toLowerCase': case 'lower': case 'casefold': return made(() => known.toLowerCase());
      case 'toUpperCase': case 'upper': return made(() => known.toUpperCase());
      case 'slice': case 'substring': case 'substr': return args.every((one) => typeof one.c === 'number' || one.c === undefined) ? made(() => known[name](...args.map((one) => one.c))) : this.from(self, `.${name}@${node?.at}`);
      case 'at': case 'charAt': return made(() => known.at(first?.c ?? 0) ?? '');
      case 'concat': return text([...self.p, ...args.flatMap((one) => this.parts(one.rest ?? one))]);
      case 'split': case 'rsplit': case 'splitlines': {
        const limit = second ?? kw.get('maxsplit');
        if (known === undefined || limit || (first && a === undefined && !('c' in first))) return this.list([{ rest: this.from(self, '[]') }]);
        const parts = name === 'splitlines' ? known.split('\n') : a === undefined ? (this.python ? known.trim().split(/\s+/u) : [known]) : known.split(a);
        return parts.length > 2000 ? this.list([{ rest: this.from(self, '[]') }]) : this.list(parts.map((part) => text([part])));
      }
      case 'replace': case 'replaceAll':
        if (second?.fn) this.hand([second], name, node);
        if (known === undefined || a === undefined || first.regex) return this.from(self, `.${name}@${node?.at}`);
        return this.over([second ?? NOTHING], ([to]) => { const by = this.parts(to); const parts = a === '' ? [known] : known.split(a); const all = name === 'replaceAll' || (this.python && args.length < 3); return parts.length > 200 && plain(to) === undefined ? this.here(node) : plain(to) !== undefined ? text([all ? parts.join(plain(to)) : [parts[0], ...(parts.length > 1 ? [parts.slice(1).join(a)] : [])].join(plain(to))]) : text(parts.flatMap((part, at) => (at === 0 ? [part] : [...(all || at === 1 ? by : [a]), part]))); });
      case 'join': return this.python ? this.glue(first ?? NOTHING, self, node) : this.unknown({ nat: `text.${name}`, on: self }, args, kw, node);
      case 'format': {
        if (known === undefined || !/^(?:[^{}]|\{\{|\}\}|\{\w*\})*$/u.test(known)) return this.here(node);
        let at = 0;
        const marks = known.split(/(\{\{|\}\}|\{\w*\})/u);
        const wanted = marks.map((mark) => (/^\{\w*\}$/u.test(mark) ? (/^\{(?:\d*)\}$/u.test(mark) ? args[mark === '{}' ? at++ : Number(mark.slice(1, -1))] : kw.get(mark.slice(1, -1))) ?? this.here(node) : text([mark === '{{' ? '{' : mark === '}}' ? '}' : mark])));
        return this.over(wanted.map((one) => one.rest ?? one), (all) => text(all.flatMap((one) => this.parts(one))));
      }
      case 'removeprefix': return a === undefined ? this.here(node) : made(() => (known.startsWith(a) ? known.slice(a.length) : known));
      case 'removesuffix': return a === undefined ? this.here(node) : made(() => (a && known.endsWith(a) ? known.slice(0, -a.length) : known));
      case 'startsWith': case 'startswith': case 'endsWith': case 'endswith': case 'includes': return this.here(node);
      case 'then': if (first) this.hand([first], name, node); return this.here(node);
      case 'matchAll': case 'match': return this.list([{ rest: this.from(self, '[]') }]);
      case 'repeat': case 'padStart': case 'padEnd': case 'zfill': case 'ljust': case 'rjust': case 'title': case 'capitalize': case 'partition': case 'translate': return this.here(node);
      case 'forEach': case 'map': case 'filter': case 'flatMap': case 'some': case 'every': case 'find': {
        const out = [];
        const item = this.from(self, '[]');
        this.loop(() => out.push(this.call(first ?? NOTHING, [item, this.hole(`index@${node?.at}`), self], new Map(), node)));
        return name === 'map' ? this.list(out.map((one) => ({ rest: one }))) : name === 'filter' ? this.list([{ rest: item }]) : this.here(node);
      }
      default: return this.unknown({ nat: `text.${name}`, on: self }, args, kw, node);
    }
  }
  /** A path from parts. In Python, and in `path.resolve`, a part that starts at the root drops what stands before it. */
  path(parts, drops, up = false) {
    return this.over(parts, (all) => {
      let list = all.map((one) => this.toText(one));
      if (drops) { const last = list.findLastIndex((one) => typeof one.p[0] === 'string' && one.p[0].startsWith('/')); if (last > 0) list = list.slice(last); }
      list = list.filter((one) => plain(one) !== '');
      if (list.length === 0) return text(['.'], { path: true });
      const known = list.map(plain);
      if (known.every((one) => one !== undefined)) return text([this.python && !up ? known.join('/').replace(/\/{2,}/gu, '/') : posix.join(...known)], { path: this.python });
      return text(list.flatMap((one, at) => [at ? '/' : '', ...one.p]), { path: this.python });
    });
  }
  home(v) { return this.over([v], ([one]) => { const { p } = this.toText(one); return typeof p[0] === 'string' && /^~(?=\/|$)/u.test(p[0]) ? text([p[0].replace('~', this.opts.home), ...p.slice(1)], { path: one.path }) : one; }); }
  temporary(before, node) { return text([...before.p, `litpi-made-${this.number(`${this.place}@${node?.at}`)}`], { dir: true, path: before.path }); }
  files(name, v, args) {
    const [first] = args;
    if (name === 'write' || name === 'writelines') { this.write(v.on, first?.p ? first : null, true); return NOTHING; }
    if (name === 'readlines') return this.list([{ rest: this.from(this.toText(v.on), ' line') }]);
    if (name === 'json') { const known = plain(this.read(v.on)); try { if (known !== undefined) return this.value(JSON.parse(known)); } catch { /* it is something else */ } }
    return name === 'read' || name === 'text' ? this.read(v.on) : NOTHING;
  }

  /** Data that goes to a server, as the command that would send it. An address that is not written out is left alone. */
  send(method, url, node) {
    this.over([url ?? this.here(node), method ?? text(['GET'])], ([to, how]) => {
      const verb = plain(this.toText(how)) ?? 'POST';
      const [host] = this.toText(to).p;
      if (!/^(?:GET|HEAD|OPTIONS)$/iu.test(verb) && typeof host === 'string' && /^https?:\/\/[^/]/iu.test(host)) this.deed(() => ({ do: 'run', command: `curl -X ${this.show(text([verb]), true)} ${this.show(this.toText(to), true)}`, sure: false }));
      return NOTHING;
    });
  }
  scriptCall(nat, args, node, v) {
    const [first, second, third] = args;
    const last = nat.split('.').at(-1);
    const flat = args.map((one) => one.rest ?? one);
    const texts = (use) => this.over(flat, use);
    if (nat.startsWith('child_process.') && JS_STARTS.test(last)) return this.spawns(last, args, node);
    if (nat === 'child_process' || nat === 'cluster') { this.lose('it starts a program in a way this check does not know'); return this.here(node); }
    if (nat === 'Bun.spawn' || nat === 'Bun.spawnSync') {
      const opts = first?.o?.v.map ? first : second;
      this.start({ words: [{ flat: first?.o?.v.map ? this.get(first, text(['cmd'])) : first ?? this.here(node) }], ...this.options(opts), piped: nat === 'Bun.spawn' && Boolean(this.option(opts, 'stdin')) });
      return this.here(node);
    }
    if (nat === 'require' || nat === 'import()' || nat === 'process.getBuiltinModule') {
      if (node?.a?.[0] && !['text', 'const'].includes(node.a[0].k) && !this.scope.mod.old) {
        const { p } = this.toText(first ?? NOTHING);
        const tail = p?.length > 1 && typeof p.at(-1) === 'string' && /^(?:\/[\w.-]+)+$/u.exec(p.at(-1))?.[0];
        if (tail) { this.load(`.${tail}`, node); return this.hole('gone', { gone: true }); } // a file in a folder without a known name: the one of the project
        const known = plain(this.toText(first ?? NOTHING));
        if (known === undefined || /child_process|^(?:node:)?(?:vm|module|worker_threads|cluster)$/u.test(known)) { this.lose('it brings in a module under a name it makes up'); return this.hole('module'); }
      }
      return this.over([this.toText(first ?? NOTHING)], ([one]) => { const known = plain(one); if (known === undefined) return this.hole('module'); const from = this.load(known, node); return nat === 'require' && from.common ? from.common : from; });
    }
    if (nat === 'module.createRequire') return this.native('require');
    if (nat === 'constructor') { if (args.some((one) => !('c' in one))) this.lose('it makes code out of text'); return this.here(node); }
    if (nat === 'util.promisify' || nat === 'Object.freeze' || nat === 'structuredClone' || nat === 'Promise.resolve' || nat === 'Object.seal') return first ?? NOTHING;
    if (nat === 'process.chdir') { this.over([first], ([one]) => { this.put(this.cwd, this.within(this.toText(one))); return NOTHING; }); return NOTHING; }
    if (nat === 'process.cwd') return this.cwd.v ?? text(['.']);
    if (nat === 'process.on' || nat === 'process.once') { this.hand(args, last, node); return NOTHING; }
    if (nat.startsWith('process.')) return this.here(node);
    if (nat.startsWith('path.')) {
      if (last === 'join') return this.path(flat, false);
      if (last === 'resolve') return this.path(this.cwd.v ? [this.cwd.v, ...flat] : flat, true);
      return this.over(flat, ([one, two]) => {
        const known = plain(this.toText(one));
        if (last === 'dirname') return known !== undefined ? text([posix.dirname(known)]) : isHole(one) ? this.from(one, ' folder') : this.cut(this.toText(one));
        if (last === 'normalize' || last === 'toNamespacedPath') return known !== undefined ? text([posix.normalize(known)]) : one;
        if (known !== undefined && ['basename', 'extname'].includes(last)) return text([last === 'basename' ? posix.basename(known, two && plain(two)) : posix.extname(known)]);
        const tail = this.parts(one).at(-1);
        return last === 'basename' && tail.name ? { p: [tail] } : last === 'basename' ? { p: [{ ...this.from(this.toText(one), ' name').p[0], name: true }] } : this.here(node);
      });
    }
    if (nat === 'os.homedir') return text([this.opts.home]);
    if (nat === 'os.tmpdir') return text([this.opts.tmp]);
    if (nat === 'url.fileURLToPath') return texts(([one]) => { const { p } = this.toText(one ?? NOTHING); return typeof p[0] === 'string' ? text([p[0].replace(/^file:\/\//u, ''), ...p.slice(1)]) : one; });
    if (nat === 'url.pathToFileURL') return first ?? NOTHING;
    if (nat === 'URL' || nat === 'url.URL') return texts(([one, base]) => { const [name, from] = [plain(one), base && plain(base)]; return name !== undefined && from?.startsWith('file://') ? { ...text([`file://${posix.resolve(posix.dirname(from.slice(7)), name)}`]) } : base ? this.here(node) : this.toText(one); });
    if (nat.startsWith('fs.')) return this.fs(last, args, node);
    if (nat === 'Bun.file') { this.file('read', first ?? this.here(node)); return { nat: 'file', on: first ?? this.here(node), mode: 'r' }; }
    if (nat === 'Bun.write') { this.write(first, second?.p ? second : null); return NOTHING; }
    if (nat.startsWith('Deno.') && JS_FS.test(last)) return this.fs({ remove: 'rm', removeSync: 'rmSync', readTextFile: 'readFile', readTextFileSync: 'readFile', writeTextFile: 'writeFile', writeTextFileSync: 'writeFile' }[last] ?? last, args, node);
    if (nat === 'Deno.remove' || nat === 'Deno.removeSync') return this.fs('rm', args, node);
    if (nat === 'atob') return texts(([one]) => { const known = plain(one); if (known === undefined) return this.here(node); try { return text([atob(known)]); } catch { return this.here(node); } });
    if (nat === 'Buffer.from') return texts(([one, code]) => { const known = one?.p && plain(one); const as = code && plain(code); return known === undefined ? this.from(this.toText(one ?? NOTHING), ' bytes') : !code || /^utf-?8$/u.test(as) ? one : /^(?:base64(?:url)?|hex)$/u.test(as ?? '') ? text([Buffer.from(known, as).toString()]) : this.here(node); });
    if (/^util\.(?:inspect|format)$/u.test(nat) && (first?.nat === 'process.env' || first?.o?.v.whole)) return this.toText(first);
    if (nat === 'String' || nat === 'String.raw') return first ? this.toText(first) : text(['']);
    if (nat === 'String.fromCharCode' || nat === 'String.fromCodePoint') return args.every((one) => typeof one.c === 'number') ? text([String.fromCodePoint(...args.map((one) => one.c))]) : this.here(node);
    if (nat === 'decodeURIComponent') return texts(([one]) => { try { return plain(one) === undefined ? this.here(node) : text([decodeURIComponent(plain(one))]); } catch { return this.here(node); } });
    if (nat === 'JSON.parse') return texts(([one]) => { const known = one && plain(one); if (known !== undefined) { try { return this.value(JSON.parse(known)); } catch (error) { if (error instanceof Over) throw error; } } return this.from(this.toText(one ?? NOTHING), ' data'); });
    if (nat === 'JSON.stringify') {
      if (first?.nat === 'process.env' || first?.o?.v.whole) this.prints([first]);
      const data = first && !first.alt ? this.data(first) : undefined;
      const known = data === undefined ? undefined : JSON.stringify(data, null, third?.c ?? (third && plain(third)));
      return known !== undefined && this.sure(first) ? text([known]) : first ? this.from(this.toText(first), ' json') : NOTHING;
    }
    if (nat === 'Array.from' || nat === 'Array.of' || nat === 'Set' || nat === 'Array') {
      const made = nat === 'Array.of' || (nat === 'Array' && !(args.length === 1 && 'c' in first)) ? this.list(args) : first && !('c' in first) && !(first.o?.v.map) ? this.list(this.flat(first)) : this.list(first ? [{ rest: this.here(node) }] : []);
      return second?.fn && nat === 'Array.from' ? this.lists('map', made, [second], new Map(), node) : made;
    }
    if (nat === 'Map' || nat === 'WeakMap') { const made = this.dict(); if (first && !('c' in first)) this.each(first, (pair) => this.setMember(made, this.get(pair, constant(0)), this.get(pair, constant(1)))); return made; }
    if (['Object.keys', 'Object.values', 'Object.entries'].includes(nat)) {
      if (first?.nat === 'process.env') { const env = this.hole('env', { env: '*' }); return this.list([{ rest: last === 'entries' ? this.list([env, env]) : env }]); }
      if (first?.scope) return this.list([{ rest: last === 'keys' ? this.here(node) : last === 'values' ? this.get(first, this.here(node)) : this.list([this.here(node), this.get(first, this.here(node))]) }]);
      if (first?.o?.v.map) return this.dicts(last, first, [], node);
      return first ? this.list([{ rest: last === 'entries' ? this.list([this.from(this.toText(first), ' key'), this.any(first)]) : this.any(first) }]) : this.list([]);
    }
    if (nat === 'Object.fromEntries') return this.scriptCall('Map', args, node);
    if (nat === 'Object.assign' || nat === 'Reflect.set' || nat === 'Object.defineProperty') {
      if (nat !== 'Object.assign') { this.setMember(first, second, nat === 'Reflect.set' ? third ?? NOTHING : this.get(third ?? NOTHING, text(['value']))); return first; }
      for (const one of args.slice(1).flatMap((all) => all.rest ?? all.alt ?? [all])) {
        if (one.o?.v.map) { for (const [key, value] of one.o.v.map) this.setMember(first, text([key]), value); if (one.o.v.more) this.setMember(first, this.here(node), one.o.v.more); } else if (one.o?.v.lists) this.flat(one).forEach((item, at) => this.setMember(first, item.rest ? this.here(node) : text([`${at}`]), item.rest ?? item));
        else if (!('c' in one)) this.setMember(first, this.here(node), this.any(one));
      }
      return first ?? NOTHING;
    }
    if (nat === 'fetch') { if (second) this.prints([second], true); this.send(this.option(second, 'method'), first, node); return this.here(node); }
    if (nat === 'Reflect.get') return this.get(first, second, true, node);
    if (nat === 'Reflect.apply') return this.call(first, this.flat(third ?? NOTHING), new Map(), node);
    if (nat === 'Reflect.construct') return this.call(first, this.flat(second ?? NOTHING), new Map(), node);
    if (['Promise.all', 'Promise.allSettled', 'Promise.race', 'Promise.any'].includes(nat)) return first ?? NOTHING;
    if (/^(?:assert|crypto|util|Math|Number|Symbol|zlib|console|timers|perf_hooks|querystring|path|os|url|events|Object|Date|v8|tty|buffer)\b/u.test(nat)) { this.hand(args.filter((one) => one.fn || one.nat), nat, node); return this.here(node); }
    return this.unknown(v, args, new Map(), node);
  }
  /** Whether every part of a value is known. */
  sure(v) { return Boolean(v) && !v.alt && (v.p ? plain(v) !== undefined : 'c' in v ? true : v.o?.v.lists ? Boolean(this.items(v)?.every((one) => this.sure(one))) : Boolean(v.o?.v.map && !v.o.v.more && [...v.o.v.map.values()].every((one) => this.sure(one)))); }
  option(opts, name) {
    if (!opts || 'c' in opts || opts.fn) return null;
    const v = opts.o?.v.map ? opts.o.v.map.get(name) ?? opts.o.v.more : opts.alt ? this.join(opts.alt.map((one) => this.option(one, name) ?? NOTHING)) : opts.o ? null : this.from(this.toText(opts), `.${name}`);
    return !v || ('c' in v && (v.c === undefined || v.c === null)) ? null : v;
  }
  options(opts) { return { cwd: this.option(opts, 'cwd'), env: this.option(opts, 'env'), input: this.option(opts, 'input') }; }
  spawns(name, args, node) {
    const line = name === 'exec' || name === 'execSync';
    const [first, second] = args;
    const isOptions = (v) => v && (v.o?.v.map || (!v.o && !v.fn && !('c' in v) && !v.alt?.some((one) => one.o?.v.lists) && args.indexOf(v) === 2));
    const opts = args.slice(1).find((one) => one.o?.v.map || one.alt?.some((part) => part.o?.v.map)) ?? args.slice(line ? 1 : 2).find(isOptions) ?? null;
    if (!first || args.some((one) => one.rest)) {
      this.start({ words: args.map((one) => (one.rest ? { rest: this.toText(one.rest) } : one.o?.v.lists ? { flat: one } : one)).filter((one) => one.rest || one.flat || !one.o) });
      return this.here(node);
    }
    this.hand(args.filter((one) => one.fn), name, node);
    const shell = this.option(opts, 'shell');
    const stdio = this.option(opts, 'stdio');
    const more = this.options(opts);
    const piped = !name.endsWith('Sync') && !(stdio && /^(?:inherit|ignore)$/u.test(plain(stdio) ?? ''));
    if (this.option(opts, 'argv0') && !line) this.lose('it starts a program under another name');
    for (const one of shell?.alt ?? [shell]) if (one && one.c === undefined && !/^(?:\/(?:usr\/)?bin\/)?(?:sh|bash|zsh|dash)$/u.test(plain(one) ?? 'sh')) this.lose('it starts a shell of its own choice');
    if (line) this.start({ line: this.toText(first), ...more, piped });
    else {
      const list = second && (second.o?.v.lists || second.alt || (second.p && second !== opts)) ? [{ flat: second }] : [];
      const program = name === 'fork' ? [text(['node']), first] : [first];
      const states = !shell || shell.c === false ? [false] : shell.p && plain(shell) === undefined ? [false, true] : [true];
      for (const raw of states) this.start({ words: [...program, ...list], shell: raw, ...more, piped });
    }
    return this.here(node);
  }
  fs(name, args, node) {
    const [first, second] = args.map((one) => one.rest ?? one);
    const is = name.replace(/Sync$/u, '');
    const callback = args.filter((one) => one.fn);
    if (callback.length > 0) this.hand(callback, name, node);
    if (!first) return this.here(node);
    switch (is) {
      case 'readFile': case 'createReadStream': case 'openAsBlob': this.file('read', first); return is === 'readFile' ? this.over([first], ([one]) => this.read(this.within(this.toText(one)))) : this.here(node);
      case 'writeFile': case 'appendFile': this.write(first, second?.p ? second : null, is === 'appendFile' || !second?.p && false); return NOTHING;
      case 'createWriteStream': this.write(first, null); return { nat: 'file', on: first, mode: 'w' };
      case 'open': { const mode = plain(second ?? text(['r'])); if (mode !== 'r') this.write(first, null); if (!/^[wa]x?$/u.test(mode ?? '')) this.file('read', first); return mode === 'r' ? this.here(node) : { nat: 'file', on: first, mode: 'w' }; }
      case 'copyFile': case 'cp': this.file('read', first); this.write(second ?? this.here(node), second && !first.alt ? this.read(first) : null, false, true); return NOTHING;
      case 'rename': this.file('remove', first, { moves: true }); this.write(second ?? this.here(node), first.alt ? null : this.read(first)); return NOTHING;
      case 'symlink': case 'link': this.file('read', first); this.write(second ?? this.here(node), null); return NOTHING;
      case 'rm': case 'rmdir': case 'unlink': this.file('remove', first); return NOTHING;
      case 'mkdir': case 'chmod': case 'lchmod': case 'chown': case 'utimes': case 'truncate': this.file('write', first, { keeps: true }); return NOTHING;
      case 'mkdtemp': return this.over([first], ([one]) => this.temporary(this.toText(one), node));
      case 'mkdtempDisposable': return this.dict([['path', this.temporary(this.toText(first), node)]]);
      case 'readdir': { const entry = { p: [{ h: this.number(`name${keyOf(first)}`), name: true }] }; return this.list([{ rest: this.option(second, 'withFileTypes') ? this.dict([['name', entry], ['parentPath', this.toText(first)], ['path', this.toText(first)]], this.here(node)) : entry }]); }
      case 'realpath': return first;
      case 'write': case 'writev': return NOTHING;
      default: return this.here(node);
    }
  }

  pythonCall(nat, args, kw, node, more, v) {
    const [first, second, third] = args.map((one) => one.rest ?? one);
    const last = nat.split('.').at(-1);
    const arg = (at, name) => args.map((one) => one.rest ?? one)[at] ?? kw.get(name) ?? (more ? this.from(this.toText(more), `.${name}`) : null);
    // More folders to look for modules in; of one with an unknown start the written end counts from here.
    if (['sys.path.insert', 'sys.path.append', 'site.addsitedir'].includes(nat)) { const v_ = nat === 'sys.path.insert' ? second : first; for (const one of v_ ? v_.alt ?? [v_] : []) { const p = this.parts(one).filter((part) => typeof part === 'string').join(''); this.folders.push(plain(this.toText(one)) ?? `.${p.startsWith('/') ? '' : '/'}${p.replace(/(?:^|\/)\.\.(?=\/|$)/gu, '')}`); } return NOTHING; }
    if (/^subprocess\./u.test(nat) && PY_STARTS.test(last)) return this.popen(last, args, kw, node, more);
    if (/^asyncio\.(?:subprocess\.)?create_subprocess_(?:exec|shell)$/u.test(nat)) {
      const rest = { cwd: kw.get('cwd'), env: kw.get('env'), piped: Boolean(kw.get('stdin')) || Boolean(more) };
      this.start(last.endsWith('shell') ? { line: this.toText(first ?? this.here(node)), ...rest } : { words: args, ...rest });
      return this.here(node);
    }
    if (/^(?:requests|httpx)\.(?:post|put|patch|delete|request)$/u.test(nat)) this.prints([...args, ...kw.values()], true);
    if (/^(?:requests|httpx)\.(?:post|put|patch|delete|request)$/u.test(nat)) this.send(last === 'request' ? first : text([last.toUpperCase()]), last === 'request' ? second : first ?? kw.get('url'), node);
    if (/^urllib\.request\.(?:urlopen|Request)$/u.test(nat)) this.send(kw.get('method') ?? (second && !('c' in second) || kw.get('data') ? text(['POST']) : null), first?.p ? first : null, node);
    if (nat.startsWith('os.') && PY_OS_STARTS.test(last)) {
      if (last === 'system' || last === 'popen') this.start({ line: this.toText(first ?? kw.get('command') ?? kw.get('cmd') ?? this.here(node)) });
      else {
        const list = last.startsWith('spawn') ? args.slice(1) : args; // the first one says whether to wait
        this.start({ words: [list[0] ?? this.here(node), ...(/^(?:exec|spawn)l/u.test(last) ? list.slice(2) : list[1] ? [{ flat: this.list(this.flat(list[1].rest ?? list[1]).slice(1)) }] : [])], env: /e$/u.test(last) || last.startsWith('posix') ? list.at(-1) : null });
      }
      return this.here(node);
    }
    switch (nat) {
      case 'open': case 'io.open': case 'codecs.open': case 'io.FileIO': case 'io.OpenWrapper': case '_io.open': return this.open(arg(0, 'file') ?? this.here(node), arg(1, 'mode'));
      case 'os.open': this.file('read', first); if (!(second?.nat === 'os.O_RDONLY')) this.write(first, null); return this.here(node);
      case '__import__': case 'importlib.import_module': {
        const known = plain(first ?? NOTHING);
        if (known === undefined || (!['text'].includes(node?.a?.[0]?.k) && /^(?:subprocess|os|pty|builtins|importlib|runpy|ctypes)$/u.test(known))) { this.lose('it brings in a module under a name it makes up'); if (known === undefined) return this.hole('module'); }
        return this.load(known, node);
      }
      case 'importlib.util.spec_from_file_location': { const path = arg(1, 'location'); return path ? this.native('loaded', this.toText(path)) : this.here(node); }
      case 'importlib.util.module_from_spec': return first ?? NOTHING;
      case 'loader.run': return this.over([v.on], ([one]) => { const known = plain(one); if (known === undefined) { this.lose('it runs a file this check cannot name'); return NOTHING; } const found = this.opts.bring(known, null, null); if (found && typeof found.text === 'string') this.enter(found.path, found.text, found.old); else if (found) this.lose('it runs a file this check cannot read'); return NOTHING; });
      case 'getattr': return this.python && second ? this.join([this.get(first, second, node?.a?.[1]?.k !== 'text', node), ...(third ? [third] : [])]) : this.here(node);
      case 'setattr': if (first && second) this.setMember(first, second, third ?? NOTHING); return NOTHING;
      case 'vars': case 'globals': case 'locals': return first ?? { scope: this.scope.mod.scope, hollow: true };
      case 'functools.partial': return { bound: first, args: args.slice(1), kw };
      case 'str': case 'bytes': case 'os.fspath': case 'shlex.quote': return first ? { ...this.toText(first), path: false } : text(['']);
      case 'repr': case 'format': return first ? this.from(this.toText(first), ' repr') : NOTHING;
      case 'chr': return typeof first?.c === 'number' ? text([String.fromCodePoint(first.c)]) : this.here(node);
      case 'shlex.split': return this.over([first], ([one]) => { const known = plain(one); return known !== undefined && /^[\w\s./:=@,+-]*$/u.test(known) ? this.list(known.trim().split(/\s+/u).map((part) => text([part]))) : this.list([{ rest: this.from(this.toText(one), '[]') }]); });
      case 'shlex.join': return this.glue(first ?? NOTHING, text([' ']), node);
      case 'list': case 'tuple': case 'set': case 'frozenset': case 'iter': case 'asyncio.gather': return first ? this.list(this.flat(first)) : this.list([]);
      case 'sorted': case 'reversed': return this.list(first ? this.flat(first).map((one) => ({ rest: one.rest ?? one })) : []);
      case 'enumerate': { const items = first && this.items(first); return this.list(items ? items.map((one, at) => this.list([constant(at), one])) : [{ rest: this.list([this.here(node), this.any(first ?? NOTHING)]) }]); }
      case 'zip': { const all = args.map((one) => this.items(one.rest ?? one)); return this.list(all.every(Boolean) && all.length > 0 ? all[0].slice(0, Math.min(...all.map((one) => one.length))).map((_, at) => this.list(all.map((one) => one[at]))) : [{ rest: this.list(args.map((one) => this.any(one.rest ?? one))) }]); }
      case 'map': return second?.o?.v.lists ? this.lists('map', second, [first], kw, node) : this.list([{ rest: this.call(first, args.slice(1).map((one) => this.any(one.rest ?? one)), new Map(), node) }]);
      case 'filter': return second ? this.list(this.flat(second).map((one) => { if (first.fn) this.call(first, [one.rest ?? one], new Map(), node); return { rest: one.rest ?? one }; })) : this.here(node);
      case 'next': return first ? this.any(first) : this.here(node);
      case 'dict': { if (first?.nat === 'os.environ') return first; const made = first?.o?.v.map ? this.dict([...first.o.v.map], first.o.v.more) : this.dict([], first ? this.any(first) : null); for (const [key, one] of kw) this.setMember(made, text([key]), one); return made; }
      case 'os.environ.copy': { const made = this.dict(); made.o.v.whole = true; return made; }
      case 'copy.copy': case 'copy.deepcopy': return first ?? this.dict();
      case 'os.getenv': case 'os.environ.get': case 'os.environ.setdefault': case 'os.environ.pop': return this.join([this.get(this.native('os.environ'), first ?? NOTHING), ...(second ? [second] : [])]);
      case 'os.environ.update': { if (first?.o?.v.map) for (const [key, one] of first.o.v.map) this.setMember(this.env, text([key]), one); else if (first) this.setMember(this.env, text(['PATH']), this.here(node)); for (const [key, one] of kw) this.setMember(this.env, text([key]), one); return NOTHING; }
      case 'os.putenv': this.setMember(this.native('os.environ'), first, second ?? NOTHING); return NOTHING;
      case 'os.environ.items': case 'os.environ.keys': case 'os.environ.values': { const env = this.hole('env', { env: '*' }); return this.list([{ rest: last === 'items' ? this.list([env, env]) : env }]); }
      case 'os.chdir': this.over([first], ([one]) => { this.put(this.cwd, this.within(this.toText(one))); return NOTHING; }); return NOTHING;
      case 'contextlib.chdir': this.put(this.cwd, first ? this.within(this.toText(first)) : null); return NOTHING;
      case 'os.getcwd': case 'pathlib.Path.cwd': return { ...this.toText(this.cwd.v ?? text(['.'])), path: nat !== 'os.getcwd' };
      case 'pathlib.Path.home': return text([this.opts.home], { path: true });
      case 'pathlib.Path': case 'pathlib.PurePath': case 'pathlib.PosixPath': return args.length === 0 ? text(['.'], { path: true }) : this.path(args.map((one) => one.rest ?? one), true);
      case 'os.path.join': return this.path(args.map((one) => one.rest ?? one), true);
      case 'os.path.abspath': case 'os.path.realpath': case 'os.path.normpath': return this.over([first], ([one]) => { const known = plain(one); return known !== undefined ? text([posix.normalize(known)]) : one; });
      case 'os.path.expanduser': return this.home(first);
      case 'os.path.expandvars': return this.over([first], ([one]) => { const known = plain(one); return known === undefined ? this.here(node) : text(known.split(/(\$\w+|\$\{\w+\})/u).flatMap((part) => (/^\$/u.test(part) ? this.parts(this.setting(part.replace(/\W/gu, ''))) : [part]))); });
      case 'os.path.dirname': return this.over([first], ([one]) => { const known = plain(one); return known !== undefined ? text([known.includes('/') ? posix.dirname(known) : '']) : isHole(one) ? this.from(one, ' folder') : this.cut(this.toText(one)); });
      case 'os.path.basename': return this.over([first], ([one]) => { const known = plain(one); return known !== undefined ? text([posix.basename(known)]) : { p: [{ ...this.from(this.toText(one), ' name').p[0], name: true }] }; });
      case 'glob.glob': case 'glob.iglob': return this.list([{ rest: this.over([first], ([one]) => this.toText(one)) }]);
      case 'os.listdir': return this.list([{ rest: { p: [{ h: this.number(`name${keyOf(first ?? text(['.']))}`), name: true }] } }]);
      case 'os.scandir': return this.list([{ rest: this.dict([['name', { p: [{ h: this.number('entry'), name: true }] }], ['path', text([...this.parts(first ?? text(['.'])), '/', { h: this.number('entry'), name: true }])]], this.here(node)) }]);
      case 'os.walk': { const top = this.toText(first ?? text(['.'])); const name = { p: [{ h: this.number('walked'), name: true }] }; const names = this.list([{ rest: name }]); return this.list([{ rest: this.list([this.join([top, text([...this.parts(top), '/', ...name.p])]), names, names]) }]); }
      case 'tempfile.mkdtemp': case 'tempfile.TemporaryDirectory': case 'tempfile.gettempdir': case 'tempfile.mktemp': {
        const base = nat === 'tempfile.mkdtemp' || nat === 'tempfile.mktemp' ? arg(2, 'dir') : kw.get('dir') ?? null;
        const folder = this.toText(base && !('c' in base) ? base.alt ? this.here(node) : base : text([this.opts.tmp]));
        return last === 'gettempdir' ? folder : this.temporary(text([...folder.p, '/']), node);
      }
      case 'tempfile.NamedTemporaryFile': case 'tempfile.mkstemp': { const path = this.temporary(text([this.opts.tmp, '/']), node); return last === 'mkstemp' ? this.list([this.here(node), path]) : { nat: 'file', on: path, mode: 'w' }; }
      case 'json.loads': return this.over([first], ([one]) => { const known = plain(one); if (known !== undefined) { try { return this.value(JSON.parse(known)); } catch (error) { if (error instanceof Over) throw error; } } return this.from(this.toText(one), ' data'); });
      case 'json.load': { const known = first?.nat === 'file' && !first.on.alt ? plain(this.read(first.on)) : undefined; if (known !== undefined) { try { return this.value(JSON.parse(known)); } catch (error) { if (error instanceof Over) throw error; } } return this.here(node); }
      case 'json.dumps': case 'json.dump': {
        if (first?.nat === 'os.environ' || first?.o?.v.whole) this.prints([first]);
        const said = this.sure(first) ? text([JSON.stringify(this.data(first), null, 2)]) : first ? this.from(this.toText(first), ' json') : NOTHING;
        if (last === 'dump' && second?.nat === 'file') this.write(second.on, said, true);
        return said;
      }
      case 'base64.b64decode': return this.over([first], ([one]) => (plain(one) !== undefined ? text([Buffer.from(plain(one), 'base64').toString()]) : this.here(node)));
      case 'bytes.fromhex': case 'bytearray.fromhex': return plain(first) !== undefined ? text([Buffer.from(plain(first), 'hex').toString()]) : this.here(node);
      case 'os.remove': case 'os.unlink': case 'os.rmdir': case 'os.removedirs': case 'shutil.rmtree': this.file('remove', arg(0, 'path') ?? this.here(node)); return NOTHING;
      case 'os.rename': case 'os.renames': case 'os.replace': case 'shutil.move': this.file('remove', first ?? this.here(node), { moves: true }); this.write(second ?? this.here(node), first && !first.alt ? this.read(first) : null); return NOTHING;
      case 'shutil.copy': case 'shutil.copy2': case 'shutil.copyfile': case 'shutil.copytree': case 'os.symlink': case 'os.link': { const [src, dst] = [arg(0, 'src') ?? this.here(node), arg(1, 'dst') ?? this.here(node)]; this.file('read', src); this.write(dst, nat.startsWith('shutil') && !src.alt ? this.read(src) : null, false, nat.startsWith('shutil')); return NOTHING; }
      case 'os.mkdir': case 'os.makedirs': case 'os.chmod': case 'os.chown': case 'os.truncate': case 'os.utime': this.file('write', arg(0, 'name') ?? arg(0, 'path') ?? this.here(node), { keeps: true }); return NOTHING;
      case 'shutil.which': case 'os.path.exists': case 'os.path.isfile': case 'os.path.isdir': case 'os.path.getmtime': case 'os.path.getsize': case 'os.path.relpath': return nat === 'shutil.which' ? first ?? NOTHING : this.here(node);
      case 'super': { const self = [...this.scope.vars.values()][0]?.v; return self?.is?.base?.fields ? { ...self, is: self.is.base, o: self.o } : this.hole('super'); }
      case 'isinstance': case 'len': case 'range': case 'type': return nat === 'range' ? this.list([{ rest: this.here(node) }]) : this.here(node);
      case 'atexit.register': case 'signal.signal': this.hand(args, 'register', node); return first ?? NOTHING;
      default:
    }
    if (/^(?:re|math|random|time|datetime|hashlib|string|textwrap|collections|itertools|functools|statistics|uuid|decimal|locale|platform|os\.path|difflib|unicodedata)\./u.test(nat)) { this.hand([...args, ...kw.values()].filter((one) => one.fn || one.nat), nat, node); return this.here(node); }
    return this.unknown(v, args, kw, node);
  }
  open(path, mode) {
    this.over([path, mode ?? text(['r'])], ([one, how]) => {
      const known = plain(how);
      if (known === undefined || /[wax+]/u.test(known)) this.write(one, text(['']), known === undefined || /a|\+/u.test(known));
      if (known === undefined || /[r+]/u.test(known) || !/[wax]/u.test(known)) this.file('read', one);
      return NOTHING;
    });
    return { nat: 'file', on: this.toText(path), mode };
  }
  popen(name, args, kw, node, more) {
    const get = (key) => { const v = kw.get(key) ?? (more ? this.from(this.toText(more), `.${key}`) : null); return !v || ('c' in v && !v.c) ? null : v; };
    const first = args[0]?.rest ? null : args[0] ?? kw.get('args');
    if (kw.get('executable') || args.length > 2 || args.some((one) => one.rest)) this.lose('it starts a program under another name');
    if (kw.get('preexec_fn')) this.hand([kw.get('preexec_fn')], 'preexec_fn', node);
    if (!first) { this.lose('it starts a program this check cannot name'); return this.here(node); }
    const stdin = get('stdin');
    const rest = { cwd: get('cwd'), env: get('env'), input: get('input') ?? (stdin?.nat === 'file' && !stdin.on.alt ? this.read(stdin.on) : null), piped: Boolean(stdin) && !/DEVNULL$/u.test(stdin.nat ?? '') };
    const shell = name.startsWith('get') ? constant(true) : get('shell');
    const states = !shell ? [false] : shell.c === true ? [true] : [false, true];
    for (const one of first.alt ?? [first]) {
      for (const raw of states) {
        if (one.p && raw) this.start({ line: one, ...rest });
        else if (raw) this.start({ line: this.any(this.list(this.flat(one).slice(0, 1))), ...rest }); // the shell runs the first word only
        else this.start({ words: one.o || one.nat ? [{ flat: one }] : [isHole(one) ? { rest: one } : one], ...rest });
      }
    }
    return this.here(node);
  }
  /** What a Python path can do; null for a method that no path has. */
  pathMethod(name, self, args, kw, node) {
    const [first] = args;
    switch (name) {
      case 'read_text': case 'read_bytes': this.file('read', self); return this.read(this.within(self));
      case 'write_text': case 'write_bytes': this.write(self, first?.p ? first : null); return NOTHING;
      case 'open': return this.open(self, first ?? kw.get('mode'));
      case 'unlink': case 'rmdir': this.file('remove', self); return NOTHING;
      case 'mkdir': case 'touch': case 'chmod': this.file('write', self, { keeps: true }); return NOTHING;
      case 'rename': case 'replace': if (args.length !== 1) return null; this.file('remove', self, { moves: true }); this.write(first, this.read(this.within(self))); return first;
      case 'symlink_to': case 'hardlink_to': this.file('read', first ?? this.here(node)); this.write(self, null); return NOTHING;
      case 'resolve': case 'absolute': case 'as_posix': return self;
      case 'expanduser': return this.home(self);
      case 'joinpath': return this.path([self, ...args.map((one) => one.rest ?? one)], true);
      case 'with_name': return this.path([this.cut(self), first ?? this.here(node)], true);
      case 'with_suffix': return plain(self) !== undefined && plain(first) !== undefined ? text([plain(self).replace(/\.[^./]*$/u, '') + plain(first)], { path: true }) : text([...self.p, ...this.parts(first ?? NOTHING)], { path: true });
      case 'glob': case 'rglob': return this.list([{ rest: this.path([self, ...(name === 'rglob' ? [text(['**'])] : []), first ?? this.here(node)], true) }]);
      case 'iterdir': return this.list([{ rest: text([...self.p, '/', { h: this.number(`entry${keyOf(self)}`), name: true }], { path: true }) }]);
      default: return null;
    }
  }

  // The whole script -------------------------------------------------------------------------------------------------
  main(source, file) {
    const args = (this.opts.args ?? []).map((one) => (one === null ? this.hole('argument') : text([one])));
    this.scope = null;
    this.argv = this.list([...(this.python ? [] : [text(['node'])]), file ? text([file]) : text(['-']), ...args]);
    const v = this.enter(file, source, this.opts.old, true);
    const scope = this.python ? v.scope : v.scope.mod.scope;
    this.scope = scope;
    try { this.others(); } catch (error) { if (!(error instanceof Enough)) throw error; }
    this.settle();
    Object.assign(this, { scope, idle: false, stack: [], limit: Infinity });
    if (this.opts.prints) { const body = parse(source, 'js', this.opts.until); if (body.at(-1)?.k === 'expr') this.prints([this.eval(body.at(-1).e)]); }
  }
  /** Functions that nobody calls by name are called by someone else, or through a name that is looked up. */
  others() {
    const seen = new Set();
    const instances = new Map();
    // A class can keep its functions in fields, which are made with an object of it.
    for (const cls of this.classes) {
      if (cls.own.length === 0 || [...this.made.values()].some((one) => one.cls === cls)) continue;
      Object.assign(this, { scope: cls.scope, idle: !cls.scope.mod.main });
      if (this.idle) this.spare ??= { steps: this.steps + MAX.idle, until: performance.now() + 150 };
      this.branches(() => {}, () => { this.make(cls, [{ rest: this.hole(`new${cls.cls.at}`) }], new Map(), { at: `new${cls.cls.at}` }); });
    }
    for (let turn = 0, before = -1; turn < 3 || before < seen.size; turn += 1) {
      before = seen.size;
      const last = ([fn, one]) => (one.mod.main ? 0 : 2) + /^(?:tear_?down|clean_?up)/iu.test(fn.name ?? ''); // these find what the others left
      for (const [fn, one] of [...this.made].sort((a, b) => last(a) - last(b))) {
        if (this.partly) return;
        if (seen.has(fn) || one.mod.old || (!one.handed && one.called)) continue;
        if (turn < 2 && fn.name && this.asked.has(fn.name)) continue; // another function calls it, with better arguments
        seen.add(fn);
        this.scope = one.v.env;
        this.idle = !one.mod.main && !one.handed;
        if (this.idle && this.spare === undefined) this.spare = { steps: this.steps + MAX.idle, until: performance.now() + 150 };
        if (one.cls && !instances.has(one.cls)) {
          instances.set(one.cls, null);
          const made = this.make(one.cls, [{ rest: this.hole(`new${fn.at}`) }], new Map(), { at: `new${fn.at}` });
          instances.set(one.cls, made);
          for (const name of ['setUpClass', 'setUp', 'setup_method']) { const first = this.classMember(one.cls, name); if (first?.fn) this.loose(this.bind(first, made, one.cls)); }
        }
        this.branches(() => {}, () => {
          const self = one.cls ? instances.get(one.cls) : null;
          this.loose(self ? this.bind({ ...one.v, self: null }, self, one.cls).fn ? { ...one.v, self: fn.fixed ? null : fn.ofClass ? one.cls : self } : one.v : one.v);
        });
      }
    }
  }
}

/**
 * What a script does, as [{ do: 'run', command }, { do: 'read' | 'write' | 'remove', path }, { do: 'talk', command },
 * { do: 'lost', why }], and the short texts in it; `partly` when an older file or functions that nobody calls were left out. Throws when it cannot follow the script.
 * opts: { kind: 'js' | 'python', file, args, old, home, tmp, until, prints, read(path), bring(name, from, python) }
 */
export function started(source, opts) {
  const run = new Run(opts);
  run.main(source, opts.file ?? null);
  return { deeds: run.deeds, texts: run.texts, partly: Boolean(run.partly || run.short), local: opts.local !== false && run.local };
}
