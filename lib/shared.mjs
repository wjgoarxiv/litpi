// The events whose shape is the same in both programs.
import { readFileSync } from 'node:fs';
import { drawCard, drawRow, looksOf, moves } from './card.mjs';
import { drawMark, MARK } from './mark.mjs';
import { branchOf, costOf, createLive, gitOf, limitsOf } from './live.mjs';
import { DRESS } from './dress.mjs';
import { createView } from './native.mjs';
import { leavePane, sweepPanes, tellPane } from './pane.mjs';
import { styled } from './style.mjs';
import { fireWord, spins } from './words.mjs';

export const note = (content) => ({ customType: 'litpi', content, display: false });

/** The prompts of this conversation, oldest first. Null stands for work that is no plain text: a summary, a picture. */
const past = (manager) => manager.getBranch().flatMap(({ type, message, customType, content }) => {
  if (type === 'compaction' || type === 'branch_summary') return [null];
  if (type === 'custom_message') return customType === 'litpi' ? [content] : customType === 'skill-prompt' ? [null] : [];
  if (type !== 'message' || message.role !== 'user') return [];
  const parts = typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : message.content;
  return [parts.every((part) => part.type === 'text') ? parts.map(({ text }) => text).join('') : null];
});

/** What every event tells the core. */
export const about = (ctx) => ({
  cwd: ctx.cwd,
  session: ctx.sessionManager?.getSessionId() ?? null,
  screen: ctx.hasUI !== false,
  idle: ctx.isIdle?.() !== false, // false while the agent works
  full: () => ctx.getContextUsage?.()?.percent ?? null, // percent of the context, null when it is not known
  past: ctx.sessionManager?.getBranch && (() => past(ctx.sessionManager)),
  say: (text) => { ctx.ui?.notify(text, 'info'); },
});

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
/** A session that goes on shows where it stood. */
export const recall = (ctx) => watch(ctx, (live) => {
  live.gone = false; // its session has not ended
  if (live.route || !ctx.sessionManager?.getBranch) return;
  const last = ctx.sessionManager.getBranch().findLast(({ type, message }) => type === 'message' && message.role === 'assistant');
  live.recall(past(ctx.sessionManager), (last?.message.content ?? []).filter?.((part) => part.type === 'text').map((part) => part.text).join('\n') ?? '');
});

const FRAME = 80; // milliseconds; both programs draw their own waiting sign about this often
/** What each session is doing, and the one card on the screen. */
const sessions = new Map();
const liveOf = (session) => {
  if (!sessions.has(session)) sessions.set(session, createLive());
  return sessions.get(session);
};
let limits = null; // { provider, five, week }, as the last answer told them
let card = null; // { ui, session, facts, draw } while a program shows it
let nodes = null; // what a program gives to draw with nodes in place of rows, or a promise of it

/** Draws once more when the picture of a `lit` prompt has had its time. */
function fade(own) {
  const { lit } = own.facts;
  const left = lit ? lit.at + MARK - Date.now() : 0;
  if (left <= 0 || own.over) return;
  own.over = setTimeout(() => { own.over = null; own.draw(); }, left);
  own.over.unref?.();
}
function gone(own) {
  clearTimeout(own.over);
  own.over = null;
  own.draw = () => {};
  if (card === own) card = null;
}

