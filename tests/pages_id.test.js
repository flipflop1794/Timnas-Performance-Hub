// V1.64 every text on the pages exists in Indonesian. The texts are read from the source: between the tags of each template,
// and in placeholder, title and aria-label. A part that depends on a condition is tried both ways; a value (a name, a number,
// a day) is replaced by a sample. New text without an Indonesian version makes this test fail and names the line: write it
// with T(en, id) inside data-no-tr, or add it to src/hub/i18n_pages.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { tr, LEADS } from '../src/hub/i18n.js';

const root = new URL('../', import.meta.url);
const FILES = [...readdirSync(new URL('src/hub/', root)).filter((f) => f.endsWith('.js') && !/i18n|strings/.test(f)).map((f) => `src/hub/${f}`), 'src/readiness/view.js'];
const BOTH = new Set(['T', 'L', 'L2', 'say']);          // the text is given in both languages there
const VALUE = '\u0001', BREAK = '\u0002';
const SAMPLES = ['3', 'X', '2026-12-23', 'Mon', 'Dota 2', ''];
// Words that are the same in both languages, names, and examples typed the way coaches type them.
const SAME = new Set(['MVP', 'EN', 'ID', 'Video', 'Wellbeing', 'Pelatnas', 'Juara Umum', 'Tier 2', 'Runbook', 'Indonesia', 'Top-8', 'WWCD', 'TBD', 'Draft', 'Draft book', 'Pick', 'Damage', 'Blue', 'Drop', 'Blue · Indonesia', 'Red · Indonesia', 'Bahasa Indonesia', 'English', 'Switch to English', 'Ganti ke Bahasa Indonesia', 'Client ID', 'Client Secret', 'AU', 'scrim-ai', 'Blue pick', 'Red pick', '■ Stop', '🎙 Bicara (ID)', '🎙 Speak (EN)']);
const FREE = [/^https?:/, /^supabase\//, /^\d{14}_\w+\.sql$/, /^\d\d:\d\d WIB$/, /^e\.g\. (Fokus|Lord) /, /^Catatan staf /];
const NEUTRAL = /\b(vs|v|acc|Rosh|AI|K|D|A|W|TBD|Bans?|bans?|Protect|Flex|Blue|Red|VOD|Coach|Drill|drill|Pick|slot|Meta|Draft Room)\b/g;
// Longer lines whose parts belong together: a real one that the template can become, with its Indonesian text.
const EXAMPLES = {
  'Fokus · 2026-12-20 · observed · early sign · sample 3 games': 'Fokus · 2026-12-20 · teramati · tanda awal · sampel 3 game',
  'Fokus · 2026-12-20 · observed · early sign · sample 1 game': 'Fokus · 2026-12-20 · teramati · tanda awal · sampel 1 game',
  'Fokus · 2026-12-20 · observed · sample 30 games': 'Fokus · 2026-12-20 · teramati · sampel 30 game',
  'Fokus · 2026-12-20 · observed · sample 1 game': 'Fokus · 2026-12-20 · teramati · sampel 1 game',
  'blue ban · 30 s · 4 answers · accepted: coach judges': 'blue ban · 30 dtk · 4 jawaban · diterima: pelatih yang menilai',
  'red pick · 30 s · 4 answers · accepted: Fanny, Ling': 'red pick · 30 dtk · 4 jawaban · diterima: Fanny, Ling',
  '2026-12-20 · Quarter-final — won 2-1 · 3 game note(s)': '2026-12-20 · Quarter-final — menang 2-1 · 3 catatan game',
  '2026-12-20 — lost 1-2 · 2 game note(s)': '2026-12-20 — kalah 1-2 · 2 catatan game',
  'MLBB · Scrim vs Partner A (stand-in for Philippines)': 'MLBB · Scrim vs Partner A (stand-in untuk Filipina)',
  'MLBB · Scrim (stand-in for Philippines)': 'MLBB · Scrim (stand-in untuk Filipina)',
  'SEA week vs Team Lima — won in 32:10': 'SEA week vs Team Lima — menang dalam 32:10',
  'Our side vs opponent — lost in 32:10': 'Tim kita vs lawan — kalah dalam 32:10',
  'Our side vs opponent — won in 32:10': 'Tim kita vs lawan — menang dalam 32:10',
  '— Pemain A, 12 games (40% of their games)': '— Pemain A, 12 game (40% dari game-nya)',
  '2026-12-20 · Coach A · partly · result': '2026-12-20 · Coach A · sebagian · hasil',
};

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&middot;/g, '·').replace(/\s+/g, ' ').trim();
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function known(t) {
  const n = t.split(VALUE).length - 1;
  const go = (s) => { const i = s.indexOf(VALUE); return i < 0 ? tr(s) != null || tr(s.trim()) != null : SAMPLES.some((x) => go(s.slice(0, i) + x + s.slice(i + 1))); };
  if (n <= 4 ? go(t) : SAMPLES.some((x) => tr(t.replaceAll(VALUE, x)) != null)) return true;
  if (!n) return false;
  const re = new RegExp(`^${t.split(VALUE).map(escRe).join('.*')}$`); return Object.entries(EXAMPLES).some(([en, id]) => re.test(en) && tr(en) === id);
}
// Nothing left to translate: only values, marks and neutral words.
const bareOf = (t) => t.replaceAll(VALUE, '').trim();
const neutral = (t) => { const b = bareOf(t); return !/[A-Za-z]{2}/.test(b) || SAME.has(b) || FREE.some((re) => re.test(b)) || !/[A-Za-z]/.test(b.replace(NEUTRAL, '')); };

