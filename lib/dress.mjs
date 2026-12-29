// The look of the card of `native.mjs` in the Tern terminal: the frame, the pills and the evening of the card a terminal gets.
// It only dresses nodes that stand without it too, so where Tern does not take it the card keeps the user's theme.
const CARD = '.sf-card.nohead[data-role="litpi.card"]'; // named in full, to come before what Tern says of every card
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

/* Half a sun in three stripes with stars beside it, over the sea. The lines next to it end before it. */
${part('evening')} { display: none; }
@container litpi (width >= 620px) {
  ${CARD} .sf-card-body > *:not([data-mark="edge"]) { padding-right: 190px; }
  ${part('evening')} {
    display: block; position: absolute; right: 12px; bottom: 21px; width: 170px; height: 57px;
    background: linear-gradient(var(--violet), var(--violet)) 11px 6px / 1px 9px, linear-gradient(var(--violet), var(--violet)) 7px 10px / 9px 1px,
      linear-gradient(var(--violet), var(--violet)) 156px 4px / 1px 9px, linear-gradient(var(--violet), var(--violet)) 152px 8px / 9px 1px, linear-gradient(var(--dim), var(--dim)) 22px 24px / 2px 1px,
      linear-gradient(var(--dim), var(--dim)) 163px 26px / 2px 1px, linear-gradient(90deg, var(--water) 0 9px, transparent 9px 13px, var(--water) 13px 17px, transparent 17px) 0 50px / 20px 1.4px,
      linear-gradient(90deg, var(--water) 0 5px, transparent 5px 9px, var(--water) 9px 17px, transparent 17px) 150px 50px / 18px 1.4px;
    background-repeat: no-repeat;
  }
  ${part('sun')} { position: absolute; left: 23px; top: 0; width: 124px; height: 57px; clip-path: ellipse(62px 52px at 50% 55px); background: linear-gradient(transparent 0 3px, var(--s1) 3px 21px, transparent 21px 24px, var(--s2) 24px 39px, transparent 39px 42px, var(--s3) 42px); }
}
`;
