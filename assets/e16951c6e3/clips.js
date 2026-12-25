// Clips from your own film: the moments of a match beside a film from this computer. Press one and the film goes there. Nothing is uploaded.
import { $, REPLAY_COMPS, getJSON, param, ready, replayURL, setParams, sorry } from './site.js';
import { day, esc } from './views.js';
import { look } from './clubs.js';
import { unpackMatch } from './engine.js';
import { openDanger } from './danger.js';
import { openXG } from './xg.js';
import { measure } from './measure.js';
import { minuteIn } from './brief.js';
import { save, toCSV } from './csv.js';
import { isMine, loadMine } from './locker.js';
import { CUTS, LENGTHS, clipsOf, inFilm, momentsOf, periodOf, secondsFrom, stamp, toEditList } from './cuts.js';

const asked = param('game') ?? '',
  mine = isMine(asked),
  [file, danger, models] = await Promise.all([
    mine
      ? loadMine(asked)
      : /^[wda]\w{3,12}$/.test(asked)
        ? getJSON(`data/replays/${asked}.json`).catch((e) => (/404/.test(e.message) ? undefined : null))
        : undefined,
    getJSON('data/danger.json').catch(() => null),
    getJSON('data/xg.json').catch(() => null),
  ]);
if (file === undefined) {
  ready($('desk'));
  $('desk').hidden = true;
  $('none').hidden = false;
} else if (!file || !danger || !models) sorry($('list'));
else start(unpackMatch(file));

