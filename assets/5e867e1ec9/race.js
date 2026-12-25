// The promotion race of an English league: any season, week by week, with its play-offs and the points it took.
import { $, getJSON, myClub, param, setParams, sorry, years } from './site.js';
import { join, raceStory, raceTitle, zonesOf } from './racewords.js';
import { createRace } from './racechart.js';
import { playoffHTML } from './playoffs.js';
import { dotTips } from './dots.js';
const league = document.documentElement.dataset.id,
  start = $('season').value,
  prize = { championship: 'the Premier League', 'league-one': 'the Championship', 'league-two': 'League One' }[league],
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let d = null,
  club = '',
  week = 0,
  playing = 0,
  turn = 0;
const chart = createRace($('raceholder'), (name) => {
    $('club').value = name;
    pick();
  }),
  slider = $('week');
/** Points after every week. The last week is the official total, with anything the league took away. */
function pointsOf({ clubs, matches, weeks }) {
  const all = new Map(clubs.map((c) => [c.team, Array(weeks).fill(0)]));
  for (const m of matches) {
    const home = Math.sign(m.homeScore - m.awayScore);
    all.get(m.homeShort)[m.week - 1] += home > 0 ? 3 : home ? 0 : 1;
    all.get(m.awayShort)[m.week - 1] += home < 0 ? 3 : home ? 0 : 1;
  }
  for (const c of clubs) {
    const p = all.get(c.team);
    for (let i = 1; i < weeks; i++) p[i] += p[i - 1];
    p[weeks - 1] = c.points;
  }
  return all;
}
function draw(w) {
  week = w;
  const whole = Math.floor(w);
  slider.value = whole;
  $('weekText').textContent = whole === d.weeks ? 'Final table' : `Matchweek ${whole}`;
  slider.setAttribute('aria-valuetext', whole === d.weeks ? 'Final table' : `After matchweek ${whole}`);
  chart.at(w);
}
function pick() {
  club = $('club').value;
  chart.pick(club);
  $('clubStory').textContent = raceStory(d.clubs, d.off, club);
  save();
}
const save = () =>
  setParams({ season: $('season').value === start ? '' : $('season').value, club: club === d.first ? '' : club });
function stop() {
  cancelAnimationFrame(playing);
  clearTimeout(playing);
  playing = 0;
  $('play').textContent = 'Play the season';
  if (d && week % 1) draw(Math.round(week));
}
/** About three and a half weeks a second, so a season takes about thirteen seconds. */
function play() {
  if (playing) {
    stop();
    return;
  }
  if (week >= d.weeks) draw(1);
  $('play').textContent = 'Pause';
  if (calm) {
    const step = () => {
      if (week >= d.weeks) {
        stop();
        return;
      }
      draw(Math.floor(week) + 1);
      playing = setTimeout(step, 420);
    };
    playing = setTimeout(step, 420);
    return;
  }
  let last = performance.now();
  const step = (now) => {
    const w = Math.min(d.weeks, week + ((now - last) / 1000) * 3.5);
    last = now;
    draw(w);
    if (w >= d.weeks) stop();
    else playing = requestAnimationFrame(step);
  };
  playing = requestAnimationFrame(step);
}
async function open(keep) {
  const season = $('season').value,
    mine = ++turn,
    [f, offs] = await Promise.all([
      getJSON(`data/seasons/${league}-${season}.json`),
      getJSON('data/playoffs.json'),
    ]).catch(() => []);
  if (mine !== turn) return;
  if (!f) {
    sorry($('raceholder'));
    return;
  }
  stop();
  const po = offs[league][season],
    z = zonesOf(f.clubs);
  d = { ...f, points: pointsOf(f), zones: z.bands, z, off: po, first: po.final.winner };
  const names = f.clubs.map((c) => c.team),
    wanted = [keep, param('club'), myClub(), d.first].find((c) => names.includes(c));
  $('club').replaceChildren(...names.map((c) => new Option(c, c)));
  $('club').value = club = wanted;
  slider.max = f.weeks;
  week = f.weeks;
  chart.show(d, f.weeks, club);
  draw(f.weeks);
  $('clubStory').textContent = raceStory(d.clubs, d.off, club);
  $('raceTitle').textContent = raceTitle(f.clubs, po);
  $('playoffs').innerHTML = playoffHTML(po, prize);
  $('offTitle').textContent = `${years(season)} play-offs`;
  $('tableLink').href = `${location.pathname}${season}/`;
  $('tableLink').textContent = `${years(season)} table`;
  const cut = f.clubs.filter((c) => c.adjust);
  $('raceNote').textContent = [
    f.weeks < 46
      ? `The season was stopped after ${f.weeks} matchweeks, and places were decided by points per match.`
      : '',
    cut.length
      ? `${join(cut.map((c) => `${c.team} (${String(c.adjust).replace('-', '−')})`))} had points taken away. The free data has no date for that, so it only shows in the final table.`
      : '',
  ]
    .join(' ')
    .trim();
  $('raceNote').hidden = !$('raceNote').textContent;
  for (const dot of document.querySelectorAll('.dotrow i')) dot.classList.toggle('on', dot.dataset.season === season);
  for (const s of document.querySelectorAll('[data-now]')) {
    const dot = s.closest('.takes').querySelector(`i[data-season="${season}"]`);
    s.textContent = dot ? `${years(season)}: ${dot.dataset.points}` : '';
  }
  save();
}
$('season').onchange = () => open(club);
$('club').onchange = pick;
$('play').onclick = play;
slider.oninput = () => {
  stop();
  draw(Number(slider.value));
};
const asked = param('season');
if ([...$('season').options].some((o) => o.value === asked)) $('season').value = asked;
dotTips();
open();
