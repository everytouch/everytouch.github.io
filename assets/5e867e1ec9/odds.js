// How a season might end. Every club gets an attack and a defense rating from its games so far. Then the games left are played thousands of times with dice.
// Used by engine/this_season.mjs for this season and by engine/test_odds.mjs, which checks the method on past seasons.

/** Dice that give the same throws every time for the same seed, so the numbers on the site only change when results do. */
export function dice(seed = 1) {
  let s = seed >>> 0;
  const roll = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  return {
    roll,
    /** A number from the bell curve. */
    bell() {
      if (spare !== null) {
        const v = spare;
        spare = null;
        return v;
      }
      const r = Math.sqrt(-2 * Math.log(1 - roll())),
        a = 2 * Math.PI * roll();
      spare = r * Math.sin(a);
      return r * Math.cos(a);
    },
    /** Goals in one game for a team that scores `mean` on average. */
    goals(mean) {
      const stop = Math.exp(-mean);
      let n = 0,
        p = roll();
      while (p > stop && n < 15) {
        p *= roll();
        n++;
      }
      return n;
    },
  };
}

/** How far clubs in one league usually are from average. Found by trying values on the leagues the test does not use. */
export const SPREAD = 0.34;

/**
 * games: [{ h, a, score: [2, 1] }] with clubs as numbers 0 to n - 1. Goals are taken to follow a Poisson curve whose average depends on both clubs and on who is at home.
 * Ratings are pulled towards average (0), strongly after a few games and weakly after many.
 */
export function rate(n, games, spread = SPREAD) {
  const attack = new Float64Array(n),
    defense = new Float64Array(n),
    calm = 1 / spread ** 2;
  let base = 0.2,
    home = 0.2;
  const mean = (g) => [Math.exp(base + home + attack[g.h] - defense[g.a]), Math.exp(base + attack[g.a] - defense[g.h])];
  for (let round = 0; round < 60; round++) {
    const up = new Float64Array(n),
      upBy = new Float64Array(n).fill(calm),
      down = new Float64Array(n),
      downBy = new Float64Array(n).fill(calm);
    let all = 0,
      allBy = 0,
      own = 0,
      ownBy = 0;
    for (const g of games) {
      const [p, q] = mean(g),
        dp = g.score[0] - p,
        dq = g.score[1] - q;
      up[g.h] += dp;
      upBy[g.h] += p;
      up[g.a] += dq;
      upBy[g.a] += q;
      down[g.a] -= dp;
      downBy[g.a] += p;
      down[g.h] -= dq;
      downBy[g.h] += q;
      all += dp + dq;
      allBy += p + q;
      own += dp;
      ownBy += p;
    }
    for (let i = 0; i < n; i++) {
      attack[i] += (0.6 * (up[i] - attack[i] * calm)) / upBy[i];
      defense[i] += (0.6 * (down[i] - defense[i] * calm)) / downBy[i];
    }
    base += (0.5 * all) / allBy;
    home += (0.5 * own) / ownBy;
  }
  // How sure each rating is: more goals seen, less doubt.
  const doubt = Array.from({ length: n }, () => [calm, calm]);
  for (const g of games) {
    const [p, q] = mean(g);
    doubt[g.h][0] += p;
    doubt[g.a][0] += q;
    doubt[g.a][1] += p;
    doubt[g.h][1] += q;
  }
  return { attack, defense, base, home, doubt: doubt.map((d) => d.map((v) => 1 / Math.sqrt(v))) };
}

/**
 * Plays the rest of the season many times.
 * clubs: [{ points, scored, conceded }] now. left: [[home, away, fixed]], where fixed is an outcome somebody has chosen: 1 home win, 0 draw, -1 away win. each(order, points, play) is called once for every season played.
 * play(h, a, neutral) gives a score with that season's ratings, for play-offs.
 */
export function playOut({ clubs, left, ratings, times = 10000, seed = 1 }, each) {
  const n = clubs.length,
    d = dice(seed),
    at = new Float64Array(n),
    df = new Float64Array(n),
    pts = new Int32Array(n),
    diff = new Int32Array(n),
    made = new Int32Array(n),
    luck = new Float64Array(n),
    order = Array.from({ length: n }, (_, i) => i);
  const play = (h, a, neutral) => [
    d.goals(Math.exp(ratings.base + (neutral ? ratings.home / 2 : ratings.home) + at[h] - df[a])),
    d.goals(Math.exp(ratings.base + (neutral ? ratings.home / 2 : 0) + at[a] - df[h])),
  ];
  for (let s = 0; s < times; s++) {
    for (let i = 0; i < n; i++) {
      // Nobody knows exactly how good a club is, so each season played gives every club a slightly different strength.
      at[i] = ratings.attack[i] + ratings.doubt[i][0] * d.bell();
      df[i] = ratings.defense[i] + ratings.doubt[i][1] * d.bell();
      pts[i] = clubs[i].points;
      made[i] = clubs[i].scored;
      diff[i] = clubs[i].scored - clubs[i].conceded;
      luck[i] = d.roll();
      order[i] = i;
    }
    for (const [h, a, fixed] of left) {
      let [x, y] = play(h, a, false);
      // A chosen result: throw again until it comes up, so the goals stay realistic.
      if (fixed !== undefined && fixed !== null) {
        for (let k = 0; k < 40 && Math.sign(x - y) !== fixed; k++) [x, y] = play(h, a, false);
        if (Math.sign(x - y) !== fixed) [x, y] = [fixed > 0 ? 1 : 0, fixed < 0 ? 1 : 0];
      }
      made[h] += x;
      made[a] += y;
      diff[h] += x - y;
      diff[a] += y - x;
      if (x > y) pts[h] += 3;
      else if (x < y) pts[a] += 3;
      else {
        pts[h]++;
        pts[a]++;
      }
    }
    order.sort((i, j) => pts[j] - pts[i] || diff[j] - diff[i] || made[j] - made[i] || luck[i] - luck[j]);
    each(order, pts, play, d);
  }
}

