import {h,norm,warehouseLabel} from './util.js';
import {latin} from './fields.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';

const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,72}$/.test(v);
const validNumber=v=>(typeof v==='number'||typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v));
const pair=(a,b)=>a+'|'+b;
const number=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const moneyNumber=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
const byText=(a,b)=>a.localeCompare(b,'ar');
const numeric=n=>h('bdi',{dir:'ltr'},number.format(n));
const idsFor=(rows,key)=>{if(!Array.isArray(rows))throw Error('STOCK_SOURCE_INVALID');const ids=new Set();for(const r of rows){if(!idOk(r?.[key])||ids.has(r[key]))throw Error('STOCK_SOURCE_INVALID');ids.add(r[key]);}return ids;};
export function verifiedStockCatalog(data,biz){
  if(!data||typeof data.server_time!=='string'||!Number.isFinite(Date.parse(data.server_time)))throw Error('STOCK_SOURCE_INVALID');
  const scoped=(rows)=>{idsFor(rows,'id');return rows.filter(r=>r.business_id===biz);};
  const products=scoped(data.products),warehouses=scoped(data.warehouses),units=scoped(data.product_units),barcodes=scoped(data.product_barcodes),categories=scoped(data.product_categories);
  const warehousesById=new Map(warehouses.map(r=>[r.id,r])),productsById=new Map(products.map(r=>[r.id,r])),unitsByProduct=new Map(),barcodesByProduct=new Map(),sums=new Map(),totalByProduct=new Map();
  for(const r of products){if(typeof r.name!=='string'||!r.name.trim()||!validNumber(r.reorder_level_base)||Number(r.reorder_level_base)<0)throw Error('STOCK_SOURCE_INVALID');}
  for(const r of [...warehouses,...categories]){if(typeof r.name!=='string'||!r.name.trim())throw Error('STOCK_SOURCE_INVALID');}
  const unitRefs=new Map();
  for(const u of units){if(!productsById.has(u.product_id))continue;if(typeof u.unit_name!=='string'||!u.unit_name.trim()||!validNumber(u.conversion_to_base)||Number(u.conversion_to_base)<=0)throw Error('STOCK_SOURCE_INVALID');
    unitRefs.set(u.id,u);if(u.is_active===false)continue;if(!unitsByProduct.has(u.product_id))unitsByProduct.set(u.product_id,[]);unitsByProduct.get(u.product_id).push(u);
  }
  for(const list of unitsByProduct.values())list.sort((a,b)=>a.level_no-b.level_no);
  for(const b of barcodes){if(!productsById.has(b.product_id)||unitRefs.get(b.product_unit_id)?.product_id!==b.product_id||unitRefs.get(b.product_unit_id)?.is_active===false||typeof b.barcode!=='string'||!b.barcode.trim())continue;
    if(!barcodesByProduct.has(b.product_id))barcodesByProduct.set(b.product_id,[]);barcodesByProduct.get(b.product_id).push(b);
  }
  if(!Array.isArray(data.stock))throw Error('STOCK_SOURCE_INVALID');
  for(const s of data.stock){const k=pair(s?.product_id,s?.warehouse_id);if(!productsById.has(s?.product_id)||!warehousesById.has(s?.warehouse_id)||sums.has(k)||!validNumber(s?.qty_base))throw Error('STOCK_SOURCE_INVALID');sums.set(k,Number(s.qty_base));totalByProduct.set(s.product_id,(totalByProduct.get(s.product_id)||0)+Number(s.qty_base));}
  return {products:products.filter(p=>p.is_active!==false).sort((a,b)=>byText(a.name,b.name)),productsById,warehouses:warehouses.filter(w=>w.is_active!==false),categories,unitsByProduct,barcodesByProduct,sums,totalByProduct,asOf:data.server_time};
}
const countAt=(catalog,id,wh)=>wh==='all'?catalog.totalByProduct.get(id)??0:catalog.sums.get(pair(id,wh))??0;
const baseOf=units=>{const hits=units.filter(u=>u.is_base);return hits.length===1?hits[0]:null;};
function decorateStockProduct(catalog,p,wh){
  const qty=countAt(catalog,p.id,wh),units=catalog.unitsByProduct.get(p.id)||[],barcodes=catalog.barcodesByProduct.get(p.id)||[];
  return {...p,qty,units,base:baseOf(units),barcodes,low:qty<=Number(p.reorder_level_base)};
}
// An exact read-only product profile may include an inactive catalog record. Lists remain active-only.
export function exactStockProduct(catalog,id,wh){
  const product=catalog.productsById.get(id);
  return product?decorateStockProduct(catalog,product,wh):null;
}
export function stockItems(catalog,wh,{query='',category='',low=false}={}){
  const q=norm(String(query)),code=latin(String(query)).trim().toUpperCase();
  return catalog.products.map(p=>decorateStockProduct(catalog,p,wh)).filter(r=>(!category||r.category_id===category)&&(!low||r.low)&&(!q||norm(r.name).includes(q)||norm(r.sku||'').includes(q)||r.barcodes.some(b=>latin(b.barcode).toUpperCase().includes(code))));
}
export function verifiedStockCosts(rows,items){
  idsFor(rows,'product_id');const table=new Map(rows.map(r=>[r.product_id,r]));const amounts=new Map();
  for(const i of items){const r=table.get(i.id);if(!r||!validNumber(r.qty_base)||Math.abs(Number(r.qty_base)-i.qty)>1e-6||!validNumber(r.value)||(r.avg_unit_cost!==null&&!validNumber(r.avg_unit_cost)))throw Error('STOCK_COST_SCOPE_CHANGED');
    amounts.set(i.id,{value:Number(r.value),avg:r.avg_unit_cost===null?null:Number(r.avg_unit_cost)});
  }
  if(amounts.size!==table.size)throw Error('STOCK_COST_SCOPE_CHANGED');return amounts;
}
const button=(label,fn,glyph,attrs={})=>h('button',{class:'mp-outline',type:'button',onclick:fn,...attrs},glyph?icon(glyph):null,label);
const option=(value,label,selected)=>h('option',{value,selected:value===selected},label);
const stockPath=(filters,id='')=>{const q=new URLSearchParams();for(const key of ['wh','category','low','q'])if(filters[key])q.set(key,String(filters[key]));const tail=q.toString();return '#/inventory/'+(id?'quick/'+encodeURIComponent(id):'list')+(tail?'?'+tail:'');};
const row=(label,value)=>h('div',{},h('dt',{},label),h('dd',{},value));
const metric=(title,content)=>h('div',{},h('dt',{},title),h('dd',{},content));
export function mountMikyalStock({ctx,business,active,canCost,canAdjust,read,applyTheme,product,params}){
  const lifecycle=new AbortController(),signal=lifecycle.signal;
  const state={wh:params.get('wh')||'',q:(params.get('q')||'').slice(0,180),low:params.get('low')==='true',category:params.get('category')||''};
  const company=business.name,ccy=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=n=>h('bdi',{dir:'ltr'},moneyNumber.format(n),ccy?[' ',h('small',{class:'mp-currency'},ccy)]:null);
  const here=()=>active()&&!signal.aborted;let warehouseFallback=false,catalog=null,kind='loading',costKind='idle',costs=new Map(),request,costRequest;
  const more=pilotMore('ar',ctx),nav=pilotNav('inventory','ar',()=>more.showModal());
  const theme=button('',()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},document.documentElement.dataset.theme==='dark'?'sun':'moon',{class:'mp-theme','aria-label':'تبديل الوضع الداكن'});
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},company))),theme);
  const title=h('header',{class:'mp-head'}),metrics=h('dl',{class:'mp-metrics mp-stock-metrics'}),caption=h('p',{class:'muted',role:'status'}),results=h('div',{class:'mp-archive-list mp-stock-rows',id:'mp-stock-rows'});
  const query=h('input',{id:'mp-stock-query',type:'search',autocomplete:'off',value:state.q,placeholder:'الاسم أو الرمز أو الباركود',maxlength:180,oninput:()=>{state.q=query.value;keepPath();draw();}});
  const filters=h('dialog',{class:'mp-picker-sheet mp-register-period mp-stock-filter',dir:'rtl','aria-labelledby':'mp-stock-filter-title'}),tools=h('dialog',{class:'mp-picker-sheet mp-stock-tools',dir:'rtl','aria-labelledby':'mp-stock-tools-title'});
  const whSelect=h('select',{id:'mp-stock-warehouse'}),categorySelect=h('select',{id:'mp-stock-category'}),lowSelect=h('select',{id:'mp-stock-low'},option('','الكل'),option('yes','عند حد الطلب أو أقل'));
  const openFilter=button('',()=>{
    if(!catalog||kind!=='ready')return;
    whSelect.replaceChildren(...catalog.warehouses.map(w=>option(w.id,warehouseLabel(w,catalog.warehouses),state.wh)),option('all','كل المستودعات',state.wh));categorySelect.replaceChildren(option('','كل التصنيفات',state.category),...catalog.categories.map(c=>option(c.id,c.name,state.category)));lowSelect.value=state.low?'yes':'';filters.showModal();
  },'funnel',{class:'mp-theme','aria-label':'تصفية المخزون','aria-haspopup':'dialog'});
  const dialogHead=(id,label,dialog)=>h('header',{},h('h2',{id},label),button(dialog===filters?'إلغاء':'إغلاق',()=>dialog.close()));
  const controls=()=>h('div',{class:'mp-register-search mp-stock-search'},h('label',{for:query.id},'بحث في الأصناف',h('span',{class:'mp-register-searchfield'},icon('search'),query)),openFilter);
  const actions=h('div',{class:'mp-stock-window'},caption,button('إجراءات',()=>tools.showModal(),'chevron-down',{class:'mp-text-btn mp-stock-action','aria-haspopup':'dialog'}));
  const field=(label,node)=>h('label',{for:node.id},label,node);
  filters.append(dialogHead('mp-stock-filter-title','تصفية المخزون',filters),h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();if(!catalog||!here())return;const old=state.wh;state.wh=whSelect.value;warehouseFallback=false;state.category=categorySelect.value;state.low=lowSelect.value==='yes';filters.close();keepPath();if(old!==state.wh)loadCosts();else draw();}},h('p',{class:'muted'},'تعرض القائمة رصيد المستودع المختار، وما بنجمع وحدات أصناف مختلفة.'),field('المستودع',whSelect),field('التصنيف',categorySelect),field('حالة المخزون',lowSelect),h('button',{type:'submit',class:'btn mp-primary'},'تطبيق')));
  tools.append(dialogHead('mp-stock-tools-title','إجراءات المخزون',tools),h('div',{class:'mk-register-section-links'},canAdjust?h('a',{href:'#/inventory/count'},icon('clipboard-list'),'مسودات الجرد'):null,canAdjust?h('a',{href:'#/inventory/damage'},icon('package'),'تسجيل تالف'):null,h('a',{href:'#/inventory/classic'},icon('copy'),'جدول المخزون القديم'),h('a',{href:'#/items'},icon('package'),'إدارة الأصناف والباركود')));
  const notice=h('p',{class:'mp-info'},icon('info'),product?'تظهر التكلفة بس إذا بتسمح الصلاحية. متوسط تكلفة المخزون غير آخر سعر شراء.':'الأرصدة المؤكدة لا تشمل التعديلات المحلية اللي لسه ما ترحّلت.');
  const shell=h('div',{class:'mk-purchase mk-stock-board',dir:'rtl'},brand,h('div',{class:'mp-body'},title,metrics,product?results:h('section',{},controls(),actions,results),notice),h('div',{class:'mp-dock'},nav),more,filters,tools);
  function keepPath(){if(here())history.replaceState(history.state,'',stockPath(state));}
  const titleView=(name,copy,file)=>title.replaceChildren(...[product?h('a',{href:stockPath(state),class:'mp-text-btn mp-sp-back'},icon('left'),'رجوع ',h('span',{},' · المخزون')):null,h('h1',{},name),h('p',{class:'muted'},copy),file?h('a',{class:'mp-outline mp-stock-product-link',href:'#/items/file/'+encodeURIComponent(file)},'ملف الصنف الكامل'):null].filter(Boolean));
  function empty(text,retry=false){results.replaceChildren(h('div',{class:'mp-register-blank',role:'status'},h('p',{},text),retry?button('أعد التحميل',load):null,kind!=='ready'?h('a',{href:'#/inventory/classic'},'افتح جدول المخزون القديم'):null));}
  function costText(value){return costKind==='loading'?'جارٍ التحقق…':costKind==='error'?'غير متاحة الآن':value==null?'غير مسجّلة':money(value);}
  function draw(){
    openFilter.disabled=kind!=='ready';query.disabled=kind!=='ready';metrics.hidden=kind!=='ready';
    if(kind!=='ready'){
      titleView(product?'نظرة على الصنف':'المخزون','الأصناف والأرصدة حسب المستودع، مع تنبيه حد الطلب.');caption.textContent='';
      empty(kind==='loading'?'جارٍ تحميل المخزون…':kind==='offline'?'المخزون المؤكد يحتاج إنترنت. الجدول القديم يعرض بيانات الجهاز.':'ما قدرنا نتحقق من المخزون.',kind!=='loading');return;
    }
    const warehouse=state.wh==='all'?'كل المستودعات':warehouseLabel(catalog.warehouses.find(w=>w.id===state.wh),catalog.warehouses);
    if(!warehouse){titleView('المخزون','الأصناف والأرصدة حسب المستودع.');empty('المستودع المطلوب غير متاح. اختَر مستودعاً آخر.');return;}
    const all=stockItems(catalog,state.wh);
    if(product){
      const p=all.find(r=>r.id===product);if(!p){metrics.hidden=true;titleView('نظرة على الصنف',warehouse);empty('ما لقينا هالصنف ضمن الأصناف الفعّالة.');return;}
      titleView(p.name,'عرض سريع: '+warehouse+'، وليس ملف المنتج الكامل.',p.id);
      metrics.replaceChildren(...[metric('الرصيد بوحدة الأساس',[numeric(p.qty),p.base?' '+p.base.unit_name:' · وحدة الأساس غير مسجّلة']),canCost()?metric('قيمة المخزون بالتكلفة',costText(costs.get(p.id)?.value)):null].filter(Boolean));
      const content=[];if(p.base)content.push(row('وحدة الأساس',p.base.unit_name));
      for(const u of p.units.filter(u=>!u.is_base))content.push(row(u.unit_name,[numeric(Number(u.conversion_to_base)),p.base?' '+p.base.unit_name:'']));
      for(const u of p.units)if(validNumber(u.default_sale_price))content.push(row('سعر بيع '+u.unit_name,money(Number(u.default_sale_price))));
      if(canCost())content.push(row('متوسط تكلفة '+(p.base?.unit_name||'وحدة الأساس'),costText(costs.get(p.id)?.avg)));
      for(const code of p.barcodes)content.push(row('باركود '+(p.units.find(u=>u.id===code.product_unit_id)?.unit_name||''),h('bdi',{dir:'ltr'},code.barcode)));
      results.replaceChildren(h('section',{class:'mp-stock-quick'},h('div',{class:'mp-section-name'},h('h2',{},'الوحدات والأسعار')),content.length?h('dl',{class:'mp-detail-rows'},content):h('p',{class:'mp-register-blank'},'ما في وحدات وأسعار مسجّلة.')));return;
    }
    titleView('المخزون','الأصناف والأرصدة حسب المستودع، مع تنبيه حد الطلب.');caption.textContent=warehouseFallback?'المستودع السابق غير متاح. المعروض الآن: '+warehouse:warehouse+' · آخر رصيد وصل من مكيال';
    const total=costKind==='ready'?[...costs.values()].reduce((a,r)=>a+r.value,0):null;
    metrics.replaceChildren(...[canCost()?metric('قيمة المخزون بالتكلفة',costText(total)):null,metric('عند حد الطلب أو أقل',[numeric(all.filter(x=>x.low).length),' صنف'])].filter(Boolean));
    const shown=stockItems(catalog,state.wh,{query:state.q,category:state.category,low:state.low});
    if(!shown.length){empty(all.length?'ما في أصناف مطابقة للبحث أو التصفية.':'ما في أصناف فعّالة ضمن القائمة.');return;}
    results.replaceChildren(...shown.map(p=>h('a',{href:stockPath(state,p.id),class:'mp-archive-row mp-stock-row',dataset:{productId:p.id}},h('span',{class:'mp-bill-mark'},icon('package')),h('span',{class:'mp-bill-who'},h('strong',{},p.name),h('small',{},p.sku?['كود ',h('bdi',{dir:'ltr'},p.sku)]:null,p.sku&&p.base?' · ':null,p.base?.unit_name)),h('span',{class:'mp-archive-amount'},h('strong',{},numeric(p.qty)),h('small',{class:'mp-bill-state '+(p.low?'mp-stock-low':'mp-stock-ok')},icon(p.low?'triangle-alert':'check'),p.low?'عند حد الطلب':'متاح')))));
  }
  async function loadCosts(){
    costRequest?.abort();costs=new Map();if(!catalog||!canCost()){costKind='idle';draw();return;}
    const req=new AbortController();costRequest=req;const scope=state.wh;costKind='loading';draw();
    try{const data=await read('report_stock',{p_business:business.id,p_warehouse:scope==='all'?null:scope},{signal:AbortSignal.any([req.signal,signal,AbortSignal.timeout(12000)])});if(!here()||req.signal.aborted||scope!==state.wh||!canCost())return;costs=verifiedStockCosts(data,stockItems(catalog,scope));costKind='ready';draw();}
    catch{if(here()&&!req.signal.aborted){costKind='error';draw();}}
  }
  async function load(){
    request?.abort();costRequest?.abort();catalog=null;costs=new Map();const req=new AbortController();request=req;
    if(!here())return;if(!navigator.onLine){kind='offline';draw();return;}kind='loading';draw();
    try{const data=await read('sync_pull',{p_business:business.id},{signal:AbortSignal.any([req.signal,signal,AbortSignal.timeout(12000)])});if(!here()||req.signal.aborted)return;catalog=verifiedStockCatalog(data,business.id);kind='ready';
      if(state.wh!=='all'&&!catalog.warehouses.some(w=>w.id===state.wh)){if(state.wh&&product){draw();return;}warehouseFallback=!!state.wh;const defaults=catalog.warehouses.filter(w=>w.is_default);state.wh=defaults.length===1?defaults[0].id:catalog.warehouses.length===1?catalog.warehouses[0].id:'all';}
      if(state.category&&!catalog.categories.some(c=>c.id===state.category))state.category='';loadCosts();
    }catch{if(here()&&!req.signal.aborted){kind=navigator.onLine?'error':'offline';draw();}}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  shell.stockBoard={dispose(){lifecycle.abort();request?.abort();costRequest?.abort();for(const d of [more,filters,tools])if(d.open)d.close();}};load();return shell;
}
