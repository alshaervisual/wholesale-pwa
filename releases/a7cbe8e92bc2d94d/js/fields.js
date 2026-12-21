// مكوّنات إدخال مشتركة: كل حقل بحسب نوع بياناته (تاريخ، مبلغ، كمية، بحث ذكي، تبديل، ملاحظات) + تلميحات سياقية.
import { h, num, fmt, today, norm, debounce } from './util.js';
import { iconEl } from './icons.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
export const latin = s => String(s ?? '').replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, ',');

// حقل رقمي نصي (لا type=number): يقبل الأرقام العربية والفاصلة، لوحة أرقام عشرية على الهاتف، محاذاة LTR.
// kind: 'money' (منزلتان عند الخروج) | 'qty' (حتى 3 منازل) | 'percent'
export function numInput({ kind = 'qty', value = '', attrs = {}, onValue } = {}) {
  const dec = kind === 'money' ? 2 : 3;
  const i = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', dir: 'ltr', enterkeyhint: 'next', ...attrs, class: ((attrs.class || '') + ' num').trim(), value: value === 0 ? '0' : (value ?? '') });
  i.addEventListener('input', () => {
    const c = latin(i.value).replace(/[^0-9.,\-]/g, '');
    if (c !== i.value) { const p = i.selectionStart; i.value = c; try { i.setSelectionRange(p, p); } catch { /* ignore */ } }
    i.classList.toggle('invalid', !!i.value && !Number.isFinite(parseFloat(c.replace(/,/g, ''))));
    onValue?.(num(i.value), i);
  });
  i.addEventListener('focus', () => requestAnimationFrame(() => { try { if (document.activeElement === i) i.select(); } catch { /* ignore */ } }));   // select() يسحب التركيز في Chromium: لا نستدعيه إن انتقل المستخدم لحقل آخر
  i.addEventListener('blur', () => { if (i.value.trim() === '') return; const n = num(i.value); if (kind === 'money') i.value = fmt(n, dec).replace(/,/g, ''); });
  return i;
}

// تاريخ: حقل date أصلي + اختصارات اليوم/أمس
export function dateField(value = today(), id = 'doc-date', {todayLabel='اليوم',yesterdayLabel='أمس'} = {}) {
  const i = h('input', { type: 'date', id, value, max: '2999-12-31' });
  const shift = d => { const t = new Date(); t.setDate(t.getDate() - d); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const chip = (t, d) => h('button', { type: 'button', class: 'chip', onclick: () => { i.value = shift(d); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } }, t);
  const el = h('div', { class: 'datef' }, i, h('div', { class: 'chips' }, chip(todayLabel, 0), chip(yesterdayLabel, 1)));
  Object.defineProperty(el, 'value', { get: () => i.value, set: v => { i.value = v; } });
  el.input = i; return el;
}

// تلميح تحت الحقل (يُحدَّث ديناميكياً). kind: '' | 'warn' | 'err'
export function hint(text = '', kind = '') { const el = h('div', { class: 'hint' + (kind ? ' ' + kind : ''), 'aria-live': 'polite' }, text); el.set = (t, k = '') => { el.textContent = t || ''; el.className = 'hint' + (k ? ' ' + k : ''); }; return el; }

// تبديل (Toggle) بدلاً من خانة اختيار صغيرة
export function toggle(label, { checked = false, id, onchange } = {}) {
  const i = h('input', { type: 'checkbox', role: 'switch', id, checked, class: 'tg-i', onchange: e => onchange?.(e.target.checked) });
  const el = h('label', { class: 'tg' }, i, h('span', { class: 'tg-s', 'aria-hidden': 'true' }), h('span', {}, label)); el.input = i; return el;
}

// ملاحظات متعددة الأسطر
export const notesField = (id, placeholder = 'ملاحظات (اختياري)') => h('textarea', { id, rows: 2, placeholder, maxlength: 500 });

// بحث ذكي عام مع اقتراحات: items = () => [{id, label, sub}]. يُرجع {el, value(), set(id), input}
export function smartSelect({ id, items, placeholder = 'ابحث…', value = '', blank = '', onPick, minChars = 0 }) {
  let cur = value, selectionEpoch=0; const inp = h('input', { id: id ? id + '-q' : null, placeholder, autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', enterkeyhint: 'done' });
  const box = h('div', { class: 'suggest', hidden: true, role: 'listbox' }); const sub = h('div', { class: 'hint' });
  const label = x => x.label;
  const pick = x => { selectionEpoch++; cur = x ? x.id : ''; inp.value = x ? label(x) : ''; box.hidden = true; inp.setAttribute('aria-expanded', 'false'); sub.textContent = x?.sub || ''; onPick?.(x || null); };
  const show = () => { const q = norm(inp.value); if (inp.value.length < minChars) { box.hidden = true; return; }
    const r = items().filter(x => !q || norm(label(x)).includes(q) || (x.search&&norm(x.search).includes(q))).slice(0, 20);
    box.replaceChildren(...(blank ? [h('div', { class: 'muted', onclick: () => pick(null) }, blank)] : []), ...r.map(x => h('div', { role: 'option', dataset: { id: x.id }, onclick: () => pick(x) }, label(x), x.sub ? h('span', { class: 'muted' }, '  ' + x.sub) : null)));
    box.hidden = !box.childElementCount; inp.setAttribute('aria-expanded', String(!box.hidden)); };
  const showTyped = debounce(epoch => { if (epoch===selectionEpoch) show(); }, 100);
  inp.addEventListener('input', () => { cur=''; inp.setAttribute('aria-expanded','false');box.hidden=true;showTyped(++selectionEpoch); }); inp.addEventListener('focus', show);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const f = box.querySelector('[data-id]'); if (f && !box.hidden) { e.preventDefault(); f.click(); } } if (e.key === 'Escape') box.hidden = true; });
  document.addEventListener('click', e => { if (!el.contains(e.target)) box.hidden = true; });
  const el = h('div', { class: 'rel' }, inp, box, sub);
  const set = id2 => { const x = items().find(y => y.id === id2); pick(x || null); };
  if (value) set(value);
  return { el, input: inp, value: () => cur, set, hint: t => { sub.textContent = t || ''; } };
}

// وسم تأثير العملية (مخزون/رصيد/صندوق) بأيقونة
export function effect(text, icon = 'info') { return h('div', { class: 'effect' }, iconEl(icon), h('span', {}, text)); }

// آخر سعر لكل (نوع، صنف، وحدة[، طرف]) — محلي فقط ولا يخرج من الجهاز
const LP = 'lastprice:';
export function rememberPrice(kind, pid, uid, price, party = '') { try { if (price > 0) localStorage.setItem(LP + [kind, pid, uid, party].join('|'), String(price)); } catch { /* التخزين غير متاح */ } }
export function lastPrice(kind, pid, uid, party = '') { try { const v = localStorage.getItem(LP + [kind, pid, uid, party].join('|')) ?? (party ? localStorage.getItem(LP + [kind, pid, uid, ''].join('|')) : null); return v == null ? null : Number(v); } catch { return null; } }
