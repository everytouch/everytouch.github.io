// Runs on every page: the search box, plus small helpers the other scripts share.
import {
  ALL_LEAGUES,
  CLUBS,
  LEAGUE_ORDER,
  MORE_CLUBS,
  NOW_LEAGUES,
  clubURL,
  fullName,
  hasPage,
  leagueName,
  leagueURL,
  look,
  plain,
  playerURL,
  replayURL,
  seasonOf,
  seasonURL,
  shirtSVG,
  slug,
  textOn,
  tight,
  unpackLeague,
  years,
} from './clubs.js';
import { clubTag, day, esc } from './views.js';
export * from './clubs.js';
export { show } from './views.js';

export const $ = (id) => document.getElementById(id);
export function h(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...children);
  return n;
}
const made = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content.firstChild;
};
export const shirt = (name, size) => made(shirtSVG(name, size)),
  club = (name, size) => made(clubTag(name, size));
export const getJSON = async (path) => {
  const r = await fetch(new URL(path, import.meta.url));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
};
const leagues = {}; /** A league's results in every season. */
export const loadLeague = (league) =>
  (leagues[league] ??= getJSON(`data/leagues/${league}.json`)
    .then(unpackLeague)
    .catch((e) => {
      delete leagues[league];
      throw e;
    }));
let clubsWhere; /** Which club played in which league and when: { clubs: { name: [[league, first year, last year], …] }, latest, undated }. */
export const whereabouts = () =>
  (clubsWhere ??= getJSON('data/where.json')
    .then((d) => ({
      ...d,
      clubs: new Map(
        Object.entries(d.clubs).map(([c, l]) => [c, l.map(([i, a, b]) => ({ league: d.leagues[i], from: a, to: b }))]),
      ),
    }))
    .catch((e) => {
      clubsWhere = null;
      throw e;
    }));
/** Every league both clubs have been in. */
export const sharedLeagues = async (a, b) => {
  const { clubs } = await whereabouts(),
    of = (c) => new Set((clubs.get(c) ?? []).map((x) => x.league)),
    other = of(b);
  return [...of(a)].filter((l) => other.has(l));
};
/** An option in the address. "constructor" and the like are names every JavaScript object already has, so they count as nothing chosen. */
export const param = (k) => {
  const v = new URLSearchParams(location.search).get(k);
  return v in Object.prototype ? null : v;
};
const withParams = (values) => {
  const u = new URL(location.href);
  for (const k in values) values[k] || values[k] === 0 ? u.searchParams.set(k, values[k]) : u.searchParams.delete(k);
  return u;
};
export const setParams = (values) => history.replaceState(null, '', withParams(values));
export function statOptions(select, stats) {
  for (const g of new Set(stats.map((s) => s.group)))
    select.append(
      h('optgroup', { label: g }, ...stats.filter((s) => s.group === g).map((s) => new Option(s.label, s.key))),
    );
}
/** The frame in a club's colors. wear.js reads them before the next page is drawn. */
function dress(name) {
  const kit = name && look(name),
    colors = kit && [kit[1], kit[2] === kit[1] ? '#ffd83d' : kit[2], textOn(kit[1])];
  if (colors) localStorage.setItem('mykit', JSON.stringify(colors));
  else localStorage.removeItem('mykit');
  ['--club', '--club-trim', '--club-on'].forEach((v, i) =>
    colors
      ? document.documentElement.style.setProperty(v, colors[i])
      : document.documentElement.style.removeProperty(v),
  );
  showWearer(name);
}
const wearing = $('wear'),
  plainWearer = wearing.innerHTML;
function showWearer(name) {
  if (!name) wearing.innerHTML = plainWearer;
  else wearing.replaceChildren(made(shirtSVG(name, 18)), h('span', { textContent: tight(name) }));
  wearing.title = name ? 'Your club' : 'Pick your club, and the site wears its colors';
}
/** The visitor's own club, kept only in their browser. */
export const myClub = () => {
  try {
    const t = localStorage.getItem('myclub');
    return hasPage(t) ? t : null;
  } catch {
    return null;
  }
};
export const setMyClub = (name) => {
  try {
    if (name) localStorage.setItem('myclub', name);
    else localStorage.removeItem('myclub');
    dress(name);
  } catch {
    /* private windows may not keep it */
  }
};
/** Shown when the numbers do not arrive, for example when the connection drops. */
/** A page that fills itself in keeps its panels out of sight until then (`aria-busy`), so nothing jumps while it loads. */
export const ready = (where) => where.closest('[aria-busy]')?.removeAttribute('aria-busy');
export const sorry = (where) => {
  ready(where);
  where.replaceChildren(
    h(
      'p',
      { className: 'problem', role: 'alert' },
      'The match data did not load. Check your connection, then ',
      h('button', { onclick: () => location.reload() }, 'try again'),
      '.',
    ),
  );
};
/** Copies a link that opens this page looking the same way. */
export async function copyLink(button, values) {
  const link = String(withParams(values)),
    label = (button.dataset.label ??= button.textContent);
  try {
    await navigator.clipboard.writeText(link);
    button.textContent = 'Link copied';
  } catch {
    prompt('Copy this link', link);
    return;
  }
  setTimeout(() => {
    button.textContent = label;
  }, 2000);
}

