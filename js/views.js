import { h, num, money, fmt, today, monthStart, toast, errText, uuid, norm } from './util.js';
import { cat, baseUnit, stockOf, adjustStock, partyName, can } from './data.js';
import { top, field, sel, tabs, modal, confirmBox, productPicker, dataTable, kpi } from './ui.js';
import { lineEditor, paymentRows, afterSubmit } from './docs.js';
import * as SY from './sync.js';
import * as D from './idb.js';
import { rpc } from './api.js';
import { toXlsx, toCsv, download, printPage } from './export.js';
import { importCard } from './importer.js';

const B = () => SY.state.business;
const rerender = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const whOpts = () => cat.warehouses.map(w => [w.id, w.name]);
const partyOpts = (types, blank) => [...(blank ? [['', blank]] : []), ...cat.parties.filter(p => types.includes(p.party_type)).map(p => [p.id, p.name])];
const defaultWh = () => (cat.warehouses.find(w => w.is_default) || cat.warehouses[0])?.id;
const dateInput = (v = today(), id = 'doc-date') => h('input', { type: 'date', id, value: v });

async function submitDoc(type, payload, label, okMsg, btn) {
  if (btn) btn.disabled = true;
  try { const op = await SY.submit(type, payload, label); await afterSubmit(op, okMsg); return op; } finally { if (btn) btn.disabled = false; }
}
function guardOnline(fn) { return async (...a) => { try { return await fn(...a); } catch (e) { toast(e.offline ? 'هذه الشاشة تحتاج اتصالاً بالإنترنت' : errText(e), 'error'); } }; }

// ---------------- المبيعات ----------------
async function sales(ctx) {
  const wh = h('select', { id: 'wh' }, whOpts().map(([v, t]) => h('option', { value: v }, t))); wh.value = defaultWh();
  const date = dateInput(); const cust = sel(partyOpts(['customer', 'both'], 'زبون نقدي (بدون اسم)'), '', { id: 'customer' });
  const ed = lineEditor({ kind: 'sale', whGetter: () => wh.value, canOverride: can(ctx.perms, 'inventory.batch_override'), dateGetter: () => date.value });
  const pay = paymentRows(() => ed.total());
  const notes = h('input', { id: 'notes', placeholder: 'ملاحظات' });
  const save = h('button', { class: 'btn', id: 'save-sale', onclick: async () => {
    const items = ed.payload(); if (!items.length) return toast('أضف صنفاً واحداً على الأقل', 'error');
    const payments = pay.payload(); if (!cust.value && pay.total() + 1e-9 < ed.total()) return toast('البيع لزبون نقدي يجب أن يُدفع كاملاً', 'error');
    const payload = { date: date.value, warehouse_id: wh.value, customer_id: cust.value || null, items, payments, notes: notes.value };
    const op = await submitDoc('sale', payload, 'بيع ' + money(ed.total()), 'تم حفظ فاتورة البيع', save);
    if (op.status !== 'conflict' && op.status !== 'rejected') { for (const i of items) await adjustStock(i.product_id, wh.value, -i.qty * (cat.unitById[i.unit_id]?.conversion_to_base || 1)); ed.lines.length = 0; ed.redraw(); pay.reset(); notes.value = ''; if (op.status === 'processed' && op.result?.id) showInvoice(op.result.id, 'sale'); }
  } }, 'حفظ الفاتورة');
  const recent = h('div', {}); loadDocs(recent, 'sale');
  return h('div', {}, top('فاتورة بيع جديدة'), h('div', { class: 'card' }, h('div', { class: 'row' }, field('الزبون', cust), field('المستودع', wh), field('التاريخ', date)), h('div', { style: 'margin:10px 0' }, ed.picker()), ed.el,
    h('p', {}, 'الإجمالي: ', ed.totalEl), h('h4', {}, 'الدفعات المستلمة (اختياري للزبون المعروف)'), pay.el, field('ملاحظات', notes), h('div', { style: 'margin-top:10px' }, save)),
    h('div', { class: 'card' }, h('h3', {}, 'آخر الفواتير'), recent));
}
async function loadDocs(box, kind) {
  try { const rows = await rpc('list_documents', { p_business: B(), p_kind: kind, p_from: '2000-01-01', p_to: '2999-12-31', p_limit: 15 });
    box.replaceChildren(dataTable([['الرقم', r => r.doc_no], ['التاريخ', r => r.date], ['الطرف', r => r.party || 'نقدي'], ['الإجمالي', r => money(r.total), 'num'], ['المتبقي', r => money(r.outstanding), 'num'], ['', r => h('button', { class: 'btn sm sec', onclick: () => showInvoice(r.id, kind) }, 'عرض/طباعة')]], rows, { empty: 'لا توجد فواتير' }));
  } catch (e) { box.replaceChildren(h('p', { class: 'muted' }, e.offline ? 'القوائم تحتاج اتصالاً' : errText(e))); }
}
const showInvoice = guardOnline(async (id, kind) => {
  const inv = await rpc('get_invoice', { p_business: B(), p_kind: kind, p_id: id });
  const m = modal(h('div', { id: 'invoice' }, h('h3', {}, (kind === 'sale' ? 'فاتورة بيع ' : 'فاتورة شراء ') + inv.doc_no), h('p', {}, `التاريخ: ${inv.date} — ${kind === 'sale' ? 'الزبون' : 'المورد'}: ${inv.party || 'نقدي'}`),
    dataTable([['الصنف', r => r.name], ['الوحدة', r => r.unit], ['الكمية', r => fmt(r.qty, 3), 'num'], ['السعر', r => money(r.price), 'num'], ['خصم', r => money(r.discount), 'num'], ['الإجمالي', r => money(r.total), 'num']], inv.items),
    h('p', {}, h('b', {}, 'الإجمالي: ' + money(inv.total)), ' — المتبقي: ' + money(inv.outstanding)),
    h('details', { class: 'noprint' }, h('summary', { id: 'return-toggle' }, 'تسجيل مرتجع'), h('p', { class: 'muted' }, kind === 'sale' ? 'يعود الصنف لنفس الدفعات التي خرج منها وبنفس تكلفتها، ويُخفَّض رصيد الزبون.' : 'يخرج من الدفعة الأصلية فقط (إن كانت كميتها ما زالت موجودة).'),
      dataTable([['الصنف', r => r.name], ['الكمية', r => fmt(r.qty, 3), 'num'], ['كمية المرتجع', r => h('input', { class: 'ret-qty num', type: 'number', min: '0', step: 'any', max: r.qty, dataset: { line: r.line_id } })]], inv.items),
      h('button', { class: 'btn bad', id: 'save-return', onclick: async ev => {
        const its = [...m.el.querySelectorAll('.ret-qty')].filter(i => num(i.value) > 0).map(i => ({ [kind === 'sale' ? 'sales_invoice_item_id' : 'purchase_invoice_item_id']: i.dataset.line, qty: num(i.value) }));
        if (!its.length) return toast('اكتب كمية المرتجع', 'error'); if (!(await confirmBox('تأكيد المرتجع؟ لا يمكن حذفه لاحقاً.'))) return;
        const op = await submitDoc(kind === 'sale' ? 'sales_return' : 'purchase_return', { [kind === 'sale' ? 'sales_invoice_id' : 'purchase_invoice_id']: inv.id, date: today(), items: its }, 'مرتجع', 'تم تسجيل المرتجع', ev.target); if (op.status === 'processed') m.close(); } }, 'اعتماد المرتجع')),
    h('div', { class: 'row noprint' }, h('button', { class: 'btn', onclick: printPage }, 'طباعة / PDF'), h('button', { class: 'btn sec', onclick: () => m.close() }, 'إغلاق'))));
});

