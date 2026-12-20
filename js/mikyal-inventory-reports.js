import {h,monthStart,today,warehouseLabel} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {verifiedStockCatalog,stockItems,verifiedStockCosts} from './mikyal-stock.js';
import {statementRange,validProductRangeLabel} from './mikyal-product-range.js';
import {filterAction,filterChip,filterDefault,filterDateLabel,reportFilters} from './mikyal-report-filters.js';
import {validPartyAccountId} from './mikyal-party-accounts.js';
const name={damage:'تالف',loss:'فاقد',expiry:'منتهي',breakage:'كسر',theft:'سرقة مسجّلة',other:'حادث آخر',count_increase:'زيادة قيد الجرد'};
const isText=v=>typeof v==='string'&&!!v.trim();
const number=v=>(typeof v==='number'||typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v));
const shortDate=new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',timeZone:'UTC',numberingSystem:'latn'});
const dayLabel=date=>shortDate.format(new Date(date+'T12:00:00Z'));
const qtyFormat=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const moneyFormat=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
const btn=(text,fn,ic)=>h('button',{type:'button',class:'mp-outline',onclick:fn},ic?icon(ic):null,text);
const bdi=v=>h('bdi',{dir:'ltr'},v);
const metric=(label,val)=>h('div',{},h('dt',{},label),h('dd',{},val));
const tiles=(...rows)=>h('div',{class:'mp-archive-list'},rows);
const section=(heading,...rows)=>h('section',{},h('div',{class:'mp-section-name'},h('h2',{},heading)),rows);
const row=(label,sub,val,link,tag)=>h(link?'a':'div',{class:'mp-archive-row mp-inv-report-row',href:link},h('span',{class:'mp-bill-mark'},icon('package')),h('span',{class:'mp-bill-who'},h('strong',{},label),h('small',{},sub)),h('span',{class:'mp-archive-amount'},h('strong',{},val),tag?h('small',{class:'mp-bill-state mp-stock-low'},icon('triangle-alert'),tag):null));
export function checkedCountDamage(data,period){
  if(!data||!Array.isArray(data.counts)||!Array.isArray(data.damage))throw Error('INVENTORY_REPORT_BAD');
  const base=r=>r&&isText(r.product)&&statementRange(r.date,r.date)&&r.date>=period.from&&r.date<=period.to;
  if(!data.counts.every(r=>base(r)&&isText(r.count_no)&&number(r.system)&&number(r.counted)&&number(r.diff))||!data.damage.every(r=>base(r)&&Object.hasOwn(name,r.type)&&number(r.qty)&&Number(r.qty)>0&&isText(r.reason)))throw Error('INVENTORY_ROWS_BAD');
  return {counts:data.counts,damage:data.damage};
}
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
  const reportStock=kind==='stock-report',label=reportStock?'قيمة المخزون':'الجرد والتالف',scope=new AbortController(),signal=scope.signal;
  let request,catalog=null,warehouse='',value=null,counts=null,linkIssue=false,period={from:monthStart(),to:today()},state='loading';
  const here=r=>!signal.aborted&&active()&&(!r||request===r&&!r.signal.aborted);
  const code=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=n=>h('bdi',{dir:'ltr'},moneyFormat.format(n),code?[' ',h('small',{class:'mp-currency'},code)]:null);
  const q=n=>bdi((n>0?'+':'')+qtyFormat.format(n));
  const more=pilotMore('ar',ctx),nav=pilotNav('more','ar',()=>more.showModal());nav.querySelector('button').setAttribute('aria-current','page');
  const theme=h('button',{type:'button',class:'mp-theme','aria-label':'تبديل الوضع الداكن',onclick:()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}},icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},business.name))),theme);
  const body=h('div',{class:'mp-inv-report-content'}),control=h('div',{class:'mp-stock-window'}),scopeLabel=h('span',{class:'muted'}),status=h('p',{role:'alert',class:'mp-register-error'});
  let type='',snapshot=null,checkedAt=0,exporting=false;
  const chips=h('div',{class:'mp-report-chips'});
  const picker=reportFilters({dated:!reportStock,get:()=>({...period,warehouse,type}),defaults:()=>({...filterDefault(),warehouse:'all',type:''}),
    dimensions:()=>reportStock?[['warehouse','المستودع',[['all','كل المستودعات'],...(catalog?.warehouses||[]).map(w=>[w.id,warehouseLabel(w,catalog.warehouses)])]]]:[['type','نوع الحركة',[['','الجرد والتالف'],['count','الجرد فقط'],['damage','التالف فقط']]]],
    onApply:next=>{period={from:next.from,to:next.to};warehouse=next.warehouse;type=next.type;load();}});
  const sheet=picker.sheet,show=filterAction('تصفية وفرز',picker.open,'report-filters');
  const fresh=()=>snapshot&&frame.isConnected&&here()&&navigator.onLine&&Date.now()-checkedAt<120000;
  const exp=filterAction('معاينة وتصدير',async()=>{if(!fresh()||exporting)return;const doc=snapshot;exporting=true;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&snapshot===doc)await showReportExport(doc,{fresh:()=>fresh()&&snapshot===doc,signal});}finally{exporting=false;}
  },'report-export','download');exp.disabled=true;
  control.append(scopeLabel,h('div',{class:'mp-report-export-actions'},show,exp));
  const make=(columns,rows,totals)=>{snapshot={title:label,business:business.name,name:'report-'+kind+(reportStock?'':'-'+period.from+'-'+period.to),scope:[reportStock?'لقطة حالية · '+scopeLabel.textContent:filterDateLabel(period),...reportStock?['العملة: '+code]:['نوع الحركة: '+(type==='count'?'الجرد فقط':type==='damage'?'التالف فقط':'الجرد والتالف')]],totals,columns,rows};checkedAt=Date.now();exp.disabled=false;};
  const frame=h('div',{class:'mk-purchase mk-inventory-report',dir:'rtl'},brand,h('div',{class:'mp-body'},h('header',{class:'mp-head'},h('a',{class:'mp-text-btn mp-sp-back',href:'#/reports'},icon('left'),'رجوع ',h('span',{},' · التقارير')),h('h1',{},label),h('p',{class:'muted'},reportStock?'لقطة حالية بالتكلفة، وليست تقريراً لفترة ماضية.':'سجلان منفصلان؛ سطر الجرد مش حادث تالف.')),control,chips,body,h('a',{class:'mp-outline mp-inv-report-classic',href:'#/reports/classic/'+(reportStock?'stock':'counts')},'التقرير القديم والتصدير')),h('div',{class:'mp-dock'},nav),more,sheet);
  const notice=text=>h('p',{class:'mp-info'},icon('info'),text);
  const empty=(text,retry=false)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},text),retry?btn('أعد التحميل',load):null);
  const productLink=(id,view)=>'#/items/file/'+encodeURIComponent(id)+'/'+view+(reportStock?'':'?from='+period.from+'&to='+period.to);
  function draw(){
    show.disabled=reportStock&&!catalog;scopeLabel.textContent=reportStock?(warehouse==='all'?'كل المستودعات':catalog?warehouseLabel(catalog.warehouses.find(w=>w.id===warehouse),catalog.warehouses):''):validProductRangeLabel(period);
    chips.replaceChildren(...(!reportStock&&type?[filterChip('نوع الحركة',type==='count'?'الجرد فقط':'التالف فقط')]:[]));
    if(state!=='ready'){body.replaceChildren(empty(state==='loading'?'جارٍ تحميل التقرير…':state==='offline'?'التقرير المؤكد يحتاج إنترنت.':'ما قدرنا نتحقق من التقرير.',state!=='loading'));return;}
    if(reportStock){
      const items=stockItems(catalog,warehouse),total=[...value.values()].reduce((a,v)=>a+v.value,0);
      make(['الصنف','الكمية الأساسية','القيمة بالتكلفة'],items.map(i=>[i.name,i.qty,value.get(i.id)?.value??'غير متاح']),[['إجمالي قيمة المخزون بالتكلفة',total]]);
      body.replaceChildren(h('dl',{class:'mp-metrics'},metric('قيمة المخزون بالتكلفة',money(total)),metric('أصناف عند حد الطلب أو أقل',bdi(String(items.filter(x=>x.low).length)))),items.length?tiles(items.map(i=>row(i.name,[bdi(qtyFormat.format(i.qty)),' '+(i.base?.unit_name||'وحدة أساس'),i.base?' · وحدة الأساس':null],money(value.get(i.id).value),productLink(i.id,'overview'),i.low?'عند حد الطلب':null))):empty('ما في أصناف فعّالة للعرض.'),notice('الإجمالي حسب المستودع المختار، وما بيشمل تعديلات محلية لسه ما ترحّلت.'));return;
    }
    const selectedCounts=type==='damage'?[]:counts.counts,selectedDamage=type==='count'?[]:counts.damage;
    make(['التاريخ','الصنف','الحركة','فرق أو كمية أساسية','التفاصيل'],[...selectedCounts.map(r=>[r.date,r.product,'جرد',Number(r.diff),`${r.count_no} · النظام ${r.system}، المعدود ${r.counted}`]),...selectedDamage.map(r=>[r.date,r.product,name[r.type],-Number(r.qty),r.reason])],[]);
    const countRows=selectedCounts.map(r=>row(r.product,[dayLabel(r.date),' · ',bdi(r.count_no),' · النظام ',bdi(qtyFormat.format(Number(r.system))) ,'، المعدود ',bdi(qtyFormat.format(Number(r.counted)))],[q(Number(r.diff)),h('small',{class:'mp-inv-qty-unit'},'وحدة أساس')]));
    const damageRows=selectedDamage.map(r=>row(r.product,[dayLabel(r.date),' · ',r.reason],[q(-Number(r.qty)),h('small',{class:'mp-inv-qty-unit'},'وحدة أساس')],r.productId?productLink(r.productId,'moves'):null,name[r.type]));
    const countGroup=section('الجرد المسجّل',countRows.length?tiles(countRows):empty('ما في جرد مسجّل بهالفترة.'));
    const damageGroup=section('أحداث التالف',damageRows.length?tiles(damageRows):empty('ما في أحداث تالف مسجّلة بهالفترة.'));
    body.replaceChildren(...[type==='damage'?null:countGroup,type==='count'?null:damageGroup,notice('مسودة العدّ ما بتغيّر المخزون قبل ما تنسجّل.'),linkIssue?empty('بعض روابط الأصناف ما كانت قابلة للتحقق. حركات التقرير ظلت معروضة.'):null].filter(Boolean));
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
      if(here(r)){state='ready';draw();}
    }catch{if(here(r)){if(reportStock)catalog=null;state=navigator.onLine?'error':'offline';draw();}}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  frame.stockBoard={dispose(){scope.abort();request?.abort();if(sheet.open)sheet.close();if(more.open)more.close();}};load();return frame;
}
