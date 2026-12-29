// The look of the card of `native.mjs` in the Tern terminal: the frame, the pills and the evening of the card a terminal gets.
// It only dresses nodes that stand without it too, so where Tern does not take it the card keeps the user's theme.
const CARD = '.sf-card.nohead[data-role="litpi.card"]'; // named in full, to come before what Tern says of every card
const MOVING = `${CARD}[data-mark="work"]:has([data-mark="moving"])`; // while work runs, unless the user wants no motion
const BEAM = 'linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0))';
const lit = (colour, share) => `color-mix(in srgb, ${colour}, #fff ${share}%)`;
const part = (name) => `${CARD} [data-role="litpi.${name}"]`;

export const DRESS = `
${CARD} {
  --dim: light-dark(#5f6672, #7d8590); --rail: light-dark(#c3cad4, #46505c); --track: light-dark(#ddd6ee, #2a2340);
  --cyan: light-dark(#006f99, #5fd7ff); --violet: light-dark(#6a3fd1, #b48cff);
  --e1: light-dark(#e0247f, #ff2d95); --e2: light-dark(#8a5cf0, #b48cff); --e3: light-dark(#1c9ccb, #5fd7ff);
  --lead: var(--cyan); --chip: linear-gradient(90deg, #b48cff, #5fd7ff); --chip-ink: #0b0f14; --pill: linear-gradient(90deg, #7dcfff, #7aa2f7, #bb9af7, #f7768e);
  --s1: #7dcfff; --s2: #7aa2f7; --s3: #c890dc; --water: light-dark(#8d7cc4, #8f7fd0); --bar: linear-gradient(90deg, #ff2d95, #b48cff 70%, #5fd7ff);
  container: litpi / inline-size; position: relative; border: none; background: none; box-shadow: none; overflow: visible; font: 500 12px/20px var(--mono);
}
${CARD}[data-mark="idle"] {
  --e1: light-dark(#d9a3bf, #82305a); --e2: light-dark(#b9a9dc, #67578c); --e3: light-dark(#9cc4d4, #3f7286); --lead: var(--dim);
  --s1: light-dark(#bfe0ee, #466f82); --s2: light-dark(#bccaec, #46587f); --s3: light-dark(#e0cbe6, #6b5276); --water: light-dark(#b9b0d2, #554d78);
}
${CARD}[data-mark="turn"] {
  --e1: light-dark(#d08a1c, #ffaf3c); --e2: light-dark(#e8b04e, #ffd080); --e3: light-dark(#d08a1c, #ffaf3c); --lead: light-dark(#9a5b00, #ffaf3c);
  --chip: linear-gradient(90deg, #ff9a3c, #ffc95a); --pill: linear-gradient(90deg, #ffc95a, #ffaf3c); --bar: linear-gradient(90deg, #ff6337, #ffaf3c);
  --s1: #ffc95a; --s2: #ffaf3c; --s3: #e08a1e; --water: light-dark(#b98a45, #9a6420);
}
${CARD}[data-mark="done"] {
  --e1: light-dark(#1c9ccb, #5fd7ff); --e2: light-dark(#2ca45c, #6bdb8f); --e3: light-dark(#1c9ccb, #5fd7ff); --lead: light-dark(#17783f, #6bdb8f);
  --s1: #d6f5aa; --s2: #96e696; --s3: #6bdb8f; --water: light-dark(#4d9c74, #3f8f8a); --bar: linear-gradient(90deg, #5fd7ff, #6bdb8f);
}
${CARD} > .sf-card-body { position: relative; display: flex; flex-direction: column; gap: 0; padding: 0; }
${CARD} .sf-card-body > * { min-height: 20px; margin: 0; padding: 0 12px; }
${CARD} .sf-text, ${CARD} .sf-text span { font: inherit; }
${CARD} .sf-card-body .sf-col { gap: 0; }
${CARD} .sf-t-strong { font-weight: 700; -webkit-text-stroke: 0.3px currentColor; }
${CARD} .sf-t-muted { color: var(--dim); }
${CARD} .sf-card-body > .sf-hidden { display: none; }

/* The frame: two sides with their corners, and a line in each edge that fills what the words leave. */
${part('side')} { position: absolute; top: 9px; bottom: 9px; left: 0; width: 12px; min-height: 0; padding: 0; border: 1.5px solid var(--e1); border-right: none; border-radius: 9px 0 0 9px; }
${part('side')}[data-mark="right"] { left: auto; right: 0; border: 1.5px solid var(--e3); border-left: none; border-radius: 0 9px 9px 0; }
${CARD} .sf-card-body > [data-mark="edge"] { padding: 0 17px 0 16px; gap: 8px; align-items: center; }

${part('line')} { flex: 1 1 0; min-width: 14px; height: 1.5px; background: linear-gradient(90deg, var(--e1), var(--e2) 45%, var(--e3)); }
${part('pill')} { width: 66px; height: 18px; border-radius: 99px; background: var(--pill); color: #16161e; }
${part('pill')} > * { display: none; }
${part('pill')}::before { content: "🔥 LIT"; display: block; padding-left: 7px; font: 800 12px/18px var(--mono); white-space: nowrap; }
${part('title')} span, ${part('state')} span { color: var(--lead); }

/* The way through the work, in the colours of a fire that cools down. */
${CARD} [data-mark="k1"] { --k: light-dark(#bd3f0b, #ff6337); } ${CARD} [data-mark="k2"] { --k: light-dark(#c02a42, #ff4c66); } ${CARD} [data-mark="k3"] { --k: light-dark(#c0186b, #ff2d95); } ${CARD} [data-mark="k4"] { --k: light-dark(#93309e, #d85cd0); }
${part('done')} span { color: var(--k, var(--violet)); } ${part('rail')} span { color: var(--k, var(--rail)); }
${CARD} .sf-badge { height: 18px; padding: 0 9px; border: none; border-radius: 99px; font: 600 12px/18px var(--mono); }
${part('now')} { background: var(--chip); color: var(--chip-ink); font-weight: 700; }
${part('skill')}[data-mark="lit"] { background: #5fd7ff; color: #0b0f14; font-weight: 700; }
${CARD}[data-mark="turn"] [data-role="litpi.skill"][data-mark="lit"] { background: #ffc95a; }
${CARD} .sf-progress { flex: none; width: 64px; } ${CARD} .sf-progress .track { height: 11px; border-radius: 99px; background: var(--track); } ${CARD} .sf-progress .fill { height: 11px; background: var(--bar); border-radius: 0; }

/* What moves while work runs, as on the terminal's card: the mark and the badge of the stage breathe, a light sweeps over that
   badge and over the skill in use, a badge that is new opens with a flash, and a comet runs along the upper edge and back
   along the lower one. In steps, because a smooth motion would redraw the window sixty times a second. */
${MOVING} [data-role="litpi.pill"] { animation: litpi-breath 2.4s steps(12) infinite; }
${MOVING} [data-role="litpi.now"], ${MOVING} [data-role="litpi.skill"][data-mark="lit"] { background-image: ${BEAM}, var(--fill); background-size: 42% 100%, 100% 100%; background-repeat: no-repeat; background-position: -80% 0, 0 0; overflow: hidden; }
${MOVING} [data-role="litpi.now"] { --fill: var(--chip); animation: litpi-open 0.7s steps(12) 1, litpi-breath 2.4s steps(12) infinite 0.7s, litpi-sweep 1.9s steps(28) infinite; }
${MOVING} [data-role="litpi.skill"][data-mark="lit"] { --fill: linear-gradient(#5fd7ff, #5fd7ff); animation: litpi-open 0.7s steps(12) 1, litpi-sweep 1.9s steps(28) infinite 0.3s; }
${part('line')} { position: relative; overflow: hidden; }
${MOVING} [data-role="litpi.line"]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, #ff6337 45%, #ff2d95 82%, #fff 95%) no-repeat -84px 0 / 84px 100%; animation: litpi-comet 5.2s steps(96) infinite; }
${MOVING} .sf-card-body > :last-child [data-role="litpi.line"]::after { background-image: linear-gradient(270deg, transparent, #ff6337 45%, #ff2d95 82%, #fff 95%); animation-name: litpi-comet-back; }

/* Half a sun in three stripes over the sea, with stars on both sides. The lines next to it end before it. Light climbs the sun,
   the waves run outward from it, the stars grow and shrink, and now and then one falls. */
${part('evening')} { display: none; }
@container litpi (width >= 620px) {
  ${CARD} .sf-card-body > *:not([data-mark="edge"]) { padding-right: 222px; }
  ${part('evening')} { display: block; position: absolute; right: 8px; bottom: 21px; width: 330px; height: 57px; overflow: hidden; pointer-events: none; }
  ${part('sun')} { position: absolute; right: 62px; width: 124px; height: 57px; top: 0; }
  ${part('sun')}[data-mark="up"] { background: linear-gradient(100deg, var(--s1) 30%, ${lit('var(--s1)', 45)} 50%, var(--s1) 70%) 0 0 / 300% 100%; clip-path: polygon(16px 21px, 21px 16px, 28px 12px, 36px 8px, 46px 5px, 54px 3.5px, 62px 3px, 70px 3.5px, 78px 5px, 88px 8px, 96px 12px, 103px 16px, 108px 21px); }
  ${part('sun')}[data-mark="middle"] { background: linear-gradient(100deg, var(--s2) 30%, ${lit('var(--s2)', 45)} 50%, var(--s2) 70%) 0 0 / 300% 100%; clip-path: polygon(13px 24px, 111px 24px, 115px 29px, 118px 34px, 120px 39px, 4px 39px, 6px 34px, 9px 29px); }
  ${part('sun')}[data-mark="down"] { background: linear-gradient(100deg, var(--s3) 30%, ${lit('var(--s3)', 45)} 50%, var(--s3) 70%) 0 0 / 300% 100%; clip-path: polygon(3px 42px, 121px 42px, 123px 49px, 124px 57px, 0 57px, 1px 49px); }
  ${part('star')} {
    --star: var(--violet); position: absolute; width: 9px; height: 9px;
    background: linear-gradient(var(--star), var(--star)) 4px 0 / 1px 9px no-repeat, linear-gradient(var(--star), var(--star)) 0 4px / 9px 1px no-repeat,
      linear-gradient(60deg, transparent 47%, var(--star) 47% 54%, transparent 54%) 1px 1px / 7px 7px no-repeat, linear-gradient(-60deg, transparent 47%, var(--star) 47% 54%, transparent 54%) 1px 1px / 7px 7px no-repeat;
  }
  ${part('star')}[data-mark="s1"] { right: 196px; top: 5px; } ${part('star')}[data-mark="s2"] { --star: var(--cyan); right: 40px; top: 3px; } ${part('star')}[data-mark="s3"] { right: 18px; top: 22px; }
  ${part('star')}[data-mark="s4"] { --star: var(--cyan); right: 204px; top: 25px; transform: scale(0.4); } ${part('star')}[data-mark="s5"] { right: 6px; top: 6px; transform: scale(0.4); }
  ${part('sea')} {
    position: absolute; top: 45px; height: 9px;
    background: radial-gradient(circle at 3.5px 5.6px, transparent 2.7px, var(--water) 3.1px 4.1px, transparent 4.5px) 0 0 / 14px 5px repeat-x, radial-gradient(circle at 10.5px -0.6px, transparent 2.7px, var(--water) 3.1px 4.1px, transparent 4.5px) 0 4px / 14px 5px repeat-x;
    mask-image: linear-gradient(90deg, transparent 0 12px, #000 15px 40px, transparent 43px 58px, rgba(0, 0, 0, 0.55) 60px 74px, transparent 77px 90px, #000 93px 106px, transparent 109px 112px); mask-size: 115.2px 9px;
  }
  ${part('sea')}[data-mark="left"] { right: 188px; width: 142px; } ${part('sea')}[data-mark="right"] { right: 0; width: 60px; }
  ${part('sea')}::after { content: ""; position: absolute; inset: 0; background: linear-gradient(var(--water), var(--water)) 0 4px / 5px 1.4px no-repeat; }
  ${part('meteor')} { position: absolute; top: 7px; right: 0; width: 26px; height: 2px; border-radius: 2px; background: linear-gradient(90deg, #fff 0 4px, #b3c0f8 5px 10px, transparent 11px 13px, #7aa2f7 14px 18px, transparent 19px 23px, #7aa2f7 24px); opacity: 0; }
  ${MOVING} [data-role="litpi.sun"] { animation: litpi-glow 3.2s steps(24) infinite; }
  ${MOVING} [data-role="litpi.sun"][data-mark="middle"] { animation-delay: -0.8s; } ${MOVING} [data-role="litpi.sun"][data-mark="up"] { animation-delay: -1.6s; }
  ${MOVING} [data-role="litpi.star"] { animation: litpi-twinkle 3.7s steps(8) infinite; }
  ${MOVING} [data-role="litpi.star"][data-mark="s2"] { animation-delay: -1.3s; } ${MOVING} [data-role="litpi.star"][data-mark="s3"] { animation-delay: -2.4s; }
  ${MOVING} [data-role="litpi.star"][data-mark="s4"] { animation-delay: -3.1s; } ${MOVING} [data-role="litpi.star"][data-mark="s5"] { animation-delay: -0.6s; }
  ${MOVING} [data-role="litpi.sea"][data-mark="left"] { animation: litpi-left 4.8s steps(64) infinite; }
  ${MOVING} [data-role="litpi.sea"][data-mark="right"] { animation: litpi-right 4.8s steps(64) infinite; }
  ${MOVING} [data-role="litpi.meteor"] { animation: litpi-meteor 9s linear infinite; }
}
@keyframes litpi-breath { 50% { filter: brightness(1.16); } }
@keyframes litpi-sweep { from { background-position: -80% 0, 0 0; } 75%, to { background-position: 180% 0, 0 0; } }
@keyframes litpi-open { from { clip-path: inset(0 70% 0 0 round 9px); filter: brightness(1.9); } 60% { clip-path: inset(0 0 0 0 round 9px); } to { clip-path: inset(0 0 0 0 round 9px); filter: brightness(1); } }
@keyframes litpi-comet { from { background-position: -84px 0; } 50%, to { background-position: calc(100% + 84px) 0; } }
@keyframes litpi-comet-back { from, 50% { background-position: calc(100% + 84px) 0; } to { background-position: -84px 0; } }
@keyframes litpi-glow { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes litpi-twinkle { from, to { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.28); } }
@keyframes litpi-left { to { background-position: -70px 0, -70px 4px; mask-position: -115.2px 0; } }
@keyframes litpi-right { to { background-position: 70px 0, 70px 4px; mask-position: 115.2px 0; } }
@keyframes litpi-meteor { 0%, 84% { opacity: 0; transform: translateX(0); } 85% { opacity: 1; } 97% { opacity: 1; transform: translateX(-170px); } 98%, 100% { opacity: 0; transform: translateX(-180px); } }
@media (prefers-reduced-motion: reduce) { ${CARD} * { animation: none !important; } }
`;
