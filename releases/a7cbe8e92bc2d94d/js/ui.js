import { h, $, num, fmt, norm, debounce, toast, errText } from './util.js';
import { searchProducts, byBarcode, matchProductScan, cat } from './data.js';
import { scanWithCamera, cameraSupported } from './scanner.js';
import { iconEl } from './icons.js';
import {invoiceProductBlock,invoiceProductStatusText} from './mikyal-product-status.js';
export const top = (title, ...actions) => h('div', { class: 'top' }, h('h2', {}, title), h('div', { class: 'row noprint' }, actions));
let _fid = 0;
export const field = (label, input, id) => { const i = input; if (id && !i.id) i.id = id; else if (!i.id && /^(INPUT|SELECT|TEXTAREA)$/.test(i.tagName || '')) i.id = 'fld-' + (++_fid); return h('div', {}, h('label', { for: i.id || null }, label), i); };
export const sel = (opts, value, attrs = {}) => h('select', attrs, opts.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t)));
export function tabs(list, start, render) {
  const box = h('div', {}); const body = h('div', {}); let cur = start;
  const bar = h('div', { class: 'tabs' });
  let seq = 0;   // يتجاهل رسماً قديماً تأخر (نقر سريع على تبويب آخر لا يُستبدل بنتيجة التبويب السابق)
  const draw = async () => { const my = ++seq;for(const tab of bar.children)tab.classList.toggle('on',tab.dataset.tab===cur);const out=await render(cur);if(my===seq)body.replaceChildren(out); };
  bar.append(...list.map(([k,t,href])=>h('button',{type:'button',dataset:{tab:k},onclick:()=>{if(href){location.hash=href;return;}cur=k;return draw();}},t)));
  box.append(bar, body); draw(); return box;
}
export function modal(content, opts = {}) {
  if(opts.native){const el=h('dialog',{class:opts.className,'aria-labelledby':opts.labelledBy,dir:'rtl'},h('div',{class:'modal'},content));el.addEventListener('close',()=>el.remove(),{once:true});document.body.append(el);el.showModal();return {el,close:()=>el.close()};}
  let closed = false;
  const close = (confirmed = false) => { if(closed)return; closed=true; bg.remove(); document.removeEventListener('keydown', esc); opts.onClose?.(confirmed === true); }; const esc = e => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal-bg')].at(-1) === bg && !document.querySelector('dialog[open]')) close(); };
  const bg = h('div', { class: 'modal-bg' + (opts.className ? ' ' + opts.className : ''), onclick: e => { if (e.target === bg) close(); } }, h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': opts.labelledBy }, content));
  document.addEventListener('keydown', esc); document.body.append(bg); return { close, el: bg };
}
export function confirmBox(msg,{locale}={}) { return new Promise(res => { const en=locale==='en';const m = modal(h('div',{lang:locale,dir:locale?(en?'ltr':'rtl'):null}, h('p', {}, msg), h('div', { class: 'row' }, h('button', { type:'button', class: 'btn', id: 'confirm-yes', onclick: () => m.close(true) }, en?'Confirm':'تأكيد'), h('button', { type:'button', class: 'btn sec', onclick: () => m.close() }, en?'Cancel':'إلغاء'))), {onClose:res}); m.el.querySelector('.btn.sec')?.focus(); }); }
// اختيار صنف: بحث بالاسم/الرمز/الباركود. Enter على باركود مطابق يضيف فوراً (الماسح USB يعمل هنا). زر كاميرا اختياري.
const RK = 'recent:prod';
export const recentIds = (k = RK) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
export const bumpRecent = (id, k = RK) => { try { localStorage.setItem(k, JSON.stringify([id, ...recentIds(k).filter(x => x !== id)].slice(0, 30))); } catch { /* التخزين غير متاح */ } };
export function barcodeSheet(video,lang='ar'){
  const en=lang==='en';
  const sheet=h('dialog',{class:'mp-picker-sheet',dir:en?'ltr':'rtl',lang,'aria-label':en?'Scan barcode':'مسح باركود'},h('header',{},h('h2',{},en?'Point the camera at the barcode':'وجّه الكاميرا نحو الباركود'),h('button',{class:'mp-outline',onclick:()=>sheet.close()},en?'Cancel':'إلغاء')),video);
  sheet.addEventListener('close',()=>sheet.remove(),{once:true});document.body.append(sheet);sheet.showModal();return sheet;
}
export function productPicker(onPick, { placeholder = 'ابحث بالاسم أو الباركود (أو امسحه)', onNew, onLink, id = 'prodsearch', compact = false, use, restyled = false, locale=()=>'ar' } = {}) {
  const T=(ar,en)=>locale()==='en'?en:ar;
  const blocked = p => use ? invoiceProductBlock(p,use) : null;
  const allowed = p => !blocked(p);
  const exactBlocked = term => {
    if(!use||!term)return null;
    const match=byBarcode(term);
    if(match)return blocked(match.product);
    const query=norm(term);
    const same=(cat.allProducts||[]).filter(p=>[p.name,p.sku,p.sku_alt].some(x=>x&&norm(x)===query));
    return same.length&&!same.some(allowed)?blocked(same[0]):null;
  };
  const sayBlocked = reason => toast(invoiceProductStatusText(reason,locale())+T(" — لا يمكن إضافته هنا"," and cannot be added here"),'error');
  const inp = h('input', { id, 'aria-label': T("اسم الصنف","Product name"), placeholder, autocomplete: 'off', inputmode: 'search' }); const box = h('div', { class: 'suggest', hidden: true });
  const pick = (p, u) => { const bl = use && blocked(p); if (bl) { sayBlocked(bl); return false; } if(!p){toast(T("ما قدرنا نطابق الصنف مع الكتالوج","Could not match this product with the catalog"),'error');return false;} box.hidden = true; inp.value = ''; bumpRecent(p.id); onPick(p, u); inp.focus();return true; };
  const show = () => { const q = inp.value.trim(); const r = (q ? searchProducts(inp.value) : recentIds().map(id => cat.byId?.[id]).filter(Boolean).slice(0, 8)).filter(p => !use || allowed(p));
    const rows = r.map(p => h('div', { dataset: { pid: p.id }, onclick: () => pick(p) }, p.name, h('span', { class: 'muted' }, p.sku ? '  ' + p.sku : '')));
    if (!q && rows.length) rows.unshift(h('div', { class: 'muted sug-h' }, T("الأكثر استعمالاً مؤخراً","Recently used")));
    const reason=exactBlocked(q),scan=q?matchProductScan(q):null;
    if(scan&&['conflict','unavailable'].includes(scan.state)){if(nw)nw.disabled=true;box.replaceChildren(h('div',{role:'status',class:'muted'},T('ما قدرنا نثبت الصنف ووحدته لهالباركود. راجع الكتالوج.','Could not verify the product and unit for this barcode. Check the catalog.')));box.hidden=false;return;}
    if(nw)nw.disabled=!!reason;
    if(reason)rows.push(h('div',{class:'muted',role:'status'},invoiceProductStatusText(reason,locale())));
    if (onNew && q && !reason && !byBarcode(q)) rows.push(h('div', { class: 'sug-new', onclick: () => { box.hidden = true; onNew(q); } }, T('+ صنف جديد «' + q + '»','Add new product: '+q)));
    if (onLink && q && !reason && !byBarcode(q) && !r.length && /^[0-9A-Za-z\-]{4,}$/.test(q)) rows.push(h('div', { class: 'sug-new', id: 'link-barcode', onclick: () => { box.hidden = true; onLink(q); } }, T('ربط الباركود «' + q + '» بصنف موجود','Link this barcode: '+q)));
    box.replaceChildren(...rows); box.hidden = !rows.length; };
  inp.addEventListener('focus', show);
  const resolve=(code)=>{
    const hit=matchProductScan(code);
    if(hit.state==='matched'){if(pick(hit.product,hit.unit))box.hidden=true;return true;}
    if(hit.state==='unavailable'||hit.state==='conflict'){
      box.hidden=true;toast(T('ما قدرنا نثبت الصنف ووحدته لهالباركود. راجع الكتالوج.','Could not verify the product and unit for this barcode. Check the catalog.'),'error',locale());return true;
    }
    return false;
  };
  inp.addEventListener('paste',e=>{const code=e.clipboardData?.getData('text');if(code&&resolve(code))e.preventDefault();});
  inp.addEventListener('input', show);   // فوري: لا نافذة تُظهر اقتراحات «الأخيرة» القديمة أثناء الكتابة
  inp.addEventListener('keydown', e => { if (e.key !== 'Enter'||e.isComposing) return; e.preventDefault();
    if (resolve(inp.value)) return; const why=exactBlocked(inp.value.trim()); if(why)return sayBlocked(why); const r = searchProducts(inp.value); if (r.length === 1) pick(r[0]); else if (inp.value.trim()) { if (onNew) onNew(inp.value.trim()); else toast(T("لا يوجد صنف بهذا الباركود","No product matches this barcode"), 'error'); } });
  const cam = (restyled || cameraSupported()) ? h('button', { type: 'button', class: 'btn sec fix mk-product-scan', title: T("مسح بالكاميرا","Scan with camera"), 'aria-label': T("مسح باركود بالكاميرا","Scan barcode with camera"), onclick: () => scanWithCamera(code => { if(!inp.isConnected||resolve(code))return; if(restyled&&onNew){inp.value=code;inp.focus();show();}else toast(T("باركود غير مسجّل: ","Unregistered barcode: ") + code, 'error'); },restyled?{show:video=>barcodeSheet(video,locale()),locale,error:msg=>toast(msg,'error')}:undefined) }, iconEl('scan-barcode'), h('span', { class: restyled?'':'sr-or-sm' }, restyled?T("مسح باركود","Scan barcode"):T("مسح","Scan"))) : null;
  const wrap = h('div', { class: 'rel has-ic' }, h('span', { class: 'in-ic', 'aria-hidden': 'true' }, iconEl(restyled?'search':'scan-barcode')), inp, box);
  // إغلاق قائمة الاقتراحات عند النقر خارجها أو الهروب (لا تبقى فوق الأزرار)
  const away = e => { if (!wrap.isConnected) return document.removeEventListener('click', away); if (!wrap.contains(e.target)) box.hidden = true; };
  document.addEventListener('click', away); inp.addEventListener('keydown', e => { if (e.key === 'Escape') box.hidden = true; });
  const nw = onNew && !compact ? h('button', { type: 'button', class: 'btn sec fix', id: 'pick-new', onclick: () => {const q=inp.value.trim(),reason=exactBlocked(q);if(reason)sayBlocked(reason);else onNew(q);} }, iconEl('plus'), restyled?T("إضافة صنف جديد","Add product"):T("صنف جديد","New product")) : null;
  const root=h('div', {}, h('div', { class: 'row picker-row' }, wrap, cam, nw), compact ? null : h('div', { class: 'u-hint', style: 'margin-top:4px' }, T("اختر الصنف من القائمة أو امسح باركوده — يُضاف كسطر جديد ويبقى الحقل جاهزاً للصنف التالي.","Choose a product from the list or scan its barcode. It will be added to the invoice.")));
  root.refreshLocale=()=>{inp.placeholder=locale()==='en'?'Name or barcode':placeholder;inp.setAttribute('aria-label',T('اسم الصنف','Product name'));if(cam){cam.title=T('مسح بالكاميرا','Scan with camera');cam.setAttribute('aria-label',T('مسح باركود بالكاميرا','Scan barcode with camera'));cam.lastElementChild.textContent=restyled?T('مسح باركود','Scan barcode'):T('مسح','Scan');}if(nw)nw.lastChild.textContent=restyled?T('إضافة صنف جديد','Add product'):T('صنف جديد','New product');if(!compact&&root.lastElementChild!==root.firstElementChild)root.lastElementChild.textContent=T('اختر الصنف من القائمة أو امسح باركوده — يُضاف كسطر جديد ويبقى الحقل جاهزاً للصنف التالي.','Choose a product from the list or scan its barcode. It will be added to the invoice.');if(!box.hidden)show();};root.refreshLocale();return root;
}
export function dataTable(cols, rows, { empty = 'لا توجد بيانات', stack = false } = {}) {
  if (!rows.length) return h('p', { class: 'muted' }, empty);
  return h('div', { class: 'tw' + (stack ? ' stack' : '') }, h('table', {}, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c[0])))), h('tbody', {}, rows.map(r => h('tr', {}, cols.map(c => { const v = c[1](r); return h('td', { class: c[2] || '', dataset: { label: c[0] } }, v instanceof Node ? v : (v ?? '')); }))))));
}
export const kpi = (label, value, cls = '', ic = '') => h('div', { class: 'kpi ' + cls }, ic ? iconEl(ic) : null, h('b', { class: 'num' }, value), h('span', {}, label));