/** A card that redraws itself while something in it moves. The program throws it away when the session changes. */
function show(ui, session, cwd, facts, kit) {
  if (card?.ui === ui && card.session === session) {
    card.facts = facts;
    card.draw();
    return;
  }
  const own = { ui, session, cwd, facts, over: null, draw() {} };
  card = own;
  (kit ? showNodes : showRows)(own, kit);
}
/** The terminal lays the nodes out and moves them by itself, so they only change with the facts and, by the minute, with the time. */
function showNodes(own, kit) {
  const view = createView(kit, looksOf());
  const draw = () => {
    fade(own);
    try { view.update({ ...own.facts, now: Date.now() }); } catch { /* the card stays as it was */ }
  };
  draw();
  own.ui.setWidget('litpi', (screen) => {
    const minute = setInterval(draw, 60000); // the time until a limit starts again
    minute.unref?.();
    own.draw = draw;
    try { kit.dress?.(DRESS); } catch { /* the nodes stand without it */ }
    kit.onCleanup(() => { clearInterval(minute); gone(own); });
    return view.card(() => screen.size().rows);
  }, { placement: 'aboveEditor' });
  own.ui.setWidget('litpi-row', (screen) => view.row(() => screen.size().rows), { placement: 'belowEditor' });
}
function showRows(own) {
  own.ui.setWidget('litpi', (screen) => {
    const looks = looksOf();
    let timer = null;
    const rest = () => { clearInterval(timer); timer = null; };
    own.draw = () => {
      fade(own);
      if (!looks.motion || !moves({ ...own.facts, now: Date.now() })) rest();
      else if (!timer) {
        timer = setInterval(own.draw, FRAME);
        timer.unref?.();
      }
      screen?.requestRender?.();
    };
    own.draw();
    return {
      render(width) {
        try {
          const [facts, how] = [{ ...own.facts, now: Date.now() }, { ...looks, rows: process.stdout.rows }];
          const mark = drawMark(facts, width, how);
          return [...mark, ...drawCard(facts, width, { ...how, sun: mark.length === 0 })]; // one sun is enough
        } catch { return []; }
      },
      invalidate() {},
      dispose() {
        rest();
        gone(own);
      },
    };
  }, { placement: 'aboveEditor' });
  // The card's own redraw draws this line too.
  own.ui.setWidget('litpi-row', () => ({
    render(width) {
      try { return drawRow({ ...own.facts, now: Date.now() }, width, { ...looksOf(), rows: process.stdout.rows }); } catch { return []; }
    },
    invalidate() {},
    dispose() {},
  }), { placement: 'belowEditor' });
}

const PAUSE = 5000; // milliseconds between two looks at the same project; a slow one is asked less often
const looks = new Map(); // by project: { text, next }
/** What git said last. A new answer comes later and draws itself, so nothing waits for git. */
function gitNow(cwd) {
  const look = looks.get(cwd) ?? { text: null, next: 0 };
  looks.set(cwd, look);
  if (Date.now() < look.next) return look.text;
  const began = Date.now();
  look.next = Infinity;
  gitOf(cwd).then((text) => {
    Object.assign(look, { text, next: Date.now() + Math.max(PAUSE, 10 * (Date.now() - began)) });
    if (card?.cwd !== cwd || card.facts.git === (text ?? card.facts.branch)) return;
    card.facts = { ...card.facts, git: text ?? card.facts.branch };
    card.draw();
  });
  return look.text;
}

/** Draws the card above the input. It is only a view, so nothing that goes wrong here may reach the program. */
export async function paint(core, ctx, pi) {
  try {
    if (!ctx.ui?.setWidget || ctx.hasUI === false) return;
    const event = about(ctx);
    const { run = null, word = null, handoff = null } = (await core.status(event)) ?? {};
    const kit = await nodes;
    const live = liveOf(event.session);
    live.seen(run);
    const usage = ctx.getContextUsage?.();
    const calls = [...live.tools.values()];
    const branch = branchOf(ctx.cwd);
    const facts = {
      run, word, version, handoff, last: live.last,
      limits: limits?.provider === ctx.model?.provider ? limits : ctx.model?.provider === 'anthropic' ? { five: null, week: null } : null,
      route: live.route, fresh: live.fresh, lit: live.lit, skills: live.skills, step: live.step, planned: live.planned, asks: live.asks,
      working: live.working, verb: live.verb, since: live.since, changed: live.changed, finished: live.finished,
      tool: calls.at(-1) ?? null,
      helpers: calls.flatMap(({ helpers }) => helpers),
      percent: typeof usage?.percent === 'number' ? Math.round(usage.percent) : null,
      window: usage?.contextWindow ?? null,
      cost: costOf(ctx.sessionManager?.getBranch?.() ?? []),
      branch,
      git: gitNow(ctx.cwd) ?? branch,
      model: ctx.model?.id ?? null,
      effort: ctx.model?.reasoning ? pi?.getThinkingLevel?.() ?? null : null,
    };
    if (!live.gone) tellPane(event.session, ctx.cwd, { ...facts, question: live.question, failed: live.failed, asking: calls.find(({ name }) => name === 'ask') });
    show(ctx.ui, event.session, ctx.cwd, facts, kit);
  } catch { /* the card stays as it was */ }
}
/** Takes one event into the live facts; like the card, it may not disturb the program. */
const watch = (ctx, take) => { try { take(liveOf(ctx.sessionManager?.getSessionId() ?? null)); } catch { /* one fact less on the card */ } };

