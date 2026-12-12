// محرر بنود المبيعات/المشتريات المشترك + الدفعات
import { h, num, money, fmt, today, toast, errText } from './util.js';
import { cat, baseUnit, stockOf, adjustStock, partyName } from './data.js';
import { productPicker, field, sel, modal } from './ui.js';
import { numInput, hint, lastPrice, rememberPrice } from './fields.js';
import * as SY from './sync.js';
import { rpc } from './api.js';

export function lineEditor({ kind, whGetter, canOverride, dateGetter, partyGetter, onEditProduct, onNewProduct }) {
  const lines = []; const tbody = h('tbody'); const totalEl = h('b', { id: 'doc-total', class: 'num' }, '0'); const onchange = [];
  const total = () => lines.reduce((a, l) => a + num(l.qty) * num(l.price) - num(l.discount), 0);
  const convText = l => { const u = cat.unitById[l.unit_id]; const b = baseUnit(l.product_id); if (!u || !b || u.is_base) return ''; return `${fmt(num(l.qty), 3)} ${u.unit_name} = ${fmt(num(l.qty) * u.conversion_to_base, 3)} ${b.unit_name}`; };
  const priceHint = l => { const lp = lastPrice(kind, l.product_id, l.unit_id, partyGetter?.() || ''); if (lp == null) return ''; return h('button', { type: 'button', class: 'lastp', title: 'استخدم آخر سعر', onclick: () => { l.price = String(lp); redraw(); } }, 'آخر سعر: ' + money(lp)); };
  const redraw = () => {
    tbody.replaceChildren(...lines.map((l, i) => {
      const units = cat.unitsOf[l.product_id] || []; const u = cat.unitById[l.unit_id]; const bq = num(l.qty) * (u?.conversion_to_base || 1);
      const avail = stockOf(l.product_id, whGetter()); const low = kind === 'sale' && bq > avail;
      return h('tr', { dataset: { line: i } },
        h('td', {}, cat.byId[l.product_id]?.name, h('div', { class: 'muted', style: 'font-size:12px' }, kind === 'sale' ? `متاح: ${fmt(avail, 3)} ${baseUnit(l.product_id)?.unit_name || ''}` : ''), low ? h('div', { class: 'warn', style: 'font-size:12px' }, '⚠ أكبر من المتاح محلياً (الخادم يقرر)') : null,
          l.batches?.length ? h('div', { class: 'badge' }, 'دفعة يدوية') : null),
        h('td', {}, sel(units.map(x => [x.id, x.unit_name]), l.unit_id, { class: 'f-unit', onchange: e => { l.unit_id = e.target.value; const nu = cat.unitById[l.unit_id]; if (kind === 'sale' && nu?.default_sale_price != null) l.price = nu.default_sale_price; l.batches = null; redraw(); upd(); } })),
        h('td', {}, numInput({ kind: 'qty', value: l.qty, attrs: { class: 'f-qty', 'aria-label': 'الكمية' } }), h('div', { class: 'u-hint l-conv' }, convText(l))),
        h('td', {}, numInput({ kind: 'money', value: l.price, attrs: { class: 'f-price', 'aria-label': 'السعر' } }), priceHint(l)),
        h('td', {}, numInput({ kind: 'money', value: l.discount, attrs: { class: 'f-disc', 'aria-label': 'الخصم' } })),
        kind === 'purchase' ? h('td', {}, h('input', { class: 'f-barcode', placeholder: 'باركود (اختياري)', value: l.barcode || '', oninput: e => { l.barcode = e.target.value; } })) : null,
        h('td', { class: 'num l-total' }, money(num(l.qty) * num(l.price) - num(l.discount))),
        h('td', {}, onEditProduct ? h('button', { type: 'button', class: 'btn sm sec', title: 'تعديل بيانات الصنف', 'aria-label': 'تعديل الصنف', onclick: () => onEditProduct(cat.byId[l.product_id]) }, 'تعديل') : null, ' ', kind === 'sale' && canOverride ? h('button', { type: 'button', class: 'btn sm sec', onclick: () => chooseBatches(l) }, 'اختيار الدفعة') : null, ' ', h('button', { type: 'button', class: 'btn sm bad', onclick: () => { lines.splice(i, 1); redraw(); upd(); } }, '✕')));
    }));
    upd();
  };
  const upd = () => { totalEl.textContent = money(total()); tbody.querySelectorAll('tr').forEach((tr, i) => { const l = lines[i]; if (l) tr.querySelector('.l-total').textContent = money(num(l.qty) * num(l.price) - num(l.discount)); }); onchange.forEach(f => f()); };
  const add = (p, unit) => {
    const u = unit || baseUnit(p.id); if (!u) return toast('الصنف بلا وحدات: أضف وحدة أولاً من «الأصناف»', 'error');
    const ex = lines.find(l => l.product_id === p.id && l.unit_id === u.id && !l.batches); if (ex) { ex.qty = num(ex.qty) + 1; return redraw(); }
    lines.push({ product_id: p.id, unit_id: u.id, qty: 1, price: kind === 'sale' ? (u.default_sale_price ?? '') : '', discount: 0 }); redraw();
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
  const el = h('div', {}, h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['الصنف', 'الوحدة', 'الكمية', 'السعر', 'خصم', kind === 'purchase' ? 'باركود' : null, 'الإجمالي', ''].filter(x => x !== null).map(t => h('th', {}, t)))), tbody)));
  return { el, add, lines, total, redraw, picker: () => productPicker(add, { onNew: onNewProduct ? q => onNewProduct(q, add) : null }), totalEl, onchange: f => onchange.push(f),
    remember: () => lines.forEach(l => rememberPrice(kind, l.product_id, l.unit_id, num(l.price), partyGetter?.() || '')),
    payload: () => lines.filter(l => num(l.qty) > 0).map(l => ({ product_id: l.product_id, unit_id: l.unit_id, qty: num(l.qty), price: num(l.price), discount: num(l.discount), ...(l.batches?.length ? { batches: l.batches, override_reason: l.reason } : {}), ...(l.barcode ? { barcode: l.barcode.trim() } : {}) })) };
}

