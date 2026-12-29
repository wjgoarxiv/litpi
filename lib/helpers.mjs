// pi has no helpers of its own, so LitPi adds a `task` tool: each helper is another pi process with an empty
// conversation. The helper loads LitPi too, and the run is known by its folder, so the same guard checks its calls.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readState, settingsDir } from './state.mjs';

const EXTENSION = fileURLToPath(new URL('../extensions/litpi.ts', import.meta.url));
const REVIEWER = new URL('../agents/litpi-reviewer.md', import.meta.url);
const READS = ['read', 'grep', 'find', 'ls', 'bash'];
const AT_ONCE = 5;
const MOST = 10;
const LONGEST = 50_000;

/** Set in a helper's environment: a helper starts no helpers and gets only the guard. */
export const HELPER = 'LITPI_HELPER';

/** How to start this same pi again. A compiled pi has no script on disk. */
function program() {
  const [, script] = process.argv;
  if (script && existsSync(script)) return [process.execPath, script];
  return /^(?:node|bun)(?:\.exe)?$/iu.test(basename(process.execPath)) ? ['pi'] : [process.execPath];
}

/** The model the user chose for the helpers, or null. Damaged settings are for `lit doctor` to tell. */
export const chosenModel = () => { try { return readState(settingsDir()).helperModel ?? null; } catch { return null; } };

/** The model for the helpers: the one the user chose at the install while it can be used, or else the one of the session. */
function modelFor({ model, modelRegistry }) {
  const chosen = chosenModel();
  if (!chosen) return { model };
  const cut = chosen.indexOf('/');
  const found = modelRegistry?.find(chosen.slice(0, cut), chosen.slice(cut + 1));
  return found && modelRegistry.hasConfiguredAuth(found) ? { model: found } : { model, lost: chosen };
}

function words({ agent, task }, context, ctx, tools) {
  const answer = ['--mode', 'json', '--print', '--no-session', '--extension', EXTENSION, ctx.isProjectTrusted?.() ? '--approve' : '--no-approve'];
  if (ctx.model) answer.push('--model', `${ctx.model.provider}/${ctx.model.id}`);
  if (ctx.thinkingLevel) answer.push('--thinking', ctx.thinkingLevel);
  if (agent === 'litpi-reviewer') {
    const text = readFileSync(REVIEWER, 'utf8').replace(/^---\n.*?\n---\n/su, '');
    answer.push('--append-system-prompt', text);
  }
  // Never more than the session itself has; the reviewer gets only what reads.
  const wanted = agent === 'litpi-reviewer' ? READS.filter((name) => tools.includes(name) || (tools.includes('bash') && name !== 'bash')) : tools;
  answer.push(...(wanted.length > 0 ? ['--tools', wanted.join(',')] : ['--no-tools']));
  return [...answer, '--', `Task: ${context ? `${context}\n\n` : ''}${task}`];
}

