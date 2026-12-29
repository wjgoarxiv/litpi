// What oh-my-pi gives an add-on to draw nodes with. pi has none of it, so only `omp.mjs` loads this file, and only in Tern.
import * as tui from '@oh-my-pi/pi-tui';
export { onCleanup, signal } from '@oh-my-pi/pi-tui';
export { jsx } from '@oh-my-pi/pi-tui/jsx-runtime';

let worn = false;
/** Gives the program's place in Tern a style sheet, which stays there. An oh-my-pi or a Tern without such sheets goes without. */
export const dress = (css) => {
  if (worn || !tui.nativeFeature?.('styles')) return;
  worn = true;
  tui.nativeTspConnection?.()?.sendJson('s', { name: 'litpi', css });
};
