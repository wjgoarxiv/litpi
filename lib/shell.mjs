// Splits a shell command line into the simple commands it would run. It runs nothing and expands nothing: a word that
// the shell would still change is marked `dynamic`. It throws on text it cannot follow, and the guard then holds it.

const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'fi', 'while', 'until', 'do', 'done', '{', '}', '!', 'time', 'esac']);

/**
 * Answers [{ words: [{ text, dynamic }], redirects: [{ op, target }], input, piped, or, inner }], nested commands included.
 * `or` marks a command right after `||`, which may not run.
 * `inner` lists the shells a command runs in, one mark for each `(...)` or `$(...)` around it: a `cd` ends with its shell.
 * `link` is the sign before a command, `blocks` the loops, conditions and `{ }` it stands in, `out` says that a pipe takes
 * what it prints, and `apart` that it runs beside the rest because of a `&`.
 * A word keeps its variables in `holes`, and `odd` when something else in it changes too.
 */
export function readCommands(source, depth = 0) {
  if (depth > 8) throw new Error('commands are nested too deeply');
  const commands = [];
  const waiting = []; // here-documents whose text starts on the next line
  let at = 0;
  const shells = []; // the open `(`
  const blocks = [];
  let command = { words: [], redirects: [], input: null, piped: false, inner: [], link: '', blocks: [] };
  let word = null;
  let redirect = null;
  let pattern = false; // inside the `a|b)` of a case arm, which runs nothing

  const nested = (text) => {
    const around = [...shells, {}];
    commands.push(...readCommands(text, depth + 1).map((one) => ({ ...one, inner: [...around, ...one.inner] })));
  };
  const add = (text, dynamic = false, name = null, quoted = false) => {
    word ??= { text: '', dynamic: false, quoted: false, holes: [] };
    if (name) word.holes.push({ at: word.text.length, length: text.length, name, quoted });
    else word.odd ||= dynamic;
    word.text += text;
    word.dynamic ||= dynamic;
  };
  const endWord = () => {
    if (!word) return;
    if (redirect === '<<' || redirect === '<<-') waiting.push({ command, end: word.text, strip: redirect === '<<-', quoted: word.quoted });
    else if (redirect === '<<<') command.input = word.text;
    else if (redirect) command.redirects.push({ op: redirect, target: word });
    else command.words.push(word);
    word = null;
    redirect = null;
    const { words } = command;
    const is = (one, text) => one?.text === text && !one.quoted;
    if (pattern) {
      if (words.length === 1 && is(words[0], 'esac')) pattern = false;
    } else if (is(words.at(-1), 'in') && is(words.at(-3), 'case') && words.slice(0, -3).every((one) => !one.quoted && KEYWORDS.has(one.text))) {
      pattern = true;
      blocks.push({ kind: 'case' });
      command.words = [];
    }
  };
  const endCommand = (link, piped = false) => {
    endWord();
    if (redirect) throw new Error('a redirect has no target');
    if (link === '\n' && command.words.length === 0 && command.redirects.length === 0) return; // after `|` or `&&` the line goes on
    if (command.words[0]?.text === 'function' && !command.words[0].quoted && command.words[2]?.text === '{') command.words.splice(0, 2); // what follows is its first command
    while (command.words.length > 0 && !command.words[0].quoted && KEYWORDS.has(command.words[0].text)) {
      const { text } = command.words.shift();
      if (['if', 'while', 'until', '{'].includes(text)) blocks.push({ kind: text });
      if (['fi', 'done', 'esac', '}'].includes(text)) blocks.pop();
    }
    command.blocks = [...blocks];
    command.out = piped;
    if (command.words.length > 0 || command.redirects.length > 0) commands.push(command);
    if (['for', 'select'].includes(command.words[0]?.text) && !command.words[0].quoted) blocks.push(command.opens = { kind: 'for' });
    if (link === '&') for (let i = commands.length - 1; i >= 0; i -= 1) {
      commands[i].apart = true;
      if (!['&&', '||', '|'].includes(commands[i].link)) break;
    }
    command = { words: [], redirects: [], input: null, piped: piped || shells.some((shell) => shell.piped), or: link === '||', inner: [...shells], link, blocks: [] };
  };
  /** The text up to the bracket that closes the one before `from`. */
  const upTo = (from, open, close, text = source) => {
    let level = 1;
    let quoted = false; // inside double quotes only `$(` still counts
    for (let i = from; i < text.length; i += 1) {
      const c = text[i];
      if (c === '\\') i += 1;
      else if (c === '"') quoted = !quoted;
      else if (quoted) {
        if (text.startsWith('$(', i)) i = upTo(i + 2, '(', ')', text);
      } else if (c === "'") {
        i = text.indexOf("'", i + 1);
        if (i < 0) break;
      } else if (c === open) level += 1;
      else if (c === close) {
        level -= 1;
        if (level === 0) return i;
      }
    }
    throw new Error(`"${open}" is not closed`);
  };
  /** The commands in a text whose `$(...)` and backticks the shell runs before it uses the text. */
  const inText = (text) => {
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] === '\\') i += 1;
      else if (text[i] === '`') {
        const end = text.indexOf('`', i + 1);
        if (end < 0) throw new Error('a backtick is not closed');
        nested(text.slice(i + 1, end));
        i = end;
      } else if (text.startsWith('$(', i)) {
        const end = upTo(i + 2, '(', ')', text);
        if (text[i + 2] === '(') inText(text.slice(i + 3, end));
        else nested(text.slice(i + 2, end));
        i = end;
      }
    }
  };
  /** `$...` and backticks, inside or outside double quotes. */
  const expansion = (quoted = false) => {
    if (source[at] === '`') {
      const end = source.indexOf('`', at + 1);
      if (end < 0) throw new Error('a backtick is not closed');
      nested(source.slice(at + 1, end));
      add('$()', true);
      at = end + 1;
      return;
    }
    const next = source[at + 1];
    if (next === '(') {
      const arithmetic = source[at + 2] === '(';
      const end = upTo(at + 2, '(', ')');
      if (arithmetic) inText(source.slice(at + 3, end));
      else nested(source.slice(at + 2, end));
      add('$()', true);
      at = end + 1;
    } else if (next === '{') {
      const end = upTo(at + 2, '{', '}');
      const inside = source.slice(at + 2, end);
      if (/[`(]/u.test(inside)) throw new Error('an expansion holds a command');
      add(`\${${inside}}`, true, /^\w+$/u.test(inside) ? inside : null, quoted);
      at = end + 1;
    } else {
      const name = /^\$(?:\w+|[?$!#@*-])/u.exec(source.slice(at, at + 200))?.[0];
      add(name ?? '$', Boolean(name), /^\$\w/u.test(name ?? '') ? name.slice(1) : null, quoted);
      at += (name ?? '$').length;
    }
  };

  while (at < source.length) {
    const c = source[at];
    const two = source.slice(at, at + 2);
    if (c === '\\') {
      if (source[at + 1] !== '\n') add(source[at + 1] ?? '');
      at += 2;
    } else if (c === "'") {
      const end = source.indexOf("'", at + 1);
      if (end < 0) throw new Error('a quote is not closed');
      add(source.slice(at + 1, end));
      word.quoted = true;
      at = end + 1;
    } else if (c === '"') {
      add('');
      word.quoted = true;
      at += 1;
      while (source[at] !== '"') {
        if (at >= source.length) throw new Error('a quote is not closed');
        if (source[at] === '\\') {
          const next = source[at + 1] ?? '';
          if (next !== '\n') add('$`"\\'.includes(next) ? next : `\\${next}`);
          at += 2;
        } else if (source[at] === '$' || source[at] === '`') expansion(true);
        else {
          add(source[at]);
          at += 1;
        }
      }
      at += 1;
    } else if (two === "$'") {
      add('', true);
      const end = source.indexOf("'", at + 2);
      if (end < 0) throw new Error('a quote is not closed');
      at = end + 1;
    } else if (c === '$' || c === '`') expansion();
    else if (c === '#' && !word) {
      const end = source.indexOf('\n', at);
      at = end < 0 ? source.length : end;
    } else if (c === '\n') {
      endCommand('\n');
      at += 1;
      for (const { command: owner, end, strip, quoted } of waiting.splice(0)) {
        const lines = [];
        for (;;) {
          if (at >= source.length) throw new Error('a here-document is not closed');
          const stop = source.indexOf('\n', at);
          const raw = source.slice(at, stop < 0 ? source.length : stop);
          at = stop < 0 ? source.length : stop + 1;
          const line = strip ? raw.replace(/^\t+/u, '') : raw;
          if (line === end) break;
          lines.push(line);
        }
        owner.input = lines.join('\n');
        if (!quoted) inText(owner.input);
      }
    } else if (/\s/u.test(c)) {
      endWord();
      at += 1;
    } else if (pattern && '()|;'.includes(c)) {
      endWord();
      if (c === ')') pattern = false;
      if (!pattern) command.words = [];
      at += 1;
    } else if (c === '(' && word && !word.quoted && /^\w+\+?=$/u.test(word.text)) {
      const end = upTo(at + 1, '(', ')'); // a list of words, not commands
      inText(source.slice(at + 1, end));
      add('', true);
      at = end + 1;
    } else if (c === '(' && word && !word.quoted && /[*?\]]/u.test(word.text)) {
      throw new Error('a pattern has brackets');
    } else if (two === '<(' || two === '>(') {
      const end = upTo(at + 2, '(', ')');
      nested(source.slice(at + 2, end));
      add('', true);
      at = end + 1;
    } else if (c === '<' || c === '>' || two === '&>') {
      if (word && /^\d+$/u.test(word.text) && !word.quoted) word = null; // the number of a stream
      endWord();
      const op = /^(?:<<<|<<-|<<|<&|<>|<|&>>|&>|>>|>&|>\||>)/u.exec(source.slice(at, at + 3))[0];
      at += op.length;
      const stream = /^(?:\d+|-)(?=[\s;|&)]|$)/u.exec(source.slice(at, at + 12))?.[0];
      if ((op === '>&' || op === '<&') && stream) at += stream.length; // `2>&1` names a stream, not a file
      else redirect = op;
    } else if (two === '&&' || two === '||' || two === ';;') {
      endCommand(two);
      pattern = two === ';;';
      at += 2;
    } else if (c === '|') {
      endCommand('|', true);
      at += two === '|&' ? 2 : 1;
    } else if (c === ';' || c === '&' || c === '(' || c === ')') {
      // In `a | (b; c)` every command inside the brackets reads what `a` prints.
      if (c === '(') shells.push({ piped: !word && command.words.length === 0 && command.piped });
      if (c === ')') shells.pop();
      endCommand(c);
      at += 1;
    } else {
      add(c, c === '*' || c === '?');
      at += 1;
    }
  }
  endCommand(';');
  if (waiting.length > 0) throw new Error('a here-document is not closed');
  return commands;
}
