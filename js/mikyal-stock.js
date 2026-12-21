import { currentLanguage, mkText } from './mikyal-more.js';
import { productScan } from './mikyal-product-scan.js';
import {h,norm,warehouseLabel, loadingSkeleton } from './util.js';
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
  const lang=currentLanguage(),dir=lang==='en'?'ltr':'rtl',T=(ar,en)=>mkText(ar,en,lang);
  const lifecycle=new AbortController(),signal=lifecycle.signal;
  const state={wh:params.get('wh')||'',q:(params.get('q')||'').slice(0,180),low:params.get('low')==='true',category:params.get('category')||''};
  const company=business.name,ccy=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=n=>h('bdi',{dir:'ltr'},moneyNumber.format(n),ccy?[' ',h('small',{class:'mp-currency'},ccy)]:null);
  const here=()=>active()&&!signal.aborted;let warehouseFallback=false,catalog=null,kind='loading',costKind='idle',costs=new Map(),request,costRequest;
  const more=pilotMore(lang,ctx,{onLanguage:(_next,sheet)=>{sheet.close();window.dispatchEvent(new Event('mikyal:refresh-stock'));}}),nav=pilotNav('inventory',lang,e=>more.openMore(e.currentTarget));
  const theme=button('',()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},document.documentElement.dataset.theme==='dark'?'sun':'moon',{class:'mp-theme','aria-label':T('تبديل الوضع الداكن',"Toggle color theme")});
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},T('مكيال',"Mikyal")),h('small',{},company))),theme);
  const title=h('header',{class:'mp-head'}),metrics=h('dl',{class:'mp-metrics mp-stock-metrics'}),caption=h('p',{class:'muted',role:'status'}),results=h('div',{class:'mp-archive-list mp-stock-rows',id:'mp-stock-rows'});
  const query=h('input',{id:'mp-stock-query',type:'search',autocomplete:'off',value:state.q,placeholder:T('الاسم أو الرمز أو الباركود',"Name, code or barcode"),maxlength:180,oninput:()=>{state.q=query.value;keepPath();draw();}});
  function openScanned(code){
    if(!here()||kind!=='ready'||!catalog||typeof code!=='string'||!code.trim())return false;
    const barcodes=[...catalog.barcodesByProduct.values()].flat();
    const match=productScan(code,{business:business.id,barcodes,productById:Object.fromEntries(catalog.productsById),unitById:{},unitRequired:false});
    if(match.state!=='matched'||!stockItems(catalog,state.wh,{category:state.category,low:state.low}).some(p=>p.id===match.product.id))return false;
    state.q=code.trim();location.hash=stockPath(state,match.product.id);return true;
  }
  query.addEventListener('paste',e=>{if(openScanned(e.clipboardData?.getData('text')))e.preventDefault();},{signal});
  query.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&openScanned(query.value))e.preventDefault();},{signal});
  const filters=h('dialog',{class:'mp-picker-sheet mp-register-period mp-stock-filter',dir,lang,'aria-labelledby':'mp-stock-filter-title'}),tools=h('dialog',{class:'mp-picker-sheet mp-stock-tools',dir,lang,'aria-labelledby':'mp-stock-tools-title'});
  const whSelect=h('select',{id:'mp-stock-warehouse'}),categorySelect=h('select',{id:'mp-stock-category'}),lowSelect=h('select',{id:'mp-stock-low'},option('',T('الكل',"All")),option('yes',T('عند حد الطلب أو أقل',"At or below reorder level")));
  const openFilter=button('',()=>{
    if(!catalog||kind!=='ready')return;
    whSelect.replaceChildren(...catalog.warehouses.map(w=>option(w.id,warehouseLabel(w,catalog.warehouses),state.wh)),option('all',T('كل المستودعات',"All warehouses"),state.wh));categorySelect.replaceChildren(option('',T('كل التصنيفات',"All categories"),state.category),...catalog.categories.map(c=>option(c.id,c.name,state.category)));lowSelect.value=state.low?'yes':'';filters.showModal();
  },'funnel',{class:'mp-theme','aria-label':T('تصفية المخزون',"Filter inventory"),'aria-haspopup':'dialog'});
  const dialogHead=(id,label,dialog)=>h('header',{},h('h2',{id},label),button(dialog===filters?T('إلغاء',"Cancel"):T('إغلاق',"Close"),()=>dialog.close()));
  const controls=()=>h('div',{class:'mp-register-search mp-stock-search'},h('label',{for:query.id},T('بحث في الأصناف',"Search products"),h('span',{class:'mp-register-searchfield'},icon('search'),query)),openFilter);
  const actions=h('div',{class:'mp-stock-window'},caption,button(T('إجراءات',"Actions"),()=>tools.showModal(),'chevron-down',{class:'mp-text-btn mp-stock-action','aria-haspopup':'dialog'}));
  const field=(label,node)=>h('label',{for:node.id},label,node);
  filters.append(dialogHead('mp-stock-filter-title',T('تصفية المخزون',"Filter inventory"),filters),h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();if(!catalog||!here())return;const old=state.wh;state.wh=whSelect.value;warehouseFallback=false;state.category=categorySelect.value;state.low=lowSelect.value==='yes';keepPath();if(old!==state.wh)return loadCosts().finally(()=>filters.close());draw();filters.close();}},h('p',{class:'muted'},T('تعرض القائمة رصيد المستودع المختار، وما بنجمع وحدات أصناف مختلفة.',"Stock is shown for the selected warehouse. Units of different products are not combined.")),field(T('المستودع',"Warehouse"),whSelect),field(T('التصنيف',"Category"),categorySelect),field(T('حالة المخزون',"Stock status"),lowSelect),h('button',{type:'submit',class:'btn mp-primary'},T('تطبيق',"Apply"))));
  tools.append(dialogHead('mp-stock-tools-title',T('إجراءات المخزون',"Inventory actions"),tools),h('div',{class:'mk-register-section-links'},canAdjust?h('a',{href:'#/inventory/count'},icon('clipboard-list'),T('مسودات الجرد',"Stock count drafts")):null,canAdjust?h('a',{href:'#/inventory/damage'},icon('package'),T('تسجيل تالف',"Record damage")):null,h('a',{href:'#/inventory/classic'},icon('copy'),T('جدول المخزون القديم',"Classic stock table")),h('a',{href:'#/items'},icon('package'),T('إدارة الأصناف والباركود',"Manage products and barcodes"))));
  const notice=h('p',{class:'mp-info'},icon('info'),product?T('تظهر التكلفة بس إذا بتسمح الصلاحية. متوسط تكلفة المخزون غير آخر سعر شراء.',"Costs are available only with permission. Average stock cost is not the latest purchase price."):T('الأرصدة المؤكدة لا تشمل التعديلات المحلية اللي لسه ما ترحّلت.',"Confirmed balances exclude local changes that have not posted."));
  const shell=h('div',{class:'mk-purchase mk-stock-board',dir,lang},brand,h('div',{class:'mp-body'},title,metrics,product?results:h('section',{},controls(),actions,results),notice),h('div',{class:'mp-dock'},nav),more,filters,tools);
  function keepPath(){if(here())history.replaceState(history.state,'',stockPath(state));}
  const titleView=(name,copy,file)=>title.replaceChildren(...[product?h('a',{href:stockPath(state),class:'mp-text-btn mp-sp-back'},icon('left'),T('رجوع ',"Back "),h('span',{},T(' · المخزون'," · Inventory"))):null,h('h1',{},name),h('p',{class:'muted'},copy),file?h('a',{class:'mp-outline mp-stock-product-link',href:'#/items/file/'+encodeURIComponent(file)},T('ملف الصنف الكامل',"Full product profile")):null].filter(Boolean));
  function empty(text,retry=false){results.replaceChildren(h('div',{class:'mp-register-blank',role:'status'},h('p',{'data-wireframe-status':kind==='loading'},text),retry?button(T('أعد التحميل',"Retry"),load):null,kind!=='ready'?h('a',{href:'#/inventory/classic'},T('افتح جدول المخزون القديم',"Open the classic stock table")):null),...(kind==='loading'?[loadingSkeleton('catalog')]:[]));}
  function costText(value){return costKind==='loading'?T('جارٍ التحقق…',"Checking…"):costKind==='error'?T('غير متاحة الآن',"Unavailable right now"):value==null?T('غير مسجّلة',"Not recorded"):money(value);}
  function draw(){
    openFilter.disabled=kind!=='ready';query.disabled=kind!=='ready';metrics.hidden=kind!=='ready';
    if(kind!=='ready'){
      titleView(product?T('نظرة على الصنف',"Product quick view"):T('المخزون',"Inventory"),T('الأصناف والأرصدة حسب المستودع، مع تنبيه حد الطلب.',"Products and stock by warehouse, with reorder alerts."));caption.textContent='';
      empty(kind==='loading'?T('جارٍ تحميل المخزون…',"Loading inventory…"):kind==='offline'?T('المخزون المؤكد يحتاج إنترنت. الجدول القديم يعرض بيانات الجهاز.',"Confirmed stock requires a connection. The classic table shows data on this device."):T('ما قدرنا نتحقق من المخزون.',"Could not verify stock."),kind!=='loading');return;
    }
    const warehouse=state.wh==='all'?T('كل المستودعات',"All warehouses"):warehouseLabel(catalog.warehouses.find(w=>w.id===state.wh),catalog.warehouses);
    if(!warehouse){titleView(T('المخزون',"Inventory"),T('الأصناف والأرصدة حسب المستودع.',"Products and stock by warehouse."));empty(T('المستودع المطلوب غير متاح. اختَر مستودعاً آخر.',"This warehouse is unavailable. Choose another one."));return;}
    const all=stockItems(catalog,state.wh);
    if(product){
      const p=all.find(r=>r.id===product);if(!p){metrics.hidden=true;titleView(T('نظرة على الصنف',"Product quick view"),warehouse);empty(T('ما لقينا هالصنف ضمن الأصناف الفعّالة.',"This product could not be found among active products."));return;}
      titleView(p.name,T('عرض سريع: ',"Quick view: ")+warehouse+T('، وليس ملف المنتج الكامل.'," (not the full product profile)."),p.id);
      metrics.replaceChildren(...[metric(T('الرصيد بوحدة الأساس',"Stock in base units"),[numeric(p.qty),p.base?' '+p.base.unit_name:T(' · وحدة الأساس غير مسجّلة'," · Base unit not recorded")]),canCost()?metric(T('قيمة المخزون بالتكلفة',"Inventory value at cost"),costText(costs.get(p.id)?.value)):null].filter(Boolean));
      const content=[];if(p.base)content.push(row(T('وحدة الأساس',"Base unit"),p.base.unit_name));
      for(const u of p.units.filter(u=>!u.is_base))content.push(row(u.unit_name,[numeric(Number(u.conversion_to_base)),p.base?' '+p.base.unit_name:'']));
      for(const u of p.units)if(validNumber(u.default_sale_price))content.push(row(T('سعر بيع ',"Sale price: ")+u.unit_name,money(Number(u.default_sale_price))));
      if(canCost())content.push(row(T('متوسط تكلفة ',"Average cost: ")+(p.base?.unit_name||T('وحدة الأساس',"Base unit")),costText(costs.get(p.id)?.avg)));
      for(const code of p.barcodes)content.push(row(T('باركود ',"Barcode: ")+(p.units.find(u=>u.id===code.product_unit_id)?.unit_name||''),h('bdi',{dir:'ltr'},code.barcode)));
      results.replaceChildren(h('section',{class:'mp-stock-quick'},h('div',{class:'mp-section-name'},h('h2',{},T('الوحدات والأسعار',"Units and prices"))),content.length?h('dl',{class:'mp-detail-rows'},content):h('p',{class:'mp-register-blank'},T('ما في وحدات وأسعار مسجّلة.',"No units or prices have been recorded."))));return;
    }
    titleView(T('المخزون',"Inventory"),T('الأصناف والأرصدة حسب المستودع، مع تنبيه حد الطلب.',"Products and stock by warehouse, with reorder alerts."));caption.textContent=warehouseFallback?T('المستودع السابق غير متاح. المعروض الآن: ',"The previous warehouse is unavailable. Now showing: ")+warehouse:warehouse+T(' · آخر رصيد وصل من مكيال'," · Latest confirmed stock");
    const total=costKind==='ready'?[...costs.values()].reduce((a,r)=>a+r.value,0):null;
    metrics.replaceChildren(...[canCost()?metric(T('قيمة المخزون بالتكلفة',"Inventory value at cost"),costText(total)):null,metric(T('عند حد الطلب أو أقل',"At or below reorder level"),[numeric(all.filter(x=>x.low).length),T(' صنف',all.filter(x=>x.low).length===1?' product':' products')])].filter(Boolean));
    const shown=stockItems(catalog,state.wh,{query:state.q,category:state.category,low:state.low});
    if(!shown.length){empty(all.length?T('ما في أصناف مطابقة للبحث أو التصفية.',"No products match these search or filter settings."):T('ما في أصناف فعّالة ضمن القائمة.',"No active products in this list."));return;}
    results.replaceChildren(...shown.map(p=>h('a',{href:stockPath(state,p.id),class:'mp-archive-row mp-stock-row',dataset:{productId:p.id}},h('span',{class:'mp-bill-mark'},icon('package')),h('span',{class:'mp-bill-who'},h('strong',{},h('bdi',{},p.name)),h('small',{},p.sku?[T('كود ',"Code: "),h('bdi',{dir:'ltr'},p.sku)]:null,p.sku&&p.base?' · ':null,p.base?.unit_name)),h('span',{class:'mp-archive-amount'},h('strong',{},numeric(p.qty)),h('small',{class:'mp-bill-state '+(p.low?'mp-stock-low':'mp-stock-ok'),'data-quiet-status':!p.low},icon(p.low?'triangle-alert':'check'),p.low?T('عند حد الطلب',"At reorder level"):T('متاح',"In stock"))))));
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
