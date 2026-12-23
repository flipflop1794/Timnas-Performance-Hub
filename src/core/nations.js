// V1.64 nation names in Bahasa Indonesia. Records, lists and menus keep the English name (the one the organisers use);
// only the words on the page change. Names that are the same in both languages are not listed.
export const NATIONS_ID = {
  Philippines: 'Filipina', Singapore: 'Singapura', Cambodia: 'Kamboja', 'Timor-Leste': 'Timor Leste', 'Türkiye': 'Turki', Egypt: 'Mesir', Japan: 'Jepang', Jordan: 'Yordania', 'Saudi Arabia': 'Arab Saudi',
  'South Korea': 'Korea Selatan', China: 'Tiongkok', 'Hong Kong, China': 'Hong Kong', 'Macau, China': 'Makau', 'United States': 'Amerika Serikat', 'United Kingdom': 'Britania Raya', 'United Arab Emirates': 'Uni Emirat Arab',
  Greece: 'Yunani', 'South Africa': 'Afrika Selatan', 'North Macedonia': 'Makedonia Utara', 'New Zealand': 'Selandia Baru', 'Dominican Republic': 'Republik Dominika', Morocco: 'Maroko', Colombia: 'Kolombia', Kyrgyzstan: 'Kirgizstan',
  Romania: 'Rumania', Iraq: 'Irak', Lithuania: 'Lituania', Poland: 'Polandia', France: 'Prancis', Netherlands: 'Belanda', Italy: 'Italia', Mexico: 'Meksiko', Madagascar: 'Madagaskar', Djibouti: 'Jibuti',
  Congo: 'Kongo', 'DR Congo': 'RD Kongo', 'The Bahamas': 'Bahama', 'The Gambia': 'Gambia', 'Costa Rica': 'Kosta Rika', Cuba: 'Kuba', Syria: 'Suriah',
  'Bosnia and Herzegovina': 'Bosnia dan Herzegovina', Croatia: 'Kroasia', 'Czech Republic': 'Ceko', Czechia: 'Ceko', Germany: 'Jerman', Hungary: 'Hungaria', Iceland: 'Islandia', Ireland: 'Irlandia', Luxembourg: 'Luksemburg',
  Russia: 'Rusia', Slovakia: 'Slowakia', Spain: 'Spanyol', Ukraine: 'Ukraina', Sweden: 'Swedia', Finland: 'Finlandia', Ecuador: 'Ekuador', Chile: 'Cile',
};

const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const SAME = { turkey: 'Türkiye', turkiye: 'Türkiye', brunei: 'Brunei Darussalam', 'timor leste': 'Timor-Leste', usa: 'United States', 'hong kong': 'Hong Kong, China', macau: 'Macau, China', vietnam: 'Vietnam', 'viet nam': 'Vietnam', 'lao pdr': 'Laos', 'south korea': 'South Korea', korea: 'South Korea', taiwan: 'Chinese Taipei', filipina: 'Philippines' };
// A name typed in either language, as the English name the hub keeps. known: the names already in use, so "filipina",
// "Philippines" and "PHILIPPINES" end up as one nation.
export function nationName(typed, known = []) {
  const s = String(typed || '').replace(/\s+/g, ' ').trim(); const f = fold(s); if (!f) return '';
  const hit = SAME[f] || known.find((n) => fold(n) === f) || Object.keys(NATIONS_ID).find((n) => fold(n) === f) || Object.entries(NATIONS_ID).find(([, id]) => fold(id) === f)?.[0];
  if (hit) return hit;
  return s === s.toLowerCase() || s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : s;   // "MALAYSIA" and "malaysia" read Malaysia
}
// "Malaysia, Filipina; Hong Kong, China" → a list of English names, Indonesia left out, each once.
export function nationList(text, known = []) {
  const parts = Array.isArray(text) ? text : String(text || '').replace(/(hong kong|macau)\s*,\s*china/gi, '$1').split(/[,;\n]/);
  return [...new Set(parts.map((x) => nationName(x, known)).filter((n) => n && n !== 'Indonesia'))];
}
