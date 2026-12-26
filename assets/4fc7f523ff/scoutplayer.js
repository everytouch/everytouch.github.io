// One player's profile: every number against players in the same position, where they played, who is like them, and a note of your own.
import { $, getJSON, leagueName, param, ready, sorry } from './site.js';
import { clubTag, esc, kit } from './views.js';
import { QUALITIES } from './measure.js';
import {
  PLURAL,
  SHAKY,
  ageOf,
  knownAs,
  noteOn,
  openPeople,
  setNote,
  shortlist,
  toggleShort,
  written,
} from './people.js';
import { touchSheet } from './draw.js';

const [file, heat] = await Promise.all([
    getJSON('data/scout/players.json').catch(() => null),
    getJSON('data/scout/heat.json').catch(() => ({})),
  ]),
  id = Number(param('id'));
if (!file) sorry($('profile'));
else {
  const book = openPeople(file),
    p = book.byId.get(id);
  if (!p) {
    ready($('profile'));
    $('profile').hidden = true;
    $('none').hidden = false;
  } else show(book, p);
}

function show(book, p) {
  ready($('profile'));
  const many = PLURAL(p.p).toLowerCase(),
    age = ageOf(p.born),
    k = kit(p.t[0]),
    slab = $('slab');
  document.title = document.title.replace('Player profile', `${knownAs(p.n, p.full)}, 2017/18 profile`);
  slab.className = `slab ${k.cls}`;
  slab.style.cssText = k.style;
  $('who').textContent = knownAs(p.n, p.full);
  $('what').textContent =
    `${p.p}${p.s < 30 && ['Winger', 'Full back'].includes(p.p) ? ', mostly on the left' : p.s > 50 && ['Winger', 'Full back'].includes(p.p) ? ', mostly on the right' : ''}. ${p.t.join(', before that ')}, ${leagueName(p.c)} 2017/18.${p.from ? ` Born in ${p.from}${p.pass && p.pass !== p.from ? `, passport ${p.pass}` : ''}.` : ''}`;
  $('facts').innerHTML = [
    ['Age then', age],
    ['Height', p.cm && `${p.cm} cm`],
    ['Foot', p.foot && p.foot[0].toUpperCase() + p.foot.slice(1)],
    ['Games', p.a],
    ['Minutes', p.m.toLocaleString('en-US')],
    ['Goals', p.g],
    ['Assists', p.as],
  ]
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`)
    .join('');

  const rated = QUALITIES.map((q) => ({
    q,
    v: book.value(p, q.key),
    t: book.percentile(p, q.key),
    sure: book.steady[q.key] >= SHAKY,
  }));
  $('groups').innerHTML = [...new Set(QUALITIES.map((q) => q.group))]
    .map(
      (g) =>
        `<tbody><tr class="group"><th colspan="3" scope="colgroup">${g}</th></tr>${rated
          .filter((r) => r.q.group === g)
          .map(
            ({ q, v, t, sure }) =>
              `<tr title="${esc(q.help)}"><th scope="row">${q.label}${sure ? '' : '<small>mostly luck</small>'}</th><td>${written(q, v)}</td><td class="pct${sure ? '' : ' unsure'}"><i style="--w:${Math.max(1, t).toFixed(0)}%"></i><b>${Math.round(t)}</b></td></tr>`,
          )
          .join('')}</tbody>`,
    )
    .join('');
  const sure = rated.filter((r) => r.sure).sort((a, b) => b.t - a.t),
    good = sure.filter((r) => r.t >= 80).slice(0, 4),
    bad = sure
      .filter((r) => r.t <= 20)
      .slice(-3)
      .reverse(),
    list = (l) => l.map((r) => `${r.q.label.toLowerCase()} (${Math.round(r.t)})`).join(', ');
  $('short').innerHTML =
    `${good.length ? `<li>Among the best ${many} for ${list(good)}.</li>` : `<li>No number is in the top fifth of ${many}.</li>`}${bad.length ? `<li>Low for the position: ${list(bad)}.</li>` : ''}<li>Compared with ${book.size(p.p)} ${many} in the five leagues who played at least 900 minutes. The number is the percentile: 80 means more than 80% of them.</li>`;
  const code = heat[p.i];
  if (/^[0-X]{96}$/.test(code ?? ''))
    $('touches').innerHTML = touchSheet(code, `Where ${p.n} touched the ball, attacking to the right`);
  $('alike').innerHTML = book
    .alike(p)
    .map(
      ({ p: q, same }) =>
        `<tr><th scope="row"><a href="/analysis/player/?id=${q.i}">${esc(q.n)}</a><small>${clubTag(esc(q.t[0]), 14)}</small></th><td>${ageOf(q.born) ?? '–'}</td><td class="pct"><i style="--w:${same.toFixed(0)}%"></i><b>${Math.round(same)}</b></td></tr>`,
    )
    .join('');
  const star = $('star'),
    set = (on) => {
      star.setAttribute('aria-pressed', on);
      star.textContent = on ? 'On your shortlist' : 'Add to shortlist';
    };
  set(shortlist().includes(p.i));
  star.onclick = () => set(toggleShort(p.i));
  $('print').onclick = () => print();
  $('note').value = noteOn(p.i);
  let wait;
  $('note').oninput = () => {
    clearTimeout(wait);
    wait = setTimeout(() => {
      $('noteSaid').textContent = setNote(p.i, $('note').value)
        ? 'Saved in this browser.'
        : 'This browser does not keep notes.';
    }, 400);
  };
}
