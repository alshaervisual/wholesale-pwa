import { h, $, num, fmt, norm, debounce, toast, errText } from './util.js';
import { searchProducts, byBarcode, cat } from './data.js';
import { scanWithCamera, cameraSupported } from './scanner.js';
export const top = (title, ...actions) => h('div', { class: 'top' }, h('h2', {}, title), h('div', { class: 'row noprint' }, actions));
export const field = (label, input, id) => { const i = input; if (id && !i.id) i.id = id; return h('div', {}, h('label', { for: i.id || null }, label), i); };
export const sel = (opts, value, attrs = {}) => h('select', attrs, opts.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t)));
export function tabs(list, start, render) {
  const box = h('div', {}); const body = h('div', {}); let cur = start;
  const bar = h('div', { class: 'tabs' });
  const draw = async () => { bar.replaceChildren(...list.map(([k, t]) => h('button', { type: 'button', class: k === cur ? 'on' : '', dataset: { tab: k }, onclick: () => { cur = k; draw(); } }, t))); body.replaceChildren(await render(cur)); };
  box.append(bar, body); draw(); return box;
}
export function modal(content) {
  const close = () => { bg.remove(); document.removeEventListener('keydown', esc); }; const esc = e => { if (e.key === 'Escape') close(); };
  const bg = h('div', { class: 'modal-bg', onclick: e => { if (e.target === bg) close(); } }, h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, content));
  document.addEventListener('keydown', esc); document.body.append(bg); return { close, el: bg };
}
export function confirmBox(msg) { return new Promise(res => { const m = modal(h('div', {}, h('p', {}, msg), h('div', { class: 'row' }, h('button', { class: 'btn', id: 'confirm-yes', onclick: () => { m.close(); res(true); } }, 'تأكيد'), h('button', { class: 'btn sec', onclick: () => { m.close(); res(false); } }, 'إلغاء')))); }); }
// اختيار صنف: بحث بالاسم/الرمز/الباركود. Enter على باركود مطابق يضيف فوراً (الماسح USB يعمل هنا). زر كاميرا اختياري.
export function productPicker(onPick, { placeholder = 'ابحث بالاسم أو الباركود (أو امسحه)' } = {}) {
  const inp = h('input', { id: 'prodsearch', placeholder, autocomplete: 'off', inputmode: 'search' }); const box = h('div', { class: 'suggest', hidden: true });
  const pick = (p, u) => { box.hidden = true; inp.value = ''; onPick(p, u); inp.focus(); };
  const show = () => { const r = searchProducts(inp.value); box.replaceChildren(...r.map(p => h('div', { dataset: { pid: p.id }, onclick: () => pick(p) }, p.name, h('span', { class: 'muted' }, p.sku ? '  ' + p.sku : '')))); box.hidden = !r.length || !inp.value.trim(); };
  inp.addEventListener('input', debounce(show, 120));
  inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const m = byBarcode(inp.value);
    if (m) return pick(m.product, m.unit); const r = searchProducts(inp.value); if (r.length === 1) pick(r[0]); else if (inp.value.trim()) toast('لا يوجد صنف بهذا الباركود', 'error'); });
  const cam = cameraSupported() ? h('button', { type: 'button', class: 'btn sec fix', title: 'مسح بالكاميرا', onclick: () => scanWithCamera(code => { const m = byBarcode(code); if (m) pick(m.product, m.unit); else toast('باركود غير مسجّل: ' + code, 'error'); }) }, '📷') : null;
  return h('div', { class: 'row' }, h('div', { class: 'rel' }, inp, box), cam);
}
export function dataTable(cols, rows, { empty = 'لا توجد بيانات' } = {}) {
  if (!rows.length) return h('p', { class: 'muted' }, empty);
  return h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c[0])))), h('tbody', {}, rows.map(r => h('tr', {}, cols.map(c => { const v = c[1](r); return h('td', { class: c[2] || '' }, v instanceof Node ? v : (v ?? '')); }))))));
}
export const kpi = (label, value, cls = '') => h('div', { class: 'kpi ' + cls }, h('b', { class: 'num' }, value), h('span', {}, label));
