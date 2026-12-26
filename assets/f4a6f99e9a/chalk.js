// Draws plays the way a playbook does: O for the team with the ball, X for the defenders, solid lines for passes, wavy for carries, dashed for runs. The team always attacks up the page.
// No page code here, so the page builder and the browser draw the same thing. Distances are in meters from the middle of the pitch; x is toward goal, y is to the left.
const f = (v) => v.toFixed(1);
export const RUN = {
  behind: 'Run in behind',
  run_ahead_of_the_ball: 'Run ahead of the ball',
  cross_receiver: 'Run onto a cross',
  overlap: 'Overlap',
  underlap: 'Underlap',
  support: 'Support from behind',
  coming_short: 'Come short',
  dropping_off: 'Drop off',
  pulling_wide: 'Pull wide',
  pulling_half_space: 'Move into the half space',
};
const DOES = {
  behind: 'runs in behind',
  run_ahead_of_the_ball: 'runs ahead of the ball',
  cross_receiver: 'attacks the box',
  overlap: 'overlaps',
  underlap: 'underlaps',
  support: 'follows up from behind',
  coming_short: 'comes short',
  dropping_off: 'drops off',
  pulling_wide: 'pulls wide',
  pulling_half_space: 'moves into the half space',
};
const screen =
  (half, wide) =>
  ([x, y]) => [wide / 2 - y, half - x];
