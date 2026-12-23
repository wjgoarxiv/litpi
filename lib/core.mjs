// The decisions LitPi makes, with no knowledge of the program it runs in. An adapter turns a program's event into
// one of these calls, and the answer back into what that program expects.
import { appendFileSync } from 'node:fs';

/**
 * Each part is optional and answers null for "nothing to do":
 * - toolCall({ tool, input, cwd })  the reason the call is refused
 * - prompt({ text, cwd })           { text } to rewrite the prompt, { handled: true } to end it here
 * - agentStart({ prompt, cwd })     text to add beside the prompt
 * - stop({ cwd })                   text that sends the agent back to work
 * - sessionStart({ cwd }), beforeCompact({ cwd }), afterCompact({ cwd })  no answer
 */
export const EVENTS = ['toolCall', 'prompt', 'agentStart', 'stop', 'sessionStart', 'beforeCompact', 'afterCompact'];

/** LITPI_TRACE names a file that gets one line per event, for the checks in the real programs. */
export function createCore(parts = {}, trace = process.env.LITPI_TRACE) {
  return Object.fromEntries(EVENTS.map((name) => [name, async (event) => {
    if (trace) appendFileSync(trace, `${JSON.stringify({ event: name, tool: event.tool })}\n`);
    return (await parts[name]?.(event)) ?? null;
  }]));
}