// ---------------- المشتريات ----------------
async function purchases(ctx) {
  const wh = h('select', { id: 'wh' }, whOpts().map(([v, t]) => h('option', { value: v }, t))); wh.value = defaultWh();
  const date = dateInput(); const sup = sel(partyOpts(['supplier', 'both']), '', { id: 'supplier' }); const invno = h('input', { id: 'invno', placeholder: 'رقم فاتورة المورد (اختياري)' });
  const ed = lineEditor({ kind: 'purchase', whGetter: () => wh.value, dateGetter: () => date.value }); const pay = paymentRows(() => ed.total());
  const save = h('button', { class: 'btn', id: 'save-purchase', onclick: async () => {
    const items = ed.payload(); if (!items.length) return toast('أضف صنفاً', 'error'); if (!sup.value) return toast('اختر المورد', 'error');
    if (items.some(i => i.price <= 0)) return toast('اكتب سعر الشراء لكل بند', 'error');
    const op = await submitDoc('purchase', { date: date.value, warehouse_id: wh.value, supplier_id: sup.value, invoice_no: invno.value, items, payments: pay.payload() }, 'شراء ' + money(ed.total()), 'تم حفظ فاتورة الشراء', save);
    if (op.status !== 'conflict' && op.status !== 'rejected') { for (const i of items) await adjustStock(i.product_id, wh.value, i.qty * (cat.unitById[i.unit_id]?.conversion_to_base || 1)); ed.lines.length = 0; ed.redraw(); pay.reset(); invno.value = ''; }
  } }, 'حفظ فاتورة الشراء');
  const recent = h('div', {}); loadDocs(recent, 'purchase');
  return h('div', {}, top('فاتورة شراء جديدة'), h('div', { class: 'card' }, h('div', { class: 'row' }, field('المورد', sup), field('المستودع', wh), field('التاريخ', date), field('رقم فاتورة المورد', invno)), h('div', { style: 'margin:10px 0' }, ed.picker()), ed.el,
    h('p', {}, 'الإجمالي: ', ed.totalEl), h('h4', {}, 'دفعات مدفوعة للمورد الآن (اختياري)'), pay.el, h('div', { style: 'margin-top:10px' }, save)),
    h('div', { class: 'card' }, h('h3', {}, 'آخر فواتير الشراء'), recent));
}

