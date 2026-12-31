// What LitPi says while the agent works and no tool runs. No word is longer than "thinking", so the card keeps its shape.
import { readState, settingsDir } from './state.mjs';

export const FIRE = ['igniting', 'kindling', 'sparking', 'stoking', 'blazing', 'burning', 'glowing', 'flaring', 'searing', 'smelting', 'forging', 'roasting', 'toasting', 'smoking'];
let at = Math.floor(Math.random() * FIRE.length);

/** The next word. */
export const fireWord = () => FIRE[at = (at + 1) % FIRE.length];
/** On, unless the user switched it off. */
export function spins(settings = settingsDir()) {
  try { return readState(settings).spinner !== false; } catch { return true; }
}
