import {actionIssue} from './mikyal-action-feedback.js';
// إضافة باركود عبر عملية المزامنة barcode_add: التعارض يُسجَّل للمراجعة بدل رفض الحفظ، ويعمل دون اتصال
import { h, toast, errText, uuid } from './util.js';
import { cat, loadCatalog } from './data.js';
import { catalogSheet } from './mikyal-workspace-ui.js';
import { field, sel, productPicker } from './ui.js';
import { iconEl } from './icons.js';
import * as SY from './sync.js';
import * as D from './idb.js';
import { currentLanguage } from './mikyal-more.js';

export const KIND_LABEL = { standard: 'باركود المصنع/عام', supplier: 'باركود مورد', internal: 'باركود داخلي' };

// يعيد { status: 'ok'|'exists'|'conflict'|'queued', conflictOwner? }
export async function addBarcode(unit, code, { kind = 'standard', supplier = null, note = null, source = 'manual', scope } = {}) {
  code = String(code || '').trim(); if (!code) return { status: 'empty' };
  const have = cat.barcodes.find(b => b.barcode === code);
  if (have && have.product_unit_id === unit.id) return { status: 'exists' };
  const id = uuid();
  const op = await SY.submit('barcode_add', { id, unit: unit.id, barcode: code, kind, supplier, note, source }, 'باركود ' + code);
  if(scope&&!scope.active())throw Error('CATALOG_SCOPE_CHANGED');
  const st = op.result?.status;
  if (st === 'conflict') return { status: 'conflict', owner: cat.byId[op.result.existing_product_id]?.name || 'صنف آخر' };
  if(!st&&have&&have.product_unit_id!==unit.id)return {status:'conflict',owner:cat.byId[have.product_id]?.name||'صنف آخر'};
  if (op.status === 'processed' || op.status === 'pending' || op.status === 'sending') {
    const row = { id:st?op.result?.id||id:id, business_id: SY.state.business, product_id: unit.product_id, product_unit_id: unit.id, barcode: code, supplier_id: supplier, barcode_kind: kind, note };
    if(scope)await D.putScopedCatalog('product_barcodes',row,scope.business,scope.actor,scope.active);
    else await D.put('product_barcodes',row);
    if(!scope||scope.active())cat.barcodes.push(row);
    return { status: st || 'queued' };
  }
  throw new Error(op.error || 'تعذّر حفظ الباركود');
}

// ربط باركود غير معروف بصنف موجود (باركود مورد آخر لنفس المنتج دون إنشاء صنف مكرر)
export function linkBarcodeModal(code, onDone, opts={}) {
  const locale=currentLanguage(),T=(ar,en)=>locale==='en'?en:ar;
  let picked = null; const info = h('div', { class: 'u-hint', id: 'lk-info' }, T('اختر الصنف الذي يخصه هذا الباركود','Choose the product for this barcode.'));
  const unitSel = sel([], '', { id: 'lk-unit' }); const kind = sel([['supplier', T('باركود مورد','Supplier barcode')], ['standard', T('باركود المصنع/عام','Manufacturer / standard barcode')]], 'supplier', { id: 'lk-kind' });
  const sup = sel([['', T('— بلا مورد —','No supplier')], ...cat.parties.filter(p => p.party_type !== 'customer').map(p => [p.id, p.name])], '', { id: 'lk-sup' });
  const pick = (p, u) => { picked = p; const us = cat.unitsOf[p.id] || []; unitSel.replaceChildren(...us.map(x => h('option', { value: x.id }, x.unit_name))); unitSel.value = (u || us.find(x => x.is_base) || us[0])?.id; info.textContent = T('الصنف: ','Product: ') + p.name; };
  const error=h('p',{role:'alert',class:'mk-link-error'});
  const report=(message,next)=>actionIssue(btn,message,next);
  const labeled=(name,select)=>{const node=field(name,select),wrapper=h('span',{class:'mk-catalog-select'});select.before(wrapper);wrapper.append(select,iconEl('chevron-down'));return node;};
  const content=h('div',{class:'mk-catalog-sheet-content mk-link-body'},h('div',{class:'mk-catalog-code'},iconEl('barcode'),h('span',{},T('الباركود','Barcode')),h('bdi',{},code)),
    h('div',{class:'mk-catalog-find'},h('label',{for:'lk-search'},T('ابحث عن الصنف','Search for a product')),productPicker(pick,{compact:true,restyled:true,id:'lk-search',locale:()=>locale,placeholder:T('اسم الصنف أو رمزه','Product name or SKU')})),info,h('div',{class:'mk-vendor-grid'},labeled(T('الوحدة','Unit'),unitSel),labeled(T('نوع الباركود','Barcode type'),kind),labeled(T('المورد (اختياري)','Supplier (optional)'),sup)),error);
  const btn=h('button',{type:'button',class:'btn',id:'lk-save',onclick:async()=>{
      if(opts.scope&&!opts.scope.active())return report(T('تغيّر الحساب أو صلاحية إدارة الأصناف.','The account or permission to manage products changed.'),T('افتح الكتالوج بالحساب الصحيح وراجع صلاحيتك.','Open the catalog in the correct account and check your access.'));
      if (!picked) return report(T('اختر الصنف أولاً','Choose a product first.')); const u = cat.unitById[unitSel.value]; if (!u) return report(T('اختر الوحدة','Choose a unit.'));
      if(btn.disabled)return;btn.disabled=true;error.textContent='';
      try { const r = await addBarcode(u, code, { kind: kind.value, supplier: sup.value || null, source: 'scan',scope:opts.scope }); sheet.close();
        if (r.status === 'conflict') toast(T(`الباركود مستعمل لـ«${r.owner}» — سُجّل في «تعارض الباركودات» للمراجعة`,`This barcode is assigned to ${r.owner}. It was logged under Barcode conflicts.`), 'warn'); else toast(opts.scope?T('انحفظ الربط عالجهاز. راجع المزامنة للتأكيد.','Link saved on this device. Check the sync log to confirm it reached the server.'):T('رُبط الباركود بالصنف «'+picked.name+'»','Barcode linked to '+picked.name+'.'),opts.scope?'info':'ok');
        await loadCatalog(); if(r.status!=='conflict'||!opts.scope)onDone?.(picked,u); } catch (e) { report(T('ما قدرنا نتأكد من ربط الباركود.','Could not confirm the barcode link.'),T('راجع الصنف وسجل المزامنة قبل المحاولة.','Check the product and Device activity before trying again.')); } finally{btn.disabled=false;}
  }},iconEl('check'),T('ربط الباركود','Link barcode'));
  const sheet=catalogSheet(T('ربط الباركود بصنف موجود','Link barcode to an existing product'),T('اختَر الصنف ووحدته. ما بننشئ صنف ثاني.','Select a product and unit. No new product will be created.'),content,btn,{kind:'link',closeText:T('إلغاء','Cancel'),onClose:opts.onClose});
  sheet.lang=locale;sheet.dir=locale==='en'?'ltr':'rtl';
  sheet.classList.add('mk-barcode-link');
  return {el:sheet,close:()=>sheet.close()};
}