// ---------------- الأصناف والجهات ----------------
async function items(ctx) {
  const canEdit = can(ctx.perms, 'catalog.manage');
  return tabs([['products', 'الأصناف'], ['parties', 'الزبائن والموردون'], ['accounts', 'الصناديق والبنوك'], ['more', 'مستودعات وتصنيفات']], 'products', async t => {
    if (t === 'products') return productsTab(canEdit);
    if (t === 'parties') return partiesTab(canEdit);
    if (t === 'accounts') return accountsTab(can(ctx.perms, 'finance.manage'));
    return moreTab(canEdit, can(ctx.perms, 'finance.manage'));
  });
}
function productsTab(canEdit) {
  const q = h('input', { id: 'plist-q', placeholder: 'بحث في الأصناف' }); const box = h('div');
  const draw = () => { const n = norm(q.value); const rows = cat.products.filter(p => !n || norm(p.name).includes(n) || norm(p.sku || '').includes(n) || cat.barcodes.some(b => b.product_id === p.id && b.barcode.includes(q.value.trim())));
    box.replaceChildren(dataTable([['الصنف', r => r.name], ['الوحدات', r => (cat.unitsOf[r.id] || []).map(u => u.unit_name + (u.is_base ? '' : ' ×' + fmt(u.conversion_to_base, 3))).join(' ، ')], ['الباركود', r => cat.barcodes.filter(b => b.product_id === r.id).map(b => b.barcode).join(' ، '), 'num'], ['', r => canEdit ? h('button', { class: 'btn sm sec', onclick: () => productForm(r) }, 'تعديل') : null]], rows)); };
  q.addEventListener('input', draw); draw();
  return h('div', {}, h('div', { class: 'row' }, q, canEdit ? h('button', { class: 'btn fix', id: 'new-product', onclick: () => productForm() }, '+ صنف جديد') : null), box);
}
function productForm(p) {
  const isNew = !p; p = p || { id: uuid(), name: '', sku: '', reorder_level_base: 0, allow_fractional: true };
  const units = (cat.unitsOf[p.id] || []).map(u => ({ ...u, barcodes: cat.barcodes.filter(b => b.product_unit_id === u.id).map(b => b.barcode) }));
  if (!units.length) units.push({ id: uuid(), unit_name: '', conversion_to_base: 1, is_base: true, default_sale_price: '', level_no: 1, barcodes: [] , _new: true});
  const name = h('input', { id: 'p-name', value: p.name, required: true }), sku = h('input', { id: 'p-sku', value: p.sku || '' }), rl = h('input', { id: 'p-reorder', type: 'number', step: 'any', value: p.reorder_level_base || 0 });
  const frac = h('input', { type: 'checkbox', id: 'p-frac', checked: p.allow_fractional !== false });
  const ubox = h('div'); const draw = () => ubox.replaceChildren(...units.map((u, i) => h('div', { class: 'row card', dataset: { unit: i } }, field(u.is_base ? 'الوحدة الأساسية (الأصغر)' : 'وحدة أكبر', h('input', { class: 'u-name', value: u.unit_name, oninput: e => { u.unit_name = e.target.value; } })),
    field('تساوي كم وحدة أساسية', h('input', { class: 'u-conv num', type: 'number', min: '0', step: 'any', value: u.conversion_to_base, disabled: u.is_base, oninput: e => { u.conversion_to_base = e.target.value; } })),
    field('سعر البيع', h('input', { class: 'u-price num', type: 'number', min: '0', step: 'any', value: u.default_sale_price ?? '', oninput: e => { u.default_sale_price = e.target.value; } })),
    field('باركود (نص، يمكن عدة أكواد بفاصلة)', h('input', { class: 'u-bc num', value: u.barcodes.join(','), oninput: e => { u.barcodes = e.target.value.split(/[,،\s]+/).filter(Boolean); } })),
    u.is_base ? null : h('button', { type: 'button', class: 'btn sm bad fix', onclick: () => { units.splice(i, 1); draw(); } }, '✕'))));
  draw();
  const m = modal(h('div', {}, h('h3', {}, isNew ? 'صنف جديد' : 'تعديل صنف'), field('اسم الصنف', name), h('div', { class: 'row' }, field('الرمز (SKU)', sku), field('حد إعادة الطلب (وحدة أساسية)', rl)), h('label', {}, frac, ' يقبل كسوراً في الوحدة الأساسية'),
    h('h4', {}, 'الوحدات'), ubox, h('button', { type: 'button', class: 'btn sm sec', id: 'add-unit', onclick: () => { units.push({ id: uuid(), unit_name: '', conversion_to_base: '', is_base: false, default_sale_price: '', level_no: units.length + 1, barcodes: [], _new: true }); draw(); } }, '+ وحدة أكبر (كرتونة…)'),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn', id: 'save-product', onclick: async ev => {
      if (!name.value.trim()) return toast('اكتب اسم الصنف', 'error');
      for (const u of units) { if (!u.unit_name.trim()) return toast('اسم الوحدة مطلوب', 'error'); if (!u.is_base && !(num(u.conversion_to_base) > 1)) return toast('الوحدة الأكبر يجب أن تساوي أكثر من وحدة أساسية', 'error'); }
      ev.target.disabled = true; const base = (cat.byId?.[p.id]?.updated_at) || null;
      await SY.enqueue('upsert', { table: 'products', row: { id: p.id, name: name.value.trim(), sku: sku.value.trim() || null, reorder_level_base: num(rl.value), allow_fractional: frac.checked, ...(base ? { base_updated_at: base } : {}) } }, 'صنف ' + name.value);
      for (const [i, u] of units.entries()) {
        await SY.enqueue('upsert', { table: 'product_units', row: { id: u.id, product_id: p.id, unit_name: u.unit_name.trim(), level_no: i + 1, conversion_to_base: u.is_base ? 1 : num(u.conversion_to_base), is_base: !!u.is_base, default_sale_price: u.default_sale_price === '' || u.default_sale_price == null ? null : num(u.default_sale_price) } }, 'وحدة ' + u.unit_name);
        const have = cat.barcodes.filter(b => b.product_unit_id === u.id).map(b => b.barcode);
        for (const bc of u.barcodes.filter(b => !have.includes(b))) await SY.enqueue('upsert', { table: 'product_barcodes', row: { id: uuid(), product_id: p.id, product_unit_id: u.id, barcode: String(bc).trim() } }, 'باركود ' + bc);
      }
      m.close(); toast('حُفظ الصنف (يُرسل للخادم الآن أو عند الاتصال)', 'ok'); await SY.flush(); rerender();
    } }, 'حفظ'), h('button', { class: 'btn sec', onclick: () => m.close() }, 'إلغاء'))));
}
function simpleList(title, rows, cols, addLabel, form, canEdit, idp) {
  return h('div', {}, canEdit ? h('button', { class: 'btn', id: idp + '-new', onclick: () => form() }, addLabel) : null, dataTable(cols, rows));
}
function entityForm(table, title, fields, base = {}, after) {
  const row = { id: uuid(), ...base }; const inputs = fields.map(f => { const i = f.type === 'select' ? sel(f.options, row[f.k] ?? f.def, { id: 'e-' + f.k }) : h('input', { id: 'e-' + f.k, type: f.type || 'text', step: 'any', value: row[f.k] ?? f.def ?? '' }); return [f, i]; });
  const m = modal(h('div', {}, h('h3', {}, title), inputs.map(([f, i]) => field(f.label, i)), h('div', { class: 'row' }, h('button', { class: 'btn', id: 'entity-save', onclick: async () => {
    const r = { ...row }; for (const [f, i] of inputs) { r[f.k] = f.type === 'number' ? num(i.value) : (i.value === '' ? null : i.value); if (f.req && !i.value) return toast(f.label + ' مطلوب', 'error'); }
    await SY.enqueue('upsert', { table, row: r }, title + ' ' + (r.name || '')); m.close(); await SY.flush(); rerender(); } }, 'حفظ'), h('button', { class: 'btn sec', onclick: () => m.close() }, 'إلغاء'))));
}
function partiesTab(canEdit) {
  const types = { customer: 'زبون', supplier: 'مورد', both: 'زبون ومورد' };
  const form = r => entityForm('parties', 'جهة', [{ k: 'name', label: 'الاسم', req: true }, { k: 'party_type', label: 'النوع', type: 'select', options: Object.entries(types), def: 'customer' }, { k: 'phone', label: 'الهاتف' }, { k: 'address', label: 'العنوان' }], r || {});
  return simpleList('', cat.parties, [['الاسم', r => r.name], ['النوع', r => types[r.party_type]], ['الهاتف', r => r.phone || '', 'num'], ['', r => canEdit ? h('button', { class: 'btn sm sec', onclick: () => form(r) }, 'تعديل') : null]], '+ جهة جديدة', form, canEdit, 'party');
}
function accountsTab(canEdit) {
  const types = { cash: 'نقدي', bank: 'بنك', wallet: 'محفظة', other: 'أخرى' };
  const form = r => entityForm('cash_accounts', 'حساب', [{ k: 'name', label: 'الاسم', req: true }, { k: 'account_type', label: 'النوع', type: 'select', options: Object.entries(types), def: 'cash' }, { k: 'currency_code', label: 'العملة', def: 'ILS' }], r || {});
  return simpleList('', cat.cash, [['الاسم', r => r.name], ['النوع', r => types[r.account_type]], ['', r => canEdit ? h('button', { class: 'btn sm sec', onclick: () => form(r) }, 'تعديل') : null]], '+ صندوق/بنك/محفظة', form, canEdit, 'acct');
}
function moreTab(canEdit, canFin) {
  const wf = r => entityForm('warehouses', 'مستودع', [{ k: 'code', label: 'الرمز', req: true }, { k: 'name', label: 'الاسم', req: true }], r || {});
  const cf = r => entityForm('expense_categories', 'تصنيف مصروف', [{ k: 'name', label: 'الاسم', req: true }, { k: 'is_landed_cost', label: 'يُضاف لتكلفة البضاعة (مواصلات)', type: 'select', options: [['false', 'لا'], ['true', 'نعم']], def: 'false' }], r || {});
  return h('div', {}, h('h3', {}, 'المستودعات'), simpleList('', cat.warehouses, [['الرمز', r => r.code], ['الاسم', r => r.name]], '+ مستودع', wf, canEdit, 'wh'),
    h('h3', {}, 'تصنيفات المصاريف'), simpleList('', cat.expcats, [['الاسم', r => r.name], ['تكلفة بضاعة', r => r.is_landed_cost ? 'نعم' : '']], '+ تصنيف', cf, canFin, 'ec'));
}

