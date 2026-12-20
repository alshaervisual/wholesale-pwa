// محرر بنود المبيعات/المشتريات المشترك + الدفعات
import { h, num, money, fmt, today, toast, errText } from './util.js';
import { cat, baseUnit, stockOf, adjustStock, partyName, barcodesOfUnit } from './data.js';
import { iconEl } from './icons.js';
import { productPicker, field, sel, modal } from './ui.js';
import { numInput, hint, lastPrice, rememberPrice } from './fields.js';
import * as SY from './sync.js';
import { rpc } from './api.js';
import {invoiceProductBlock,invoiceProductStatusText} from './mikyal-product-status.js';

export function lineEditor({ kind, whGetter, canOverride, dateGetter, partyGetter, onEditProduct, onNewProduct, onLink, onAdded, costOf, unitDetails, restyled = false, board = false, formatLine = money, locale = ()=>'ar' }) {
  const T=(ar,en)=>locale()==='en'?en:ar;
  const lines = []; let manual = null; const tbody = h('tbody'); const totalEl = h('b', { id: 'doc-total', class: 'num' }, '0'); const onchange = [];
  const gross = () => lines.reduce((a, l) => a + (l.product_id ? num(l.qty) * num(l.price) - num(l.discount) : 0), 0);
  const total = () => (manual != null && manual >= 0 && manual < gross() ? manual : gross());   // سعر يدوي للفاتورة (أقل من المجموع) = خصم موزَّع على البنود
  const buyDefault = (pid, u) => { const sid = partyGetter?.() || ''; const ps = sid && cat.psKey?.[pid + '|' + sid]; if (ps && ps.is_active !== false && Number(ps.contract_price) > 0) { const pu = cat.unitById[ps.preferred_unit_id] || (cat.unitsOf[pid] || []).find(x => x.is_base); if (pu && Number(pu.conversion_to_base) > 0 && Number(u.conversion_to_base) > 0) return Math.round(Number(ps.contract_price) / pu.conversion_to_base * u.conversion_to_base * 1e6) / 1e6; } return u.default_purchase_price != null ? u.default_purchase_price : ''; };
  const boardBlock = p => board&&kind==='purchase'&&invoiceProductBlock(p,kind);
  const fill = (l, p, u) => { const stop=boardBlock(p);if(stop){toast(invoiceProductStatusText(stop,locale()),'error');return;}  l.product_id = p.id; l.unit_id = u.id; l.qty = l.qty || 1; l.price = kind === 'sale' ? (u.default_sale_price ?? '') : kind === 'purchase' ? buyDefault(p.id, u) : ''; l.discount = 0; l.batches = null; onAdded?.(p, u); redraw(); return l; };
  const convText = l => { const u = cat.unitById[l.unit_id]; const b = baseUnit(l.product_id); if (!u || !b || u.is_base) return ''; return `${fmt(num(l.qty), 3)} ${u.unit_name} = ${fmt(num(l.qty) * u.conversion_to_base, 3)} ${b.unit_name}`; };
  const priceHint = l => { const lp = lastPrice(kind, l.product_id, l.unit_id, partyGetter?.() || ''); if (lp == null) return ''; return h('button', { type: 'button', class: 'lastp', title: T("استخدم آخر سعر","Use last price"), onclick: () => { l.price = String(lp); redraw(); } }, T("آخر سعر: ","Last price: ") + money(lp)); };
  const estCostOf = l => { let c = costOf?.(l.product_id); const u = cat.unitById[l.unit_id]; if (c == null && u) { const dp = u.default_purchase_price; if (dp != null && dp !== '' && Number(u.conversion_to_base) > 0) c = Number(dp) / Number(u.conversion_to_base); } return c == null || !u ? null : num(l.qty) * u.conversion_to_base * c; };
  const estText = l => { const c = estCostOf(l); if (c == null) return 'التكلفة: غير معروفة بعد'; const net = num(l.qty) * num(l.price) - num(l.discount); return `التكلفة ≈ ${money(c)} · الربح ≈ ${money(net - c)}`; };
  // تفاصيل الوحدات (من الأكبر إلى الأصغر): سعر الشراء المشتق + سعر البيع + الباركود لكل وحدة
  const unitsDesc = pid => [...(cat.unitsOf[pid] || [])].sort((a, b) => b.conversion_to_base - a.conversion_to_base);
  const unitBuy = (l, u) => { const lu = cat.unitById[l.unit_id]; if (!lu || !(num(l.price) > 0)) return '—'; return money(num(l.price) / lu.conversion_to_base * u.conversion_to_base); };
  const detailsEl = l => {
    const ue = (l.ue ||= {});
    const rows = unitsDesc(l.product_id).map(u => { const e = (ue[u.id] ||= { sale: u.default_sale_price ?? '', barcode: cat.barcodes.find(b => b.product_unit_id === u.id)?.barcode || '' });
      return h('div', { class: 'ud-row' }, h('div', { class: 'ud-name' }, h('b', {}, u.unit_name), h('span', { class: 'u-hint' }, u.is_base ? T(" (الأساسية)"," (base unit)") : ` = ${fmt(u.conversion_to_base, 3)} ${T('أساسية','base units')}`)),
        h('div', { class: 'ud-buy' }, h('span', { class: 'u-hint' }, T("سعر الشراء","Purchase price")), h('b', { class: 'num ud-buyv', dataset: { unit: u.id } }, unitBuy(l, u))),
        h('div', {}, h('label', {}, T("سعر البيع","Selling price")), numInput({ kind: 'money', value: e.sale, attrs: { class: 'ud-sale', 'aria-label': T("سعر بيع ","Selling price for ") + u.unit_name }, onValue: (_, i) => { e.sale = i.value; } })),
        h('div', {}, h('label', {}, T("الباركود","Barcode")), h('input', { class: 'ud-bc num', value: e.barcode, placeholder: T("يُنشأ تلقائياً إن تُرك فارغاً","Generated automatically if blank"), 'aria-label': T("باركود ","Barcode for ") + u.unit_name, oninput: ev => { e.barcode = ev.target.value; } })));
    });
    return h('details', { class: 'unit-details', open: !!l.ueOpen, ontoggle: ev => { l.ueOpen = ev.target.open; } }, h('summary', {}, T("تفاصيل الوحدات (أسعار وباركود)","Unit prices and barcodes")), ...rows,restyled?h('label',{class:'mp-default-opt'},h('input',{type:'checkbox',checked:!!l.setBuyDefaults,onchange:e=>{l.setBuyDefaults=e.target.checked;}}),T("احفظ أسعار الشراء المحسوبة كافتراضي في الكتالوج","Save calculated purchase prices as catalog defaults")):null);
  };
  const cardLines=h('div',{class:'mp-board-lines'});
  function boardLine(l,i){
    const drop=h('button',{type:'button',class:'mp-remove','aria-label':T("حذف البند","Remove line"),onclick:()=>{lines.splice(i,1);redraw();}},iconEl('x'));
    const x=h('article',{class:'mp-board-line',dataset:{line:i}});
    if(!l.product_id){x.append(h('div',{class:'mp-board-line-head'},productPicker((p,u)=>{const un=u||baseUnit(p.id);if(un)fill(l,p,un);},{compact:true,use:kind,restyled,locale,id:'line-q-'+i,onNew:onNewProduct?q=>onNewProduct(q,np=>{const u=baseUnit(np.id);if(u)return fill(l,np,u);}):null,onLink:onLink?q=>onLink(q,(np,u)=>{const un=u||baseUnit(np.id);if(un)return fill(l,np,un);}):null}),drop));return x;}
    const unit=sel([...(cat.unitsOf[l.product_id]||[])].sort((a,b)=>b.conversion_to_base-a.conversion_to_base).map(u=>[u.id,u.unit_name]),l.unit_id,{class:'f-unit',onchange:e=>{l.unit_id=e.target.value;l.batches=null;redraw();}});
    const value=(key,kind,label)=>numInput({kind,value:kind==='money'&&l[key]!==''?Number(num(l[key])).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6,useGrouping:false}):l[key],attrs:{class:key==='discount'?'f-disc':'f-'+key,'aria-label':label}});
    const extra=h('div',{class:'mp-board-extra',hidden:!l.extra},field(T("الباركود","Barcode"),h('input',{class:'f-barcode',dir:'ltr',value:l.barcode||cat.barcodes.find(b=>b.product_unit_id===l.unit_id)?.barcode||'',oninput:e=>{l.barcode=e.target.value;}})),h('div',{class:'u-hint l-conv'},convText(l)),priceHint(l),unitDetails?detailsEl(l):null,h('div',{class:'row'},onEditProduct?h('button',{type:'button',class:'btn sec','aria-label':T("تعديل الصنف","Edit product (Arabic)"),onclick:()=>onEditProduct(cat.byId[l.product_id])},T("تعديل الصنف","Edit product (Arabic)")):null,drop));
    x.append(h('div',{class:'mp-board-line-head'},h('button',{type:'button',class:'mp-line-options','aria-expanded':String(!!l.extra),'aria-label':T("خيارات البند: ","Line options: ")+cat.byId[l.product_id]?.name,onclick:e=>{l.extra=!l.extra;extra.hidden=!l.extra;e.currentTarget.setAttribute('aria-expanded',String(l.extra));}},cat.byId[l.product_id]?.name),h('bdi',{dir:'ltr',class:'l-total'},formatLine(num(l.qty)*num(l.price)-num(l.discount)))),h('div',{class:'mp-board-line-grid'},field(T("الوحدة","Unit"),unit),field(T("الكمية","Quantity"),value('qty','qty',T("الكمية","Quantity"))),field(T("السعر","Price"),value('price','money',T("السعر","Price")))),h('div',{class:'mp-board-discount'},field(T("خصم السطر","Line discount"),value('discount','money',T("الخصم","Discount")))),extra);return x;
  }
  const redraw = () => {
    if(board){cardLines.replaceChildren(...lines.map(boardLine));upd();return;}
    tbody.replaceChildren(...lines.map((l, i) => {
      if (!l.product_id) return h('tr', { dataset: { line: i }, class: 'blank' }, h('td', { colspan: 10, class: 'blank-cell', dataset: { label: T('الصنف','Item') } }, productPicker((p, u) => { const un = u || baseUnit(p.id); if (!un) return toast(T("الصنف بلا وحدات: أضف وحدة أولاً من «الأصناف»","This product has no units. Add a unit in Products first."), 'error'); fill(l, p, un); }, { use: kind === 'sale' ? 'sale' : kind === 'purchase' ? 'purchase' : undefined, id: 'line-q-' + i, compact: true, restyled, placeholder: T('اسم الصنف، ابحث أو امسح الباركود','Search by name or scan a barcode'), onLink: onLink ? q => onLink(q, (np, u) => { const un = u || baseUnit(np.id); if (un) fill(l, np, un); }) : null, onNew: onNewProduct ? q => onNewProduct(q, (np) => { const un = baseUnit(np.id); if (un) return fill(l, np, un); }) : null }), h('button', { type: 'button', class: 'btn sm bad line-del', title: T("حذف البند","Remove line"), 'aria-label': T("حذف البند","Remove line"), onclick: () => { lines.splice(i, 1); redraw(); upd(); } }, iconEl('x'))));
      const units = cat.unitsOf[l.product_id] || []; const u = cat.unitById[l.unit_id]; const bq = num(l.qty) * (u?.conversion_to_base || 1);
      const avail = stockOf(l.product_id, whGetter()); const low = kind === 'sale' && bq > avail;
      const lab = t => ({ dataset: { label: t } });
      return h('tr', { dataset: { line: i } },
        h('td', lab(T('الصنف','Item')), cat.byId[l.product_id]?.name, kind === 'sale' ? h('div', { class: 'stock-pill' + (avail <= 0 ? ' zero' : '') }, T('المتوفر ','In stock: ')+fmt(avail,3)+' '+(baseUnit(l.product_id)?.unit_name||'')) : null, low ? h('div', { class: 'warn', style: 'font-size:12px' }, iconEl('triangle-alert'), T(' أكبر من المتاح محلياً (الخادم يقرر)',' More than available here (checked by the server)')) : null,
          l.batches?.length ? h('div', { class: 'badge' }, 'دفعة يدوية') : null, unitDetails ? detailsEl(l) : null),
        h('td', lab(T("الوحدة","Unit")), sel([...units].sort((a, b) => b.conversion_to_base - a.conversion_to_base).map(x => [x.id, x.unit_name]), l.unit_id, { class: 'f-unit', onchange: e => { l.unit_id = e.target.value; const nu = cat.unitById[l.unit_id]; if (kind === 'sale' && nu?.default_sale_price != null) l.price = nu.default_sale_price; l.batches = null; redraw(); upd(); } })),
        h('td', lab(T("الكمية","Quantity")), numInput({ kind: 'qty', value: l.qty, attrs: { class: 'f-qty', 'aria-label': T("الكمية","Quantity") } }), h('div', { class: 'u-hint l-conv' }, convText(l))),
        h('td', lab(T("السعر","Price")), numInput({ kind: 'money', value: l.price, attrs: { class: 'f-price', 'aria-label': T("السعر","Price") } }), priceHint(l)),
        h('td', lab(T("الخصم","Discount")), numInput({ kind: 'money', value: l.discount, attrs: { class: 'f-disc', 'aria-label': T("الخصم","Discount") } })),
        h('td', lab(T("الباركود","Barcode")), kind === 'purchase' ? h('input', { class: 'f-barcode', placeholder: 'تلقائي إن تُرك فارغاً', 'aria-label': T("الباركود","Barcode"), value: l.barcode || cat.barcodes.find(b => b.product_unit_id === l.unit_id)?.barcode || '', oninput: e => { l.barcode = e.target.value; } }) : h('span', { class: 'num u-hint l-bc' }, barcodesOfUnit(l.unit_id).join(T('، ', ', ')) || T('يُنشأ عند الإضافة','Not set'))),
        h('td', { class: 'num l-total', dataset: { label: T('الإجمالي','Total') } }, money(num(l.qty) * num(l.price) - num(l.discount))),
        costOf ? h('td', { class: 'l-estwrap', dataset: { label: 'تكلفة تقديرية' } }, h('span', { class: 'l-est u-hint num' }, estText(l))) : null,
        h('td', { class: 'l-act', dataset: { label: '' } }, h('button', { type: 'button', class: 'btn sm bad line-del', title: T("حذف البند","Remove line"), 'aria-label': T("حذف البند","Remove line"), onclick: () => { lines.splice(i, 1); redraw(); upd(); } }, iconEl('x')), onEditProduct ? h('button', { type: 'button', class: 'btn sm sec', title: 'تعديل بيانات الصنف', 'aria-label': T("تعديل الصنف","Edit product (Arabic)"), onclick: () => onEditProduct(cat.byId[l.product_id]) }, 'تعديل') : null, ' ', kind === 'sale' && canOverride ? h('button', { type: 'button', class: 'btn sm sec', onclick: () => chooseBatches(l) }, 'اختيار الدفعة') : null));
    }));
    upd();
  };
  const upd = () => { totalEl.textContent = money(total()); (board?cardLines.querySelectorAll('.mp-board-line'):tbody.querySelectorAll('tr')).forEach((tr, i) => { const l = lines[i]; const lt = tr.querySelector('.l-total'); if (l && lt) lt.textContent = (board?formatLine:money)(num(l.qty) * num(l.price) - num(l.discount)); const le = tr.querySelector('.l-est'); if (l && le) le.textContent = estText(l); if (l && unitDetails && l.product_id) tr.querySelectorAll('.ud-buyv').forEach(b => { const u = cat.unitById[b.dataset.unit]; if (u) b.textContent = unitBuy(l, u); }); }); onchange.forEach(f => f()); };
  const add = (p, unit) => {
    const stop=boardBlock(p);if(stop){toast(invoiceProductStatusText(stop,locale()),'error');return;}
    const u = unit || baseUnit(p.id); if (!u) return toast(T("الصنف بلا وحدات: أضف وحدة أولاً من «الأصناف»","This product has no units. Add a unit in Products first."), 'error');
    if (unit) { const pr = kind === 'sale' ? u.default_sale_price : kind === 'purchase' ? u.default_purchase_price : null; toast(`${p.name} — ${u.unit_name}${u.is_base ? '' : ' (×' + fmt(u.conversion_to_base, 3) + ')'}${pr != null && pr !== '' ? ' — ' + (kind === 'sale' ? T('سعر البيع ','Selling price ') : T("سعر الشراء ","Purchase price ")) + money(pr) : ''}${kind === 'sale' ? T('، المتوفر ', ', in stock: ') + fmt(stockOf(p.id, whGetter?.()), 3) : ''}`, 'info'); }   // معلومات الصنف عند مسح الباركود
    const blank = lines.find(l => !l.product_id); if (blank) return fill(blank, p, u);
    onAdded?.(p, u);
    const ex = lines.find(l => l.product_id === p.id && l.unit_id === u.id && !l.batches); if (ex) { ex.qty = num(ex.qty) + 1; redraw(); return ex; }
    const nl = { product_id: p.id, unit_id: u.id, qty: 1, price: kind === 'sale' ? (u.default_sale_price ?? '') : kind === 'purchase' ? buyDefault(p.id, u) : '', discount: 0 }; lines.push(nl); redraw(); return nl;
  };
  async function chooseBatches(l) {
    let batches; try { batches = await rpc('list_batches', { p_business: SY.state.business, p_product: l.product_id, p_warehouse: whGetter(), p_date: dateGetter() }); } catch (e) { return toast(e.offline ? 'اختيار الدفعة يدوياً يحتاج اتصالاً' : errText(e), 'error'); }
    const u = cat.unitById[l.unit_id]; const need = num(l.qty) * u.conversion_to_base; const ins = {};
    const reason = h('input', { id: 'override-reason', placeholder: 'سبب الاختيار اليدوي (مطلوب)' });
    const info = h('p', { class: 'muted' }, `المطلوب بالوحدة الأساسية: ${fmt(need, 3)} — الترتيب الافتراضي (FIFO) من الأقدم`);
    const rows = batches.map(b => { const i = h('input', { type: 'number', min: '0', step: 'any', class: 'num b-qty', dataset: { batch: b.batch_id }, max: b.remaining }); ins[b.batch_id] = i; return h('tr', {}, h('td', {}, b.code || b.date), h('td', { class: 'num' }, fmt(b.remaining, 3)), h('td', { class: 'num' }, money(b.unit_cost)), h('td', {}, i)); });
    const m = modal(h('div', {}, h('h3', {}, 'اختيار الدفعة يدوياً'), info, h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['الدفعة', 'المتبقي', 'تكلفة الوحدة', T("الكمية","Quantity")].map(t => h('th', {}, t)))), h('tbody', {}, rows))), field('السبب', reason),
      h('div', { class: 'row' }, h('button', { class: 'btn', id: 'batch-ok', onclick: () => {
        const chosen = batches.map(b => ({ batch_id: b.batch_id, qty_base: num(ins[b.batch_id].value) })).filter(x => x.qty_base > 0);
        const sum = chosen.reduce((a, x) => a + x.qty_base, 0);
        if (Math.abs(sum - need) > 1e-6) return toast(`مجموع الدفعات (${fmt(sum, 3)}) يجب أن يساوي ${fmt(need, 3)}`, 'error');
        if (reason.value.trim().length < 3) return toast('اكتب سبب الاختيار', 'error');
        l.batches = chosen; l.reason = reason.value.trim(); m.close(); redraw();
      } }, 'اعتماد'), h('button', { class: 'btn sec', onclick: () => m.close() }, 'إلغاء'))));
  }
  (board?cardLines:tbody).addEventListener('input', e => { const tr = e.target.closest(board?'.mp-board-line':'tr'); const l = tr && lines[Number(tr.dataset.line)]; if (!l) return; const c = e.target.classList;
    if (c.contains('f-qty')) { l.qty = e.target.value; l.batches = null; const cv = tr.querySelector('.l-conv'); if (cv) cv.textContent = convText(l); }
    else if (c.contains('f-price')) l.price = e.target.value; else if (c.contains('f-disc')) l.discount = e.target.value; else return; upd(); });
  const addMore = h('button', { type: 'button', class: 'btn sec add-more', id: 'add-line', onclick: () => { if (!lines.some(l => !l.product_id)) lines.push({ product_id: null, qty: 1, price: '', discount: 0 }); redraw(); const k = lines.findIndex(l => !l.product_id); setTimeout(() => { const i = document.getElementById('line-q-' + k); if (i) { i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus(); } }, 30); } }, iconEl('plus'), restyled?T("إضافة بند فارغ","Add empty line"):T("إضافة صنف","Add product"));
  const el = board?h('div',{},cardLines):h('div', {}, h('div', { class: 'tw stack lines' + (restyled ? ' mp-editable-lines' : '') }, h('table', {}, h('thead', {}, h('tr', {}, [T('الصنف','Item'), T("الوحدة","Unit"), T("الكمية","Quantity"), T("السعر","Price"),T('خصم','Discount'),T('باركود','Barcode'),T('الإجمالي','Total'), costOf ? 'تقديري' : null, ''].filter(x => x !== null).map(t => h('th', {}, t)))), tbody)), addMore);
  const estCost = () => { let c = 0, unknown = 0; for (const l of lines) { if (!l.product_id) continue; const x = estCostOf(l); if (x == null) unknown++; else c += x; } return { cost: c, unknown }; };
  const unitEdits = () => { const out = []; for (const l of lines) { if (!l.product_id || !l.ue) continue; for (const [uid, e] of Object.entries(l.ue)) { const u = cat.unitById[uid]; if (!u) continue; const cur = cat.barcodes.find(b => b.product_unit_id === uid)?.barcode || ''; const saleChanged = String(e.sale ?? '') !== '' && num(e.sale) !== Number(u.default_sale_price ?? NaN); const bc = String(e.barcode || '').trim(); const lu = cat.unitById[l.unit_id]; const bv = kind === 'purchase' && lu && num(l.price) > 0 ? Math.round(num(l.price) / lu.conversion_to_base * u.conversion_to_base * 1e6) / 1e6 : null; const buyChanged = (!restyled || l.setBuyDefaults) && bv != null && bv !== Number(u.default_purchase_price ?? NaN); if (saleChanged || buyChanged || (bc && bc !== cur)) out.push({ unit: u, sale: saleChanged ? num(e.sale) : null, buy: buyChanged ? bv : null, barcode: bc && bc !== cur ? bc : null, product_id: l.product_id }); } } return out; };
  function refreshLocale(){if(!board)return;const queries=[...cardLines.querySelectorAll('input[id^=line-q-]')].map(i=>[i.id,i.value]);addMore.lastChild.textContent=T('إضافة بند فارغ','Add empty line');redraw();for(const [id,v] of queries){const input=cardLines.querySelector('#'+id);if(input)input.value=v;}}
  return { el, addMore, refreshLocale, add, lines, total, redraw, estCost, unitEdits, picker: () => productPicker(add, { restyled, locale, use: kind === 'sale' ? 'sale' : kind === 'purchase' ? 'purchase' : undefined, onNew: onNewProduct ? q => onNewProduct(q, add) : null, onLink: onLink ? q => onLink(q, (p, u) => add(p, u)) : null }), totalEl, onchange: f => onchange.push(f),
    remember: () => lines.forEach(l => rememberPrice(kind, l.product_id, l.unit_id, num(l.price), partyGetter?.() || '')),
    setManual: v => { manual = v == null || v === '' ? null : num(v); upd(); }, gross, discountInfo: () => { const g = gross(); return manual != null && manual >= 0 && manual < g ? g - manual : 0; },
    payload: () => { const ls = lines.filter(l => l.product_id && num(l.qty) > 0); const g = ls.reduce((a, l) => a + num(l.qty) * num(l.price) - num(l.discount), 0); let d = manual != null && manual >= 0 && manual < g ? Math.round((g - manual) * 100) / 100 : 0, left = d;
      return ls.map((l, k) => { const a = num(l.qty) * num(l.price) - num(l.discount); let sh = 0; if (d > 0) { sh = k === ls.length - 1 ? left : Math.min(left, Math.round(d * a / g * 100) / 100); left = Math.round((left - sh) * 100) / 100; }
        return { product_id: l.product_id, unit_id: l.unit_id, qty: num(l.qty), price: num(l.price), discount: Math.round((num(l.discount) + sh) * 100) / 100, ...(l.batches?.length ? { batches: l.batches, override_reason: l.reason } : {}), ...(l.barcode ? { barcode: l.barcode.trim() } : {}) }; }); } };
}

