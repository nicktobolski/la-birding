export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const indexOf = name => MONTHS.findIndex(m => m.toLowerCase() === (name ?? '').toLowerCase());

// index is -1 when the address names no valid month. A #month hash wins, since it is what was just clicked.
export function monthFromUrl({ search, hash }) {
  const old = indexOf(hash.slice(1));
  if (old >= 0) return { index: old, legacy: true };
  return { index: indexOf(new URLSearchParams(search).get('month')), legacy: false };
}

export function urlForMonth({ pathname, search }, index) {
  const params = new URLSearchParams(search);
  params.set('month', MONTHS[index].toLowerCase());
  return `${pathname}?${params}`;
}

// True once the visitor's local date is after the given YYYY-MM-DD.
export function isPast(isoDate, now) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return now >= new Date(y, m - 1, d + 1);
}
