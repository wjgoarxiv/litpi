import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ternOf } from '../lib/tern.mjs';

// The list in the sidebar of a real Tern without a window, with no settings and none of the user's plugins.
// LITPI_TERN_SHOTS=<folder> keeps the pictures.
const TERN = ternOf({ PATH: process.env.PATH });
const skip = !TERN && 'no Tern here';
const PLUGIN = fileURLToPath(new URL('../tern', import.meta.url));
const CHAT = fileURLToPath(new URL('./fixtures/tern-chat.mjs', import.meta.url));

/** Plays a scene, once light and once dark. CHAT(name, pane) in it types what starts one of `chats`; Tern numbers the panes 2, 4, 6... */
function play(name, scene, chats, { before, edit, homes } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'litpi-tern-')));
  const [home, out] = [join(root, homes ? '.litpi' : 'litpi'), process.env.LITPI_TERN_SHOTS ?? join(root, 'out')];
  mkdirSync(join(home, 'tern'), { recursive: true });
  before?.(home);
  const plugin = join(root, 'plugin');
  cpSync(PLUGIN, plugin, { recursive: true });
  edit?.(plugin);
  for (const [id, { program = 'pi', ...about }] of Object.entries(chats)) {
    const file = join(root, id);
    writeFileSync(file, `#!/bin/sh\nexec '${process.execPath}' '${CHAT}' '${home}' ${program} '${JSON.stringify(about)}' "$1"\n`, { mode: 0o755 });
    scene = scene.replaceAll(new RegExp(`CHAT\\(${id}, (\\d+)\\)`, 'gu'), `type "${file} $1"\nkey Enter\nexpect "is here"`);
  }
  const file = join(root, `${name}.txt`);
  writeFileSync(file, `size 1100 700\nready\ntabs vertical\n${scene.replaceAll('ROOT', root)}`);
  const { TERN_PANE, TERN_PANE_SOCKET, TERN_WINDOW_KEY, ...env } = process.env;
  const { status, stdout, stderr } = spawnSync(TERN, ['plugin', 'test', plugin, file, '--out', out], { cwd: root, encoding: 'utf8', env: { ...env, HOME: root, LITPI_HOME: home, ...homes?.(root), TERN_CONFIG_DIR: join(root, 'c'), TERN_DAEMON_SOCKET: join(root, 'd.sock') } });
  const files = readdirSync(join(home, 'tern'));
  assert.equal(status, 0, `${stdout}${stderr}\nfiles: ${files.join(' ')}\n${root}`);
  assert.doesNotMatch(stdout + stderr, /style sheet has errors|plugin handler failed/u);
  return { files };
}

// What a program of its own look tells Tern: a chat with one line in it. An agent block waits for that.
const SURFACE = [['o', { id: 's1', mode: 'inline', chat: true }], ['f', { sf: 's1', s: 1, ops: [['add', 'main', 's1', null, { id: 'main', k: 'text', p: { text: 'hello' } }]] }]]
  .map(([kind, what]) => `\u001b_tsp;${kind};${JSON.stringify(what)}\u001b\\`).join('');
const MINUTE = 60000;
const HALF = MINUTE / 2; // away from the edge between two minutes
const TAB = 'tab new\nready\n';
const says = (text, stopReason = 'stop') => ['agent_end', { messages: [{ role: 'assistant', stopReason, content: [{ type: 'text', text }] }] }];
const RUN = { name: 'signup-page', done: 2, total: 5, next: '3. Show an error', waiting: 0, waitsForX: false, mine: true, paused: false };
const asks = { cwd: '/work/shop', title: 'π - shop', ago: 4 * MINUTE + HALF, percent: 86, events: [['turn_start'], says('All rows are in.\n\n**Shall I use `CSV` for the export?**')] };
const works = { cwd: '/work/signup', run: RUN, events: [['input', { text: 'lit start plans/signup-page.md' }], ['turn_start'], ['tool_execution_start', { toolCallId: 'h', toolName: 'task', args: { tasks: [{ name: 'code' }, { name: 'tests' }] } }], ['tool_execution_update', { toolCallId: 'h', toolName: 'task', partialResult: { details: { progress: [{ id: 'code', status: 'running' }, { id: 'tests', status: 'running' }] } } }]] };
const broke = { cwd: '/work/api', title: 'π - api', ago: 3 * MINUTE + HALF, events: [['turn_start'], says('', 'error')] };
const ready = { cwd: '/work/docs', title: 'π - docs', ago: 12 * MINUTE + HALF, events: [['turn_start'], says('Done.')] };
const rests = { cwd: '/work/notes', title: 'π - notes' };

