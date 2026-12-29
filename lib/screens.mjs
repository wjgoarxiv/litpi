// The installer's screens for a person at a terminal, in the paint of the card. Everyone else gets plain lines.
import { emitKeypressEvents } from 'node:readline';
import { AMBER, BRAND, brushes, cells, clean, clock, CYAN, cut, evening, fit, frameOf, gap, GREEN, grey, LAVENDER, LOOKS, looksOf, print, RED, room, say, VIOLET } from './card.mjs';
import { endRunning, VERSION } from './hosts.mjs';
import { bold, opening } from './mark.mjs';

const TONES = { ask: [AMBER, [255, 208, 128]], work: [VIOLET, CYAN], done: [GREEN, CYAN], fail: [RED, AMBER] };
const MARKS = { ok: ['✓', GREEN], note: ['·', VIOLET], fail: ['✗', RED], wait: ['○', VIOLET] };

export function wrap(text, width) {
  const lines = [''];
  for (const word of clean(text).split(' ')) {
    if (lines.at(-1) && cells(`${lines.at(-1)} ${word}`) > width) lines.push('');
    for (const letter of lines.at(-1) ? ` ${word}` : word) {
      if (cells(lines.at(-1) + letter) > width) lines.push('');
      lines[lines.length - 1] += letter;
    }
  }
  return lines;
}

