// Reads JavaScript, TypeScript and Python into one small tree, for started.mjs. It runs nothing. What it does not know it
// throws on, and the guard then holds the script: a reader that guesses is worse than one that gives up.

const own = (list) => new Set(list.split(' '));
const unescape = (text, python) => text.replace(/\\(?:x([\da-fA-F]{2})|u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|U([\da-fA-F]{8})|([0-7]{1,3})|(\r\n|[\s\S]))/gu, (all, x, brace, u, long, octal, one) => {
  if (one === undefined) return python && brace ? all : String.fromCodePoint(octal ? parseInt(octal, 8) : parseInt(x ?? brace ?? u ?? long, 16));
  if (python && one === 'N') throw new Error('a character is given by its name');
  if (/[\r\n\u2028\u2029]/u.test(one)) return '';
  const known = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }[one];
  return known ?? (python && !/[\\'"a]/u.test(one) ? all : one);
});

class Reader {
  constructor(text, until) {
    this.text = text;
    this.until = until;
    this.deep = this.turns = 0;
    this.gaps = []; // where comments stand, as [from, to]
  }
  /** Notes a comment. What was noted from here on belongs to a try that was given up. */
  gap(from, to) {
    while (this.gaps.at(-1)?.[1] > from) this.gaps.pop();
    if (to > from) this.gaps.push([from, to]);
  }
  /** Going back and trying again can take forever in a text made for that. */
  tick() {
    this.turns += 1;
    if (this.turns % 512 === 0 && performance.now() > this.until) this.late = true;
    if (this.late) this.fail('it takes too long to read');
  }
  fail(what = `"${`${this.tok?.v}`.slice(0, 20)}"`) { throw new Error(`${what} at ${this.tok?.at ?? 0}`); }
  /** Whether the next token is this sign or bare word; a text in quotes never is. */
  is(...values) { return (this.tok.t === 'p' || this.tok.t === 'id') && !this.tok.escaped && values.includes(this.tok.v); }
  eat(...values) {
    if (!this.is(...values)) return false;
    this.next();
    return true;
  }
  need(value) { if (!this.eat(value)) this.fail(); }
  name() {
    if (this.tok.t !== 'id') this.fail();
    const { v } = this.tok;
    this.next();
    return v;
  }
  /** Keeps a text of ten thousand brackets from using up the stack. */
  nest(read) {
    this.deep += 1;
    if (this.deep > 200) this.fail('it is nested too deeply');
    const node = read();
    this.deep -= 1;
    return node;
  }
  /** Tries to read something and goes back when that fails. */
  attempt(read) {
    const { tok, pos, deep } = this;
    try { return read() || (Object.assign(this, { tok, pos, deep }), null); } catch { Object.assign(this, { tok, pos, deep }); return null; }
  }
  binary(least = 0) {
    let left = this.unary();
    for (;;) {
      const [op, rank] = this.operator();
      if (!op || rank < least) return left;
      const { at } = this.tok;
      this.next();
      if (op === 'not in' || (op === 'is' && this.is('not'))) this.next();
      left = { k: LOGIC.has(op) ? 'logic' : 'bin', op, l: left, r: this.nest(() => this.binary(op === '**' ? rank : rank + 1)), at };
    }
  }
}
const LOGIC = own('&& || ?? and or');

// JavaScript ---------------------------------------------------------------------------------------------------------

const SPACE = /(?:[\s\uFEFF]|\/\/[^\n\r\u2028\u2029]*|\/\*[\s\S]*?\*\/)*/uy;
const WORD = /(?:[$_\p{ID_Start}]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))(?:[$\u200c\u200d\p{ID_Continue}]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))*/uy;
const NUMBER = /0[xXbBoO][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?/uy;
const SIGN = />>>=|\.\.\.|===|!==|\*\*=|<<=|>>=|>>>|&&=|\|\|=|\?\?=|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.(?!\d)|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|\*\*|[{}()[\];,<>+\-*/%&|^!~?:=.@#`]/uy;
const TEXT = /'(?:[^'\\\n\r]|\\(?:\r\n|[\s\S]))*'|"(?:[^"\\\n\r]|\\(?:\r\n|[\s\S]))*"/uy;
const REGEX = /\/(?:[^/\\[\n\r]|\\.|\[(?:[^\]\\\n\r]|\\.)*\])+\/[a-z]*/uy;
const RANKS = Object.fromEntries(['?? ||', '&&', '|', '^', '&', '== != === !==', '< > <= >= instanceof in', '<< >> >>>', '+ -', '* / %', '**'].flatMap((ops, rank) => ops.split(' ').map((op) => [op, rank])));
const SETS = own('= += -= *= /= %= **= <<= >>= >>>= &= |= ^= &&= ||= ??=');

