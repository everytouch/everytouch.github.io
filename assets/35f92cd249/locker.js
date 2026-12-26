// Matches somebody brings themselves are kept in this browser's own database and are never sent anywhere.
import { wear } from './clubs.js';

const NAME = 'everytouch',
  open = () =>
    new Promise((done, fail) => {
      const r = indexedDB.open(NAME, 2); // 2 since the goalkeeper's games. What was kept before stays.
      r.onupgradeneeded = () => {
        for (const kind of ['matches', 'tags', 'goalkeeper'])
          if (!r.result.objectStoreNames.contains(kind)) r.result.createObjectStore(kind, { keyPath: 'id' });
      };
      r.onsuccess = () => done(r.result);
      r.onerror = () => fail(r.error);
      r.onblocked = () => fail(new Error('Close the other tabs of this site and try again.'));
    });
async function run(store, mode, act) {
  const db = await open();
  try {
    return await new Promise((done, fail) => {
      const t = db.transaction(store, mode),
        r = act(t.objectStore(store));
      t.oncomplete = () => done(r?.result);
      t.onerror = t.onabort = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}
/** Addresses of own matches start with m, open games with w, d or a. */
export const isMine = (id) => /^m[a-z0-9]{8}$/.test(id ?? '');
export const newId = () =>
  `m${Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join('')}`;
/** kind 'matches' holds finished matches { id, saved, file }; 'tags' holds matches still being tagged { id, saved, desk }, 'goalkeeper' holds a goalkeeper's games { id, saved, game }. */
export const put = (kind, record) => run(kind, 'readwrite', (s) => s.put({ ...record, saved: Date.now() }));
export const get = (kind, id) => run(kind, 'readonly', (s) => s.get(id));
export const all = (kind) => run(kind, 'readonly', (s) => s.getAll());
export const drop = (kind, id) => {
  if (kind === 'matches')
    try {
      localStorage.removeItem(`film-${id}`); // where its film kicks off
    } catch {}
  return run(kind, 'readwrite', (s) => s.delete(id));
};
/** A stored match with its teams dressed in the colors chosen for them. */
const dressed = (r) => {
  const m = r?.file?.match;
  if (m)
    [m.homeShort, m.awayShort].forEach((team, i) =>
      wear(team, /^#[0-9a-f]{6}$/i.test(m.colors?.[i]) ? m.colors[i] : ['#0b6b45', '#b8352a'][i]),
    );
  return r?.file;
};
/** The file of one own match, undefined when this browser does not have it. */
export const loadMine = (id) =>
  get('matches', id)
    .then(dressed)
    .catch(() => undefined);
/** Every own match, oldest first. */
export const loadAll = async () => (await all('matches')).sort((a, b) => a.saved - b.saved).map(dressed);
