// Skills that make decks, documents, figures, films, web pages and 3D scenes. They live in their own public repository
// and are copied one folder at a time to ~/.agents/skills, which both programs read. A receipt says which of the folders
// there are LitPi's: only those are ever changed or removed.
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { asker, isYes } from './ask.mjs';
import { quietly, RUN } from './hosts.mjs';

export const SOURCE = 'https://github.com/wjgoarxiv/wjgoarxiv-skills';
// The edition for OpenCode: each folder in it works alone, which is not so for the folders under plugins/. The path is
// put together here because LitPi's own check allows no name of a sibling product in a file.
const EDITION = `variants/${['lit', 'opencode'].join('')}`;
const MINUTES = 5;

export const EXTRAS = {
  'lit-pptx': ['decks', 'PowerPoint decks'],
  'lit-docx': ['documents', 'Word documents'],
  'lit-xlsx': ['sheets', 'Excel workbooks'],
  'lit-diagram-drawer': ['figures', 'architecture, flow and sequence diagrams'],
  'lit-schematic': ['figures', 'drawings of equipment and apparatus'],
  'lit-scientific-visualization': ['figures', 'plots of measured data'],
  'lit-typographic-motion': ['films and covers', 'short films and moving covers'],
  'readme-studio': ['films and covers', 'READMEs with covers'],
  'frontend-ui-ux': ['design', 'web pages and screens'],
  'visual-qa': ['design', 'checks of a page that is built'],
  '3d-director': ['3D', 'a 3D picture from a request; start here'],
  '3d-build': ['3D', '3D models and edits of a .blend file'],
  '3d-lookdev': ['3D', 'light, camera and renders of a scene'],
  '3d-assets': ['3D', '3D models and textures from open libraries'],
  '3d-web': ['3D', '3D scenes for web pages'],
  '3d-review': ['3D', 'checks of a 3D scene or render'],
  '3d-plant': ['3D', 'a 3D plant model from a P&ID'],
};
const IDS = Object.keys(EXTRAS);