export function paymentRows(totalGetter, {board=false,locale=()=>'ar'}={}) {
  // تحكم ثلاثي: مدفوعة كاملاً | دفع جزئي | دين. الافتراضي «دين» (لا دفعات) كالسلوك السابق.
  const T=(ar,en)=>locale()==='en'?en:ar;
  const rows = []; let mode = 'debt'; const box = h('div', { id: 'pay-rows' }); const tools = h('div', { class: 'row pay-tools' });
  const MODES = [['full','مدفوعة كاملاً','Paid in full'],['partial','دفع جزئي','Part payment'],['debt','دين','On account']];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': T("طريقة الدفع","Payment mode"), id: 'pay-mode' }, MODES.map(([k, ar,en]) => h('button', { type: 'button', class: 'seg-b', dataset: { mode: k }, onclick: () => setMode(k) }, T(ar,en))));
  const note = h('p', { class: 'u-hint pay-note' });
  const methods=h('div',{class:'mp-payment-methods'});
  function drawMethods(){
    if(!board)return;methods.hidden=!rows.length;
    methods.replaceChildren(...rows.map((row,i)=>{
      const name=h('label',{for:'mp-method-'+i},T(T("طريقة الدفع","Payment mode")+(rows.length>1?' للدفعة '+(i+1):'')+' (اختياري)','Payment method'+(rows.length>1?' '+(i+1):'')+' (optional)'));
      const input=h('input',{id:'mp-method-'+i,class:'mp-method',value:row.method||'',maxlength:80,autocomplete:'off',placeholder:T("مثلاً: نقدي أو حوالة","For example, cash or bank transfer"),oninput:e=>{row.method=e.target.value;}});
      return h('div',{},name,input);
    }));
  }
  let draftCash=cat.cash[0]?.id||'';
  const options=()=>cat.cash.map(c=>[c.id,c.name]);
  const draftAccount=()=>sel(options(),draftCash,{class:'p-cash',onchange:e=>{draftCash=e.target.value;}});
  const removePay=i=>h('button',{type:'button',class:'btn sm bad fix','aria-label':T("حذف الدفعة","Remove payment"),onclick:()=>{rows.splice(i,1);if(board&&!rows.length)mode='debt';draw();fire();}},iconEl('x'));
  const controls=()=>{
    seg.querySelectorAll('.seg-b').forEach(b=>{const on=b.dataset.mode===mode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
    tools.hidden=mode!=='partial';el.classList.toggle('mode-full',mode==='full');
    note.textContent=mode==='debt'?T("لا دفعات الآن: يُسجَّل كامل المبلغ ديناً على الطرف (يتطلب جهة معروفة).","No payment now. The full amount goes on the supplier account."):mode==='full'?T("يُدفع كامل الإجمالي من القناة المختارة.","Pay the full total from the selected account."):T("أضف دفعة أو أكثر؛ الباقي يُسجَّل ديناً.","Add one or more payments. The remaining balance goes on account.");
  };
  const draw = () => {
    if(board){box.classList.add('mp-board-payment');box.classList.toggle('mp-split-pay',rows.length>1);}
    if(board&&mode==='debt'){
      const remove=removePay(0);remove.hidden=true;
      const cash=draftAccount(),amt=numInput({kind:'money',value:'',attrs:{class:'p-amt','aria-label':T("المدفوع الآن","Paid now"),placeholder:'0.00'},onValue:(v,inp)=>{if(mode==='debt'&&v>0){mode='partial';rows.push({cash:draftCash,amount:inp.value});remove.hidden=false;controls();drawMethods();}else if(mode==='partial'&&rows[0])rows[0].amount=inp.value;}});
      cash.addEventListener('change',()=>{if(rows[0])rows[0].cash=draftCash;});
      box.replaceChildren(h('div',{class:'pay-row mp-default-payment'},field(T("الصندوق","Cash account"),cash),field(T("المدفوع الآن","Paid now"),amt),remove));
    }else box.replaceChildren(...rows.map((r,i)=>h('div',{class:'row pay-row',dataset:{pay:i}},field(board?T("الصندوق","Cash account"):T("الصندوق / البنك","Cash or bank account"),sel(options(),r.cash,{class:'p-cash',onchange:e=>{r.cash=e.target.value;}})),field(board?T("المدفوع الآن","Paid now"):T("المبلغ","Amount"),numInput({kind:'money',value:r.amount,attrs:{class:'p-amt','aria-label':board?T("المدفوع الآن","Paid now"):T("المبلغ","Amount"),disabled:mode==='full'},onValue:(_,inp)=>{r.amount=inp.value;}})),mode==='partial'?removePay(i):null)));
    controls();drawMethods();
  };
  const add = amt => { rows.push({ cash: cat.cash[0]?.id, amount: amt ?? '' }); draw(); };
  const fire = () => el.dispatchEvent(new Event('input', { bubbles: true }));
  function setMode(k) { mode = k; if (k === 'debt') rows.length = 0; else if (k === 'full') { const keep=rows[0]; rows.length=0;rows.push({cash:keep?.cash||cat.cash[0]?.id,amount:Number(totalGetter().toFixed(6)),method:keep?.method}); } else if (!rows.length) add(''); draw(); fire(); }
  const sync = () => { if (mode === 'full' && rows[0]) { rows[0].amount = Number(totalGetter().toFixed(6)); const a = box.querySelector('.p-amt'); if (a) a.value = String(rows[0].amount); } };
  tools.append(h('button', { type: 'button', class: 'btn sm sec', id: 'add-pay', onclick: () => add() }, iconEl('plus'), T("دفعة","Add payment")), h('button', { type: 'button', class: 'btn sm sec', id: 'pay-full', onclick: () => setMode('full') }, T("دفع كامل نقداً","Pay in full")));
  const el = board?h('div',{},box,h('details',{class:'mp-pay-options'},h('summary',{},T("خيارات الدفع","Payment options")),seg,note,tools,methods)):h('div', {}, seg, note, box, tools); draw();
  const optionsEl=board?el.querySelector('.mp-pay-options'):null;
  function refreshLocale(){if(!board)return;seg.setAttribute('aria-label',T('طريقة الدفع','Payment mode'));seg.querySelectorAll('.seg-b').forEach((b,i)=>b.textContent=T(...MODES[i].slice(1)));tools.querySelector('#add-pay').lastChild.textContent=T('دفعة','Add payment');tools.querySelector('#pay-full').textContent=T('دفع كامل نقداً','Pay in full');optionsEl.querySelector('summary').textContent=T('خيارات الدفع','Payment options');draw();}
  return { el, refreshLocale, optionsEl, sync, setMode, mode: () => mode, hasIncomplete: () => rows.some(r => !r.cash || !(num(r.amount) > 0)), payload: () => rows.filter(r => num(r.amount) > 0).map(r => ({ cash_account_id: r.cash, amount: num(r.amount), ...(board&&r.method?.trim()?{method:r.method.trim()}: {}) })), total: () => rows.reduce((a, r) => a + num(r.amount), 0), reset: () => { rows.length = 0; mode = 'debt'; draw(); } };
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