class Script extends Reader {
  constructor(text, until, typed) {
    super(text, until);
    this.typed = typed;
    this.pos = /^#![^\n]*/u.exec(text)?.[0].length ?? 0;
    this.arrows = new Map();
    this.next();
  }
  match(pattern, at = this.pos) {
    pattern.lastIndex = at;
    return pattern.exec(this.text)?.[0];
  }
  next() {
    this.tick();
    const gap = this.match(SPACE);
    const at = this.pos + gap.length;
    this.gap(this.pos, gap.includes('/') ? at : this.pos);
    const nl = /[\n\r\u2028\u2029]/u.test(gap);
    const token = (t, v, raw, more) => {
      this.last = this.pos;
      this.pos = at + raw.length;
      this.tok = { t, v, at, nl, ...more };
    };
    if (at >= this.text.length) return token('end', 'the end', '');
    let raw = this.match(WORD, at);
    if (raw) return token('id', unescape(raw), raw, { escaped: raw.includes('\\') });
    raw = this.match(TEXT, at);
    if (raw) return token('str', unescape(raw.slice(1, -1)), raw);
    raw = this.match(NUMBER, at);
    if (raw) return token('num', Number(raw.replace(/_|n$/gu, '')), raw);
    raw = this.match(SIGN, at);
    if (!raw) this.fail(`"${this.text[at]}" was not expected`);
    return token('p', raw, raw);
  }
  operator() {
    const { t, v } = this.tok;
    return t !== 'p' && !this.is('in', 'instanceof') ? [] : v === 'in' && this.noIn ? [] : [Object.hasOwn(RANKS, v) && v, RANKS[v]];
  }
  /** Goes over everything up to the bracket that closes this one. */
  skip() {
    const ends = { '(': ')', '[': ']', '{': '}' };
    const open = [];
    let before = '(';
    do {
      const { t, v } = this.tok;
      if (t === 'end') this.fail();
      if (t === 'p' && v === '`') this.template();
      else if (t === 'p' && v[0] === '/' && /^[([{},;=:!&|?+]$|^=>$|^return$/u.test(before)) this.regex();
      else {
        if (t === 'p' && ends[v]) open.push(ends[v]);
        else if (t === 'p' && ')]}'.includes(v) && open.pop() !== v) this.fail();
        this.next();
      }
      before = v;
    } while (open.length > 0);
  }
  regex() {
    const { at } = this.tok;
    const raw = this.match(REGEX, at);
    if (!raw) this.fail();
    this.pos = at + raw.length;
    this.next();
    return { k: 'regex', at, v: raw };
  }
  template() {
    const { at } = this.tok;
    const parts = [];
    let from = at + 1;
    for (;;) {
      const raw = this.match(/(?:[^`\\$]|\\[\s\S]|\$(?!\{))*/uy, from);
      parts.push(unescape(raw));
      const end = from + raw.length;
      if (this.text[end] === '`') {
        this.pos = end + 1;
        this.next();
        return { k: 'join', parts, at };
      }
      if (this.text[end] !== '$') this.fail('a template is not closed');
      this.pos = end + 2;
      this.next();
      parts.push(this.nest(() => this.expression()));
      if (!this.is('}')) this.fail();
      from = this.tok.at + 1;
    }
  }

  // Types are read over; they run nothing.
  type() {
    this.nest(() => {
      this.eat('|', '&');
      while (this.is('keyof', 'typeof', 'readonly', 'infer', 'unique', 'asserts', 'new', 'abstract')) this.next();
      if (this.is('<')) this.angles();
      const round = this.is('(');
      if (this.is('(', '{', '[')) this.skip();
      else if (this.is('`')) this.template();
      else if (this.is('-')) { this.next(); this.next(); } else if (['id', 'str', 'num'].includes(this.tok.t)) {
        const module = this.eat('import');
        if (module) this.skip(); else this.next();
        while (this.eat('.')) this.next();
        if (this.is('<') && !this.tok.nl) this.angles();
      } else this.fail();
      while (this.is('[') && !this.tok.nl) this.skip();
      if ((round && this.eat('=>')) || this.eat('is') || this.eat('|', '&')) this.type();
      else if (this.eat('extends')) {
        this.type();
        if (this.eat('?')) { this.type(); this.need(':'); this.type(); }
      }
    });
  }
  angles() {
    this.need('<');
    while (!this.is('>', '>>', '>>>', '>=', '>>=')) {
      this.type();
      if (this.eat('=')) this.type();
      if (!this.eat(',') && !(this.tok.t === 'p' && this.tok.v[0] === '>')) this.fail();
    }
    this.pos = this.tok.at + 1; // `>>` closes two
    this.next();
    return true;
  }
  hint() { if (this.typed && this.eat(':')) this.type(); }

  expression() {
    const { at } = this.tok;
    const a = [this.assign()];
    while (this.eat(',')) a.push(this.assign());
    return a.length > 1 ? { k: 'seq', a, at } : a[0];
  }
  isArrow() {
    const { at } = this.tok;
    if (!this.arrows.has(at)) {
      const { tok, pos } = this;
      let yes = false;
      try {
        this.skip();
        if (this.typed && this.is(':')) this.hint();
        yes = this.is('=>');
      } catch { /* then it is none */ }
      Object.assign(this, { tok, pos });
      this.arrows.set(at, yes);
    }
    return this.arrows.get(at);
  }
  assign() {
    return this.nest(() => {
      const { at } = this.tok;
      if (this.is('async') && this.attempt(() => { this.next(); return !this.tok.nl && ((this.tok.t === 'id' && this.peek('=>') && !this.is('function')) || (this.is('(') && this.isArrow())); })) return this.arrow(at);
      if ((this.is('(') && this.isArrow()) || (this.tok.t === 'id' && this.peek('=>'))) return this.arrow(at);
      if (this.typed && (this.is('<') || (this.is('async') && this.peek('<')))) {
        const arrow = this.attempt(() => (this.eat('async') || true) && this.angles() && this.is('(') && this.isArrow() && this.arrow(at));
        if (arrow) return arrow;
      }
      if (this.eat('yield')) {
        const all = this.eat('*');
        return { k: 'yield', all, e: this.tok.nl || this.is(')', ']', '}', ',', ';') ? null : this.assign(), at };
      }
      const left = this.binary();
      if (this.eat('?')) {
        const { noIn } = this;
        this.noIn = false;
        const a = this.assign();
        this.noIn = noIn;
        this.need(':');
        return { k: 'cond', t: left, a, b: this.assign(), at };
      }
      if (this.tok.t !== 'p' || !SETS.has(this.tok.v)) return left;
      const op = this.tok.v.slice(0, -1);
      this.next();
      return { k: 'set', to: left, op, e: this.assign(), at };
    });
  }
  peek(value) {
    const { tok, pos } = this;
    this.next();
    const yes = this.is(value);
    Object.assign(this, { tok, pos });
    return yes;
  }
  arrow(at) {
    const params = this.is('(') ? this.params() : [{ to: { k: 'name', v: this.tok.v, at } }];
    if (this.tok.t === 'id') this.next();
    this.hint();
    this.need('=>');
    const { noIn } = this;
    if (this.is('{')) {
      this.noIn = false;
      const node = { k: 'fn', arrow: true, params, body: this.block(), at };
      this.noIn = noIn;
      return node;
    }
    return { k: 'fn', arrow: true, params, e: this.assign(), at };
  }
  params() {
    const params = [];
    this.need('(');
    while (!this.is(')')) {
      while (this.is('@')) this.decorator();
      while (this.is('public', 'private', 'protected', 'readonly') && !this.peek(',') && !this.peek(')') && !this.peek('=') && !this.peek(':')) this.next();
      const rest = this.eat('...');
      const to = this.target();
      this.eat('?');
      this.hint();
      if (!(to.k === 'name' && to.v === 'this' && this.typed)) params.push({ to, rest, d: this.eat('=') ? this.assign() : null });
      if (!this.eat(',')) break;
    }
    this.need(')');
    return params;
  }
  /** A name, or a pattern that takes a value apart. */
  target() { return this.is('[', '{') ? this.primary() : { k: 'name', at: this.tok.at, v: this.name() }; }
  decorator() {
    this.need('@');
    return this.unary();
  }
  unary() {
    const { at, v } = this.tok;
    if (this.eat('!', '~', '+', '-', 'typeof', 'void', 'delete', '++', '--')) return { k: 'un', op: v, e: this.nest(() => this.unary()), at };
    if (this.is('await')) { this.next(); return this.nest(() => this.unary()); }
    let node = this.after(this.primary(), true);
    while (!this.tok.nl && this.is('++', '--')) { node = { k: 'un', op: this.tok.v, e: node, at }; this.next(); }
    while (!this.tok.nl && this.is('as', 'satisfies') && this.typed) { this.next(); this.type(); }
    return node;
  }
  args() {
    const a = [];
    const { noIn } = this;
    this.noIn = false;
    this.need('(');
    while (!this.is(')')) {
      const { at } = this.tok;
      a.push(this.eat('...') ? { k: 'spread', e: this.assign(), at } : this.assign());
      if (!this.eat(',')) break;
    }
    this.need(')');
    this.noIn = noIn;
    return a;
  }
  after(first, calls) {
    let node = first;
    for (;;) {
      const { at } = this.tok;
      if (this.typed && this.is('!') && !this.tok.nl) this.next();
      else if (this.typed && this.is('<') && this.attempt(() => this.angles() && this.is('(', '`'))) { /* f<T>(x) */ } else if (this.eat('.')) {
        const hidden = this.eat('#') ? '#' : '';
        node = { k: 'get', o: node, p: { k: 'text', v: hidden + this.name(), at }, at };
      } else if (this.eat('?.')) {
        if (this.is('(')) node = { k: 'call', f: node, a: this.args(), at };
        else if (!this.is('[')) node = { k: 'get', o: node, p: { k: 'text', v: (this.eat('#') ? '#' : '') + this.name(), at }, at };
      } else if (this.eat('[')) {
        const { noIn } = this;
        this.noIn = false;
        node = { k: 'get', made: true, o: node, p: this.expression(), at };
        this.noIn = noIn;
        this.need(']');
      } else if (calls && this.is('(')) node = { k: 'call', f: node, a: this.args(), at };
      else if (this.is('`')) node = { k: 'call', f: node, tagged: true, a: [this.template()], at };
      else return node;
    }
  }
  primary() {
    const { t, v, at } = this.tok;
    if (t === 'num') { this.next(); return { k: 'const', v, at }; }
    if (t === 'str') { this.next(); return { k: 'text', v, at }; }
    if (t === 'end') this.fail();
    if (t === 'p') {
      if (v === '`') return this.template();
      if (v === '/' || v === '/=') return this.regex();
      const { noIn } = this;
      this.noIn = false;
      let node;
      if (this.eat('(')) {
        node = this.expression();
        this.need(')');
      } else if (this.eat('[')) {
        node = { k: 'list', a: [], at };
        while (!this.is(']')) {
          if (this.is(',')) node.a.push(null);
          else node.a.push(this.eat('...') ? { k: 'spread', e: this.assign(), at } : this.assign());
          if (!this.eat(',')) break;
        }
        this.need(']');
      } else if (this.is('{')) node = this.object();
      else if (this.eat('#')) node = { k: 'text', v: `#${this.name()}`, at };
      else if (this.is('@')) { while (this.is('@')) this.decorator(); node = this.primary(); } else this.fail();
      this.noIn = noIn;
      return node;
    }
    if (this.is('function') || (this.is('async') && this.peek('function'))) return this.fn();
    if (this.is('class')) return this.classOf();
    if (this.eat('new')) {
      if (this.eat('.')) { this.next(); return { k: 'const', at }; }
      const f = this.after(this.primary(), false);
      return { k: 'call', made: true, f, a: this.is('(') ? this.args() : [], at };
    }
    if (this.eat('import')) {
      if (this.eat('.')) { this.next(); return { k: 'name', v: 'import.meta', at }; }
      return { k: 'name', v: 'import()', at };
    }
    if (this.is('true', 'false', 'null', 'undefined')) { this.next(); return { k: 'const', v: { true: true, false: false, null: null }[v], at }; }
    if (this.is('if', 'for', 'while', 'return', 'const', 'var', 'else', 'case', 'throw', 'try', 'catch', 'extends', 'in', 'of', 'instanceof') && v !== 'of') this.fail();
    this.next();
    return { k: 'name', v, at };
  }
  /** The name of a member: [node, whether it is worked out]. */
  key() {
    const { t, v, at } = this.tok;
    if (this.eat('[')) {
      const e = this.assign();
      this.need(']');
      return [e, true];
    }
    if (this.eat('#')) return [{ k: 'text', v: `#${this.name()}`, at }, false];
    if (!['id', 'str', 'num'].includes(t)) this.fail();
    this.next();
    return [{ k: 'text', v: `${v}`, at }, false];
  }
  object() {
    const { at } = this.tok;
    const node = { k: 'dict', a: [], at };
    this.need('{');
    while (!this.is('}')) {
      if (this.eat('...')) node.a.push([null, this.assign()]);
      else {
        while (this.is('async', 'get', 'set') && !['(', ',', ':', '}', '='].some((sign) => this.peek(sign))) {
          node.lazy ||= this.is('get');
          this.next();
        }
        this.eat('*');
        const short = this.tok.t === 'id' && !this.is('[') ? { k: 'name', v: this.tok.v, at: this.tok.at } : null;
        const [key] = this.key();
        if (this.is('(', '<')) node.a.push([key, this.rest({ k: 'fn', at: key.at })]);
        else if (this.eat(':')) node.a.push([key, this.assign()]);
        else if (!short) this.fail();
        else node.a.push([key, this.eat('=') ? { k: 'set', to: short, op: '', e: this.assign(), at: short.at } : short]);
      }
      if (!this.eat(',')) break;
    }
    this.need('}');
    return node;
  }
  /** The parameters and the body of a function. */
  rest(node) {
    if (this.is('<')) this.angles();
    node.params = this.params();
    this.hint();
    node.body = this.is('{') ? this.block() : (this.end(), []); // without a body it only declares a type
    return node;
  }
  fn() {
    const { at } = this.tok;
    this.eat('async');
    this.need('function');
    this.eat('*');
    return this.rest({ k: 'fn', name: this.is('(', '<') ? null : this.name(), at });
  }
  classOf() {
    const { at } = this.tok;
    this.need('class');
    const node = { k: 'class', name: this.is('{', 'extends', 'implements') ? null : this.name(), a: [], at };
    if (this.typed && this.is('<')) this.angles();
    if (this.eat('extends')) {
      node.base = this.after(this.primary(), true);
      if (this.typed && this.is('<')) this.angles();
    }
    if (this.typed && this.eat('implements')) do this.type(); while (this.eat(','));
    this.need('{');
    while (!this.eat('}')) {
      if (this.eat(';')) continue;
      while (this.is('@')) this.decorator();
      let fixed = false;
      while (this.is('static', 'async', 'get', 'set', 'public', 'private', 'protected', 'readonly', 'abstract', 'override', 'declare', 'accessor') && !['(', '=', ';', '}', ':', '?', '!', '<'].some((sign) => this.peek(sign))) {
        fixed ||= this.is('static');
        this.next();
      }
      if (fixed && this.is('{')) { node.a.push({ fixed, e: { k: 'call', f: { k: 'fn', arrow: true, params: [], body: this.block(), at }, a: [], at } }); continue; }
      this.eat('*');
      if (this.typed && this.is('[') && this.attempt(() => { this.next(); this.name(); return this.is(':'); })) { this.hint(); this.need(']'); this.hint(); this.end(); continue; }
      const [key] = this.key();
      this.eat('?', '!');
      if (this.is('(', '<')) node.a.push({ fixed, key, e: this.rest({ k: 'fn', at: key.at, member: true }) });
      else {
        this.hint();
        node.a.push({ fixed, key, e: this.eat('=') ? this.assign() : { k: 'const', at: key.at } });
        this.end();
      }
    }
    return node;
  }

  end() { if (!this.eat(';') && !this.is('}') && this.tok.t !== 'end' && !this.tok.nl) this.fail(); }
  block() {
    const body = [];
    this.need('{');
    while (!this.eat('}')) body.push(this.statement());
    return body;
  }
  condition() {
    this.need('(');
    const e = this.expression();
    this.need(')');
    return e;
  }
  program() {
    const body = [];
    while (this.tok.t !== 'end') body.push(this.statement());
    return body;
  }
  lets() {
    const kind = this.name();
    const { at } = this.tok;
    const body = [];
    do {
      const to = this.target();
      if (this.typed) this.eat('!');
      this.hint();
      body.push({ k: 'let', kind, to, e: this.eat('=') ? this.assign() : null, at });
    } while (this.eat(','));
    return { k: 'many', body, kind, at };
  }
  statement() { return this.nest(() => this.one()); }
  one() {
    const { at, t, v } = this.tok;
    if (this.is('{')) return { k: 'block', body: this.block(), at };
    if (this.eat(';')) return { k: 'many', body: [], at };
    if (this.is('@')) { while (this.is('@')) this.decorator(); return this.statement(); }
    if (t === 'id' && !this.tok.escaped) {
      if (v === 'var' || v === 'const' || (v === 'let' && !this.peek('=') && !this.peek('.'))) {
        if (v === 'const' && this.typed && this.peek('enum')) this.next();
        else { const node = this.lets(); this.end(); return node; }
      }
      if (v === 'function' || (v === 'async' && this.peek('function'))) { const fn = this.fn(); return { k: 'def', name: fn.name, e: fn, at }; }
      if (v === 'class') { const e = this.classOf(); return { k: 'def', name: e.name, e, at }; }
      if (this.eat('if')) {
        const test = this.condition();
        const a = [this.statement()];
        return { k: 'if', t: test, a, b: this.eat('else') ? [this.statement()] : [], at };
      }
      if (this.eat('while')) return { k: 'while', t: this.condition(), body: [this.statement()], at };
      if (this.eat('do')) {
        const body = [this.statement()];
        this.need('while');
        const test = this.condition();
        this.eat(';');
        return { k: 'while', t: test, body, at };
      }
      if (this.eat('for')) return this.loop(at);
      if (this.eat('return')) {
        const e = this.tok.nl || this.is(';', '}') || this.tok.t === 'end' ? null : this.expression();
        this.end();
        return { k: 'return', e, at };
      }
      if (this.eat('throw')) { const e = this.expression(); this.end(); return { k: 'throw', e, at }; }
      if (this.eat('break', 'continue')) { if (this.tok.t === 'id' && !this.tok.nl) this.next(); this.end(); return { k: 'jump', at }; }
      if (this.eat('try')) {
        const node = { k: 'try', a: this.block(), handlers: [], c: [], at };
        if (this.eat('catch')) {
          let to = null;
          if (this.eat('(')) { to = this.target(); this.hint(); this.need(')'); }
          node.handlers.push({ to, body: this.block() });
        }
        if (this.eat('finally')) node.c = this.block();
        return node;
      }
      if (this.eat('switch')) {
        const node = { k: 'switch', e: this.condition(), cases: [], at };
        this.need('{');
        while (!this.eat('}')) {
          const test = this.eat('default') ? null : (this.need('case'), this.expression());
          this.need(':');
          const body = [];
          while (!this.is('case', 'default', '}')) body.push(this.statement());
          node.cases.push({ t: test, body });
        }
        return node;
      }
      if (v === 'import' && !this.peek('(') && !this.peek('.')) return this.brings(at);
      if (this.eat('export')) return this.gives(at);
      if (v === 'debugger') { this.next(); this.end(); return { k: 'many', body: [], at }; }
      if (this.typed) {
        const over = this.attempt(() => {
          if (this.eat('type')) {
            this.name();
            if (this.is('<')) this.angles();
            this.need('=');
            this.type();
            this.end();
            return true;
          }
          this.eat('declare');
          if (this.is('interface', 'global', 'module', 'namespace') || (this.text.startsWith('declare', at) && this.is('const', 'let', 'var', 'function', 'class'))) {
            this.next();
            while (!this.is('{', ';') && this.tok.t !== 'end') this.next();
            if (this.is('{')) this.skip(); else this.next();
            return true;
          }
          return false;
        });
        if (over) return { k: 'many', body: [], at };
        if (this.eat('abstract')) return this.statement();
        if (this.is('enum')) this.fail('an enum');
      }
      if (this.peek(':')) { this.next(); this.next(); return this.statement(); }
    }
    const e = this.expression();
    this.end();
    return { k: 'expr', e, at };
  }
  loop(at) {
    this.eat('await');
    this.need('(');
    let init = null;
    this.noIn = true;
    if (this.is('var', 'let', 'const')) {
      const each = this.attempt(() => {
        const kind = this.name();
        const to = this.target();
        this.hint();
        return this.is('of', 'in') && { kind, to };
      });
      if (each) return this.each(each, at);
      init = this.lets();
    } else if (!this.is(';')) {
      const to = this.expression();
      if (this.is('of', 'in')) return this.each({ to }, at);
      init = { k: 'expr', e: to, at };
    }
    this.noIn = false;
    this.need(';');
    const test = this.is(';') ? null : this.expression();
    this.need(';');
    const step = this.is(')') ? null : this.expression();
    this.need(')');
    return { k: 'for', init, t: test, step, body: [this.statement()], at };
  }
  each(node, at) {
    this.noIn = false;
    const keys = this.is('in');
    this.next();
    const e = this.expression();
    this.need(')');
    return { k: 'each', ...node, keys, e, body: [this.statement()], at };
  }
  source() {
    const { t, v } = this.tok;
    if (t !== 'str') this.fail();
    this.next();
    if (this.eat('with', 'assert')) this.skip();
    this.end();
    return v;
  }
  /** `{ a as b, c }`: pairs of the name outside and the name inside. */
  names() {
    const names = [];
    this.need('{');
    while (!this.is('}')) {
      if (this.typed && this.is('type') && !this.peek(',') && !this.peek('}') && !this.peek('as')) this.next();
      const first = this.tok.v;
      this.next();
      let second = first;
      if (this.eat('as')) { second = this.tok.v; this.next(); }
      names.push([first, second]);
      if (!this.eat(',')) break;
    }
    this.need('}');
    return names;
  }
  brings(at) {
    this.need('import');
    if (this.tok.t === 'str') return { k: 'import', from: this.source(), names: [], at };
    const nothing = this.typed && this.is('type') && !this.peek('from') && !this.peek(',');
    if (nothing) this.next();
    const names = [];
    do {
      if (this.eat('*')) { this.need('as'); names.push(['*', this.name()]); } else if (this.is('{')) names.push(...this.names());
      else names.push(['default', this.name()]);
    } while (this.eat(','));
    if (this.typed && this.is('=')) this.fail();
    this.need('from');
    const from = this.source();
    return nothing ? { k: 'many', body: [], at } : { k: 'import', from, names, at };
  }
  gives(at) {
    if (this.eat('default')) {
      if (this.is('function', 'class') || (this.is('async') && this.peek('function')) || (this.is('abstract') && this.eat('abstract'))) {
        const e = this.primary();
        return { k: 'export', def: e.name ? { k: 'def', name: e.name, e, at } : null, e: e.name ? { k: 'name', v: e.name, at } : e, at };
      }
      const e = this.assign();
      this.end();
      return { k: 'export', e, at };
    }
    if (this.eat('*')) {
      const as = this.eat('as') ? this.name() : null;
      this.need('from');
      return { k: 'export', from: this.source(), all: true, as, at };
    }
    if (this.typed && this.is('type') && (this.peek('{') || this.peek('*'))) {
      this.next();
      if (!this.eat('*')) this.names(); else if (this.eat('as')) this.name();
      if (this.eat('from')) this.source(); else this.end();
      return { k: 'many', body: [], at };
    }
    if (this.is('{')) {
      const names = this.names();
      const from = this.eat('from') ? this.source() : (this.end(), null);
      return { k: 'export', names, from, at };
    }
    return { k: 'export', def: this.statement(), at };
  }
}

// Python -------------------------------------------------------------------------------------------------------------

const PY_RANKS = Object.fromEntries(['or', 'and', '', 'in|not in|is|<|>|<=|>=|==|!=', '|', '^', '&', '<<|>>', '+|-', '*|/|//|%|@', '**'].flatMap((ops, rank) => (ops === '|' ? ['|'] : ops.split('|')).map((op) => [op, rank])));
const PY_SETS = own('+= -= *= /= //= %= @= **= <<= >>= &= |= ^=');
const PY_SIGN = /\*\*=|\/\/=|<<=|>>=|\.\.\.|->|:=|\*\*|\/\/|<<|>>|<=|>=|==|!=|\+=|-=|\*=|\/=|%=|@=|&=|\|=|\^=|[()[\]{},:.;@=+\-*/|&<>%~^!]/uy;
const PY_WORDS = own('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield');

class Python extends Reader {
  constructor(text, until) {
    super(text.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n'), until);
    const cookie = /^(?:#[^\n]*\n)?[ \t\f]*#[^\n]*?coding[:=][ \t]*([-\w.]+)/u.exec(this.text)?.[1];
    if (cookie && !/^(?:utf-?8|latin-?1|iso-8859-1|ascii)$/iu.test(cookie)) this.fail('another text encoding');
    this.tokens = this.lex(0).tokens;
    this.pos = 0;
    this.next();
  }
  next() {
    this.tick();
    this.tok = this.tokens[Math.min(this.pos, this.tokens.length - 1)];
    this.pos += 1;
  }
  /** The tokens from a place on; `inner` is the part of an f-text between its braces, which ends at `}`, `!` or `:`. */
  lex(from, inner = false) {
    const { text } = this;
    const tokens = [];
    const indents = [0];
    let depth = 0;
    let at = from;
    let fresh = !inner; // at the start of a line
    const push = (t, v, start, more) => tokens.push({ t, v, at: start, ...more });
    for (;;) {
      if (fresh) {
        const [line, blank] = /[ \t\f]*(#[^\n]*)?/uy[Symbol.match](text.slice(at, at + 20000)) ?? [''];
        const end = at + line.length;
        if (blank !== undefined) this.gap(end - blank.length, end);
        if (blank !== undefined || text[end] === '\n' || end >= text.length) {
          at = end + 1;
          if (end >= text.length) break;
          continue;
        }
        let width = 0;
        for (const c of line) width = c === '\t' ? (Math.floor(width / 8) + 1) * 8 : c === '\f' ? 0 : width + 1;
        if (width > indents.at(-1)) { indents.push(width); push('in', 'an indent', at); }
        while (width < indents.at(-1)) { indents.pop(); push('out', 'a dedent', at); }
        if (width !== indents.at(-1)) this.fail('the indents do not match');
        at = end;
        fresh = false;
      }
      const c = text[at];
      if (c === undefined) break;
      if (/[ \t\f]/u.test(c)) { at += 1; continue; }
      if (c === '\\' && text[at + 1] === '\n') { at += 2; continue; }
      if (c === '#') { const start = at; while (at < text.length && text[at] !== '\n') at += 1; this.gap(start, at); continue; }
      if (c === '\n') {
        at += 1;
        if (depth === 0 && !inner) { push('nl', 'the line', at); fresh = true; }
        continue;
      }
      const string = /([a-zA-Z]{0,2})('''|"""|'|")/uy[Symbol.match](text.slice(at, at + 8));
      if (string && /^(?:[rbuft]|[rR][bBfFtT]|[bBfFtT][rR])?$/iu.test(string[1])) {
        const [token, end] = this.string(at, string[1].toLowerCase(), string[2]);
        tokens.push(token);
        at = end;
        continue;
      }
      const find = (pattern) => { pattern.lastIndex = at; return pattern.exec(text)?.[0]; };
      let raw = find(/[\p{ID_Start}_][\p{ID_Continue}]*/uy);
      if (raw) push('id', raw.normalize('NFKC'), at);
      else if ((raw = find(/0[xXbBoO][\da-fA-F_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?[jJ]?/uy))) push('num', Number(raw.replace(/_|j$/giu, '')), at);
      else {
        raw = find(PY_SIGN);
        if (!raw) this.fail(`"${c}" was not expected`);
        if (inner && depth === 0 && (/^(?:\}|:=?|!)$/u.test(raw) || (raw === '=' && /^=\s*[}!:]/u.test(text.slice(at, at + 9))))) return { tokens: [...tokens, { t: 'end', v: 'the end', at }], at };
        if ('([{'.includes(raw)) depth += 1;
        if (')]}'.includes(raw)) depth -= 1;
        push('p', raw, at);
      }
      at += raw.length;
    }
    if (inner) this.fail('an f-text is not closed');
    push('nl', 'the line', at);
    for (const _ of indents.slice(1)) push('out', 'a dedent', at);
    push('end', 'the end', at);
    return { tokens, at };
  }
  string(start, prefix, quote) {
    const { text } = this;
    const raw = prefix.includes('r');
    const formatted = /[ft]/u.test(prefix);
    const parts = [];
    let part = '';
    let at = start + prefix.length + quote.length;
    const flush = () => { parts.push(raw ? part : unescape(part, true)); part = ''; };
    for (;;) {
      const c = text[at];
      if (c === undefined || (c === '\n' && quote.length === 1)) this.fail('a text is not closed');
      if (text.startsWith(quote, at)) break;
      if (c === '\\') { part += text.slice(at, at + 2); at += 2; } else if (formatted && (c === '{' || c === '}')) {
        if (text[at + 1] === c) { part += c; at += 2; continue; }
        if (c === '}') this.fail();
        flush();
        const [node, end] = this.braces(at + 1);
        parts.push(node);
        at = end;
      } else { part += c; at += 1; }
    }
    flush();
    return [{ t: 'str', v: parts.length === 1 ? parts[0] : '', parts, at: start }, at + quote.length];
  }
  /** One `{value!r:format}` of an f-text: [node, where it ends]. */
  braces(from) {
    const { tokens, at: stop } = this.nest(() => this.lex(from, true));
    const outer = [this.tokens, this.pos, this.tok];
    Object.assign(this, { tokens, pos: 0 });
    this.next();
    let node = this.list();
    if (this.tok.t !== 'end') this.fail();
    [this.tokens, this.pos, this.tok] = outer;
    let at = stop;
    const { text } = this;
    if (text[at] === '=') at += 1 + /^\s*/u.exec(text.slice(at + 1, at + 9))[0].length;
    if (text[at] === '!') { node = { k: 'shown', e: node, at }; at += 2; while (text[at] === ' ') at += 1; }
    if (text[at] === ':') {
      const format = [];
      at += 1;
      while (text[at] !== '}') {
        if (text[at] === undefined) this.fail('an f-text is not closed');
        if (text[at] === '{') { const [more, end] = this.braces(at + 1); format.push(more); at = end; } else { format.push(text[at]); at += 1; }
      }
      node = { k: 'shown', format, e: node, at };
    }
    if (text[at] !== '}') this.fail();
    return [node, at + 1];
  }

  operator() {
    const { v, t } = this.tok;
    if (t === 'id' && v === 'not' && this.tokens[this.pos]?.v === 'in') return ['not in', 3];
    if ((t !== 'p' && !this.is('and', 'or', 'in', 'is')) || (v === 'in' && this.noIn)) return [];
    return [Object.hasOwn(PY_RANKS, v) && v, PY_RANKS[v]];
  }
  /** Values with commas between them are a list without its brackets. */
  list(ends = []) {
    const { at } = this.tok;
    const first = this.item();
    if (!this.is(',')) return first;
    const a = [first];
    while (this.eat(',')) {
      if (['nl', 'end'].includes(this.tok.t) || this.is('=', ')', ']', '}', ':', ';', ...ends)) break;
      a.push(this.item());
    }
    return { k: 'list', a, at };
  }
  item() {
    const { at } = this.tok;
    if (this.eat('*')) return { k: 'spread', e: this.binary(3), at };
    return this.value();
  }
  value() {
    return this.nest(() => {
      const { at } = this.tok;
      if (this.eat('lambda')) {
        const params = this.params(':');
        this.need(':');
        return { k: 'fn', arrow: true, params, e: this.value(), at };
      }
      if (this.eat('yield')) {
        const all = this.eat('from');
        return { k: 'yield', all, e: ['nl', 'end'].includes(this.tok.t) || this.is(')', ']', '=') ? null : this.list(), at };
      }
      const node = this.binary();
      if (this.eat(':=')) return { k: 'set', to: node, op: '', e: this.value(), at };
      if (!this.is('if') || this.noIf) return node;
      this.next();
      const t = this.binary();
      this.need('else');
      return { k: 'cond', t, a: node, b: this.value(), at };
    });
  }
  unary() {
    const { at, v } = this.tok;
    if (this.eat('not')) return { k: 'un', op: '!', e: this.binary(3), at };
    if (this.eat('-', '+', '~')) return { k: 'un', op: v, e: this.nest(() => this.unary()), at };
    this.eat('await');
    let node = this.primary();
    for (;;) {
      const start = this.tok.at;
      if (this.eat('.')) node = { k: 'get', o: node, p: { k: 'text', v: this.name(), at: start }, at: start };
      else if (this.is('(')) node = this.call(node, start);
      else if (this.eat('[')) {
        const p = this.free(() => this.subscript());
        this.need(']');
        node = { k: 'get', made: true, o: node, p, at: start };
      } else return node;
    }
  }
  /** Inside brackets `in` and `if` have their usual meaning again. */
  free(read) {
    const { noIn, noIf } = this;
    this.noIn = this.noIf = false;
    const node = read();
    Object.assign(this, { noIn, noIf });
    return node;
  }
  subscript() {
    const { at } = this.tok;
    const one = () => {
      const parts = [this.is(':', ']') ? null : this.item()];
      while (this.eat(':')) parts.push(this.is(':', ']', ',') ? null : this.value());
      return parts.length > 1 ? { k: 'slice', a: parts, at } : parts[0];
    };
    const a = [one()];
    while (this.eat(',')) if (!this.is(']')) a.push(one());
    return a.length > 1 ? { k: 'list', a, at } : a[0];
  }
  call(f, at) {
    return this.free(() => {
      this.need('(');
      const node = { k: 'call', f, a: [], kw: [], at };
      while (!this.is(')')) {
        const start = this.tok.at;
        if (this.eat('**')) node.kw.push([null, this.value()]);
        else if (this.eat('*')) node.a.push({ k: 'spread', e: this.value(), at: start });
        else if (this.tok.t === 'id' && this.tokens[this.pos]?.t === 'p' && this.tokens[this.pos].v === '=') {
          const name = this.name();
          this.next();
          node.kw.push([name, this.value()]);
        } else {
          const e = this.value();
          node.a.push(this.is('for', 'async') ? this.comprehension('list', e, null, start) : e);
        }
        if (!this.eat(',')) break;
      }
      this.need(')');
      return node;
    });
  }
  comprehension(kind, e, v, at) {
    const loops = [];
    while (this.is('for', 'async')) {
      this.eat('async');
      this.need('for');
      this.noIn = true;
      const to = this.list(['in']);
      this.noIn = false;
      this.need('in');
      this.noIf = true;
      const from = this.binary();
      const ifs = [];
      while (this.eat('if')) ifs.push(this.value());
      this.noIf = false;
      loops.push({ to, e: from, ifs });
    }
    return { k: 'comp', kind, e, v, loops, at };
  }
  primary() {
    const { t, v, at } = this.tok;
    if (t === 'num') { this.next(); return { k: 'const', v, at }; }
    if (t === 'str') {
      const parts = [];
      while (this.tok.t === 'str') { parts.push(...this.tok.parts); this.next(); }
      return parts.every((part) => typeof part === 'string') ? { k: 'text', v: parts.join(''), at } : { k: 'join', parts, at };
    }
    if (t === 'p' && '([{'.includes(v)) {
      this.next();
      return this.free(() => {
        const node = this.brackets(v, at);
        this.need({ '(': ')', '[': ']', '{': '}' }[v]);
        return node;
      });
    }
    if (this.eat('...')) return { k: 'const', at };
    if (t !== 'id') this.fail();
    this.next();
    if (['True', 'False', 'None'].includes(v)) return { k: 'const', v: { True: true, False: false, None: null }[v], at };
    if (PY_WORDS.has(v)) this.fail();
    return { k: 'name', v, at };
  }
  brackets(open, at) {
    if (open !== '{') {
      if (this.is(')', ']')) return { k: 'list', a: [], at };
      const e = this.is('yield') ? this.value() : this.item();
      if (this.is('for', 'async')) return this.comprehension('list', e, null, at);
      if (open === '(' && !this.is(',')) return e;
      const a = [e];
      while (this.eat(',')) if (!this.is(')', ']')) a.push(this.item());
      return { k: 'list', a, at };
    }
    const a = [];
    let dict = true;
    while (!this.is('}')) {
      if (this.eat('**')) a.push([null, this.value()]);
      else {
        const key = this.item();
        if (this.eat(':')) {
          const e = this.value();
          if (this.is('for', 'async')) return this.comprehension('dict', key, e, at);
          a.push([key, e]);
        } else {
          if (this.is('for', 'async')) return this.comprehension('list', key, null, at);
          dict = false;
          a.push(key);
        }
      }
      if (!this.eat(',')) break;
    }
    return { k: dict ? 'dict' : 'list', a, at };
  }
  params(end) {
    const params = [];
    let named = false;
    while (!this.is(end)) {
      if (this.eat('/')) { this.eat(','); continue; }
      const both = this.eat('**');
      const rest = !both && this.eat('*');
      if (rest && this.eat(',')) { named = true; continue; }
      const to = { k: 'name', at: this.tok.at, v: this.name() };
      if (end === ')' && this.eat(':')) this.item();
      params.push({ to, rest, both, named, d: this.eat('=') ? this.value() : null });
      named ||= rest;
      if (!this.eat(',')) break;
    }
    return params;
  }

  program() {
    const body = [];
    while (this.tok.t !== 'end') body.push(...this.statements());
    return body;
  }
  /** What stands after a colon: the rest of the line, or an indented block. */
  suite() {
    this.need(':');
    if (this.tok.t !== 'nl') return this.simple();
    this.next();
    if (this.tok.t !== 'in') this.fail('a block is missing');
    this.next();
    const body = [];
    while (this.tok.t !== 'out') body.push(...this.statements());
    this.next();
    return body;
  }
  statements() {
    if (this.tok.t === 'nl') { this.next(); return []; }
    return this.nest(() => this.compound() ?? this.simple());
  }
  compound() {
    const { at } = this.tok;
    if (this.is('@')) {
      const wraps = [];
      while (this.eat('@')) { wraps.push(this.value()); this.next(); }
      const [node] = this.compound() ?? this.fail();
      node.wraps = wraps;
      node.e.fixed = wraps.some(({ v }) => v === 'staticmethod');
      node.e.fixture = wraps.some((one) => [one, one.f].some((way) => way?.v === 'fixture' || way?.p?.v === 'fixture'));
      node.e.ofClass = wraps.some(({ v }) => v === 'classmethod');
      node.e.lazy = wraps.some(({ v, p }) => v === 'property' || p?.v === 'cached_property' || v === 'cached_property');
      return [node];
    }
    if (this.is('async')) this.next();
    if (this.eat('def')) {
      const fn = { k: 'fn', name: this.name(), at };
      if (this.eat('[')) { while (!this.eat(']')) this.next(); }
      this.need('(');
      fn.params = this.params(')');
      this.need(')');
      if (this.eat('->')) this.value();
      fn.body = this.suite();
      return [{ k: 'def', name: fn.name, e: fn, at }];
    }
    if (this.eat('class')) {
      const node = { k: 'class', name: this.name(), at, a: [] };
      if (this.eat('[')) { while (!this.eat(']')) this.next(); }
      if (this.is('(')) node.base = this.call(null, at).a[0];
      node.body = this.suite();
      return [{ k: 'def', name: node.name, e: node, at }];
    }
    if (this.eat('if')) return [this.branch(at)];
    if (this.eat('while')) return [{ k: 'while', t: this.value(), body: this.suite(), at }, ...this.otherwise()];
    if (this.eat('for')) {
      this.noIn = true;
      const to = this.list(['in']);
      this.noIn = false;
      this.need('in');
      return [{ k: 'each', to, e: this.list(), body: this.suite(), at }, ...this.otherwise()];
    }
    if (this.eat('try')) {
      const node = { k: 'try', a: this.suite(), handlers: [], c: [], at };
      while (this.eat('except')) {
        this.eat('*');
        if (!this.is(':')) this.list(['as']);
        const to = this.eat('as') ? { k: 'name', at: this.tok.at, v: this.name() } : null;
        node.handlers.push({ to, body: this.suite() });
      }
      node.a.push(...this.otherwise());
      if (this.eat('finally')) node.c = this.suite();
      return [node];
    }
    if (this.eat('with')) {
      const items = (end) => {
        const all = [];
        do {
          if (this.is(end)) break;
          all.push({ e: this.value(), to: this.eat('as') ? this.binary(4) : null });
        } while (this.eat(','));
        this.need(end);
        return all;
      };
      const all = (this.is('(') && this.attempt(() => { this.next(); const inner = items(')'); return this.is(':') && inner; })) || items(':');
      if (this.is(':')) return [{ k: 'with', items: all, body: this.suite(), at }];
      this.pos -= 2; // back to the colon
      this.next();
      return [{ k: 'with', items: all, body: this.suite(), at }];
    }
    if (this.is('match')) {
      return this.attempt(() => {
        this.next();
        const node = { k: 'switch', e: this.list(), cases: [], at };
        this.need(':');
        if (this.tok.t !== 'nl') return null;
        this.next();
        this.next();
        while (this.eat('case')) {
          const names = [];
          let depth = 0;
          while (depth > 0 || !this.is(':')) {
            if (this.tok.t === 'nl' || this.tok.t === 'end') this.fail();
            if (this.is('(', '[', '{')) depth += 1;
            if (this.is(')', ']', '}')) depth -= 1;
            if (this.tok.t === 'id' && !PY_WORDS.has(this.tok.v)) names.push(this.tok.v);
            this.next();
          }
          node.cases.push({ names, body: [...this.suite(), { k: 'jump' }] });
        }
        this.next();
        return [node];
      });
    }
    return null;
  }
  branch(at) {
    const t = this.value();
    const a = this.suite();
    const start = this.tok.at;
    return { k: 'if', t, a, b: this.eat('elif') ? [this.branch(start)] : this.otherwise(), at };
  }
  otherwise() { return this.eat('else') ? this.suite() : []; }
  simple() {
    const body = [];
    for (;;) {
      body.push(...this.small());
      if (this.eat(';')) {
        if (this.tok.t !== 'nl') continue;
      }
      if (this.tok.t !== 'nl') this.fail();
      this.next();
      return body;
    }
  }
  small() {
    const { at } = this.tok;
    const done = () => this.tok.t === 'nl' || this.is(';');
    if (this.eat('pass')) return [];
    if (this.eat('break', 'continue')) return [{ k: 'jump', at }];
    if (this.eat('return')) return [{ k: 'return', e: done() ? null : this.list(), at }];
    if (this.eat('raise')) {
      const e = done() ? null : this.value();
      if (this.eat('from')) this.value();
      return [{ k: 'throw', e, at }];
    }
    if (this.is('type') && this.tokens[this.pos].t === 'id' && !PY_WORDS.has(this.tokens[this.pos].v)) { // a name for a type
      while (!done()) this.next();
      return [];
    }
    if (this.is('global', 'nonlocal')) {
      const kind = this.name();
      const names = [];
      do names.push(this.name()); while (this.eat(','));
      return [{ k: 'outer', kind, names, at }];
    }
    if (this.eat('del')) { this.list(); return []; }
    if (this.eat('assert')) return [{ k: 'expr', e: this.list(), at }];
    const dotted = () => { let name = this.name(); while (this.eat('.')) name += `.${this.name()}`; return name; };
    if (this.eat('import')) {
      const all = [];
      do {
        const from = dotted();
        const as = this.eat('as') ? this.name() : null;
        all.push({ k: 'import', from, whole: true, names: [['*', as ?? from.split('.')[0]]], as, at });
      } while (this.eat(','));
      return all;
    }
    if (this.eat('from')) {
      let from = '';
      while (this.is('.', '...')) { from += this.tok.v; this.next(); }
      if (!this.is('import')) from += dotted();
      this.need('import');
      if (this.eat('*')) return [{ k: 'import', from, names: [['*', '*']], at }];
      const names = [];
      const round = this.eat('(');
      do {
        if (this.is(')')) break;
        const name = this.name();
        names.push([name, this.eat('as') ? this.name() : name]);
      } while (this.eat(','));
      if (round) this.need(')');
      return [{ k: 'import', from, names, at }];
    }
    let node = this.list();
    if (this.eat(':')) {
      this.value();
      return this.eat('=') ? [{ k: 'expr', e: { k: 'set', to: node, op: '', e: this.list(), at }, at }] : [];
    }
    if (this.tok.t === 'p' && PY_SETS.has(this.tok.v)) {
      const op = this.tok.v.slice(0, -1);
      this.next();
      return [{ k: 'expr', e: { k: 'set', to: node, op, e: this.list(), at }, at }];
    }
    const targets = [];
    while (this.eat('=')) { targets.push(node); node = this.list(); }
    for (const to of targets) node = { k: 'set', to, op: '', e: node, at };
    return [{ k: 'expr', e: node, at }];
  }
}

const reader = (text, kind, until) => (kind === 'python' ? new Python(text, until) : new Script(text, until, kind === 'typed'));
/** The statements of a script. It throws on one it cannot read, or not before the time `until`. */
export const parse = (text, kind, until = Infinity) => reader(text, kind, until).program();
/** The script without its comments. It throws like `parse`: only a script read to its end says for sure what a comment is. */
export function uncommented(text, kind, until = Infinity) {
  const script = reader(text, kind, until);
  script.program();
  let from = 0;
  let said = '';
  for (const [start, end] of script.gaps) { said += `${text.slice(from, start)}\n`; from = end; }
  return said + text.slice(from);
}