// Lists that open another page.
for (const s of document.querySelectorAll('select[data-go]'))
  s.onchange = () => {
    location.href = s.value;
  };
// Long lists that show one part at a time, such as one season. ?part= opens one of them.
for (const s of document.querySelectorAll('select[data-show]')) {
  const open = () => {
      for (const d of $(s.dataset.show).children) d.hidden = d.dataset.part !== s.value;
    },
    asked = param('part');
  if ([...s.options].some((o) => o.value === asked)) s.value = asked;
  s.onchange = () => {
    open();
    setParams({ part: s.value });
  };
  open();
}
// On a club's page: keep this club for the home page, or let it go.
for (const b of document.querySelectorAll('[data-myclub]')) {
  const tell = () => {
    const mine = myClub() === b.dataset.myclub;
    b.textContent = mine ? 'This is your club' : 'Make this your club';
    b.setAttribute('aria-pressed', mine);
  };
  tell();
  b.hidden = false;
  b.onclick = () => {
    setMyClub(myClub() === b.dataset.myclub ? null : b.dataset.myclub);
    tell();
  };
}
// Pages split into views: one shows at a time, and the address remembers which. A view can belong to a group, which shares a tab and has its own row of choices.
const views = [...document.querySelectorAll('[data-view]')];
function openView() {
  const now = views.find((v) => `#${v.dataset.view}` === location.hash) ?? views[0],
    group = now.dataset.group ?? '';
  for (const v of views) v.hidden = v !== now;
  for (const row of document.querySelectorAll('[data-choices]')) row.hidden = row.dataset.choices !== group;
  for (const a of document.querySelectorAll('.tabs a[href^="#"], [data-choices] a')) {
    if (a.hash === `#${now.dataset.view}` || (group && a.dataset.group === group))
      a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}
// On a phone the less used sections sit behind a button.
{
  const button = $('menu'),
    rail = $('nav'),
    open = (on) => {
      rail.classList.toggle('open', on);
      button.setAttribute('aria-expanded', on);
      button.lastElementChild.textContent = on ? 'Close' : 'More';
    };
  button.onclick = () => open(!rail.classList.contains('open'));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !rail.classList.contains('open')) return;
    open(false);
    button.focus();
  });
  document.addEventListener('click', (e) => rail.classList.contains('open') && !rail.contains(e.target) && open(false));
}
// On a phone the tabs run past the edge, so bring the chosen one into sight.
const showTab = () => {
  const row = document.querySelector('.tabs > div'),
    on = row?.querySelector('[aria-current]');
  if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
};
if (views.length) {
  addEventListener('hashchange', () => {
    openView();
    showTab();
    const tabs = document.querySelector('.tabs');
    if (tabs.getBoundingClientRect().top < 0) tabs.scrollIntoView();
  });
  openView();
}
showTab();

// ---------- Your club, on every page ----------
/** Every club in a menu, by the league it was last in. */
export async function clubMenu(select, chosen) {
  const { clubs } = await whereabouts(),
    by = Map.groupBy([...clubs], ([, spells]) => spells[0].league);
  select.append(
    ...LEAGUE_ORDER.filter((l) => by.has(l)).map((l) =>
      h('optgroup', { label: leagueName(l) }, ...by.get(l).map(([c]) => new Option(c, c, false, c === chosen))),
    ),
  );
}
{
  const saved = myClub();
  showWearer(saved);
  if (saved && !localStorage.getItem('mykit')) dress(saved); // chosen before the frame had colors
  let panel;
  const open = async (on) => {
    wearing.setAttribute('aria-expanded', on);
    panel?.remove();
    panel = null;
    if (!on) return;
    const select = h('select', { ariaLabel: 'Your club' }, new Option('No club', '')),
      link = h('a', { className: 'link', textContent: 'Open its page' }),
      follow = (name) => {
        link.hidden = !name;
        if (name) link.href = clubURL(name);
      };
    panel = h(
      'div',
      { className: 'wearbox' },
      h('p', { textContent: 'The site wears your club’s colors. It is remembered in this browser only.' }),
      select,
      link,
    );
    wearing.after(panel);
    follow(myClub());
    select.onchange = () => {
      setMyClub(select.value || null);
      follow(select.value);
      document.dispatchEvent(new CustomEvent('myclub'));
    };
    select.focus();
    await clubMenu(select, myClub()).catch(() => select.replaceChildren(new Option('The list did not load')));
  };
  wearing.onclick = () => open(!panel);
  document.addEventListener('click', (e) => panel && !e.target.closest('.wearer') && open(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !panel) return;
    open(false);
    wearing.focus();
  });
}

