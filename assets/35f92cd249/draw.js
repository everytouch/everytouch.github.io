// Drawings for reports, as SVG text: shots, who passed to whom, where attacks went, and expected goals through a match.
// Light lines on paper, not a green field, because reports get printed. The page builder and the browser both use these.
import { esc } from './views.js';
import { METRES } from './measure.js';

const f1 = (n) => Number(n.toFixed(1)),
  HALF = 'M0 0H80V60H0zM18 0V18H62V0M30 0V6H50V0M32 18A10 10 0 0 0 48 18M30 60A10 10 0 0 1 50 60',
  WHOLE =
    'M0 0H120V80H0zM60 0V80M0 18H18V62H0M120 18H102V62H120M0 30H6V50H0M120 30H114V50H120M18 32A10 10 0 0 1 18 48M102 32A10 10 0 0 0 102 48M50 40a10 10 0 1 0 20 0a10 10 0 1 0-20 0';
const frame = (box, label, cls, inner) =>
  `<svg class="sheet ${cls}" viewBox="${box}" role="img" aria-label="${esc(label)}">${inner}</svg>`;

/** Shots at one goal, attacking upwards. A bigger circle is a better chance, a filled one went in. shots: [{ x, y, xg, goal, tip }] */
export function shotSheet(shots, label) {
  const dots = [...shots]
    .sort((a, b) => a.goal - b.goal || b.xg - a.xg)
    .map(
      (s) =>
        `<circle cx="${f1(s.y)}" cy="${f1(Math.min(59, 120 - s.x))}" r="${f1(0.7 + Math.sqrt(s.xg) * 3.1)}"${s.goal ? ' class="in"' : ''}>${s.tip ? `<title>${esc(s.tip)}</title>` : ''}</circle>`,
    )
    .join('');
  return frame(
    '-2 -3 84 65',
    label,
    'shotsheet',
    `<path class="ink" d="${HALF}"/><path class="goalmouth" d="M36 0H44"/>${dots}`,
  );
}

/** A season of shots, gathered into squares of 5 yards: a bigger circle means more shots from there, a brighter one better chances. shots: [{ x, y, xg }] */
export function shotSquares(shots, label) {
  const bins = new Map();
  for (const s of shots) {
    const key = `${Math.min(23, Math.floor(s.x / 5))}|${Math.min(15, Math.floor(s.y / 5))}`,
      b = bins.get(key) ?? { n: 0, xg: 0 };
    b.n++;
    b.xg += s.xg;
    bins.set(key, b);
  }
  const most = Math.max(...[...bins.values()].map((b) => b.n));
  const dots = [...bins]
    .filter(([k, b]) => Number(k.split('|')[0]) >= 12 && (b.n > 1 || most < 8))
    .map(([k, b]) => {
      const [i, j] = k.split('|').map(Number);
      return `<circle cx="${j * 5 + 2.5}" cy="${117.5 - i * 5}" r="${f1(0.5 + Math.sqrt(b.n / most) * 2)}" style="--o:${Math.min(1, 0.22 + (b.xg / b.n) * 2.6).toFixed(2)}"><title>${b.n} shots, ${Math.round((b.xg / b.n) * 100)}% chance each on average</title></circle>`;
    })
    .join('');
  return frame(
    '-2 -3 84 65',
    label,
    'shotsquares',
    `<path class="ink" d="${HALF}"/><path class="goalmouth" d="M36 0H44"/>${dots}`,
  );
}

/** Where a team got into the last third: left, middle and right, attacking upwards. n: { left, middle, right } */
export function laneSheet(n, label) {
  const all = n.left + n.middle + n.right || 1,
    most = Math.max(n.left, n.middle, n.right) || 1;
  const arrows = ['left', 'middle', 'right']
    .map((k, i) => {
      const x = 13.3 + i * 26.7,
        w = 2 + (n[k] / most) * 7,
        top = 47 - (n[k] / most) * 21;
      return `<path class="lane${n[k] === most ? ' most' : ''}" d="M${f1(x - w / 2)} 58V${f1(top + w * 0.9)}H${f1(x - w)}L${f1(x)} ${f1(top)}L${f1(x + w)} ${f1(top + w * 0.9)}H${f1(x + w / 2)}V58z"/><text x="${f1(x)}" y="${f1(top - 2)}" text-anchor="middle">${Math.round((n[k] / all) * 100)}%</text>`;
    })
    .join('');
  return frame(
    '-2 -3 84 65',
    label,
    'lanesheet',
    `<path class="ink" d="${HALF}"/><path class="third" d="M0 40H80"/>${arrows}`,
  );
}

