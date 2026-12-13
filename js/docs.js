// محرر بنود المبيعات/المشتريات المشترك + الدفعات
import { h, num, money, fmt, today, toast, errText } from './util.js';
import { cat, baseUnit, stockOf, adjustStock, partyName } from './data.js';
import { iconEl } from './icons.js';
import { productPicker, field, sel, modal } from './ui.js';
import { numInput, hint, lastPrice, rememberPrice } from './fields.js';
import * as SY from './sync.js';
import { rpc } from './api.js';

export function lineEditor({ kind, whGetter, canOverride, dateGetter, partyGetter, onEditProduct, onNewProduct, onAdded }) {
  const lines = []; let manual = null; const tbody = h('tbody'); const totalEl = h('b', { id: 'doc-total', class: 'num' }, '0'); const onchange = [];
  const gross = () => lines.reduce((a, l) => a + (l.product_id ? num(l.qty) * num(l.price) - num(l.discount) : 0), 0);
  const total = () => (manual != null && manual >= 0 && manual < gross() ? manual : gross());   // سعر يدوي للفاتورة (أقل من المجموع) = خصم موزَّع على البنود
  const fill = (l, p, u) => { l.product_id = p.id; l.unit_id = u.id; l.qty = l.qty || 1; l.price = kind === 'sale' ? (u.default_sale_price ?? '') : ''; l.discount = 0; l.batches = null; onAdded?.(p, u); redraw(); return l; };
  const convText = l => { const u = cat.unitById[l.unit_id]; const b = baseUnit(l.product_id); if (!u || !b || u.is_base) return ''; return `${fmt(num(l.qty), 3)} ${u.unit_name} = ${fmt(num(l.qty) * u.conversion_to_base, 3)} ${b.unit_name}`; };
  const priceHint = l => { const lp = lastPrice(kind, l.product_id, l.unit_id, partyGetter?.() || ''); if (lp == null) return ''; return h('button', { type: 'button', class: 'lastp', title: 'استخدم آخر سعر', onclick: () => { l.price = String(lp); redraw(); } }, 'آخر سعر: ' + money(lp)); };
  const redraw = () => {
    tbody.replaceChildren(...lines.map((l, i) => {
      if (!l.product_id) return h('tr', { dataset: { line: i }, class: 'blank' }, h('td', { colspan: 8, class: 'blank-cell', dataset: { label: 'الصنف' } }, productPicker((p, u) => { const un = u || baseUnit(p.id); if (!un) return toast('الصنف بلا وحدات: أضف وحدة أولاً من «الأصناف»', 'error'); fill(l, p, un); }, { id: 'line-q-' + i, compact: true, placeholder: 'اسم الصنف — ابحث أو امسح الباركود', onNew: onNewProduct ? q => onNewProduct(q, (np) => { const un = baseUnit(np.id); if (un) fill(l, np, un); }) : null }), h('button', { type: 'button', class: 'btn sm bad line-del', title: 'حذف البند', 'aria-label': 'حذف البند', onclick: () => { lines.splice(i, 1); redraw(); upd(); } }, iconEl('x'))));
      const units = cat.unitsOf[l.product_id] || []; const u = cat.unitById[l.unit_id]; const bq = num(l.qty) * (u?.conversion_to_base || 1);
      const avail = stockOf(l.product_id, whGetter()); const low = kind === 'sale' && bq > avail;
      const lab = t => ({ dataset: { label: t } });
      return h('tr', { dataset: { line: i } },
        h('td', lab('الصنف'), cat.byId[l.product_id]?.name, kind === 'sale' ? h('div', { class: 'stock-pill' + (avail <= 0 ? ' zero' : '') }, `المتوفر ${fmt(avail, 3)} ${baseUnit(l.product_id)?.unit_name || ''}`) : null, low ? h('div', { class: 'warn', style: 'font-size:12px' }, '⚠ أكبر من المتاح محلياً (الخادم يقرر)') : null,
          l.batches?.length ? h('div', { class: 'badge' }, 'دفعة يدوية') : null),
        h('td', lab('الوحدة'), sel(units.map(x => [x.id, x.unit_name]), l.unit_id, { class: 'f-unit', onchange: e => { l.unit_id = e.target.value; const nu = cat.unitById[l.unit_id]; if (kind === 'sale' && nu?.default_sale_price != null) l.price = nu.default_sale_price; l.batches = null; redraw(); upd(); } })),
        h('td', lab('الكمية'), numInput({ kind: 'qty', value: l.qty, attrs: { class: 'f-qty', 'aria-label': 'الكمية' } }), h('div', { class: 'u-hint l-conv' }, convText(l))),
        h('td', lab('السعر'), numInput({ kind: 'money', value: l.price, attrs: { class: 'f-price', 'aria-label': 'السعر' } }), priceHint(l)),
        h('td', lab('الخصم'), numInput({ kind: 'money', value: l.discount, attrs: { class: 'f-disc', 'aria-label': 'الخصم' } })),
        h('td', lab('الباركود'), kind === 'purchase' ? h('input', { class: 'f-barcode', placeholder: 'تلقائي إن تُرك فارغاً', 'aria-label': 'الباركود', value: l.barcode || cat.barcodes.find(b => b.product_unit_id === l.unit_id)?.barcode || '', oninput: e => { l.barcode = e.target.value; } }) : h('span', { class: 'num u-hint l-bc' }, cat.barcodes.find(b => b.product_unit_id === l.unit_id)?.barcode || 'يُنشأ عند الإضافة')),
        h('td', { class: 'num l-total', dataset: { label: 'الإجمالي' } }, money(num(l.qty) * num(l.price) - num(l.discount))),
        h('td', { class: 'l-act', dataset: { label: '' } }, h('button', { type: 'button', class: 'btn sm bad line-del', title: 'حذف البند', 'aria-label': 'حذف البند', onclick: () => { lines.splice(i, 1); redraw(); upd(); } }, iconEl('x')), onEditProduct ? h('button', { type: 'button', class: 'btn sm sec', title: 'تعديل بيانات الصنف', 'aria-label': 'تعديل الصنف', onclick: () => onEditProduct(cat.byId[l.product_id]) }, 'تعديل') : null, ' ', kind === 'sale' && canOverride ? h('button', { type: 'button', class: 'btn sm sec', onclick: () => chooseBatches(l) }, 'اختيار الدفعة') : null));
    }));
    upd();
  };
  const upd = () => { totalEl.textContent = money(total()); tbody.querySelectorAll('tr').forEach((tr, i) => { const l = lines[i]; const lt = tr.querySelector('.l-total'); if (l && lt) lt.textContent = money(num(l.qty) * num(l.price) - num(l.discount)); }); onchange.forEach(f => f()); };
  const add = (p, unit) => {
    const u = unit || baseUnit(p.id); if (!u) return toast('الصنف بلا وحدات: أضف وحدة أولاً من «الأصناف»', 'error');
    const blank = lines.find(l => !l.product_id); if (blank) return fill(blank, p, u);
    onAdded?.(p, u);
    const ex = lines.find(l => l.product_id === p.id && l.unit_id === u.id && !l.batches); if (ex) { ex.qty = num(ex.qty) + 1; redraw(); return ex; }
    const nl = { product_id: p.id, unit_id: u.id, qty: 1, price: kind === 'sale' ? (u.default_sale_price ?? '') : '', discount: 0 }; lines.push(nl); redraw(); return nl;
  };
  async function chooseBatches(l) {
    let batches; try { batches = await rpc('list_batches', { p_business: SY.state.business, p_product: l.product_id, p_warehouse: whGetter(), p_date: dateGetter() }); } catch (e) { return toast(e.offline ? 'اختيار الدفعة يدوياً يحتاج اتصالاً' : errText(e), 'error'); }
    const u = cat.unitById[l.unit_id]; const need = num(l.qty) * u.conversion_to_base; const ins = {};
    const reason = h('input', { id: 'override-reason', placeholder: 'سبب الاختيار اليدوي (مطلوب)' });
    const info = h('p', { class: 'muted' }, `المطلوب بالوحدة الأساسية: ${fmt(need, 3)} — الترتيب الافتراضي (FIFO) من الأقدم`);
    const rows = batches.map(b => { const i = h('input', { type: 'number', min: '0', step: 'any', class: 'num b-qty', dataset: { batch: b.batch_id }, max: b.remaining }); ins[b.batch_id] = i; return h('tr', {}, h('td', {}, b.code || b.date), h('td', { class: 'num' }, fmt(b.remaining, 3)), h('td', { class: 'num' }, money(b.unit_cost)), h('td', {}, i)); });
    const m = modal(h('div', {}, h('h3', {}, 'اختيار الدفعة يدوياً'), info, h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['الدفعة', 'المتبقي', 'تكلفة الوحدة', 'الكمية'].map(t => h('th', {}, t)))), h('tbody', {}, rows))), field('السبب', reason),
      h('div', { class: 'row' }, h('button', { class: 'btn', id: 'batch-ok', onclick: () => {
        const chosen = batches.map(b => ({ batch_id: b.batch_id, qty_base: num(ins[b.batch_id].value) })).filter(x => x.qty_base > 0);
        const sum = chosen.reduce((a, x) => a + x.qty_base, 0);
        if (Math.abs(sum - need) > 1e-6) return toast(`مجموع الدفعات (${fmt(sum, 3)}) يجب أن يساوي ${fmt(need, 3)}`, 'error');
        if (reason.value.trim().length < 3) return toast('اكتب سبب الاختيار', 'error');
        l.batches = chosen; l.reason = reason.value.trim(); m.close(); redraw();
      } }, 'اعتماد'), h('button', { class: 'btn sec', onclick: () => m.close() }, 'إلغاء'))));
  }
  tbody.addEventListener('input', e => { const tr = e.target.closest('tr'); const l = tr && lines[Number(tr.dataset.line)]; if (!l) return; const c = e.target.classList;
    if (c.contains('f-qty')) { l.qty = e.target.value; l.batches = null; const cv = tr.querySelector('.l-conv'); if (cv) cv.textContent = convText(l); }
    else if (c.contains('f-price')) l.price = e.target.value; else if (c.contains('f-disc')) l.discount = e.target.value; else return; upd(); });
  const addMore = h('button', { type: 'button', class: 'btn sec add-more', id: 'add-line', onclick: () => { if (!lines.some(l => !l.product_id)) lines.push({ product_id: null, qty: 1, price: '', discount: 0 }); redraw(); const k = lines.findIndex(l => !l.product_id); setTimeout(() => { const i = document.getElementById('line-q-' + k); if (i) { i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus(); } }, 30); } }, iconEl('plus'), 'إضافة صنف');
  const el = h('div', {}, h('div', { class: 'tw stack lines' }, h('table', {}, h('thead', {}, h('tr', {}, ['الصنف', 'الوحدة', 'الكمية', 'السعر', 'خصم', 'باركود', 'الإجمالي', ''].map(t => h('th', {}, t)))), tbody)), addMore);
  return { el, add, lines, total, redraw, picker: () => productPicker(add, { onNew: onNewProduct ? q => onNewProduct(q, add) : null }), totalEl, onchange: f => onchange.push(f),
    remember: () => lines.forEach(l => rememberPrice(kind, l.product_id, l.unit_id, num(l.price), partyGetter?.() || '')),
    setManual: v => { manual = v == null || v === '' ? null : num(v); upd(); }, gross, discountInfo: () => { const g = gross(); return manual != null && manual >= 0 && manual < g ? g - manual : 0; },
    payload: () => { const ls = lines.filter(l => l.product_id && num(l.qty) > 0); const g = ls.reduce((a, l) => a + num(l.qty) * num(l.price) - num(l.discount), 0); let d = manual != null && manual >= 0 && manual < g ? Math.round((g - manual) * 100) / 100 : 0, left = d;
      return ls.map((l, k) => { const a = num(l.qty) * num(l.price) - num(l.discount); let sh = 0; if (d > 0) { sh = k === ls.length - 1 ? left : Math.min(left, Math.round(d * a / g * 100) / 100); left = Math.round((left - sh) * 100) / 100; }
        return { product_id: l.product_id, unit_id: l.unit_id, qty: num(l.qty), price: num(l.price), discount: Math.round((num(l.discount) + sh) * 100) / 100, ...(l.batches?.length ? { batches: l.batches, override_reason: l.reason } : {}), ...(l.barcode ? { barcode: l.barcode.trim() } : {}) }; }); } };
}

