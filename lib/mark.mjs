// The LIT picture: large at the top of the installer, small above the card when a session opens and for a moment when a `lit`
// prompt starts a workflow. It is only drawn and never joins the conversation, so the model does not read it.
import { gap, mix, print, room, say } from './card.mjs';
import { COLOURS, PIXELS, PLAIN } from './mark-rows.mjs';

export const bold = (text, ink = null) => say(text, ink, { bold: true });
const rgb = (hex) => [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const CHROME = ['e0fbff', '8be9fd', '3a6df0', 'ffffff', 'ff9ad5', 'c2185b'].map(rgb);
const GLOW = ['8be9fd', 'ff2d95', 'ffd23f'].map(rgb);
const IGNITED = ['ff6337', 'ff2d95', '00e5ff'].map(rgb);
const INKS = { m: [255, 255, 255], ...Object.fromEntries(Object.entries(COLOURS).map(([sign, hex]) => [sign, rgb(hex)])), ...Object.fromEntries([...'abcdefghijkl'].map((sign, k) => [sign, mix(CHROME, k / 11)])) };

const glow = (text, stops, how) => [...text].flatMap((letter, k, all) => say(letter, mix(stops, k / (all.length - 1)), how));
const centred = (row, width) => [...gap((width - room(row)) >> 1), ...row];
const scene = (size, depth) => (depth ? PIXELS[size].flatMap((row, y, all) => (y % 2 ? [] : [[...row].flatMap((above, x) => {
  const below = all[y + 1][x];
  return above === below ? say(' ', null, { back: INKS[above] }) : say('▀', INKS[above], { back: INKS[below] });
})])) : PLAIN[size].map((row) => say(row)));

/** The opening: the picture, whom it is for, and the version. A low window gets a smaller one. */
export function opening({ width, rows, depth, version }) {
  const size = width >= 76 && rows >= 30 ? 'L' : width >= 44 && rows >= 20 ? 'M' : 'S';
  const wide = PIXELS[size][0].length;
  return [...scene(size, depth), centred(glow('LIT · pi · oh-my-pi', GLOW), wide), centred(say(`litpi v${version}`), wide)];
}

/** How long the picture stays after a `lit` prompt, in milliseconds. */
export const MARK = 6000;
export const LEAST = 28; // rows of the window; in a lower one the conversation needs the place more
const SHORE = 6; // after a `lit` prompt the picture ends where the ground starts

/** The rows above the card, or none. */
export function drawMark({ fresh, lit, version, now = 0 }, width, { rows = 40, depth = 0 }) {
  const lights = lit && now - lit.at < MARK;
  if ((!fresh && !lights) || rows < LEAST || width < 24) return [];
  const picture = lights
    ? [...scene('S', depth).slice(0, SHORE), [...say('🔥 '), ...glow(`LIT IGNITED · ${lit.name}`, IGNITED, { bold: true }), ...say(' 🔥')]]
    : opening({ width, rows: 0, depth, version });
  return [[], ...picture, []].filter((row) => room(row) <= width).map((row) => print(row, depth));
}