// ---------------- المخزون والجرد ----------------
async function inventory(ctx) {
  const canAdj = can(ctx.perms, 'inventory.adjust'); const canCost = can(ctx.perms, 'reports.view_cost');
  return tabs([['stock', 'الأرصدة'], ['count', 'جرد'], ['damage', 'تالف/فاقد']], 'stock', async t => {
    if (t === 'stock') return stockTab(canCost);
    if (!canAdj) return h('p', { class: 'muted' }, 'ليست لديك صلاحية الجرد والتالف');
    return t === 'count' ? countTab() : damageTab();
  });
}
function stockTab(canCost) {
  const wh = sel([['', 'كل المستودعات'], ...whOpts()], '', { id: 'stock-wh' }); const box = h('div');
  const draw = async () => {
    let costs = {}; if (canCost && navigator.onLine) { try { (await rpc('report_stock', { p_business: B(), p_warehouse: wh.value || null })).forEach(r => costs[r.product_id] = r); } catch {} }
    const rows = cat.products.map(p => ({ p, qty: cat.warehouses.filter(w => !wh.value || w.id === wh.value).reduce((a, w) => a + stockOf(p.id, w.id), 0) }));
    box.replaceChildren(dataTable([['الصنف', r => r.p.name], ['الرصيد (وحدة أساسية)', r => fmt(r.qty, 3), 'num'], ['بالوحدات', r => unitsText(r.p.id, r.qty)], ...(canCost ? [['القيمة', r => costs[r.p.id] ? money(costs[r.p.id].value) : '—', 'num']] : [])], rows));
  };
  wh.addEventListener('change', draw); draw(); return h('div', {}, field('المستودع', wh), box);
}
function unitsText(pid, q) { let left = q; const us = [...(cat.unitsOf[pid] || [])].sort((a, b) => b.conversion_to_base - a.conversion_to_base); const out = []; for (const u of us) { const n = Math.floor(left / u.conversion_to_base + 1e-9); if (n > 0 && u.conversion_to_base > 1) { out.push(`${n} ${u.unit_name}`); left -= n * u.conversion_to_base; } } if (left > 1e-9 || !out.length) out.push(`${fmt(left, 3)} ${baseUnit(pid)?.unit_name || ''}`); return out.join(' + '); }
function countTab() {
  const wh = h('select', { id: 'wh' }, whOpts().map(([v, t]) => h('option', { value: v }, t))); const type = sel([['periodic', 'جرد دوري'], ['opening', 'جرد افتتاحي']], 'periodic', { id: 'count-type' }); const date = dateInput();
  const lines = []; const tbody = h('tbody');
  const draw = () => tbody.replaceChildren(...lines.map((l, i) => { const sys = stockOf(l.product_id, wh.value);
    return h('tr', { dataset: { line: i } }, h('td', {}, cat.byId[l.product_id].name), h('td', {}, sel((cat.unitsOf[l.product_id] || []).map(u => [u.id, u.unit_name]), l.unit_id, { class: 'c-unit', onchange: e => { l.unit_id = e.target.value; } })),
      h('td', {}, h('input', { class: 'c-qty num', type: 'number', min: '0', step: 'any', value: l.qty, oninput: e => { l.qty = e.target.value; } })), h('td', { class: 'num' }, fmt(sys, 3)),
      type.value === 'opening' ? h('td', {}, h('input', { class: 'c-cost num', type: 'number', min: '0', step: 'any', placeholder: 'تكلفة الوحدة الأساسية', value: l.cost, oninput: e => { l.cost = e.target.value; } })) :
        h('td', {}, sel([['adjust_stock', 'نقص حقيقي (خسارة)'], ['unitemized_sales', 'مبيعات غير مفصلة'], ['informational', 'للعلم فقط']], l.disp, { class: 'c-disp', onchange: e => { l.disp = e.target.value; } })), h('td', {}, h('button', { class: 'btn sm bad', onclick: () => { lines.splice(i, 1); draw(); } }, '✕'))); }));
  type.addEventListener('change', draw);
  const add = (p, u) => { const un = u || baseUnit(p.id); if (!un) return toast('الصنف بلا وحدات', 'error'); lines.push({ product_id: p.id, unit_id: un.id, qty: '', cost: '', disp: 'adjust_stock' }); draw(); };
  const save = h('button', { class: 'btn', id: 'save-count', onclick: async () => {
    if (!lines.length) return toast('أضف أصنافاً', 'error'); if (lines.some(l => l.qty === '')) return toast('اكتب الكمية المعدودة لكل صنف (صفر إن لم يوجد)', 'error');
    if (!(await confirmBox('اعتماد الجرد يسجّل الفروق في المخزون والحسابات ولا يمكن حذفه. متابعة؟'))) return;
    const payload = { date: date.value, warehouse_id: wh.value, type: type.value, items: lines.map(l => ({ product_id: l.product_id, unit_id: l.unit_id, qty: num(l.qty), disposition: l.disp, ...(type.value === 'opening' ? { unit_cost_base: num(l.cost) } : {}) })) };
    const op = await submitDoc('stock_count', payload, 'جرد', 'تم اعتماد الجرد', save); if (op.status === 'processed') { lines.length = 0; draw(); }
  } }, 'اعتماد الجرد');
  return h('div', { class: 'card' }, h('div', { class: 'row' }, field('النوع', type), field('المستودع', wh), field('التاريخ', date)), h('div', { style: 'margin:10px 0' }, productPicker(add)), h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['الصنف', 'الوحدة', 'المعدود', 'رصيد النظام (أساسي)', 'التصنيف / التكلفة', ''].map(t => h('th', {}, t)))), tbody)), h('div', { style: 'margin-top:10px' }, save));
}
function damageTab() {
  const wh = h('select', { id: 'wh' }, whOpts().map(([v, t]) => h('option', { value: v }, t))); let prod = null; const info = h('p', { id: 'dmg-prod', class: 'muted' }, 'اختر الصنف'); const unit = h('select', { id: 'dmg-unit' });
  const qty = h('input', { id: 'dmg-qty', type: 'number', min: '0', step: 'any' }), reason = h('input', { id: 'dmg-reason', placeholder: 'السبب (مطلوب)' }), type = sel([['damage', 'تالف'], ['expiry', 'منتهي الصلاحية'], ['breakage', 'كسر'], ['theft', 'سرقة'], ['loss', 'فقد'], ['other', 'أخرى']], 'damage', { id: 'dmg-type' }), date = dateInput();
  const pick = (p, u) => { prod = p; info.textContent = p.name; unit.replaceChildren(...(cat.unitsOf[p.id] || []).map(x => h('option', { value: x.id, selected: u ? x.id === u.id : x.is_base }, x.unit_name))); };
  const save = h('button', { class: 'btn', id: 'save-damage', onclick: async () => {
    if (!prod || !(num(qty.value) > 0)) return toast('اختر الصنف والكمية', 'error'); if (reason.value.trim().length < 3) return toast('اكتب السبب', 'error');
    const op = await submitDoc('damage', { date: date.value, warehouse_id: wh.value, product_id: prod.id, unit_id: unit.value, qty: num(qty.value), event_type: type.value, reason: reason.value.trim() }, 'تالف', 'تم تسجيل التالف', save); if (op.status === 'processed') { qty.value = ''; reason.value = ''; }
  } }, 'تسجيل');
  return h('div', { class: 'card' }, productPicker(pick), info, h('div', { class: 'row' }, field('المستودع', wh), field('الوحدة', unit), field('الكمية', qty), field('النوع', type), field('التاريخ', date)), field('السبب', reason), h('div', { style: 'margin-top:10px' }, save));
}

