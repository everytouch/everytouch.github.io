// The small card that shows a cup result. It opens when you point at a result, reach it with the keyboard, or tap it once. A click opens the full report.
import { h } from './site.js';
/** root holds links with data-tie. fill(link) gives the card's contents, or nothing for no card. */
export function createTieCard(root, card, fill) {
  let open = null,
    timer = 0,
    touch = false;
  const place = (link) => {
    const b = link.getBoundingClientRect(),
      c = card.getBoundingClientRect(),
      under = b.bottom + 6 + c.height < innerHeight || b.top < c.height + 80;
    card.style.left = `${scrollX + Math.max(12, Math.min(b.left, document.documentElement.clientWidth - c.width - 12))}px`;
    card.style.top = `${scrollY + (under ? b.bottom + 6 : b.top - c.height - 6)}px`;
  };
  const hide = () => {
    clearTimeout(timer);
    if (!open) return;
    open.removeAttribute('aria-describedby');
    open = null;
    if (card.matches(':popover-open')) card.hidePopover();
  };
  function show(link) {
    clearTimeout(timer);
    if (open === link) return;
    const inside = fill(link);
    if (!inside) return;
    hide();
    card.replaceChildren(
      ...inside,
      h('p', { className: 'cardlink' }, h('a', { href: link.href, className: 'link' }, 'Open the full report')),
    );
    card.showPopover();
    open = link;
    link.setAttribute('aria-describedby', card.id);
    place(link);
  }
  const soon = (action, ms) => {
    clearTimeout(timer);
    timer = setTimeout(action, ms);
  };
  root.addEventListener(
    'pointerdown',
    (e) => {
      touch = e.pointerType !== 'mouse';
    },
    true,
  );
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const link = e.target.closest('[data-tie]');
    if (link) soon(() => show(link), open ? 60 : 130);
  });
  root.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'mouse' && open && !e.relatedTarget?.closest?.('[data-tie]')) soon(hide, 220);
    else if (e.pointerType === 'mouse' && !open) clearTimeout(timer);
  });
  card.addEventListener('pointerenter', () => clearTimeout(timer));
  card.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') soon(hide, 220);
  });
  root.addEventListener('focusin', (e) => {
    const link = e.target.closest('[data-tie]');
    if (link?.matches(':focus-visible')) show(link);
  });
  root.addEventListener('focusout', () => {
    if (open && !card.matches(':hover')) soon(hide, 120);
  });
  card.addEventListener('focusin', () => clearTimeout(timer));
  card.addEventListener('focusout', () => soon(hide, 120));
  // On a touch screen there is no pointing, so the first tap shows the card and the second opens the report.
  root.addEventListener('click', (e) => {
    const link = e.target.closest('[data-tie]');
    if (link && touch && open !== link) {
      e.preventDefault();
      show(link);
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (open && !card.contains(e.target) && !open.contains(e.target)) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  return { hide };
}
