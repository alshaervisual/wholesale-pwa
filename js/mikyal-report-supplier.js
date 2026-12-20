import {h} from './util.js';
import {iconEl as icon} from './icons.js';
import {reportFrame} from './mikyal-reports-board.js';
import {supplierReportChoices,supplierReportRows,reportDecimal,detailTitle,detailCols,sortNames,verifyDetailFilter} from './mikyal-report-detail-data.js';
import {filterAction,filterChip,filterDefault,filterDateLabel,reportFilters} from './mikyal-report-filters.js';

const uniqueOptions=map=>{const buckets=new Map();for(const [id,name] of map)buckets.set(name,(buckets.get(name)||0)+1);return [...map].map(([id,name])=>[id,buckets.get(name)>1?`${name} · ${id.slice(-8)}`:name]);};
const nameFor={purchase:'supplier-purchases',payment:'supplier-payments'};
export function mountSupplierReport({ctx,business,active,applyTheme,kind,select,params,canOpen}){
  const {frame,body,header}=reportFrame({ctx,business,applyTheme,modifier:'mk-report-details'});
  const life=new AbortController();let job,choices,snapshot,checkedAt=0,exporting=false;
  const defaults=()=>({...filterDefault(),supplier:'',place:'',sort:'newest'});
  let filters=defaults();
  try{filters=verifyDetailFilter(kind,{...filters,...Object.fromEntries([...params.entries()].filter(([key])=>Object.hasOwn(filters,key)))});}catch{}
  const title=detailTitle[kind],buy=kind==='purchase',placeTitle=buy?'المستودع':'الصندوق';
  const result=h('div',{class:'mp-report-content'}),chips=h('div',{class:'mp-report-chips','aria-label':'التصفية الحالية'});
  const filterBtn=filterAction('تصفية وفرز',()=>picker.open(),'report-filters');filterBtn.disabled=true;filterBtn.setAttribute('aria-haspopup','dialog');
  const exportBtn=filterAction('معاينة وتصدير',async()=>{
    if(!fresh()||exporting)return;
    exporting=true;const frozen=snapshot;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&frozen===snapshot)await showReportExport(frozen,{fresh:()=>fresh()&&snapshot===frozen,signal:life.signal});}
    finally{exporting=false;}
  },'report-export','download');exportBtn.disabled=true;
  const picker=reportFilters({get:()=>filters,defaults,onApply:next=>{filters=next;const p=new URLSearchParams(filters);history.replaceState(history.state,'','#/reports/'+nameFor[kind]+'?'+p);load();},
    dimensions:()=>[['supplier','المورد',[['','كل الموردين'],...uniqueOptions(choices.suppliers)]],['place',placeTitle,[['','الكل'],...uniqueOptions(choices.places)]],['sort','الترتيب',Object.entries(sortNames)]]});
  const reload=()=>filterAction('أعد التحميل',load,null,'refresh-cw');
  header.append(h('a',{class:'mp-text-btn mp-sp-back',href:'#/reports'},icon('left'),'التقارير'),h('h1',{},title),h('p',{class:'muted'},buy?'الفواتير المرحّلة الحالية، بدون النسخ المستبدلة.':'دفعات الموردين المرحّلة والسارية. الدفعات المعكوسة والاستردادات مش محسوبة.'));
  body.append(h('div',{class:'mp-report-export-actions'},filterBtn,exportBtn),chips,result);frame.append(picker.sheet);
  const here=r=>!life.signal.aborted&&active()&&frame.isConnected&&r===job&&!r.signal.aborted;
  const fresh=()=>active()&&!life.signal.aborted&&frame.isConnected&&navigator.onLine&&snapshot&&Date.now()-checkedAt<120000;
  const scope=()=>[['الفترة',filterDateLabel(filters)],['المورد',(choices&&uniqueOptions(choices.suppliers).find(([id])=>id===filters.supplier)?.[1])||'كل الموردين'],[placeTitle,(choices&&uniqueOptions(choices.places).find(([id])=>id===filters.place)?.[1])||'الكل'],['الترتيب',sortNames[filters.sort]]];
  async function load(){
    job?.abort();const r=job=new AbortController();snapshot=null;exportBtn.disabled=true;result.replaceChildren();
    if(!navigator.onLine){result.append(h('p',{role:'status',class:'mp-register-blank'},'التقرير المؤكد يحتاج إنترنت.'),reload());return;}
    result.append(h('p',{role:'status',class:'mp-register-blank'},'جارٍ التحقق من التقرير…'));
    try{
      const signal=AbortSignal.any([life.signal,r.signal,AbortSignal.timeout(20000)]);
      const options=await supplierReportChoices(select,business.id,kind,signal);if(!here(r))return;
      choices=options;filterBtn.disabled=false;
      if(filters.supplier&&!choices.suppliers.has(filters.supplier)||filters.place&&!choices.places.has(filters.place))throw Error('REPORT_SELECTION_UNKNOWN');
      chips.replaceChildren(...scope().map(([label,value])=>filterChip(label,value)));
      const {rows,totals}=await supplierReportRows(select,business.id,kind,filters,choices,signal);if(!here(r))return;
      const summary=[['عدد المستندات',String(rows.length)],...[...totals].map(([c,v])=>['المجموع ('+c+')',reportDecimal(v)])];
      snapshot={title,business:business.name,name:nameFor[kind]+'-'+filters.from+'-'+filters.to,scope:scope().map(([label,value])=>label+': '+value),totals:summary,columns:detailCols[kind],rows:rows.map(row=>[row.date,row.doc,row.supplier,row.place,reportDecimal(row.amount),row.currency])};
      checkedAt=Date.now();exportBtn.disabled=false;
      const metrics=h('dl',{class:'mp-metrics'},summary.map(([label,val])=>h('div',{},h('dt',{},label),h('dd',{},h('bdi',{},val)))));
      const list=h('div',{class:'mp-archive-list'},rows.map(row=>{
        const href=buy&&canOpen()?'#/purchases/detail/'+row.id:null;
        return h(href?'a':'div',{href,class:'mp-archive-row mp-report-detail-row',dataset:{reportId:row.id}},h('span',{class:'mp-bill-mark'},icon(buy?'receipt':'wallet')),h('span',{class:'mp-bill-who'},h('strong',{},row.supplier),h('small',{},h('bdi',{},row.doc),' · ',row.place),h('small',{},h('bdi',{},row.date))),h('bdi',{class:'mp-archive-amount'},reportDecimal(row.amount),' ',row.currency));
      }));
      result.replaceChildren(metrics,rows.length?list:h('p',{role:'status',class:'mp-register-blank'},'ما في نتائج لهالتصفية.'));
    }catch(e){if(here(r))result.replaceChildren(h('p',{role:'status',class:'mp-register-blank'},e?.message==='REPORT_RESULT_TOO_WIDE'?'النتيجة كبيرة. اختَر فترة أقصر أو مورد واحد.':e?.message==='REPORT_SELECTION_UNKNOWN'?'ما قدرنا نتحقق من المورد أو الحساب المختار. عدّل التصفية.':'ما قدرنا نتحقق من كل البيانات، التصدير غير متاح.'),reload());}
  }
  frame.reportsBoard={dispose(){life.abort();job?.abort();if(picker.sheet.open)picker.sheet.close();}};
  window.addEventListener('online',load,{signal:life.signal});window.addEventListener('offline',load,{signal:life.signal});
  setTimeout(()=>{if(frame.isConnected&&!life.signal.aborted)load();},0);return frame;
}
