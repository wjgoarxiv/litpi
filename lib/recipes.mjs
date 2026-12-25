// The commands behind the targets of a Makefile, a justfile or a Taskfile. It runs nothing: what the file would still
// work out becomes `$UNKNOWN`, and every side of an `ifeq` counts.

/** Puts in the values that the file gives to its names. */
function filler(values, mark) {
  const fill = (text, depth = 0) => text.replace(mark, (_all, ...found) => {
    const name = found.slice(0, -2).find((one) => typeof one === 'string')?.trim();
    const value = values.get(name);
    return value === undefined || depth > 8 ? '$UNKNOWN' : fill(value, depth + 1);
  });
  return fill;
}

function makefile(text, given) {
  const values = new Map([['MAKE', 'make'], ['CC', 'cc'], ['CXX', 'c++'], ['RM', 'rm -f'], ['SHELL', 'sh'], ['CURDIR', '.']]);
  const targets = new Map();
  const shells = []; // what `$(shell ...)` runs while the file is read
  let open = [];
  for (const line of text.replace(/\\\r?\n[ \t]*/gu, ' ').split(/\r?\n/u)) {
    if (line.startsWith('\t')) { for (const one of open) one.lines.push(line.slice(1)); continue; }
    const plain = line.replace(/(?:^|\s)#.*$/u, '');
    if (!plain.trim() || /^\s*(?:ifn?eq|ifn?def|else|endif|-?include|vpath|unexport)\b/u.test(plain)) continue;
    const [, name, sign, value] = /^\s*(?:export\s+|override\s+)*([\w.-]+)\s*(\?|\+|!|:{1,3})?=\s*(.*)$/u.exec(plain) ?? [];
    if (name) {
      if (sign === '!') shells.push(value);
      values.set(name, sign === '!' ? undefined : sign === '+' && values.has(name) ? `${values.get(name)} ${value}` : value);
      open = [];
      continue;
    }
    const [, names, rest] = /^([^:=]+)::?(?!=)(.*)$/u.exec(plain) ?? [];
    if (!names) continue;
    const at = rest.indexOf(';');
    open = [{ deps: at < 0 ? rest : rest.slice(0, at), lines: at < 0 ? [] : [rest.slice(at + 1)] }];
    for (const one of names.trim().split(/\s+/u)) targets.set(one, [...(targets.get(one) ?? []), ...open]);
  }
  for (const [name, value] of given) values.set(name, value);
  const fill = filler(values, /\$\(([^()$]*)\)|\$\{([^{}$]*)\}|\$(?!UNKNOWN)([@<^?*+A-Z])/gu);
  const full = (line) => {
    // The shell of a recipe gets `$$` as `$`, so its own variables stay as they are.
    const parts = line.replace(/\$\(shell\s+((?:[^()]|\([^()]*\))*)\)/gu, (_all, command) => { shells.push(command); return '$UNKNOWN'; }).split('$$');
    return parts.map((part) => fill(fill(part))).join('$');
  };
  for (const value of values.values()) if (value?.includes('$(shell')) full(value);
  return {
    shells,
    first: values.get('.DEFAULT_GOAL') ?? [...targets.keys()].find((name) => !/^\.|%/u.test(name)),
    find(name) {
      const found = targets.get(name) ?? [...targets].find(([one]) => one.includes('%') && name.startsWith(one.split('%')[0]) && name.endsWith(one.split('%')[1]))?.[1];
      return found?.map(({ deps, lines }) => ({ deps: full(deps).split(/[\s|]+/u).filter((one) => one && !one.includes('%')), lines: lines.map((line) => full(line).replace(/^[\s@+-]+/u, '')) }));
    },
  };
}

function justfile(text) {
  const values = new Map();
  const targets = new Map();
  let open = null;
  for (const line of text.replace(/\\\r?\n[ \t]*/gu, ' ').split(/\r?\n/u)) {
    if (/^[ \t]/u.test(line)) { open?.lines.push(line.trim()); continue; }
    if (!line.trim() || /^[#[]/u.test(line)) continue;
    const [, name, value] = /^(?:export\s+|alias\s+)?([\w-]+)\s*:=\s*(.*)$/u.exec(line) ?? [];
    if (name) {
      if (line.startsWith('alias')) targets.set(name, { deps: [value.trim()], lines: [] });
      else values.set(name, /^(['"])([^'"]*)\1\s*$/u.exec(value)?.[2]);
      continue;
    }
    const [, recipe, deps] = /^@?([\w-]+)(?:\s[^:]*)?:(?!=)(.*)$/u.exec(line) ?? [];
    open = recipe ? { deps: [...deps.replace(/#.*$/u, '').matchAll(/(?:^|[\s(&])([a-zA-Z_][\w-]*)/gu)].map(([, one]) => one), lines: [] } : null;
    if (open) targets.set(recipe, open);
  }
  const fill = filler(values, /\{\{([^{}]*)\}\}/gu);
  return {
    shells: [],
    first: targets.has('default') ? 'default' : targets.keys().next().value,
    find(name) {
      const found = targets.get(name);
      if (!found) return undefined;
      const lines = found.lines.map((line) => fill(line));
      // A recipe that starts with `#!` is one script; every other line has a shell of its own.
      return [{ deps: found.deps, lines: /^#!/u.test(lines[0] ?? '') ? [] : lines.map((line) => line.replace(/^[@-]+/u, '')), script: /^#!/u.test(lines[0] ?? '') ? lines.join('\n') : null }];
    },
  };
}

function taskfile(text) {
  const targets = new Map();
  let inTasks = false;
  let step = 0; // how far the names of the tasks stand in
  let open = null;
  let taking = false; // inside `cmds:` or `deps:`
  const bare = (value) => { const said = value.trim(); return (/^(['"])([^]*)\1$/u.exec(said)?.[2] ?? said).replace(/\{\{[^{}]*\}\}/gu, '$UNKNOWN'); };
  const add = (what, value) => {
    for (const one of /^\[.*\]$/u.test(value.trim()) ? value.trim().slice(1, -1).match(/'[^']*'|"[^"]*"|[^,]+/gu) ?? [] : [value]) {
      const task = /^\{?\s*task:\s*([\w:-]+)/u.exec(bare(one))?.[1];
      if (task || what === 'deps') open.deps.push(task ?? bare(one));
      else if (!/^[|>][+-]?$/u.test(one.trim())) open.lines.push(bare(one.replace(/^\s*(?:cmd|sh|defer):\s*/u, '')));
    }
  };
  for (const line of text.split(/\r?\n/u)) {
    if (!line.trim() || /^\s*#/u.test(line)) continue;
    const depth = line.length - line.trimStart().length;
    if (depth === 0) { inTasks = /^tasks:/u.test(line); continue; }
    if (!inTasks) continue;
    if (step === 0) step = depth;
    if (depth === step) {
      const [, name, value] = /^['"]?([\w:.-]+)['"]?:\s*(.*)$/u.exec(line.trim()) ?? [];
      open = name ? { deps: [], lines: [] } : null;
      if (open) targets.set(name, open);
      if (value) add('cmds', value);
      taking = 'cmds'; // the steps may stand right under the name
      continue;
    }
    if (!open) continue;
    const [, key, value] = /^\s*(cmds?|deps):\s*(.*)$/u.exec(line) ?? [];
    if (key) { taking = key; if (value) add(key, value); } else if (/^\s*[\w-]+:(?:\s|$)/u.test(line) && !/^\s*(?:task|sh|defer):/u.test(line)) taking = false;
    else if (taking) add(taking, line.trim().replace(/^-\s+/u, ''));
  }
  return { shells: [], first: 'default', find: (name) => (targets.has(name) ? [targets.get(name)] : undefined) };
}

const FILES = {
  make: ['GNUmakefile', 'makefile', 'Makefile'],
  just: ['justfile', 'Justfile', '.justfile'],
  task: ['Taskfile.yml', 'Taskfile.yaml', 'taskfile.yml', 'taskfile.yaml', 'Taskfile.dist.yml'],
};
export const recipeFiles = (program) => FILES[program];
/** `find(name)` answers [{ deps, lines, script }], or undefined for a target that the file does not have. */
export const readRecipes = (program, text, given = []) => (program === 'make' ? makefile(text, given) : program === 'just' ? justfile(text) : taskfile(text));