// ---------------- المال ----------------
async function finance(ctx) {
  return tabs([['receive', 'قبض من زبون'], ['pay', 'دفع لمورد'], ['expense', 'مصروف'], ['transfer', 'تحويل'], ['unitemized', 'مبيعات غير مفصلة'], ['workers', 'العمال'], ['owners', 'الملاك'], ['discount', 'خصم مورد'], ['opening', 'أرصدة افتتاحية']], 'receive', async t => ({
    receive: () => paymentForm('customer'), pay: () => paymentForm('supplier'), expense: expenseForm, transfer: transferForm, unitemized: unitemizedForm, workers: workersForm, owners: ownersForm, discount: discountForm, opening: openingForm }[t])());
}
async function paymentForm(ledger) {
  const party = sel(partyOpts(ledger === 'customer' ? ['customer', 'both'] : ['supplier', 'both'], 'اختر…'), '', { id: 'pay-party' }); const cash = sel(cat.cash.map(c => [c.id, c.name]), '', { id: 'pay-cash' }); const amt = h('input', { id: 'pay-amount', type: 'number', min: '0', step: 'any' }); const date = dateInput(); const box = h('div'); let open = []; const alloc = {};
  const auto = h('input', { type: 'checkbox', id: 'pay-auto', checked: true });
  party.addEventListener('change', async () => { box.replaceChildren(); open = []; save.disabled = true; if (!party.value) { save.disabled = false; return; } try { open = await rpc('open_invoices', { p_business: B(), p_party: party.value, p_ledger: ledger });
    box.replaceChildren(h('h4', {}, 'الفواتير المفتوحة'), dataTable([['الرقم', r => r.doc_no], ['التاريخ', r => r.date], ['المتبقي', r => money(r.outstanding), 'num']], open, { empty: 'لا توجد فواتير مفتوحة — سيُسجَّل المبلغ رصيداً غير موزع' })); } catch (e) { box.replaceChildren(h('p', { class: 'muted' }, 'الفواتير المفتوحة تحتاج اتصالاً — يمكنك تسجيل الدفعة غير موزعة')); } finally { save.disabled = false; } });
  const save = h('button', { class: 'btn', id: 'save-payment', onclick: async () => {
    const a = num(amt.value); if (!party.value || !(a > 0)) return toast('اختر الطرف وأدخل المبلغ', 'error'); let left = a; const allocations = [];
    if (auto.checked) for (const inv of open) { if (left <= 0) break; const x = Math.min(left, Number(inv.outstanding)); allocations.push({ [ledger === 'customer' ? 'sales_invoice_id' : 'purchase_invoice_id']: inv.id, amount: Number(x.toFixed(6)) }); left -= x; }
    const op = await submitDoc('payment', { date: date.value, party_id: party.value, cash_account_id: cash.value, amount: a, direction: ledger === 'customer' ? 'in' : 'out', ledger, allocations }, ledger === 'customer' ? 'قبض' : 'دفع', left > 0.000001 ? `تم الحفظ (غير موزع: ${money(left)} رصيد للطرف)` : 'تم الحفظ', save);
    if (op.status === 'processed') { amt.value = ''; party.dispatchEvent(new Event('change')); }
  } }, 'حفظ');
  return h('div', { class: 'card' }, h('div', { class: 'row' }, field('الطرف', party), field('الصندوق', cash), field('المبلغ', amt), field('التاريخ', date)), h('label', {}, auto, ' وزّع تلقائياً على الأقدم فالأحدث (والباقي رصيد غير موزع)'), box, h('div', { style: 'margin-top:10px' }, save));
}
function expenseForm() {
  const c = sel(cat.expcats.map(x => [x.id, x.name + (x.is_landed_cost ? ' (يُضاف للتكلفة)' : '')]), '', { id: 'exp-cat' }); const cash = sel(cat.cash.map(x => [x.id, x.name]), '', { id: 'exp-cash' }); const amt = h('input', { id: 'exp-amount', type: 'number', min: '0', step: 'any' }); const date = dateInput(); const notes = h('input', { id: 'exp-notes' });
  const save = h('button', { class: 'btn', id: 'save-expense', onclick: async () => { if (!(num(amt.value) > 0)) return toast('المبلغ مطلوب', 'error');
    const op = await submitDoc('expense', { date: date.value, category_id: c.value, cash_account_id: cash.value, amount: num(amt.value), notes: notes.value }, 'مصروف', 'تم تسجيل المصروف', save); if (op.status === 'processed') amt.value = ''; } }, 'حفظ');
  return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'مصروف «مواصلات» مبلغ فعلي يُوزَّع على قيمة مشتريات نفس اليوم بنسبة قيمة كل بند، ولا يظهر في فواتير الموردين. يُوزَّع على كل وحدات الدفعة: حصة الوحدات المتبقية تُضاف لتكلفة المخزون، وحصة الوحدات المباعة تُسجَّل «تسوية تكلفة» بتاريخ المصروف دون تعديل فواتير البيع القديمة.'), h('div', { class: 'row' }, field('التصنيف', c), field('الصندوق', cash), field('المبلغ', amt), field('التاريخ', date)), field('ملاحظات', notes), h('div', { style: 'margin-top:10px' }, save));
}
function transferForm() {
  const o = cat.cash.map(x => [x.id, x.name]); const f = sel(o, '', { id: 'tr-from' }), t = sel(o, o[1]?.[0] || '', { id: 'tr-to' }); const amt = h('input', { id: 'tr-amount', type: 'number', min: '0', step: 'any' }), fee = h('input', { id: 'tr-fee', type: 'number', min: '0', step: 'any', value: 0 }); const date = dateInput();
  const save = h('button', { class: 'btn', id: 'save-transfer', onclick: async () => { if (f.value === t.value) return toast('اختر حسابين مختلفين', 'error'); if (!(num(amt.value) > 0)) return toast('المبلغ مطلوب', 'error');
    const op = await submitDoc('transfer', { date: date.value, from_account_id: f.value, to_account_id: t.value, amount: num(amt.value), fee: num(fee.value) }, 'تحويل', 'تم التحويل', save); if (op.status === 'processed') amt.value = ''; } }, 'تحويل');
  return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'العمولة تُخصم من الحساب المحوِّل وتُسجَّل مصروفاً.'), h('div', { class: 'row' }, field('من', f), field('إلى', t), field('المبلغ', amt), field('العمولة', fee), field('التاريخ', date)), h('div', { style: 'margin-top:10px' }, save));
}
function unitemizedForm() {
  const cash = sel(cat.cash.map(x => [x.id, x.name]), '', { id: 'un-cash' }); const amt = h('input', { id: 'un-amount', type: 'number', min: '0', step: 'any' }); const date = dateInput(); const desc = h('input', { id: 'un-desc' });
  const save = h('button', { class: 'btn', id: 'save-unitemized', onclick: async () => { if (!(num(amt.value) > 0)) return toast('المبلغ مطلوب', 'error'); const op = await submitDoc('unitemized_sale', { date: date.value, cash_account_id: cash.value, amount: num(amt.value), description: desc.value }, 'مبيعات غير مفصلة', 'تم التسجيل', save); if (op.status === 'processed') amt.value = ''; } }, 'حفظ');
  return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'مبلغ مقبوض دون تفصيل أصناف: يدخل الصندوق ويبقى معلّقاً حتى تُصنَّف تكلفته من الجرد (خيار «مبيعات غير مفصلة»).'), h('div', { class: 'row' }, field('الصندوق', cash), field('المبلغ', amt), field('التاريخ', date)), field('وصف', desc), h('div', { style: 'margin-top:10px' }, save));
}
async function simpleTx(type, kind, entities, typeOpts, needCash) {
  const e = sel(entities, '', { id: 'tx-entity' }), t = sel(typeOpts, '', { id: 'tx-type' }), cash = sel(cat.cash.map(x => [x.id, x.name]), '', { id: 'tx-cash' }), amt = h('input', { id: 'tx-amount', type: 'number', min: '0', step: 'any' }), date = dateInput();
  const save = h('button', { class: 'btn', id: 'save-tx', onclick: async () => { if (!(num(amt.value) > 0)) return toast('المبلغ مطلوب', 'error'); const op = await submitDoc(type, { date: date.value, [kind]: e.value, type: t.value, amount: num(amt.value), cash_account_id: cash.value }, 'حركة', 'تم التسجيل', save); if (op.status === 'processed') amt.value = ''; } }, 'حفظ');
  return h('div', { class: 'card' }, h('div', { class: 'row' }, field('الشخص', e), field('النوع', t), field('الصندوق', cash), field('المبلغ', amt), field('التاريخ', date)), h('div', { style: 'margin-top:10px' }, save));
}
async function workersForm() {
  const emps = (await D.all('employees').catch(() => []));
  let list = []; try { list = (await rpc('report_workers_owners', { p_business: B(), p_from: '2000-01-01', p_to: '2999-12-31' })).employees; } catch {}
  const add = h('button', { class: 'btn sec', id: 'new-employee', onclick: () => entityForm('employees', 'عامل', [{ k: 'name', label: 'الاسم', req: true }, { k: 'monthly_salary', label: 'الراتب الشهري', type: 'number', def: 0 }], {}) }, '+ عامل');
  return h('div', {}, add, list.length ? await simpleTx('employee_tx', 'employee_id', list.map(x => [x.employee_id, x.name]), [['wage_accrual', 'استحقاق أجر'], ['cash_advance', 'سلفة'], ['payment', 'دفعة']]) : h('p', { class: 'muted' }, 'أضف عاملاً أولاً (يتطلب اتصالاً لقراءة القائمة)'));
}
async function ownersForm() {
  let list = []; try { list = (await rpc('report_workers_owners', { p_business: B(), p_from: '2000-01-01', p_to: '2999-12-31' })).owners; } catch {}
  const add = h('button', { class: 'btn sec', id: 'new-owner', onclick: () => entityForm('owners', 'مالك', [{ k: 'name', label: 'الاسم', req: true }, { k: 'ownership_ratio', label: 'نسبة الملكية (0–1)', type: 'number', def: 1 }], {}) }, '+ مالك');
  return h('div', {}, add, list.length ? await simpleTx('owner_tx', 'owner_id', list.map(x => [x.owner_id, x.name]), [['capital_contribution', 'إيداع رأس مال'], ['personal_withdrawal', 'سحب شخصي']]) : h('p', { class: 'muted' }, 'أضف مالكاً أولاً'));
}
function discountForm() {
  const s = sel(partyOpts(['supplier', 'both']), '', { id: 'ds-sup' }), amt = h('input', { id: 'ds-amount', type: 'number', min: '0', step: 'any' }), date = dateInput();
  const save = h('button', { class: 'btn', id: 'save-discount', onclick: async () => { const op = await submitDoc('supplier_discount', { date: date.value, supplier_id: s.value, amount: num(amt.value) }, 'خصم مورد', 'تم تسجيل الخصم', save); if (op.status === 'processed') amt.value = ''; } }, 'حفظ');
  return h('div', { class: 'card' }, h('div', { class: 'row' }, field('المورد', s), field('المبلغ', amt), field('التاريخ', date)), h('div', { style: 'margin-top:10px' }, save));
}
function openingForm() {
  const kind = sel([['party', 'زبون/مورد'], ['cash', 'صندوق/بنك'], ['employee', 'عامل']], 'party', { id: 'op-kind' }); const ent = h('select', { id: 'op-entity' }); const dir = sel([['party_owes_business', 'الطرف مدين لنا'], ['business_owes_party', 'نحن مدينون للطرف']], '', { id: 'op-dir' }); const amt = h('input', { id: 'op-amount', type: 'number', min: '0', step: 'any' }), date = dateInput();
  const fill = () => { const list = kind.value === 'party' ? cat.parties.map(p => [p.id, p.name]) : kind.value === 'cash' ? cat.cash.map(c => [c.id, c.name]) : []; ent.replaceChildren(...list.map(([v, t]) => h('option', { value: v }, t))); dir.parentElement && (dir.parentElement.hidden = kind.value !== 'party'); }; kind.addEventListener('change', fill);
  const save = h('button', { class: 'btn', id: 'save-opening', onclick: async () => { const op = await submitDoc('opening_balance', { kind: kind.value, entity_id: ent.value, amount: num(amt.value), direction: dir.value, date: date.value }, 'رصيد افتتاحي', 'تم تسجيل الرصيد الافتتاحي', save); if (op.status === 'processed') amt.value = ''; } }, 'حفظ');
  const w = h('div', { class: 'card' }, h('p', { class: 'muted' }, 'يُسجَّل مرة واحدة لكل طرف/صندوق. الجرد الافتتاحي للبضاعة من تبويب «المخزون والجرد».'), h('div', { class: 'row' }, field('النوع', kind), field('الجهة', ent), field('الاتجاه', dir), field('المبلغ', amt), field('التاريخ', date)), h('div', { style: 'margin-top:10px' }, save)); fill(); return w;
}