/** Moves circles that lie on top of each other a little apart, so every number and name can be read. */
function apart(players) {
  const at = players.map((q) => ({ ...q }));
  for (let turn = 0; turn < 60; turn++)
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const dx = (at[j].x - at[i].x) / 10.5 || 0.01,
          dy = (at[j].y - at[i].y) / 8.2 || 0.01,
          d = Math.hypot(dx, dy);
        if (d >= 1) continue;
        const push = ((1 - d) / d) * 0.25;
        at[i].x -= dx * push * 10.5;
        at[j].x += dx * push * 10.5;
        at[i].y -= dy * push * 8.2;
        at[j].y += dy * push * 8.2;
      }
  for (const q of at) {
    q.x = Math.min(115, Math.max(5, q.x));
    q.y = Math.min(73, Math.max(4, q.y));
  }
  return at;
}
/** Who passed to whom. A circle sits where the player passed and received on average; a thicker line means more passes. net: from measure().network() */
export function passSheet(net, label) {
  const men = apart(net.players),
    at = new Map(men.map((q) => [q.p.id, q])),
    most = net.pairs[0]?.n ?? 1,
    busy = Math.max(1, ...net.players.map((q) => q.n)),
    least = Math.max(3, most * 0.18);
  const lines = net.pairs
      .filter((p) => p.n >= least)
      .reverse()
      .map(({ ids, n }) => {
        const [a, b] = ids.map((i) => at.get(i));
        return `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke-width="${f1(0.25 + (n / most) * 1.9)}" opacity="${(0.25 + (n / most) * 0.6).toFixed(2)}"/>`;
      })
      .join(''),
    circles = men
      .map(
        (q) =>
          `<g transform="translate(${f1(q.x)} ${f1(q.y)})"><circle r="${f1(2.1 + Math.sqrt(q.n / busy) * 1.5)}"/><text class="no" y="1.05" text-anchor="middle">${esc(q.p.number ?? '')}</text><text class="who" y="${f1(6.4 + Math.sqrt(q.n / busy) * 0.6)}" text-anchor="middle">${esc(q.p.shortName)}</text><title>${esc(q.p.name)}: ${q.made} completed passes</title></g>`,
      )
      .join('');
  return frame('-2 -2 124 86', label, 'passsheet', `<path class="ink" d="${WHOLE}"/>${lines}${circles}`);
}

/** Expected goals through a match: one stepped line for each team, a dot for each goal. */
export function chanceSheet(shots, goals, match, names, W = 640) {
  const H = 220,
    L = 30,
    R = 12,
    T = 12,
    B = 24,
    sides = ['home', 'away'],
    total = (s) => shots.filter((q) => q.side === s).reduce((n, q) => n + q.xg, 0),
    top = Math.max(1, Math.ceil(Math.max(total('home'), total('away')) * 2.1) / 2),
    x = (t) => f1(L + (t / match.duration) * (W - L - R)),
    y = (v) => f1(H - B - (v / top) * (H - T - B));
  let out = '';
  for (let v = 0; v <= top + 0.01; v += top > 2.5 ? 1 : 0.5)
    out += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const from = [0, 45, 90, 105];
  match.periods.forEach((p, i) => {
    for (const m of (i < 2 ? (W < 420 ? [0, 30] : [0, 15, 30]) : [0]).filter((q) => p.start + q * 60 <= p.end))
      out += `<text x="${x(p.start + m * 60)}" y="${H - 6}" text-anchor="middle">${from[i] + m}'</text>`;
    if (i) out += `<line class="half" x1="${x(p.start)}" x2="${x(p.start)}" y1="${T}" y2="${H - B}"/>`;
  });
  for (const s of sides) {
    let sum = 0,
      d = `M${x(0)} ${y(0)}`,
      dots = '';
    const steps = shots.filter((q) => q.side === s);
    for (const q of steps) {
      d += `H${x(q.t)}`;
      sum += q.xg;
      d += `V${y(sum)}`;
      if (q.goal) dots += `<circle cx="${x(q.t)}" cy="${y(sum)}" r="4.5"/>`;
    }
    for (const g of goals.filter((q) => q.side === s && q.ownGoal))
      dots += `<circle class="own" cx="${x(g.t)}" cy="${y(steps.filter((q) => q.t <= g.t).reduce((n, q) => n + q.xg, 0))}" r="4.5"/>`;
    out += `<g class="${s}"><path d="${d}H${x(match.duration)}"/>${dots}</g>`;
  }
  return frame(
    `0 0 ${W} ${H}`,
    `Expected goals through the match: ${names[0]} ${total('home').toFixed(2)}, ${names[1]} ${total('away').toFixed(2)}`,
    'chancesheet',
    out,
  );
}

