// The report on one cup game or tie: how it went, how far each club got that season, and their earlier meetings.
// The address says which: /tie/?m=fa-cup-2015-16-final-crystal-palace-v-man-united
import {
  $,
  REPLAYS,
  hasPage,
  leagueName,
  sharedLeagues,
  clubURL,
  fullName,
  getJSON,
  loadLeague,
  matchURL,
  param,
  shirtSVG,
  slug,
  sorry,
  years,
} from './site.js';
import { GROUPED, groupTable, tieId, tieURL, tiesOf } from './ties.js';
import { goalsOf, howItWent, timeline } from './timeline.js';
import { LONG, badge, clubTag, day, esc, joined, kit, trail, winnerOf } from './views.js';

const [, cup, season, id] = (param('m') ?? '').match(/^(.+?)-(\d{4}(?:-\d\d)?)-(.+)$/) ?? [],
  NAMES = JSON.parse($('found').dataset.cups),
  info = NAMES[cup],
  key = `${cup}-${season}`;
const none = () => {
  $('found').removeAttribute('aria-busy');
  $('found').hidden = true;
  $('none').hidden = false;
  document.title = `Match not found: ${document.title.split(': ').at(-1)}`;
};
const tag = (name) => (hasPage(name) ? clubTag(esc(name)) : `<span>${esc(name)}</span>`),
  score = (s) => (s[0] === null ? 'v' : s.join('–')),
  upper = (s) => s.replace(/^./, (c) => c.toUpperCase()),
  unsure = (m) => /who was at home/.test(m.note ?? '');
const the = (round) =>
  /^(Final|Semi|Quarter|Group|League|Round|First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Preliminary|Knockout)/.test(
    round,
  )
    ? `the ${round.toLowerCase()}`
    : round;
const KIND = { pen: ' (penalty)', og: ' (own goal)' };

if (!info) none();
else {
  const file = await getJSON(`data/${info.folder}/${key}.json`).catch((e) =>
    /404/.test(e.message) ? null : (sorry($('facts')), Promise.reject(e)),
  );
  const rounds = file?.rounds.map((r) => ({
    ...r,
    grouped: GROUPED.test(r.name),
    ties: GROUPED.test(r.name)
      ? r.matches.map((m) => ({
          a: m.homeShort,
          b: m.awayShort,
          sum: [m.homeScore, m.awayScore],
          games: [m],
          through: null,
          notes: [],
          pens: null,
        }))
      : tiesOf(r, cup, season),
  }));
  const at = rounds?.findIndex((r) => r.ties.some((t) => tieId(r.name, t) === id)) ?? -1;
  if (at < 0) none();
  else
    draw(
      rounds,
      rounds[at],
      rounds[at].ties.find((t) => tieId(rounds[at].name, t) === id),
    );
}

