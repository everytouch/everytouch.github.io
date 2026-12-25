// The Replays page: a goal reel on top, then every game that can be replayed, newest first, with filters.
import { $, REPLAY_COMPS, getJSON, param, replayURL, setParams, sorry } from './site.js';
import { clubTag, day, esc } from './views.js';
import { createShowcase } from './reel.js';
const PAGE = 40,
  kind = () => document.querySelector('[name=kind]:checked').value,
  comp = $('comp'),
  club = $('club'),
  MONTH = { month: 'long', year: 'numeric' };
let games = [],
  shown = PAGE;
const showcase = createShowcase($('showcase')),
  meta = (g) => `${REPLAY_COMPS[g.comp]}, ${day(g.date, { day: 'numeric', month: 'long', year: 'numeric' })}`;
const scorers = (g, side) => {
  const by = new Map();
  for (const [s, at, name, own] of g.goals)
    if (s === side)
      by.set(`${name}${own ? ' (own goal)' : ''}`, [...(by.get(`${name}${own ? ' (own goal)' : ''}`) ?? []), `${at}'`]);
  return [...by].map(([name, at]) => `${esc(name)} ${at.join(', ')}`).join(', ');
};
function row(g) {
  const [a, b] = g.score,
    pens = g.pens ? `<small>${g.pens.join('–')} on penalties</small>` : '',
    won = (x) => ((g.pens ? g.pens[x] > g.pens[1 - x] : g.score[x] > g.score[1 - x]) ? ' won' : '');
  return `<li class="replayrow"><a href="${replayURL(g.id)}"><small class="when">${day(g.date, { day: 'numeric', month: 'short' })}<i>, </i><br>${REPLAY_COMPS[g.comp]}${g.stage ? `<i>, </i><br>${g.stage}` : ''}</small><span class="team1${won(0)}">${clubTag(g.home)}<small>${scorers(g, 0)}</small></span><b>${a} – ${b}${pens}</b><span class="team1${won(1)}">${clubTag(g.away)}<small>${scorers(g, 1)}</small></span></a><span class="how">${g.tracked ? `<em>Every player tracked</em><small>${g.fast[0]}, ${g.fast[1].toFixed(1)}\u00a0km/h</small>` : '<em>Every touch</em>'}</span>${g.goals.length ? (g.tracked ? `<button type="button" data-goals="${g.id}">Play goals</button>` : `<a class="button" href="${replayURL(g.id)}&amp;goals=1">Play goals</a>`) : '<span></span>'}</li>`;
}
function list() {
  const k = kind();
  return games.filter(
    (g) =>
      (k === 'all' || (k === 'tracked') === Boolean(g.tracked)) &&
      (!comp.value || g.comp === comp.value) &&
      (!club.value || g.home === club.value || g.away === club.value),
  );
}
function draw() {
  const all = list(),
    part = all.slice(0, shown);
  let month = '';
  $('list').innerHTML =
    part
      .map((g) => {
        const m = g.date.slice(0, 7),
          head = m === month ? '' : `<li class="month">${day(`${m}-01`, MONTH)}</li>`;
        month = m;
        return head + row(g);
      })
      .join('') || '<li class="note solo">No game fits all of these. Pick another club or competition.</li>';
  $('count').textContent = `${all.length.toLocaleString('en-US')} ${all.length === 1 ? 'game' : 'games'}, newest first`;
  $('more').hidden = all.length <= shown;
}
/** Only offer competitions and clubs that have a game of the chosen kind. */
function choices(wantComp = comp.value, wantClub = club.value) {
  const k = kind(),
    fits = games.filter((g) => k === 'all' || (k === 'tracked') === Boolean(g.tracked)),
    n = Map.groupBy(fits, (g) => g.comp);
  comp.replaceChildren(
    new Option('All competitions', ''),
    ...Object.keys(REPLAY_COMPS)
      .filter((c) => n.has(c))
      .map((c) => new Option(`${REPLAY_COMPS[c]} (${n.get(c).length})`, c)),
  );
  comp.value = n.has(wantComp) ? wantComp : '';
  const names = [
    ...new Set(fits.filter((g) => !comp.value || g.comp === comp.value).flatMap((g) => [g.home, g.away])),
  ].sort((a, b) => a.localeCompare(b));
  club.replaceChildren(new Option('All teams', ''), ...names.map((t) => new Option(t, t)));
  club.value = names.includes(wantClub) ? wantClub : '';
}
function changed() {
  shown = PAGE;
  choices();
  draw();
  setParams({ kind: kind() === 'all' ? '' : kind(), comp: comp.value, club: club.value });
}
$('list').onclick = (e) => {
  const id = e.target.closest('[data-goals]')?.dataset.goals;
  if (!id) return;
  showcase.open(id, meta(games.find((g) => g.id === id)), { play: true });
  $('showcase').scrollIntoView({
    block: 'nearest',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
};
$('more').onclick = () => {
  shown += 100;
  draw();
};
try {
  games = await getJSON('data/replays.json');
  const k = document.querySelector(
    `[name=kind][value="${param('kind') === 'tracked' || param('kind') === 'touches' ? param('kind') : 'all'}"]`,
  );
  k.checked = true;
  choices(param('comp') ?? '', param('club') ?? '');
  draw();
  for (const r of document.querySelectorAll('[name=kind]')) r.onchange = changed;
  comp.onchange = club.onchange = changed;
  const first = games.find((g) => g.id === $('showcase').dataset.first);
  showcase.open(first.id, meta(first)).catch(() => {});
} catch {
  sorry($('list'));
}