function start(data) {
  ready($('desk'));
  const { match } = data,
    m = measure(data, openDanger(danger), openXG(models, match.source)),
    moments = momentsOf(data, m),
    who = new Map(data.players.map((p) => [p.id, p])),
    minute = minuteIn(match),
    team = { home: match.homeShort, away: match.awayShort },
    colors = match.colors ?? [look(match.homeShort)[1], look(match.awayShort)[1]],
    film = $('film'),
    halves = match.periods.filter((p) => p.n <= 4),
    NAMES = { 1: 'First half', 2: 'Second half', 3: 'Extra time', 4: 'Extra time, second half' },
    key = `film-${asked}`,
    kick = {};
  $('desk').style.setProperty('--home', colors[0]);
  $('desk').style.setProperty('--away', colors[1]);
  try {
    // Kick-offs set earlier, or while this match was tagged from the same film.
    for (const [n, s] of Object.entries(JSON.parse(localStorage.getItem(key)) ?? {}))
      if (halves.some((p) => p.n === Number(n)) && Number.isFinite(s) && s >= 0) kick[n] = s;
  } catch {}

  const name = `${team.home} ${match.homeScore}–${match.awayScore} ${team.away}`,
    report = `/analysis/match/?game=${encodeURIComponent(asked)}`;
  document.title = `${name}, clips: ${document.title.split(': ').at(-1)}`;
  $('which').textContent = [name, match.competition ?? REPLAY_COMPS[match.comp], match.date && day(match.date)]
    .filter(Boolean)
    .join(', ');
  const back = document.querySelector('#trail a[href="/analysis/matches/"]');
  if (back) Object.assign(back, { href: report, textContent: 'Report' });

  // ---------- What to show ----------
  const ask = { what: 'shots', side: '', player: '', length: 'normal' };
  let clips = [],
    now = -1, // the clip on the screen
    queue = false; // whether the next one follows by itself
  $('side').innerHTML =
    `<option value="">Both teams</option>${['home', 'away'].map((s) => `<option value="${s}">${esc(team[s])}</option>`).join('')}`;
  $('player').innerHTML = `<option value="">Everybody</option>${['home', 'away']
    .map(
      (s) =>
        `<optgroup label="${esc(team[s])}">${data.players
          .filter((p) => p.side === s && !p.goalkeeper && p.spells.length)
          .map(
            (p) => `<option value="${esc(String(p.id))}">${p.number ? `${p.number} ` : ''}${esc(p.shortName)}</option>`,
          )
          .join('')}</optgroup>`,
    )
    .join('')}`;
  const ids = new Map(data.players.map((p) => [String(p.id), p.id])),
    starts = (c) => inFilm(c.from, match.periods, kick, c.t),
    ends = (c) => inFilm(c.to, match.periods, kick, c.t),
    said = (t) => {
      $('said').textContent = t;
    },
    title = (c) => {
      const p = who.get(c.id);
      return p ? p.shortName : team[c.side];
    },
    line = (c) => {
      const pass = c.with && who.get(c.with);
      if (c.what === 'touches') return c.n > 1 ? `${c.n} touches` : 'one touch';
      return [c.note, c.xg !== undefined && `${c.xg.toFixed(2)} xG`, pass && `from ${pass.shortName}`]
        .filter(Boolean)
        .join(', ');
    };
  function draw() {
    // Touches are for one player: everybody's would be the whole match.
    const one = ask.player !== '';
    for (const o of $('what').options)
      if (o.value === 'touches') {
        o.disabled = !one;
        o.textContent = one ? 'Every touch' : 'Every touch (pick a player)';
      }
    if (ask.what === 'touches' && !one) {
      ask.what = 'shots';
      $('what').value = 'shots';
    }
    clips = clipsOf(moments, { ...ask, player: one ? ids.get(ask.player) : '' });
    now = -1;
    queue = false;
    const n = clips.length;
    $('count').textContent = `${n} ${n === 1 ? 'clip' : 'clips'}`;
    $('playAll').textContent = 'Play them all';
    for (const id of ['playAll', 'xml', 'csv']) $(id).disabled = !n;
    $('list').innerHTML = n
      ? clips
          .map((c, i) => {
            const s = starts(c);
            return `<li><button type="button" data-i="${i}"><b>${minute(c.t)}'</b><i class="${c.side}"></i><span>${esc(title(c))}<small>${esc(line(c))}</small></span><time>${s === null ? '' : stamp(s)}</time></button><a class="link" href="${replayURL(encodeURIComponent(asked))}&amp;t=${Math.max(0, Math.round(c.from))}" aria-label="${esc(`${title(c)}, minute ${minute(c.t)}, on the map`)}">Map</a></li>`;
          })
          .join('')
      : '<li class="noclips">None in this match.</li>';
  }
  for (const id of ['what', 'side', 'player', 'length'])
    $(id).onchange = () => {
      ask[id] = $(id).value;
      if (id === 'player' && ask.player) {
        // A player belongs to one team, so the team follows.
        ask.side = '';
        $('side').value = '';
      }
      if (id === 'side') {
        ask.player = '';
        $('player').value = '';
      }
      said('');
      draw();
    };

  // ---------- The film ----------
  let ours = false; // true while this page moves the film, not the person
  const mark = () => {
    for (const b of $('list').querySelectorAll('[data-i]')) {
      const on = Number(b.dataset.i) === now;
      b.toggleAttribute('aria-current', on);
      if (!on || !queue) continue;
      // Only the list moves, so the film stays where it is.
      const row = b.parentElement,
        list = $('list'),
        at = row.offsetTop - list.offsetTop;
      if (at < list.scrollTop || at + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = at - 60;
    }
    $('playAll').textContent = queue ? 'Stop' : 'Play them all';
  };
  function play(i, all) {
    const c = clips[i];
    if (!film.src) return said('Choose your film first. Without one, “Map” shows the moment as a replay.');
    const s = starts(c);
    if (s === null) {
      queue = false;
      mark();
      return said(
        `Find where the ${NAMES[periodOf(c.t, match.periods).n].toLowerCase()} kicks off in the film, then press “It kicks off here”.`,
      );
    }
    if (s > film.duration) {
      queue = false;
      mark();
      return said('The film ends before that moment. Check the kick-off times.');
    }
    now = i;
    queue = all;
    film.scrollIntoView({ block: 'nearest' });
    // In a row of clips, seconds that were just shown are not shown again.
    const from = all && film.currentTime > s && film.currentTime < ends(c) && !film.paused ? film.currentTime : s;
    if (from !== film.currentTime) {
      ours = true;
      film.currentTime = from;
    }
    film.play().catch(() => {
      queue = false; // the browser said no, so nothing follows by itself
      mark();
    });
    said(`${minute(c.t)}' ${title(c)}${line(c) ? `, ${line(c)}` : ''}`);
    mark();
  }
  film.onseeked = () => {
    if (!ours && now >= 0) {
      // The person went somewhere else, so the clip no longer decides where to stop.
      now = -1;
      queue = false;
      mark();
    }
    ours = false;
  };
  film.ontimeupdate = () => {
    if (now < 0 || film.paused || film.seeking || film.currentTime < ends(clips[now])) return;
    if (queue && now + 1 < clips.length) play(now + 1, true);
    else {
      film.pause();
      queue = false;
      mark();
    }
  };
  $('list').onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (b) play(Number(b.dataset.i), false);
  };
  $('playAll').onclick = () => {
    if (queue) {
      queue = false;
      film.pause();
      mark();
    } else play(now >= 0 && now + 1 < clips.length ? now : 0, true);
  };
  const open = (f) => {
    if (!f) return;
    if (film.src) URL.revokeObjectURL(film.src);
    film.src = URL.createObjectURL(f);
    film.hidden = false;
    $('noFilm').hidden = true;
    $('other').hidden = false;
    said(
      kick[1] === undefined
        ? 'Find the first kick-off in the film, then press “It kicks off here”.'
        : 'Pick a moment on the list.',
    );
  };
  for (const id of ['filmFile', 'otherFile']) $(id).onchange = (e) => open(e.target.files[0]);
  film.onerror = () => {
    film.hidden = true;
    film.removeAttribute('src');
    $('noFilm').hidden = false;
    $('other').hidden = true;
    said('This browser cannot play that file. MP4 with H.264 works everywhere.');
  };

  // ---------- Where each half starts ----------
  $('kicks').innerHTML = halves
    .map(
      (p) =>
        `<div><label for="kick${p.n}">${NAMES[p.n]} kicks off at</label><input type="text" id="kick${p.n}" data-n="${p.n}" size="7" inputmode="numeric" placeholder="0:00" autocomplete="off" value="${kick[p.n] === undefined ? '' : stamp(kick[p.n])}"><button type="button" data-n="${p.n}">It kicks off here</button></div>`,
    )
    .join('');
  const set = (n, s) => {
    if (s === undefined) delete kick[n];
    else kick[n] = s;
    try {
      localStorage.setItem(key, JSON.stringify(kick));
    } catch {}
    const at = now;
    draw();
    now = at;
    mark();
  };
  $('kicks').onclick = (e) => {
    const n = e.target.closest('button')?.dataset.n;
    if (!n) return;
    if (!film.src) return said('Choose your film first, or type the time.');
    $(`kick${n}`).value = stamp(film.currentTime);
    set(n, film.currentTime);
    const next = halves.find((p) => kick[p.n] === undefined);
    said(next ? `Now find where the ${NAMES[next.n].toLowerCase()} kicks off.` : 'Ready. Pick a moment on the list.');
  };
  $('kicks').onchange = (e) => {
    const t = e.target.value.trim(),
      s = t ? secondsFrom(t) : undefined;
    if (t && s === undefined) return said('Write the time like 4:30, or 1:04:30.');
    set(e.target.dataset.n, s);
    said(t ? 'Saved for this match.' : '');
  };

  // ---------- The list for other programs ----------
  const all = () => {
    const missing = halves.find(
      (p) => kick[p.n] === undefined && clips.some((c) => periodOf(c.t, match.periods) === p),
    );
    if (!missing) return true;
    said(`Set where the ${NAMES[missing.n].toLowerCase()} kicks off first, so the times fit your film.`);
    $(`kick${missing.n}`).focus();
    return false;
  };
  const label = () => `${team.home} ${team.away} ${CUTS[ask.what][0].toLowerCase()}`;
  $('xml').onclick = () => {
    if (!all()) return;
    save(
      `${label()}.xml`,
      toEditList(
        clips.map((c) => ({
          code: `${team[c.side]}, ${CUTS[c.what][0].toLowerCase()}`,
          color: colors[c.side === 'home' ? 0 : 1],
          start: starts(c),
          end: ends(c),
          labels: [
            ['Player', who.get(c.id)?.name],
            ['Minute', minute(c.t)],
            ['Pass from', who.get(c.with)?.name],
            ['Expected goals', c.xg?.toFixed(2)],
            ['Note', c.note],
          ],
        })),
      ),
      'application/xml',
    );
  };
  $('csv').onclick = () => {
    if (!all()) return;
    save(
      `${label()}.csv`,
      toCSV([
        [
          'Minute',
          'Team',
          'Player',
          'What',
          'Note',
          'Pass from',
          'Expected goals',
          'Film start (s)',
          'Film end (s)',
          'Film time',
        ],
        ...clips.map((c) => [
          minute(c.t),
          team[c.side],
          who.get(c.id)?.name ?? '',
          CUTS[c.what][0],
          c.note ?? '',
          who.get(c.with)?.name ?? '',
          c.xg === undefined ? null : Number(c.xg.toFixed(3)),
          Number(starts(c).toFixed(1)),
          Number(ends(c).toFixed(1)),
          stamp(starts(c)),
        ]),
      ]),
    );
  };

  const first = param('what');
  if (first in CUTS && first !== 'touches') {
    ask.what = first;
    $('what').value = first;
  }
  draw();
}
