// The events whose shape is the same in both programs.
export const note = (content) => ({ customType: 'litpi', content, display: false });

/** What every event tells the core. */
export const about = (ctx) => ({
  cwd: ctx.cwd,
  session: ctx.sessionManager?.getSessionId() ?? null,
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

export function connectShared(pi, core) {
  pi.on('tool_call', async (event, ctx) => {
    let reason;
    try {
      reason = await core.toolCall({ tool: event.toolName, input: event.input, ...about(ctx) });
    } catch (error) {
      reason = `LitPi could not check this call, so it did not run: ${error?.message ?? error}`;
    }
    return reason ? { block: true, reason } : undefined;
  });
  pi.on('before_agent_start', async (event, ctx) => {
    const content = await core.agentStart({ prompt: event.prompt, ...about(ctx) });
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