// ---------------- التقارير ----------------
const REPORTS = [['summary', 'الملخص وصافي الربح'], ['compare', 'مقارنة فترتين'], ['profit', 'ربح الأصناف'], ['stock', 'قيمة المخزون'], ['debts', 'الديون'], ['statement', 'كشف حساب'], ['cash', 'حركة الصناديق'], ['expenses', 'المصاريف'], ['counts', 'الجرد والتالف'], ['people', 'العمال والملاك'], ['item', 'حركة صنف'], ['integrity', 'فحص السلامة']];
async function reports(ctx) {
  return tabs(REPORTS, 'summary', async k => reportTab(k));
}
function reportTab(k) {
  const from = h('input', { type: 'date', id: 'r-from', value: monthStart() }), to = h('input', { type: 'date', id: 'r-to', value: today() }); const out = h('div', { id: 'report-out' }); let rows = [];
  const extra = h('div'); let party, prod, f2, t2;
  if (k === 'statement') { party = sel(partyOpts(['customer', 'supplier', 'both']), '', { id: 'r-party' }); extra.append(field('الطرف', party)); }
  if (k === 'item') { prod = sel(cat.products.map(p => [p.id, p.name]), '', { id: 'r-prod' }); extra.append(field('الصنف', prod)); }
  if (k === 'compare') { f2 = h('input', { type: 'date', id: 'r-from2' }); t2 = h('input', { type: 'date', id: 'r-to2' }); extra.append(h('div', { class: 'row' }, field('من (الثانية)', f2), field('إلى (الثانية)', t2))); }
  const SUM = [['net_sales', 'صافي المبيعات'], ['cogs', 'تكلفة البضاعة المباعة (FIFO + تسويات المواصلات)'], ['gross_profit', 'مجمل الربح'], ['damage_and_count_loss', 'تالف وفروق جرد'], ['operating_expenses', 'مصاريف تشغيلية'], ['salaries', 'رواتب'], ['transfer_fees', 'عمولات تحويل'], ['supplier_discounts', 'خصومات موردين'], ['supplier_return_difference', 'فروق مرتجعات الموردين'], ['net_profit', 'صافي الربح'], ['purchases', 'المشتريات'], ['unitemized_pending_amount', 'مبيعات غير مفصلة معلّقة'], ['unitemized_cost_from_count', 'تكلفتها من الجرد'], ['unitemized_estimated_profit', 'ربحها التقديري (غير داخل في صافي الربح)'], ['stock_value_now', 'قيمة المخزون الآن'], ['receivables', 'ديون الزبائن'], ['payables', 'ديون الموردين'], ['cash_total', 'إجمالي الصناديق']];
  const run = guardOnline(async () => {
    const A = { p_business: B() }; const per = { ...A, p_from: from.value, p_to: to.value }; out.replaceChildren(h('p', { class: 'muted' }, 'جارٍ الحساب من قاعدة البيانات…'));
    const tbl = (cols, data) => { rows = [cols.map(c => c[0]), ...data.map(r => cols.map(c => { const v = c[1](r); return typeof v === 'string' || typeof v === 'number' ? v : ''; }))]; return dataTable(cols.map(c => [c[0], r => { const v = c[1](r); return typeof v === 'number' ? fmt(v, 3) : v; }, typeof c[1]({}) === 'number' ? 'num' : '']), data); };
    let el;
    if (k === 'summary') { const r = await rpc('report_summary', per); rows = [['البند', 'القيمة'], ...SUM.map(([a, b]) => [b, Number(r[a])])]; el = h('div', {}, h('div', { class: 'grid g4' }, kpi('صافي المبيعات', money(r.net_sales)), kpi('مجمل الربح', money(r.gross_profit), 'pos'), kpi('صافي الربح', money(r.net_profit), r.net_profit >= 0 ? 'pos' : 'neg'), kpi('قيمة المخزون', money(r.stock_value_now))), dataTable([['البند', x => x[1]], ['القيمة', x => money(r[x[0]]), 'num']], SUM)); }
    else if (k === 'compare') { const r = await rpc('report_period_comparison', { ...A, p_f1: from.value, p_t1: to.value, p_f2: f2.value || from.value, p_t2: t2.value || to.value }); rows = [['البند', 'الفترة 1', 'الفترة 2', 'الفرق'], ...SUM.map(([a, b]) => [b, Number(r.period1[a]), Number(r.period2[a]), Number(r.period1[a]) - Number(r.period2[a])])]; el = dataTable([['البند', x => x[1]], ['الفترة 1', x => money(r.period1[x[0]]), 'num'], ['الفترة 2', x => money(r.period2[x[0]]), 'num'], ['الفرق', x => money(r.period1[x[0]] - r.period2[x[0]]), 'num']], SUM); }
    else if (k === 'profit') el = tbl([['الصنف', r => r.name], ['الكمية', r => Number(r.qty_base)], ['المبيعات', r => Number(r.sales)], ['التكلفة', r => Number(r.cogs)], ['الربح', r => Number(r.profit)], ['الهامش', r => r.margin == null ? '' : (r.margin * 100).toFixed(1) + '%']], await rpc('report_profit_by_product', per));
    else if (k === 'stock') el = tbl([['الصنف', r => r.name], ['الكمية', r => Number(r.qty_base)], ['القيمة', r => Number(r.value)], ['متوسط التكلفة', r => r.avg_unit_cost == null ? '' : Number(r.avg_unit_cost)], ['تحت حد الطلب', r => r.below_reorder ? 'نعم' : '']], await rpc('report_stock', { ...A, p_warehouse: null }));
    else if (k === 'debts') el = tbl([['الطرف', r => r.name], ['النوع', r => r.type], ['الرصيد (موجب = مدين لنا)', r => Number(r.balance)]], await rpc('report_debts', A));
    else if (k === 'statement') { if (!party.value) return toast('اختر الطرف', 'error'); const r = await rpc('report_party_statement', { ...per, p_party: party.value }); el = h('div', {}, h('p', {}, h('b', {}, `الرصيد الافتتاحي: ${money(r.opening_balance)} — الرصيد الختامي: ${money(r.closing_balance)}`)), h('p', { class: 'muted' }, r.note), tbl([['التاريخ', x => x.date], ['البيان', x => x.memo], ['مدين', x => Number(x.debit)], ['دائن', x => Number(x.credit)], ['الرصيد', x => Number(x.balance)]], r.rows)); }
    else if (k === 'cash') el = tbl([['الحساب', r => r.name], ['افتتاحي', r => Number(r.opening)], ['داخل', r => Number(r.in)], ['خارج', r => Number(r.out)], ['ختامي', r => Number(r.closing)]], await rpc('report_cash_movement', per));
    else if (k === 'expenses') el = tbl([['التصنيف', r => r.category], ['الإجمالي', r => Number(r.total)], ['يضاف للتكلفة', r => r.landed ? 'نعم' : '']], await rpc('report_expenses', per));
    else if (k === 'counts') { const r = await rpc('report_counts_damage', per); el = h('div', {}, h('h4', {}, 'الجرد'), tbl([['الرقم', x => x.count_no], ['التاريخ', x => x.date], ['الصنف', x => x.product], ['النظام', x => Number(x.system)], ['المعدود', x => Number(x.counted)], ['الفرق', x => Number(x.diff)], ['التصنيف', x => x.disposition], ['التكلفة', x => Number(x.cost)]], r.counts), h('h4', {}, 'التالف'), tbl([['التاريخ', x => x.date], ['الصنف', x => x.product], ['الكمية', x => Number(x.qty)], ['السبب', x => x.reason], ['التكلفة', x => Number(x.cost)]], r.damage)); }
    else if (k === 'people') { const r = await rpc('report_workers_owners', per); el = h('div', {}, h('h4', {}, 'العمال'), tbl([['العامل', x => x.name], ['مستحق له', x => Number(x.due_to_employee)], ['استحقاق الفترة', x => Number(x.period_accrued)], ['مدفوع الفترة', x => Number(x.period_paid)]], r.employees), h('h4', {}, 'الملاك'), tbl([['المالك', x => x.name], ['إيداعات', x => Number(x.contributions)], ['سحوبات', x => Number(x.withdrawals)]], r.owners)); }
    else if (k === 'item') { const r = await rpc('report_item_movement', { ...per, p_product: prod.value }); el = h('div', {}, h('p', {}, 'الرصيد الافتتاحي: ' + fmt(r.opening_qty, 3)), tbl([['التاريخ', x => x.date], ['النوع', x => x.type], ['الكمية', x => Number(x.qty)], ['التكلفة', x => Number(x.cost)]], r.rows)); }
    else if (k === 'integrity') { const r = await rpc('report_integrity_check', A); rows = [['الفحص', 'القيمة'], ...Object.entries(r).map(([a, b]) => [a, String(b)])]; el = h('div', {}, h('p', { class: r.ok ? 'ok' : 'bad', id: 'integrity-result' }, r.ok ? '✔ سليم: ميزان المراجعة متوازن والمخزون في الدفتر يساوي المخزون في الحركات ولا دفعة سالبة' : '⚠ يوجد خلل — راجع القيم'), dataTable([['الفحص', x => x[0]], ['القيمة', x => x[1], 'num']], Object.entries(r))); }
    out.replaceChildren(el);
  });
  const ex = h('div', { class: 'row noprint' }, h('button', { class: 'btn sm sec', id: 'exp-xlsx', onclick: () => rows.length ? download(`تقرير-${k}.xlsx`, toXlsx(rows, k)) : toast('شغّل التقرير أولاً', 'error') }, 'Excel'), h('button', { class: 'btn sm sec', id: 'exp-csv', onclick: () => rows.length ? download(`تقرير-${k}.csv`, toCsv(rows)) : toast('شغّل التقرير أولاً', 'error') }, 'CSV'), h('button', { class: 'btn sm sec', id: 'exp-pdf', onclick: printPage }, 'PDF / طباعة'));
  if (k === 'summary' || k === 'compare') setTimeout(run, 0);
  return h('div', { class: 'card' }, h('div', { class: 'row' }, ['stock', 'debts', 'integrity'].includes(k) ? null : [field('من', from), field('إلى', to)], extra, h('button', { class: 'btn fix', id: 'run-report', onclick: run }, 'عرض'), ), ex, out);
}

