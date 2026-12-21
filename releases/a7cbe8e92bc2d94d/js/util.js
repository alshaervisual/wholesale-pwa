import { iconEl } from './icons.js';
import { buttonAction, formAction } from './mikyal-action-feedback.js';
// أدوات عامة: DOM، تنسيق، معرّفات، رسائل الأخطاء بالعربية
export const $ = (s, r = document) => r.querySelector(s);
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2),k==='onclick'&&(tag==='button'||attrs?.role==='button')?buttonAction(el,v):k==='onsubmit'&&tag==='form'?formAction(v):v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const WIREFRAME_DELAY = 340;
// Fast requests never paint a wireframe. Removal cancels the timer on success, errors or navigation.
if(globalThis.customElements&&!customElements.get('mikyal-wireframe')){
  customElements.define('mikyal-wireframe',class extends HTMLElement {
    #reveal;
    connectedCallback(){
      this.hidden=true;
      this.#reveal=setTimeout(()=>{
        if(!this.isConnected)return;
        if(!this.firstChild)this.append(...Array.from({length:this.dataset.kind==='compact'?1:4},()=>h('i')));
        this.hidden=false;
      },WIREFRAME_DELAY);
    }
    disconnectedCallback(){clearTimeout(this.#reveal);}
  });
}
export const loadingSkeleton = (kind='list') => h('mikyal-wireframe',{class:'mk-content-skeleton',dataset:{kind},'aria-hidden':'true',hidden:true});
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const monthStart = () => today().slice(0, 8) + '01';
export const num = v => { const n = parseFloat(String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
export const fmt = (v, d = 2) => { const n = Number(v); if (!Number.isFinite(n)) return '—'; return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }); };
export const money = v => fmt(v, 2);
export function toast(msg, kind = 'info', locale) {
  const t = h('div', { class: 'toast ' + kind, role: kind === 'error' ? 'alert' : 'status', lang:locale, dir:locale?(locale==='en'?'ltr':'rtl'):null }, iconEl({ ok: 'circle-check', error: 'circle-x', warn: 'triangle-alert' }[kind] || 'info'), h('span', {}, msg)); $('#toasts').append(t); setTimeout(() => t.remove(), kind === 'error' ? 7000 : 3500);
}
export const ERR = {
  INSUFFICIENT_STOCK: 'المخزون غير كافٍ لهذا الصنف', BACKDATE_CONFLICT: 'لا يمكن ترحيل البيع بهذا التاريخ: يجعل فاتورة أحدث غير قابلة للتغطية من المخزون زمنياً (وحدات الدفعة الأقدم بيعت لاحقاً)', BACKDATE_BLOCKED: 'لا يمكن إعادة احتساب فاتورة أحدث لأنها تمس دفعة لها تسوية مواصلات', BACKDATE_PERMISSION_REQUIRED: 'هذا البيع بتاريخ سابق يستلزم إعادة احتساب تكلفة فواتير أحدث، ويحتاج صلاحية «بيع بتاريخ سابق» (المالك/المدير)', BACKDATE_PLAN_MISMATCH: 'تعذّر إعادة احتساب التكلفة الزمنية؛ لم يُحفظ شيء، أعد المحاولة', INSUFFICIENT_BATCH: 'كمية الدفعة غير كافية', BATCH_OVER_ISSUE: 'الكمية المطلوبة أكبر من رصيد الدفعة',
  BATCH_QTY_MISMATCH: 'مجموع كميات الدفعات لا يساوي كمية البند', OVERRIDE_REASON_REQUIRED: 'سبب اختيار الدفعة يدوياً مطلوب', OVER_ALLOCATION: 'المبلغ أكبر من المتبقي على الفاتورة',
  ALLOCATION_EXCEEDS_PAYMENT: 'مجموع التوزيع أكبر من الدفعة', RETURN_EXCEEDS_SOLD: 'كمية المرتجع أكبر من المباع', RETURN_EXCEEDS_PURCHASED: 'كمية المرتجع أكبر من المشتراة',
  WALKIN_MUST_BE_PAID: 'البيع بلا زبون يجب أن يُدفع كاملاً', INVALID_UNIT: 'وحدة غير صحيحة للصنف', INVALID_QTY: 'كمية غير صحيحة', INVALID_PRICE: 'سعر غير صحيح',
  EMPTY_DOCUMENT: 'المستند فارغ', MOVED_AFTER_COUNT: 'تحركت أصناف بعد تاريخ الجرد (بيع/شراء)؛ أكّد الاعتماد صراحةً أو أعد العدّ', DRAFT_NOT_EDITABLE: 'المسودة لم تعد قابلة للتعديل (معتمدة أو ملغاة)', DRAFT_NOT_FOUND: 'مسودة الجرد غير موجودة', INVALID_PARTS: 'أدخل كمية بوحدة واحدة على الأقل', INVALID_SCOPE: 'نطاق الجرد غير صالح', REASON_REQUIRED: 'السبب مطلوب', EDIT_CONFLICT: 'تم تعديل هذا السجل من جهاز آخر', OPENING_NOT_ALLOWED: 'الجرد الافتتاحي غير مسموح: للصنف حركات سابقة',
  COST_REQUIRED: 'تكلفة الوحدة مطلوبة', FRACTION_NOT_ALLOWED: 'هذا الصنف لا يقبل كسوراً', ALREADY_REVERSED: 'تم عكسه مسبقاً', DEVICE_NOT_REGISTERED: 'الجهاز غير مسجل', NEGATIVE_LINE: 'إجمالي البند سالب',
  INSUFFICIENT_CASH: 'رصيد الصندوق/الحساب غير كافٍ: لا يُسمح بالرصيد السالب. أضف رصيداً أو حوّل من حساب آخر ثم أعد المحاولة', REVERSE_NOT_SUPPORTED_LANDED: 'لا يمكن عكس مصروف أُضيف لتكلفة البضاعة', INVALID_CASH_ACCOUNT: 'الصندوق/الحساب غير صحيح', INVALID_CUSTOMER: 'الزبون غير صحيح', INVALID_SUPPLIER: 'المورد غير صحيح'
};
export function errText(e) {
  const m = (e && e.message) || String(e); const code = m.split(/[:\s]/)[0];
  if (/^Permission denied/i.test(m)) return 'ليست لديك صلاحية لهذه العملية';
  return ERR[code] ? ERR[code] : m;
}
export function debounce(fn, ms = 200) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
// البحث العربي: توحيد الهمزات والتاء المربوطة
export const norm = s => String(s ?? '').toLowerCase().replace(/[ً-ٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

// Same-name warehouses stay distinct without changing normal single-name labels.
export function warehouseLabel(row,rows){
  if(!row)return '';
  const duplicate=rows.some(other=>other.id!==row.id&&norm(other.name)===norm(row.name));
  return duplicate&&typeof row.code==='string'&&row.code.trim()?`${row.name} (${row.code})`:row.name;
}
