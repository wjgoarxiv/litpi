// What the list in Tern's sidebar reads: one small file for each pane of Tern with a session in it, under `~/.litpi/tern`.
// `tern/window.luau` is the reader. Outside of Tern nothing is written, and only what a crash left is taken away.
import { existsSync, lstatSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { detailOf, stateOf, titleOf } from './card.mjs';
import { short } from './live.mjs';
import { between, stagesOf } from './native.mjs';
import { makePrivate, readState, settingsDir, ternDir } from './state.mjs';

const STATES = { work: 'working', turn: 'waiting', done: 'idle', idle: 'idle' };
const CREW = 8; // helpers in the file
const FRESH = 10 * 60000; // milliseconds after which an unchanged file is written again, so that it does not look left behind
const began = Math.round(performance.timeOrigin); // of two programs in one pane the later one counts
let last = null; // { session, state, since, text, at }, what this program wrote

const place = () => (/^\d{1,15}$/u.test(process.env.TERN_PANE ?? '') && !between() ? join(ternDir(), `${process.env.TERN_PANE}.json`) : null);
const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
/** Whether the user said no to the list. */
const refused = () => { try { return readState(settingsDir()).tern?.no === true; } catch { return false; } };

/** Takes away the files of LitPi that nobody has written for `age` milliseconds: a session that crashed leaves its own. */
export function sweepPanes(dir = ternDir(), age = 24 * 3600000) {
  try {
    if (!lstatSync(dir).isDirectory()) return;
    for (const name of readdirSync(dir)) {
      if (!/^\d{1,15}\.json(?:\.\d+\.tmp)?$/u.test(name)) continue;
      const file = join(dir, name);
      try {
        const about = lstatSync(file);
        if (about.isFile() && Date.now() - about.mtimeMs >= age) rmSync(file, { force: true });
      } catch { /* the next chat tries again */ }
    }
  } catch { /* there is no such folder */ }
}

/** The question of a tool that asks in a window of its own: a list, or a form. Null where it cannot be read. */
function askedBy({ questions, html } = {}) {
  const text = questions?.[0]?.question ?? /<(legend|label|p|h\d)\b[^>]*>(.*?)<\/\1>/isu.exec(html ?? '')?.[2].replace(/<[^>]*>/gu, '');
  return typeof text === 'string' ? short(text) : null;
}
/** The question of the last answer, or else what the user can type, in the words of the card. */
function wordsOf({ question, ...facts }) {
  if (facts.asks && !facts.run?.waiting && !facts.run?.paused) return question;
  return short(detailOf(facts, Infinity, { gauge: () => [] }).map(({ letter }) => letter).join('').replace(/^└ (?:task \d+\/\d+ · )?/u, '')) || null;
}

/** Tells the list how a session stands. What goes wrong here is no matter of the program. */
export function tellPane(session, cwd, facts) {
  const file = place();
  if (!file || refused()) return;
  try {
    const { run, working, asking, failed, helpers = [], percent = null } = facts;
    const state = asking ? 'waiting' : failed && !working && !run?.waiting ? 'failed' : STATES[stateOf(facts)[0]];
    const now = Date.now();
    const same = last?.session === session;
    const since = same && last.state === state ? last.since : same || state !== 'idle' ? now : null;
    const work = titleOf(facts);
    const told = {
      version: 1, pane: Number(process.env.TERN_PANE), session, began, folder: short(basename(cwd)), state, since,
      work: work === 'ready' ? null : short(work),
      stage: stagesOf(facts)?.find(([, at]) => at === 'now')?.[0].split(' ')[0].toLowerCase() ?? null,
      done: run?.done ?? null, total: run?.total ?? null, blocked: run?.blocked || undefined,
      question: asking ? askedBy(asking.input) : state === 'waiting' ? wordsOf(facts) : null,
      helpers: helpers.filter((one) => one.state === 'running').slice(0, CREW).map(({ name, at }) => ({ name: short(name, 40), at })),
      percent,
    };
    const text = JSON.stringify(told);
    if (last?.text === text && now - last.at < FRESH && existsSync(file)) return;
    if (read(file)?.began > began) return;
    last = { session, state, since, text: null, at: now };
    makePrivate(ternDir());
    const half = `${file}.${process.pid}.tmp`;
    try {
      writeFileSync(half, JSON.stringify({ ...told, at: now }), { mode: 0o600 });
      renameSync(half, file);
    } finally { rmSync(half, { force: true }); }
    last.text = text;
  } catch { /* the list shows what it had */ }
}

/** The end of a session takes its file away, but not that of another one in the same pane. */
export function leavePane(session) {
  const file = place();
  const there = file && read(file);
  if (!there || there.session !== session || there.began !== began) return;
  try { rmSync(file, { force: true }); } catch { /* a chat that starts takes it away after a day */ }
  last = null;
}
