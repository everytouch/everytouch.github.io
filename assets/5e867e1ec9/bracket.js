// A cup season. The page arrives with every tie in place; this lays the bracket out from any round, draws the lines and follows one club.
// Pointing at any result, here or in the round lists, shows a small card. Clicking it opens the report.
import { $, h, param, setParams } from './site.js';
import { createTieCard } from './tiecard.js';
const root = $('bracket'),
  page = document.querySelector('main');
let followed = () => [];
const { hide } = createTieCard(page, $('tie'), (link) => {
  const more = page.querySelector(`.tie [data-tie="${CSS.escape(link.dataset.tie)}"]`)?.nextElementSibling;
  if (more && !more.hidden) return null; // already open on the page
  return [
    h('p', { className: 'cardhead' }, link.dataset.round),
    h('p', { className: 'cardscore' }, link.dataset.line),
    ...(more ? more.cloneNode(true).children : []),
    ...followed(link),
  ];
});
if (root) {
  const GAP = 12,
    NS = 'http://www.w3.org/2000/svg',
    columns = [...root.querySelectorAll('section')],
    boxes = new Map([...root.querySelectorAll('.box')].map((b) => [b.dataset.tie, b])),
    ties = [...boxes.values()].map((el) => ({
      el,
      id: el.dataset.tie,
      col: Number(el.dataset.col),
      next: el.dataset.next || null,
      clubs: [...el.querySelectorAll('[data-club]')].map((r) => r.dataset.club),
      won: el.dataset.won,
    }));
  const byId = new Map(ties.map((t) => [t.id, t])),
    before = (t, club) => ties.find((x) => x.next === t.id && x.won === club),
    last = columns.length - 1,
    svg = document.createElementNS(NS, 'svg'),
    wrap = root.parentElement,
    follow = $('follow'),
    starts = [...document.querySelectorAll('[data-start]')];
  svg.setAttribute('aria-hidden', 'true');
  root.prepend(svg);
  root.classList.add('laidout');
  let from = Number(root.dataset.from),
    club = follow.value,
    hover = null;

  /** Each tie sits level with the middle of the two it came from. A club with no earlier tie on screen takes no space of its own. */
  function layout() {
    const tall = Math.max(...ties.map((t) => t.el.offsetHeight), 40),
      step = tall + GAP,
      y = new Map();
    let row = 0;
    const place = (t) => {
      if (t.col < from) return null;
      const from2 = t.clubs
          .map((c) => before(t, c))
          .filter(Boolean)
          .map(place)
          .filter((v) => v !== null),
        at = from2.length ? from2.reduce((a, b) => a + b, 0) / from2.length : row++ * step;
      y.set(t.id, at);
      return at;
    };
    ties.filter((t) => t.col === last).forEach(place);
    columns.forEach((c, i) => {
      c.hidden = i < from;
    });
    root.style.setProperty('--rounds', columns.length - from);
    for (const t of ties) if (y.has(t.id)) t.el.style.top = `${y.get(t.id)}px`;
    root.style.setProperty('--tall', `${row * step - GAP}px`);
    draw();
    for (const b of starts) b.setAttribute('aria-pressed', Number(b.dataset.start) === from);
  }
  /** Where the lines go, and which of them belong to the club being followed. */
  function draw() {
    const box = root.getBoundingClientRect(),
      who = hover ?? club;
    svg.setAttribute('width', 0);
    svg.setAttribute('height', 0);
    svg.setAttribute('width', root.scrollWidth);
    svg.setAttribute('height', root.scrollHeight);
    const paths = [[], []];
    for (const t of ties) {
      const on = t.clubs.includes(who);
      t.el.classList.toggle('on', on);
      for (const r of t.el.querySelectorAll('[data-club]')) r.classList.toggle('mine', r.dataset.club === who);
      const to = byId.get(t.next);
      if (!to || t.col < from) continue;
      const a = t.el.getBoundingClientRect(),
        b = to.el.getBoundingClientRect(),
        i = to.clubs.indexOf(t.won),
        x1 = a.right - box.left,
        x2 = b.left - box.left,
        top = (n) => Number.parseFloat(n.el.style.top) + (n.el.parentElement.getBoundingClientRect().top - box.top),
        y1 = top(t) + a.height / 2,
        y2 = top(to) + b.height * (i ? 0.75 : 0.25),
        mid = x2 - 14;
      paths[on && t.won === who ? 1 : 0].push(`M${x1} ${y1}H${mid}V${y2}H${x2}`);
    }
    svg.replaceChildren(
      ...paths.map((p, i) => {
        const e = document.createElementNS(NS, 'path');
        e.setAttribute('d', p.join(''));
        if (i) e.setAttribute('class', 'on');
        return e;
      }),
    );
  }
  /** One plain sentence: how far the club got. */
  function tell() {
    const mine = ties.filter((t) => t.clubs.includes(club)).sort((a, b) => a.col - b.col),
      end = mine.at(-1),
      name = (t) => columns[t.col].querySelector('h3').textContent,
      other = end.clubs.find((c) => c !== club),
      part = name(end)
        .toLowerCase()
        .replace(/^(?=\w)/, 'the ');
    $('followed').textContent =
      end.won === club
        ? end.col === last
          ? `${club} beat ${other} in the final to win it.`
          : `${club} beat ${other} in ${part}.`
        : `${club} went out to ${other} in ${part}.`;
    if (end.won !== club && end.col === last) $('followed').textContent = `${club} lost the final to ${other}.`;
    return mine;
  }
  function save() {
    setParams({
      club: club === follow.dataset.winner ? '' : club,
      from:
        from === Number(root.dataset.from) ? '' : starts.find((b) => Number(b.dataset.start) === from)?.dataset.name,
    });
  }
  function pick(name) {
    club = name;
    follow.value = name;
    const mine = tell(),
      end = mine.at(-1).col;
    if (end < from) {
      from = end;
      layout();
    } else draw();
    save();
    mine.at(-1).el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  for (const b of starts)
    b.onclick = () => {
      from = Number(b.dataset.start);
      layout();
      wrap.scrollLeft = 0;
      save();
    };
  follow.onchange = () => pick(follow.value);
  root.onpointerover = (e) => {
    if (e.pointerType !== 'mouse') return;
    const name = e.target.closest('[data-club]')?.dataset.club ?? null;
    if (name !== hover) {
      hover = name;
      draw();
    }
  };
  root.onpointerleave = () => {
    hover = null;
    draw();
  };
  // From the card, either club can be followed.
  followed = (link) =>
    link.classList.contains('box')
      ? [
          h(
            'p',
            { className: 'leg' },
            'Follow ',
            ...byId.get(link.dataset.tie).clubs.flatMap((c, i) => [
              ...(i ? [' or '] : []),
              h(
                'button',
                {
                  type: 'button',
                  className: 'textlink',
                  onclick: () => {
                    hide();
                    pick(c);
                  },
                },
                c,
              ),
            ]),
          ),
        ]
      : [];

  const asked = param('club'),
    round = starts.find((b) => b.dataset.name === param('from'));
  if (round) from = Number(round.dataset.start);
  if (asked && [...follow.options].some((o) => o.value === asked)) {
    club = asked;
    follow.value = asked;
  }
  const mine = tell();
  if (!round && mine.at(-1).col < from) from = mine.at(-1).col;
  // It has no size while another tab is showing.
  let wide = 0;
  new ResizeObserver(() => {
    if (root.clientWidth && root.clientWidth !== wide) {
      wide = root.clientWidth;
      layout();
    }
  }).observe(root);
  document.fonts?.ready.then(layout);
}