let lent = false; // the program's own working text has a word of LitPi
/** One fire word for each run, on the card and in the program's working text. Only a turn's start sets it, so what a tool says there stays. */
const kindle = (ctx) => watch(ctx, (live) => {
  if (ctx.hasUI === false) return;
  live.verb = spins() ? (live.working && live.verb) || fireWord() : null;
  if (!live.verb && !lent) return;
  if (live.verb) ctx.ui?.setWorkingMessage?.(`🔥 ${live.verb[0].toUpperCase()}${live.verb.slice(1)}…`);
  else ctx.ui?.setWorkingMessage?.();
  lent = Boolean(live.verb);
});

/** What the core makes of a prompt: { handled }, { text } or null. */
export async function readPrompt(pi, core, event, ctx) {
  const { text, source } = event;
  if (source !== 'extension') watch(ctx, (live) => live.prompt(text));
  let answer = await core.prompt({
    text, source, ...about(ctx),
    send: (content) => {
      pi.sendMessage(note(content), { triggerTurn: true });
      return paint(core, ctx, pi);
    },
  });
  // A prompt typed while the agent works joins the running turn, and no `before_agent_start` comes for it.
  if (!answer && source !== 'extension' && ctx.isIdle?.() === false) {
    const content = await core.agentStart({ prompt: text, images: event.images?.length > 0, ...about(ctx) });
    if (content) answer = { text: `${text}\n\n${content}` };
  }
  await paint(core, ctx, pi);
  return answer;
}

export function connectGuard(pi, core) {
  pi.on('tool_call', async (event, ctx) => {
    let reason;
    try {
      reason = await core.toolCall({ tool: event.toolName, input: event.input, ...about(ctx) });
    } catch (error) {
      reason = `LitPi could not check this call, so it did not run: ${error?.message ?? error}`;
    }
    return reason ? { block: true, reason } : undefined;
  });
}

/** `kit` is only given where the program draws nodes. */
export function connectShared(pi, core, kit = null) {
  nodes = kit;
  connectGuard(pi, core);
  pi.on('before_agent_start', async (event, ctx) => {
    // A turn that a message of an extension starts has no prompt.
    const content = await core.agentStart({ prompt: event.prompt ?? '', images: event.images?.length > 0, ...about(ctx) });
    await paint(core, ctx, pi);
    const systemPrompt = ctx.hasUI === false ? null : styled(event.systemPrompt); // a helper or a script reads the answer there, not a person
    return content || systemPrompt ? { ...(content && { message: note(content) }), ...(systemPrompt && { systemPrompt }) } : undefined;
  });
  for (const [name, part] of [
    ['session_start', 'sessionStart'],
    ['session_before_compact', 'beforeCompact'],
  ]) {
    pi.on(name, async (_event, ctx) => {
      await core[part](about(ctx));
      if (name === 'session_start') {
        recall(ctx);
        sweepPanes();
      }
      await paint(core, ctx, pi);
    });
  }
  pi.on('session_shutdown', (_event, ctx) => {
    watch(ctx, (live) => { live.gone = true; });
    leavePane(ctx.sessionManager?.getSessionId() ?? null);
  });
  // The agent may go on after an `agent_end`; its next turn says so.
  for (const [name, works] of [['turn_start', true], ['turn_end', true], ['agent_end', false]]) {
    pi.on(name, async (event, ctx) => {
      if (name === 'turn_start') kindle(ctx);
      watch(ctx, (live) => (works ? live.begin() : live.end(event.messages)));
      await paint(core, ctx, pi);
    });
  }
  // These come often and only the card wants them, so the program does not wait for them.
  for (const [name, part] of [['tool_execution_start', 'start'], ['tool_execution_update', 'update'], ['tool_execution_end', 'over']]) {
    pi.on(name, (event, ctx) => {
      if (name === 'tool_execution_update' && event.toolName !== 'task') return;
      watch(ctx, (live) => live[part](event));
      paint(core, ctx, pi);
    });
  }
  pi.on('message_start', async ({ message }, ctx) => {
    if (message?.role !== 'user' && message?.role !== 'custom') return;
    watch(ctx, (live) => live.message(message));
    await paint(core, ctx, pi);
  });
  pi.on('after_provider_response', async ({ headers }, ctx) => {
    const told = limitsOf(headers);
    if (!told) return;
    limits = { provider: ctx.model?.provider, ...told };
    await paint(core, ctx, pi);
  });
  pi.on('session_compact', async (_event, ctx) => {
    const content = await core.afterCompact(about(ctx));
    // In a running turn this comes before the next model call; an idle session stores it and starts nothing.
    if (content) pi.sendMessage(note(content), { deliverAs: 'steer' });
  });
}
