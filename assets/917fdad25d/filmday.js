// The day a film was made. Phones write it into the film itself (the "mvhd" box of MP4 and MOV files), so a film that is opened weeks later still gets its own day.
export const dayOf = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const SINCE_1904 = 2082844800, // seconds from 1904, where these files start to count, to 1970
  read = async (file, from, n) => new DataView(await file.slice(from, from + n).arrayBuffer());
/** Finds one box by its four letters between two places in the file. Only the head of each box is read, so a large film is no problem. */
async function find(file, name, from, to) {
  for (let at = from, i = 0; at + 8 <= to && i < 400; i++) {
    const v = await read(file, at, 16),
      kind = String.fromCharCode(...[4, 5, 6, 7].map((k) => v.getUint8(k)));
    let size = v.getUint32(0),
      head = 8;
    if (size === 1) {
      size = Number(v.getBigUint64(8));
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head) return null;
    if (kind === name) return [at + head, Math.min(to, at + size)];
    at += size;
  }
  return null;
}
/** The day a film was made as 2026-12-26: from the film, else from the file, else today. */
export async function filmedOn(file, now = new Date()) {
  const fits = (d) => d.getFullYear() > 2006 && d <= new Date(now.getTime() + 864e5);
  try {
    const moov = await find(file, 'moov', 0, file.size),
      mvhd = moov && (await find(file, 'mvhd', ...moov));
    if (mvhd) {
      const v = await read(file, mvhd[0], 12),
        s = v.getUint8(0) === 1 ? Number(v.getBigUint64(4)) : v.getUint32(4),
        d = new Date((s - SINCE_1904) * 1000);
      if (fits(d)) return dayOf(d);
    }
  } catch {
    /* not that kind of file */
  }
  const d = new Date(file.lastModified ?? NaN);
  return dayOf(fits(d) ? d : now);
}
