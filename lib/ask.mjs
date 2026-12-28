import { createInterface } from 'node:readline';

/** The answer to a question in the terminal, or null when the user ends it with Ctrl-C or Ctrl-D. */
const ask = (question) => new Promise((done) => {
  const line = createInterface({ input: process.stdin, output: process.stdout });
  line.on('close', () => { done(null); });
  line.question(question, (answer) => { done(answer.trim()); line.close(); });
});
/** Null where nobody sits: a pipe, an agent or an automatic run. */
export const asker = (env = process.env) => (process.stdin.isTTY && process.stdout.isTTY && !env.CI ? ask : null);
export const isYes = (answer) => /^(?:y|yes|네|예|응)$/iu.test(answer ?? '');
