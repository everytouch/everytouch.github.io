// The ranking of players by how much danger their passes and runs made.
import { $, getJSON, param, setParams, sorry } from './site.js';
import { clubTag, esc } from './views.js';

const all = await getJSON('data/danger_players.json').catch(() => null),
  STEP = 25;
const show = (v) => (Math.abs(v) < 0.05 ? '0.0' : v.toFixed(1).replace('-', '−'));
let shown = STEP;
function draw() {
  const league = $('league').value,
    position = $('position').value,
    list = all.filter((p) => (!league || p.c === league) && (!position || p.p === position)),
    most = list.length ? list[0].a + list[0].r : 1;
  $('ranking').tBodies[0].innerHTML = list
    .slice(0, shown)
    .map(
      (p, i) =>
        `<tr><th scope="row" class="named"><small class="rank">${i + 1}</small><span>${esc(p.n)}</span></th><td class="left">${clubTag(p.t, 18)}</td><td>${show(p.a)}</td><td>${show(p.r)}</td><td style="--w:${Math.max(0, ((p.a + p.r) / most) * 100).toFixed(0)}%">${show(p.a + p.r)}</td></tr>`,
    )
    .join('');
  $('more').parentElement.hidden = shown >= list.length;
  setParams({ league, position });
}
if (all) {
  for (const id of ['league', 'position']) {
    if ([...$(id).options].some((o) => o.value === param(id))) $(id).value = param(id) ?? '';
    $(id).onchange = () => {
      shown = STEP;
      draw();
    };
  }
  $('more').onclick = () => {
    shown += STEP;
    draw();
  };
  draw();
} else sorry($('ranking').parentElement);