test('in Tern for Windows the list reads the files in WSL, and a WSL shell learns the number of its pane', { skip }, () => {
  const inWindows = (plugin) => writeFileSync(join(plugin, 'config.json'), JSON.stringify({ folder: join(plugin, '../.litpi/tern'), wsl: true }));
  const elsewhere = (root) => ({ HOME: join(root, 'windows'), USERPROFILE: join(root, 'windows'), LITPI_HOME: '' });
  play('wsl', `CHAT(asks, 2)\nwait 2500\nexpect-node ".chat.waiting"\n`, { asks }, { edit: inWindows, homes: elsewhere });
  // Without a window Tern takes the shell of SHELL; this one notes what it was given. One shell stands ready before Tern has
  // read the plugin, so only some of them can know.
  const given = (shell, edit) => {
    let note;
    play(`given-${shell}`, TAB, {}, { edit, homes(root) {
      note = join(root, 'given');
      writeFileSync(join(root, shell), `#!/bin/sh\necho "$WSLENV" >> '${note}'\nexec /bin/sh "$@"\n`, { mode: 0o755 });
      return { SHELL: join(root, shell), WSLENV: 'COLORTERM/u' };
    } });
    return readFileSync(note, 'utf8');
  };
  assert.match(given('wsl.exe', inWindows), /^TERN_PANE\/u:COLORTERM\/u\b/mu);
  for (const plain of [given('other.exe', inWindows), given('wsl.exe')]) assert.doesNotMatch(plain, /TERN_PANE/u);
});

test('the chats stand in the sidebar, those that need the user first, each with what it asks or how far it is', { skip }, () => {
  play('order', `CHAT(rests, 2)
${TAB}CHAT(works, 4)
${TAB}CHAT(ready, 6)
${TAB}CHAT(broke, 8)
${TAB}CHAT(asks, 10)
key Meta+1
wait 2500
shot chats
expect-node ".chat.waiting + .chat.failed + .chat.finished + .chat.working + .chat.resting"
expect-node ".chat.waiting[title='π - shop, waits for you, 4m: Shall I use CSV for the export?']"
expect-node ".chat.waiting .full[title='86% of the context is used']"
expect-node ".chat.failed[title='π - api, stopped with an error, 3m']"
expect-node ".chat.finished[title='π - docs, finished, 12m']"
expect-node ".chat.working .crew[title='code, tests']"
expect-node ".chat.resting[title='π - notes, rests']"
`, { rests, works, ready, broke, asks });
});

test('a plan with blocked rows says how many behind its count', { skip }, () => {
  play('blocked', `CHAT(works, 2)
${TAB}CHAT(stuck, 4)
wait 2500
shot chats
expect-node ".chat.working[title$=': work, 2/5 done']"
expect-node ".chat.working[title$=': work, 3/22 done, 18 blocked']"
`, { works, stuck: { ...works, run: { ...RUN, done: 3, total: 22, blocked: 18 } } });
});

test('a long question and helpers fit a narrow list and large letters', { skip }, () => {
  const long = { ...asks, title: 'π - shop - export of the invoices', events: [['turn_start'], says('Shall I write the invoices as CSV with a semicolon, or keep the file as it is now?')] };
  for (const [name, size, css] of [['narrow', 14, '.head, .chats { width: 140px; }'], ['large', 20, '']]) play(name, `ui-font-size ${size}
CHAT(works, 2)
${TAB}CHAT(long, 4)
wait 2500
shot chats
expect-node ".chat.waiting + .chat.working .crew[title='code, tests']"
`, { works, long }, { edit: (plugin) => appendFileSync(join(plugin, 'list.css'), css) });
});

