// Rows of dots on a scale. Pointing at one, or moving to it with the keyboard, says what it is.
export function dotTips(root = document) {
  for (const row of root.querySelectorAll('.dotrow')) {
    const tip = document.createElement('p');
    tip.className = 'tip';
    tip.hidden = true;
    row.append(tip);
    let on = null;
    const show = (dot) => {
      if (dot === on) return;
      on?.classList.remove('near');
      on = dot;
      tip.hidden = !dot;
      if (!dot) return;
      dot.classList.add('near');
      tip.textContent = dot.dataset.tip;
      const w = row.clientWidth,
        half = tip.offsetWidth / 2,
        x = dot.offsetLeft + dot.offsetWidth / 2;
      tip.style.left = `${Math.min(w - half, Math.max(half, x))}px`;
      tip.style.top = `${dot.offsetTop - tip.offsetHeight - 16}px`;
    };
    /** The dot closest to the pointer, so small dots are easy to hit. */
    row.onpointermove = (e) => {
      const b = row.getBoundingClientRect(),
        x = e.clientX - b.left,
        y = e.clientY - b.top;
      let best = null,
        least = 34;
      for (const dot of row.querySelectorAll('i')) {
        const far = Math.hypot(dot.offsetLeft + dot.offsetWidth / 2 - x, dot.offsetTop + dot.offsetHeight / 2 - y);
        if (far < least) {
          least = far;
          best = dot;
        }
      }
      show(best);
    };
    row.onpointerdown = row.onpointermove;
    row.onpointerleave = () => show(null);
  }
}
