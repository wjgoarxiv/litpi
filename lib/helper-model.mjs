// The models a program offers for the helpers. Which one the user chose is `helperModel` in LitPi's settings.
import { quietly } from './hosts.mjs';

export const MODEL = /^[\w.-]+\/[\w.:/@+~-]+$/u;
const SMALLEST = 32000; // tokens; the model that comes with macOS has 8,000, and a review does not fit into it

/** What a program can use now, as `provider/id`. None when nobody is signed in or the program does not tell. */
export async function modelsOf({ program, file }, env) {
  try {
    const { ok, stdout } = await quietly(file, program === 'pi' ? ['--list-models'] : ['models', '--json'], { env, limit: 8000 });
    if (!ok) return [];
    const all = program === 'pi'
      ? (/^provider\s/u.test(stdout) ? stdout.split(/\r?\n/u).slice(1) : []).map((line) => line.trim().split(/\s+/u).slice(0, 2).join('/'))
      : JSON.parse(stdout).models.filter(({ kind, contextWindow }) => kind === 'chat' && !(contextWindow < SMALLEST)).map(({ selector }) => selector);
    return all.filter((one) => MODEL.test(one));
  } catch { return []; }
}
