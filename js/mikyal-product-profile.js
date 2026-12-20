import {filterAction,filterChip,filterDefault,filterDateLabel,reportFilters} from './mikyal-report-filters.js';
import {h,monthStart,today} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {verifiedStockCatalog,stockItems,verifiedStockCosts,exactStockProduct} from './mikyal-stock.js';
import {statementRange,validProductRangeLabel} from './mikyal-product-range.js';
import {validPartyAccountId as validDoc} from './mikyal-party-accounts.js';
const views={overview:'نظرة عامة',moves:'حركة الصنف',units:'الوحدات والباركود',suppliers:'الموردون والشراء',refs:'الفواتير المرتبطة'};
const types={opening:'افتتاحي',purchase_receipt:'شراء',sale_issue:'بيع',customer_return:'مرتجع بيع',purchase_return:'مرتجع شراء',damage:'تالف',stock_count_increase:'زيادة جرد',stock_count_decrease:'نقص جرد',transfer_in:'تحويل وارد',transfer_out:'تحويل صادر',reversal:'عكس'};
const historicalStatus={paused:'موقوف مؤقتاً',discontinued:'متوقف نهائياً'};
const barcodeTypes={standard:'عادي',internal:'داخلي',supplier:'مورد'};
const n=v=>(typeof v==='number'||typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v));
const amount=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:8});const quantity=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const mark=v=>h('bdi',{dir:'ltr'},v);
const text=v=>typeof v==='string'&&!!v.trim();
const skeleton=(title,body)=>h('section',{class:'mp-profile-part'},h('div',{class:'mp-section-name'},h('h2',{},title)),body);
const row=(title,value)=>h('div',{},h('dt',{},title),h('dd',{},value));
const list=items=>h('div',{class:'mp-archive-list'},items);
const note=text=>h('p',{class:'mp-info'},icon('info'),text);
const table=rows=>h('dl',{class:'mp-detail-rows'},rows);
const metrics=rows=>h('dl',{class:'mp-metrics'},rows);
const act=(label,fn,glyph)=>h('button',{type:'button',class:'mp-outline',onclick:fn},glyph?icon(glyph):null,label);
const line=(label,detail,value,glyph='package',link)=>h(link?'a':'div',{class:'mp-archive-row mp-profile-row',href:link},h('span',{class:'mp-bill-mark'},icon(glyph)),h('span',{class:'mp-bill-who'},h('strong',{},label),detail?h('small',{},detail):null),value?h('span',{class:'mp-archive-amount'},value):null);
export function productMovement(value,period){
  if(!value||!n(value.opening_qty)||!Array.isArray(value.rows))throw Error('PRODUCT_MOVEMENT_INVALID');
  const rows=value.rows.map(r=>{if(!r||!text(r.type)||!statementRange(r.date,r.date)||r.date<period.from||r.date>period.to||!n(r.qty))throw Error('PRODUCT_MOVEMENT_INVALID');return {...r,qty:Number(r.qty)};});
  const opening=Number(value.opening_qty);return {opening,closing:opening+rows.reduce((a,r)=>a+r.qty,0),rows:rows.reverse()};
}
const docTables={sales_invoices:{name:'فاتورة بيع',path:'#/sales/detail/'},purchase_invoices:{name:'فاتورة شراء',path:'#/purchases/detail/'}};
export function stockDocIds(rows){const out={};for(const r of rows)if(Object.hasOwn(docTables,r.source)&&validDoc(r.source_id))(out[r.source]??=new Set()).add(r.source_id);return out;}
const periodDate=new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export function mountProductProfile({ctx,business,active,canCost,canOpen,read,select,applyTheme,id,view,initial,classic,backHref}){
  const life=new AbortController(),signal=life.signal;let req,cat,item,range=initial||{from:monthStart(),to:today()},stockVal=null,profit=null,profitState='busy',movement=null,suppliers=null,refs=new Map(),refsPartial=false,kind='loading';
  const current=r=>active()&&!signal.aborted&&(!r||r===req&&!r.signal.aborted);
  const ccy=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=v=>n(v)?h('bdi',{dir:'ltr'},amount.format(Number(v)),ccy?[' ',h('small',{class:'mp-currency'},ccy)]:null):'غير متاح';
  const qty=(v,signed=false)=>[mark((signed&&v>0?'+':'')+quantity.format(Math.abs(v)<1e-9?0:v)),item?.base?' '+item.base.unit_name:''];
  const href=k=>'#/items/file/'+encodeURIComponent(id)+'/'+k+'?from='+range.from+'&to='+range.to;
  const more=pilotMore('ar',ctx),nav=pilotNav('inventory','ar',e=>more.openMore(e.currentTarget));
  const theme=h('button',{type:'button',class:'mp-theme','aria-label':'تبديل الوضع الداكن',onclick:()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}},icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},business.name))),theme);
  const title=h('header',{class:'mp-head'}),body=h('div',{class:'mp-profile-content'}),rail=h('aside',{class:'mp-profile-rail'}),tabs=h('nav',{class:'mp-tabs mp-profile-tabs','aria-label':'أقسام ملف الصنف'});
  const period=h('dialog',{class:'mp-picker-sheet mp-register-period mp-profile-period',dir:'rtl','aria-labelledby':'mp-profile-period-title'}),from=h('input',{type:'date',id:'mp-profile-from',required:true}),to=h('input',{type:'date',id:'mp-profile-to',required:true}),warning=h('p',{role:'alert',class:'mp-register-error'});
  let moveType='',moveOrder='newest',movementSnapshot=null,movementAt=0,exporting=false;
  const movePicker=reportFilters({get:()=>({...range,moveType,moveOrder}),defaults:()=>({...filterDefault(),moveType:'',moveOrder:'newest'}),
    dimensions:()=>[['moveType','نوع الحركة',[['','كل الحركات'],...[...new Set((movement?.rows||[]).map(r=>r.type))].map(t=>[t,types[t]||t])]],['moveOrder','الترتيب',[['newest','الأحدث أولاً'],['oldest','الأقدم أولاً']]]],
    onApply:next=>{range={from:next.from,to:next.to};moveType=next.moveType;moveOrder=next.moveOrder;window.history.replaceState(window.history.state,'',href(view));load();}});
  const fresh=()=>movementSnapshot&&frame.isConnected&&current()&&canCost()&&navigator.onLine&&Date.now()-movementAt<120000;
  const exp=filterAction('معاينة وتصدير',async()=>{if(!fresh()||exporting)return;const doc=movementSnapshot;exporting=true;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&movementSnapshot===doc)await showReportExport(doc,{fresh:()=>fresh()&&movementSnapshot===doc,signal});}finally{exporting=false;}
  },'report-export','download');exp.disabled=true;
  const when=()=>h('div',{class:'mp-stock-window'+(view==='moves'?' mp-product-move-toolbar':'')},h('span',{class:'muted'},validProductRangeLabel(range)),view==='moves'?h('div',{class:'mp-product-move-actions',role:'group','aria-label':'إجراءات حركة الصنف'},filterAction('تصفية وفرز',movePicker.open,'report-filters'),exp):act('الفترة',()=>{from.value=range.from;to.value=range.to;warning.textContent='';period.showModal();period.dispatchEvent(new Event('profileperiod'));},'calendar'));
  const dateField=(label,node)=>{const caption=h('small',{class:'mp-period-date'});const dial=()=>caption.textContent=statementRange(node.value,node.value)?periodDate.format(new Date(node.value+'T12:00:00Z')):'';node.addEventListener('input',dial);node.addEventListener('change',dial);period.addEventListener('focusin',dial);period.addEventListener('profileperiod',dial);return h('label',{for:node.id},label,node,caption);};
  period.append(h('header',{},h('h2',{id:'mp-profile-period-title'},'الفترة'),act('إلغاء',()=>period.close())),h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();const next=statementRange(from.value,to.value);if(!next){warning.textContent='اختَر تاريخي بداية ونهاية بالترتيب الصحيح.';return;}range=next;window.history.replaceState(window.history.state,'',href(view));period.close();load();}},h('p',{class:'muted'},'حدّد بداية ونهاية الفترة اللي بدك تعرضها.'),h('div',{class:'mp-profile-period-pair'},dateField('من',from),dateField('إلى',to)),warning,h('button',{type:'submit',class:'btn mp-primary'},'تطبيق')));
  const history=h('dialog',{class:'mp-picker-sheet mp-stock-tools',dir:'rtl','aria-labelledby':'mp-profile-history-title'}),historyBody=h('div',{role:'status'});
  history.append(h('header',{},h('h2',{id:'mp-profile-history-title'},'تاريخ مراجعة فاتورة البيع'),act('إغلاق',()=>history.close())),historyBody);
  const frame=h('div',{class:'mk-purchase mk-product-profile',dir:'rtl'},brand,h('div',{class:'mp-body'},title,tabs,body),rail,h('div',{class:'mp-dock'},nav),more,period,history,movePicker.sheet);
  const simple=(label,tryAgain=false)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},label),tryAgain?act('أعد التحميل',load):null);
  async function openHistory(doc){
    if(!current()||!canOpen('sales_invoices'))return;
    historyBody.replaceChildren(simple('جارٍ تحميل تاريخ النسخ…'));history.showModal();
    try{const rows=await read('list_invoice_revisions',{p_business:business.id,p_kind:'sale',p_doc_no:doc.doc_no.split('~')[0]},{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});if(!current()||!history.open)return;
      if(!Array.isArray(rows)||!rows.every(x=>x&&n(x.revision_no)&&text(x.edited_at)))throw Error('PRODUCT_REVISION_INVALID');
      historyBody.replaceChildren(rows.length?list(rows.map(x=>line('نسخة '+x.revision_no,[x.edited_at.slice(0,10),x.reason?' · '+x.reason:null],null,'file-text',validDoc(x.replacement_invoice_id)?'#/sales/detail/'+x.replacement_invoice_id:null))):simple('ما في تعديلات مسجّلة لهالفاتورة.'));
    }catch{if(current()&&history.open)historyBody.replaceChildren(simple('ما قدرنا نتحقق من تاريخ النسخ.'));}
  }
  function draw(){
    const summary=view==='overview';const name=item?.name||'ملف الصنف';const up=summary?backHref:view==='refs'?href('suppliers'):href('overview');
    title.replaceChildren(h('a',{class:'mp-text-btn mp-sp-back',href:up},icon('left'),'رجوع ',h('span',{},' · '+(summary?'المخزون':view==='refs'?'الموردون والشراء':'ملف الصنف'))),h('h1',{},summary?name:views[view]),h('p',{class:'muted'},summary?'ملف الصنف':name,item?.sku?[' · ',mark(item.sku)]:[],item?.is_active===false?[' · ',historicalStatus[item.status]||'صنف غير فعّال']:null));
    tabs.hidden=view==='refs'||!item;tabs.replaceChildren(...Object.keys(views).slice(0,4).map(k=>h('a',{href:href(k),'aria-current':view===k?'page':null},k==='overview'?'نظرة عامة':k==='moves'?'الحركة':k==='units'?'الوحدات':'التوريد')));
    rail.hidden=!item;rail.replaceChildren(h('h2',{},'الصنف المختار'),...Object.keys(views).slice(0,4).map(k=>h('a',{href:href(k),'aria-current':view===k?'page':null},k==='overview'?name:k==='moves'?'الحركة':k==='units'?'الوحدات':'الموردون')));
    if(kind!=='ready'){body.replaceChildren(simple(kind==='loading'?'جارٍ قراءة ملف الصنف…':kind==='offline'?'الملف المؤكد يحتاج إنترنت.':kind==='missing'?'ما لقينا هالصنف في كتالوج المنشأة.':'ما قدرنا نتحقق من ملف الصنف.',kind==='error'||kind==='offline'),act('ملف الصنف القديم',classic));return;}
    const can=canCost();const base=item.base;const infoUnit=base?.unit_name||'وحدة الأساس';
    if(summary){
      const stocks=cat.warehouses.map(w=>{const a=exactStockProduct(cat,id,w.id),alt=item.units.find(u=>!u.is_base&&Number(u.conversion_to_base)>1&&a.qty!==0&&Number.isInteger(a.qty/Number(u.conversion_to_base)));return row(w.name,alt?[mark(quantity.format(a.qty/Number(alt.conversion_to_base))),' '+alt.unit_name+'، أو ',...qty(a.qty)]:qty(a.qty));});
      const details=list([line('الموردون والفواتير المرتبطة','الشراء وأرقام الفواتير المتاحة',null,'receipt',href('suppliers')),line('حركة الصنف والمرتجعات','الجرد والتالف والتعديلات',null,'package',href('moves')),line('الوحدات والباركود والأسعار','تعريف الوحدة وسعرها الحالي',null,'package',href('units'))]);
      body.replaceChildren(skeleton(item.is_active===false?'الرصيد المسجّل الآن':'الرصيد المتاح الآن',[metrics([row('بوحدة الأساس',qty(item.qty)),can?row('قيمة المخزون بالتكلفة',item.is_active===false?'تقرير القيمة ما بيشمل الأصناف غير الفعّالة.':money(stockVal)):null]),stocks.length?table(stocks):simple('ما في مستودعات فعّالة.'),h('p',{class:'muted'},'بديلان للتعبير عن الرصيد نفسه؛ لا تجمعهما.')]),skeleton('الأداء خلال الفترة',[when(),can?(profit?metrics([row('صافي الكمية المباعة',qty(Number(profit.qty_base))),row('صافي قيمة مبيعات الصنف',money(profit.sales)),row('تكلفة المبيعات',money(profit.cogs)),row('ربح الصنف',money(profit.profit))]):simple(profitState==='empty'?'ما في نتائج مسجّلة للصنف في هالفترة.':'أرقام الأداء غير متاحة الآن.',profitState!=='empty')):simple('عرض أداء الصنف يحتاج صلاحية التقارير بالتكلفة.'),note('ربح الصنف ليس صافي ربح المنشأة. التقرير يحسب المرتجعات ضمن قواعده، وما بيحل محل ملخص الدفتر.')]),skeleton('التفاصيل',details),act('ملف الصنف القديم',classic));return;
    }
    if(view==='units'){
      body.replaceChildren(skeleton('الوحدات الحالية',item.units.length?list(item.units.map(u=>line(u.unit_name,[u.is_base?'وحدة الأساس':[mark(quantity.format(Number(u.conversion_to_base))),' '+infoUnit],' · سعر بيع افتراضي'],money(u.default_sale_price)))):simple('ما في وحدات مسجّلة.')),skeleton('الباركودات',item.barcodes.length?table(item.barcodes.map(b=>row((item.units.find(u=>u.id===b.product_unit_id)?.unit_name||'')+' · '+(barcodeTypes[b.barcode_kind]||'غير محدد'),mark(b.barcode)))):simple('ما في باركودات مسجّلة.')),skeleton('تاريخ التكلفة والسعر',note('ما في سجل كامل لتغييرات الأسعار في الواجهة الحالية. آخر سعر شراء مسجّل في التوريد؛ سعر البيع هون هو الافتراضي الحالي.')),act('إدارة الوحدات والباركود',classic));return;
    }
    if(view==='suppliers'){
      const shown=suppliers===null?simple('ما قدرنا نتحقق من بيانات التوريد.',true):!suppliers.length?simple('ما في موردين مربوطين بالصنف.'):suppliers.map(s=>[list([line(s.supplier,[s.last_supply_date?'آخر شراء · '+s.last_supply_date:'ما في شراء مسجل',can&&s.last_unit_id?[' · ',cat.unitsByProduct.get(id)?.find(u=>u.id===s.last_unit_id)?.unit_name||'وحدة غير متاحة']:null],can&&n(s.last_unit_price)?money(s.last_unit_price):null,'users')]),table([can?row('آخر شراء لكل '+infoUnit,money(s.last_price_per_base)):null,row('إجمالي كميات الشراء من المورد',qty(Number(s.total_qty_base))),row('عدد الفواتير المسجّلة',mark(quantity.format(Number(s.invoice_count))))])]);
      body.replaceChildren(skeleton('المورد المرتبط بالصنف',[shown,h('p',{class:'muted'},'إجمالي المورد مش محصور بفترة الأداء أعلاه.')]),skeleton('المستندات المرتبطة',list([line('فواتير مرتبطة بحركة الصنف','المراجع اللي تسمح فيها الصلاحية',null,'receipt',href('refs'))])),act('إدارة موردي الصنف',classic));return;
    }
    if(!can||!movement){body.replaceChildren(when(),simple(can?'ما قدرنا نتحقق من حركات الفترة.':'حركة الصنف تحتاج صلاحية تقارير التكلفة.',can));return;}
    const shown=movement.rows.filter(r=>!moveType||r.type===moveType);if(moveOrder==='oldest')shown.reverse();
    const movementRows=shown.map(r=>{const meta=refs.get(r.source+':'+r.source_id);return line(types[r.type]||r.type,[r.date,' · ',meta?mark(meta.doc_no):'حركة مخزون'],qty(r.qty,true),meta?'receipt':'package',meta?docTables[r.source].path+meta.id:null);});
    if(view==='moves'){
      const unit=item.base?.unit_name||'وحدة أساس';
      movementSnapshot={title:'حركة الصنف: '+item.name,business:business.name,name:'product-movement-'+range.from+'-'+range.to,scope:[`الفترة: ${filterDateLabel(range)}`,`نوع الحركة: ${moveType?(types[moveType]||moveType):'كل الحركات'}`,`الوحدة: ${unit}`,'كل المستودعات'],totals:[['الرصيد الكامل أول الفترة',movement.opening],['الرصيد الكامل آخر الفترة',movement.closing]],columns:['التاريخ','نوع الحركة','الكمية بالوحدة الأساسية','المستند'],rows:shown.map(r=>[r.date,types[r.type]||r.type,r.qty,refs.get(r.source+':'+r.source_id)?.doc_no||''])};movementAt=Date.now();exp.disabled=false;
      body.replaceChildren(when(),metrics([row('الرصيد أول الفترة',qty(movement.opening)),row('الرصيد آخر الفترة',qty(movement.closing))]),moveType?filterChip('نوع الحركة',types[moveType]||moveType):document.createDocumentFragment(),skeleton('الحركات المؤكدة',movementRows.length?list(movementRows):simple(moveType?'ما في حركات مطابقة للتصفية.':'ما في حركات مسجّلة لهالفترة.')),note('الحركات تشمل كل المستودعات. رصيد آخر الفترة مش بالضرورة رصيد اليوم.'),refsPartial?simple('بعض مراجع المستندات ما كانت متاحة. الحركات لسه معروضة.',true):document.createDocumentFragment());return;}
    const linked=[...refs.values()].map(r=>line(docTables[r.table].name,[r.date,' · ',mark(r.doc_no)],null,'receipt',docTables[r.table].path+r.id));
    const sales=[...refs.values()].filter(r=>r.table==='sales_invoices');
    body.replaceChildren(linked.length?list(linked):simple('ما في مراجع فواتير مؤكدة ومتاحة لهالفترة.'),...(sales.length? [list(sales.map(doc=>h('button',{class:'mp-archive-row mp-profile-row mp-profile-history',type:'button',onclick:()=>openHistory(doc)},h('span',{class:'mp-bill-mark'},icon('file-text')),h('span',{class:'mp-bill-who'},h('strong',{},'تاريخ مراجعة فاتورة البيع'),h('small',{},mark(doc.doc_no))))))]:[]),note('المراجع تخص حركات الصنف بالفترة، مش فهرس لكل الفواتير. فتح المستند حسب صلاحية نوعه.'),refsPartial?simple('بعض المراجع تعذّر التحقق منها.',true):document.createDocumentFragment());
  }
  async function load(){
    req?.abort();const r=new AbortController();req=r;item=null;refs=new Map();refsPartial=false;stockVal=null;profit=null;movementSnapshot=null;exp.disabled=true;profitState='busy';movement=null;suppliers=null;
    if(!current(r))return;if(!navigator.onLine){kind='offline';draw();return;}kind='loading';draw();
    const opts={signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(12000)])};const base={p_business:business.id};const window={...base,p_from:range.from,p_to:range.to};
    try{
      cat=verifiedStockCatalog(await read('sync_pull',base,opts),business.id);if(!current(r))return;item=exactStockProduct(cat,id,'all');
      if(!item){kind='missing';draw();return;}
      const jobs=[];
      if(view==='overview'&&canCost()){
        if(item.is_active!==false) jobs.push(read('report_stock',{...base,p_warehouse:null},opts).then(rows=>{if(current(r))stockVal=verifiedStockCosts(rows,stockItems(cat,'all')).get(id)?.value;}));
        jobs.push(read('report_profit_by_product',window,opts).then(rows=>{if(!Array.isArray(rows))throw Error('PRODUCT_REPORT_INVALID');const selected=rows.filter(x=>x?.product_id===id);if(!current(r))return;if(!selected.length){profitState='empty';return;}if(selected.length!==1||!['qty_base','sales','cogs','profit'].every(k=>n(selected[0][k])))throw Error('PRODUCT_REPORT_INVALID');profit=selected[0];profitState='ready';}));
      }
      if(view==='suppliers')jobs.push(read('product_supplier_summary',{...base,p_product:id},opts).then(rows=>{if(!Array.isArray(rows)||!rows.every(s=>s&&text(s.supplier)&&n(s.total_qty_base)&&n(s.invoice_count)))throw Error('PRODUCT_SUPPLIER_INVALID');if(current(r))suppliers=rows;}));
      if((view==='moves'||view==='refs')&&canCost())jobs.push((async()=>{
        const m=productMovement(await read('report_item_movement',{...window,p_product:id},opts),range);if(!current(r))return;movement=m;
        for(const [name,set] of Object.entries(stockDocIds(m.rows))){if(!canOpen(name)){refsPartial=true;continue;}const ids=[...set];for(let i=0;i<ids.length;i+=35){if(!current(r))return;const batch=ids.slice(i,i+35);try{const q=new URLSearchParams({id:'in.('+batch.join(',')+')',business_id:'eq.'+business.id,select:'id,business_id,status,doc_no,document_date',limit:String(batch.length)});const docs=await select(name,q.toString(),opts);if(!current(r))return;if(!Array.isArray(docs)||docs.some(d=>d.business_id!==business.id||!batch.includes(d.id)||!text(d.doc_no)||d.status!=='posted'||!statementRange(d.document_date,d.document_date)))throw Error('PRODUCT_REFERENCE_INVALID');if(docs.length!==batch.length)refsPartial=true;for(const d of docs)refs.set(name+':'+d.id,{...d,table:name,date:d.document_date});}catch{if(current(r))refsPartial=true;}}}
      })());
      await Promise.allSettled(jobs);if(current(r)){kind='ready';draw();}
    }catch{if(current(r)){kind=navigator.onLine?'error':'offline';draw();}}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  frame.stockBoard={dispose(){life.abort();req?.abort();if(more.open)more.close();if(period.open)period.close();if(history.open)history.close();if(movePicker.sheet.open)movePicker.sheet.close();}};load();return frame;
}