// ---------- Search ----------
const search = document.querySelector('.search'),
  box = search.querySelector('input'),
  results = search.querySelector('.results');
if (box.clientWidth < 250) box.placeholder = 'Search'; // the long hint would be cut off here
/** Pages people look for by what they do. [name, address, other words for it] */
const PLACES = [
  ['Find a player', '/analysis/players/', 'scout scouting recruitment shortlist transfer signing fit'],
  ['Team reports', '/analysis/teams/', 'opponent opposition prepare tactics pressing set pieces'],
  ['Match reports', '/analysis/matches/', 'expected goals xg passing network analysis review'],
  ['Your own match', '/analysis/your-match/', 'upload import csv file data statsbomb wyscout load'],
  ['Tag a match by hand', '/analysis/tag/', 'tagging code video film record'],
  ['Goalkeeper report', '/analysis/goalkeeper/', 'keeper goalie saves shots faced own game log save percentage'],
  ['Clips from your own film', '/analysis/matches/', 'video cut playlist sportscode hudl xml'],
  ['Your team, all matches together', '/analysis/your-team/', 'season club my team'],
  ['Replays', '/replays/', 'moving map watch goals highlights'],
  ['The danger map', '/danger/', 'expected threat value heatmap'],
  ['Film Room', '/film-room/', 'video tactics'],
  ['What works against each formation', '/film-room/formations/', 'playbook 4-4-2 4-3-3 3-5-2 tactics matchup'],
  ['Academy', '/academy/', 'college university youth ncaa'],
  ['Compare two players', '/compare/', 'versus head to head'],
  ['Player stats', '/players/', 'rankings top scorers assists'],
  ['Free kick lab', '/physics-lab/free-kick/', 'physics magnus bend curve ball spin'],
  ['Measure your own kick', '/physics-lab/your-kick/', 'physics phone video film speed spin gravity throw slow motion'],
  ['Your progress', '/physics-lab/progress/', 'my kicks season faster over time improve kept'],
  ['Sprint lab', '/physics-lab/sprint/', 'physics speed fastest acceleration'],
  ['Who controls the space', '/physics-lab/space/', 'physics pitch control'],
  ['On this day', '/on-this-day/', 'history today'],
  ['About and accuracy', '/about/', 'method sources data license privacy how it works'],
];
let people, games;
/** Two teams in one search, such as "france croatia": the replays between them, newest first. */
async function meetings(q) {
  const words = q.split(/\s+/).filter((w) => w.length > 2 && !['vs', 'and', 'the'].includes(w));
  if (words.length < 2) return [];
  games ??= getJSON('data/replays.json')
    .then((l) => l.map((g) => ({ g, home: plain(g.home).split(/[\s-]/), away: plain(g.away).split(/[\s-]/) })))
    .catch(() => (games = undefined) ?? []);
  const has = (name, w) => name.some((n) => n.startsWith(w));
  return (await games)
    .filter(
      ({ home, away }) =>
        words.every((w) => has(home, w) || has(away, w)) &&
        words.some((w) => has(home, w) && !has(away, w)) &&
        words.some((w) => has(away, w) && !has(home, w)),
    )
    .sort((a, b) => b.g.date.localeCompare(a.g.date))
    .slice(0, 5)
    .map(({ g }) =>
      result(
        replayURL(g.id),
        g.home,
        `${g.home} ${g.score.join('–')} ${g.away}`,
        `Replay, ${day(g.date, { month: 'short', year: 'numeric' })}`,
      ),
    );
}
const load = () =>
  (people ??= Promise.all([
    getJSON('data/search.json'),
    getJSON('data/cups.json'),
    whereabouts(),
    getJSON('data/scout/index.json').catch(() => ({ players: [], teams: [] })),
  ])
    .then(([list, { cups }, { clubs }, scout]) => ({
      clubs,
      scouted: scout.players.map(([id, name, team]) => ({ id, name, team, plain: plain(name) })),
      reports: scout.teams,
      players: list.map(([name, at, team]) => ({ name, at, team, plain: plain(name) })),
      cups,
    }))
    .catch((e) => {
      people = null;
      throw e;
    }));