test('a press on a chat and the command go to it; a finished one that was seen rests, also after a reload', { skip }, () => {
  play('visit', `CHAT(rests, 2)
${TAB}CHAT(ready, 4)
${TAB}CHAT(broke, 6)
${TAB}CHAT(asks, 8)
key Meta+1
wait 2500
click ".chat.finished"
wait 2500
expect "chat 4 is here"
expect-node ".chat.waiting + .chat.failed + .chat.resting + .chat.resting"
palette "Reload plugins"
key Enter
wait 2500
expect-node ".chat.waiting + .chat.failed + .chat.resting + .chat.resting"
plugins run plugin.litpi.next
wait 1500
expect "chat 8 is here"
plugins run plugin.litpi.next
wait 1500
expect "chat 6 is here"
`, { rests, ready, broke, asks });
});

test('the heading folds the list, and it stays folded after a reload', { skip }, () => {
  play('fold', `CHAT(asks, 2)
wait 2500
shot open
expect-node ".head[aria-expanded=true] + .chats .chat"
click ".head"
wait 1500
shot folded
expect-node ".head[aria-expanded=false]:last-child .sum.waits"
palette "Reload plugins"
key Enter
wait 2500
expect-node ".head[aria-expanded=false]:last-child"
`, { asks });
});

test('what was left behind is not shown and goes away, and the list goes with the last chat', { skip }, () => {
  const old = (more) => JSON.stringify({ version: 1, pane: 2, session: 'old', began: Date.now() - 60 * MINUTE, folder: 'old', state: 'waiting', since: 1, work: null, stage: null, done: null, total: null, question: 'Old?', helpers: [], percent: null, at: Date.now(), ...more });
  const { files } = play('left', `type "sleep 60"
key Enter
${TAB}CHAT(rests, 4)
wait 2500
shot one
expect-node ".chats > .chat.resting:only-child"
key Enter
ready
wait 2500
shot none
wait 60000
`, { rests }, { before(home) {
    writeFileSync(join(home, 'tern', '2.json'), old());
    writeFileSync(join(home, 'tern', '900.json'), old({ pane: 900, at: Date.now() - 25 * 60 * MINUTE }));
    writeFileSync(join(home, 'tern', '901.json'), old({ pane: 901 }));
    writeFileSync(join(home, 'tern', '902.json'), '{ half');
  } });
  assert.deepEqual(files.sort(), ['2.json', '901.json'], 'a fresh file may belong to another window');
});

test('a chat that was killed leaves the list, though its file and its screen are still there', { skip }, () => {
  const { files } = play('killed', `CHAT(dies, 2)
expect "illed"
${TAB}CHAT(rests, 4)
wait 2500
expect-node ".chats > .chat.resting:only-child"
`, { dies: { ...works, dies: true }, rests });
  assert.ok(files.includes('2.json'));
});

test('a pi chat stays in the list where the clock of Tern fell behind, as after a sleep of the computer', { skip }, () => {
  play('clock', `CHAT(pi, 2)
wait 2500
expect-node ".chats > .chat.working:only-child"
`, { pi: works }, { edit: (plugin) => change(plugin, 'window.luau', 'SLACK = 2000', 'SLACK = -600000') });
});

test('an oh-my-pi chat that Tern knows too stands there once, and one without LitPi stands there by what Tern knows', { skip }, () => {
  play('agents', `agent-command "ROOT/omp 4"
block agent
agent-command "ROOT/bare/omp"
block agent
wait 2500
shot chats
expect-node ".chat.waiting:first-child + .chat.resting:last-child"
expect-node ".chat.waiting[title='shop, waits for you, 4m: Shall I use CSV for the export?']"
`, { omp: { ...asks, program: 'omp', surface: SURFACE } }, { before(home) {
    mkdirSync(join(home, '../bare'));
    writeFileSync(join(home, '../bare/omp'), `#!/bin/sh\nprintf '%s' '${SURFACE}'\nsleep 60\n`, { mode: 0o755 });
  } });
});

