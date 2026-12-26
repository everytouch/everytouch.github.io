// The list of team reports: one league at a time.
import { param, setParams } from './site.js';

const lists = [...document.querySelectorAll('[data-league]')],
  picks = [...document.querySelectorAll('[name=league]')],
  show = (l) => {
    for (const n of lists) n.hidden = n.dataset.league !== l;
  };
for (const r of picks) {
  if (r.value === param('league')) r.checked = true;
  r.onchange = () => {
    show(r.value);
    setParams({ league: r === picks[0] ? '' : r.value });
  };
}
show((picks.find((r) => r.checked) ?? picks[0]).value);
