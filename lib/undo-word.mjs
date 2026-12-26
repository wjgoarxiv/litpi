// `lit undo` and `lit undo yes`: when a picture is taken, where it is kept, what the user is shown, and who may do what
// at the same time. How files are copied and put back is in undo.mjs.
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import { readState, updateState } from './state.mjs';
import { askGit, compare, LIMITS, putBack, readPicture, take, why } from './undo.mjs';

const DAYS_30 = 30 * 86_400_000;
const CLAIM = 10 * 60_000; // how long an undo may hold the project
const number = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;
const plain = (text) => text.replace(/\p{Cc}/gu, '?');
const some = (names, most) => names.slice(0, most).map(plain).join(', ') + (names.length > most ? `, +${names.length - most} more` : '');
const at = (time) => { const text = String(new Date(time)); return `${text.slice(8, 10)} ${text.slice(4, 7)} ${text.slice(16, 21)}`; };
const home = (path) => plain(path.startsWith(homedir() + sep) ? `~${path.slice(homedir().length)}` : path);
const folders = (dir) => { try { return readdirSync(dir, { withFileTypes: true }).filter((one) => one.isDirectory()).map(({ name }) => join(dir, name)); } catch { return []; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/** Whether files of the project are being put back now, here or in another program. */
export const undoing = ({ undo }) => Boolean(undo) && Date.now() - undo.at < CLAIM && alive(undo.pid);
/** Ends the run of a state and keeps what an undo has to know of it. */
export function endRun(state) {
  const { id, plan, steps } = state.run;
  state.ended = { id, plan, at: Date.now(), ran: steps.filter(({ status }) => ['running', 'done'].includes(status)).map(({ command }) => command) };
  delete state.run;
}

/** folder(cwd) is the state folder of a project; working(cwd) says whether an approved step runs in this program. */
export function createUndo({ folder, working, limits = LIMITS }) {
  const taking = new Map(); // the picture that is being taken, by project
  const shown = new Map(); // what the last list of a session said
  const told = new Map(); // what the agent of a session has yet to hear
  const root = (cwd) => join(folder(cwd), '..', '..');
  const pictures = (cwd) => join(root(cwd), 'pictures', basename(folder(cwd)));

  /** Removes the pictures of earlier runs here, and those of other projects that are old and belong to no open run. */
  function tidy(cwd, id) {
    for (const project of folders(join(pictures(cwd), '..'))) {
      for (const picture of folders(project)) {
        try {
          if (project === pictures(cwd) ? basename(picture) === id : Date.now() - (readPicture(picture)?.taken ?? statSync(picture).mtimeMs) < DAYS_30
            || readState(join(root(cwd), 'projects', basename(project))).run?.id === basename(picture)) continue;
          rmSync(picture, { recursive: true, force: true });
        } catch { /* it stays until the next start */ }
      }
    }
  }
  async function picture({ cwd, say }, run) {
    const slow = setTimeout(() => {
      try { say('LitPi: copying the files first, so that "lit undo" can put them back.'); } catch { /* the session is gone */ }
    }, 1000);
    try {
      tidy(cwd, run.id);
      const top = realpathSync(cwd);
      const places = [...new Set([top, ...run.charter.map(({ repo }) => repo)])].filter((place) => lstatSync(place, { throwIfNoEntry: false })?.isDirectory());
      mkdirSync(pictures(cwd), { recursive: true, mode: 0o700 });
      const own = realpathSync(root(cwd));
      if (places.some((place) => `${own}${sep}`.startsWith(place + sep))) throw new Error('the project holds LitPi\'s own folder');
      const repos = places.map((place) => ({ place, head: askGit(place, 'rev-parse', '-q', '--verify', 'HEAD')?.text.trim(), branch: askGit(place, 'symbolic-ref', '-q', '--short', 'HEAD')?.text.trim() }));
      const { files, left } = await take(join(pictures(cwd), run.id), places, { limits, always: [join(top, run.plan)], about: { id: run.id, plan: run.plan, started: run.started, repos } });
      return `"lit undo" can put ${number(files.length, 'file')} back as ${files.length === 1 ? 'it is' : 'they are'} now.${left.length > 0 ? ` Not covered: ${some(left.map((path) => relative(top, path)), 5)}.` : ''}`;
    } catch (error) {
      return `"lit undo" will not work for this run: ${why(error)}.`;
    } finally { clearTimeout(slow); }
  }

  /** What stands against changing files now, or null. */
  function against(state, { cwd, idle }) {
    const { run } = state;
    if (undoing(state)) return state.undo.pid === process.pid ? 'an undo is running already.' : 'another session is putting the files back.';
    if (working(cwd)) return 'an approved step is still running. Wait until it is done.';
    if (run?.status === 'active') return `${run.plan} is running. Type "lit pause" first, and "lit undo yes" when the agent has stopped.`;
    if (idle === false) return 'the agent is still working. Wait until it stops, or stop it, and type "lit undo yes" again.';
    const lost = run?.steps.find(({ status }) => status === 'running');
    return lost ? `step ${lost.id} was started and has not reported back: ${plain(lost.command)}\nWhen it is surely over, type "lit cancel" and then "lit undo".` : null;
  }
  /** The picture of the last run, or null. */
  function last(cwd, { run, ended }) {
    const id = (run ?? ended)?.id;
    const found = folders(pictures(cwd)).map((path) => ({ path, about: readPicture(path) })).filter(({ about }) => about && (!id || about.id === id));
    return found.sort((a, b) => b.about.taken - a.about.taken)[0] ?? null;
  }
  function list(cwd, { run, ended }, { about, changed, gone, made, stays, left }) {
    const top = realpathSync(cwd);
    const group = (label, paths) => paths.length > 0 && `  ${label} (${paths.length}): ${some(paths.map((path) => relative(top, path)), 20)}`;
    const late = run || !ended ? [] : changed.map(({ path }) => path).filter((path) => Math.floor(lstatSync(path, { throwIfNoEntry: false })?.mtimeMs) > ended.at);
    const commits = about.repos.flatMap(({ place, head, branch }) => {
      const count = Number(askGit(place, 'rev-list', '--count', head ? `${head}..HEAD` : 'HEAD')?.text ?? 0);
      const now = askGit(place, 'symbolic-ref', '-q', '--short', 'HEAD')?.text.trim();
      const name = place === top ? 'the project' : relative(top, place);
      return [
        count > 0 && `  ${number(count, 'commit')} since the start ${count === 1 ? 'stays' : 'stay'} on ${now ?? 'no branch'}${about.repos.length > 1 ? ` in ${name}` : ''}, and what is staged stays staged. Git will show the files as changed.`,
        now !== branch && `  Look twice: ${name} is on ${now ?? 'no branch'} now, and the run started on ${branch ?? 'no branch'}. The branch stays as it is now.`,
      ];
    });
    const ran = run ? run.steps.filter(({ status }) => status === 'done').map(({ command }) => command) : ended?.ran;
    return [
      `undo ${about.plan}, started ${at(about.started)}. Nothing has changed yet.`,
      group('put back', changed.map(({ path }) => path)), group('bring back', gone.map(({ path }) => path)), group('move away, made since the start', made),
      group('edited after the run ended, look twice', late), group('stays, made after the run ended', stays), group('not covered', left),
      ...commits,
      !ran ? '  It is not known which approved steps ran. What they did elsewhere is not taken back.' : ran.length > 0 && `  These approved steps ran and are not taken back: ${ran.map(plain).join(' ; ')}`,
      `  LitPi cannot tell your own edits during the run from the agent's. What the files hold now goes to ${home(join(root(cwd), 'put-aside'))}.`,
    ].filter(Boolean).join('\n');
  }

  async function answer(event, yes) {
    const { cwd, session, say } = event;
    let state;
    try { state = readState(folder(cwd)); } catch (error) { return say(`${error.message}. "lit cancel" moves it out of the way; type "lit undo" after that.`); }
    const found = last(cwd, state);
    if (!found) return say('LitPi: there is no picture of the files from before a plan here, so there is nothing to undo.');
    const { plan } = found.about;
    const look = () => compare(found.path, { ended: state.run ? undefined : state.ended?.at, limits });
    const empty = ({ changed, gone, made }) => changed.length + gone.length + made.length === 0;
    const show = (diff, before = '') => {
      if (empty(diff)) return say(`LitPi: the files are as they were before ${plan}, so there is nothing to undo.`);
      const held = against(state, event);
      say(`LitPi: ${before}${list(cwd, state, diff)}\n${held ? `Not yet: ${held}` : '"lit undo yes" does this.'}`);
      shown.set(session, diff.seen);
      return undefined;
    };
    if (!yes) return show(await look());

    let held;
    state = await updateState(folder(cwd), (now) => {
      held = against(now, event);
      return held ? null : { ...now, undo: { pid: process.pid, at: Date.now() } };
    });
    if (held) return say(`LitPi: nothing was undone: ${held}`);
    const release = () => updateState(folder(cwd), (now) => { delete now.undo; return now; });
    let aside;
    try {
      const diff = await look();
      const known = shown.get(session);
      if (empty(diff) || known !== diff.seen) {
        state = await release();
        return show(diff, known === undefined ? '' : 'something on the list changed since you saw it.\n');
      }
      shown.delete(session);
      await updateState(folder(cwd), (now) => {
        if (now.run) endRun(now);
        return now;
      });
      mkdirSync(join(root(cwd), 'put-aside'), { recursive: true, mode: 0o700 });
      aside = mkdtempSync(join(root(cwd), 'put-aside', `${basename(cwd)}-${new Date().toISOString().slice(0, 10)}-`));
      const { back, moved, skipped } = await putBack(found.path, aside, diff);
      told.set(session, `LitPi: the user undid the run of ${plan}: the files are as they were before it. Read a file again before you change it, and do not do that work again unless the user asks.`);
      say([
        `LitPi: the files are back as they were before ${plan}${skipped.length > 0 ? `, except ${skipped.length}` : ''}. ${number(back, 'file')} came back, and ${moved} moved to ${home(aside)}. LitPi never deletes that folder.`,
        ...skipped.slice(0, 20).map(([path, reason]) => `  not changed: ${plain(relative(realpathSync(cwd), path))}: ${plain(reason)}`),
      ].join('\n'));
    } catch (error) {
      const { back = 0 } = error.done ?? {};
      say(`LitPi: the undo stopped: ${why(error)}. ${number(back, 'file')} came back.${aside ? ` What was moved is in ${home(aside)}.` : ''} "lit undo" shows what is left to do.`);
    } finally { await release(); }
    return undefined;
  }

  return {
    /** Takes the picture for a new run and answers what to tell the user of it. */
    async begin(event, run) {
      const work = picture(event, run);
      taking.set(event.cwd, work);
      try { return await work; } finally { taking.delete(event.cwd); }
    },
    ready: (cwd) => taking.get(cwd),
    /** Large projects take longer than a program waits for a prompt, so this runs on its own; `work` settles when it is done. */
    word(event, yes) {
      const work = answer(event, yes).catch((error) => { try { event.say(`LitPi: nothing was undone: ${why(error)}.`); } catch { /* the session is gone */ } });
      return { handled: true, work };
    },
    news(session) {
      const text = told.get(session);
      told.delete(session);
      return text;
    },
  };
}
