// The window with the picture of a kick, on the Your kick and Your progress pages. The picture is made on the visitor's device and goes nowhere by itself.
import { $ } from './site.js';
import { save } from './csv.js';
import { paint } from './kickpicture.js';
let now = null, // { k, film, pros }
  file = null,
  turn = 0;
const blobOf = (canvas) => new Promise((ok) => canvas.toBlob(ok, 'image/png'));
async function show() {
  const mine = ++turn,
    canvas = $('cardPic'),
    fresh = document.createElement('canvas'),
    shape = $('cardStory').checked ? 'story' : 'post',
    { k, pros } = now,
    film = now.film && $('cardFilm').checked ? now.film : null;
  $('cardShare').disabled = $('cardSave').disabled = true;
  const words = await paint(fresh, k, { shape, film, pros }),
    blob = await blobOf(fresh);
  if (mine !== turn) return;
  canvas.width = fresh.width;
  canvas.height = fresh.height;
  canvas.getContext('2d').drawImage(fresh, 0, 0);
  canvas.setAttribute(
    'aria-label',
    `${k.name}: ${words.big} ${words.small.join(', ')}. ${words.facts.map((f) => f.join(': ')).join('. ')}. ${words.foot}.`,
  );
  $('cardNote').textContent = film
    ? 'Everyone you can see in the film is in this picture too.'
    : k.kind === 'kick' && k.q
      ? 'Yellow is what the film saw. The dotted part is worked out.'
      : '';
  const name = k.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'my kick';
  file = blob && new File([blob], `${name}.png`, { type: 'image/png' });
  let can = false;
  try {
    can = !!file && !!navigator.canShare?.({ files: [file] });
  } catch {
    /* this browser cannot */
  }
  $('cardShare').hidden = !can;
  $('cardShare').disabled = $('cardSave').disabled = !file;
}
/** Opens the window. film: { picture, path, dots, W, H } when the film is still open. */
export function openCard(k, { film = null, pros = null } = {}) {
  now = { k, film, pros };
  $('cardBehind').hidden = !film;
  $('cardFilm').checked = !!film;
  $('cardDrawing').checked = !film;
  $('cardSays').textContent = '';
  $('card').showModal();
  return show();
}
for (const id of ['cardPost', 'cardStory', 'cardFilm', 'cardDrawing']) $(id).onchange = show;
$('cardClose').onclick = () => $('card').close();
$('card').onclick = (e) => {
  if (e.target === $('card')) $('card').close(); // a press beside the window
};
$('card').onclose = () => {
  turn++;
  now = file = null;
};
$('cardSave').onclick = () => {
  if (!file) return;
  save(file.name, file, 'image/png');
  $('cardSays').textContent = 'Saved with your downloads.';
};
$('cardShare').onclick = async () => {
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    if (e.name !== 'AbortError') $('cardSays').textContent = 'Sharing did not work here. Save the picture instead.';
  }
};