/** One play-off tie: two legs, or a single game with `single` ("home" at the first club's ground, "neutral" for a final). Level ties are a coin toss, as penalties nearly are. */
export function tie(play, d, high, low, single) {
  if (single) {
    const [x, y] = play(high, low, single === 'neutral');
    return x === y ? (d.roll() < 0.5 ? high : low) : x > y ? high : low;
  }
  const [a, b] = play(low, high, false),
    [c, e] = play(high, low, false);
  return b + c === a + e ? (d.roll() < 0.5 ? high : low) : b + c > a + e ? high : low;
}

/** The chance of a home win, a draw and an away win. */
export function chances(ratings, h, a) {
  const p = Math.exp(ratings.base + ratings.home + ratings.attack[h] - ratings.defense[a]),
    q = Math.exp(ratings.base + ratings.attack[a] - ratings.defense[h]),
    out = [0, 0, 0],
    of = (mean) => {
      const l = [Math.exp(-mean)];
      for (let k = 1; k < 13; k++) l.push((l[k - 1] * mean) / k);
      return l;
    },
    P = of(p),
    Q = of(q);
  P.forEach((x, i) => Q.forEach((y, j) => (out[i > j ? 0 : i === j ? 1 : 2] += x * y)));
  const all = out[0] + out[1] + out[2];
  return out.map((v) => v / all);
}

/**
 * How often every club ends in every place, with the play-offs played too.
 * rules: { up, off, cup, down }. up: places that go straight up. off: the last play-off place. cup: the last Champions League place.
 */
export function seasonOdds({ clubs, left, ratings, rules, times, seed }) {
  const n = clubs.length,
    seen = clubs.map(() => ({ places: new Array(n).fill(0), won: 0, points: new Map(), sum: 0 }));
  playOut({ clubs, left, ratings, times, seed }, (order, pts, play, d) => {
    if (rules.off) {
      const list = order.slice(rules.up, rules.off);
      let [a, b, c, e] = list;
      if (list.length === 6) {
        // New in the Championship in 2026/27: 5th plays 8th and 6th plays 7th once, and third meets the lower placed of the two who come through.
        const [, , five, six, seven, eight] = list;
        [c, e] = [tie(play, d, five, eight, 'home'), tie(play, d, six, seven, 'home')].sort(
          (x, y) => order.indexOf(x) - order.indexOf(y),
        );
      }
      seen[tie(play, d, tie(play, d, a, e), tie(play, d, b, c), 'neutral')].won++;
    }
    order.forEach((i, place) => {
      const q = seen[i];
      q.places[place]++;
      q.sum += pts[i];
      q.points.set(pts[i], (q.points.get(pts[i]) ?? 0) + 1);
    });
  });
  const share = (v) => Math.round((v / times) * 1e4) / 1e4,
    within = (q, a, b) => share(q.places.slice(a, b).reduce((x, y) => x + y, 0));
  return seen.map((q) => {
    const list = [...q.points].sort((a, b) => a[0] - b[0]),
      at = (part) => {
        let run = 0;
        return list.find(([, v]) => (run += v) >= part * times)[0];
      },
      straight = within(q, 0, rules.up);
    return {
      expect: Math.round((q.sum / times) * 10) / 10,
      range: [at(0.1), at(0.9)],
      places: q.places.map(share),
      ...(rules.up
        ? { up: straight, off: within(q, rules.up, rules.off), promoted: share(q.won + straight * times) }
        : { first: within(q, 0, 1), cup: within(q, 0, rules.cup) }),
      down: within(q, n - rules.down, n),
      points: list.map(([p, v]) => [p, share(v)]),
    };
  });
}
/** 0.034 as "3%". Nothing is called certain or impossible unless every single season said so. */
export const percent = (v) =>
  v === 0 ? '0%' : v === 1 ? '100%' : v < 0.01 ? '<1%' : v > 0.99 ? '>99%' : `${Math.round(v * 100)}%`;
