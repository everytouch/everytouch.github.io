// What the page for open replays adds to a match: its heading, how it was tracked, and what the numbers say.
import { $, REPLAY_COMPS } from './site.js';
import { LONG, clubTag, day, esc, kit, trail } from './views.js';
import { goalStory, moveWords } from './goals.js';

/** How the data was made. `where` goes under the pitch, `how` in the report. */
export const SOURCES = {
  dfl: {
    kind: 'Every player tracked',
    where: 'Every position is real. Cameras around the stadium followed all 22 players and the ball.',
    how: 'Cameras around the stadium measured where every player and the ball were, 25 times a second. This page uses 2.5 of those a second.',
    credit:
      'Data: <a href="https://doi.org/10.1038/s41597-025-04505-y">Bassek and others, 2025</a>, released with the league’s permission, CC BY 4.0.',
  },
  skillcorner: {
    kind: 'Every player tracked',
    where:
      'Positions were read from the TV picture. A dashed outline means the player was out of the picture, so the place is an estimate.',
    how: 'Software read every player’s place from the TV broadcast. When the camera looked elsewhere, the source estimated where players were, and close-ups and slow-motion replays leave gaps. So distances here are lower than the real ones. Sprints and top speeds only count while a player was in the picture.',
    credit: 'Data: <a href="https://github.com/SkillCorner/opendata">SkillCorner Open Data</a>, MIT license.',
  },
  wyscout: {
    kind: 'Every touch',
    where:
      'Every touch is real. Between touches, a dashed outline means the place is an estimate, from the player’s usual spot and the ball.',
    how: 'Analysts logged who touched the ball, where and when. This source does not follow players without the ball, so there are no distances or speeds.',
    credit:
      'Data: <a href="https://doi.org/10.1038/s41597-019-0247-7">Pappalardo and others, 2019</a>, from Wyscout, CC BY 4.0.',
  },
};
SOURCES.own = {
  kind: 'Your own match',
  where:
    'Every touch comes from your file or your tagging. Between touches, a dashed outline means the place is an estimate, from the player’s usual spot and the ball.',
  how: 'It is kept in this browser and nowhere else, so the address of this page works only here.',
  credit: '',
};
const num = (n) => Math.round(n).toLocaleString('en-US');

export function heading(file) {
  const m = file.match,
    name = `${m.homeShort} ${m.homeScore}–${m.awayScore} ${m.awayShort}`,
    src = SOURCES[m.source];
  document.title = `${name}, replay: ${document.title.split(': ').at(-1)}`;
  $('title').textContent = name;
  for (const [side, team] of [
    ['home', m.homeShort],
    ['away', m.awayShort],
  ]) {
    const k = kit(team),
      box = $(side);
    box.className = `team ${side} ${k.cls}`;
    box.style.cssText = k.style;
    box.querySelector('h2').textContent = team;
  }
  $('score').textContent = `${m.homeScore} – ${m.awayScore}`;
  $('trail').firstElementChild.innerHTML = trail(
    m.source === 'own'
      ? [['Analysis', '/analysis/'], ['Your own match', '/analysis/your-match/'], [esc(name)]]
      : [['Replays', '/replays/'], [REPLAY_COMPS[m.comp], `/replays/?comp=${m.comp}`], [esc(name)]],
  );
  $('reportLink').href = `/analysis/match/?game=${m.id}`;
  const pens = m.shootout
    ? `. ${m.shootout[0] > m.shootout[1] ? m.homeShort : m.awayShort} won ${Math.max(...m.shootout)}–${Math.min(...m.shootout)} on penalties`
    : '';
  $('where').innerHTML =
    `${[REPLAY_COMPS[m.comp] ?? esc(m.competition ?? 'Your own match'), m.date && day(m.date, LONG)].filter(Boolean).join(', ')}${m.stadium ? `, ${esc(m.stadium)}` : ''}${pens}`;
  $('estimate').textContent =
    `Names show for the player on the ball and the one you pick. Point at a circle to see who it is.${file.players.some((p) => !p.number) ? ' Two letters stand in for a number that is not in the data.' : ''} ${src.where}${file.track ? '' : ' Pick a player at full time to see where everyone usually was.'}`;
}