export function paymentRows(totalGetter) {
  const rows = []; const box = h('div', { id: 'pay-rows' });
  const draw = () => box.replaceChildren(...rows.map((r, i) => h('div', { class: 'row', dataset: { pay: i } }, field('الصندوق', sel(cat.cash.map(c => [c.id, c.name + ' (' + c.account_type + ')']), r.cash, { class: 'p-cash', onchange: e => { r.cash = e.target.value; } })),
    field('المبلغ', numInput({ kind: 'money', value: r.amount, attrs: { class: 'p-amt', 'aria-label': 'المبلغ' }, onValue: (_, i) => { r.amount = i.value; } })), h('button', { type: 'button', class: 'btn sm bad fix', onclick: () => { rows.splice(i, 1); draw(); } }, '✕'))));
  const add = amt => { rows.push({ cash: cat.cash[0]?.id, amount: amt ?? '' }); draw(); };
  const el = h('div', {}, box, h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn sm sec', id: 'add-pay', onclick: () => add() }, '+ دفعة'), h('button', { type: 'button', class: 'btn sm sec', id: 'pay-full', onclick: () => { rows.length = 0; add(Number(totalGetter().toFixed(6))); } }, 'دفع كامل نقداً')));
  return { el, payload: () => rows.filter(r => num(r.amount) > 0).map(r => ({ cash_account_id: r.cash, amount: num(r.amount) })), total: () => rows.reduce((a, r) => a + num(r.amount), 0), reset: () => { rows.length = 0; draw(); } };
}

export async function afterSubmit(op, okMsg) {
  if (op.status === 'processed') toast(`${okMsg} — رقم ${op.result?.doc_no || ''}`, 'ok');
  else if (op.status === 'conflict' || op.status === 'rejected') toast('رُفضت العملية: ' + errText({ message: op.error || '' }) + ' — راجع «المزامنة»', 'error');
  else toast('حُفظت محلياً وستُرسل عند عودة الاتصال', 'info');
}
