// `lit plan` and `lit start work`: which skill a prompt asks for, and whether a started plan is finished.
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { openRows } from './plan.mjs';

const read = (path) => {
  try { return readFileSync(path, 'utf8'); } catch { return null; }
};

/** The plan a prompt names, as a path inside the project, or null. */
function named(cwd, path) {
  try {
    const inside = relative(realpathSync(cwd), realpathSync(isAbsolute(path) ? path : join(cwd, path)));
    return inside.endsWith('.md') && inside !== '..' && !inside.startsWith(`..${sep}`) && !isAbsolute(inside) ? inside : null;
  } catch { return null; }
}

/** The plans under `plans/` that still have a row to do. */
function openPlans(cwd) {
  let names = [];
  try { names = readdirSync(join(cwd, 'plans')).filter((name) => name.endsWith('.md')).sort(); } catch { /* no plans yet */ }
  return names.map((name) => join('plans', name)).filter((path) => openRows(read(join(cwd, path)) ?? '').length > 0);
}

export function createWorkflow() {
  let run = null; // { plan, seen }: the started plan, and its text at the last reminder

  function start(cwd, path) {
    const open = path ? [named(cwd, path)].filter(Boolean) : openPlans(cwd);
    if (open.length !== 1) {
      const why = path ? `There is no plan at ${path} in this project.` : open.length ? `More than one plan is open: ${open.join(', ')}.` : 'No open plan is in plans/.';
      return `LitPi: nothing was started. ${why} Tell the user, and do not start any work.`;
    }
    run = { plan: open[0], seen: null };
    return `LitPi: the user started the plan ${run.plan}. Read the skill litpi-start-work and follow it for this plan.`;
  }

  return {
    agentStart({ prompt, cwd }) {
      const started = /^\s*lit\s+start[ -]work(?:\s+(\S+))?\s*$/iu.exec(prompt);
      if (started) return start(cwd, started[1]);
      if (/^\s*lit\s+plan(?:\s|$)/iu.test(prompt)) return 'LitPi: the user wants a plan and no other change. Read the skill litpi-plan and follow it.';
      return null;
    },
    /** One reminder per state of the plan: a turn that changed nothing in it ends the run instead of looping. */
    stop({ cwd }) {
      const text = run && read(join(cwd, run.plan));
      const open = text ? openRows(text) : [];
      if (open.length === 0 || run.seen === text) {
        run = null;
        return null;
      }
      run.seen = text;
      return `LitPi: ${run.plan} still has ${open.length} open row(s). Go on with: ${open[0].title}. Tick each finished row. If a row cannot be done, write an indented line "IMPOSSIBLE: <reason>" under it and go on.`;
    },
  };
}
