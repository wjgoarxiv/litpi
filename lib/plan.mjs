// Reading a plan file. A row is `- [ ] 1. Title` at the start of a line; the indented lines under it belong to it.

/** The lines outside code blocks, as [index, line]; the line that opens a block counts as outside. */
export function* plainLines(text) {
  let fence = null; // the mark that opened a code block; only the same mark, at least as long, closes it
  for (const [at, line] of text.split(/\r?\n/u).entries()) {
    const [, mark, rest] = /^\s*(`{3,}(?=[^`]*$)|~{3,})(.*)$/u.exec(line) ?? [];
    if (fence) {
      if (mark?.startsWith(fence) && !rest.trim()) fence = null;
      continue;
    }
    if (mark) fence = mark;
    yield [at, line];
  }
}

/**
 * The rows of a plan, in order. `blocked` holds the reason on a `BLOCKED:` or `IMPOSSIBLE:` line under the row, and
 * `at` is the index of the row's own line.
 */
export function readRows(text) {
  const rows = [];
  for (const [at, line] of plainLines(text)) {
    const row = /^- \[([ xX])\]\s+(.+?)\s*$/u.exec(line);
    if (row) rows.push({ title: row[2], done: row[1] !== ' ', blocked: null, at });
    else if (/^\S/u.test(line)) rows.push(null); // a heading or paragraph ends the row above it
    else {
      const reason = /^\s+(?:- )?((?:BLOCKED|IMPOSSIBLE):.*)$/u.exec(line)?.[1];
      if (reason && rows.at(-1)) rows.at(-1).blocked = reason;
    }
  }
  return rows.filter(Boolean);
}

/** The rows the agent can still work on. */
export const openRows = (text) => readRows(text).filter((row) => !row.done && !row.blocked);
/** The rows that are neither done nor given up: the open ones and those that wait for the user. */
export const leftRows = (text) => readRows(text).filter((row) => !row.done && !row.blocked?.startsWith('IMPOSSIBLE:'));

/** Marks a row that is not done as skipped: row `number`, or the first one left. Answers null when there is none. */
export function skipRow(text, number) {
  const lines = text.split('\n');
  const left = leftRows(text);
  const row = number ? left.find(({ title }) => title.startsWith(`${number}.`)) : left[0];
  if (!row) return null;
  let end = row.at + 1;
  while (end < lines.length && !/^\S/u.test(lines[end])) end += 1;
  const under = lines.slice(row.at + 1, end).filter((line) => !/^\s+(?:- )?BLOCKED:/u.test(line));
  lines.splice(row.at + 1, end - row.at - 1, '  IMPOSSIBLE: skipped by the user', ...under);
  return { text: lines.join('\n'), title: row.title };
}
