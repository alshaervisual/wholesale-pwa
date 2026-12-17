// إضافة باركود عبر عملية المزامنة barcode_add: التعارض يُسجَّل للمراجعة بدل رفض الحفظ، ويعمل دون اتصال
import { h, toast, errText, uuid } from './util.js';
import { cat, loadCatalog } from './data.js';
import { modal, field, sel, productPicker } from './ui.js';
import * as SY from './sync.js';
import * as D from './idb.js';

export const KIND_LABEL = { standard: 'باركود المصنع/عام', supplier: 'باركود مورد', internal: 'باركود داخلي' };

// يعيد { status: 'ok'|'exists'|'conflict'|'queued', conflictOwner? }
export async function addBarcode(unit, code, { kind = 'standard', supplier = null, note = null, source = 'manual' } = {}) {
  code = String(code || '').trim(); if (!code) return { status: 'empty' };
  const have = cat.barcodes.find(b => b.barcode === code);
  if (have && have.product_unit_id === unit.id) return { status: 'exists' };
  const id = uuid();
  const op = await SY.submit('barcode_add', { id, unit: unit.id, barcode: code, kind, supplier, note, source }, 'باركود ' + code);
  const st = op.result?.status;
  if (have && have.product_unit_id !== unit.id) return { status: 'conflict', owner: cat.byId[have.product_id]?.name || 'صنف آخر' };
  if (st === 'conflict') return { status: 'conflict', owner: cat.byId[op.result.existing_product_id]?.name || 'صنف آخر' };
  if (op.status === 'processed' || op.status === 'pending' || op.status === 'sending') {
    const row = { id, business_id: SY.state.business, product_id: unit.product_id, product_unit_id: unit.id, barcode: code, supplier_id: supplier, barcode_kind: kind, note };
    await D.put('product_barcodes', row); cat.barcodes.push(row);
    return { status: st || 'queued' };
  }
  throw new Error(op.error || 'تعذّر حفظ الباركود');
}

// ربط باركود غير معروف بصنف موجود (باركود مورد آخر لنفس المنتج دون إنشاء صنف مكرر)
export function linkBarcodeModal(code, onDone) {
  let picked = null; const info = h('div', { class: 'u-hint', id: 'lk-info' }, 'اختر الصنف الذي يخصه هذا الباركود');
  const unitSel = sel([], '', { id: 'lk-unit' }); const kind = sel([['supplier', 'باركود مورد'], ['standard', 'باركود المصنع/عام']], 'supplier', { id: 'lk-kind' });
  const sup = sel([['', '— بلا مورد —'], ...cat.parties.filter(p => p.party_type !== 'customer').map(p => [p.id, p.name])], '', { id: 'lk-sup' });
  const pick = (p, u) => { picked = p; const us = cat.unitsOf[p.id] || []; unitSel.replaceChildren(...us.map(x => h('option', { value: x.id }, x.unit_name))); unitSel.value = (u || us.find(x => x.is_base) || us[0])?.id; info.textContent = 'الصنف: ' + p.name; };
  const m = modal(h('div', {}, h('h3', {}, 'ربط الباركود بصنف موجود'), h('p', { class: 'muted' }, 'الباركود: ', h('b', { dir: 'ltr' }, code)),
    productPicker(pick, { compact: true, id: 'lk-search', placeholder: 'ابحث عن الصنف بالاسم' }), info,
    h('div', { class: 'row' }, field('الوحدة', unitSel), field('نوع الباركود', kind), field('المورد (اختياري)', sup)),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn', id: 'lk-save', onclick: async () => {
      if (!picked) return toast('اختر الصنف أولاً', 'error'); const u = cat.unitById[unitSel.value]; if (!u) return toast('اختر الوحدة', 'error');
      try { const r = await addBarcode(u, code, { kind: kind.value, supplier: sup.value || null, source: 'scan' }); m.close();
        if (r.status === 'conflict') toast(`الباركود مستعمل لـ«${r.owner}» — سُجّل في «تعارض الباركودات» للمراجعة`, 'warn'); else toast('رُبط الباركود بالصنف «' + picked.name + '»', 'ok');
        await loadCatalog(); onDone?.(picked, u); } catch (e) { toast(errText(e), 'error'); } } }, 'ربط'),
      h('button', { class: 'btn sec', onclick: () => m.close() }, 'إلغاء'))));
  return m;
}
