import { about, connectShared, note, paint } from './shared.mjs';

export function connectPi(pi, core) {
  connectShared(pi, core);
  pi.on('input', async (event, ctx) => {
    const answer = await core.prompt({ text: event.text, source: event.source, ...about(ctx) });
    await paint(core, ctx);
    if (answer?.handled) return { action: 'handled' };
    return answer ? { action: 'transform', text: answer.text, images: event.images } : { action: 'continue' };
  });
  pi.on('agent_before_settle', async (event, ctx) => {
    const content = await core.stop(about(ctx));
    await paint(core, ctx);
    return content ? { entries: [...event.entries, { type: 'custom_message', ...note(content) }], continue: true } : undefined;
  });
}
