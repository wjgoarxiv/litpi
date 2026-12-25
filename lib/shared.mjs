// The events whose shape is the same in both programs.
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
  past: ctx.sessionManager?.getBranch && (() => past(ctx.sessionManager)),
  say: (text) => { ctx.ui?.notify(text, 'info'); },
});

/** Draws the status line. It is only a view, so nothing that goes wrong here may reach the program. */
export async function paint(core, ctx) {
  try {
    if (!ctx.ui?.setStatus) return;
    const percent = ctx.getContextUsage?.()?.percent ?? null;
    ctx.ui.setStatus('litpi', (await core.status({ percent, ...about(ctx) })) ?? undefined);
  } catch { /* the line keeps its old text */ }
}

/** What the core makes of a prompt: { handled }, { text } or null. */
export async function readPrompt(pi, core, event, ctx) {
  const { text, source } = event;
  let answer = await core.prompt({
    text, source, ...about(ctx),
    send: (content) => {
      pi.sendMessage(note(content), { triggerTurn: true });
      return paint(core, ctx);
    },
  });
  // A prompt typed while the agent works joins the running turn, and no `before_agent_start` comes for it.
  if (!answer && source !== 'extension' && ctx.isIdle?.() === false) {
    const content = await core.agentStart({ prompt: text, images: event.images?.length > 0, ...about(ctx) });
    if (content) answer = { text: `${text}\n\n${content}` };
  }
  await paint(core, ctx);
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

export function connectShared(pi, core) {
  connectGuard(pi, core);
  pi.on('before_agent_start', async (event, ctx) => {
    // A turn that a message of an extension starts has no prompt.
    const content = await core.agentStart({ prompt: event.prompt ?? '', images: event.images?.length > 0, ...about(ctx) });
    await paint(core, ctx);
    return content ? { message: note(content) } : undefined;
  });
  for (const [name, part] of [
    ['session_start', 'sessionStart'],
    ['session_before_compact', 'beforeCompact'],
  ]) {
    pi.on(name, async (_event, ctx) => {
      await core[part](about(ctx));
      await paint(core, ctx);
    });
  }
  pi.on('turn_end', async (_event, ctx) => { await paint(core, ctx); });
  pi.on('session_compact', async (_event, ctx) => {
    const content = await core.afterCompact(about(ctx));
    // In a running turn this comes before the next model call; an idle session stores it and starts nothing.
    if (content) pi.sendMessage(note(content), { deliverAs: 'steer' });
  });
}
