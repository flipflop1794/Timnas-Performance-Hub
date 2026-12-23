// V1.64: layout rules that broke once, or that a thumb depends on. Pictures of every page are taken by hand; these keep the causes away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/hub/index.html', import.meta.url), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
// The text of every rule block that stands inside an @media / @container / @supports condition matching `cond`.
function inside(cond) {
  const out = []; const re = new RegExp(`@(?:media|container|supports)[^{]*${cond.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^{]*\\{`, 'g'); let m;
  while ((m = re.exec(css))) { let d = 1, i = re.lastIndex; while (d && i < css.length) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; } out.push(css.slice(re.lastIndex, i - 1)); }
  return out.join('\n');
}

test('attendance: the narrow column for the marks is for wide screens only (on a phone it squeezed the four choices into slivers)', () => {
  const rule = '.att :is(th,td):last-child{width:1%}';
  assert.equal(css.split(rule).length - 1, 1); assert.ok(inside('min-width:761px').includes(rule));
  assert.ok(inside('max-width:760px').includes('.pl-marks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))'), 'four equal choices on a phone');
});

test('on a phone everything one taps is at least 40 pixels high, and the ticks of the match-day list are large', () => {
  const phone = inside('max-width:760px');
  const rule = phone.match(/([^{}]*)\{min-height:40px\}/)[1];
  for (const s of ['.btn.small', 'button.chip', 'button.linkbtn', 'button.linkish', '.subnav button', '.drseg button']) assert.ok(rule.includes(s), s);
  assert.match(phone, /button\.tick\{[^}]*width:36px;height:36px/); assert.match(phone, /button\.tick::after\{[^}]*inset:-5px/);
});

test('boxes for sentences grow with the text where the browser can, and never past the screen', () => {
  assert.match(inside('field-sizing:content'), /textarea:not\(\[readonly\]\)\{field-sizing:content;max-height:70vh\}/);
});
