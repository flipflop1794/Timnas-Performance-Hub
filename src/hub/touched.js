// Did somebody change this field since the page was drawn? A page that is drawn again keeps only what was changed: an
// untouched field takes its new value, otherwise it would put back what a colleague has just changed.
export function touched(el) {
  if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
  if (el.type === 'hidden') return true;   // its default always equals its value: nothing to compare with
  if (el.tagName === 'SELECT') { const os = [...el.options]; return el.value !== ((os.find((o) => o.defaultSelected) || os[0])?.value ?? ''); }
  return el.value !== el.defaultValue;
}
