// A stand-in for a chat in a pane of Tern: the real extension writes its file, and no program and no model is there.
// `node tern-chat.mjs <LitPi's folder> <pi|omp> <facts as JSON> <pane>`, started by the scenes of tern.test.mjs. A Tern
// without a window does not tell its shells the number of their pane, so it comes with the words.
import { createCore } from '../../lib/core.mjs';
import { between } from '../../lib/native.mjs';
import { connectOmp } from '../../lib/omp.mjs';
import { connectPi } from '../../lib/pi.mjs';

const [home, program, about, pane] = process.argv.slice(2);
if (home) { // `node --test` starts this file too
  for (const name of Object.keys(process.env)) if (between({ [name]: '1' })) delete process.env[name]; // the tests may run in tmux
  Object.assign(process.env, { LITPI_HOME: home, TERN_PANE: pane });
  const { cwd, title, run = null, percent = 20, ago = 0, events = [], surface = '', dies = false } = JSON.parse(about);
  const started = Date.now();
  if (ago) Date.now = () => started - ago; // since when it stands like this
  const handlers = {};
  const ctx = { cwd, getContextUsage: () => ({ percent }), ui: { setWidget() {}, notify() {} }, sessionManager: { getSessionId: () => `stand-in-${process.pid}`, getBranch: () => [] } };
  (program === 'pi' ? connectPi : connectOmp)({ on: (name, handler) => { (handlers[name] ??= []).push(handler); }, sendMessage() {}, getAllTools: () => [], registerTool() {} },
    createCore({ status: () => ({ run, word: null, handoff: null }), agentStart: () => 'context' }, null));
  const fire = async (name, event = {}) => { for (const handler of handlers[name] ?? []) await handler(event, ctx); };
  if (dies) process.stdout.write('\u001b[?1049h\u001b[?25l'); // the screen of a program that fills it, left behind
  if (title) process.stdout.write(`\u001b]0;${title}\u0007`);
  await fire('session_start');
  for (const [name, event] of events) await fire(name, event);
  process.stdout.write(`${surface}chat ${pane} is here\n`);
  // pi asks this at its start, and from then on Tern says of its pane that it stands at the shell's prompt.
  if (program === 'pi') process.stdout.write('\u001b]7501;?\u001b\\');
  if (dies) setTimeout(() => process.kill(process.pid, 'SIGKILL'), 200);
  process.stdin.on('data', async () => { await fire('session_shutdown'); process.exit(); });
}
