// The moments Taka marked for the maker of this site, in one list: by game, by action, good or bad.
// On this computer each one plays as a clip, alone or in a row. The public page has no film, so each one leads to its place on the map.
import { $, param, setParams } from './site.js';
import { createPitch } from './pitch.js';
import { day, esc } from './views.js';
import { minuteAt } from './teamplay.js';

const season = await (await fetch('/my-team/data/season.json')).json(),
  games = new Map(season.games.map((g) => [g.key, g])),
  open = !season.film, // the public page
  film = $('film'),
  NOUN = open ? 'moment' : 'clip',
  mapAt = (c) => `/my-team/game/?g=${encodeURIComponent(c.game)}&amp;t=${Math.max(0, Math.round(c.at))}`,
  WORDS = {
    'Off Ball Intelligence': 'Off the ball',
    'Clearance/Block': 'Clearance or block',
    'Def 1v1': 'Defending one on one',
    'Dribble / Att 1v1': 'Dribble',
    Intercept: 'Interception',
    'Shot/Finish': 'Shot',
    'Link-Up': 'Link-up',
  },
  word = (w) => WORDS[w] ?? w[0] + w.slice(1).toLowerCase(),
  kinds = [...new Set(season.clips.flatMap((c) => c.what))]
    .map((w) => ({
      w,
      good: season.clips.filter((c) => c.good && c.what.includes(w)).length,
      bad: season.clips.filter((c) => !c.good && c.what.includes(w)).length,
    }))
    .sort((a, b) => b.good + b.bad - a.good - a.bad),
  short = (iso) => day(iso, { day: 'numeric', month: 'short' });
const ask = {
  game: games.has(param('game')) ? param('game') : '',
  what: kinds.some((k) => k.w === param('what')) ? param('what') : '',
  good: '',
};
let clips = [],
  now = -1,
  queue = false;
$('game').innerHTML = `<option value="">All games</option>${season.games
  .filter((g) => g.clips)
  .reverse()
  .map((g) => `<option value="${g.key}">${short(g.date)}, ${esc(g.against)}</option>`)
  .join('')}`;
$('what').innerHTML =
  `<option value="">Everything</option>${kinds.map((k) => `<option value="${esc(k.w)}">${esc(word(k.w))} (${k.good + k.bad})</option>`).join('')}`;
$('kinds').innerHTML =
  `<thead><tr><th scope="col" class="left">Action</th><th scope="col">Good</th><th scope="col">Bad</th></tr></thead><tbody>${kinds.map((k) => `<tr><th scope="row"><button type="button" class="textlink" data-w="${esc(k.w)}">${esc(word(k.w))}</button></th><td>${k.good}</td><td>${k.bad || '–'}</td></tr>`).join('')}</tbody>`;
