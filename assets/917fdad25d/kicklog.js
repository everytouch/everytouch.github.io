// The kicks a visitor keeps: read, stored, put together with a copy from another device, and compared from day to day. No page code in here.
import { KINDS } from './kickfit.js';
import { TURN, spinFor } from './physics.js';
export const KEEP = 'every-touch-kicks',
  MOST = 400, // about two million letters, which every browser can hold
  ENOUGH = 3; // kicks on a day before that day is compared with another
const NUMBERS = ['speed', 'up', 'lift', 'cd', 'far', 'spin', 'g'],
  fine = (v, most = 1e4) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < most;

/** One kick with only the parts this site knows, or null. What is stored, and above all a copy that is opened, could hold anything. */
export function tidyKick(k) {
  if (!k || typeof k !== 'object' || typeof k.name !== 'string' || !Object.hasOwn(KINDS, k.kind)) return null;
  if (typeof k.when !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(k.when)) return null;
  const d = new Date(`${k.when}T12:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== k.when) return null; // no February 30
  const is = {};
  for (const n of NUMBERS) {
    const p = k.is?.[n];
    if (Array.isArray(p) && p.length === 2 && fine(p[0]) && fine(p[1]) && p[1] >= 0) is[n] = [p[0], p[1]];
  }
  if (!is.speed) return null;
  return {
    name: k.name.trim().slice(0, 60) || KINDS[k.kind].name,
    kind: k.kind,
    when: k.when,
    is,
    miss: fine(k.miss) ? k.miss : 0,
    n: fine(k.n) ? k.n : 0,
    time: fine(k.time) ? k.time : 0,
    ...(Array.isArray(k.q) && k.q.length === 10 && k.q.every((v) => fine(v)) ? { q: [...k.q] } : {}),
    ...(k.drawn === true ? { drawn: true } : {}), // the example film, which no phone made
    dots: Array.isArray(k.dots)
      ? k.dots
          .filter((p) => Array.isArray(p) && p.length === 3 && p.every((v) => fine(v)))
          .slice(0, 3000)
          .map((p) => [...p])
      : [],
  };
}
export const tidyList = (l) => (Array.isArray(l) ? l.map(tidyKick).filter(Boolean).slice(0, MOST) : []);
export function load() {
  try {
    return tidyList(JSON.parse(localStorage.getItem(KEEP) ?? '[]'));
  } catch {
    return [];
  }
}
export function store(list) {
  try {
    localStorage.setItem(KEEP, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
/** The same measurement has the same mark, whatever it is called. */
export const markOf = (k) => [k.kind, k.when, k.n, k.time, k.miss, k.is.speed[0]].join('|');
/** Puts a copy and what is here together. Nothing that is here goes away. */
export function merge(here, more) {
  const seen = new Set(here.map(markOf)),
    list = [...here];
  let twice = 0;
  for (const k of more)
    if (seen.has(markOf(k))) twice++;
    else if (list.length < MOST) {
      seen.add(markOf(k));
      list.push(k);
    }
  return { list, added: list.length - here.length, twice, left: more.length - twice - (list.length - here.length) };
}
export const copyOf = (list, day) => JSON.stringify({ what: 'Every Touch kicks', saved: day, kicks: list });
export function readCopy(text) {
  try {
    const d = JSON.parse(text);
    return tidyList(Array.isArray(d) ? d : d?.kicks);
  } catch {
    return [];
  }
}

/* ---------- What one kick says ---------- */
/** The spin in turns a second: measured from the tape, or worked out from how hard the air pushed. */
export function spinOf({ is }) {
  if (is.spin) return { turns: Math.abs(is.spin[0]), give: is.spin[1], top: is.spin[0] < 0, tape: true };
  if (!is.lift) return null;
  const push = Math.abs(is.lift[0]);
  return {
    turns: push < Math.max(0.03, is.lift[1]) ? 0 : spinFor(Math.min(0.345, push)) / TURN,
    top: is.lift[0] < 0,
    tape: false,
  };
}
/** What can be followed over time. by: from the stored number to the one on the page, d: decimals. */
export const FOLLOW = {
  speed: { name: 'Speed', unit: 'km/h', by: 3.6, d: 0, kind: 'kick' },
  far: { name: 'Carry', unit: 'm', by: 1, d: 0, kind: 'kick' },
  spin: { name: 'Spin', unit: 'turns/s', by: 1, d: 1, kind: 'kick' },
  g: { name: 'Gravity', unit: 'm/s²', by: 1, d: 2, kind: 'throw' },
};
/** [number, how far off] in the page's own unit, or null when this kick does not have it. */
export function valueOf(k, key) {
  const { by, kind } = FOLLOW[key],
    p = k.kind === kind ? k.is[key] : null;
  return p ? [Math.abs(p[0]) * by, p[1] * by] : null;
}
const mean = (l) => l.reduce((s, v) => s + v, 0) / l.length;
/** The days on which something was measured, oldest first, each with its kicks, their average, and how far off its films could be. */
export function daysOf(list, key) {
  const days = new Map();
  list.forEach((k, i) => {
    const v = valueOf(k, key);
    if (v) (days.get(k.when) ?? days.set(k.when, []).get(k.when)).push({ i, v });
  });
  return [...days]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, kicks]) => ({
      day,
      kicks,
      average: mean(kicks.map((k) => k.v[0])),
      give: mean(kicks.map((k) => k.v[1])),
    }));
}
/** Student's t for 95 times in 100, by its series in 1/n. Within 0.01 from four on. */
export const student = (n) => 1.96 + 2.372 / n + 2.823 / n ** 2 + 2.56 / n ** 3;
/**
 * The first day against the latest, among days with enough kicks. give holds two doubts: kicks differ from one to the next, which more kicks make smaller, and a day's
 * films may all be off the same way, because they share one marked length and one phone. That second doubt stays however many kicks there are.
 */
export function changeOf(list, key) {
  const days = daysOf(list, key).filter((d) => d.kicks.length >= ENOUGH);
  if (days.length < 2) return null;
  const [a, b] = [days[0], days.at(-1)],
    n = a.kicks.length + b.kicks.length - 2,
    apart = [a, b].reduce((s, d) => s + d.kicks.reduce((t, k) => t + (k.v[0] - d.average) ** 2, 0), 0) / n,
    by = b.average - a.average,
    give = Math.hypot(student(n) * Math.sqrt(apart * (1 / a.kicks.length + 1 / b.kicks.length)), a.give, b.give);
  return { from: a, to: b, by, give, sure: Math.abs(by) > give };
}
/** The kick with the largest number. */
export function bestOf(list, key) {
  let best = null;
  list.forEach((k, i) => {
    const v = valueOf(k, key);
    if (v && (!best || v[0] > best.v[0])) best = { i, k, v };
  });
  return best;
}
/** All throws together: the middle one, the lowest and the highest. */
export function gravityOf(list) {
  const g = list
    .map((k) => valueOf(k, 'g')?.[0])
    .filter(Boolean)
    .sort((a, b) => a - b);
  if (g.length < ENOUGH) return null;
  const h = g.length >> 1;
  return { n: g.length, middle: g.length % 2 ? g[h] : (g[h - 1] + g[h]) / 2, low: g[0], high: g.at(-1) };
}

/* ---------- The example ---------- */
export const GAIN = 6; // km/h that the made-up player gets faster, exactly
/** Made-up kicks, so the page can be seen before anything was measured. The same ones every time, from a draw that is typical: the tests go through hundreds of others. */
export function example(seed = 2) {
  const even = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    about = () => Math.sqrt(-2 * Math.log(1 - even())) * Math.cos(TURN * even()),
    days = ['2026-09-05', '2026-09-19', '2026-10-10', '2026-10-31', '2026-11-21'];
  return days.flatMap((when, d) => {
    const film = about() * 0.35; // what a whole day is off by, in m/s
    return Array.from({ length: 6 }, (_, i) => {
      const speed = (74 + (GAIN * d) / (days.length - 1) + about() * 2.6) / 3.6 + film,
        up = 24 + about() * 2.5;
      return {
        name: `Goal kick ${d * 6 + i + 1}`,
        kind: 'kick',
        when,
        is: {
          speed: [speed, 0.7],
          up: [up, 0.9],
          lift: [0.2 + about() * 0.02, 0.03],
          cd: [0.27 + about() * 0.03, 0.12],
          far: [speed * 1.72 + about() * 1.2, 4.5],
          ...(d > 1 ? { spin: [4.6 + d * 0.3 + about() * 0.5, 0.3] } : {}),
        },
        miss: 0.01,
        n: 160,
        time: 0.7,
        dots: [],
      };
    });
  });
}
