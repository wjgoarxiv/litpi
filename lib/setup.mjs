// `npx @litfamily/litpi install`, `update` and `uninstall`. LitPi copies nothing into pi or oh-my-pi itself: each has its
// own command for a package, and those are run here, after they were shown.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { asker, isYes } from './ask.mjs';
import { extensions, LATER, look, offerPack, packOffer } from './extras.mjs';
import { MODEL, modelsOf } from './helper-model.mjs';
import { find, HOSTS, linesOf, quietly, reasonOf, run, RUN, VERSION } from './hosts.mjs';
import { addIconFont, iconFontPlan, ownIconFont, removeIconFont } from './icon-font.mjs';
import { sweepPanes } from './pane.mjs';
import { glyphs, roundState, savedRound, saveRound } from './round.mjs';
import { readState, settingsDir, ternDir, updateState } from './state.mjs';
import { STYLES } from './style.mjs';
import { changeList, LIST_LATER, listStep, lookList, refuseList } from './tern.mjs';

const PERCENT = /^(?:off|[1-9]|[1-8]\d|9[0-5])$/u;

/** The commands one program needs for a word, as lists of its own words. */
function steps(word, { program, copies, install, update, uninstall }) {
  if (word === 'uninstall') return program === 'pi' ? copies.map(({ at, npm }) => uninstall(npm ? undefined : at)) : [uninstall()];
  // The programs' own update skips a version that is pinned; an install takes the pin away.
  if (word === 'update') return [copies.some(({ pinned }) => pinned) ? install : update];
  // The old copy goes last, so that a failed download leaves it in place. oh-my-pi replaces a linked folder by itself.
  return [install, ...(program === 'pi' ? copies.filter(({ npm }) => !npm).map(({ at }) => uninstall(at)) : [])];
}

const homeOf = (home, env) => env.LITPI_HOME || join(home, '.litpi');
/** Whether this terminal gets round ends. `fontWhy` is why the icon font could not be added. */
export const roundNow = (home, env, fontWhy) => roundState(env, { saved: savedRound(settingsDir(homeOf(home, env))), home, fontWhy });
/** One line for a program that reads the output. */
export const roundLine = ({ state, why, fix }) => `ROUND_ENDS: ${state} (${[why, fix].filter(Boolean).join('; ')})`;

const older = (one, other) => one.localeCompare(other, 'en', { numeric: true }) < 0;

