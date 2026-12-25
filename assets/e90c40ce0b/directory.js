// The list of clubs: one league at a time, or every match for a typed name.
import { $, param, plain } from './site.js';
if (param('club')) location.replace(`/team/${location.search}${location.hash}`); // links from before teams had a page of their own
const panels = [...document.querySelectorAll('section[data-league]')], leagues = [...document.querySelectorAll('[name=league]')];
function sift() {
  const q = plain($('find').value.trim()), only = leagues.find((r) => r.checked).value; let any = false;
  for (const p of panels) {
    let here = 0; for (const a of p.querySelectorAll('.clubs a')) { a.hidden = q && !plain(a.dataset.name).includes(q); if (!a.hidden) here++; }
    p.hidden = !here || (!q && p.dataset.league !== only); any ||= !p.hidden; const old = p.querySelector('details'); if (old) { const left = old.querySelector('a:not([hidden])'); old.hidden = !left; if (q) old.open = !!left; }
  }
  $('nothing').hidden = any;
}
$('find').oninput = sift; $('find').onkeydown = (e) => { if (e.key === 'Enter') document.querySelector('section:not([hidden]) .clubs a:not([hidden])')?.click(); }; for (const r of leagues) r.onchange = sift; sift();
