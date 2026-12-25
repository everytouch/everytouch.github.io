// Results from one date of the year. A date with no match uses the nearest earlier one, and says so.
import { getJSON } from './site.js';
const two = (n) => String(n).padStart(2, '0'),
  months = {};
const month = (mm) =>
  (months[mm] ??= getJSON(`data/days/${mm}.json`).catch((e) => {
    delete months[mm];
    throw e;
  }));
export const keyOf = (d) => `${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export async function dayOf(date) {
  const asked = keyOf(date),
    get = async (k) => (await month(k.slice(0, 2)))[k.slice(3)],
    first = await get(asked);
  return typeof first === 'string'
    ? { asked, from: first, list: await get(first) }
    : { asked, from: asked, list: first };
}