/** Null where plain lines are right. A key within `lock` ms was meant for the question before. */
export function screens({ stdin = process.stdin, stdout = process.stdout, env = process.env, proc = process, now = Date.now, lock = 300 } = {}) {
  const high = () => stdout.rows || 24;
  const wide = () => Math.min((stdout.columns || 80) - 2, 100);
  if (!stdin.isTTY || !stdout.isTTY || !stdin.setRawMode || env.CI || env.TERM === 'dumb' || !/^$|utf-?8/iu.test(env.LC_ALL || env.LC_CTYPE || env.LANG || '') || wide() < 38 || high() < 12) return null;
  const { depth, motion } = looksOf(env);
  const ui = { round: false };
  const brush = (t) => brushes({ depth, round: ui.round, t });
  const write = (rows) => rows.map((row) => ` ${print(row, depth)}`);

  let [drawn, view, spaced, onKey, onStop, open] = [[], null, false, null, null, false];
  const put = (rows) => {
    // What is left over is cleared last: some terminals keep a copy of what is cleared first.
    stdout.write(`${drawn.length ? `\u001b[${drawn.length}A` : ''}\r${rows.map((row, k) => `${row === drawn[k] ? '' : `${row}\u001b[K`}\r\n`).join('')}\u001b[J`);
    drawn = rows;
  };
  const draw = () => { if (view) put(write(view())); };
  const settle = (rows) => {
    put(write(rows));
    [drawn, view] = [[], null];
    if (rows.length) spaced = !rows.at(-1).length;
  };
  const resize = () => {
    // In a narrower window the old rows take more than one line each.
    const taken = drawn.reduce((sum, row) => sum + Math.ceil(cells(row.replace(/\u001b\[[\d;]*m/gu, '')) / stdout.columns), 0);
    drawn = Array(Math.min(taken, high() - 1)).fill('');
    draw();
  };
  const end = (name, who = proc.pid) => {
    ui.close();
    endRunning();
    proc.kill(who, name);
  };
  const abort = () => {
    settle([...(view?.() ?? []), say('Stopped. "lit doctor" says what is there now.')]);
    // As the terminal itself does it: to all that was started here.
    end('SIGINT', proc.platform === 'win32' ? proc.pid : 0);
  };
  const keys = (text, { ctrl, meta, name = text }) => {
    if (ctrl && /^[cd]$/u.test(name)) onStop();
    else if (!ctrl && !meta) onKey?.(name, text ?? '');
  };
  const hooks = [[stdin, 'keypress', keys], [stdin, 'end', () => { onStop(); }], [stdout, 'resize', resize], [proc, 'exit', () => { ui.close(); }], ...['SIGINT', 'SIGTERM', 'SIGHUP'].map((name) => [proc, name, () => { end(name); }])];
  const start = () => {
    if (open) return;
    [open, onStop] = [true, abort];
    stdin.setRawMode(true);
    stdin.resume();
    stdout.write('\u001b[?25l');
    emitKeypressEvents(stdin);
    for (const [who, what, how] of hooks) who.on(what, how);
  };
  ui.close = () => {
    if (!open) return;
    [open, view] = [false, null];
    for (const [who, what, how] of hooks) who.off(what, how);
    stdout.write('\u001b[?25h');
    stdin.setRawMode(false);
    stdin.pause();
  };

  /** In a window with fewer than `most` rows for the body, empty rows go first and then the early ones. */
  const card = ({ title, state, label, body, foot = [], sun = false, t = null, most = high() - 4 }) => {
    const width = wide();
    const inside = width - 4;
    const { pill } = brush(t);
    const look = LOOKS[state] ?? { ...LOOKS.work, ...(state === 'fail' && { edge: [RED, AMBER, RED] }) };
    const { edge, border } = frameOf({ width, look, name: state === 'ask' ? 'work' : state, t });
    const mark = pill('🔥 LIT', BRAND, { ink: null });
    const status = pill(label, TONES[state]);
    const beside = room(status) + room(mark) + cells(title) + 14 <= width;
    let rows = [[], ...(beside ? [] : [bold(cut(title, inside)), []]), ...body(inside), []];
    if (rows.length > most) rows = rows.filter((row) => row.length);
    rows = rows.slice(Math.max(0, rows.length - most)).map((row) => fit(row, inside));
    if (sun) rows = [...rows.slice(0, -3), ...evening(rows.slice(-3), look, t, false)];
    const hints = (short) => foot.flatMap(([key, what], k) => [...grey(k ? ' · ' : ''), ...bold(key), ...grey(short ? '' : ` ${what}`)]);
    const low = hints(room(hints()) > width - 8);
    return [...(spaced ? [] : [[]]), border('╭╮', 'top', beside ? [...mark, ...grey(' · '), ...bold(title)] : mark, status),
      ...rows.map((row) => [...edge('│', 0), ...gap(1), ...row, ...gap(1), ...edge('│', width - 1)]), border('╰╯', 'bottom', low.length ? fit(low, Math.min(width - 8, room(low))) : grey(`v${VERSION}`), null)];
  };
  const para = (text, inside, paint = say) => wrap(text, inside).map((line) => paint(line));
  const table = (list, inside) => {
    const names = Math.max(...list.map(([, name]) => name.length));
    return list.flatMap(([kind, name, text]) => (Array.isArray(text) ? [text] : para(text, inside - names - 4)).map((line, k) => [
      ...(k ? gap(names + 2) : [...bold(...(MARKS[kind] ?? [kind, CYAN])), ...bold(` ${name.padEnd(names)}`)]), ...gap(2), ...line]));
  };

  /** Shows a question until `press` answers { value }; one line is left of it. Null for Ctrl-C. */
  const ask = ({ name, title, step = '', body, foot = [], enter = 'takes it', press, told }) => new Promise((done) => {
    start();
    const shown = now();
    const settled = (value) => {
      [onKey, onStop] = [null, abort];
      const [mark, words] = value === null ? ['fail', 'stopped'] : ['ok', told(value)];
      settle(words ? [fit([...bold(...MARKS[mark]), ...say(` ${name.padEnd(14)}`), ...bold(words)], wide())] : []);
      done(value);
    };
    onStop = () => { settled(null); };
    onKey = (key, text) => {
      const answer = now() - shown >= lock && press(key, text);
      if (answer) settled(answer.value);
      else draw();
    };
    view = () => card({ title, state: 'ask', label: `YOUR TURN ${step}`.trim(), body, foot: [...foot, ['Enter', enter], ['Ctrl+C', 'stops']] });
    draw();
  });

  /** One of `options`, or true and false for `yesNo`, the words beside Yes and No. A long list scrolls, and letters narrow it. */
  ui.choose = ({ text, extra = [], yesNo, options = yesNo.map((about, k) => ({ value: !k, label: k ? 'No' : 'Yes', about })), initial = 0, ...more }) => {
    const many = options.length > 9;
    const most = Math.max(...options.map(({ label }) => cells(label)));
    let at = initial;
    let typed = '';
    const fits = (word) => options.filter(({ label }) => label.toLowerCase().includes(word));
    let left = options;
    return ask({
      ...more,
      told: () => left[at].label,
      foot: [['↑ ↓', 'move'], many ? ['a-z', 'finds'] : [yesNo ? 'y/n' : `1-${options.length}`, 'picks']],
      body(inside) {
        const from = Math.max(0, Math.min(at - 4, left.length - 9));
        const rows = left.slice(from, from + 9).map((one, k) => {
          const on = from + k === at;
          const mark = one === options[initial] ? ' · default' : '';
          return [...bold(on ? '▸ ' : '  ', CYAN), ...grey(many ? '' : `${yesNo ? 'yn'[k] : k + 1} `), ...(on ? brush().pill(one.label, TONES.work) : say(` ${one.label} `)),
            ...gap(most - cells(one.label) + 1), ...(on ? say : grey)(cut(one.about, inside - most - 7 - mark.length)), ...grey(mark)];
        });
        return [...para(text, inside), ...extra, [], ...rows, ...(many ? [grey(`${at + 1} of ${left.length}${typed && ` with "${typed}"`}`)] : [])];
      },
      press(key, letter) {
        const count = left.length;
        const quick = yesNo && /^[yn]$/u.test(key);
        if (quick) at = 'yn'.indexOf(key);
        if (quick || key === 'return') return { value: left[at].value };
        if (key === 'up') at = (at + count - 1) % count;
        else if (key === 'down') at = (at + 1) % count;
        else if (many) {
          const word = key === 'backspace' ? typed.slice(0, -1) : /^[\w./:-]$/u.test(letter) ? typed + letter.toLowerCase() : typed;
          if (word !== typed && fits(word).length > 0) {
            const marked = left[at];
            [typed, left] = [word, fits(word)];
            at = Math.max(0, left.indexOf(marked));
          }
        } else if (options[letter - 1]) at = letter - 1;
        return null;
      },
    });
  };

  ui.dial = ({ text, initial, ...more }) => {
    let [value, typed] = [initial === 'off' ? 0 : Number(initial), ''];
    return ask({
      ...more,
      told: (chosen) => (chosen === 'off' ? chosen : `at ${chosen}% of the context`),
      foot: [['← →', '5'], ['↑ ↓', '1'], ['0-9', 'types it'], ['o', 'off']],
      body: (inside) => [
        ...para(text, inside), [],
        [...(value ? grey : bold)('off '), ...brush().gauge(value / 95, Math.min(50, inside - 9), [VIOLET, LAVENDER, AMBER]), ...bold(value ? ` ${value}%` : '')], [],
        ...para(value ? `The line under your input will say handoff@${value}%.` : 'Off for now. 40 is a good start.', inside, grey),
      ],
      press(key, letter) {
        if (key === 'return') return { value: value ? `${value}` : 'off' };
        typed = /^\d$/u.test(letter) ? typed.slice(-1) + letter : '';
        const next = { right: (Math.floor(value / 5) + 1) * 5, left: (Math.ceil(value / 5) - 1) * 5, up: value + 1, down: value - 1, o: 0 }[key] ?? (typed || value);
        value = Math.max(0, Math.min(95, next));
        return null;
      },
    });
  };

  /** A plan that turns into the work. Each step's `work` answers a mark. Null when it was stopped before. */
  ui.work = async ({ title, steps, waits }) => {
    const all = steps.map((step) => ({ ...step, kind: 'wait' }));
    let one = null;
    const body = (inside) => [
      ...(one ? [brush().gauge((all.indexOf(one) + (one.to ? 1 : 0.5)) / all.length, Math.min(50, inside), [VIOLET, CYAN]), []] : []),
      ...table(all.map((step) => [step === one && step.kind === 'wait' ? '-\\|/'[Math.floor(now() / 120) % 4] : step.kind, step.name, `${step.text}${step.from ? ` · ${clock((step.to ?? now()) - step.from)}` : ''}`]), inside)];
    if (waits && !await ask({ name: 'Plan', title, body, told: () => '', enter: 'runs this', press: (key) => (key === 'return' ? { value: true } : null) })) return null;
    start();
    view = () => {
      const t = motion ? now() / 1000 : null;
      return card({ title, state: 'work', t, label: `WORK ${all.indexOf(one) + 1}/${all.length}`, body, foot: [['Ctrl+C', 'stops']] });
    };
    const beat = setInterval(draw, motion ? 90 : 1000).unref();
    for (one of all) {
      one.from = now();
      draw();
      one.kind = await one.work();
      one.to = now();
    }
    draw();
    clearInterval(beat);
    return true;
  };

  /** `rows` are [mark, name, text]; the text may be cells. */
  ui.card = ({ title, state = 'done', label = 'DONE ✓', rows, last = '', command, sun = state === 'done' }) => {
    start();
    sun &&= depth > 0 && wide() > 73;
    settle([...card({
      title, state, label, sun, most: Infinity,
      body(inside) {
        const lines = para(last, inside);
        const pill = command ? brush().pill(command, TONES.work) : [];
        if (room(lines.at(-1)) + room(pill) >= inside) lines.push([]);
        lines.at(-1).push(...gap(lines.at(-1).length && 1), ...pill);
        return [...table(rows, inside), [], ...lines, ...(sun ? [[]] : [])];
      },
    }), []]);
  };
  // Not broken, so that they can be copied.
  ui.lines = (lines) => { start(); settle([...(spaced ? [] : [[]]), ...lines.map((line) => say(clean(line))), []]); };
  ui.note = (text) => { ui.lines(text.split('\n').flatMap((line) => wrap(line, wide()))); };
  /** A pill with round ends, whatever LitPi thinks of this terminal. */
  ui.pill = () => brushes({ depth, round: true }).pill(' LitPi ', BRAND, { ink: null });

  ui.open = (text) => {
    start();
    settle([[], ...opening({ width: wide(), rows: high(), depth, version: VERSION }), [], ...para(text, wide(), grey), []]);
  };
  return ui;
}
