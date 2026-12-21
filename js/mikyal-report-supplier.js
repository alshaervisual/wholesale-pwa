import {h, loadingSkeleton} from './util.js';
import {iconEl as icon} from './icons.js';
import {currentLanguage,mkText} from './mikyal-more.js';
import {reportFrame} from './mikyal-reports-board.js';
import {supplierReportChoices,supplierReportRows,reportDecimal,detailTitle,detailCols,sortNames,verifyDetailFilter} from './mikyal-report-detail-data.js';
import {filterAction,filterChip,filterDefault,filterDateLabel,reportFilters,reportToolbar} from './mikyal-report-filters.js';

const uniqueOptions=map=>{const buckets=new Map();for(const [id,name] of map)buckets.set(name,(buckets.get(name)||0)+1);return [...map].map(([id,name])=>[id,buckets.get(name)>1?`${name} · ${id.slice(-8)}`:name]);};
const nameFor={purchase:'supplier-purchases',payment:'supplier-payments'};
const enSort={newest:'Newest first',oldest:'Oldest first',highest:'Highest amount first',lowest:'Lowest amount first'};
const enCols={purchase:['Date','Document no.','Supplier','Warehouse','Amount','Currency'],payment:['Date','Document no.','Supplier','Cash account','Amount','Currency']};
const statuses={offline:['التقرير المؤكد يحتاج إنترنت.','Connect to the internet to verify the report.'],loading:['جارٍ التحقق من التقرير…','Verifying the report…'],wide:['النتيجة كبيرة. اختَر فترة أقصر أو مورد واحد.','Too many results. Choose a shorter date range or one supplier.'],selection:['ما قدرنا نتحقق من المورد أو الحساب المختار. عدّل التصفية.','Could not verify the selected supplier or account. Change the filters.'],invalid:['ما قدرنا نتحقق من كل البيانات، التصدير غير متاح.','Could not verify all report data. Export is unavailable.']};
export function mountSupplierReport({ctx,business,active,applyTheme,kind,read,select,params,canOpen}){
  let lang=currentLanguage();const T=(ar,en)=>mkText(ar,en,lang);
  const {frame,body,header,more,setLanguage}=reportFrame({ctx,business,applyTheme,language:lang,modifier:'mk-report-details',onLanguage(next,sheet){lang=next;sheet.close();paint();}});
  const life=new AbortController();let job,choices,snapshot,verified,phase='loading',checkedAt=0,exporting=false;
  const defaults=()=>({...filterDefault(),supplier:'',place:'',sort:'newest'});
  let filters=defaults();
  try{filters=verifyDetailFilter(kind,{...filters,...Object.fromEntries([...params.entries()].filter(([key])=>Object.hasOwn(filters,key)))});}catch{}
  const buy=kind==='purchase',title=()=>T(detailTitle[kind],buy?'Supplier purchases':'Supplier payments');
  const placeTitle=()=>buy?T('المستودع','Warehouse'):T('الصندوق','Cash account');
  const sortLabel=key=>T(sortNames[key],enSort[key]),anySupplier=()=>T('كل الموردين','All suppliers'),anyPlace=()=>T('الكل','All');
  const result=h('div',{class:'mp-report-content'}),chips=h('div',{class:'mp-report-chips'});
  const filterBtn=filterAction('تصفية وفرز',()=>picker.open(),'report-filters');filterBtn.disabled=true;filterBtn.setAttribute('aria-haspopup','dialog');
  const exportBtn=filterAction('معاينة وتصدير',async()=>{
    if(!fresh()||exporting)return;
    exporting=true;const frozen=snapshot;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&frozen===snapshot)await showReportExport(frozen,{fresh:()=>fresh()&&snapshot===frozen,signal:life.signal,businessId:business.id,read});}
    finally{exporting=false;}
  },'report-export','download');exportBtn.disabled=true;
  const picker=reportFilters({get:()=>filters,defaults,locale:()=>lang,onApply:next=>{filters=next;const p=new URLSearchParams(filters);history.replaceState(history.state,'','#/reports/'+nameFor[kind]+'?'+p);return load();},
    dimensions:()=>[['supplier',T('المورد','Supplier'),[['',anySupplier()],...uniqueOptions(choices.suppliers)]],['place',placeTitle(),[['',anyPlace()],...uniqueOptions(choices.places)]],['sort',T('الترتيب','Sort order'),Object.keys(sortNames).map(key=>[key,sortLabel(key)])]]});
  const reload=()=>filterAction(T('أعد التحميل','Reload'),load,null,'refresh-cw');
  const back=h('a',{class:'mp-text-btn mp-sp-back',href:'#/reports'},icon('left'),h('span'));
  const heading=h('h1'),lead=h('p',{class:'muted'});header.append(back,heading,lead);
  const toolbar=reportToolbar(null,filterBtn,exportBtn);body.append(toolbar,chips,result);frame.append(picker.sheet);
  const here=r=>!life.signal.aborted&&active()&&frame.isConnected&&r===job&&!r.signal.aborted;
  const fresh=()=>active()&&!life.signal.aborted&&frame.isConnected&&navigator.onLine&&snapshot&&Date.now()-checkedAt<120000;
  const dates=()=>T(filterDateLabel(filters),filters.from===filters.to?filters.from:`${filters.from} to ${filters.to}`);
  const scope=()=>[[T('الفترة','Period'),dates()],[T('المورد','Supplier'),(choices&&uniqueOptions(choices.suppliers).find(([id])=>id===filters.supplier)?.[1])||anySupplier()],[placeTitle(),(choices&&uniqueOptions(choices.places).find(([id])=>id===filters.place)?.[1])||anyPlace()],[T('الترتيب','Sort order'),sortLabel(filters.sort)]];
  function paint(){
    setLanguage(lang);heading.textContent=title();back.lastElementChild.textContent=T('التقارير','Reports');
    lead.textContent=buy?T('الفواتير المرحّلة الحالية، بدون النسخ المستبدلة.','Current posted invoices, excluding replaced versions.'):T('دفعات الموردين المرحّلة والسارية. الدفعات المعكوسة والاستردادات مش محسوبة.','Current posted supplier payments. Reversed payments and refunds are excluded.');
    filterBtn.lastChild.textContent=T('تصفية وفرز','Filter and sort');exportBtn.lastChild.textContent=T('معاينة وتصدير','Preview and export');toolbar.querySelector('.mp-report-toolbar-actions').setAttribute('aria-label',T('إجراءات التقرير','Report actions'));chips.setAttribute('aria-label',T('التصفية الحالية','Current filters'));
    snapshot=null;exportBtn.disabled=true;filterBtn.disabled=!choices;
    const knownChoices=choices&&(!filters.supplier||choices.suppliers.has(filters.supplier))&&(!filters.place||choices.places.has(filters.place));
    chips.replaceChildren(...(knownChoices?scope().map(([label,value])=>filterChip(label,value)):[]));
    if(phase!=='ready'||!verified){result.replaceChildren(h('p',{role:'status',class:'mp-register-blank','data-wireframe-status':phase==='loading'},T(...statuses[phase])),phase==='loading'?loadingSkeleton('table'):reload());return;}
    const {rows,totals}=verified;
    const summary=[[T('عدد المستندات','Documents'),String(rows.length)],...[...totals].map(([c,v])=>[T('المجموع (','Total (')+c+')',reportDecimal(v)])];
    snapshot={locale:lang,title:title(),business:business.name,name:nameFor[kind]+'-'+filters.from+'-'+filters.to,scope:scope().map(([label,value])=>label+': '+value),totals:summary,columns:lang==='en'?enCols[kind]:detailCols[kind],rows:rows.map(row=>[row.date,row.doc,row.supplier,row.place,reportDecimal(row.amount),row.currency])};
    exportBtn.disabled=false;
    const metrics=h('dl',{class:'mp-metrics'},summary.map(([label,val])=>h('div',{},h('dt',{},label),h('dd',{},h('bdi',{},val)))));
    const list=h('div',{class:'mp-archive-list'},rows.map(row=>{
      const href=buy&&canOpen()?'#/purchases/detail/'+row.id:null;
      return h(href?'a':'div',{href,class:'mp-archive-row mp-report-detail-row',dataset:{reportId:row.id}},h('span',{class:'mp-bill-mark'},icon(buy?'receipt':'wallet')),h('span',{class:'mp-bill-who'},h('strong',{},h('bdi',{},row.supplier)),h('small',{},h('bdi',{},row.doc),' · ',h('bdi',{},row.place)),h('small',{},h('bdi',{},row.date))),h('bdi',{class:'mp-archive-amount'},reportDecimal(row.amount),' ',row.currency));
    }));
    result.replaceChildren(metrics,rows.length?list:h('p',{role:'status',class:'mp-register-blank'},T('ما في نتائج لهالتصفية.','No results match these filters.')));
  }
  async function load(){
    job?.abort();const r=job=new AbortController();verified=null;phase=navigator.onLine?'loading':'offline';paint();if(phase==='offline')return;
    try{
      const signal=AbortSignal.any([life.signal,r.signal,AbortSignal.timeout(20000)]);
      const options=await supplierReportChoices(select,business.id,kind,signal);if(!here(r))return;
      choices=options;
      if(filters.supplier&&!choices.suppliers.has(filters.supplier)||filters.place&&!choices.places.has(filters.place))throw Error('REPORT_SELECTION_UNKNOWN');
      paint();const data=await supplierReportRows(select,business.id,kind,filters,choices,signal);if(!here(r))return;
      verified=data;checkedAt=Date.now();phase='ready';paint();
    }catch(e){if(here(r)){phase=e?.message==='REPORT_RESULT_TOO_WIDE'?'wide':e?.message==='REPORT_SELECTION_UNKNOWN'?'selection':'invalid';paint();}}
  }
  frame.reportsBoard={dispose(){life.abort();job?.abort();if(picker.sheet.open)picker.sheet.close();if(more.open)more.close();}};
  window.addEventListener('online',load,{signal:life.signal});window.addEventListener('offline',load,{signal:life.signal});
  paint();setTimeout(()=>{if(frame.isConnected&&!life.signal.aborted)load();},0);return frame;
}
