// What the tracking says about the film that opens the Film Room. The page's sentences and the numbers beside the film both come from here.
// d: web/data/film-room.json, five frames a second. f: a frame, which may fall between two. Places are in meters from the left goal line and the near touchline.
const mix = (list, f, k, n, last) => {
  const i = Math.min(last, Math.floor(f)),
    j = Math.min(last, i + 1),
    a = list[i * n + k];
  return a + (list[j * n + k] - a) * (f - i);
};
const last = (d) => d.seconds * d.fps;
export const placeAt = (d, k, f) => [0, 1].map((q) => mix(d.players[k].pos, Math.min(f, last(d)), q, 2, last(d)) / 10);
export const boxAt = (d, k, f) => [0, 1, 2, 3].map((q) => mix(d.players[k].box, Math.min(f, last(d)), q, 4, last(d)));
export const speedOf = (d, k, f) => mix(d.players[k].v, Math.min(f, last(d)), 0, 1, last(d)) * 0.36;
export const apart = (d, a, b, f) => {
  const [p, q] = [placeAt(d, a, f), placeAt(d, b, f)];
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
};
export const outfield = (d, team) => d.players.flatMap((p, k) => (p.team === team && !p.keeper ? [k] : []));
/** The four outfield players nearest their own goal, which is the left one for team 0. */
export const deepest = (d, team, f) =>
  outfield(d, team)
    .map((k) => [k, team ? 105 - placeAt(d, k, f)[0] : placeAt(d, k, f)[0]])
    .sort((a, b) => a[1] - b[1])
    .slice(0, 4);
/** How far the last four are from their own goal, on average. */
export const lineHeight = (d, team, f) => deepest(d, team, f).reduce((s, [, x]) => s + x, 0) / 4;
/** For a fixed four: meters between the deepest and the highest, how far across the pitch they stretch, and how far up they stand. */
export function shapeOf(d, four, team, f) {
  const at = four.map((k) => placeAt(d, k, f)),
    x = at.map((p) => (team ? 105 - p[0] : p[0])),
    y = at.map((p) => p[1]);
  return {
    gap: Math.max(...x) - Math.min(...x),
    wide: Math.max(...y) - Math.min(...y),
    height: x.reduce((s, v) => s + v, 0) / 4,
  };
}
export const frames = (d, c) => Array.from({ length: (c.to - c.from) * d.fps + 1 }, (_, i) => c.from * d.fps + i);
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** The figures the page's sentences quote. */
export function summary(d) {
  const [line, race, burst] = d.chapters,
    all = frames(d, line).map((f) => shapeOf(d, line.four, 0, f)),
    [red, cream] = race.who,
    sprint = frames(d, race),
    best = (k, list) => Math.max(...list.map((f) => speedOf(d, k, f)));
  const gaps = sprint.map((f) => apart(d, red, cream, f)),
    near = gaps.indexOf(Math.min(...gaps)),
    run = frames(d, { from: burst.run[0], to: burst.run[1] }),
    back = frames(d, burst),
    way = (k, list) =>
      list
        .slice(1)
        .reduce((s, f, i) => s + Math.hypot(...placeAt(d, k, f).map((v, q) => v - placeAt(d, k, list[i])[q])), 0),
    heights = back.map((f) => lineHeight(d, 0, f));
  return {
    line: {
      usual: middle(all.map((s) => s.gap)),
      most: Math.max(...all.map((s) => s.gap)),
      wide: middle(all.map((s) => s.wide)),
      height: middle(all.map((s) => s.height)),
      seconds: line.to - line.from,
    },
    race: { start: gaps[0], end: gaps[near], red: best(red, sprint), cream: best(cream, sprint) },
    burst: {
      meters: way(burst.who, run),
      seconds: burst.run[1] - burst.run[0],
      top: best(burst.who, run),
      from: heights[0],
      to: heights.at(-1),
      took: burst.to - burst.from,
      back: outfield(d, 0).filter((k) => best(k, back) >= 20).length,
    },
  };
}
