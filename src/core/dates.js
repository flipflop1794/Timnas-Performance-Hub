// Use the team's calendar even when staff are travelling or their device is set to UTC.
const jakarta = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});
export function localDay(d = new Date()) {
  const parts = Object.fromEntries(jakarta.formatToParts(d).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export const shiftDay = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

// V1.63 one way to write a day on screen: "23 Nov", with the year only when it is not this year. Records, downloads
// and copied messages keep YYYY-MM-DD.
export const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
};
export const WEEKDAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], id: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] };
export const weekdayOf = (iso, lang = 'en') => (WEEKDAYS[lang] || WEEKDAYS.en)[new Date(`${iso}T00:00:00Z`).getUTCDay()];
export function niceDay(iso, lang = 'en', asOf = localDay()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); const mon = m && (MONTHS[lang] || MONTHS.en)[m[2] - 1];
  if (!mon) return String(iso ?? '');
  return `${+m[3]} ${mon}${m[1] === asOf.slice(0, 4) ? '' : ` ${m[1]}`}`;
}
// "11–17 Jan 2027", "28 Dec – 3 Jan 2027": the month and the year are written once when they are the same.
export function niceRange(from, to, lang = 'en', asOf = localDay()) {
  if (!to || to === from) return niceDay(from, lang, asOf);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${+from.slice(8)}–${niceDay(to, lang, asOf)}`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? niceDay(from, lang, from) : niceDay(from, lang, asOf)} – ${niceDay(to, lang, asOf)}`;
}
// Every YYYY-MM-DD inside a text, rewritten the same way ("A – B" and "A to B" as one range). Ids such as RP-20261223-ab12 are left alone.
export const niceDates = (text, lang = 'en', asOf = localDay()) => String(text)
  .replace(/(^|[^\w-])(?<!from |dari )(\d{4}-\d{2}-\d{2})(?: ?– ?| to | sampai )(\d{4}-\d{2}-\d{2})(?![\w-])/gi, (m, before, from, to) => (from <= to ? `${before}${niceRange(from, to, lang, asOf)}` : m))
  .replace(/(^|[^\w-])(\d{4}-\d{2}-\d{2})(?![\w-])/g, (m, before, iso) => `${before}${niceDay(iso, lang, asOf)}`);