/** Expected goals for and against in each quarter of an hour. parts: [{ us, them }] */
export function partSheet(parts, label) {
  const top = Math.max(...parts.flatMap((p) => [p.us, p.them])) || 1,
    names = ['0–15', '16–30', '31–45+', '46–60', '61–75', '76–90+'],
    h = (v) => f1((v / top) * 74);
  return frame(
    '0 0 360 118',
    label,
    'partsheet',
    parts
      .map((p, i) => {
        const x = 8 + i * 59;
        return `<rect class="us" x="${x}" y="${f1(94 - h(p.us))}" width="22" height="${h(p.us)}"><title>${names[i]}: ${p.us.toFixed(1)} made</title></rect><rect class="them" x="${x + 24}" y="${f1(94 - h(p.them))}" width="22" height="${h(p.them)}"><title>${names[i]}: ${p.them.toFixed(1)} allowed</title></rect><text x="${x + 23}" y="110" text-anchor="middle">${names[i]}</text>`;
      })
      .join('') + '<line class="gridline" x1="4" x2="356" y1="94" y2="94"/>',
  );
}

/** Expected goals for and against, match by match, oldest first. list: [{ us, them, name, tip }] */
export function runSheet(list, label, W = 640) {
  const H = 190,
    L = 30,
    B = 24,
    T = 10,
    top = Math.max(1, Math.ceil(Math.max(...list.flatMap((m) => [m.us, m.them])) * 2) / 2),
    step = (W - L - 6) / list.length,
    bar = Math.min(26, Math.max(2, step * 0.36)),
    y = (v) => f1(H - B - (v / top) * (H - T - B));
  let out = '';
  for (let v = 0; v <= top + 0.01; v += top > 2.5 ? 1 : 0.5)
    out += `<line class="gridline" x1="${L}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 7}" y="${f1(Number(y(v)) + 4)}" text-anchor="end">${v}</text>`;
  const every = Math.ceil(54 / step); // leaves out names where they would run into each other
  list.forEach((m, i) => {
    const mid = L + step * (i + 0.5);
    out += `<g><title>${m.tip}</title><rect class="us" x="${f1(mid - bar - 0.5)}" y="${y(m.us)}" width="${f1(bar)}" height="${f1(H - B - y(m.us))}"/><rect class="them" x="${f1(mid + 0.5)}" y="${y(m.them)}" width="${f1(bar)}" height="${f1(H - B - y(m.them))}"/></g>`;
    if (i % every === 0) out += `<text x="${f1(mid)}" y="${H - 6}" text-anchor="middle">${m.name}</text>`;
  });
  return frame(`0 0 ${W} ${H}`, label, 'partsheet runsheet', out);
}

/** Where somebody touched the ball: 12 by 8 squares, brighter is more. code: one character a square, from engine/scouting.mjs */
export function touchSheet(code, label) {
  const squares = Array.from(code, (c, i) => {
    const v = (c.charCodeAt(0) - 48) / 40;
    return v < 0.03
      ? ''
      : `<rect x="${(i % 12) * 10}" y="${Math.floor(i / 12) * 10}" width="10" height="10" opacity="${v.toFixed(2)}"/>`;
  }).join('');
  return frame('-2 -2 124 84', label, 'touchsheet', `${squares}<path class="ink" d="${WHOLE}"/>`);
}
export const metres = (x, y = 0) => Math.hypot((120 - x) * METRES[0], (40 - y) * METRES[1]);
