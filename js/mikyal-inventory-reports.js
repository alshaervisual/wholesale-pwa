import {currentLanguage,mkText} from './mikyal-more.js';
import {purchaseRangeLabel} from './mikyal-purchase-register.js';
import {h,monthStart,today,warehouseLabel,loadingSkeleton} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {verifiedStockCatalog,stockItems,verifiedStockCosts} from './mikyal-stock.js';
import {validProductRangeLabel} from './mikyal-product-range.js';
import {filterAction,filterChip,filterDefault,filterDateLabel,reportFilters,reportToolbar} from './mikyal-report-filters.js';
import {validPartyAccountId, countDamageLabels as name, reportText as isText, reportNumber as number, checkedCountDamage} from './mikyal-report-validation.js';
export {checkedCountDamage};
const shortDate=new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',timeZone:'UTC',numberingSystem:'latn'});
const shortDateEn=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'});
const dayLabel=(date,lang)=>(lang==='en'?shortDateEn:shortDate).format(new Date(date+'T12:00:00Z'));
const damageEn=Object.freeze({damage:'Damage',loss:'Loss',expiry:'Expired',breakage:'Breakage',theft:'Recorded theft',other:'Other incident',count_increase:'Increase under count'});
const qtyFormat=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const moneyFormat=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
const btn=(text,fn,ic)=>h('button',{type:'button',class:'mp-outline',onclick:fn},ic?icon(ic):null,text);
const bdi=v=>h('bdi',{dir:'ltr'},v);
const metric=(label,val)=>h('div',{},h('dt',{},label),h('dd',{},val));
const tiles=(...rows)=>h('div',{class:'mp-archive-list'},rows);
const section=(heading,...rows)=>h('section',{},h('div',{class:'mp-section-name'},h('h2',{},heading)),rows);
const row=(label,sub,val,link,tag)=>h(link?'a':'div',{class:'mp-archive-row mp-inv-report-row',href:link},h('span',{class:'mp-bill-mark'},icon('package')),h('span',{class:'mp-bill-who'},h('strong',{},label),h('small',{},sub)),h('span',{class:'mp-archive-amount'},h('strong',{},val),tag?h('small',{class:'mp-bill-state mp-stock-low'},icon('triangle-alert'),tag):null));
const signature=(r)=>JSON.stringify([r.date,r.product,Number(r.qty),r.type,r.reason]);
export function exactDamageRows(rows,records,biz){
  if(!Array.isArray(records)||records.length!==rows.length)throw Error('DAMAGE_RECORD_COUNT');
  const checks=new Map(),used=new Set();for(const r of rows){const key=signature(r);checks.set(key,(checks.get(key)||0)+1);}
  const all=records.map(r=>{
    const p=r?.products;
    if(r?.business_id!==biz||!validPartyAccountId(r.id)||used.has(r.id)||p?.id!==r.product_id||p?.business_id!==biz||!validPartyAccountId(r.product_id)||!isText(p.name)||!number(r.quantity_base))throw Error('DAMAGE_RECORD_SCOPE');
    used.add(r.id);const row={date:r.event_date,product:p.name,qty:r.quantity_base,type:r.event_type,reason:r.reason,productId:p.is_active===true?r.product_id:null};
    const key=signature(row),count=checks.get(key);if(!count)throw Error('DAMAGE_RECORD_MISMATCH');checks.set(key,count-1);return row;
  });
  return all;
}
export function mountInventoryReport({ctx,business,active,kind,read,select,applyTheme}){
  let lang=currentLanguage();const L=(ar,en)=>mkText(ar,en,lang),damageType=key=>lang==='en'?damageEn[key]:name[key];
  const reportStock=kind==='stock-report',title=()=>reportStock?L('قيمة المخزون',"Inventory value"):L('الجرد والتالف',"Stock counts and damage"),scope=new AbortController(),signal=scope.signal;
  let request,catalog=null,warehouse='',value=null,counts=null,linkIssue=false,period={from:monthStart(),to:today()},state='loading';
  const here=r=>!signal.aborted&&active()&&(!r||request===r&&!r.signal.aborted);
  const code=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=n=>h('bdi',{dir:'ltr'},moneyFormat.format(n),code?[' ',h('small',{class:'mp-currency'},code)]:null);
  const q=n=>bdi((n>0?'+':'')+qtyFormat.format(n));
  const more=pilotMore(lang,ctx,{onLanguage:next=>{if(!here())return;lang=next;localize();draw();}}),nav=pilotNav('more',lang,e=>more.openMore(e.currentTarget));nav.querySelector('button').setAttribute('aria-current','page');
  const theme=h('button',{type:'button',class:'mp-theme','aria-label':L('تبديل الوضع الداكن',"Toggle dark mode"),onclick:()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}},icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},L('مكيال',"Mikyal")),h('small',{},business.name))),theme);
  const body=h('div',{class:'mp-inv-report-content'}),scopeLabel=h('span',{class:'muted'}),status=h('p',{role:'alert',class:'mp-register-error'});
  let type='',snapshot=null,checkedAt=0,exporting=false;
  const chips=h('div',{class:'mp-report-chips'});
  const picker=reportFilters({dated:!reportStock,locale:()=>lang,get:()=>({...period,warehouse,type}),defaults:()=>({...filterDefault(),warehouse:'all',type:''}),
    dimensions:()=>reportStock?[['warehouse',L('المستودع',"Warehouse"),[['all',L('كل المستودعات',"All warehouses")],...(catalog?.warehouses||[]).map(w=>[w.id,warehouseLabel(w,catalog.warehouses)])]]]:[['type',L('نوع الحركة',"Movement type"),[['',L('الجرد والتالف',"Stock counts and damage")],['count',L('الجرد فقط',"Counts only")],['damage',L('التالف فقط',"Damage only")]]]],
    onApply:next=>{period={from:next.from,to:next.to};warehouse=next.warehouse;type=next.type;return load();}});
  const sheet=picker.sheet,show=filterAction(L('تصفية وفرز',"Filter and sort"),picker.open,'report-filters');
  const fresh=()=>snapshot&&frame.isConnected&&here()&&navigator.onLine&&Date.now()-checkedAt<120000;
  const exp=filterAction(L('معاينة وتصدير',"Preview and export"),async()=>{if(!fresh()||exporting)return;const doc=snapshot;exporting=true;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&snapshot===doc)await showReportExport(doc,{fresh:()=>fresh()&&snapshot===doc,signal,businessId:business.id,read});}finally{exporting=false;}
  },'report-export','download');exp.disabled=true;
  const control=reportToolbar(scopeLabel,show,exp);
  const make=(columns,rows,totals)=>{snapshot={locale:lang,title:title(),business:business.name,name:'report-'+kind+(reportStock?'':'-'+period.from+'-'+period.to),scope:[reportStock?L('لقطة حالية · ',"Current snapshot · ")+scopeLabel.textContent:lang==='en'?purchaseRangeLabel(period.from,period.to,lang):filterDateLabel(period),...reportStock?[L('العملة: ',"Currency: ")+code]:[L('نوع الحركة: ',"Movement type: ")+(type==='count'?L('الجرد فقط',"Counts only"):type==='damage'?L('التالف فقط',"Damage only"):L('الجرد والتالف',"Stock counts and damage"))]],totals,columns,rows};exp.disabled=!fresh();};
  const frame=h('div',{class:'mk-purchase mk-inventory-report',dir:lang==='en'?'ltr':'rtl',lang},brand,h('div',{class:'mp-body'},h('header',{class:'mp-head'},h('a',{class:'mp-text-btn mp-sp-back',href:'#/reports'},icon('left'),L('رجوع ',"Back "),h('span',{},L(' · التقارير'," · Reports"))),h('h1',{},title()),h('p',{class:'muted'},reportStock?L('لقطة حالية بالتكلفة، وليست تقريراً لفترة ماضية.',"Current inventory at cost, not a report for a past period."):L('سجلان منفصلان؛ سطر الجرد مش حادث تالف.',"Two separate records. A stock count is not a damage event."))),control,chips,body,h('a',{class:'mp-outline mp-inv-report-classic',href:'#/reports/classic/'+(reportStock?'stock':'counts')},L('التقرير القديم والتصدير',"Classic report and export"))),h('div',{class:'mp-dock'},nav),more,sheet);
  function localize(){
    frame.lang=lang;frame.dir=lang==='en'?'ltr':'rtl';theme.setAttribute('aria-label',L('تبديل الوضع الداكن','Toggle dark mode'));brand.querySelector('strong').textContent=L('مكيال','Mikyal');
    const head=frame.querySelector('.mp-head'),back=head.querySelector('a');back.childNodes[1].textContent=L('رجوع ','Back ');back.querySelector('span').textContent=L(' · التقارير',' · Reports');head.querySelector('h1').textContent=title();head.querySelector('p').textContent=reportStock?L('لقطة حالية بالتكلفة، وليست تقريراً لفترة ماضية.','Current inventory at cost, not a report for a past period.'):L('سجلان منفصلان؛ سطر الجرد مش حادث تالف.','Two separate records. A stock count is not a damage event.');
    show.lastChild.textContent=L('تصفية وفرز','Filter and sort');exp.lastChild.textContent=L('معاينة وتصدير','Preview and export');control.querySelector('[role=group]').setAttribute('aria-label',L('إجراءات التقرير','Report actions'));frame.querySelector('.mp-inv-report-classic').textContent=L('التقرير القديم والتصدير','Classic report and export');
  }
  const notice=text=>h('p',{class:'mp-info'},icon('info'),text);
  const empty=(text,retry=false)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},text),retry?btn(L('أعد التحميل',"Reload"),load):null);
  const productLink=(id,view)=>'#/items/file/'+encodeURIComponent(id)+'/'+view+(reportStock?'':'?from='+period.from+'&to='+period.to);
  function draw(){
    show.disabled=reportStock&&!catalog;scopeLabel.textContent=reportStock?(warehouse==='all'?L('كل المستودعات',"All warehouses"):catalog?warehouseLabel(catalog.warehouses.find(w=>w.id===warehouse),catalog.warehouses):''):lang==='en'?purchaseRangeLabel(period.from,period.to,lang):validProductRangeLabel(period);
    chips.replaceChildren(...(!reportStock&&type?[filterChip(L('نوع الحركة',"Movement type"),type==='count'?L('الجرد فقط',"Counts only"):L('التالف فقط',"Damage only"))]:[]));
    if(state==='loading'){body.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},L('جارٍ تحميل التقرير…',"Loading report…")),loadingSkeleton(reportStock?'report':'table'));return;}
    if(state!=='ready'){body.replaceChildren(empty(state==='offline'?L('التقرير المؤكد يحتاج إنترنت.',"A verified report needs an internet connection."):L('ما قدرنا نتحقق من التقرير.',"Could not verify the report."),true));return;}
    if(reportStock){
      const items=stockItems(catalog,warehouse),total=[...value.values()].reduce((a,v)=>a+v.value,0);
      make([L('الصنف',"Product"),L('الكمية الأساسية',"Base quantity"),L('القيمة بالتكلفة',"Value at cost")],items.map(i=>[i.name,i.qty,value.get(i.id)?.value??L('غير متاح',"Unavailable")]),[[L('إجمالي قيمة المخزون بالتكلفة',"Total inventory value at cost"),total]]);
      body.replaceChildren(h('dl',{class:'mp-metrics'},metric(L('قيمة المخزون بالتكلفة',"Inventory value at cost"),money(total)),metric(L('أصناف عند حد الطلب أو أقل',"Products at or below reorder point"),bdi(String(items.filter(x=>x.low).length)))),items.length?tiles(items.map(i=>row(i.name,[bdi(qtyFormat.format(i.qty)),' '+(i.base?.unit_name||L('وحدة أساس',"base unit")),i.base?L(' · وحدة الأساس'," · base unit"):null],money(value.get(i.id).value),productLink(i.id,'overview'),i.low?L('عند حد الطلب',"At reorder point"):null))):empty(L('ما في أصناف فعّالة للعرض.',"No active products to show.")),notice(L('الإجمالي حسب المستودع المختار، وما بيشمل تعديلات محلية لسه ما ترحّلت.',"The total is for the selected warehouse and excludes local changes that have not been posted.")));return;
    }
    const selectedCounts=type==='damage'?[]:counts.counts,selectedDamage=type==='count'?[]:counts.damage;
    make([L('التاريخ',"Date"),L('الصنف',"Product"),L('الحركة',"Movement"),L('فرق أو كمية أساسية',"Difference or base quantity"),L('التفاصيل',"Details")],[...selectedCounts.map(r=>[r.date,r.product,L('جرد',"Stock count"),Number(r.diff),r.count_no+L(' · النظام ',' · Expected ')+r.system+L('، المعدود ',', counted ')+r.counted]),...selectedDamage.map(r=>[r.date,r.product,damageType(r.type),-Number(r.qty),r.reason])],[]);
    const countRows=selectedCounts.map(r=>row(r.product,[dayLabel(r.date,lang),' · ',bdi(r.count_no),L(' · النظام '," · Expected "),bdi(qtyFormat.format(Number(r.system))) ,L('، المعدود ',", counted "),bdi(qtyFormat.format(Number(r.counted)))],[q(Number(r.diff)),h('small',{class:'mp-inv-qty-unit'},L('وحدة أساس',"base unit"))]));
    const damageRows=selectedDamage.map(r=>row(r.product,[dayLabel(r.date,lang),' · ',r.reason],[q(-Number(r.qty)),h('small',{class:'mp-inv-qty-unit'},L('وحدة أساس',"base unit"))],r.productId?productLink(r.productId,'moves'):null,damageType(r.type)));
    const countGroup=section(L('الجرد المسجّل',"Posted stock counts"),countRows.length?tiles(countRows):empty(L('ما في جرد مسجّل بهالفترة.',"No stock counts were posted in this period.")));
    const damageGroup=section(L('أحداث التالف',"Damage events"),damageRows.length?tiles(damageRows):empty(L('ما في أحداث تالف مسجّلة بهالفترة.',"No damage events were recorded in this period.")));
    body.replaceChildren(...[type==='damage'?null:countGroup,type==='count'?null:damageGroup,notice(L('مسودة العدّ ما بتغيّر المخزون قبل ما تنسجّل.',"A draft stock count does not change inventory until it is posted.")),linkIssue?empty(L('بعض روابط الأصناف ما كانت قابلة للتحقق. حركات التقرير ظلت معروضة.',"Some product links could not be verified. The report still shows the movements.")):null].filter(Boolean));
  }
  async function load(){
    request?.abort();const r=new AbortController();request=r;state='loading';linkIssue=false;snapshot=null;exp.disabled=true;
    if(!here(r))return;if(!navigator.onLine){state='offline';draw();return;}draw();
    const opts={signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(12000)])},a={p_business:business.id};
    try{
      if(reportStock){
        catalog=verifiedStockCatalog(await read('sync_pull',a,opts),business.id);if(!here(r))return;
        if(!warehouse||warehouse!=='all'&&!catalog.warehouses.some(w=>w.id===warehouse)){const defaults=catalog.warehouses.filter(w=>w.is_default);warehouse=defaults.length===1?defaults[0].id:catalog.warehouses.length===1?catalog.warehouses[0].id:'all';}
        const data=await read('report_stock',{...a,p_warehouse:warehouse==='all'?null:warehouse},opts);if(!here(r))return;value=verifiedStockCosts(data,stockItems(catalog,warehouse));
      }else{
        const response=await read('report_counts_damage',{...a,p_from:period.from,p_to:period.to},opts);if(!here(r))return;counts=checkedCountDamage(response,period);
        if(counts.damage.length){try{
          const q0=new URLSearchParams({select:'id,business_id,product_id,event_date,quantity_base,event_type,reason,products!damage_events_product_id_business_id_fkey(id,business_id,name,is_active)',business_id:'eq.'+business.id,and:'(event_date.gte.'+period.from+',event_date.lte.'+period.to+')',order:'event_date.asc,id.asc',limit:'1000'});
          const linked=await select('damage_events',q0.toString(),opts);if(!here(r))return;if(!Array.isArray(linked))throw Error('DAMAGE_REFERENCE_BAD');
          counts={...counts,damage:exactDamageRows(counts.damage,linked,business.id)};
        }catch{if(here(r))linkIssue=true;}}
      }
      if(here(r)){state='ready';checkedAt=Date.now();draw();}
    }catch{if(here(r)){if(reportStock)catalog=null;state=navigator.onLine?'error':'offline';draw();}}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  frame.stockBoard={dispose(){scope.abort();request?.abort();if(sheet.open)sheet.close();if(more.open)more.close();}};localize();load();return frame;
}