// ---------------- لوحة التحكم / المزامنة / الإعدادات ----------------
async function dashboard(ctx) {
  const box = h('div', { class: 'grid g4', id: 'kpis' });
  if (can(ctx.perms, 'reports.view_cost') && navigator.onLine) { try { const r = await rpc('report_summary', { p_business: B(), p_from: monthStart(), p_to: today() });
    box.append(kpi('مبيعات الشهر', money(r.net_sales)), kpi('ربح الشهر', money(r.net_profit), r.net_profit >= 0 ? 'pos' : 'neg'), kpi('قيمة المخزون', money(r.stock_value_now)), kpi('ديون الزبائن', money(r.receivables)), kpi('ديون الموردين', money(r.payables)), kpi('الصناديق', money(r.cash_total))); } catch (e) { box.append(h('p', { class: 'muted' }, errText(e))); } }
  else box.append(h('p', { class: 'muted' }, 'اختر من القائمة. (المؤشرات المالية تتطلب صلاحية واتصالاً)'));
  const low = cat.products.filter(p => cat.warehouses.reduce((a, w) => a + stockOf(p.id, w.id), 0) <= (p.reorder_level_base || 0) && p.reorder_level_base > 0);
  return h('div', {}, top('لوحة التحكم'), box, low.length ? h('div', { class: 'card' }, h('h3', {}, 'أصناف تحت حد إعادة الطلب'), dataTable([['الصنف', r => r.name]], low)) : null);
}
async function syncView() {
  const box = h('div'); const draw = async () => { const ops = await SY.list(); const c = await SY.counts();
    box.replaceChildren(h('div', { class: 'row' }, h('div', { class: 'kpi' }, h('b', {}, c.pending), h('span', {}, 'معلّقة')), h('div', { class: 'kpi' }, h('b', {}, c.failed), h('span', {}, 'فاشلة')), h('div', { class: 'kpi' }, h('b', {}, c.processed), h('span', {}, 'تمت')), h('button', { class: 'btn fix', id: 'sync-now', onclick: async () => { await SY.flush(); draw(); } }, 'مزامنة الآن')),
      SY.state.lastError ? h('p', { class: 'warn' }, 'آخر خطأ: ' + SY.state.lastError) : null,
      dataTable([['الوقت', o => new Date(o.created_at).toLocaleString('ar')], ['العملية', o => o.label || o.type], ['الحالة', o => h('span', { class: 'badge ' + o.status, dataset: { status: o.status } }, { pending: 'معلّقة', sending: 'قيد الإرسال', processed: 'تمت', conflict: 'تعارض', rejected: 'مرفوضة', discarded: 'ملغاة' }[o.status] || o.status)], ['التفاصيل', o => o.status === 'processed' ? (o.result?.doc_no || '') : errText({ message: o.error || '' })],
        ['', o => (o.status === 'conflict' || o.status === 'rejected') ? h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: async () => { await SY.retry(o); draw(); } }, 'إعادة المحاولة'), h('button', { class: 'btn sm bad', onclick: async () => { if (await confirmBox('تجاهل هذه العملية نهائياً؟ لن تُسجَّل في النظام.')) { await SY.discard(o); draw(); } } }, 'تجاهل')) : null]], ops, { empty: 'لا توجد عمليات' })); };
  window.addEventListener('syncstate', draw, { once: true }); await draw(); return h('div', {}, top('المزامنة وسجل العمليات'), h('div', { class: 'card' }, box));
}
async function settings(ctx) {
  const { doLogout } = await import('./app.js'); const canU = can(ctx.perms, 'users.manage'); let members = []; if (canU && navigator.onLine) { try { members = await rpc('list_members', { p_business: B() }); } catch {} }
  const email = h('input', { id: 'm-email', type: 'email' }), role = sel([['cashier', 'بائع'], ['manager', 'مدير']], 'cashier', { id: 'm-role' });
  return h('div', {}, top('الإعدادات'), canU ? h('div', { class: 'card' }, h('h3', {}, 'المستخدمون'), dataTable([['البريد', m => m.email], ['الدور', m => m.roles.join('، ')], ['نشط', m => m.active ? 'نعم' : 'لا']], members),
    h('div', { class: 'row' }, field('بريد مستخدم مسجّل في النظام', email), field('الدور', role), h('button', { class: 'btn fix', id: 'add-member', onclick: guardOnline(async () => { await rpc('add_member', { p_business: B(), p_email: email.value, p_role_code: role.value }); toast('أُضيف المستخدم', 'ok'); rerender(); }) }, 'إضافة'))) : null,
    (can(ctx.perms, 'catalog.manage') && can(ctx.perms, 'finance.manage') && can(ctx.perms, 'inventory.adjust')) ? importCard(B) : null,
    h('div', { class: 'card' }, h('p', {}, 'الجهاز: ' + (SY.state.device || '—')), h('button', { class: 'btn bad', id: 'logout', onclick: async () => { const c = await SY.counts(); if (c.pending && !(await confirmBox(`توجد ${c.pending} عملية لم تُرسل بعد؛ الخروج قد يفقدها إن مُسحت بيانات الجهاز. متابعة؟`))) return; doLogout(); } }, 'تسجيل الخروج')));
}
export const views = { dashboard, sales, purchases, items, inventory, finance, reports, sync: syncView, settings };