/** One helper from start to end: { text } with its last answer, or { error }. `called` hears each tool it uses, `spent` what each answer cost. */
function work(order, context, ctx, signal, tools, called, spent) {
  return new Promise((done) => {
    const [command, ...first] = program();
    let child;
    try {
      child = spawn(command, [...first, ...words(order, context, ctx, tools)], { cwd: ctx.cwd, env: { ...process.env, [HELPER]: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) { // an order that is too long or holds a NUL; the other helpers go on
      done({ error: error.message });
      return;
    }
    let rest = '';
    let errors = '';
    let last = null;
    let timer;
    let late;
    const line = (text) => {
      try {
        const { type, message, toolName } = JSON.parse(text);
        if (type === 'tool_execution_start') called(toolName);
        if (type === 'message_end' && message.role === 'assistant') {
          last = message;
          spent(message.usage?.cost?.total ?? 0);
        }
      } catch { /* not an event */ }
    };
    const stop = () => {
      child.kill('SIGTERM');
      timer = setTimeout(() => child.kill('SIGKILL'), 5000);
    };
    const end = (answer) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      done(answer);
    };
    child.stdout.setEncoding('utf8').on('data', (data) => {
      const lines = data.split('\n');
      lines[0] = rest + lines[0];
      rest = lines.pop();
      lines.forEach(line);
    });
    child.stderr.setEncoding('utf8').on('data', (data) => { errors = (errors + data).slice(-2000); });
    child.on('error', (error) => end({ error: error.message }));
    // Something the helper left running may keep its output open, so `close` alone could never come.
    child.on('exit', (code) => { late = setTimeout(finish, 1000, code); });
    child.on('close', finish);
    function finish(code) {
      clearTimeout(late);
      child.stdout.destroy();
      child.stderr.destroy();
      line(rest);
      const text = (last?.content ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('\n').trim();
      if (signal?.aborted) end({ error: 'stopped by the user' });
      else if (code !== 0 || ['error', 'aborted'].includes(last?.stopReason)) end({ error: last?.errorMessage || errors.trim() || `the helper ended with code ${code}` });
      else if (last?.stopReason === 'length') end({ error: `the answer broke off at the model's limit. What there is:\n${text}` });
      else end(text ? { text } : { error: 'the helper gave no answer' });
    }
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
}

const string = (description) => ({ type: 'string', description });
/** `active` tells the tools the session has now. */
export const taskTool = (active) => ({
  name: 'task',
  label: 'Helpers',
  description: 'Give separate parts of the work to helpers that run side by side, each with an empty conversation, and wait for their answers.',
  promptSnippet: 'Give separate parts to helpers that work side by side',
  parameters: {
    type: 'object',
    properties: {
      context: string('What every helper has to know'),
      tasks: {
        type: 'array',
        minItems: 1,
        maxItems: MOST,
        items: {
          type: 'object',
          properties: {
            name: string('A short name for the answer'),
            agent: { type: 'string', enum: ['task', 'litpi-reviewer'], description: 'litpi-reviewer does one look of a review and changes nothing; task does anything else' },
            task: string('The complete order'),
          },
          required: ['name', 'task'],
        },
      },
    },
    required: ['tasks'],
  },
  async execute(_id, { context, tasks }, signal, onUpdate, ctx) {
    const answers = new Array(tasks.length);
    const { model, lost } = modelFor(ctx);
    const helper = { cwd: ctx.cwd, isProjectTrusted: () => ctx.isProjectTrusted?.(), thinkingLevel: ctx.thinkingLevel, model };
    const own = active().filter((name) => name !== 'task');
    // What the card shows of each helper; oh-my-pi's own `task` tool tells it in the same form.
    const progress = tasks.map(({ name }) => ({ id: name, status: 'pending', toolCount: 0, currentTool: null }));
    let next = 0;
    let over = 0;
    let total = 0;
    const tell = () => onUpdate?.({ content: [{ type: 'text', text: `${over} of ${tasks.length} helpers are back` }], details: { progress: progress.map((one) => ({ ...one })) } });
    const lane = async () => {
      while (next < tasks.length && !signal?.aborted) {
        const at = next;
        next += 1;
        const mine = progress[at];
        mine.status = 'running';
        tell();
        answers[at] = await work(tasks[at], context, helper, signal, own, (tool) => {
          mine.toolCount += 1;
          mine.currentTool = tool;
          tell();
        }, (cost) => { total += cost; });
        mine.status = answers[at].error ? 'failed' : 'completed';
        over += 1;
        tell();
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, tasks.length) }, lane));
    const parts = tasks.map(({ name }, at) => {
      const { text, error } = answers[at] ?? { error: 'not started' };
      if (error) return `## ${name}\nNO RESULT: ${error}`;
      return `## ${name}\n${text.length > LONGEST ? `${text.slice(0, LONGEST)}\n(cut off here: the answer has ${text.length} characters)` : text}`;
    });
    if (lost) parts.push(`Tell the user: the helpers used the model of this session, because ${lost}, the model chosen for them, cannot be used now.`);
    return { content: [{ type: 'text', text: parts.join('\n\n') }], details: { usage: { cost: { total } } }, isError: answers.every((answer) => !answer?.text) };
  },
});
