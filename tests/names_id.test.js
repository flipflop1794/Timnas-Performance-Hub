// V1.64: one name for one thing. Every tab and section has its Indonesian name, and the Indonesian guide uses the names
// that are on the Indonesian screen: a coach who follows the guide must find the tab and the button it speaks of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { tr, addTexts } from '../src/hub/i18n.js';
import { SCANNER, scannerRules } from '../src/hub/i18n_scanner.js';
import { GUIDE, guidePage } from '../src/hub/guide.js';
import { dayAt, clockAt } from '../src/core/dates.js';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
// Names that are the same in both languages.
const SAME = new Set(['Dota 2', 'PUBG Mobile', 'MLBB', 'MLBB Women', 'eFootball', 'CS2', 'CS2 Women', 'Meta', 'Draft Room', 'Pelatnas', 'Brainstorm']);
const SAME_SCAN = new Set(['K/D/A + Gold', 'Damage']);
const app = read('src/hub/app.js'); const from = app.indexOf('const GAME_HUBS = ['); const menu = app.slice(from, app.indexOf('function renderNav(', from));
const names = [...new Set([...[...menu.matchAll(/\[(?:'[a-z0-9-]+'|`[^`]+`|[\w.]+(?:\[\w+\])?), (?:\w+ \? '[^']+' : )?'([A-Z][^']*)'\]/g)].map((m) => m[1]), ...[...menu.matchAll(/label: '([^']+)'/g)].map((m) => m[1])])];

test('every tab and section of the menu has an Indonesian name', () => {
  assert.ok(names.length > 40, `${names.length} names found`);
  for (const must of ['My day', 'Schedule & attendance', 'Scrims & practice', 'Opponent card', 'Users & access', 'My team', 'Match prep']) assert.ok(names.includes(must), must);
  assert.deepEqual(names.filter((n) => !SAME.has(n) && !tr(n)), []);
});

test('the Indonesian guide speaks of tabs and buttons by the names on the Indonesian screen', () => {
  const esc = (s) => String(s); const page = guidePage({ lang: 'id', feat: {}, isAdmin: true, esc, tag: () => '' }).replace(/<[^>]+>/g, '\n');
  const english = names.filter((n) => tr(n) && tr(n) !== n && !SAME.has(n));
  const word = (n) => new RegExp(`(^|[^A-Za-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`);
  // Short names that are ordinary words in Indonesian text too, or that belong to a longer name.
  const plain = new Set(['Team', 'Staff', 'Performance', 'Guide', 'Today', 'Home']);
  const hits = [];
  for (const line of page.split('\n')) for (const n of english) if (!plain.has(n) && word(n).test(line)) hits.push(`${n}: ${line.trim().slice(0, 120)}`);
  assert.deepEqual(hits, []);
  // "Section → Tab" always starts with the section's Indonesian name.
  assert.deepEqual([...page.matchAll(/(Today|Performance|Staff|Competitors|Tournament|Home) →[^\n]{0,40}/g)].map((m) => m[0]), []);
  // Every quoted name that the screen shows in Indonesian is swapped.
  const quoted = GUIDE.flatMap((g) => g.id.steps).length; assert.ok(quoted > 40);
  assert.deepEqual([...page.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]).filter((q) => tr(q) && tr(q) !== q && !SAME.has(q) && q !== 'Demo sandbox'), []);
});

test('the screenshot scanner: every text it can show exists in Indonesian', () => {
  addTexts(SCANNER, scannerRules);
  const out = new Map();
  for (const f of ['src/components/LocalResultScanner.jsx', 'src/lib/localResultScanner.js']) {
    const sf = ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, f.endsWith('jsx') ? ts.ScriptKind.JSX : ts.ScriptKind.JS);
    const add = (n, s) => { const t = s.replace(/\s+/g, ' ').trim(); if (t.length >= 3 && /[A-Za-z]{2}/.test(t) && !out.has(t)) out.set(t, `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`); };
    const visit = (n) => {
      if (ts.isJsxText(n)) add(n, n.text);
      else if (ts.isJsxAttribute(n) && /^(label|description|title|aria-label|placeholder|alt|data-label)$/.test(n.name.getText()) && n.initializer && ts.isStringLiteral(n.initializer)) add(n, n.initializer.text);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.ok(out.size > 40, `${out.size} texts found`);
  assert.deepEqual([...out].filter(([t]) => tr(t) == null && !SAME_SCAN.has(t)).map(([t, at]) => `${at} ${t}`), []);
});

test('a saved moment is shown as the day and the time in Jakarta', () => {
  assert.equal(dayAt('2026-12-22T18:30:00Z'), '2026-12-23', 'after midnight in Jakarta');
  assert.equal(dayAt('2026-12-22T16:59:59Z'), '2026-12-22');
  assert.equal(clockAt('2026-12-22T18:30:00Z'), '01:30 WIB'); assert.equal(clockAt('2026-12-22T04:07:00Z'), '11:07 WIB');
  assert.equal(dayAt('2026-12-22'), '2026-12-22', 'a plain day stays that day'); assert.equal(dayAt(''), ''); assert.equal(clockAt(null), '');
});
