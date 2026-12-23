// What a session needs to pick the work up again: where the plan stands, and the note the last session left.
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRows, readRows } from './plan.mjs';

export const NOTE = 'HANDOFF.md';
const LONGEST = 1500;

/** The "Next" part of the note: null without a note, { problem } for one that cannot be used, or { next, date }. */
export function readNote(cwd) {
  const path = join(cwd, NOTE);
  let info;
  try { info = lstatSync(path); } catch { return null; }
  if (!info.isFile() || info.size > 256 * 1024) return { problem: 'it is not an ordinary small file' };
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)); } catch { return { problem: 'it cannot be read as text' }; }
  const parts = text.split(/^(?=## )/mu);
  const next = parts.find((part) => /^## Next\b/u.test(part))?.replace(/^.*\n?/u, '').trim();
  if (!next || next.includes('\0')) return { problem: 'it has no "## Next" part' };
  return { next: next.length > LONGEST ? `${next.slice(0, LONGEST)} …` : next, date: info.mtime.toISOString().slice(0, 10) };
}

/** One line on a plan: how much is done, and the row to go on with. */
export function progress(plan, text) {
  const rows = readRows(text);
  const [row] = openRows(text);
  const waits = rows.find((one) => !one.done && one.blocked?.startsWith('BLOCKED:'));
  const now = row ? `Current row: ${row.title}` : waits ? `No row can go on; "${waits.title}" has ${waits.blocked}` : 'No row is left';
  return `${plan}: ${rows.filter((one) => one.done).length} of ${rows.length} rows done. ${now}`;
}
