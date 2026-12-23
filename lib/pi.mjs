import { connectShared, note } from './shared.mjs';

export function connectPi(pi, core) {
  connectShared(pi, core);
  pi.on('input', async (event, ctx) => {
    const answer = await core.prompt({ text: event.text, cwd: ctx.cwd });
    if (answer?.handled) return { action: 'handled' };
    return answer ? { action: 'transform', text: answer.text, images: event.images } : { action: 'continue' };
  });
  pi.on('agent_before_settle', async (event, ctx) => {
    const content = await core.stop({ cwd: ctx.cwd });
    return content ? { entries: [...event.entries, { type: 'custom_message', ...note(content) }], continue: true } : undefined;
  });
}
