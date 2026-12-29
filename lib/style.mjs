// How the agent words its answers. The text joins the system prompt, so it holds for the whole conversation, also after
// the conversation was shortened. Helpers do not get it: their readers are agents.
import { readState, settingsDir } from './state.mjs';

const ONLY = 'This is about what you say to the user. Code, comments, files, commit messages and quotations keep their own rules. Never leave out a failure, a risk or a question that waits for an answer. Write in the language the user writes in, and naturally for it.';
export const STYLES = {
  eli5: {
    label: 'ELI5',
    about: 'small words, short, only what matters',
    text: `The user has had a long day. Talk as if to a five-year-old, but never down to them.
Use small words, short sentences and short paragraphs. When a big word is needed, explain it right behind it.
Say what you did, whether it worked, and what the user does now. Leave the rest out until they ask.
When they have to decide: at most two choices, just enough to choose quickly, and the one you would take.
Paths and commands stay exact.`,
  },
  'asd-ste100': {
    label: 'ASD-STE100',
    about: 'plain technical language, one step at a time',
    text: `Write in the manner of ASD-STE100 Simplified Technical English, and by the same principles in any other language.
Put one idea in a sentence. Keep a description under 20 words and an instruction under 15; in Korean, about 40 and 30 characters.
Use the active voice and simple tenses, and name who or what acts. Break up long rows of nouns.
Give each thing one name and keep it. Use no idioms or images, and explain a technical term where it first appears.
Number the steps of a procedure, with one action in each. Put the condition before the action, and a line that starts with WARNING, CAUTION or NOTE before a step that needs it.
Say the main point first.`,
  },
};

/** The style the user chose, or null. */
export function styleNow(settings = settingsDir()) {
  try {
    const { style } = readState(settings);
    return Object.hasOwn(STYLES, style ?? '') ? style : null;
  } catch { return null; }
}
/** The system prompt with the style behind it, in the form it came in, or null when there is no style. */
export function styled(system, style = styleNow()) {
  if (!style || !system) return null;
  const more = `# How to word your answers\n\n${STYLES[style].text}\n\n${ONLY}`;
  return Array.isArray(system) ? [...system, more] : `${system}\n\n${more}`;
}
