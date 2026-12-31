// What a session is doing right now, gathered from the events of the program for the card. Only what was seen is kept:
// the names of tools, never what they were given, and a step of the build loop only when a call showed it.
import { execFile } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { findRoute, ROUTES } from './routes.mjs';

export const LOOP = ['PIN', 'RED', 'GREEN', 'VERIFY', 'REVIEW'];
const BUILDS = new Set(['litpi-loop', 'litpi-code', 'litpi-debug', 'litpi-refactor', 'litpi-burnoff']);
const TEST_FILE = /(?:^|[\\/])(?:tests?|__tests__|spec)[\\/]|[._-](?:test|spec)\.\w+$|(?:^|[\\/])test_[^\\/]*\.py$/iu;
const TEST_RUN = /(?:^|[;&|\s])(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:test|check)|node\s+(?:\S+\s+)*--test|(?:npx\s+)?(?:vitest|jest|mocha)|pytest|python3?\s+-m\s+(?:pytest|unittest)|cargo\s+test|go\s+test|make\s+(?:test|check))\b/u;
const WRITES = new Set(['write', 'edit', 'ast_edit']);
// The page that opens a skill: its file, or its address in oh-my-pi; either may name the lines wanted.
const SKILL_FILE = /[\\/]([^\\/]+)[\\/]SKILL\.md(?::[^\\/]*)?$/u;
const SKILL_ADDRESS = /^skill:\/\/([^/]+?)(?:\/SKILL\.md)?(?::(?:raw|[\d,+-]+))*$/u;
const skillIn = (path) => (SKILL_ADDRESS.exec(path) ?? (/^[a-z]{2,}:\/\//iu.test(path) ? null : SKILL_FILE.exec(path)))?.[1];
/** The skill a user opened with `/skill:name`: pi puts its page into the prompt, oh-my-pi into a message of its own. */
const typedSkill = (text) => /^<skill name="([^"]+)" location="/u.exec(text ?? '')?.[1];
const CHIPS = 6;

