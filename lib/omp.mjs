import { about, connectShared, paint } from './shared.mjs';

export function connectOmp(pi, core) {
  connectShared(pi, core);
  pi.on('input', async (event, ctx) => {
    const answer = await core.prompt({ text: event.text, source: event.source, ...about(ctx) });
    await paint(core, ctx);
    if (answer?.handled) return { handled: true };
    return answer ? { text: answer.text } : undefined;
  });
  pi.on('session_stop', async (_event, ctx) => {
    const content = await core.stop(about(ctx));
    await paint(core, ctx);
    return content ? { continue: true, additionalContext: content } : undefined;
  });
  // A resumed, new or forked session is not a `session_start` in oh-my-pi.
  for (const name of ['session_switch', 'session_branch']) {
    pi.on(name, async (_event, ctx) => {
      await core.sessionStart(about(ctx));
      await paint(core, ctx);
    });
  }
}