/** Answers the exit code. `flags` are those of the command line; `ask` is null where nobody can answer, `ui` where no screens are. */
export async function setup(word, flags = {}, { home = homedir(), env = process.env, say = console.log, ask = asker(env), ui = null } = {}) {
  if (flags['auto-handoff'] !== undefined && !PERCENT.test(flags['auto-handoff'])) throw new Error('--auto-handoff takes a percent from 1 to 95, or off');
  if (flags.style !== undefined && flags.style !== 'off' && !Object.hasOwn(STYLES, flags.style)) throw new Error(`--style takes ${Object.keys(STYLES).join(', ')} or off`);
  if (flags['helper-model'] !== undefined && flags['helper-model'] !== 'same' && !MODEL.test(flags['helper-model'])) throw new Error('--helper-model takes provider/model, or same for the model of the conversation');
  if (flags['round-ends'] !== undefined && !['round', 'square'].includes(flags['round-ends'])) throw new Error('--round-ends takes round or square');
  const short = (text) => (ui ? text.replaceAll(home, '~') : text);
  if (ui) say = ui.note;
  if (ui && word === 'install') ui.open(`Settings go into ${short(homeOf(home, env))}. You see the plan before anything runs.`);
  const all = HOSTS.map((host) => ({ ...host, name: ui ? host.title : host.program, file: find(host.program, env.PATH ?? ''), copies: host.copies(home, env) }));
  const named = all.filter(({ program }) => flags[program]);
  const absent = named.filter(({ file }) => !file);
  let hosts = all.filter((host) => host.file && (named.length === 0 || named.includes(host)));
  if (hosts.length === 0 || absent.length > 0) {
    const lacking = absent.length > 0 ? absent : all;
    say(`${lacking.map(({ program }) => program).join(' and ')} ${lacking.length > 1 ? 'were' : 'was'} not found on this computer. LitPi works inside pi or oh-my-pi. How to get ${lacking.length > 1 ? 'one' : 'it'}:\n${lacking.map(({ program, page }) => `  ${program.padEnd(4)} ${page}`).join('\n')}`);
    return 1;
  }
  if (word !== 'install') {
    for (const { program, copies } of hosts) if (copies.length === 0) say(`${program}: LitPi is not in it.`);
    hosts = hosts.filter(({ copies }) => copies.length > 0);
  }
  if (word === 'update') {
    for (const { program, copies } of hosts) for (const { at, npm } of copies) if (!npm) say(`${program}: LitPi runs from ${at}, which is updated by hand. "${RUN} install" puts the published package in its place.`);
    hosts = hosts.filter(({ copies }) => copies.some(({ npm }) => npm));
  }
  const settings = settingsDir(homeOf(home, env));
  const place = { home, env, settings };
  const { state: listState, why: listWhy } = await lookList(place);
  if (hosts.length === 0) {
    if (word === 'uninstall' && ['in', 'old'].includes(listState)) say(`The list of chats is still in Tern. "${RUN} tern uninstall" takes it out.`);
    return word === 'uninstall' ? 0 : 1;
  }
  if (word === 'install') for (const { program, copies } of hosts) for (const { at, npm } of copies) if (!npm) say(`${program} runs LitPi from ${at} now. The published package takes its place; the files there stay.`);

  const { handoff, style: styleBefore, helperModel: modelBefore, tern } = readState(settings);
  const usual = handoff?.on ? `${handoff.percent}` : 'off';
  let percent = flags['auto-handoff'];
  let style = flags.style;
  let model = flags['helper-model'];
  const failed = new Map(); // what a program said before it failed
  // Some versions of npx hand the user's `allow-scripts` on as if it was typed, and npm refuses that where a program installs a package.
  const fresh = Object.fromEntries(Object.entries(env).filter(([name]) => !/^npm_config_allow[_-]scripts$/iu.test(name)));
  fresh.npm_config_prefer_online = 'true'; // npm trusts its list of versions for minutes, and would keep the old one
  let font = { rows: [] };
  // The list in Tern goes with the last program that has LitPi. An older one is renewed, a new one waits for a yes.
  const wholly = word === 'uninstall' && all.every((host) => hosts.includes(host) || host.copies.length === 0);
  let listed = word === 'uninstall' ? wholly && ['in', 'old'].includes(listState) : listState === 'old';
  const listNew = word !== 'uninstall' && listState === 'out' && !tern?.no;
  let listNo = false;
  let listRow = listState === 'kept' ? ['note', listWhy] : listNew ? ['note', `not added. Later: ${LIST_LATER}`] : null;
  const names = () => hosts.map(({ name }) => name).join(' and ');
  const jobs = () => {
    const list = hosts.flatMap((host) => steps(word, host).map((words) => ({
      name: host.name, text: [host.program, ...words].join(' '),
      async work() {
        if (failed.has(host)) return 'note';
        const { ok, output } = ui ? await quietly(host.file, words, { env: fresh }) : { ok: run(host.file, words, fresh) };
        if (!ok) failed.set(host, output);
        return ok ? 'ok' : 'fail';
      },
    })));
    // Only a font that is fetched or taken out is a step; about any other the line on the round ends says enough.
    const plan = word === 'uninstall' ? ownIconFont({ home, env }) && 'The font that LitPi added goes away.' : /^The font.*/u.exec(iconFontPlan({ home, env }))?.[0];
    if (plan) list.push({
      name: 'icon font', text: short(plan),
      async work() {
        const { status, why, path } = await (word === 'uninstall' ? removeIconFont : addIconFont)({ home, env });
        const kind = /added|removed/u.test(status) ? 'ok' : 'note';
        font = { why: status === 'failed' ? why : undefined, rows: [[kind, 'icon font', short([status, path, why].filter(Boolean).join(', '))]] };
        return kind;
      },
    });
    if (listed) list.push({
      name: 'list in Tern', text: short(listStep(word === 'uninstall' ? 'in' : listState)),
      async work() {
        if (failed.size > (word === 'uninstall' ? 0 : hosts.length - 1)) return 'note'; // the list comes and goes only together with LitPi
        listRow = await changeList(word === 'uninstall' ? word : 'install', place);
        return listRow[0];
      },
    });
    return list;
  };
  if (!ui || flags['dry-run']) say(`To ${word} LitPi:\n${jobs().map(({ text }) => `  ${text}`).join('\n')}`);
  if (flags['dry-run']) {
    say('Nothing was changed.');
    return 0;
  }

  const stopped = () => { say(`${ui ? '' : '\n'}Stopped. Nothing was changed.`); return 1; };
  const offer = ui && word !== 'uninstall' ? packOffer(home, env) : null;
  let adds = null;
  if (word === 'install' && !flags.yes && !ui && !ask) {
    say(`Nothing was changed, because there is no terminal to ask in. Add --yes to go on, or --agent for a guide.`);
    return 0;
  }
  const asks = word === 'install' && !flags.yes;
  const offers = ui && asks && model === undefined ? await Promise.all(hosts.map(async (host) => ({ host, models: await modelsOf(host, env) }))) : [];
  const questions = [
    asks && hosts.length > 1 && named.length === 0 && (async (step) => {
      let answer;
      if (ui) {
        const about = ({ file, copies: [copy] }) => `${copy ? `has LitPi ${copy.version ?? 'from a folder'}` : 'no LitPi yet'} · ${short(file)}`;
        answer = await ui.choose({ name: 'Programs', title: 'Where should LitPi go?', step, text: 'Both are on this computer.', options: [{ value: '', label: 'both', about: names() }, ...hosts.map((host) => ({ value: host.program, label: host.name, about: about(host) }))] });
      } else do answer = await ask('Add it to which program: both, pi or omp? [both] '); while (answer !== null && !/^(?:both|pi|omp)?$/iu.test(answer));
      if (/pi|omp/iu.test(answer ?? '')) hosts = hosts.filter(({ program }) => program === answer.toLowerCase());
      return answer;
    }),
    asks && percent === undefined && (async (step) => {
      if (ui) percent = await ui.dial({ name: 'Handoff note', title: 'When should a handoff note be written?', step, initial: usual, text: 'Before a long session fills the context, the agent can write down where the work stands.' });
      else do percent = await ask(`Write a handoff note by itself when this much of the context is used: 1 to 95 percent, or off? [${usual}] `); while (percent && !PERCENT.test(percent));
      return percent;
    }),
    listNew && !flags.yes && (ui || ask) && (async (step) => {
      const about = 'It shows every pi and oh-my-pi chat of the window: what it does, and which one waits for you.';
      const answer = ui ? await ui.choose({ name: 'List in Tern', title: 'List the chats in the sidebar of Tern?', step, initial: 1, text: about, yesNo: ['Tern copies a small plugin', 'nothing is added to Tern'] })
        : await ask(`${about}\nAdd this list to the sidebar of Tern? [y/N] `);
      listed = ui ? answer : isYes(answer);
      listNo = !listed;
      return answer;
    }),
    ui && asks && style === undefined && (async (step) => {
      const names = Object.keys(STYLES);
      style = await ui.choose({
        name: 'Answers', title: 'How should the answers be worded?', step, initial: names.indexOf(styleBefore) + 1, text: 'This is about what the agent says to you, not about its code. "lit style" changes it later.',
        options: [{ value: 'off', label: 'as they come', about: 'the way your model talks' }, ...names.map((value) => ({ value, ...STYLES[value] }))],
      });
      return style;
    }),
    offers.some(({ models }) => models.length > 0) && (async (step) => { // the programs name only what the user is signed in to
      const lists = offers.filter(({ host }) => hosts.includes(host));
      const all = [...new Set(lists.flatMap(({ models }) => models))];
      if (all.length === 0) return undefined;
      const makerOf = (one) => one.slice(0, one.indexOf('/'));
      const where = (fits) => { const inside = lists.filter(({ models }) => models.some(fits)); return inside.length === lists.length ? '' : `only in ${inside.map(({ host }) => host.name).join(' and ')}`; };
      const makers = [...new Set(all.map(makerOf))].map((value) => {
        const count = all.filter((one) => makerOf(one) === value).length;
        return { value, label: value, about: [`${count} model${count === 1 ? '' : 's'}`, where((one) => makerOf(one) === value)].filter(Boolean).join(', ') };
      });
      const before = modelBefore ? makers.findIndex(({ value }) => value === makerOf(modelBefore)) + 1 : 0;
      const maker = await ui.choose({
        name: 'Helpers', title: 'Whose model should the helpers use?', step, initial: before,
        text: `Helpers share a large review.${hosts.some(({ program }) => program === 'pi') ? ' In pi they can also take other parts of the work.' : ''} These are the providers you are signed in to in ${names()}.`,
        options: [{ value: 'same', label: 'same as the conversation', about: '' }, ...makers],
      });
      if (maker === null || maker === 'same') return (model = maker);
      const own = all.filter((one) => makerOf(one) === maker);
      model = own.length === 1 ? own[0] : await ui.choose({
        name: 'Helper model', title: `Which model of ${maker}?`, step, initial: Math.max(0, own.indexOf(modelBefore)), text: 'A smaller model costs less, a larger one finds more.',
        options: own.map((value) => ({ value, label: value.slice(maker.length + 1), about: where((one) => one === value) })),
      });
      return model;
    }),
    offer && !flags.yes && (async (step) => {
      adds = await ui.choose({
        name: 'Extra skills', title: 'Add the extra skills too?', step, initial: 1, text: `${offer.what} They come ${short(offer.where)}. ${offer.others}`,
        yesNo: ['added with LitPi', 'the agent asks when it needs one'],
      });
      return adds;
    }),
  ].filter(Boolean);
  for (const [k, question] of questions.entries()) if (await question(questions.length > 1 ? `${k + 1}/${questions.length}` : '') === null) return stopped();

  const list = jobs();
  let skills = offer ? [['note', 'extra skills', `not added. Later: ${LATER}`]] : [];
  if (adds) list.push({
    name: 'extra skills', text: short(offer.where),
    async work() {
      const why = await extensions(['install', ...offer.free], { yes: true }, { home, env, say() {} }).then(() => null, ({ message }) => message);
      skills = [[why ? 'fail' : 'ok', 'extra skills', why ?? `${offer.free.length} added`]];
      return skills[0][0];
    },
  });
  if (!ui) for (const { text, work } of list) { say(`\n$ ${text}`); await work(); }
  else if (!await ui.work({ title: `To ${word} LitPi`, steps: list, waits: asks })) return stopped();
  if (adds === false) offer.refuse();
  if (listNo) await refuseList(place);
  // What the programs' own files say now, and not what was hoped for or how a command ended.
  const inNow = new Map(hosts.map((host) => [host, HOSTS.find(({ program }) => program === host.program).copies(home, env)]));
  const odd = new Map(); // ended with an error, although everything is in place
  for (const [host, output] of word === 'uninstall' ? [] : [...failed]) {
    const now = inNow.get(host);
    if (!now.every(({ npm }) => npm) || !now.some(({ version }) => version && !older(version, VERSION))) continue;
    odd.set(host, output);
    failed.delete(host);
  }
  if (percent && percent !== usual && failed.size < hosts.length) await updateState(settings, (state) => ({ ...state, handoff: percent === 'off' ? { ...state.handoff, on: false } : { on: true, percent: Number(percent) } }));
  if ((style ?? model) !== undefined && failed.size < hosts.length) {
    await updateState(settings, (state) => ({ ...state, ...(style && { style: style === 'off' ? null : style }), ...(model && { helperModel: model === 'same' ? null : model }) }));
  }

  const rows = hosts.map((host) => {
    const now = inNow.get(host);
    const [before, after] = [host.copies, now].map((copies) => copies.find(({ npm }) => npm)?.version);
    const there = word === 'uninstall' ? now.length > 0 : now.some(({ npm }) => npm);
    const text = word === 'uninstall' ? `LitPi is ${there ? 'still in it' : 'out'}` : there ? `LitPi ${after ?? ''} is in${before && before !== after ? ` (it was ${before})` : ''}` : 'LitPi is not in it';
    if (there === (word === 'uninstall') && !failed.has(host)) failed.set(host, '');
    const late = word !== 'uninstall' && !failed.has(host) && after && older(after, VERSION);
    if (late) failed.set(host, '');
    const said = reasonOf(failed.get(host) ?? odd.get(host) ?? ''); // nothing where the program spoke for itself
    const why = late ? `npm does not hand out ${VERSION} here yet. Try again in a few minutes` : said;
    const because = why ? `: ${short(why)}` : '';
    if (!failed.has(host)) return ['ok', host.name, odd.has(host) ? `${text}, although ${host.program} ended with an error${because}` : text];
    return ['fail', host.name, `${there && word !== 'uninstall' ? `still LitPi ${after ?? ''}` : text}${because}`];
  });
  const bad = failed.size > 0;
  if (percent) rows.push(['ok', 'handoff note', percent === 'off' ? 'only when you type lit handoff' : `at ${percent}% of the context`]);
  if (style) rows.push(['ok', 'answers', style === 'off' ? 'as your model words them' : `${STYLES[style].label}: ${STYLES[style].about}`]);
  if (model) rows.push(['ok', 'helper model', model === 'same' ? 'the one of the conversation' : model]);
  else if (offers.length > 0) rows.push(['note', 'helper model', `the one of the conversation. To choose another, sign in to a provider in ${names()} first`]);
  rows.push(...font.rows);
  if (listRow) rows.push([listRow[0], 'list in Tern', short(listRow[1])]);
  let round = null;
  if (word === 'uninstall') {
    if (wholly && !bad) sweepPanes(ternDir(homeOf(home, env)), -Infinity); // whatever their age
    const left = Object.entries(look(home, env)).filter(([, state]) => ['ok', 'changed'].includes(state)).map(([id]) => id);
    rows.push(['note', 'stays', `${short(homeOf(home, env))}, and plans/ in your projects. You can delete them.`]);
    if (left.length > 0) rows.push(['note', 'stays too', `the added skills: ${left.join(', ')}. "${RUN} extensions remove <skill>" takes one out.`]);
  } else {
    if (flags['round-ends']) await saveRound(settings, env, flags['round-ends']);
    round = roundNow(home, env, font.why);
    if (ui && flags['round-ends']) ui.round = round.state !== 'square';
    // Also where the terminal should draw them: an old version of it does not, and only the user sees that.
    if (ui && !flags.yes && !flags['round-ends'] && (round.ask || (round.state === 'ready' && !glyphs(env)))) {
      const answer = await ui.choose({
        name: 'Round ends', title: 'Are both ends of this pill round?', extra: [[], ui.pill()],
        initial: round.state === 'square' ? 1 : 0, // Enter without a look must not bring boxes
        text: 'LitPi draws ends like these where the terminal shows them.',
        yesNo: ['both ends are half circles', 'boxes or something else'],
      });
      if (answer !== null) {
        await saveRound(settings, env, answer ? 'round' : 'square');
        ui.round = answer;
        round = roundNow(home, env);
      }
    }
    if (ui) {
      rows.push(round.state === 'ready' ? ['ok', 'round ends', ui.pill()] : ['note', 'round ends', `square: ${round.why}. To change it, ${round.fix}`]);
      rows.push(...skills);
    }
  }
  // One program that failed is best tried by its own command, where everything it says can be read.
  const [alone, ...others] = failed;
  const byHand = alone?.[1] && others.length === 0 ? [alone[0].program, ...steps(word, alone[0])[0]].join(' ') : null;
  const again = `Quit ${names()} if open, start again and type`;
  if (ui) {
    for (const [{ name }, output] of [...failed, ...odd]) if (output) ui.lines([`What ${name} said:`, ...linesOf(output).slice(-24)]);
    if (bad) ui.card({ title: 'Not everything went well', state: 'fail', label: 'NOT DONE', rows, last: 'To try again:', command: byHand ?? `${RUN} ${word}` });
    else ui.card({ title: { install: 'LitPi is in', update: 'LitPi is up to date', uninstall: 'LitPi is out' }[word], rows, ...(round ? { last: again, command: 'lit doctor' } : { last: `Quit ${names()} if open.`, sun: false }) });
    if (round && flags.yes) ui.lines([roundLine(round)]); // perhaps an agent with a terminal of its own reads it
    return rows.some(([kind]) => kind === 'fail') ? 1 : 0;
  }
  say(`\n${rows.map(([, name, text]) => `${name}: ${text}`).join('\n')}`);
  if (bad) {
    say(`Not done: ${[...failed.keys()].map(({ program }) => `${program} ${word}`).join('; ')}. The message above says why.`);
    return 1;
  }
  const listBad = listRow?.[0] === 'fail' ? 1 : 0;
  if (word === 'uninstall') return listBad;
  const code = await offerPack({ home, env, say, ask: flags.yes ? null : ask });
  say(`\n${again}: lit doctor\n${roundLine(round)}`);
  return code || listBad;
}