/** A skill as its chip shows it; one of LitPi goes without the name of the product. */
const chip = (skill) => skill.replace(/^litpi-/u, '');
const words = (message) => (typeof message?.content === 'string' ? message.content : (message?.content ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('\n')).trim();

export function createLive(now = Date.now) {
  const live = {
    fresh: true, // nothing was typed yet, and nothing goes on from before
    lit: null, // { name, at }, the workflow a prompt just started
    route: null, // the last `lit` route of the session
    skills: [], // { id, now }, the newest first
    step: null, // { at, passed }, the place in LOOP
    planned: null, // the plan file written since `lit plan`
    asks: false, // the last answer ended with a question
    question: null, // that question, in one short line
    failed: false, // the last turn ended with an error
    working: false,
    verb: null, // the fire word of this run
    since: now(), // when the agent began what it does now
    tools: new Map(), // the calls that run, by id
    changed: 0, // when the step or the plan's count last moved
    last: '', // what the user typed last
    finished: null, // { total, at }, a plan whose last row was ticked
  };
  const light = (id) => {
    live.skills = [{ id, now: true }, ...live.skills.filter((one) => one.id !== id)].slice(0, CHIPS);
  };
  const reach = (at, passed = false) => {
    if (live.step?.at !== at) live.changed = now();
    live.step = { at, passed };
  };
  const open = (route) => {
    live.route = route;
    live.planned = null;
    live.step = BUILDS.has(route.skill) ? { at: 0, passed: false } : null;
    light(chip(route.skill));
  };
  const openNamed = (skill) => {
    const route = ROUTES.find((one) => one.skill === skill && skill !== 'litpi-now');
    if (route) open({ ...route, word: route.words[0] });
    else if (skill) light(chip(skill));
    return route;
  };
  const ignite = (route) => { live.lit = { name: `lit-${chip(route.skill)}`, at: now() }; };
  /** Where a finished or starting call puts the build loop. */
  const follow = (tool, input, over, failed) => {
    const path = String(input?.path ?? input?.file_path ?? '');
    const opened = tool === 'read' && skillIn(path);
    if (opened && over && !failed) light(chip(opened));
    if (over && !failed && WRITES.has(tool) && /(?:^|[\\/])plans[\\/][^\\/]+\.md$/u.test(path)) live.planned = path.split(/[\\/]/u).at(-1).slice(0, -3);
    if (!live.step) return;
    const { at } = live.step;
    if (opened === 'litpi-review' || (tool === 'task' && JSON.stringify(input ?? '').includes('litpi-reviewer'))) reach(4);
    else if (over && !failed && WRITES.has(tool) && path && !path.endsWith('.md')) {
      if (!TEST_FILE.test(path)) reach(2);
      else if (at < 2) reach(1);
    } else if (tool === 'bash' && at >= 2 && at < 4 && TEST_RUN.test(input?.command ?? '')) reach(3, over && !failed);
  };

  return Object.assign(live, {
    /** The earlier prompts of a session that goes on, so that the card does not begin at nothing. */
    recall(prompts, last) {
      if (prompts.length > 0) live.fresh = false;
      live.last = prompts.findLast((text) => text && !text.startsWith('LitPi:')) ?? '';
      for (const text of prompts) {
        const route = text === null ? null : workOf(text);
        if (route) open(route);
        else openNamed(typedSkill(text) ?? asked(text));
      }
      live.step = null;
      for (const one of live.skills) one.now = false;
      live.answered(last);
    },
    prompt(text) {
      live.last = text;
      live.fresh = false;
      live.lit = null;
      live.asks = false;
      live.finished = null;
      const route = workOf(text);
      if (!route) { openNamed(asked(text)); return; }
      for (const one of live.skills) one.now = false;
      open(route);
      ignite(route);
    },
    /** A message that joins the session. Only the user's own way to open a skill counts. */
    message({ role, content, customType, details }) {
      const route = openNamed(role === 'user' ? typedSkill(words({ content })) : customType === 'skill-prompt' ? details?.name : null);
      if (route) ignite(route);
    },
    begin() {
      if (!live.working) live.since = now();
      live.working = true;
      live.asks = false;
      live.failed = false;
    },
    end(messages) {
      const last = messages?.findLast?.((message) => message.role === 'assistant');
      live.working = false;
      live.failed = last?.stopReason === 'error';
      live.tools.clear();
      live.answered(words(last));
    },
    /** A plan skill asks its questions in a list; any other answer asks when its last line does. */
    answered(text) {
      const last = text?.split('\n').findLast((line) => line.trim()) ?? '';
      live.asks = /[?？]["')\]*_`]*\s*$/u.test(last) || (!live.planned && ['litpi-plan', 'litpi-interview'].includes(live.route?.skill) && /[?？]/u.test(text ?? ''));
      live.question = live.asks ? questionIn(text) : null;
    },
    start({ toolCallId, toolName, args }) {
      live.tools.set(toolCallId, { name: toolName, input: args, at: now(), helpers: toolName === 'task' ? named(args) : [] });
      follow(toolName, args, false, false);
    },
    update({ toolCallId, partialResult }) {
      const call = live.tools.get(toolCallId);
      const progress = partialResult?.details?.progress;
      if (!call || !Array.isArray(progress) || progress.length === 0) return;
      const before = call.helpers;
      call.helpers = progress.map(({ id, description, status, toolCount, currentTool }, k) => {
        const state = STATES[status] ?? 'running';
        return { name: String(description || id), state, steps: toolCount ?? 0, tool: currentTool ?? null, at: before[k]?.state === state && before[k].at || now() };
      });
    },
    over({ toolCallId, toolName, isError }) {
      const call = live.tools.get(toolCallId);
      live.tools.delete(toolCallId);
      live.since = now();
      if (call) follow(toolName, call.input, true, isError);
    },
    /** Compares the plan with the one drawn before, to see a row ticked or the last one done. */
    seen(run) {
      const before = live.run;
      live.run = run;
      if (run && before && run.name === before.name && run.done !== before.done) live.changed = now();
      if (!run && before?.total > 0 && before.done === before.total) live.finished = { name: before.name, total: before.total, at: now() };
      if (run) live.finished = null;
    },
  });
}
// Keys by their usual beginnings, long codes, and what stands after `password:` or before the `@` of an address.
const SECRET = /\b(?:[spr]k[-_]|gh[opsur]_|github_pat_|glpat-|npm_|xox[abprs]-|AKIA|ASIA|AIza|eyJ)[\w.-]{12,}|\b(?=\w*\d)(?=\w*[a-z])\w{32,}|(?<=(?:key|token|secret|passw(?:or)?d)["']?\s*[=:]\s*|\bbearer\s+)\S+|(?<=:\/\/)[^\s/@]+(?=@)/giu;
/** A text for a list: one line of at most so many letters, without secrets. */
export function short(text, most = 80) {
  const letters = [...String(text).replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().replace(SECRET, '***')];
  return letters.length > most ? `${letters.slice(0, most - 1).join('').trimEnd()}…` : letters.join('');
}
/** The last question of an answer without its Markdown, or null. */
function questionIn(text) {
  const asked = text.replace(/\*\*|`/gu, '').split(/\n|(?<=[.!?])\s+|(?<=[。！？])/u).findLast((part) => /[?？]["')\]*_]*\s*$/u.test(part));
  return asked ? short(asked.replace(/^[\s>#*+-]+/u, '')) : null;
}
/** The route a prompt opens on the card, or null: words that answer a run or ask about it leave the work named there. */
const workOf = (text) => {
  const route = STATE_WORD.test(text) ? null : findRoute(text);
  return route?.skill === 'litpi-now' ? null : route;
};
/** `lit now` only asks about the work, so it gets a chip and nothing else. */
const asked = (text) => (text !== null && !STATE_WORD.test(text) && findRoute(text)?.skill === 'litpi-now' ? 'litpi-now' : null);
const STATE_WORD = /^\s*lit[ -]+(?:approve|deny|skip-row|pause|resume|cancel|undo|help|doctor|handoff\s+auto|style|spinner(?=\s*(?:on|off)?\s*$))\b/iu;
const STATES = { pending: 'waiting', running: 'running', completed: 'back', failed: 'failed', aborted: 'failed' };
const named = (args) => (Array.isArray(args?.tasks) ? args.tasks : [args]).map((one, at) => ({ name: String(one?.name || `helper ${at + 1}`), state: 'waiting', steps: 0, tool: null }));

/** How much of the five-hour and the weekly window of a Claude plan is used, from the headers of an answer. An answer to an
 *  API key has none. Nothing else is read from the headers. */
export function limitsOf(headers) {
  const [five, week] = ['5h', '7d'].map((name) => {
    const [used, reset] = ['utilization', 'reset'].map((what) => Number.parseFloat(headers?.[`anthropic-ratelimit-unified-${name}-${what}`]));
    return used >= 0 ? { percent: Math.round(used * 100), reset: reset > 0 ? reset * 1000 : null } : null;
  });
  return five || week ? { five, week } : null;
}

/** The branch of the project, read from git's own file; null outside a repository. */
export function branchOf(cwd) {
  try {
    let folder = cwd;
    while (!statSync(join(folder, '.git'), { throwIfNoEntry: false })) {
      if (dirname(folder) === folder) return null;
      folder = dirname(folder);
    }
    let git = join(folder, '.git');
    if (statSync(git).isFile()) {
      const [, to] = /^gitdir: (.+)$/mu.exec(readFileSync(git, 'utf8'));
      git = isAbsolute(to) ? to : resolve(folder, to);
    }
    const head = readFileSync(join(git, 'HEAD'), 'utf8').trim();
    return head.startsWith('ref: refs/heads/') ? head.slice(16) : head.slice(0, 7);
  } catch { return null; }
}

/** The branch with the number of changed files, and how far it is from the one it follows: `main +3 ↑1`, `main ✓`. */
export const gitOf = (cwd) => new Promise((done) => {
  // Read only: no lock, and no program that the project's own settings name.
  const ask = ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'status', '--porcelain=v2', '--branch'];
  execFile('git', ask, { cwd, timeout: 1500, maxBuffer: 1 << 24 }, (error, text) => {
    const name = /^# branch\.head (.+)$/mu.exec(text ?? '')?.[1];
    if (error || !name || name === '(detached)') { done(null); return; }
    const changed = text.split('\n').filter((line) => line && !line.startsWith('#')).length;
    const [, ahead, behind] = /^# branch\.ab \+(\d+) -(\d+)$/mu.exec(text) ?? [];
    done(`${name}${changed ? ` +${changed}` : ''} ${`${ahead > 0 ? `↑${ahead}` : ''}${behind > 0 ? `↓${behind}` : ''}` || '✓'}`);
  }).unref?.();
});

/** What the session cost so far, as the program counted it: its answers, its summaries and its helpers. */
export const costOf = (entries) => entries.reduce((sum, { type, message, usage }) => {
  const from = type !== 'message' ? usage : message.role === 'assistant' ? message.usage : message.role === 'toolResult' ? message.details?.usage : null;
  return sum + (from?.cost?.total ?? 0);
}, 0);
