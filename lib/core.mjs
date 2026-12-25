// The decisions LitPi makes, with no knowledge of the program it runs in. An adapter turns a program's event into
// one of these calls, and the answer back into what that program expects.
import { appendFileSync } from 'node:fs';

/**
 * Every event has { cwd, session, screen, say, past }: the project folder, the id of the session, false when no user sits at
 * the program, say(text), which shows the user a message, and past(), the earlier prompts of the session, with null for
 * work that is no plain text. Each part is optional and answers null for "nothing to do":
 * - toolCall({ tool, input })  the reason the call is refused
 * - prompt({ text, source, send })   { text } to rewrite the prompt, { handled: true } to end it here; send(text)
 *   gives the agent a message later
 * - agentStart({ prompt, images })   text to add beside the prompt; images is true when pictures came with it
 * - stop()                     text that sends the agent back to work
 * - afterCompact()           text the agent needs now that the conversation was shortened
 * - status({ percent })      one plain line for the status bar; percent is how full the context is, or null
 * - sessionStart(), beforeCompact()  no answer
 */
export const EVENTS = ['toolCall', 'prompt', 'agentStart', 'stop', 'sessionStart', 'beforeCompact', 'afterCompact', 'status'];

/** LITPI_TRACE names a file that gets one line per event, for the checks in the real programs. */
export function createCore(parts = {}, trace = process.env.LITPI_TRACE) {
  return Object.fromEntries(EVENTS.map((name) => [name, async (event) => {
    if (trace) appendFileSync(trace, `${JSON.stringify({ event: name, tool: event.tool })}\n`);
    return (await parts[name]?.(event)) ?? null;
  }]));
}