const minute = (c) => {
  const halves = games.get(c.game).halves;
  return c.at === null || !halves ? null : minuteAt(halves, c.at + 8);
};
function list() {
  clips = season.clips
    .filter(
      (c) =>
        (!ask.game || c.game === ask.game) &&
        (!ask.what || c.what.includes(ask.what)) &&
        (ask.good === '' || c.good === (ask.good === '1')),
    )
    .sort((a, b) => b.game.localeCompare(a.game) || (a.at ?? 0) - (b.at ?? 0));
  now = -1;
  queue = false;
  $('count').textContent = `${clips.length} ${NOUN}${clips.length === 1 ? '' : 's'}`;
  if (!open) {
    $('playAll').disabled = !clips.length;
    $('playAll').textContent = 'Play them all';
  }
  $('list').innerHTML = clips.length
    ? clips
        .map((c, i) => {
          const g = games.get(c.game),
            m = minute(c),
            inside = `<b>${m === null ? '' : `${m}'`}</b><i class="${c.good ? 'good' : 'bad'}"></i><span>${esc(c.what.map(word).join(', '))}<small>${esc(g.against)}, ${short(g.date)}${c.good ? '' : ', marked bad'}</small></span><time>${c.seconds ? `${Math.round(c.seconds)} s` : ''}</time>`;
          if (open) return `<li><a class="momentlink" href="${mapAt(c)}">${inside}</a></li>`;
          return `<li><button type="button" data-i="${i}">${inside}</button>${c.at === null ? '<span></span>' : `<a class="link" href="${mapAt(c)}" aria-label="${esc(`${c.what.map(word).join(', ')}, in the full game`)}">Game</a>`}</li>`;
        })
        .join('')
    : '<li class="noclips">None like that.</li>';
}
function show(i, play = true) {
  now = i;
  const c = clips[i];
  if (!c) return;
  film.src = `${season.film}clips/${encodeURIComponent(c.file)}`;
  for (const b of $('list').querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.i) === i);
  const m = minute(c);
  $('said').textContent =
    `${c.what.map(word).join(', ')}, ${games.get(c.game).against}${m === null ? '' : `, minute ${m}`}`;
  if (play) film.play().catch(() => {});
}
for (const k of ['game', 'what', 'good']) {
  $(k).value = ask[k];
  $(k).onchange = () => {
    ask[k] = $(k).value;
    setParams({ [k]: ask[k] });
    list();
  };
}
$('kinds').onclick = (e) => {
  const w = e.target.closest('[data-w]')?.dataset.w;
  if (!w) return;
  $('what').value = w;
  $('what').onchange();
};
if (!open) playClips();
function playClips() {
  $('list').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    queue = false;
    $('playAll').textContent = 'Play them all';
    show(Number(b.dataset.i));
  };
  $('playAll').onclick = () => {
    queue = !queue;
    $('playAll').textContent = queue ? 'Stop after this one' : 'Play them all';
    if (queue) show(now < 0 || now >= clips.length - 1 ? 0 : now);
  };
  film.onended = () => {
    if (queue && now < clips.length - 1) show(now + 1);
    else {
      queue = false;
      $('playAll').textContent = 'Play them all';
    }
  };
}
list();
if (clips.length && !open) show(0, false);

// ---------- The goalkeeper's clips (public page) ----------
const clip = $('clip');
if (clip)
  for (const b of document.querySelectorAll('.reellist button'))
    b.onclick = () => {
      for (const o of document.querySelectorAll('.reellist button')) o.setAttribute('aria-pressed', String(o === b));
      const title = b.querySelector('b').textContent;
      clip.poster = b.dataset.poster;
      clip.src = b.dataset.src;
      clip.setAttribute('aria-label', title);
      $('clipSaid').innerHTML =
        `<b>${esc(title)}</b> ${esc(b.querySelector('small').textContent)}, minute ${esc(b.dataset.minute)}. Number ${season.me.number} is in ${esc(b.dataset.wears)}.`;
      $('clipMap').href = b.dataset.map;
      clip.play().catch(() => {});
      // On a phone the player is above the list and may be out of sight.
      if (clip.getBoundingClientRect().top < 0) clip.scrollIntoView({ block: 'center' });
    };

// ---------- Where you stood in goal ----------
const stood = season.games.filter((g) => g.stood && g.clips);
if (stood.length) {
  $('stood').hidden = false;
  const rows = stood[0].stood.parts.map(({ part }, i) => {
      const l = stood.map((g) => g.stood.parts[i]).filter((p) => p.seconds),
        s = l.reduce((t, p) => t + p.seconds, 0);
      return { part, s, off: s ? l.reduce((t, p) => t + p.off * p.seconds, 0) / s : null };
    }),
    pitch = createPitch($('stoodMap'), open ? 'Where the goalkeeper stood' : 'Where you stood in goal'),
    named = stood.map((g) => `${g.against}${g.stood.half ? ` (${g.stood.half === 1 ? 'first' : 'second'} half)` : ''}`);
  pitch.heat(stood.flatMap((g) => g.stood.spots.map(([x, y]) => ({ x, y }))));
  $('stoodNote').textContent =
    `${named.join(', ')}. Only halves in which Taka marked a save of ${open ? `number ${season.me.number}` : 'yours'}, because somebody else may have been in goal in the others, and only while ${open ? 'the goalkeeper is' : 'you are'} in the picture. Our goal is on the left.`;
  $('stoodTable').innerHTML =
    `<thead><tr><th scope="col" class="left">While the play was</th><th scope="col">Off the line</th><th scope="col">Seen for</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r.part}</th><td>${r.off === null || r.s < 30 ? '–' : `${r.off.toFixed(1)}\u00a0m`}</td><td>${r.s < 60 ? `${r.s}\u00a0s` : `${Math.round(r.s / 60)}\u00a0min`}</td></tr>`).join('')}</tbody>`;
}
