import { h, loadingSkeleton } from './util.js';
import { iconEl as icon } from './icons.js';
import { mikyalMark, pilotNav, pilotMore } from './mikyal-pilot-ui.js';
import { currentLanguage, mkText } from './mikyal-more.js';
import { getSession } from './api.js';
import { state } from './sync.js';
import { scopedCatalog, CATALOG_STORES } from './idb.js';
import { scanWithCamera } from './scanner.js';
import { priceCatalog } from './mikyal-pricing-catalog.js';
import { formatPriceEstimate, productPriceEstimate, parsePricingDecimal } from './mikyal-pricing-math.js';

const pages=['calculator','lookup'];
const labels={buy:['سعر شراء العبوة','Purchase price per pack'],packCount:['عدد العبوات','Number of packs'],unitsPerPack:['عدد الوحدات الأساسية بالعبوة','Base units per pack'],capital:['رأس المال','Capital'],revenue:['إجمالي البيع','Total sales'],profit:['مبلغ الربح أو الخسارة','Profit or loss'],markup:['الربح ÷ تكلفة الشراء','Return on cost'],margin:['الربح ÷ إجمالي البيع','Gross margin'],unitCost:['تكلفة الوحدة الأساسية','Cost per base unit'],unitSale:['سعر بيع الوحدة الأساسية','Sale price per base unit']};
const priceLabels={sale:['بيع افتراضي','Default sale price'],purchase:['شراء افتراضي','Default purchase price']};
const priceMap=Object.fromEntries(CATALOG_STORES.map((key,i)=>[key,i]));
export function mountPricing(ctx,{applyTheme,focus=false}={}){
  const business=ctx.business,actor=getSession()?.user?.id,device=state.device,hash=location.hash;
  const company=ctx.businesses.find(x=>x.id===business),cc=(company?.base_currency||company?.currency||'').trim();
  const currency=/^[A-Z]{3}$/.test(cc)?cc:'';
  const scope=()=>Boolean(actor&&business&&ctx.business===business&&getSession()?.user?.id===actor&&state.business===business&&state.device===device&&location.hash===hash);
  const life=new AbortController(),{signal}=life;
  const root=h('div',{class:'mk-purchase mk-pricing-board',id:'mk-pricing'});
  const main=h('main',{class:'mp-body pricing-main',id:'pricing-main'});
  const more=pilotMore(currentLanguage(),ctx);
  const dock=pilotNav('more',currentLanguage(),ev=>more.openMore(ev.currentTarget));
  const menuButton=dock.querySelector('button');menuButton.setAttribute('aria-current','page');menuButton.setAttribute('aria-controls','pricing-more');more.id='pricing-more';
  const button=(style,text,glyph,attrs={})=>h('button',{type:'button',class:'pricing-button '+style,...attrs},glyph?icon(glyph):null,text);
  const field=(label,input)=>h('div',{class:'pricing-field'},h('label',{for:input.id},label),input.tagName==='SELECT'?h('span',{class:'pricing-select'},input,icon('chevron-down')):input);
  const stateText=(text,glyph='info',attrs={})=>h('p',{class:'pricing-notice',...attrs},icon(glyph),h('span',{},text));
  const facts=(rows,cls='')=>h('dl',{class:'pricing-facts '+cls},rows.map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},value==null?T('غير متاح','Unavailable'):value instanceof Node?value:numeric(value)))));
  const brand=h('header',{class:'mp-brandbar pricing-brandbar'});
  const theme=button('quiet',null,'moon',{onclick:()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme?.(next);try{localStorage.setItem('theme',next);}catch{}paintBrand();}});
  function paintBrand(){theme.setAttribute('aria-label',T('تبديل الوضع الداكن','Toggle dark mode'));theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));brand.replaceChildren(h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark','aria-hidden':'true'},mikyalMark()),h('div',{},h('strong',{},T('مكيال','Mikyal')),company?.name?h('small',{},h('bdi',{},company.name)):null)),theme);}
  root.append(brand,main,h('div',{class:'mp-dock'},dock),more);
  let camera;
  function closeCamera(){camera?.abort();camera=null;}
  const T=(ar,en)=>mkText(ar,en),L=(key)=>T(...labels[key]);
  const choice=(key)=>key==='lookup'?T('كاشف الأسعار','Price checker'):T('حاسبة المنتجات','Product calculator');
  const local={buy:'',sell:'',packCount:'1',unitsPerPack:'',sellBy:'pack'};
  let mode='calculator',query='',warehouse='',scanId=null,scanUnit=null,cameraError='',scanFeedback='',copyFeedback='',validation=false,showCost=false,fromCatalogBuy=false,serial=0,catalog=null,loadState='loading';
  let output,lookupRows,lookupStatus,warehouseSelect;
  const numeric=(v)=>h('bdi',{dir:'ltr'},v);
  const display=(v)=>v===null?T('غير متاح','Unavailable'):v+(currency?' '+currency:'');
  const mightCost=()=>navigator.onLine&&state.pullAccess?.business===business&&state.pullAccess.permissions.includes('reports.view_cost');
  const switchMode=(next,focus=false)=>{if(mode!==next)closeCamera();mode=next;paint();if(focus)root.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});};
  function result(){
    if(!output)return;
    const raw=productPriceEstimate(local),formatted=formatPriceEstimate(raw);
    if(!raw){
      output.removeAttribute('data-profit');
      const missing=['buy','sell','unitsPerPack','packCount'].some(k=>!String(local[k]).trim());
      output.replaceChildren(stateText(missing?T('أدخل الأسعار وعدد العبوات والوحدات لعرض النتيجة.','Enter both prices, the pack count and the unit conversion to see the results.'):T('استخدم أرقاماً غير سالبة (حتى ٦ منازل عشرية). عدد العبوات عدد صحيح موجب، والعبوة فيها وحدة واحدة على الأقل.','Use non-negative prices with up to 6 decimals, a positive whole number of packs, and at least 1 base unit per pack.'),missing?'info':'triangle-alert',{role:validation?'alert':'status',dataset:{tone:validation&&!missing?'error':'info'}}));return;
    }
    output.dataset.profit=raw.profit[0]>0n?'gain':raw.profit[0]<0n?'loss':'even';
    const value=(k)=>['markup','margin'].includes(k)?formatted[k]===null?null:formatted[k]+'%':display(formatted[k]);
    const sign=raw.profit[0]>0n?'gain':raw.profit[0]<0n?'loss':'even';
    const outcome=sign==='gain'?T('ربح','Profit'):sign==='loss'?T('خسارة','Loss'):T('تعادل','Break-even');
    output.replaceChildren(h('div',{class:'pricing-result-card'},h('div',{class:'pricing-result-lead'},h('div',{},h('span',{},L('profit')),h('strong',{id:'price-profit'},numeric(value('profit')))),h('span',{class:'pricing-badge'},outcome)),facts([['capital',L('capital')],['revenue',L('revenue')],['markup',L('markup')],['margin',L('margin')],['unitCost',L('unitCost')],['unitSale',L('unitSale')]].map(([k,label])=>[label,k==='capital'?h('bdi',{dir:'ltr',id:'price-capital'},value(k)):value(k)]),'pricing-result-facts')));
  }
  function calculator(){
    const value=(key,label)=>{const inp=h('input',{id:'price-'+key,dir:'ltr',autocomplete:'off',inputmode:key==='packCount'?'numeric':'decimal',value:local[key],placeholder:'0.00',maxlength:20,oninput:e=>{local[key]=e.target.value;if(key==='buy')fromCatalogBuy=false;validation=false;copyFeedback='';root.querySelector('#price-copy-feedback')?.remove();result();}});return field(label,inp);};
    const modeSelect=h('select',{id:'price-sellBy'},[['pack',T('بالعبوة','Per pack')],['unit',T('بالوحدة الأساسية','Per base unit')]].map(([key,label])=>h('option',{value:key,selected:key===local.sellBy},label)));
    const sellLabel=h('span',{},local.sellBy==='pack'?T('سعر بيع العبوة','Sale price per pack'):T('سعر بيع الوحدة الأساسية','Sale price per base unit'));
    modeSelect.addEventListener('change',()=>{local.sellBy=modeSelect.value;sellLabel.textContent=local.sellBy==='pack'?T('سعر بيع العبوة','Sale price per pack'):T('سعر بيع الوحدة الأساسية','Sale price per base unit');result();});
    const clear=button('quiet',T('مسح المدخلات','Clear inputs'),null,{onclick:()=>{Object.assign(local,{buy:'',sell:'',packCount:'1',unitsPerPack:'',sellBy:'pack'});validation=false;copyFeedback='';fromCatalogBuy=false;paint();root.querySelector('#price-buy')?.focus();}});
    const form=h('form',{class:'pricing-form',onsubmit:e=>{e.preventDefault();validation=true;result();if(root.querySelector('#price-profit'))output.scrollIntoView({block:'nearest'});}},h('div',{class:'pricing-field-grid'},value('buy',L('buy')),value('sell',sellLabel),value('packCount',L('packCount')),value('unitsPerPack',L('unitsPerPack')),field(T('البيع','Sell by'),modeSelect)),h('div',{class:'pricing-form-actions'},button('primary',T('احسب','Calculate'),null,{type:'submit'}),clear));
    output=h('div',{class:'mk-price-results'});result();
    return h('div',{class:'mk-price-grid'},h('section',{class:'pricing-section','aria-labelledby':'pricing-input-title'},h('h2',{id:'pricing-input-title'},T('الأسعار والكميات','Prices and quantities')),copyFeedback?stateText(copyFeedback,'circle-check',{id:'price-copy-feedback',role:'status',dataset:{tone:'success'}}):null,form),h('section',{class:'pricing-section','aria-labelledby':'pricing-results-title'},h('h2',{id:'pricing-results-title'},T('النتيجة','Results')),output,h('p',{class:'pricing-footnote'},T('التقدير قبل المصاريف الأخرى. أسعار الوحدة تُعرض حتى ٦ منازل عشرية.','Before other expenses. Unit prices are shown to up to 6 decimal places.'))));
  }

  function setScan(raw){
    if(!scope()||!catalog)return;
    const code=String(raw).trim();if(!code)return;
    query=code;scanFeedback='';const q=root.querySelector('#price-query');if(q)q.value=code;
    const hit=catalog.scan(code);scanId=hit.state==='matched'?hit.product.id:null;scanUnit=hit.state==='matched'?hit.unit.id:null;
    if(hit.state!=='matched')scanFeedback=hit.state==='conflict'?'conflict':hit.state==='unavailable'?'unavailable':'missing';
    paintLookup();
  }
  function useRow(unit){
    if(!scope()||!catalog)return;
    if(unit.conversion===null||parsePricingDecimal(unit.conversion)<1000000n||unit.sale===null)return;
    const buy=showCost&&mightCost()?unit.purchase??null:null;
    local.buy=buy??'';fromCatalogBuy=buy!==null;local.sell=unit.sale;local.unitsPerPack=unit.conversion;local.sellBy='pack';validation=false;
    copyFeedback=buy===null?T('تم نسخ سعر البيع والتحويل. أدخل سعر الشراء إذا كنت تعرفه.','Sale price and conversion copied. Enter the purchase price if you know it.'):T('تم نسخ الأسعار المسجّلة والتحويل للحاسبة.','Recorded prices and the conversion were copied to the calculator.');
    switchMode('calculator');root.querySelector(buy===null?'#price-buy':'#price-sell')?.focus();
  }
  function paintLookup(){
    if(mode!=='lookup'||!lookupRows)return;
    lookupStatus.toggleAttribute('data-wireframe-status',loadState==='loading'&&!scanFeedback&&!cameraError&&scope());
    if(!scope()){lookupRows.replaceChildren();lookupStatus.lastElementChild.textContent=T('تغيّر الحساب أو المنشأة.','The account or business changed.');return;}
    if(warehouseSelect){
      const warehouses=catalog?.warehouses??[];
      if(warehouse&&!warehouses.some(w=>w.id===warehouse)&&loadState==='ready')warehouse='';
      warehouseSelect.replaceChildren(h('option',{value:''},T('كل المستودعات','All warehouses')),...warehouses.map(w=>h('option',{value:w.id},w.label)));warehouseSelect.value=warehouse;
    }
    const caps=showCost&&mightCost();
    const lookupIssue=Boolean(cameraError||scanFeedback||loadState==='unavailable');lookupStatus.dataset.tone=lookupIssue?'error':'info';lookupStatus.replaceChildren(icon(lookupIssue?'triangle-alert':'info'),h('span',{},cameraError?cameraError:scanFeedback==='conflict'?T('الباركود مرتبط بأكثر من صنف أو وحدة. راجع الكتالوج.','This barcode matches conflicting products or units. Check the catalog.'):scanFeedback==='unavailable'?T('الوحدة لهذا الباركود غير متاحة.','The unit for this barcode is unavailable.'):scanFeedback==='missing'?T('لا يوجد تطابق تام لهذا الباركود.','No exact barcode match.'):loadState==='loading'?T('جارٍ قراءة نسخة الكتالوج…','Reading the local catalog…'):loadState==='unavailable'?T('لا توجد نسخة كتالوج لهذا الحساب والمنشأة. اتصل للمزامنة.','No catalog is available for this account and business. Connect to sync.'):navigator.onLine?T('الأسعار الافتراضية المحفوظة في الكتالوج، وليست أسعار السوق أو آخر فاتورة.','Saved catalog defaults, not market prices or the last invoice price.'):T('بدون إنترنت: أسعار بيع من آخر نسخة محفوظة. لا يمكن التحقق من أسعار الشراء الآن.','Offline: sale prices from the saved catalog. Purchase price access cannot be verified now.')));
    const found=scanFeedback||!catalog?[]:catalog.find(query,warehouse,scanId);
    const empty=scanFeedback||loadState!=='ready'?null:h('p',{class:'pricing-empty'},!query.trim()?T('ابحث باسم الصنف أو رمزه أو امسح الباركود.','Search by product name, SKU or barcode.'):warehouse?T('لا يوجد تطابق برصيد موجب في هذا المستودع.','No match with positive stock in this warehouse.'):T('لا توجد أصناف مطابقة.','No matching products.'));
    lookupRows.replaceChildren(...(found.length?found.map(p=>{
      const us=scanUnit?p.units.filter(u=>u.id===scanUnit):p.units;
      return h('article',{class:'mk-price-item',dataset:{pricingProduct:p.id}},h('header',{class:'pricing-item-head'},h('span',{class:'pricing-product-mark','aria-hidden':'true'},icon('package')),h('div',{},h('h3',{},h('bdi',{},p.name)),p.sku?h('small',{},numeric(p.sku)):null),h('span',{class:'pricing-stock'},T('المخزون الأساسي: ','Base units in stock: '),numeric(p.qty===null?T('غير متاح','Unavailable'):String(p.qty)))),us.length?h('div',{class:'mk-price-units'},us.map(u=>h('section',{class:'mk-price-unit',dataset:{pricingUnit:u.id}},h('h4',{},h('bdi',{},u.unit_name)),facts([[T('وحدات أساسية','Base units'),u.conversion],[T(...priceLabels.sale),display(u.sale)],...(caps?[[T(...priceLabels.purchase),display(u.purchase??null)]]:[])],'pricing-unit-facts'),button('quiet pricing-use',T('استخدم في الحاسبة','Use in calculator'),'chart-bar',{disabled:u.conversion===null||parsePricingDecimal(u.conversion)<1000000n||u.sale===null,onclick:()=>useRow(u)})))):h('p',{class:'pricing-empty'},T('لا توجد وحدات فعّالة مسجّلة لهذا الصنف.','No active units are recorded for this product.')));
    }):empty?[empty]:loadState==='loading'?[loadingSkeleton('catalog')]:[]));
  }
  function cameraSheet(video){
    const close=button('quiet',T('إلغاء','Cancel'),'x',{onclick:()=>sheet.close()});
    const sheet=h('dialog',{class:'mp-picker-sheet pricing-camera',dir:root.dir,lang:root.lang,'aria-labelledby':'pricing-camera-title'},h('header',{},h('h2',{id:'pricing-camera-title'},T('مسح الباركود','Scan barcode')),close),h('p',{},T('وجّه الكاميرا نحو الباركود.','Point your camera at the barcode.')),video);
    sheet.addEventListener('close',()=>sheet.remove(),{once:true});root.append(sheet);sheet.showModal();return sheet;
  }
  function lookup(){
    const q=h('input',{id:'price-query',type:'search',value:query,dir:'auto',autocomplete:'off',placeholder:T('الاسم أو الرمز أو الباركود','Name, SKU or barcode'),oninput:e=>{query=e.target.value;scanId=null;scanUnit=null;scanFeedback='';cameraError='';paintLookup();},onpaste:e=>{const code=e.clipboardData?.getData('text')?.trim();if(!code||!catalog||catalog.scan(code).state==='missing')return;e.preventDefault();setScan(code);}});
    const scan=button('outline',T('امسح الباركود','Scan barcode'),'scan-barcode',{onclick:()=>{closeCamera();camera=new AbortController();return scanWithCamera(setScan,{signal:AbortSignal.any([signal,camera.signal]),locale:currentLanguage,show:cameraSheet,error:msg=>{cameraError=msg;paintLookup();}});}});
    const search=h('form',{class:'mk-price-search',onsubmit:e=>{e.preventDefault();if(!catalog)return;const hit=catalog.scan(query);if(hit.state!=='missing')setScan(query);else paintLookup();}},field(T('بحث في الأصناف','Search products'),q),scan);
    warehouseSelect=h('select',{id:'price-warehouse',dir:'auto',onchange:e=>{warehouse=e.target.value;paintLookup();}});
    lookupStatus=stateText('','info',{role:'status'});
    lookupRows=h('div',{class:'mk-price-matches'});
    const panel=h('section',{class:'pricing-section pricing-lookup','aria-labelledby':'pricing-lookup-title'},h('h2',{id:'pricing-lookup-title'},T('أسعار الكتالوج','Catalog prices')),h('div',{class:'pricing-lookup-controls'},search,field(T('المستودع','Warehouse'),warehouseSelect)),h('p',{class:'pricing-footnote'},T('اختيار مستودع يعرض الأصناف ذات الرصيد الموجب فيه فقط.','Choosing a warehouse shows only products with positive stock there.')),lookupStatus,lookupRows);
    paintLookup();return panel;
  }
  function paint(){
    root.lang=currentLanguage();root.dir=root.lang==='en'?'ltr':'rtl';dock.refreshLabels(root.lang);paintBrand();
    output=lookupRows=lookupStatus=warehouseSelect=null;
    const heading=h('header',{class:'mp-head pricing-title'},h('p',{},T('أدوات مكيال','Mikyal tools')),h('h1',{tabindex:'-1'},T('التسعير','Pricing')),h('p',{},T('احسب ربح العبوة وسعر الوحدة، أو ابحث عن سعر صنف في الكتالوج.','Estimate pack profit and unit prices, or look up a catalog price.')));
    const nav=h('nav',{class:'pricing-tabs','aria-label':T('أدوات التسعير','Pricing tools')},pages.map(key=>button('quiet',choice(key),key==='calculator'?'chart-bar':'barcode',{'aria-pressed':String(mode===key),onclick:()=>switchMode(key,true)})));
    main.replaceChildren(heading,nav,mode==='lookup'?lookup():calculator());
  }
  function loseCost(){if(fromCatalogBuy){fromCatalogBuy=false;local.buy='';copyFeedback='';root.querySelector('#price-copy-feedback')?.remove();const buy=root.querySelector('#price-buy');if(buy)buy.value='';result();}}
  async function refresh(){
    const attempt=++serial;
    if(!scope()){loseCost();catalog=null;loadState='unavailable';paintLookup();return;}
    if(!mightCost()){showCost=false;loseCost();paintLookup();}
    try{
      const snapshot=await scopedCatalog(business,actor,{metadata:true});
      if(attempt!==serial||signal.aborted||!scope())return;
      const current=snapshot?.marker;
      showCost=mightCost()&&current?.permissions?.includes('reports.view_cost')===true;
      if(!showCost)loseCost();
      catalog=current?priceCatalog(Object.fromEntries(Object.entries(priceMap).map(([k,i])=>[k,snapshot.rows[i]])),business,showCost):null;
      loadState=current?'ready':'unavailable';
    }catch{if(attempt!==serial||signal.aborted)return;catalog=null;showCost=false;loseCost();loadState='unavailable';}
    paintLookup();
  }
  function dispose(){closeCamera();if(more.open)more.close();life.abort();}
  const onHash=()=>{if(!scope())dispose();};
  paint();void refresh();
  addEventListener('hashchange',onHash,{signal});addEventListener('syncstate',refresh,{signal});
  addEventListener('mikyal:language',()=>{if(scope()&&root.isConnected)paint();},{signal});
  root.pricing={dispose};if(focus)queueMicrotask(()=>root.querySelector('h1')?.focus({preventScroll:true}));
  return root;
}