test('a helper whose end was never heard leaves the list after two hours', { skip }, () => {
  play('helpers', `CHAT(before, 2)
${TAB}CHAT(after, 4)
wait 2500
expect-node ".chat.working:first-child > .crew:last-child"
expect-node ".chat.working:last-child > .line:last-child"
`, { before: { ...works, ago: 119 * MINUTE }, after: { ...works, ago: 121 * MINUTE } });
});

test('a pane that closes takes its file along', { skip }, () => {
  const { files } = play('close', `CHAT(works, 2)
${TAB}CHAT(asks, 4)
wait 2500
expect-node ".chat.waiting + .chat.working"
plugins run plugin.litpi.close
wait 2500
expect-node ".chats > .chat.working:only-child"
`, { works, asks }, { edit: (plugin) => appendFileSync(join(plugin, 'window.luau'), 'tern.command({ id = "close", title = "Close", run = function(cx) cx.layout:close(4) end })\n') });
  assert.deepEqual(files, ['2.json']);
});

/** Changes a text in a file of the plugin; one that is not there yet is left out when `must` is false. */
function change(plugin, name, from, to, must = true) {
  const text = readFileSync(join(plugin, name), 'utf8');
  assert.ok(!must || text.includes(from), from);
  writeFileSync(join(plugin, name), text.replaceAll(from, to));
}
/** A list that cannot draw a single chat, tried again after 15 seconds. */
function failing(plugin) {
  change(plugin, 'list.luau', 'RETRY = 60 * 1000', 'RETRY = 15000');
  change(plugin, 'list.luau', 'chat(list, row)\n', 'chat(list, row)\n\t\t\t\tif #model.rows == 1 then error("no drawing") end\n');
}

test('a drawing that failed is tried once more after a while', { skip }, () => {
  play('retry', `CHAT(works, 2)
wait 2500
${TAB}CHAT(asks, 4)
wait 18000
expect-node ".chat.waiting + .chat.working"
`, { works, asks }, { edit: failing });
});

test('a drawing that failed is forgotten after a quiet time, so the next one is tried again too', { skip }, () => {
  play('forget', `CHAT(works, 2)
wait 2500
${TAB}CHAT(asks, 4)
wait 18000
expect-node ".chat.waiting + .chat.working"
wait 60000
key Enter
ready
wait 2500
${TAB}CHAT(rests, 6)
wait 18000
expect-node ".chat.working + .chat.resting"
`, { works, asks, rests }, { edit(plugin) {
    failing(plugin);
    change(plugin, 'list.luau', 'QUIET = 10 * 60 * 1000', 'QUIET = 40000');
  } });
});

test('where the store of Tern cannot be read, the list stands all the same, and marks and folding work until a reload', { skip }, () => {
  play('store', `CHAT(ready, 2)
${TAB}CHAT(asks, 4)
wait 2500
expect-node ".chat.waiting + .chat.finished"
click ".chat.finished"
wait 2500
expect-node ".chat.waiting + .chat.resting"
click ".head"
wait 1500
expect-node ".head[aria-expanded=false]:last-child"
click ".head"
wait 1500
expect-node ".head[aria-expanded=true] + .chats .chat"
`, { ready, asks }, { edit: (plugin) => change(plugin, 'window.luau', 'local tern = require("tern")\n', 'local tern = require("tern")\ntern.fs.write(tern.plugin.data .. "/kv.json", "{ half")\n') });
});

test('the list reads the folder that the chats write to: under HOME, and on Windows under USERPROFILE', { skip }, () => {
  for (const [system, homes] of [
    ['posix', (root) => ({ LITPI_HOME: undefined, USERPROFILE: join(root, 'c') })],
    ['windows', (root) => ({ LITPI_HOME: undefined, HOME: join(root, 'c'), USERPROFILE: root })],
    ['empty', () => ({ LITPI_HOME: '' })],
  ]) {
    play(`home-${system}`, `CHAT(asks, 2)
wait 2500
expect-node ".chat.waiting"
`, { asks }, { homes, edit(plugin) {
      if (system === 'windows') change(plugin, 'place.luau', 'tern.runtime.os', '"windows"', false);
    } });
  }
});