const result = (href, team, name, note) =>
  `<a href="${href}">${team ? shirtSVG(team) : ''}<span>${esc(name)}</span><small>${note}</small></a>`;
box.onfocus = () => {
  load().catch(() => {});
};
box.oninput = async () => {
  const q = plain(box.value.trim());
  if (q.length < 2) {
    results.hidden = true;
    return;
  }
  let list;
  try {
    list = await load();
  } catch {
    results.innerHTML = '<p>Search did not load. Check your connection and try again.</p>';
    results.hidden = false;
    return;
  }
  if (q !== plain(box.value.trim())) return;
  const starts = (s) => s.split(/[\s-]/).some((w) => w.startsWith(q)),
    first = (a, b) => starts(plain(b)) - starts(plain(a));
  // "la liga 2015" goes straight to that season.
  const year = q.match(/\b(20[12]\d)\b/)?.[1],
    word = q.replace(/\b20[12]\d\S*/, '').trim(),
    known = year && Number(year) >= 2010 && Number(year) <= 2026;
  if (known && word) {
    const list = (year === '2026' ? NOW_LEAGUES : LEAGUE_ORDER).filter((l) => plain(leagueName(l)).includes(word));
    if (list.length) {
      results.innerHTML = list
        .slice(0, 8)
        .map((l) => {
          const s = seasonOf(l, Number(year));
          return result(seasonURL(l, s), null, `${leagueName(l)} ${years(s)}`, 'Season');
        })
        .join('');
      results.hidden = false;
      return;
    }
  }
  const found = [
    ...LEAGUE_ORDER.map((l) => [
      `${leagueName(l)}${ALL_LEAGUES[l].name.includes(ALL_LEAGUES[l].country) ? '' : `, ${ALL_LEAGUES[l].country}`}`,
      leagueURL(l),
      'League',
    ]),
    ...list.cups.map((c) => [c.name, `/cups/${c.slug}/`, 'Cup']),
  ]
    .filter(([name]) => plain(name).includes(q))
    .slice(0, 4)
    .map(([name, href, note]) => result(href, null, name, note));
  found.unshift(
    ...PLACES.filter(
      ([name, , words]) =>
        q.length > 2 &&
        `${plain(name)} ${words}`.split(/[\s,]+/).some((w, i, all) => all.slice(i).join(' ').startsWith(q)),
    )
      .slice(0, 3)
      .map(([name, href]) => result(href, null, name, 'Page')),
    ...(await meetings(q)),
  );
  if (q !== plain(box.value.trim())) return;
  const home = (c) => leagueName(list.clubs.get(c)?.[0].league),
    named = (c) => `${c} ${fullName(c)}`;
  found.push(
    ...[...Object.keys(CLUBS), ...Object.keys(MORE_CLUBS)]
      .filter((c) => plain(named(c)).includes(q))
      .sort((a, b) => first(named(a), named(b)))
      .slice(0, 5)
      .map((c) => result(clubURL(c), c, c, list.clubs.has(c) ? home(c) : 'Club')),
    ...list.players
      .filter((p) => p.plain.includes(q))
      .sort((a, b) => starts(b.plain) - starts(a.plain))
      .slice(0, 7)
      .map((p) => result(playerURL(p), p.team, p.name, p.team)),
    ...list.reports
      .filter((t) => plain(t).includes(q))
      .slice(0, 3)
      .map((t) => result(`/analysis/teams/${slug(t)}/`, t, t, 'Team report, 2017/18')),
    ...list.scouted
      .filter((p) => q.length > 2 && p.plain.includes(q))
      .sort((a, b) => starts(b.plain) - starts(a.plain))
      .slice(0, 5)
      .map((p) => result(`/analysis/player/?id=${p.id}`, p.team, p.name, 'Scouting, 2017/18')),
  );
  results.innerHTML =
    found.join('') ||
    '<p>Nothing matches. Goalkeepers are not included, and players are only here if one of their matches has full stats.</p>';
  results.hidden = false;
};
search.onkeydown = (e) => {
  const links = [...results.querySelectorAll('a')],
    i = links.indexOf(document.activeElement);
  if (e.key === 'Escape') {
    results.hidden = true;
    box.focus();
  }
  if (e.key === 'Enter' && document.activeElement === box) links[0]?.click();
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    links[Math.min(i + 1, links.length - 1)]?.focus();
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    (i > 0 ? links[i - 1] : box).focus();
  }
};
document.addEventListener('pointerdown', (e) => {
  if (!search.contains(e.target)) results.hidden = true;
});
search.addEventListener('focusout', (e) => {
  if (e.relatedTarget && !search.contains(e.relatedTarget)) results.hidden = true;
});
