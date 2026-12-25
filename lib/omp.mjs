import { about, connectShared, paint, readPrompt, recall } from './shared.mjs';

export function connectOmp(pi, core) {
  connectShared(pi, core);
  pi.on('input', async (event, ctx) => {
    const answer = await readPrompt(pi, core, event, ctx);
    if (answer?.handled) return { handled: true };
    return answer ? { text: answer.text } : undefined;
  });
  pi.on('session_stop', async (_event, ctx) => {
    const reason = await core.stop(about(ctx));
    await paint(core, ctx, pi);
    // oh-my-pi ends a run after eight `continue` answers in a row; `block` has no such limit, and the core stops by
    // itself after a turn that changed nothing.
    return reason ? { decision: 'block', reason } : undefined;
  });
  // A resumed, new or forked session is not a `session_start` in oh-my-pi.
  for (const name of ['session_switch', 'session_branch']) {
    pi.on(name, async (_event, ctx) => {
      await core.sessionStart(about(ctx));
      recall(ctx);
      await paint(core, ctx, pi);
    });
  }
}
