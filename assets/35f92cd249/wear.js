// Runs before the page is drawn, so the frame never changes color in front of you: your club's kit, kept in this browser by frame.js.
try {
  const kit = JSON.parse(localStorage.getItem('mykit'));
  if (Array.isArray(kit) && kit.length === 3 && kit.every((c) => /^#[0-9a-f]{6}$/i.test(c)))
    ['--club', '--club-trim', '--club-on'].forEach((name, i) =>
      document.documentElement.style.setProperty(name, kit[i]),
    );
} catch {
  /* no club chosen, or storage is off */
}