/** The grass and its lines, from the goal line back to `back` meters from the middle (negative is the team's own half). */
export function grass({ length, width }, back) {
  const h = length / 2,
    deep = h - back,
    mid = width / 2,
    stripes = Array.from({ length: Math.ceil(deep / 10) }, (_, i) =>
      i % 2 ? '' : `<rect x="0" y="${i * 10}" width="${width}" height="${Math.min(10, deep - i * 10)}" class="mown"/>`,
    ).join('');
  return {
    box: `-2 -3 ${width + 4} ${f(deep + 4)}`,
    html: `<rect x="-2" y="-3" width="${width + 4}" height="${f(deep + 4)}" class="turf"/>${stripes}<path class="chalkline" d="M0 ${f(deep)}V0H${width}V${f(deep)}M${mid - 20.16} 0V16.5H${mid + 20.16}V0M${mid - 9.16} 0V5.5H${mid + 9.16}V0M${mid - 7.31} 16.5A9.15 9.15 0 0 0 ${mid + 7.31} 16.5M${mid - 3.66} 0V-2H${mid + 3.66}V0${deep >= h ? `M0 ${h}H${width}M${mid - 9.15} ${h}A9.15 9.15 0 0 1 ${mid + 9.15} ${h}${deep >= h + 9.15 ? `A9.15 9.15 0 0 1 ${mid - 9.15} ${h}` : ''}` : ''}"/>`,
  };
}
/** The point of an arrow that ends at b, coming from a. */
const point = (a, b, size = 1.5) => {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]),
    p = (k) => `${f(b[0] - size * Math.cos(t + k))} ${f(b[1] - size * Math.sin(t + k))}`;
  return `M${p(0.55)}L${f(b[0])} ${f(b[1])}L${p(-0.55)}`;
};
const line = (list) => `M${list.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}`;
/** A path with waves in it, for a player moving with the ball. */
export function wavy(list, size = 0.7, every = 2.4) {
  let far = 0;
  const out = [list[0]];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]],
      d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!d) continue;
    const parts = Math.ceil(d / 0.4);
    for (let k = 1; k <= parts; k++) {
      const u = k / parts,
        s = Math.sin(((far + d * u) / every) * 2 * Math.PI) * size,
        last = i === list.length - 1 && k === parts;
      out.push([
        a[0] + (b[0] - a[0]) * u - (last ? 0 : ((b[1] - a[1]) / d) * s),
        a[1] + (b[1] - a[1]) * u + (last ? 0 : ((b[0] - a[0]) / d) * s),
      ]);
    }
    far += d;
  }
  return out;
}
/** Every time a team tried one kind of play in a match. kind says what counts as working; pass draws solid lines. */
export function tries({ length, width }, lines, kind, group) {
  const h = length / 2,
    to = screen(h, width),
    low = Math.min(...lines.flatMap((l) => [l[0], l[2]]), h - 50),
    back = Math.max(-h, low - 3),
    g = grass({ length, width }, back),
    worked = (l) => (kind === 'shot' ? l[4] >= 3 : l[4] >= 2);
  const draw = (l) => {
    const a = to([l[0], l[1]]),
      b = to([l[2], l[3]]),
      cls = worked(l) ? 'hit' : l[4] === 2 ? 'came' : 'miss',
      tip = `<title>${l[5]}'</title>`;
    return group === 'Winning it back'
      ? `<circle class="press ${cls}" cx="${f(b[0])}" cy="${f(b[1])}" r="1">${tip}</circle>`
      : `<g class="${cls}">${tip}<path class="${group === 'Passes' ? 'thrown' : 'dash'}" d="${line([a, b])}"/><path d="${point(a, b)}"/>${l[4] === 4 ? `<circle cx="${f(a[0])}" cy="${f(a[1])}" r="1.1" class="scored"/>` : ''}</g>`;
  };
  return `<svg class="chalk" viewBox="${g.box}" role="img" aria-label="${lines.length} tries, ${lines.filter(worked).length} worked">${g.html}${[
    ...lines,
  ]
    .sort((a, b) => a[4] - b[4])
    .map(draw)
    .join('')}</svg>`;
}
/** Where someone is at a time in a play. Positions are kept five times a second, in tenths of a meter. */
export function whereAt(path, fps, t) {
  const k = Math.max(0, Math.min(path.length - 1, t * fps)),
    i = Math.floor(k),
    a = path[i],
    b = path[Math.min(path.length - 1, i + 1)];
  if (!a || !b) return a ?? b ?? null;
  const u = k - i;
  return [(a[0] + (b[0] - a[0]) * u) / 10, (a[1] + (b[1] - a[1]) * u) / 10];
}
const between = (path, fps, from, to) => {
  const out = [];
  for (let t = from; t < to; t += 1 / fps) out.push(whereAt(path, fps, t));
  out.push(whereAt(path, fps, to));
  return out.filter(Boolean);
};
export const secondsOf = (play) => (play.ball.length - 1) / play.fps;
/** One play, drawn from where everyone stood when it began. */
export function diagram({ length, width }, play) {
  const h = length / 2,
    to = screen(h, width),
    by = new Map(play.players.map((p) => [p.id, p])),
    at = (id, t) => {
      const p = whereAt(by.get(id)?.path ?? [], play.fps, t);
      return p && to(p);
    },
    busy = new Set(play.steps.flatMap((s) => [s.who, s.to].filter(Boolean))),
    end = play.steps.at(-1).t;
  const seen = [...busy].flatMap((id) => between(by.get(id)?.path ?? [], play.fps, 0, end)),
    back = Math.max(-h, Math.min(h - 46, ...seen.map((p) => p[0] - 4))),
    g = grass({ length, width }, back),
    deep = h - back;
  const parts = play.steps
    .map((s, i) => {
      const wrap = (d, cls) => `<g class="${cls}" data-step="${i}">${d}</g>`;
      if (s.do === 'pass') {
        const a = at(s.who, s.t),
          b = at(s.to, s.end);
        return a && b
          ? wrap(`<path class="thrown" d="${line([a, b])}"/><path d="${point(a, b, 1.8)}"/>`, 'ballway')
          : '';
      }
      if (s.do === 'shot') {
        const a = at(s.who, s.t),
          b = [width / 2, 0];
        return a ? wrap(`<path class="thrown" d="${line([a, b])}"/><path d="${point(a, b, 2)}"/>`, 'hit') : '';
      }
      const way = between(by.get(s.who)?.path ?? [], play.fps, s.t, s.end).map(to);
      if (way.length < 2) return '';
      const last = way.findLast((p) => Math.hypot(p[0] - way.at(-1)[0], p[1] - way.at(-1)[1]) > 0.8) ?? way[0];
      return wrap(
        `<path class="${s.do === 'run' ? 'dash' : 'thrown'}" d="${line(s.do === 'carry' ? wavy(way) : way)}"/>${s.do === 'run' ? `<path d="${point(last, way.at(-1), 1.8)}"/>` : ''}`,
        s.do === 'run' ? (s.used ? 'runway' : 'runway spare') : 'ballway',
      );
    })
    .join('');
  const men = play.players
    .map((p) => {
      const s = whereAt(p.path, play.fps, 0);
      if (!s) return '';
      const [x, y] = to(s);
      return y > deep + 3 && !busy.has(p.id)
        ? ''
        : `<g class="${p.side ? 'xs' : 'os'}${busy.has(p.id) ? ' busy' : ''}" data-man="${p.id}" transform="translate(${f(x)} ${f(y)})"><title>${p.name}, ${p.position}</title>${p.side ? '<path d="M-1.2 -1.2L1.2 1.2M1.2 -1.2L-1.2 1.2"/>' : `<circle r="1.9"/><text y=".75">${p.number}</text>`}</g>`;
    })
    .join('');
  const b = play.ball.find(Boolean),
    [bx, bz] = b ? to([b[0] / 10, b[1] / 10]) : [0, 0];
  return `<svg class="chalk" viewBox="${g.box}" role="img" aria-label="Diagram of the play">${g.html}${parts}${men}<circle class="theball" data-ball r=".85" cx="${f(bx)}" cy="${f(bz)}"/></svg>`;
}
export const place = (size, point) => screen(size.length / 2, size.width)(point);
// ---------- The words ----------
const lane = (y) =>
  y > 20.16
    ? 'on the left'
    : y > 9.16
      ? 'left of the middle'
      : y >= -9.16
        ? 'through the middle'
        : y >= -20.16
          ? 'right of the middle'
          : 'on the right';