/** go: { play(goal), follow(playerId) } */
export function report(tr, clubs, minute, go) {
  const { match: m, goals } = tr.data,
    src = SOURCES[m.source],
    stories = goals.map((g) => goalStory(tr, g)),
    T = tr.teamsAt(),
    who = (id) => tr.player(id);
  const any = (key) => stories.some((s) => s[key] !== null),
    cols = [
      ['from', 'Shot from', (s) => `${Math.round(s.from)}\u00a0m`],
      ['near', 'Nearest opponent', (s) => `${s.near.d.toFixed(1)}\u00a0m`],
      ['speed', 'Scorer’s speed', (s) => `${Math.round(s.speed)}\u00a0km/h`],
    ].filter(([k]) => any(k));
  if (goals.length) {
    $('goalTable').innerHTML =
      `<thead><tr><th scope="col">Goal</th><th scope="col" class="left">How it came about</th>${cols.map(([, label]) => `<th scope="col">${label}</th>`).join('')}<th scope="col"><span class="hidden">Watch</span></th></tr></thead><tbody>${stories.map((s, i) => `<tr><th scope="row">${clubTag(clubs[s.side], 20).replace(/>[^<]*<\/span>$/, `>${esc(s.playerId ? who(s.playerId).shortName : 'Own goal')}</span>`)}<small>${minute(s.t)}${s.ownGoal && s.playerId ? ', own goal' : ''}</small></th><td class="left">${moveWords(s)}</td>${cols.map(([k, , text]) => `<td>${s[k] === null ? '–' : text(s)}</td>`).join('')}<td><button type="button" class="textlink" data-goal="${i}" aria-label="Watch the goal in minute ${minute(s.t)}">Watch</button></td></tr>`).join('')}</tbody>`;
    $('goalTable').onclick = (e) => {
      const b = e.target.closest('[data-goal]');
      if (b) go.play(goals[b.dataset.goal]);
    };
    $('goalNote').textContent =
      `Passes are counted back to the last time the other team had the ball.${any('speed') ? ' The scorer’s speed is the fastest second in the six before the shot.' : ''}${stories.some((s) => s.from === null) ? ' A dash means the data does not say.' : ''}`;
  } else $('goalPanel').hidden = true;
  if (tr.tracked) {
    const list = tr
        .leaderboard('distance')
        .map(({ player, value }) => ({ p: player, km: value, n: tr.totalsAt(player.id) })),
      most = list[0].km;
    let all = false;
    const [far, quick] = [list[0], [...list].sort((a, b) => b.n.top_speed - a.n.top_speed)[0]],
      lead = T.home.distance >= T.away.distance ? ['home', 'away'] : ['away', 'home'];
    $('runLine').textContent =
      `${clubs[lead[0]]} covered ${T[lead[0]].distance.toFixed(1)}\u00a0km and ${clubs[lead[1]]} ${T[lead[1]].distance.toFixed(1)}\u00a0km. ${far.p.shortName} ran the most, ${far.km.toFixed(1)}\u00a0km. ${quick.p.shortName} was the fastest, at ${quick.n.top_speed.toFixed(1)}\u00a0km/h.`;
    const show = () => {
      $('runTable').tBodies[0].innerHTML = (all ? list : list.slice(0, 8))
        .map(
          ({ p, km, n }) =>
            `<tr><th scope="row"><button type="button" data-id="${p.id}">${clubTag(clubs[p.side], 18).replace(/>[^<]*<\/span>$/, `>${esc(p.shortName)}</span>`)}</button></th><td>${n.sprints}</td><td>${n.top_speed ? n.top_speed.toFixed(1) : '–'}</td><td style="--w:${((km / most) * 100).toFixed(0)}%">${km.toFixed(1)}\u00a0km</td></tr>`,
        )
        .join('');
      $('runMore').textContent = all ? 'Show fewer' : `Show all ${list.length}`;
    };
    show();
    $('runMore').onclick = () => {
      all = !all;
      show();
    };
    $('runTable').onclick = (e) => {
      const b = e.target.closest('[data-id]');
      if (b) go.follow(Number(b.dataset.id));
    };
  } else $('runPanel').hidden = true;
  $('racePanel').hidden = !tr.stats.some((s) => s.key === 'xg');
  if (!$('racePanel').hidden)
    $('shotNote').textContent = 'A bigger circle is a better chance. Filled circles are goals.';
  const places = tr.tracked ? tr.data.track.players.reduce((n, p) => n + (p.moves.length * 3) / 8, 0) : 0;
  $('made').innerHTML =
    `<p>This replay is drawn from ${num(tr.actions.length)} actions${places ? ` and about ${num(Math.round(places / 1000) * 1000)} player positions` : ''}. ${src.how}</p>${tr.data.note ? `<p>${esc(tr.data.note)}</p>` : ''}<p>${src.credit}</p>`;
}
