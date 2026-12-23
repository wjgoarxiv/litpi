// Skills that make decks, documents, figures and films. They live in their own public repository and are added one at a
// time to ~/.agents/skills, which both programs read. An existing skill of the same name is never touched.
import { cpSync, existsSync, lstatSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const SOURCE = 'https://github.com/wjgoarxiv/wjgoarxiv-skills';
export const EXTRAS = {
  'lit-pptx': ['decks', 'PowerPoint decks'],
  'lit-docx': ['documents', 'Word documents'],
  'lit-xlsx': ['sheets', 'Excel workbooks'],
  'lit-diagram-drawer': ['figures', 'architecture, flow and sequence diagrams'],
  'lit-schematic': ['figures', 'drawings of equipment and apparatus'],
  'lit-scientific-visualization': ['figures', 'plots of measured data'],
  'lit-typographic-motion': ['video-covers', 'short films and moving covers'],
  'readme-studio': ['video-covers', 'READMEs with covers'],
  'frontend-ui-ux': ['design', 'web pages and screens'],
  'visual-qa': ['design', 'checks of a page that is built'],
};

/** Where a skill goes, and whether something is there already. */
export function plan(id, home = homedir()) {
  if (!Object.hasOwn(EXTRAS, id)) throw new Error(`"${id}" is not one of: ${Object.keys(EXTRAS).join(', ')}`);
  const [family, what] = EXTRAS[id];
  const target = join(home, '.agents', 'skills', id);
  let taken = true;
  try { lstatSync(target); } catch { taken = false; }
  return { id, what, target, taken, inside: join('plugins', family, 'skills', id) };
}

/** Copies one skill out of a clone of the repository. A copy that fails half way leaves nothing behind. */
export function install(id, clone, home = homedir()) {
  const { target, taken, inside } = plan(id, home);
  if (taken) throw new Error(`${target} exists already and was left as it is`);
  const from = join(clone, inside);
  if (!existsSync(join(from, 'SKILL.md'))) throw new Error(`the repository has no ${inside}`);
  mkdirSync(join(home, '.agents', 'skills'), { recursive: true });
  const half = `${target}.${process.pid}.part`;
  try {
    cpSync(from, half, { recursive: true });
    renameSync(half, target);
  } finally {
    rmSync(half, { recursive: true, force: true });
  }
  return target;
}
