import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { cells } from '../lib/card.mjs';
import { createLive } from '../lib/live.mjs';
import { drawMark, MARK } from '../lib/mark.mjs';
import { COLOURS, PIXELS, PLAIN } from '../lib/mark-rows.mjs';

const bare = (rows) => rows.map((row) => row.replace(/\u001b\[[\d;]*m/gu, ''));
const BIG = { rows: 44, depth: 24, round: true };

test('the picture stands above the card until the first prompt, then shortly after a lit prompt', () => {
  let time = 1000;
  const live = createLive(() => time);
  const facts = () => ({ fresh: live.fresh, lit: live.lit, version: '1.2.3', now: time });
  assert.match(bare(drawMark(facts(), 100, BIG)).join('\n'), /▀▀▀[\s\S]*LIT · pi · oh-my-pi\n +litpi v1\.2\.3/u);
  live.prompt('hello');
  assert.deepEqual(drawMark(facts(), 100, BIG), []);
  live.prompt('lit plan a login page');
  assert.match(bare(drawMark(facts(), 100, BIG)).join('\n'), /LIT IGNITED.* · lit-plan/u);
  time += MARK;
  assert.deepEqual(drawMark(facts(), 100, BIG), []);
  for (const word of ['lit approve x', 'lit style eli5', 'lit now']) {
    live.prompt(word);
    assert.deepEqual(drawMark(facts(), 100, BIG), [], word);
  }
});
test('a session that goes on starts without the picture', () => {
  const live = createLive(() => 0);
  live.recall(['lit plan x'], 'Done.');
  assert.deepEqual([live.fresh, live.lit], [false, null]);
});
test('no row is wider than the window, and a small window has no picture', () => {
  for (const facts of [{ fresh: true, version: '10.20.30' }, { lit: { name: 'lit-start-work', at: 0 }, now: 5 }]) {
    for (let width = 1; width <= 200; width += 1) for (const depth of [0, 256, 24]) for (const row of bare(drawMark(facts, width, { ...BIG, depth, motion: true }))) assert.ok(cells(row) <= width, `${width}: ${row}`);
    assert.deepEqual(drawMark(facts, 23, BIG), []);
    assert.deepEqual(drawMark(facts, 100, { ...BIG, rows: 27 }), []);
  }
  assert.doesNotMatch(drawMark({ fresh: true, version: '1.0.0' }, 100, { rows: 44, depth: 0 }).join(''), /\u001b/u);
});
test('the picture is the one of the family', () => {
  const rows = (sizes) => Object.values(sizes).map((size) => size.join('\n')).join('\n--\n');
  const colours = JSON.stringify(Object.fromEntries(Object.entries(COLOURS).map(([sign, hex]) => [sign, `#${hex}`])));
  assert.equal(createHash('sha256').update(rows(PIXELS)).update(colours).update(rows(PLAIN)).digest('hex'), 'f063a0cefb969db40c0fc436742240912d895d43c3013d35782320befc0a2b86');
});
