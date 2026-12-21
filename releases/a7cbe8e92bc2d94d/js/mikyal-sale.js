import {actionIssue} from './mikyal-action-feedback.js';
import {needsMarginReview,marginReviewControls} from './mikyal-margin-review.js';
import {mikyalMark,pilotNav,pilotMore,salesRoute} from './mikyal-pilot-ui.js';
import { warehouseLabel,h,today, norm, errText } from './util.js';
import { iconEl as icon } from './icons.js';
import { rpc } from './api.js';
import * as D from './idb.js';
import * as SY from './sync.js';
import { lastPrice, rememberPrice } from './fields.js';
import { ar, en } from './mikyal-sale-copy.js';
import { productScan } from './mikyal-product-scan.js';
import { dateValid, decimal, saleDraft, salePayments, sellable } from './mikyal-sale-data.js';

const button = (text, fun, cls = '', attrs = {}, glyph) => h('button', { type:'button', class:cls, onclick:fun, ...attrs }, glyph ? icon(glyph) : null, text);
const link = (text, href, cls, glyph) => h('a', { href, class:cls }, glyph ? icon(glyph) : null, text);
const options = (rows, value, attrs) => { const s = h('select', attrs, rows.map(([id, name]) => h('option', { value:id }, name))); s.value = value; return s; };
const field = (text, elm) => h('label', { class:'ms-field' }, h('span', {}, text), elm);
const number = (v, attrs = {}) => h('input', { type:'text', inputmode:'decimal', dir:'ltr', autocomplete:'off', value:v, ...attrs });
const format = new Intl.NumberFormat('en-US', { minimumFractionDigits:2, maximumFractionDigits:6 });
const readLang = () => { try { return localStorage.getItem('mikyal.home.language') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; } };
const yesterday = () => { const d = new Date(); d.setDate(d.getDate()-1); return new Date(+d - d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
const txt = o => o == null || o === '' ? '' : String(o);
const amount = (n, currency = '') => h('bdi', { dir:'ltr', class:'ms-amount' }, typeof n === 'number' && Number.isFinite(n) ? [format.format(n), currency ? h('small',{class:'ms-money-code'},' '+currency) : null] : '–');
const selectNames = (rows, name = 'name') => rows.map(r => [r.id, r[name]]);
const priceOf = u => u.default_sale_price == null ? '' : String(u.default_sale_price);

export function mountSale(container, ctx, {
  catalog, scope, applyTheme, focus = false, sample = false, sync = SY, read = rpc,
  readOp = id => D.get('outbox', id), manageCatalog,
} = {}) {
  const biz = ctx.business;
  const scoped=r=>r?.business_id===biz, active=r=>scoped(r)&&r.is_active!==false;
  let products,productMap,unitMap,unitsOf,barcodeByCode,haystack;
  const indexCatalog = () => {
    const all=(catalog?.allProducts||catalog?.products||[]).filter(scoped);
    products=all.filter(sellable);productMap=Object.fromEntries(all.map(p=>[p.id,p]));
    const units=(catalog?.units||[]).filter(u=>active(u)&&productMap[u.product_id]);
    unitMap=Object.fromEntries(units.map(u=>[u.id,u]));unitsOf=new Map();
    for(const u of units){if(!unitsOf.has(u.product_id))unitsOf.set(u.product_id,[]);unitsOf.get(u.product_id).push(u);}
    barcodeByCode=new Map();
    for(const row of (catalog?.barcodes||[]).filter(active)){const k=txt(row.barcode);if(!barcodeByCode.has(k))barcodeByCode.set(k,[]);barcodeByCode.get(k).push(row);}
    haystack=new Map(products.map(p=>[p.id,norm(`${p.name} ${p.sku||''} ${p.sku_alt||''}`)]));
  };
  indexCatalog();
  const parties = (catalog?.parties || []).filter(p => active(p) && ['both','customer'].includes(p.party_type));
  const warehouses = (catalog?.warehouses || []).filter(active);
  const cash = (catalog?.cash || []).filter(active);
  const base = id => unitsOf.get(id)?.find(u => u.is_base) || unitsOf.get(id)?.[0];
  const currencyValue = ctx.businesses?.find(b => b.id === biz)?.currency;
  const currency = /^[A-Z]{3}$/.test(currencyValue || '') ? currencyValue : '';
  let model, lang = readLang(), t = {}, dead = false, busy = false, op = null, statusError = false, scanStop = null, overlay = null;
  let managing=false;
  let node = {}, lineNodes = new Map(), requestToken = 0;
  const priorDoc = { lang:document.documentElement.lang, dir:document.documentElement.dir, title:document.title };
  const priorLive = container.getAttribute('aria-live');
  container.removeAttribute('aria-live');
  const listeners = new AbortController();
  const root = h('div', { class:'mk-home mk-sale mk-sale-board' });
  container.replaceChildren(root);
  const network = () => navigator.onLine;
  const access = () => sync.state.pullAccess?.business === biz ? sync.state.pullAccess.permissions : scope?.business === biz ? scope.permissions : null;
  const guard = () => !access() ? 'unready' : !access().includes('sales.create') || !access().includes('sync.use') ? 'denied' : !sync.state.device || sync.state.business !== biz ? 'noDevice' : '';
  const mayManage=()=>!sample&&!!manageCatalog&&!dead&&!busy&&!op&&!guard()&&(access()||[]).includes('catalog.manage');
  const override = () => (access() || []).includes('inventory.batch_override');
  const stock = (product, wh) => { const v = catalog?.stock?.[`${product}|${wh}`]; return Number.isFinite(v) ? v : null; };
  const defaultWarehouse=()=> (warehouses.find(w=>w.is_default)||warehouses[0])?.id||'';
  const reset = () => { model = { date:today(), wh:defaultWarehouse(), customer:'', notes:'', lines:[], mode:'full', pay:[{cash:'',amount:''}], target:'', adjustment:false, fast:false, q:'' }; };
  reset();
  const announce = text => { if (node.catalogStatus) node.catalogStatus.textContent = text; };
  const error = key => { node.error.hidden = !key; node.error.textContent = key ? t[key] || key : ''; };
  const updateNetwork = () => {
    if (!node.network) return;
    const on = network();
    node.network.className = `mk-chip ${on ? 'mk-connected' : 'mk-offline'}`; node.network.hidden=on;
    node.network.replaceChildren(icon(on ? 'circle-check' : 'info'), on ? t.online : t.offline);
    if (node.save) node.save.replaceChildren(icon('check'), on ? t.save : t.saveLocal);
    updateResult();
  };
  const panel = (id, title, glyph, ...children) => h('section', { class:'ms-panel', 'aria-labelledby':id }, h('h2', { id }, h('span', {class:'ms-panel-icon'}, icon(glyph)), title), children);
  const snapshot = () => saleDraft(model.lines, model.target, { byId:productMap, unitById:unitMap });
  function addItem(product, unit) {
    if (busy || op || guard()) return;
    const p = productMap[product?.id], u = unit ? unitMap[unit.id] : base(product?.id);
    if(p&&!sellable(p))return announce(t.notForSale);
    if (!p || !u || u.product_id !== p.id) return announce(t.noUnit);
    const line = model.lines.find(l => l.product_id === p.id && l.unit_id === u.id && !l.batches?.length);
    if (line && decimal(line.qty)>0) line.qty = String(Number((decimal(line.qty)+1).toFixed(6)));
    else model.lines.push({product_id:p.id, unit_id:u.id, catalogName:p.name, qty:'1', price:priceOf(u), discount:''});
    model.q = ''; node.query.value = ''; node.matches.hidden = true;
    announce(`${t.scanned}: ${p.name} · ${u.unit_name}`);
    drawLines(); update(); if(node.picker?.open)node.picker.close();else node.query.focus();
  }
  function search() {
    const q = norm(model.q);
    if (!q && !node.picker?.open) { node.matches.hidden = true; return []; }
    const barcode=scanMatch(model.q), exact=barcode.state==='matched'?barcode:null;
    if(barcode.state==='conflict'||barcode.state==='unavailable'){node.matches.replaceChildren(h('li',{class:'ms-no-matches'},h('p',{},t.unverifiedScan)));node.matches.hidden=false;return [];}
    const matches = products.filter(p => unitsOf.has(p.id) && (!q||haystack.get(p.id)?.includes(q))).slice(0,12);
    const matchedIdentity=q&&Object.values(productMap).find(p=>[p.name,p.sku,p.sku_alt].some(v=>v&&norm(v)===q));
    const blocked=(exact&&!sellable(exact.product))||(matchedIdentity&&!sellable(matchedIdentity));
    const rows = exact&&!blocked ? [[exact.product,exact.unit], ...matches.filter(p => p.id !== exact.product.id).map(p => [p,base(p.id)])] : matches.map(p => [p,base(p.id)]);
    node.matches.replaceChildren(...rows.map(([p,u]) => h('li', {}, button(h('span', {}, h('strong', {}, p.name), h('small', {}, (!q&&node.picker?.open?[...(unitsOf.get(p.id)||[])].map(x=>x.unit_name):[p.sku,u.unit_name]).filter(Boolean).join(node.picker?.open&&!q?(lang==='ar'?' أو ':' or '):' · '))), () => addItem(p,u), 'ms-match', {}, node.picker?.open?'package':'plus'))));
    if(!rows.length){
      const unknown=model.q.trim(), isBar=/^\d{5,64}$/.test(unknown);
      const controls=mayManage()&&unknown.length>=2&&!exact&&!matchedIdentity&&!blocked?[button(t.createProduct,()=>openCatalog({action:'create',query:isBar?'':unknown,code:isBar?unknown:''}),'ms-small',{},'plus'),isBar?button(t.linkCatalogBarcode,()=>openCatalog({action:'link',code:unknown}),'ms-small',{},'scan-barcode'):null]:[];
      node.matches.append(h('li',{class:'ms-no-matches'},h('p',{},blocked?t.notForSale:t.noMatch),controls.length?h('div',{class:'ms-catalog-actions'},controls):null));
    }
    node.matches.hidden = false;
    return rows;
  }
  async function openCatalog(request) {
    if(!mayManage()||managing)return;
    managing=true;
    if(node.picker?.open){const picker=node.picker;node.picker=null;node.fast.append(node.selector);picker.close();}
    try {
      await manageCatalog(request,{active:mayManage,signal:listeners.signal,changed:(next,id,unitId)=>{
        if(!mayManage()||!next)return;
        catalog=next;indexCatalog();
        if(request.action!=='edit'&&id&&sellable(productMap[id])){addItem(productMap[id],unitId?unitMap[unitId]:undefined);}
        else {drawLines();update();announce(t.catalogSaved);node.addItem?.focus();}
      }});
    }catch{if(!dead)announce(t.catalogFailed);}
    finally{managing=false;}
  }
  const scanMatch=code=>productScan(code,{business:biz,barcodes:barcodeByCode.get(txt(code).trim())??[],productById:productMap,unitById:unitMap});
  function scanCode(code,match=scanMatch(code)) {
    if(dead||busy||op||guard())return;
    if(match.state==='unavailable'||match.state==='conflict'){
      node.matches.hidden=true;announce(t.unverifiedScan);return;
    }
    if (match.state!=='matched') { node.fast.open=true;model.q = txt(code); node.query.value = model.q; search(); announce(t.badBarcode); node.query.focus(); return; }
    addItem(match.product,match.unit);
  }
  function showDialog(title, ...content) {
    overlay?.close();
    const dialog = h('dialog', { class:'ms-dialog', 'aria-labelledby':'ms-dialog-title' });
    dialog.append(h('div', { class:'ms-dialog-title' }, h('h2',{id:'ms-dialog-title'},title), button('',()=>dialog.close(),'ms-icon',{'aria-label':t.close,'data-sheet-close':'1'},'x')), ...content);
    root.append(dialog); overlay=dialog;
    dialog.addEventListener('close', () => { if (overlay === dialog) overlay = null; dialog.remove(); }, { once:true });
    dialog.showModal(); return dialog;
  }
  function openPicker() {
    if(overlay||guard()||op||busy)return;
    const picker=showDialog(t.addItem);
    picker.classList.add('ms-item-picker');node.picker=picker;const mounted=node;
    const close=picker.querySelector('[data-sheet-close]');close.className='mk-secondary';close.replaceChildren(t.close);
    picker.append(mounted.selector);mounted.query.focus();search();
    picker.addEventListener('close',()=>{
      if(dead||mounted!==node)return;
      mounted.picker=null;
      if(!mounted.selector.isConnected)mounted.fast.append(mounted.selector);
      mounted.matches.hidden=true;
      if(!overlay)mounted.addItem.focus({preventScroll:true});
    },{once:true});
  }
  async function camera() {
    if (scanStop || busy || op) return;
    const { scanWithCamera, cameraSupported } = await import('./scanner.js');
    if (dead || scanStop || busy || op) return;
    if (!cameraSupported()) { announce(t.scanUnsupported); node.query.focus(); return; }
    if(node.picker?.open){const finder=node.picker;node.picker=null;node.fast.append(node.selector);finder.close();}
    const signal = new AbortController(); scanStop = () => signal.abort();
    try {
      await scanWithCamera(scanCode, { signal:signal.signal, show: video => showDialog(t.scanTitle, h('p',{},t.scanHelp), video), error: () => { announce(t.scanDenied); node.fast.open=true; node.query.focus(); } });
    } finally { scanStop = null; }
  }
  async function batches(line) {
    if (!network()) return error('batchOffline');
    if (!override() || guard() || op || busy) return;
    const unit = unitMap[line.unit_id], qty = decimal(line.qty);
    if (!(qty > 0) || !unit) return error('invalidQty');
    const scopeKey = `${model.wh}|${model.date}|${line.unit_id}|${line.qty}`;
    let result;
    try { result = await read('list_batches', {p_business:biz, p_product:line.product_id, p_warehouse:model.wh, p_date:model.date}); }
    catch { if (!dead) error('batchError'); return; }
    if (dead || !root.isConnected || op || busy || !model.lines.includes(line) || scopeKey !== `${model.wh}|${model.date}|${line.unit_id}|${line.qty}`) return;
    if (!Array.isArray(result)) return error('batchError');
    const needs = Number((qty * unit.conversion_to_base).toFixed(6));
    if (!result.length) return error('batchEmpty');
    const entries = result.filter(b=>!b.is_void && b.batch_id && Number(b.remaining)>0).map(b => {
      const v = line.batches?.find(x=>x.batch_id===b.batch_id)?.qty_base ?? '';
      return [b, number(v, {'aria-label':`${t.batchInput}: ${b.code || b.date}`})];
    });
    if (!entries.length) return error('batchEmpty');
    const reason = h('input', { type:'text', value:line.reason || '', maxlength:500 });
    const alert = h('p', { class:'ms-error', role:'alert', hidden:true });
    const dialog = showDialog(t.batchTitle, h('p',{},t.batchExplain), h('p',{}, t.batchQty, ': ', amount(needs)),
      h('div',{class:'ms-batch-list'},entries.map(([b,input]) => h('div', {class:'ms-batch-row'}, h('div',{},h('bdi',{},b.code || b.date),h('small',{},t.batchLeft,': ',amount(Number(b.remaining)))),field(t.batchInput,input)))), field(t.batchReason,reason), alert,
      h('div',{class:'ms-dialog-actions'}, button(t.batchClear,()=>{ line.batches=null; line.reason=''; dialog.close(); drawLines(); update(); },'mk-secondary'),
        button(t.batchSave,()=>{
          const checked = entries.map(([b,input])=>[b,input.value.trim()==='' ? 0 : decimal(input.value)]);
          const ok = checked.every(([b,v])=>v!==null && v<=Number(b.remaining));
          const sum = checked.reduce((n,[,v])=>n+v,0);
          if (!ok || Math.abs(sum-needs)>1e-7 || reason.value.trim().length<3) { alert.hidden=false; alert.textContent=t.invalidBatch; return; }
          line.batches=checked.filter(([,v])=>v>0).map(([b,v])=>({batch_id:b.batch_id,qty_base:v})); line.reason=reason.value.trim();
          dialog.close(); error(''); drawLines(); update();
        },'mk-primary')));
  }
  function drawLines() {
    lineNodes = new Map();
    node.count.textContent = t.count(model.lines.length);
    if(node.catalogEdits){
      const ids=[...new Set(model.lines.map(l=>l.product_id))].filter(id=>productMap[id]);
      node.catalogEdits.replaceChildren(...(mayManage()?ids.map(id=>button(`${t.editProduct}: ${productMap[id].name}`,()=>openCatalog({action:'edit',id,lockedUnits:model.lines.filter(l=>l.product_id===id).map(l=>l.unit_id)}),'ms-small',{},'package')):[]));
      node.catalogEdits.hidden=!node.catalogEdits.childElementCount;
    }
    if (!model.lines.length) {
      node.lines.replaceChildren(h('div',{class:'ms-empty'},h('span',{},icon('package')),h('strong',{},t.empty),h('p',{},t.emptyHint))); return;
    }
    node.lines.replaceChildren(...model.lines.map((l,i)=>{
      const p=productMap[l.product_id]; const u=unitMap[l.unit_id];
      const name=p?.name||l.catalogName||t.missingDraftProduct;
      const stockMemo=h('small',{class:'ms-stock'}), low=h('small',{class:'ms-stock-low',hidden:true}), ext=h('span',{},amount(null)), nameLabel=`${name} · ${i+1}`;
      const unitSelect=options(selectNames([...(unitsOf.get(l.product_id)||[])].sort((a,b)=>b.conversion_to_base-a.conversion_to_base),'unit_name'),l.unit_id, {'aria-label':`${t.unit}: ${nameLabel}`, onchange:e=>{
        l.unit_id=e.target.value; l.price=priceOf(unitMap[l.unit_id]); l.batches=null; l.reason=''; drawLines(); update(); lineNodes.get(l)?.unitSelect.focus();
      }});
      const prev=lastPrice('sale',l.product_id,u?.id,model.customer);
      const qty=number(l.qty,{'aria-label':`${t.qty}: ${nameLabel}`,oninput:e=>{l.qty=e.target.value; l.batches=null; l.reason=''; batchState.hidden=true; update();}});
      const price=number(l.price,{'aria-label':`${t.price}: ${nameLabel}`,oninput:e=>{l.price=e.target.value;update();}});
      const disc=number(l.discount,{'aria-label':`${t.discount}: ${nameLabel}`,placeholder:'0',oninput:e=>{l.discount=e.target.value;update();}});
      const batchState=h('span',{ class:'mk-chip',hidden:!l.batches?.length },t.manualBatch);
      lineNodes.set(l,{ low, ext, stockMemo, unitSelect, qty, price, disc });
      return h('article',{class:'ms-line','aria-label':nameLabel},
        h('div',{class:'ms-line-head'},h('div',{class:'ms-item-name'},h('span',{class:'ms-item-icon'},icon('package')),h('div',{},h('strong',{},name),p?.sku ? h('bdi',{class:'ms-sku',dir:'ltr'},p.sku) : null)),
          h('div',{class:'ms-line-end'},h('div',{class:'ms-extended'},h('small',{},t.lineTotal),ext),button('',()=>{ model.lines.splice(i,1); drawLines(); update(); (node.fast.open?node.query:node.addItem).focus(); },'ms-icon ms-remove',{'aria-label':`${t.remove}: ${nameLabel}`},'trash'))),
        h('div',{class:'ms-line-fields'},field(t.unit,unitSelect),field(t.qty,qty),field(t.price,price),field(t.discount,disc)),
        h('div',{class:'ms-line-meta'},stockMemo,p&&!sellable(p)?h('small',{class:'ms-warning'},t.notForSale):null, override() ? button(t.chooseBatch,()=>batches(l),'ms-small',{},'layers') : null,
          Number.isFinite(prev) && prev>=0 ? button(`${t.lastPrice} ${format.format(prev)}`,()=>{l.price=String(prev);price.value=l.price;update();},'ms-small') : null, batchState), low);
    }));
  }
  function drawPayment() {
    node.modes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===model.mode)));
    node.paymentHelp.textContent = model.mode==='full' ? t.payFull : model.mode==='partial' ? t.payPartial : t.payDebt;
    node.payRows.replaceChildren(...(model.mode==='debt' ? [] : model.pay).map((p,i) => {
      const id=`ms-account-${i}`;
      const pick=options([['',t.chooseAccount],...selectNames(cash)],p.cash,{id,onchange:e=>{p.cash=e.target.value;update();}});
      const val=number(p.amount,{'aria-label':`${t.amount} ${i + 1}`,oninput:e=>{p.amount=e.target.value;update();}});
      return h('div',{class:'ms-pay-row'},field(t.account,pick),model.mode==='partial' ? field(i===0?t.amount:t.extraAmount,val) : null,
        model.mode==='partial' && model.pay.length>1 ? button('',()=>{model.pay.splice(i,1);drawPayment();update();node.payRows.querySelector('select')?.focus();},'ms-icon',{'aria-label':`${t.remove} ${t.payment} ${i+1}`},'trash') : null);
    }));
    node.accountsEmpty.hidden = model.mode==='debt' || cash.length>0;
    node.addPayment.hidden = model.mode!=='partial' || !cash.length;
  }
  function update() {
    if (!node.lines || op || busy) return;
    const calc=snapshot();
    const pay = !calc.error ? salePayments(model.mode,model.pay,calc.total,cash) : null;
    const rowsUsable = model.mode==='debt' || model.mode==='full' || model.pay.every(p=>decimal(p.amount)!==null);
    const entered = calc.error || !rowsUsable ? null : model.mode==='full' ? (model.pay[0]?.cash ? calc.total : null) : model.mode==='debt' ? 0 : Number(model.pay.reduce((n,p)=>n+decimal(p.amount),0).toFixed(6));
    const values=[calc.total,entered,entered===null ? null : Number(Math.max(0,calc.total-entered).toFixed(6))];
    node.values.forEach((el,i)=>el.replaceChildren(amount(values[i],currency)));
    node.quickAmount.replaceChildren(amount(calc.total,currency));
    node.quickAmount.hidden=!model.lines.length;
    node.dating.hidden = !dateValid(model.date) || model.date>=today();
    const expected=new Map();
    for (const l of model.lines) { const q=decimal(l.qty), u=unitMap[l.unit_id]; if (q && u) expected.set(l.product_id,(expected.get(l.product_id)||0)+q*u.conversion_to_base); }
    for (const [l,v] of lineNodes) {
      const available=stock(l.product_id,model.wh), baseUnit=base(l.product_id);
      const q=decimal(l.qty), p=decimal(l.price), d=l.discount==='' ? 0 : decimal(l.discount,2);
      v.ext.replaceChildren(amount(q>0 && p!==null && d!==null && q*p>=d ? q*p-d : null,currency));
      v.stockMemo.replaceChildren(...(available===null ? [t.stockUnknown] : [t.stock,': ',h('bdi',{},fmtQty(available)),' ',baseUnit?.unit_name || '']));
      v.low.hidden = available===null || expected.get(l.product_id)<=available+1e-7;
      v.low.textContent = t.low;
    }
    node.save.disabled=!!guard();
    node.adjustment.hidden=!model.adjustment;
    node.adjustBtn.setAttribute('aria-expanded',String(model.adjustment));
    const relevant = [calc.error,pay?.error];
    if (node.error.dataset.validation && !relevant.includes(node.error.dataset.validation)) { node.error.dataset.validation=''; error(''); }
  }
  const fmtQty = v => new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(v);
  function review() {
    const g=guard(); if (g) return {error:g};
    if (!dateValid(model.date)) return {error:'invalidDate',focus:node.date};
    if (!warehouses.some(w=>w.id===model.wh)) return {error:'invalidWarehouse',focus:node.wh};
    if (model.customer && !parties.some(c=>c.id===model.customer)) return {error:'invalidCustomer',focus:node.customer};
    const calc=snapshot();
    if (calc.error) {
      const l=lineNodes.get(calc.line); const map={notForSale:l?.unitSelect,invalidUnit:l?.unitSelect, invalidQty:l?.qty, invalidPrice:l?.price, invalidDiscount:l?.disc};
      return {...calc, focus:map[calc.error] || (calc.error==='invalidTarget' ? node.target : node.addItem)};
    }
    if (!override() && calc.items.some(i=>i.batches?.length)) return {error:'denied'};
    const pay=salePayments(model.mode,model.pay,calc.total,cash);
    if (pay.error) return {...pay,focus:node.payRows.querySelector('select') || node.modes.querySelector('button')};
    if (!model.customer && pay.paid<calc.total) return {error:'walkinPayment',focus:node.customer};
    return { total:calc.total, paid:pay.paid, payload:{date:model.date,warehouse_id:model.wh,customer_id:model.customer || null,items:calc.items,payments:pay.payments,notes:model.notes.trim()} };
  }
  async function store(ev) {
    ev.preventDefault();
    if (busy || op || dead) return;
    const check=review();
    if (check.error) { node.error.dataset.validation=check.error; error(check.error); if(check.focus){check.focus.setAttribute('aria-invalid','true');check.focus.focus();} return; }
    node.error.dataset.validation=''; error('');
    const okLabel=lang==='ar'?'تأكيد وحفظ':'Confirm and save';
    const details=(label,value)=>h('div',{},h('dt',{},label),h('dd',{},value));
    // Show the validated draft, including any invoice discount distributed across the lines.
    const rows=check.payload.items.map(item=>h('li',{class:'ms-review-item'},
      h('strong',{},productMap[item.product_id].name),
      h('dl',{},details(t.unit,unitMap[item.unit_id].unit_name),
        details(t.qty,h('bdi',{dir:'ltr'},fmtQty(item.qty))),
        details(t.price,amount(item.price,currency)),
        details(t.lineTotal,amount(item.qty*item.price-item.discount,currency)))));
    const confirmation=showDialog(lang==='ar'?'راجع الفاتورة قبل الحفظ':'Review invoice before saving',
      h('section',{class:'ms-review-items','aria-labelledby':'ms-review-items-title'},
        h('h3',{id:'ms-review-items-title'},t.items),h('ul',{class:'ms-review-list',role:'list'},rows)),
      h('dl',{class:'ms-review-balance'},details(t.total,amount(check.total,currency)),details(t.paid,amount(check.paid,currency)),details(t.remaining,amount(Math.max(0,Number((check.total-check.paid).toFixed(6))),currency))),
      h('p',{},lang==='ar'?'الحفظ على الجهاز أولًا. ما بنقول إنها تسجّلت إلا بعد تأكيد مكيال.':'Saved on this device first. Only the server can confirm posting.'));
    if(!confirmation)return;
    const cancel=confirmation.querySelector('[data-sheet-close]');cancel.replaceChildren(lang==='ar'?'إلغاء':'Cancel');cancel.className='mk-secondary';cancel.setAttribute('aria-label',lang==='ar'?'إلغاء':'Cancel');
    const saveBtn=button(okLabel,ev=>commit(check,ev.currentTarget,confirmation),'mk-primary',{id:'ms-confirm','data-action-progress':lang==='ar'?'جارٍ حفظ الفاتورة…':'Saving invoice…'});
    confirmation.addEventListener('cancel',ev=>{if(busy)ev.preventDefault();});
    confirmation.append(h('div',{class:'ms-pilot-dialog-actions'},saveBtn));
  }
  async function commit(check,button,confirmation) {
    if(busy||op||dead)return;
    const current=review();
    if(current.error){actionIssue(button,t[current.error]||current.error,lang==='ar'?'ارجع وعدّل تفاصيل الفاتورة قبل ما تحفظ.':'Go back and fix the invoice details before saving.');return;}
    check=current;busy=true;
    node.formFields.disabled=true; node.save.disabled=true;const back=confirmation.querySelector('[data-sheet-close]');back.disabled=true;button.disabled=true;
    // Existing single sale pipeline. Await the durable outbox write separately from transport.
    try { op=await sync.enqueue('sale',check.payload,`${t.title} ${format.format(check.total)}`); }
    catch { if (!dead)actionIssue(button,t.localError,lang==='ar'?'افحص سجل الجهاز والمساحة المتاحة قبل المحاولة.':'Check Device activity and free storage before trying again.'); }
    finally {busy=false;back.disabled=false;button.disabled=false;if (!dead && !op) {node.formFields.disabled=false;update();}}
    if (!op) return;
    confirmation.close();
    if (!dead) { updateResult(); updateNetwork(); node.statusTitle?.focus(); refreshResult(); }
    // Any delivery exception leaves the SAME operation in the outbox. No second enqueue.
    Promise.resolve().then(()=>sync.flush()).then(refreshResult,refreshResult);
  }
  async function refreshResult() {
    if (dead || !op?.op_id) return;
    const id=op.op_id, token=++requestToken;
    let result;
    try { result=await readOp(id); }
    catch { if (!dead && token===requestToken && op?.op_id===id) {statusError=true;updateResult();} return; }
    if (dead || token!==requestToken || op?.op_id!==id) return;
    if (result?.business_id===biz && result.type==='sale') {
      const firstConfirmation=op.status!=='processed' && result.status==='processed';
      op=result; statusError=false;
      if (firstConfirmation) for (const item of op.payload.items) rememberPrice('sale',item.product_id,item.unit_id,item.price,model.customer);
    } else if (op.status!=='processed') statusError=true;
    updateResult();
  }
  async function openPosted(btn) {
    if (!network() || op?.status!=='processed' || !op.result?.id || sync.state.business!==biz) return;
    btn.disabled=true;
    const id=op.result.id;
    try {
      const {openVerifiedSaleCopy,copyErrorText}=await import('./mikyal-copy.js');
      if(dead)return;
      try {await openVerifiedSaleCopy({business:biz,id,host:root,lang,read,signal:listeners.signal});}
      catch(e){if(!dead)actionIssue(btn,copyErrorText(e,lang),lang==='ar'?'تأكد من الاتصال وافتح الفاتورة من جديد.':'Check your connection and reopen the invoice.');}
    } catch {if(!dead)actionIssue(btn,t.outputError,lang==='ar'?'أعد فتح الفاتورة قبل المحاولة.':'Reopen the invoice before trying again.');}
    finally {btn.disabled=false;}
  }
  function updateResult() {
    if (!node.statusTitle || !op) return;
    const kind = op.status;
    const confirmed=kind==='processed' && !!op.result?.id;
    const key = confirmed ? 'posted' : kind==='conflict' ? 'review' : kind==='rejected' ? 'rejected' : kind==='discarded' ? 'discarded' : statusError || kind==='processed' ? 'storedUnknown' : kind==='sending' ? 'sending' : 'queued';
    const margin=needsMarginReview(op)&&access()?.includes('cashier.workspace');
    if (node.receipt.dataset.state !== key || node.receipt.dataset.doc !== (op.result?.doc_no || '') || node.receipt.dataset.network !== String(network()) || node.receipt.dataset.operation !== op.op_id) {
      node.receipt.dataset.operation=op.op_id;
      node.receipt.dataset.state=key; node.receipt.dataset.doc=op.result?.doc_no || ''; node.receipt.dataset.network=String(network());
      node.statusTitle.replaceChildren(...[icon(confirmed ? 'circle-check' : ['review','rejected','discarded'].includes(key) ? 'triangle-alert' : 'info'),margin?(lang==='ar'?'موافقة المالك مطلوبة':'Owner approval needed'):t[key],confirmed && op.result.doc_no ? h('bdi',{},`#${op.result.doc_no}`) : null].filter(x=>x!=null));
      node.resultNote.replaceChildren(...[confirmed && typeof op.result.total === 'number' ? amount(op.result.total,currency) : null,
        confirmed && op.result.reallocated?.length ? h('span',{},lang==='ar' ? 'أعاد الخادم احتساب كلفة فواتير لاحقة بسبب تاريخ هذه الفاتورة.' : 'The server recalculated later invoice costs because of this sale’s date.') : null,
        !margin && ['review','rejected'].includes(key) && lang==='ar' && op.error_code ? h('span',{},errText({message:op.error_code})) : null].filter(Boolean));
      if(margin){
        const source=op;
        node.resultNote.append(marginReviewControls({op:source,lang:()=>lang,read,business:biz,active:()=>!dead&&op?.op_id===source.op_id&&!guard(),retry:async old=>{
          const next=await sync.retry(old);if(!next||dead||op?.op_id!==old.op_id)return;
          op=next;updateResult();Promise.resolve().then(()=>sync.flush()).then(refreshResult,refreshResult);
        }}));
      }
      node.resultActions.replaceChildren(...[
        confirmed && network() ? button(t.output, e=>openPosted(e.currentTarget),'mk-secondary',{},'receipt') : null,
        !confirmed ? link(t.sync,'#/sync','mk-secondary','refresh-cw') : null,
        button(t.newSale,()=>{op=null;statusError=false;reset();draw();root.querySelector('h1')?.focus();},'mk-secondary',{},'plus')].filter(Boolean));
    }
    node.receipt.hidden=false; node.storeStatus.textContent=''; node.save.hidden=true; node.quickAmount.hidden=true;
    node.formFields.disabled=true;
    node.stage.textContent=confirmed ? t.posted : ['review','rejected','discarded'].includes(key) ? t.review : t[key];
  }
  function draw() {
    t=lang==='en' ? en : ar; root.lang=lang; root.dir=lang==='en' ? 'ltr' : 'rtl';
    document.documentElement.lang=root.lang; document.documentElement.dir=root.dir; document.title=`${t.title} | ${lang==='ar'?'مكيال':'Mikyal'}`;
    const theme=()=>document.documentElement.dataset.theme==='dark';
    const styleBtn=button('',()=>{const v=theme()?'light':'dark';applyTheme?.(v);try{localStorage.setItem('theme',v);}catch{}styleBtn.setAttribute('aria-label',theme()?t.light:t.dark);styleBtn.replaceChildren(icon(theme()?'sun':'moon'));},'mk-icon-btn',{'aria-label':theme()?t.light:t.dark},theme()?'sun':'moon');
    node={}; node.network=h('span',{class:'mk-chip'}); node.stage=h('span',{class:'mk-chip ms-draft'},t.draft);
    const header=h('header',{class:'ms-header'},h('div',{class:'ms-header-inner'},
      h('div',{class:'ms-tools'},h('span',{class:'ms-brand-icon mk-reg-mark'},mikyalMark()),h('span',{class:'ms-brand-id'},h('strong',{class:'ms-brand-name'},lang==='ar'?'مكيال':'Mikyal'),h('small',{},ctx.businesses?.find(b=>b.id===biz)?.name))),
      h('div',{class:'ms-tools'},node.network,styleBtn)));
    const more=pilotMore(lang,{...ctx,perms:access()||[]},{canChangeLanguage:()=>!busy&&!overlay,onLanguage:(next,sheet)=>{sheet.close();lang=next;draw();root.querySelector('.mk-pill-nav button')?.focus();}});
    let fromMore;const nav=pilotNav('sales',lang,e=>{fromMore=e.currentTarget;more.openMore(e.currentTarget);});
    more.addEventListener('close',()=>fromMore?.focus({preventScroll:true}));
    const title=h('div',{class:'ms-hero'},h('h1',{tabindex:'-1'},t.title),h('p',{},t.subtitle),h('div',{class:'ms-statusrow ms-sr'},node.stage,sample ? h('span',{class:'mk-chip ms-sample'},t.sample) : null));
    const tabs=h('nav',{class:'ms-board-tabs','aria-label':t.invoices},h('span',{'aria-current':'page'},t.newTab),link(t.postedTab,salesRoute(),''));
    const shell=h('main',{class:'ms-shell'},title,tabs);
    const blocked=guard();
    if (blocked) { shell.append(h('section',{class:'ms-panel ms-block',role:'status'},icon('info'),h('p',{},t[blocked]),link(t.home,'#/dashboard','mk-secondary')));root.replaceChildren(header,nav,shell,more);updateNetwork();return; }
    node.error=h('p',{class:'ms-error',role:'alert',hidden:true}); node.dating=h('p',{class:'ms-help ms-warning',hidden:true},t.backdate);
    node.date=h('input',{type:'date',min:'0001-01-01',max:'2999-12-31',value:model.date,oninput:e=>{model.date=e.target.value;clearBatches();update();}});
    const dateText=h('small',{class:'ms-help'});
    const showDate=()=>{dateText.textContent=lang==='ar'&&dateValid(model.date)?new Intl.DateTimeFormat('ar-PS-u-ca-gregory-nu-arab',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(model.date+'T12:00:00Z')):'';};
    const setDate=v=>{model.date=v;node.date.value=v;clearBatches();showDate();update();};
    node.date.addEventListener('input',showDate);showDate();
    const clearBatches=()=>{ if (model.lines.some(l=>l.batches?.length)) {for (const l of model.lines){l.batches=null;l.reason='';}drawLines();} };
    node.wh=options([['',t.pickWarehouse],...warehouses.map(w=>[w.id,warehouseLabel(w,warehouses)])],model.wh,{onchange:e=>{model.wh=e.target.value;clearBatches();update();}});
    node.customer=options([['',t.walkin],...selectNames(parties)],model.customer,{onchange:e=>{model.customer=e.target.value;drawLines();update();}});
    node.query=h('input',{type:'search',id:'ms-search',value:model.q,placeholder:t.search,autocomplete:'off',spellcheck:'false','aria-label':t.searchLabel,'aria-describedby':'ms-catalog-help',onpaste:e=>{const code=e.clipboardData?.getData('text'),hit=scanMatch(code);if(hit.state!=='missing'){e.preventDefault();scanCode(code,hit);}},oninput:e=>{model.q=e.target.value;search();},onkeydown:e=>{
      if (e.key==='Escape') {if(node.picker?.open)return;node.matches.hidden=true;return;}
      if (e.key==='ArrowDown' && !node.matches.hidden) {const first=node.matches.querySelector('button');if(first){e.preventDefault();first.focus();}return;}
      if (e.key!=='Enter' || e.isComposing) return;
      e.preventDefault(); if (!model.q.trim()) return;
      const hit=scanMatch(model.q); if(hit.state!=='missing')return scanCode(model.q,hit);
      const rows=search(); if (rows.length===1) {addItem(...rows[0]);return;}
      node.matches.querySelector('button')?.focus();
    }});
    node.matches=h('ul',{class:'ms-matches',hidden:true,onkeydown:e=>{
      if(e.key==='Escape'){if(node.picker?.open)return;node.matches.hidden=true;node.query.focus();return;}
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      const next=e.target.closest('li')?.[e.key==='ArrowDown'?'nextElementSibling':'previousElementSibling']?.querySelector('button');
      e.preventDefault(); (next||node.query).focus();
    }});
    node.catalogStatus=h('p',{class:'ms-sr',role:'status'});
    node.lines=h('div',{class:'ms-lines'}); node.count=h('span',{class:'mk-chip'});
    node.addItem=button(t.addItem,openPicker,'ms-add-item',{'aria-haspopup':'dialog'},'plus');
    node.selector=h('div',{class:'ms-selector'},h('label',{class:'ms-search'},h('span',{class:'ms-pick-label'},t.query),node.query),button(t.scan,camera,'mk-secondary',{'aria-label':t.scanLabel},'scan-barcode'),node.matches);
    node.catalogEdits=h('div',{class:'ms-catalog-actions',hidden:true});
    node.fast=h('details',{class:'ms-fast',open:model.fast,ontoggle:e=>{model.fast=e.currentTarget.open;if(model.fast&&!node.picker){node.query.focus();search();}}},h('summary',{},t.fast),node.selector,node.catalogEdits);
    const items=panel('ms-items',t.items,'package',node.lines,node.fast,h('p',{id:'ms-catalog-help',class:'ms-sr'},products.length?t.catalogHelp:t.noCatalog),node.catalogStatus);
    items.querySelector('h2').append(node.addItem,node.count);node.count.classList.add('ms-sr');
    const notes=h('input',{type:'text',maxlength:500,value:model.notes,oninput:e=>{model.notes=e.target.value;}});
    const detailTools=h('details',{class:'ms-date-tools'},h('summary',{},t.dateOptions),dateText,h('div',{class:'ms-date-actions'},button(t.today,()=>setDate(today()),'ms-small'),button(t.yesterday,()=>setDate(yesterday()),'ms-small')));
    const details=panel('ms-details',t.details,'calendar',h('div',{class:'ms-detail-fields'},field(t.customer,node.customer),field(t.warehouse,node.wh),field(t.date,node.date),field(t.optionalNote,notes)),node.dating);details.querySelector('h2').append(detailTools);
    node.modes=h('div',{class:'ms-modes',role:'group','aria-label':t.payment},['full','partial','debt'].map(mode=>button(t[mode],()=>{if(model.mode===mode)return; const old=model.pay[0]?.cash || '';model.mode=mode;model.pay=mode==='debt'?[]:[{cash:old,amount:''}];drawPayment();update();},'',{dataset:{mode},'aria-pressed':'false'})));
    node.paymentHelp=h('p',{class:'ms-help'}); node.accountsEmpty=h('p',{class:'ms-help ms-warning',hidden:true},t.noAccounts);
    node.payRows=h('div',{class:'ms-pay-rows'});
    node.addPayment=button(t.paymentAdd,()=>{model.pay.push({cash:'',amount:''});drawPayment();update();node.payRows.querySelector('.ms-pay-row:last-child select')?.focus();},'ms-small',{},'plus');
    const payment=panel('ms-payment',t.payNow,'wallet',node.payRows,node.accountsEmpty);
    node.adjustBtn=button(t.discounts,()=>{model.adjustment=!model.adjustment;if(!model.adjustment){model.target='';node.target.value='';}update();if(model.adjustment)node.target.focus();},'ms-small',{'aria-controls':'ms-adjustment','aria-expanded':'false'},'tag');
    node.target=number(model.target,{oninput:e=>{model.target=e.target.value;update();}});
    node.adjustment=h('div',{id:'ms-adjustment',hidden:true},field(t.invoiceDiscount,node.target));
    node.values=[t.total,t.paid,t.remaining].map(()=>h('dd'));
    node.save=h('button',{class:'mk-primary ms-save',type:'submit',form:'ms-sale-form',id:'ms-save'});
    node.quickAmount=h('div',{class:'ms-quick-amount','aria-hidden':'true'});
    node.storeStatus=h('p',{class:'ms-help',role:'status'});
    node.statusTitle=h('p',{class:'ms-result-title',role:'status',tabindex:'-1'});node.resultNote=h('div',{class:'ms-result-note'});node.resultActions=h('div',{class:'ms-result-actions'});
    node.receipt=h('section',{class:'ms-result',hidden:true},node.statusTitle,node.resultNote,node.resultActions);
    const summary=panel('ms-summary',t.summary,'receipt',h('dl',{class:'ms-totals'},[t.total,t.paid,t.remaining].map((label,i)=>h('div',{class:i===1?'ms-sr':''},h('dt',{},label),node.values[i]))),h('details',{class:'ms-pay-options'},h('summary',{},t.payOptions),node.modes,node.paymentHelp,node.addPayment,node.adjustBtn,node.adjustment,h('p',{class:'ms-help'},t.due)),h('p',{class:'ms-board-info'},icon('info'),t.autoNumber));
    // Include controls in one form; Enter in catalog search never submits the invoice.
    node.formFields=h('fieldset',{class:'ms-form-fields',disabled:!!op || busy},details,items,h('div',{class:'ms-right'},payment,summary));
    const clearInvalid=e=>e.target.removeAttribute('aria-invalid');
    const form=h('form',{id:'ms-sale-form',onsubmit:store,oninput:clearInvalid,onchange:clearInvalid,novalidate:true},node.formFields,h('div',{class:'ms-commit'},h('div',{class:'ms-commit-bar'},node.quickAmount,node.save),node.error,node.storeStatus,node.receipt));
    shell.append(form);root.replaceChildren(header,nav,shell,more);
    drawLines();drawPayment();update();updateNetwork();if(model.q && !op && node.fast.open)search();
  }
  const changed=()=>!op&&!busy&&!!(model.lines.length||model.customer||model.notes||model.mode!=='full'||model.adjustment||model.date!==today()||model.wh!==defaultWarehouse()||model.pay.some(p=>p.cash||p.amount));
  function askLeave(go){
    if(overlay)return;
    const ask=showDialog(lang==='ar'?'في تغييرات ما انحفظت':'Unsaved changes',h('p',{},lang==='ar'?'إذا طلعت، التغييرات اللي في هالمسوّدة ما بتنحفظ.':'Leaving this page discards the unsaved draft.'));
    if(!ask)return;ask.append(h('div',{class:'ms-pilot-dialog-actions'},button(lang==='ar'?'كمّل التعديل':'Keep editing',()=>ask.close(),'mk-primary'),button(lang==='ar'?'اطلع بدون حفظ':'Leave without saving',()=>{ask.close();reset();go();},'mk-secondary')));
  }
  root.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#/"]');if(!a||a.getAttribute('href')===location.hash||!changed()||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
    e.preventDefault();askLeave(()=>{location.hash=a.hash;});
  },{capture:true,signal:listeners.signal});
  window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue='';}},{signal:listeners.signal});
  draw();
  if (focus) root.querySelector('h1')?.focus({preventScroll:true});
  let lastGuard=guard(), lastOverride=override();
  window.addEventListener('syncstate',()=>{if(dead)return;const g=guard(),o=override();if((g!==lastGuard || o!==lastOverride) && !busy && !op){lastGuard=g;lastOverride=o;draw();}updateNetwork();refreshResult();},{signal:listeners.signal});
  for (const e of ['online','offline']) window.addEventListener(e,updateNetwork,{signal:listeners.signal});
  return { hasUnsaved:changed, askLeave, dispose(){dead=true; listeners.abort(); scanStop?.(); overlay?.close(); root.remove();
    document.documentElement.lang=priorDoc.lang; document.documentElement.dir=priorDoc.dir; document.title=priorDoc.title;
    if (priorLive!==null) container.setAttribute('aria-live',priorLive);
  } };
}