export function nameOf(play) {
  const s = play.steps.findLast((x) => x.do === 'run' && x.used),
    p = s && play.players.find((x) => x.id === s.who),
    q = p && whereAt(p.path, play.fps, s.t);
  return q ? `${RUN[s.type]} ${lane(q[1])}` : play.start;
}
export const shooter = (play) => play.players.find((p) => p.id === play.steps.at(-1).who)?.name ?? '';
/** The steps in plain words. Runs that never got the ball share one line, because they happen together. */
export function wordsOf(play) {
  const who = (id) => play.players.find((p) => p.id === id)?.name ?? 'A teammate',
    out = [];
  for (const [i, s] of play.steps.entries()) {
    if (s.do === 'run' && !s.used) {
      const last = out.at(-1);
      if (last?.spare) {
        last.at.push(i);
        last.names.add(who(s.who));
      } else out.push({ at: [i], spare: true, names: new Set([who(s.who)]), type: s.type, s });
      continue;
    }
    out.push({
      at: [i],
      text:
        s.do === 'run'
          ? `${who(s.who)} ${DOES[s.type]}: ${Math.round(s.far)}\u00a0m at ${s.speed}\u00a0km/h.`
          : s.do === 'carry'
            ? `${who(s.who)} carries it ${Math.max(1, Math.round(s.far))}\u00a0m.`
            : s.do === 'pass'
              ? `${who(s.who)} ${s.high ? 'plays a high pass' : 'passes'} ${Math.round(s.far)}\u00a0m to ${who(s.to)}${s.past ? `, past ${s.past} defender${s.past > 1 ? 's' : ''}` : ''}.`
              : `${who(s.who)} shoots from ${s.far}\u00a0m${play.goal ? ' and scores' : ''}.`,
    });
  }
  return out.map((o) =>
    o.spare
      ? {
          at: o.at,
          spare: true,
          text:
            o.names.size > 1
              ? `${[...o.names].slice(0, -1).join(', ')} and ${[...o.names].at(-1)} run too, without getting the ball.`
              : `${[...o.names][0]} ${DOES[o.type]}, without getting the ball.`,
        }
      : o,
  );
}
