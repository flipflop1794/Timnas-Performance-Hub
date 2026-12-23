// V1.64 every message a person can meet (a field that is not right, a save that worked or did not) exists in Indonesian.
// The messages are read from the source itself, so a new English one cannot slip in: this test names it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { tr } from '../src/hub/i18n.js';
import { dailyText } from '../src/hub/daily_sessions_strings.js';

const root = new URL('../src/', import.meta.url);
// Only a programmer can meet these: a wrong call inside the hub, never something a person typed or pressed.
const INSIDE = /^(bad |finding needs lens|recommendation missing|evidence missing|demo evidence must|unknown (rule|strategy)|Unknown (config document|collection)|Unsupported document path|No approval for|Bad hero icon feature|Empty image|Changed meanwhile|storage is blocked|recommendation ".*" has no linked evidence)/;

// The sentences an expression can become: both sides of a choice, every part of a template; anything only known while the
// hub runs stands as a sample ("Contoh 3").
export function sentences(node) {
  if (!node) return [];
  if (ts.isParenthesizedExpression(node)) return sentences(node.expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...sentences(node.whenTrue), ...sentences(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind; const a = sentences(node.left), b = sentences(node.right);
    if (op === ts.SyntaxKind.PlusToken) return (a.length ? a : ['3']).flatMap((x) => (b.length ? b : ['3']).map((y) => x + y));
    return [...a, ...b];   // a || b, a ?? b
  }
  if (ts.isTemplateExpression(node)) {
    let out = [node.head.text];
    for (const s of node.templateSpans) { const inner = sentences(s.expression); const alt = inner.length ? inner : ['3']; out = out.flatMap((x) => alt.map((y) => x + y + s.literal.text)).slice(0, 64); }
    return out;
  }
  return [];
}
export function messages() {
  const out = [];
  for (const dir of ['core', 'hub', 'dota', 'pubgm', 'web']) for (const f of readdirSync(new URL(`${dir}/`, root)).filter((x) => /\.(js|ts)$/.test(x) && !/\.d\.ts$|i18n|data\.gen|strings/.test(x))) {
    const src = ts.createSourceFile(f, readFileSync(new URL(`${dir}/${f}`, root), 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS);
    const walk = (n) => {
      const name = ts.isCallExpression(n) && ts.isIdentifier(n.expression) ? n.expression.text : ts.isNewExpression(n) && n.expression.getText(src) === 'Error' ? 'Error' : '';
      const method = ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) ? n.expression : null; const list = method?.name.text === 'push' && /(^|\.)(errs|errors|flags|issues|warnings|problems)$/.test(method.expression.getText(src));
      const first = list || method?.name.text === 'setCustomValidity' ? n.arguments[0] : null; const prop = first && ts.isObjectLiteralExpression(first) ? first.properties.find((x) => ts.isPropertyAssignment(x) && ['text', 'reason'].includes(x.name.getText(src)))?.initializer : first;
      const arg = name === 'setMsg' || name === 'need' ? n.arguments[1] : name === 'Error' || (name === 'check' && /match_read|screenshot/.test(f)) ? n.arguments?.[0] : prop;
      if (arg) for (const text of sentences(arg)) if (/[a-z]{3}/i.test(text.replace(/\b3\b/g, ''))) out.push({ file: `${dir}/${f}`, line: src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1, text });
      ts.forEachChild(n, walk);
    };
    walk(src);
  }
  return out;
}

// What the database refuses (raise exception), what a failed save is called (friendlyError) and what the server functions
// answer: they reach the same people on the same line.
export function serverMessages() {
  const out = []; const up = new URL('../supabase/', import.meta.url);
  for (const f of readdirSync(new URL('migrations/', up)).sort()) for (const m of readFileSync(new URL(`migrations/${f}`, up), 'utf8').matchAll(/raise exception\s+'((?:[^']|'')*)'/gi)) out.push({ file: f, line: 0, text: m[1].replace(/''/g, "'").replace(/%/g, '3') });
  const db = readFileSync(new URL('web/db.ts', root), 'utf8'); const body = db.slice(db.indexOf('export function friendlyError'), db.indexOf('async function selectAll')); const src = ts.createSourceFile('db.ts', body, ts.ScriptTarget.Latest, true);
  const walk = (n) => { if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && n.left.getText(src) === 'text') for (const text of sentences(n.right)) for (const verb of text.includes('3') ? ['save', 'read', 'approve', 'correct'] : ['']) out.push({ file: 'web/db.ts', line: 0, text: text.replace(/\b3\b/, verb) }); ts.forEachChild(n, walk); }; walk(src);
  for (const f of ['scrim_ai_handler.js', 'whoop_handler.js']) {
    const h = ts.createSourceFile(f, readFileSync(new URL(`functions/_shared/${f}`, up), 'utf8'), ts.ScriptTarget.Latest, true);
    const see = (n) => { if (ts.isCallExpression(n) && n.expression.getText(h) === 'fail') for (const text of sentences(n.arguments[1])) out.push({ file: f, line: h.getLineAndCharacterOfPosition(n.getStart(h)).line + 1, text }); ts.forEachChild(n, see); }; see(h);
  }
  // What the AI service answers comes before "You can enter the values by hand."
  for (const f of ['scrim_ai_handler.js', 'scrim_spec.js']) for (const m of readFileSync(new URL(`functions/_shared/${f}`, up), 'utf8').matchAll(/'(The AI [^']+\.)'|`(The AI [^`$]+)\$\{[^`]*`/g)) out.push({ file: f, line: 0, text: m[1] || `${m[2]}3.` });
  return out.filter((x) => /[a-z]{3}/i.test(x.text));
}
// Only a program can get these answers: a wrong call, or a stranger knocking.
const PROGRAM = /^(Bad request\.?|Unknown action\.?|Method not allowed|Not allowed|Imports must set created_by\.|bad image|Title is required\.)$/;

test('what the database and the server functions answer exists in Indonesian', () => {
  const all = serverMessages(); assert.ok(all.length > 60, `${all.length} answers found`);
  assert.deepEqual([...new Set(all.filter(({ text }) => !PROGRAM.test(text) && tr(text) == null).map((m) => `${m.file}:${m.line} ${m.text}`))], []);
});

test('every message exists in Indonesian', () => {
  const all = messages(); assert.ok(all.length > 400, `${all.length} messages found`);
  const known = (text) => [text, text.replace('at least one 3 played', 'at least one match played')].some((x) => tr(x) != null || dailyText(x, 'id') !== x) || inGame(text);
  // "3paste the link" is "Game 2: paste the link": the game stands before the sentence.
  const inGame = (text) => /^3[a-z]/.test(text) && tr(`Game 2: ${text.slice(1)}`) !== `Game 2: ${text.slice(1)}`;
  const missing = all.filter(({ text }) => !INSIDE.test(text) && !known(text));
  assert.deepEqual([...new Set(missing.map((m) => `${m.file}:${m.line} ${m.text}`))], []);
});