export function paymentRows(totalGetter) {
  // تحكم ثلاثي: مدفوعة كاملاً | دفع جزئي | دين. الافتراضي «دين» (لا دفعات) كالسلوك السابق.
  const rows = []; let mode = 'debt'; const box = h('div', { id: 'pay-rows' }); const tools = h('div', { class: 'row pay-tools' });
  const MODES = [['full', 'مدفوعة كاملاً'], ['partial', 'دفع جزئي'], ['debt', 'دين']];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'طريقة الدفع', id: 'pay-mode' }, MODES.map(([k, t]) => h('button', { type: 'button', class: 'seg-b', dataset: { mode: k }, onclick: () => setMode(k) }, t)));
  const note = h('p', { class: 'u-hint pay-note' });
  const draw = () => {
    box.replaceChildren(...rows.map((r, i) => h('div', { class: 'row pay-row', dataset: { pay: i } }, field('الصندوق / البنك', sel(cat.cash.map(c => [c.id, c.name]), r.cash, { class: 'p-cash', onchange: e => { r.cash = e.target.value; } })),
      field('المبلغ', numInput({ kind: 'money', value: r.amount, attrs: { class: 'p-amt', 'aria-label': 'المبلغ', disabled: mode === 'full' }, onValue: (_, inp) => { r.amount = inp.value; } })),
      mode === 'partial' ? h('button', { type: 'button', class: 'btn sm bad fix', 'aria-label': 'حذف الدفعة', onclick: () => { rows.splice(i, 1); draw(); fire(); } }, iconEl('x')) : null)));
    seg.querySelectorAll('.seg-b').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    tools.hidden = mode !== 'partial';
    el.classList.toggle('mode-full', mode === 'full');
    note.textContent = mode === 'debt' ? 'لا دفعات الآن: يُسجَّل كامل المبلغ ديناً على الطرف (يتطلب جهة معروفة).' : mode === 'full' ? 'يُدفع كامل الإجمالي من القناة المختارة.' : 'أضف دفعة أو أكثر؛ الباقي يُسجَّل ديناً.';
  };
  const add = amt => { rows.push({ cash: cat.cash[0]?.id, amount: amt ?? '' }); draw(); };
  const fire = () => el.dispatchEvent(new Event('input', { bubbles: true }));
  function setMode(k) { mode = k; if (k === 'debt') rows.length = 0; else if (k === 'full') { const keep = rows[0]?.cash; rows.length = 0; add(Number(totalGetter().toFixed(6))); if (keep) rows[0].cash = keep; } else if (!rows.length) add(''); draw(); fire(); }
  const sync = () => { if (mode === 'full' && rows[0]) { rows[0].amount = Number(totalGetter().toFixed(6)); const a = box.querySelector('.p-amt'); if (a) a.value = String(rows[0].amount); } };
  tools.append(h('button', { type: 'button', class: 'btn sm sec', id: 'add-pay', onclick: () => add() }, iconEl('plus'), 'دفعة'), h('button', { type: 'button', class: 'btn sm sec', id: 'pay-full', onclick: () => setMode('full') }, 'دفع كامل نقداً'));
  const el = h('div', {}, seg, note, box, tools); draw();
  return { el, sync, setMode, mode: () => mode, payload: () => rows.filter(r => num(r.amount) > 0).map(r => ({ cash_account_id: r.cash, amount: num(r.amount) })), total: () => rows.reduce((a, r) => a + num(r.amount), 0), reset: () => { rows.length = 0; mode = 'debt'; draw(); } };
}

// شريط ملخص الفاتورة: الإجمالي | المدفوع | المتبقي (دين) بألوان دلالية
export function summaryBar() {
  const mk = (cls, label) => { const v = h('b', { class: 'num' }, '0'); return [h('div', { class: 'sb ' + cls }, h('span', {}, label), v), v]; };
  const [a, av] = mk('info', 'إجمالي الفاتورة'), [b, bv] = mk('pos', 'المدفوع'), [c, cv] = mk('warn', 'المتبقي دين');
  return { el: h('div', { class: 'sumbar', id: 'sumbar', 'aria-live': 'polite' }, a, b, c), update: (total, paid) => { av.textContent = money(total); bv.textContent = money(Math.min(paid, Math.max(total, 0))); cv.textContent = money(Math.max(total - paid, 0)); } };
}

export async function afterSubmit(op, okMsg) {
  if (op.status === 'processed') toast(`${okMsg} — رقم ${op.result?.doc_no || ''}`, 'ok');
  else if (op.status === 'conflict' || op.status === 'rejected') toast('رُفضت العملية: ' + errText({ message: op.error || '' }) + ' — راجع «المزامنة»', 'error');
  else toast('حُفظت محلياً وستُرسل عند عودة الاتصال', 'info');
}
