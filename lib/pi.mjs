import { HELPER, taskTool } from './helpers.mjs';
import { about, connectGuard, connectShared, note, paint, readPrompt } from './shared.mjs';

export function connectPi(pi, core) {
  if (process.env[HELPER]) {
    connectGuard(pi, core);
    return;
  }
  connectShared(pi, core);
  // At the start of a session every extension is loaded, so a `task` tool of the user's own is seen and kept.
  pi.on('session_start', () => {
    if (!pi.getAllTools().some(({ name }) => name === 'task')) pi.registerTool(taskTool(() => pi.getActiveTools()));
  });
  for (const name of ['model_select', 'thinking_level_select']) pi.on(name, async (_event, ctx) => { await paint(core, ctx, pi); });
  pi.on('input', async (event, ctx) => {
    const answer = await readPrompt(pi, core, event, ctx);
    if (answer?.handled) return { action: 'handled' };
    return answer ? { action: 'transform', text: answer.text, images: event.images } : { action: 'continue' };
  });
  pi.on('agent_before_settle', async (event, ctx) => {
    const content = await core.stop(about(ctx));
    await paint(core, ctx, pi);
    return content ? { entries: [...event.entries, { type: 'custom_message', ...note(content) }], continue: true } : undefined;
  });
}