// What an expression can print: the texts of its branches, VALUE for everything that is not a text in the source.
function prints(e) {
  if (ts.isParenthesizedExpression(e)) return prints(e.expression);
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [e.text];
  if (ts.isConditionalExpression(e)) return /=== 'id'$|^ID$/.test(e.condition.getText()) ? [''] : [...prints(e.whenTrue), ...prints(e.whenFalse)];
  if (ts.isBinaryExpression(e) && ['||', '??'].includes(e.operatorToken.getText())) return [VALUE, ...prints(e.right)];
  if (ts.isCallExpression(e) && BOTH.has(e.expression.getText().split('.').pop())) return [''];
  if (ts.isCallExpression(e) && e.expression.getText() === 'esc' && e.arguments.length === 1) return prints(e.arguments[0]);
  if (ts.isTemplateExpression(e)) return join([e.head.text, ...e.templateSpans.flatMap((s) => [s.expression, s.literal.text])]);
  return [VALUE];
}
function join(parts) {
  let out = ['']; for (const p of parts) { const xs = typeof p === 'string' ? [p] : prints(p); out = out.flatMap((a) => xs.map((x) => a + x)); if (out.length > 256) out = out.slice(0, 256); }
  return out;
}

test('the examples read the way they should', () => { for (const [en, id] of Object.entries(EXAMPLES)) assert.equal(tr(en), id); });

test('every page text exists in Indonesian', () => {
  const missing = new Set(); let checked = 0;
  for (const file of FILES) {
    const src = readFileSync(new URL(file, root), 'utf8'); const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const at = (node) => `${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
    const check = (node, text) => {
      for (const piece of text.replace(/<(?:[^>"]|"[^"]*")*>/g, BREAK).split(BREAK)) {
        const t = decode(piece); if (neutral(t)) continue; checked += 1;
        if (!known(t)) missing.add(`${at(node)} ${t.replaceAll(VALUE, '{}')}`);
      }
    };
    // A page title is translated as a whole, with its accent (LEADS), or as plain text when it has none.
    const title = (node, text) => {
      const t = decode(text.replace(/<[^>]*>/g, '')); if (neutral(t)) return; checked += 1;
      if (!['MLBB', ...SAMPLES].some((x) => LEADS[decode(t.replaceAll(VALUE, x))]) && !(known(t) && !/<em>/.test(text))) missing.add(`${at(node)} title: ${t.replaceAll(VALUE, '{}')}`);
    };
    const visit = (n) => {
      if (ts.isCallExpression(n) && BOTH.has(n.expression.getText().split('.').pop())) return;
      if (ts.isConditionalExpression(n) && /=== 'id'$|^ID$/.test(n.condition.getText())) return;
      if (ts.isTemplateExpression(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isStringLiteral(n)) {
        // The template with a numbered mark for each expression, cut at its tags.
        const exprs = ts.isTemplateExpression(n) ? n.templateSpans.map((s) => s.expression) : [];
        const whole = ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map((s, i) => `\u0003${i}\u0003${s.literal.text}`).join('') : n.text;
        const texts = (s) => join(s.split(/\u0003(\d+)\u0003/).map((x, i) => (i % 2 ? exprs[Number(x)] : x)));
        if (/^[^<]*<em>[^<]*<\/em>[^<]*$/.test(whole)) { for (const t of texts(whole)) title(n, t); return; }
        if (/<\w|<\//.test(whole)) {
          const stack = []; const off = () => stack.some(Boolean); let last = 0; const tag = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"]|"[^"]*")*)>/g; let m;
          const text = (s) => { if (!off()) for (const t of texts(s)) check(n, t); };
          while ((m = tag.exec(whole))) {
            text(whole.slice(last, m.index)); last = tag.lastIndex; const [, close, name, attrs] = m;
            if (close) { stack.pop(); continue; }
            if (/class="lead"/.test(attrs) && !off()) { const end = whole.indexOf(`</${name}>`, last); if (end > 0) { for (const t of texts(whole.slice(last, end))) title(n, t); tag.lastIndex = last = end + name.length + 3; continue; } }
            const own = /data-no-tr/.test(attrs);
            if (!off() && !own) for (const a of ['placeholder', 'title', 'aria-label', 'data-label']) { const v = new RegExp(`\\s${a}="([^"]*)"`).exec(attrs); if (v) text(v[1]); }
            if (!/^(br|input|img|hr|meta|link|path|circle|rect|line)$/i.test(name) && !/\/$/.test(attrs)) stack.push(own || /^(script|style|svg|code)$/i.test(name));
          }
          text(whole.slice(last));
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.ok(checked > 2500, `${checked} texts found`);
  assert.deepEqual([...missing], []);
});
