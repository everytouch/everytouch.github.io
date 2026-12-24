// A club's page: any season it played in the league.
import { $, clubURL, getJSON, matchURL, param, playerURL, setParams, slug, sorry, years } from './site.js';
import { badge, clubTag, day, esc, resultOf } from './views.js';
import { createPlaces } from './places.js';
const box = $('club').dataset, name = box.club, league = box.league, keys = [...$('season').options].map((o) => o.value), first = $('season').value; if (keys.includes(param('season'))) $('season').value = param('season');
const stats = getJSON('data/stats.json').catch(() => null);
async function draw(start) {
  const season = $('season').value, option = $('season').selectedOptions[0].dataset, d = await getJSON(`data/seasons/${league}-${season}.json`).catch(() => null); if (season !== $('season').value) return; if (!d) { sorry($('places')); return; }
  $('placesPanel').hidden = !d.weeks; if (d.weeks) { const holder = document.createElement('div'); holder.className = 'places'; holder.id = 'places'; $('places').replaceWith(holder); createPlaces(holder, d.clubs, name, (other) => { if (other !== name) location.href = `${clubURL(other)}?season=${season}`; }); }
  const games = d.matches.filter((m) => m.homeShort === name || m.awayShort === name).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
  if (!start || season !== first) {
    const c = d.clubs.find((x) => x.team === name); for (const [id, v] of [['points', c.points], ['won', c.won], ['drawn', c.drawn], ['lost', c.lost], ['goals', `${c.scored}–${c.conceded}`]]) $(id).textContent = v; $('fate').textContent = option.fate; $('gamesTitle').textContent = `All ${games.length} matches`; for (const a of $('tabs').querySelectorAll('a[href*="season="]')) a.href = a.href.replace(/season=[^#&]*/, `season=${season}`); for (const r of $('history').tBodies[0].rows) r.classList.toggle('on', r.dataset.season === season);
    $('games').tBodies[0].innerHTML = games.map((m) => { const r = resultOf(m, name); return `<tr><td>${m.date ? day(m.date, { day: 'numeric', month: 'short' }) : 'Not known'}</td><th scope="row"><a href="${matchURL({ league, season, ...m })}">${clubTag(r.other)} ${r.home ? 'at home' : 'away'}</a></th><td>${badge(r.letter)} ${r.f}–${r.a}</td></tr>`; }).join(''); setParams({ season: season === first ? '' : season });
  }
  $('squadPanel').hidden = !option.players; $('noSquad').hidden = !!option.players; if (option.players && (!start || season !== first)) { const [list, all] = await Promise.all([getJSON(`data/season-players/${league}-${season}.json`).catch(() => null), stats]); if (season !== $('season').value) return; if (!list || !all) { sorry($('squadNote')); return; } $('squad').tBodies[0].innerHTML = squadRows(list.players.filter((p) => p.teams.includes(name)), all, `${league}-${season}`); $('squadNote').textContent = option.players; $('squadLink').href = `/players/?season=${league}-${season}&club=${encodeURIComponent(name)}`; }
}
const squadRows = (players, all, key) => { const at = (k) => all.findIndex((s) => s.key === k); return players.map((p) => `<tr><th scope="row"><a href="${playerURL(p)}?season=${key}">${esc(p.name)}</a></th><td>${p.apps}</td><td>${p.minutes.toLocaleString('en-US')}</td><td>${p.totals[at('goals')]}</td><td>${p.totals[at('assists')]}</td></tr>`).join(''); };
$('season').onchange = () => draw(false); $('history').onclick = (e) => { const s = e.target.closest('button')?.dataset.season; if (s) { $('season').value = s; draw(false); $('club').scrollIntoView(); } }; draw(true);