function draw(rounds, round, t) {
  if (info.folder === 'academy') {
    const menu = document.querySelector('header.site nav');
    menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
    menu.querySelector('[href="/academy/"]')?.setAttribute('aria-current', 'page');
  }
  const last = t.games.at(-1),
    legs = t.games.length > 1,
    replay = t.notes.includes('replay'),
    title = `${t.a} ${score(t.sum)} ${t.b}`,
    about = `${info.name} ${years(season)}`;
  document.title = `${title}, ${about} ${round.name.toLowerCase()}: ${document.title.split(': ').at(-1)}`;
  $('title').textContent = title;
  const scorers = (club) => {
    const by = new Map();
    for (const m of legs && replay ? [last] : t.games)
      for (const p of m.goals?.[m.homeShort === club ? 0 : 1] ?? [])
        by.set(p.name, [...(by.get(p.name) ?? []), ...p.goals]);
    return [...by]
      .map(([name, goals]) => `${name} ${goals.map((g) => (g.at ? `${g.at}'` : '') + (KIND[g.kind] ?? '')).join(', ')}`)
      .join(', ');
  };
  for (const [side, name] of [
    ['home', t.a],
    ['away', t.b],
  ]) {
    const k = kit(name),
      box = $(side);
    box.className = `team ${side} ${k.cls}`;
    box.style.cssText = k.style;
    box.querySelector('h2').innerHTML = hasPage(name) ? `<a href="${clubURL(name)}">${esc(name)}</a>` : esc(name);
    box.querySelector('p').textContent = scorers(name);
  }
  $('trail').firstElementChild.innerHTML = trail([
    [info.back, info.base],
    [esc(info.name), `${info.base}${cup}/`],
    [years(season), `${info.base}${cup}/${season}/`],
    [esc(title)],
  ]);
  $('score').textContent = score(t.sum).replace('–', ' – ');
  $('clock').textContent = t.pens
    ? `${t.pens.join('–')} on penalties`
    : legs && !replay
      ? 'Two games together'
      : last.extra
        ? 'After extra time'
        : replay
          ? 'Replay'
          : 'Full time';
  $('where').innerHTML = `${round.name}${last.group ? `, Group ${last.group}` : ''}, ${
    legs
      ? t.games
          .map((m) => (m.date ? day(m.date, { day: 'numeric', month: 'long' }) : ''))
          .filter(Boolean)
          .join(' and ')
      : last.date
        ? day(last.date, LONG)
        : 'date not known'
  }${!legs && last.stadium ? `, ${esc(last.stadium)}` : ''}`;

  // ---------- The game ----------
  const winner = t.through ?? (round.grouped ? winnerOf(last) : null),
    ruled = !!winner && !!t.ahead && t.ahead !== winner,
    best = ruled ? t.ahead : winner,
    beaten = best === t.a ? t.b : t.a,
    facts = [],
    sum = best === t.a ? t.sum : [...t.sum].reverse(),
    away = t.notes.some((n) => /away goals/.test(n)); // ruled: the other club went through all the same
  if (winner && t.sum[0] !== null)
    facts.push(
      `${esc(fullName(best))} beat ${esc(fullName(beaten))} ${t.pens ? `${Math.max(...t.pens)}–${Math.min(...t.pens)} on penalties, after ${sum.join('–')}` : away ? `on away goals, after ${sum.join('–')}` : sum.join('–')}${t.pens ? '' : replay ? ' in a replay' : legs ? ' over two games' : last.extra ? ' after extra time' : ''} in ${the(round.name)} of the ${esc(info.name)}${ruled ? ', but did not go through' : ''}.`,
    );
  else if (t.sum[0] !== null)
    facts.push(
      `${esc(fullName(t.a))} and ${esc(fullName(t.b))} drew ${t.sum.join('–')} in ${the(round.name)} of the ${esc(info.name)}.`,
    );
  if (!ruled && t.notes.some((n) => /went through/.test(n)))
    facts.push(`${upper(t.notes.find((n) => /went through/.test(n)))}.`);
  if (legs && !replay && winner && !ruled) {
    const lost = t.games[0],
      gap = winner === lost.homeShort ? lost.homeScore - lost.awayScore : lost.awayScore - lost.homeScore;
    const back = t.games[1],
      s = back.homeShort === winner ? [back.homeScore, back.awayScore] : [back.awayScore, back.homeScore];
    if (gap < 0)
      facts.push(
        `${esc(winner)} lost the first game ${lost.homeScore > lost.awayScore ? `${lost.homeScore}–${lost.awayScore}` : `${lost.awayScore}–${lost.homeScore}`} and won the second ${s.join('–')}${back.extra ? ' after extra time' : ''}.`,
      );
  }
  if (!legs || replay) facts.push(...howItWent(last).map(esc));
  const runs = [t.a, t.b].map((club) => ({
      club,
      games: rounds.flatMap((r, i) => r.ties.filter((x) => x.a === club || x.b === club).map((x) => ({ r, i, x }))),
    })),
    here = rounds.indexOf(round),
    next = winner && runs.find((r) => r.club === winner).games.filter((g) => g.i > here && g.r.name !== 'Third place');
  if (round.name === 'Final' && winner) facts.push(`${esc(winner)} won the cup.`);
  else if (next?.length) {
    const end = next.at(-1),
      other = end.x.a === winner ? end.x.b : end.x.a;
    facts.push(
      end.r.name === 'Final'
        ? end.x.through === winner
          ? `${esc(winner)} went on to win the cup, beating ${esc(other)} in the final.`
          : `${esc(winner)} went on to lose the final to ${esc(other)}.`
        : end.r.grouped
          ? ''
          : `${esc(winner)} later went out in ${the(end.r.name)}, to ${esc(other)}.`,
    );
  }
  $('gameTitle').textContent = legs && !replay ? 'The two games' : 'The game';
  $('facts').innerHTML = joined(
    facts
      .filter(Boolean)
      .map((f) => `<p>${f}</p>`)
      .join(''),
  );
  const film = t.games.find((m) => m.id);
  if (film && REPLAYS)
    $('facts').insertAdjacentHTML(
      'beforeend',
      `<p class="actions"><a class="button main" href="${matchURL({ ...film, league: 'champions-league', season })}">Watch the replay</a></p>`,
    );
  const label = (m, i) =>
      legs
        ? `${replay ? (i ? 'Replay' : 'First game') : `Game ${i + 1}`}: ${esc(m.homeShort)} ${score([m.homeScore, m.awayScore])} ${esc(m.awayShort)}${m.date ? `, ${day(m.date)}` : ''}${m.stadium ? `, ${esc(m.stadium)}` : ''}`
        : '',
    drawn = t.games.map((m, i) =>
      goalsOf(m)?.length
        ? timeline(m, { title: label(m, i), total: info.short && m.extra ? 110 : 0 })
        : legs
          ? `<div class="went"><h3>${label(m, i)}</h3>${m.homeScore === 0 && m.awayScore === 0 ? '<p class="note">No goals.</p>' : ''}</div>`
          : '',
    );
  const known = t.games.some((m) => goalsOf(m)?.length);
  $('wentPanel').hidden = !known;
  $('went').innerHTML = drawn.join('');
  $('noGoals').hidden = known || t.sum[0] === null || t.games.every((m) => m.homeScore + m.awayScore === 0);
  if (t.games.some(unsure))
    $('facts').insertAdjacentHTML('beforeend', '<p class="note">The source does not say who was at home.</p>');
  const extra = t.games.map((m) => m.note).filter((n) => n && !/who was at home/.test(n));
  if (extra.length) $('facts').insertAdjacentHTML('beforeend', `<p class="note">${extra.map(esc).join('. ')}.</p>`);

  // ---------- Each club's cup run ----------
  const line = ({ r, x }, club) => {
    const other = x.a === club ? x.b : x.a,
      s = x.a === club ? x.sum : [...x.sum].reverse(),
      won = x.through ?? winnerOf(x.games[0]),
      letter = r.grouped ? (won === club ? 'W' : won ? 'L' : 'D') : x.through === club ? 'W' : x.through ? 'L' : 'D',
      d = x.games.at(-1).date;
    return `<tr${x === t ? ' class="on" aria-current="true"' : ''}><td>${r.name}</td><th scope="row"><a href="${tieURL(key, r.name, x)}">${tag(other)}</a></th><td><span class="oneline">${badge(letter)} ${score(s)}</span>${x.pens ? ` <small>(${(x.a === club ? x.pens : [...x.pens].reverse()).join('–')} pens)</small>` : ''}</td><td>${d ? day(d, { day: 'numeric', month: 'short' }) : '–'}</td></tr>`;
  };
  $('runs').innerHTML = runs
    .map(({ club, games }) => {
      const all = games.flatMap((g) => g.x.games).filter((m) => m.homeScore !== null),
        f = all.reduce((n, m) => n + (m.homeShort === club ? m.homeScore : m.awayScore), 0),
        a = all.reduce((n, m) => n + (m.homeShort === club ? m.awayScore : m.homeScore), 0);
      return `<div><h3>${tag(club)}</h3><p class="note">${all.length} game${all.length === 1 ? '' : 's'}, ${f} scored, ${a} let in.</p><table class="data games"><thead><tr><th scope="col">Round</th><th scope="col">Opponent</th><th scope="col">Result</th><th scope="col">Date</th></tr></thead><tbody>${games.map((g) => line(g, club)).join('')}</tbody></table></div>`;
    })
    .join('');
  if (last.group) {
    const rows = groupTable(
      round.matches.filter((m) => m.group === last.group),
      season < '1995' ? 2 : 3,
      cup === 'coppa-italia',
    );
    $('runs').insertAdjacentHTML(
      'beforeend',
      `<div><h3>Group ${last.group}, final table</h3><table class="data games"><tbody>${rows.map((x, i) => `<tr${[t.a, t.b].includes(x.t) ? ' class="on"' : ''}><td>${i + 1}</td><th scope="row">${tag(x.t)}</th><td>${x.w} won, ${x.d} drawn, ${x.l} lost</td><td>${x.p} points</td></tr>`).join('')}</tbody></table></div>`,
    );
  }

  const others = round.ties.filter((x) => x !== t);
  $('others').hidden = !others.length;
  $('othersTitle').textContent = `More from ${the(round.name)}`;
  $('othersList').innerHTML = others
    .slice(0, 24)
    .map(
      (x) =>
        `<a class="fixture" href="${tieURL(key, round.name, x)}"><span class="side${(x.through ?? winnerOf(x.games[0])) === x.a ? ' won' : ''}">${esc(x.a)}${hasPage(x.a) ? shirtSVG(x.a) : ''}</span><b>${score(x.sum).replace('–', ' – ')}</b><span class="side${(x.through ?? winnerOf(x.games[0])) === x.b ? ' won' : ''}">${hasPage(x.b) ? shirtSVG(x.b) : ''}${esc(x.b)}</span></a>`,
    )
    .join('');
  $('found').removeAttribute('aria-busy');
  meetings(t).catch(() => {
    $('pairNote').textContent = 'The earlier meetings did not load.';
  });
}

/** Cup meetings since 1992, and league meetings since 2010 where both clubs have been in the same league here. */
async function meetings(t) {
  const names = [t.a, t.b].sort((x, y) => slug(x).localeCompare(slug(y))),
    part = await getJSON(`data/meetings/${info.folder}-${slug(names[0])[0] ?? '0'}.json`).catch((e) =>
      /404/.test(e.message) ? {} : Promise.reject(e),
    ),
    list = part[names.join('|')] ?? [];
  const rows = list.map(([c, s, r, first, a, b, note, date]) => {
    const x = { a: first ? names[0] : names[1], b: first ? names[1] : names[0], sum: [a, b] };
    return {
      s,
      date,
      here: c === cup && s === season && tieId(r, x) === id,
      html: `<a class="fixture" href="${tieURL(`${c}-${s}`, r, x)}"><span class="side${a > b ? ' won' : ''}">${esc(x.a)}</span><b>${score(x.sum).replace('–', ' – ')}</b><span class="side${b > a ? ' won' : ''}">${esc(x.b)}</span></a><small>${NAMES[c].name}, ${r.toLowerCase()}${note ? `, ${esc(note)}` : ''}</small>`,
    };
  });
  if (info.folder === 'cups' && hasPage(t.a) && hasPage(t.b))
    for (const l of await sharedLeagues(t.a, t.b).catch(() => [])) {
      const all = await loadLeague(l).catch(() => []);
      for (const m of all)
        if ([m.homeShort, m.awayShort].includes(t.a) && [m.homeShort, m.awayShort].includes(t.b))
          rows.push({
            s: m.season,
            date: m.date,
            html: `<a class="fixture" href="${matchURL(m)}"><span class="side${winnerOf(m) === m.homeShort ? ' won' : ''}">${esc(m.homeShort)}</span><b>${m.homeScore} – ${m.awayScore}</b><span class="side${winnerOf(m) === m.awayShort ? ' won' : ''}">${esc(m.awayShort)}</span></a><small>${leagueName(l)}</small>`,
          });
    }
  $('pairNote').textContent =
    rows.length > 1
      ? `${rows.length} meetings here: cups since 1992, leagues since 2010.`
      : 'This is the only time they met in the cups here, which go back to 1992.';
  $('pair').innerHTML =
    rows.length > 1
      ? rows
          .sort((p, q) => q.s.localeCompare(p.s) || (q.date || '').localeCompare(p.date || ''))
          .map((r) => `<div class="met${r.here ? ' on' : ''}"><span>${years(r.s)}</span><div>${r.html}</div></div>`)
          .join('')
      : '';
}
