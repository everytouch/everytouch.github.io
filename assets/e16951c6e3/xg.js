// Expected goals: how often a shot like this one goes in. engine/xg.mjs works the weights out from the open games and tests them on games they have not seen.
// Everything here uses only what any event file has, so a match somebody brings themselves gets the same model.
// Places are in the shooting team's own direction: 0 to 120 towards the goal, 0 to 80 across.

const GOAL_X = 120,
  LEFT = 36,
  RIGHT = 44;
/** Distance to the middle of the goal, in yards, and how much of the goal the shooter can see, in radians. */
export function view(x, y) {
  const dx = Math.max(0.5, GOAL_X - x),
    a = Math.hypot(dx, LEFT - y),
    b = Math.hypot(dx, RIGHT - y),
    c = RIGHT - LEFT;
  return {
    distance: Math.hypot(dx, 40 - y),
    angle: Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - c * c) / (2 * a * b)))),
  };
}
const wide = (p) => p.y < 21 || p.y > 59;
/** What the model looks at. `acts` is the attack up to the shot, oldest first, the shot last. */
export function features(shot, acts = []) {
  const { distance, angle } = view(shot.x, shot.y),
    i = acts.indexOf(shot),
    before = (i > 0 ? acts[i - 1] : null) ?? {},
    pass = before.type === 'Pass' && shot.t - before.t < 6 ? before : null,
    head = shot.header ? 1 : 0,
    start = acts[0] ?? shot,
    cross = pass && wide(pass) && pass.x > 85 ? 1 : 0;
  return [
    1,
    distance / 10,
    Math.log(distance),
    angle,
    head,
    (head * distance) / 10,
    shot.how === 'free kick' ? 1 : 0,
    pass && ['corner', 'free kick', 'throw-in'].includes(pass.how) ? 1 : 0,
    cross,
    pass && !cross && pass.x > 100 && !pass.how ? 1 : 0, // pulled back or squared from close to the goal
    before.type === 'Dribble' && before.success ? 1 : 0,
    before.type === 'Shot' && shot.t - before.t < 5 ? 1 : 0, // a rebound
    shot.t - start.t < 15 && start.x < 60 && !start.how ? 1 : 0, // a quick break from the own half
  ];
}
export const FEATURES = [
  'start',
  'distance',
  'distance, bending',
  'view of the goal',
  'header',
  'header from far',
  'direct free kick',
  'after a set piece',
  'after a cross',
  'pulled back',
  'after a dribble',
  'rebound',
  'quick break',
];
const squash = (z) => 1 / (1 + Math.exp(-z));
/** Opens web/data/xg.json. Wyscout writes most shots down a few yards further out than other sources do, so its games have weights of their own. */
export function openXG(file, source) {
  const { weights, penalty } = source === 'wyscout' ? file.wyscout : file.exact;
  return {
    of: (shot, acts) =>
      shot.how === 'penalty' ? penalty : squash(features(shot, acts).reduce((n, f, i) => n + f * weights[i], 0)),
  };
}
/** Gives every shot of a match its chance, for games whose source has none. Attacks come from findAttacks in danger.js. */
export function addXG(attacks, model) {
  const all = new Map();
  for (const k of attacks) for (const a of k.acts) if (a.type === 'Shot') all.set(a, model.of(a, k.acts));
  return all;
}
/** Writes our chances into a match whose source has none, so that the pages that follow the clock can use them like any other number. */
export function rate(data, attacks, model) {
  if (data.stats.some((s) => s.key === 'xg')) return data;
  for (const [a, xg] of addXG(attacks, model)) (a.stats ??= {}).xg = xg;
  const i = data.stats.findIndex((s) => s.key === 'goals');
  data.stats.splice(i + 1, 0, {
    key: 'xg',
    label: 'Expected goals',
    group: 'Shooting',
    help: 'How many goals the shots taken would usually produce, by our own model.',
    decimals: 2,
  });
  return data;
}
