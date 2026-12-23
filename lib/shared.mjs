// The events whose shape is the same in both programs.
export const note = (content) => ({ customType: 'litpi', content, display: false });

export function connectShared(pi, core) {
  pi.on('tool_call', async (event, ctx) => {
    let reason;
    try {
      reason = await core.toolCall({ tool: event.toolName, input: event.input, cwd: ctx.cwd });
    } catch (error) {
      reason = `LitPi could not check this call, so it did not run: ${error?.message ?? error}`;
    }
    return reason ? { block: true, reason } : undefined;
  });
  pi.on('before_agent_start', async (event, ctx) => {
    const content = await core.agentStart({ prompt: event.prompt, cwd: ctx.cwd });
    return content ? { message: note(content) } : undefined;
  });
  for (const [name, part] of [
    ['session_start', 'sessionStart'],
    ['session_before_compact', 'beforeCompact'],
    ['session_compact', 'afterCompact'],
  ]) {
    pi.on(name, async (_event, ctx) => { await core[part]({ cwd: ctx.cwd }); });
  }
}