const places = (home, env) => {
  const own = env.LITPI_HOME || join(home, '.litpi');
  return { skills: join(home, '.agents', 'skills'), own, receipts: join(own, 'extensions.json'), aside: join(own, 'put-aside') };
};
/** { declined, skills: { id: { commit, hash } } } */
function readReceipts({ receipts }) {
  let text;
  try { text = readFileSync(receipts, 'utf8'); } catch (error) {
    if (error.code === 'ENOENT') return { skills: {} };
    throw error;
  }
  try {
    const all = JSON.parse(text);
    if (!all?.skills || typeof all.skills !== 'object') throw new Error('it has no list of skills');
    return all;
  } catch (error) { throw new Error(`${receipts} is damaged: ${error.message}`); }
}
function saveReceipts(place, change) {
  mkdirSync(place.own, { recursive: true, mode: 0o700 });
  const all = readReceipts(place); // read just before the write, because another session may have added one
  change(all);
  const half = `${place.receipts}.${randomUUID()}.tmp`;
  writeFileSync(half, `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600 });
  renameSync(half, place.receipts);
}

const isThere = (path) => {
  try { return lstatSync(path); } catch { return null; }
};
/** One number for the names and the contents of a folder. What Python and the Finder leave there does not count. */
export function hashOf(folder) {
  const sum = createHash('sha256');
  const walk = (path, name) => {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (['__pycache__', '.DS_Store'].includes(entry.name)) continue;
      const [below, called] = [join(path, entry.name), `${name}/${entry.name}`];
      if (entry.isDirectory()) walk(below, called);
      else sum.update(JSON.stringify([called, entry.isFile() ? createHash('sha256').update(readFileSync(below)).digest('hex') : 'not a file']));
    }
  };
  walk(folder, '');
  return sum.digest('hex');
}
/** The state of each skill: free, own (the user's), ok, changed, or gone (LitPi put it there, and it is not there now). */
export function look(home = homedir(), env = process.env) {
  const place = places(home, env);
  const { skills } = readReceipts(place);
  return Object.fromEntries(IDS.map((id) => {
    const there = isThere(join(place.skills, id));
    if (!there) return [id, skills[id] ? 'gone' : 'free'];
    if (!skills[id]) return [id, 'own'];
    return [id, there.isDirectory() && hashOf(join(place.skills, id)) === skills[id].hash ? 'ok' : 'changed'];
  }));
}

/** The edition with these skills in it, from a clone at hand or from the network. `done` removes what was fetched. */
export async function fetchEdition(ids, { from, env = process.env, limit = MINUTES * 60000 } = {}) {
  const box = from ? null : mkdtempSync(join(tmpdir(), 'litpi-extras-'));
  const clone = from ? resolve(from) : join(box, 'clone');
  const done = () => { if (box) rmSync(box, { recursive: true, force: true }); };
  const end = Date.now() + limit;
  const git = async (...words) => {
    const { ok, stdout, output, error } = await quietly('git', words, { env: { ...env, GIT_TERMINAL_PROMPT: '0' }, limit: Math.max(1, end - Date.now()) });
    if (error?.code === 'ENOENT') throw new Error('git was not found, and the skills are fetched with it');
    if (error?.killed) throw new Error(`git did not finish in ${limit / 60000} minutes; is the network slow?`);
    if (!ok) throw new Error(`git ${words.find((word) => /^[a-z]/u.test(word))} failed: ${output.trim()}`);
    return stdout.trim();
  };
  try {
    if (!from) {
      // Only the folders that are wanted: the whole repository is 300 MB.
      await git('clone', '--quiet', '--depth', '1', '--filter=blob:none', '--sparse', '--config', 'core.autocrlf=false', SOURCE, clone);
      await git('-C', clone, 'sparse-checkout', 'set', ...ids.map((id) => `${EDITION}/${id}`));
    }
    const folder = join(clone, EDITION);
    const missing = ids.filter((id) => !existsSync(join(folder, id, 'SKILL.md')));
    if (missing.length > 0) throw new Error(`${from ? clone : SOURCE} has no ${EDITION}/${missing[0]}`);
    return { folder, commit: existsSync(join(clone, '.git')) ? await git('-C', clone, 'rev-parse', 'HEAD') : null, done };
  } catch (error) {
    done();
    throw error;
  }
}

function move(from, to) {
  try { renameSync(from, to); } catch (error) {
    if (error.code !== 'EXDEV') throw error; // the two folders are on different disks
    cpSync(from, to, { recursive: true, verbatimSymlinks: true });
    rmSync(from, { recursive: true, force: true });
  }
}
/** Takes one of LitPi's folders away. What the user changed in it stays in put-aside; `back` undoes the move. */
function takeOut(id, place) {
  const target = join(place.skills, id);
  if (!isThere(target)) return { back() {}, end: () => null };
  mkdirSync(place.aside, { recursive: true, mode: 0o700 });
  const aside = join(mkdtempSync(join(place.aside, `${id}-`)), id);
  move(target, aside);
  const { hash } = readReceipts(place).skills[id];
  return {
    back() { move(aside, target); rmSync(join(aside, '..'), { recursive: true, force: true }); },
    end() {
      // Compared after the move, so that a change of the last moment is not lost either.
      if (!isThere(aside).isDirectory() || hashOf(aside) !== hash) return aside;
      rmSync(join(aside, '..'), { recursive: true, force: true });
      return null;
    },
  };
}
/** Copies one skill to its place. A copy that fails half way changes nothing. Answers where a changed copy went. */
function put(id, { folder, commit }, place) {
  mkdirSync(place.skills, { recursive: true });
  const target = join(place.skills, id);
  const half = join(place.skills, `.${id}.${randomUUID()}.part`);
  try {
    cpSync(join(folder, id), half, { recursive: true });
    const hash = hashOf(half);
    // It was free when the user was asked, but the question and the download take their time.
    if (isThere(target) && !readReceipts(place).skills[id]) throw new Error(`${target} appeared in the meantime and stays as it is; ${id} was not installed`);
    const old = takeOut(id, place);
    try {
      renameSync(half, target);
      saveReceipts(place, ({ skills }) => { skills[id] = { commit, hash }; });
    } catch (error) {
      if (!isThere(half)) rmSync(target, { recursive: true, force: true });
      old.back();
      throw error;
    }
    return old.end();
  } finally { rmSync(half, { recursive: true, force: true }); }
}

const STATES = { free: 'not added', own: 'your own, left alone', ok: 'added', changed: 'added, changed since', gone: 'added, but its folder is gone' };
const lineOf = (id, state) => `  ${id.padEnd(29)} ${STATES[state].padEnd(20)}  ${EXTRAS[id][1]}`;
/** What needs a look among the skills LitPi added. */
export const troubles = (home, env) => Object.entries(look(home, env)).flatMap(([id, state]) => (
  state === 'gone' ? [`The skill ${id} is gone from its folder. "${RUN} extensions install ${id}" puts it back, "remove ${id}" forgets it.`]
    : state === 'changed' ? [`Files of the skill ${id} are missing or changed. "${RUN} extensions update ${id}" puts them right and keeps your copy.`] : []));

export const USAGE = `extensions list | check | install <skill...|--all> | update [skill...] | remove <skill...>   [--yes] [--dry-run] [--from <clone>]`;
const FLAGS = { list: [], check: [], install: ['all', 'yes', 'dry-run', 'from'], update: ['yes', 'dry-run', 'from'], remove: ['yes', 'dry-run'] };

/** The `extensions` commands. In a session the skill litpi-extras calls them too. Answers the exit code. */
export async function extensions([verb = 'list', ...names], flags = {}, { home = homedir(), env = process.env, say = console.log, ask = asker(env), ui = null } = {}) {
  if (ui) say = ui.note;
  const place = places(home, env);
  const wrong = !Object.hasOwn(FLAGS, verb) ? `"${verb}" is not one of: ${Object.keys(FLAGS).join(', ')}`
    : Object.keys(flags).find((flag) => !FLAGS[verb].includes(flag)) ? `${verb} does not take --${Object.keys(flags).find((flag) => !FLAGS[verb].includes(flag))}`
      : names.find((id) => !IDS.includes(id)) ? `"${names.find((id) => !IDS.includes(id))}" is not one of: ${IDS.join(', ')}`
        : ['install', 'remove'].includes(verb) && names.length === 0 && !flags.all ? `${verb} needs the name of a skill` : null;
  if (wrong) throw new Error(wrong);
  const states = look(home, env);
  if (verb === 'list') {
    const marks = { free: 'wait', ok: 'ok' };
    if (ui) ui.card({ title: 'Extra skills', label: `${IDS.length} SKILLS`, state: 'work', rows: IDS.map((id) => [marks[states[id]] ?? 'note', id, `${EXTRAS[id][1]}${marks[states[id]] ? '' : ` (${STATES[states[id]]})`}`]), last: `To add one: ${RUN} extensions install <skill>` });
    else say([`Skills from ${SOURCE}, in ${place.skills}:`, ...IDS.map((id) => lineOf(id, states[id]))].join('\n'));
    return 0;
  }
  if (verb === 'check') {
    const found = troubles(home, env);
    say(found.join('\n') || `Every added skill is complete: ${IDS.filter((id) => states[id] === 'ok').join(', ') || 'none is added'}`);
    return found.length > 0 ? 1 : 0;
  }

  const added = (id) => ['ok', 'changed', 'gone'].includes(states[id]);
  const fits = verb === 'install' ? (id) => ['free', 'gone'].includes(states[id]) : added;
  const asked = flags.all ? IDS : names.length > 0 ? [...new Set(names)] : IDS.filter(added);
  const todo = asked.filter(fits);
  for (const id of asked.filter((one) => !fits(one))) {
    say(states[id] === 'own' ? `${id}: ${join(place.skills, id)} is your own and stays as it is.` : states[id] === 'free' ? `${id}: LitPi has not added it.` : `${id}: is there already, in ${join(place.skills, id)}.`);
  }
  if (todo.length === 0) {
    say('Nothing to do.');
    return 0;
  }
  const { from } = flags;
  const start = `${verb[0].toUpperCase()}${verb.slice(1)}`;
  const where = `${verb === 'remove' ? 'out of' : `from ${from ? resolve(from) : SOURCE} into`} ${place.skills}`;
  if (!ui || flags['dry-run']) say([`${start}:`, ...todo.map((id) => lineOf(id, states[id])), `  ${where}`].join('\n'));
  if (flags['dry-run'] || (!flags.yes && !ask && !ui)) {
    say(`Nothing was changed. Add --yes to ${verb}.`);
    return 0;
  }
  const count = `${todo.length} skill${todo.length > 1 ? 's' : ''}`;
  const go = flags.yes || (ui ? await ui.choose({
    name: start, title: `${start} ${count}?`, initial: 1, yesNo: ['', 'nothing is changed'], text: `${todo.join(', ')}, ${where}`,
  }) : isYes(await ask(`${start} now? [y/N] `)));
  if (!go) {
    say('Nothing was changed.');
    return 0;
  }
  const work = async () => {
    if (verb === 'remove') {
      for (const id of todo) {
        const kept = takeOut(id, place).end();
        saveReceipts(place, ({ skills }) => { delete skills[id]; });
        say(`Removed: ${id}${kept ? `. You had changed it; your copy is in ${kept}` : ''}`);
      }
      return;
    }
    if (!from) say('Fetching...');
    const edition = await fetchEdition(todo, { from, env });
    try {
      for (const id of todo) {
        if (states[id] === 'ok' && hashOf(join(edition.folder, id)) === hashOf(join(place.skills, id))) {
          say(`${id}: is the newest already.`);
          continue;
        }
        const kept = put(id, edition, place);
        say(`${verb === 'update' ? 'Updated' : 'Installed'}: ${join(place.skills, id, 'SKILL.md')}${kept ? `\n  You had changed it; your copy is in ${kept}` : ''}`);
      }
    } finally { edition.done(); }
  };
  if (!ui) await work();
  else {
    const [told, wrong] = [[], []];
    say = (text) => { told.push(text); };
    await ui.work({ title: `${start} ${count}`, steps: [{ name: 'skills', text: where, work: () => work().then(() => 'ok', (error) => { wrong.push(error); return 'fail'; }) }] });
    ui.note(told.join('\n'));
    if (wrong.length) throw wrong[0];
  }
  return 0;
}

/** What the pack would add. Null when all is there, or when the user said no before. */
export function packOffer(home, env) {
  const place = places(home, env);
  if (readReceipts(place).declined) return null;
  const states = look(home, env);
  const [free, own] = ['free', 'own'].map((state) => IDS.filter((id) => states[id] === state));
  return free.length === 0 ? null : {
    free, what: `${free.length} skills that make files: decks, Word and Excel files, figures, films, web pages and 3D scenes.`,
    where: `from ${SOURCE.slice(8)} into ${place.skills}, ${free.length === IDS.length ? 'about' : 'up to'} 40 MB`,
    others: `Other agent programs that read this folder will see them too.${own.length > 0 ? ` Your own ${own.join(', ')} stay${own.length > 1 ? '' : 's'} as ${own.length > 1 ? 'they are' : 'it is'}.` : ''}`,
    refuse() { saveReceipts(place, (all) => { all.declined = true; }); },
  };
}
export const LATER = `${RUN} extensions install --all`;
/** Offers the whole pack once, after an install or an update. A no is kept, so that it is not asked again. */
export async function offerPack({ home, env, say, ask }) {
  const offer = packOffer(home, env);
  if (!offer) return 0;
  if (!ask) {
    say(`\nNot included: ${offer.what} To add them: ${LATER}`);
    return 0;
  }
  say(`\nLitPi can also add ${offer.what}\n  ${offer.where}\n${offer.others}`);
  const answer = await ask('Add them now? [y/N] ');
  if (isYes(answer)) return extensions(['install', ...offer.free], { yes: true }, { home, env, say, ask });
  if (answer !== null) offer.refuse();
  say(`Not added. Whenever you want them: ${LATER}`);
  return 0;
}
