// Reading a plan file. A row is `- [ ] 1. Title` at the start of a line; the indented lines under it belong to it.

/** The rows of a plan, in order. `blocked` holds the reason on a `BLOCKED:` or `IMPOSSIBLE:` line under the row. */
export function readRows(text) {
  const rows = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/u)) {
    if (/^\s*(?:```|~~~)/u.test(line)) fenced = !fenced;
    if (fenced) continue;
    const row = /^- \[([ xX])\]\s+(.+?)\s*$/u.exec(line);
    if (row) rows.push({ title: row[2], done: row[1] !== ' ', blocked: null });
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

/** Marks a row that is not done as skipped: row `number`, or the first one left. Answers null when there is none. */
export function skipRow(text, number) {
  const lines = text.split('\n');
  const left = readRows(text).filter((row) => !row.done && !row.blocked?.startsWith('IMPOSSIBLE:'));
  const row = number ? left.find(({ title }) => title.startsWith(`${number}.`)) : left[0];
  if (!row) return null;
  const at = lines.findIndex((line) => /^- \[ \]\s/u.test(line) && line.trimEnd().endsWith(row.title));
  let end = at + 1;
  while (end < lines.length && /^\s+\S/u.test(lines[end])) end += 1;
  const under = lines.slice(at + 1, end).filter((line) => !/^\s+(?:- )?BLOCKED:/u.test(line));
  lines.splice(at + 1, end - at - 1, '  IMPOSSIBLE: skipped by the user', ...under);
  return { text: lines.join('\n'), title: row.title };
}
