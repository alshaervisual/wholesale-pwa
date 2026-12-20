import {h,today,monthStart} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {accountsPath,balanceDirection,validPartyAccountId} from './mikyal-party-accounts.js';
import {purchaseRangeLabel} from './mikyal-purchase-register.js';
import {isDate,statementRange} from './mikyal-product-range.js';
import {filterAction,filterChip,filterDateLabel,filterDefault,reportFilters} from './mikyal-report-filters.js';
import {reportDecimal,reportMicros} from './mikyal-report-detail-data.js';
export {statementRange};

const text = v => typeof v==='string'&&!!v.trim();
const numeric = v => (typeof v==='number'||typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v));
const names={sales_invoices:'فاتورة بيع',purchase_invoices:'فاتورة شراء'};
const inverseTable={sales_invoices:'customer_id',purchase_invoices:'supplier_id',payments:'party_id'};
const shortDay=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'UTC'});
const format=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
export const statementKind = (type,supplier) => type==='both'?!!supplier:type==='supplier';
export const statementPath = (id,supplier,range,classic=false) => '#/reports/statement'+(classic?'-classic':'')+'/'+encodeURIComponent(id)+'/'+(supplier?'suppliers':'customers')+(range?'/'+range.from+'/'+range.to:'');
export function verifiedStatement(value,id,range){
  if(!value||value.party_id!==id||!numeric(value.opening_balance)||!numeric(value.closing_balance)||!Array.isArray(value.rows))throw Error('STATEMENT_READ_INVALID');
  return {opening:Number(value.opening_balance),closing:Number(value.closing_balance),rows:value.rows.map(row=>{
    if(!row||!isDate(row.date)||row.date<range.from||row.date>range.to||![row.debit,row.credit,row.balance].every(numeric)||Number(row.debit)<0||Number(row.credit)<0)throw Error('STATEMENT_ROW_INVALID');
    return {...row,debit:Number(row.debit),credit:Number(row.credit),balance:Number(row.balance)};
  })};
}
export function statementSources(rows){
  const groups={};for(const r of rows){if(!Object.hasOwn(inverseTable,r.source)||!validPartyAccountId(r.source_id))continue;(groups[r.source]??=new Set()).add(r.source_id);}
  return Object.fromEntries(Object.entries(groups).map(([source,ids])=>[source,[...ids]]));
}
function metadataSpec(source,ids,biz,party){
  const partyCol=inverseTable[source];
  const cols=source==='payments'?`id,business_id,${partyCol},doc_no,direction,ledger,reversal_of,cash_accounts!payments_cash_account_id_business_id_fkey(name)`: `id,business_id,${partyCol},doc_no,status`;
  return {partyCol,query:new URLSearchParams({select:cols,id:'in.('+ids.join(',')+')',business_id:'eq.'+biz,[partyCol]:'eq.'+party,limit:String(ids.length)}).toString()};
}
async function readMetadata(rows,{select,biz,party,signal}){
  const results=new Map();let issue=false;
  for(const [source,ids] of Object.entries(statementSources(rows))){
    for(let start=0;start<ids.length;start+=35){
      if(signal.aborted)return {results,issue:true};
      const batch=ids.slice(start,start+35),{partyCol,query}=metadataSpec(source,batch,biz,party);
      try{
        const data=await select(source,query,{signal});if(!Array.isArray(data))throw Error('STATEMENT_METADATA_INVALID');
        const seen=new Set();
        for(const record of data){
          if(!record||!batch.includes(record.id)||seen.has(record.id)||record.business_id!==biz||record[partyCol]!==party||!text(record.doc_no))throw Error('STATEMENT_METADATA_INVALID');
          seen.add(record.id);
        }
        for(const record of data)results.set(source+':'+record.id,record);
        if(seen.size!==batch.length)issue=true;
      }catch{issue=true;}
    }
  }
  return {results,issue};
}
const button = (label,action,glyph,attrs={})=>h('button',{class:'mp-outline',type:'button',onclick:action,...attrs},glyph?icon(glyph):null,label);
export function mountPartyStatement({ctx,biz,company,id,supplier:originSupplier,initialRange,active,canPay,canOpen,read,select,applyTheme}){
  const life=new AbortController(),signal=life.signal;let fetchCtrl,party=null,range=initialRange||{from:monthStart(),to:today()},verified=null;
  const current=req=>!signal.aborted&&!req.signal.aborted&&fetchCtrl===req&&active();
  const more=pilotMore('ar',ctx), nav=pilotNav('more','ar',()=>more.showModal());nav.querySelector('button').setAttribute('aria-current','page');
  const mode=button('',()=>{applyTheme();mode.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},null,{class:'mp-theme','aria-label':'تبديل الوضع الداكن'});mode.append(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},company.name))),mode);
  const head=h('h1',{},'كشف الحساب'),sub=h('p',{class:'muted'}),back=h('a',{class:'mp-text-btn mp-sp-back',href:accountsPath(originSupplier)},icon('left'),'رجوع ',h('span',{},' · الحسابات'));
  const mast=h('header',{class:'mp-head'},back,head,sub);
  const movementLabels={all:'كل الحركات',purchase_invoices:'المشتريات',sales_invoices:'المبيعات',payments:'دفعات وقبض',supplierPayments:'دفعات المورد الأصلية',other:'حركات أخرى'};
  const sortLabels={oldest:'الأقدم أولاً',newest:'الأحدث أولاً'};
  let filters={...range,source:'all',sort:'oldest'},snapshot=null,checkedAt=0,exporting=false;
  const rangeShown=h('span',{class:'mp-register-range',role:'status'});
  const picker=reportFilters({get:()=>filters,defaults:()=>({...filterDefault(),source:'all',sort:'oldest'}),onApply:next=>{filters=next;range={from:next.from,to:next.to};load();},dimensions:()=>[['source','نوع الحركة',Object.entries(movementLabels)],['sort','الترتيب',Object.entries(sortLabels)]]});
  const period=picker.sheet,periodBtn=filterAction('تصفية وفرز',picker.open,'report-filters');periodBtn.setAttribute('aria-haspopup','dialog');
  const fresh=()=>snapshot&&active()&&shell.isConnected&&!signal.aborted&&navigator.onLine&&Date.now()-checkedAt<120000;
  const expBtn=filterAction('معاينة وتصدير',async()=>{if(!fresh()||exporting)return;const doc=snapshot;exporting=true;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&snapshot===doc)await showReportExport(doc,{fresh:()=>fresh()&&snapshot===doc,signal});}finally{exporting=false;}
  },'report-export','download');expBtn.disabled=true;
  const chips=h('div',{class:'mp-report-chips'});
  const body=h('div',{class:'mp-statement-content'});
  const shell=h('div',{class:'mk-purchase mk-party-statement',dir:'rtl'},brand,h('div',{class:'mp-body'},mast,h('div',{class:'mp-statement-window'},rangeShown,h('div',{class:'mp-report-export-actions'},periodBtn,expBtn)),chips,body),h('div',{class:'mp-dock'},nav),more,period);
  const amount=v=>h('bdi',{dir:'ltr'},format.format(Math.abs(v)),' ',h('small',{class:'mp-currency'},company.currency));
  const when=d=>shortDay.format(new Date(d+'T12:00:00Z'));
  function draw(report,metadata=null){
    const supplier=statementKind(party.party_type,originSupplier),sourceInfo=metadata?.results;
    const metric=(name,v)=>h('div',{},h('dt',{},name),h('dd',{},amount(v),h('small',{class:'mp-statement-dir'},v===0?'صفر':v<0?'علينا':'إلنا')));
    const rows=h('div',{class:'mp-archive-list mp-statement-rows'});
    const possibleLink=(r,m)=>m?.status==='posted'&&canOpen(r.source)?(r.source==='purchase_invoices'?'#/purchases/detail/':'#/sales/detail/')+r.source_id:null;
    const payMeta=r=>sourceInfo?.get('payments:'+r.source_id);
    const paymentUnverified=filters.source==='supplierPayments'&&report.rows.some(r=>{if(r.source!=='payments')return false;const m=payMeta(r);return !m||!['supplier','customer'].includes(m.ledger)||!['in','out'].includes(m.direction)||m.reversal_of!==null&&!validPartyAccountId(m.reversal_of);});
    const shown=paymentUnverified?[]:report.rows.filter(r=>filters.source==='all'||(filters.source==='other'?!Object.hasOwn(inverseTable,r.source):filters.source==='supplierPayments'?r.source==='payments'&&payMeta(r)?.ledger==='supplier'&&payMeta(r)?.direction==='out'&&payMeta(r)?.reversal_of===null&&r.debit>0&&r.credit===0:r.source===filters.source));
    if(filters.sort==='newest')shown.reverse();
    chips.replaceChildren(filterChip('الحركة',movementLabels[filters.source]),filterChip('الترتيب',sortLabels[filters.sort]));
    for(const r of shown){
      const m=sourceInfo?.get(r.source+':'+r.source_id),isInvoice=Object.hasOwn(names,r.source),payment=r.source==='payments';
      const link=isInvoice&&m?possibleLink(r,m):null;
      const cashName=payment&&m&&text(m.cash_accounts?.name)?m.cash_accounts.name:null;
      const ordinaryPayment=payment&&m&&((m.direction==='in'&&r.memo==='قبض '+m.doc_no)||(m.direction==='out'&&r.memo==='دفع '+m.doc_no));
      const delta=r.debit-r.credit, hasBoth=r.debit>0&&r.credit>0, title=isInvoice&&m&&r.memo===names[r.source]+' '+m.doc_no?names[r.source]:ordinaryPayment?(m.direction==='in'?'قبض':'دفعة'):text(r.memo)?r.memo:'حركة حساب';
      const detail=isInvoice&&m?[h('bdi',{dir:'ltr'},m.doc_no),' · ',when(r.date)]:[when(r.date),cashName?' · '+cashName:null];
      const entry=h(link?'a':'div',{class:'mp-archive-row mp-statement-row',href:link,dataset:{source:r.source||'',sourceId:r.source_id||''}},h('span',{class:'mp-bill-mark'},icon(isInvoice?'receipt':payment?'wallet':'clipboard-list')),h('span',{class:'mp-bill-who'},h('strong',{},title),h('small',{},detail)),h('span',{class:'mp-archive-amount'},h('strong',{},amount(delta)),h('small',{class:'mp-bill-state mp-direction'},icon('info'),hasBoth||delta===0?'صافي الحركة':delta>0?'مدين':'دائن')));
      rows.append(entry);
    }
    if(!shown.length)rows.append(h('p',{class:'mp-register-blank'},paymentUnverified?(metadata?'ما قدرنا نتحقق من كل الدفعات للتصفية.':'جارٍ التحقق من الدفعات…'):filters.source==='all'?'ما في حركات مسجّلة لهالفترة.':'ما في حركات مطابقة للتصفية.'));
    const needsMeta=report.rows.some(r=>Object.hasOwn(inverseTable,r.source)&&(!sourceInfo?.has(r.source+':'+r.source_id)||(r.source==='payments'&&!text(sourceInfo?.get(r.source+':'+r.source_id)?.cash_accounts?.name))));
    const issue=needsMeta?(metadata?h('p',{class:'mp-statement-meta',role:'status'},'بعض أسماء الصناديق أو روابط المستندات ما قدرنا نتحقق منها.',button('أعد التحقق',load)):h('p',{class:'mp-statement-meta',role:'status'},'جارٍ التحقق من المستندات المرتبطة…')):null;
    const canUse=canPay(supplier,id),pay=supplier?'دفعة لمورد':'قبض من عميل';
    const rpath=range.from+'/'+range.to;
    const target=supplier?'#/finance/supplier-pay/'+id+'//statement/'+rpath:'#/finance/receive/'+id+'/statement/'+rpath;
    const asMoney=v=>{const n=reportMicros(v);if(n===null)throw Error('STATEMENT_AMOUNT_INVALID');return reportDecimal(n);};
    let subset=null;
    try{
      if(paymentUnverified){snapshot=null;expBtn.disabled=true;}else{
      const exact=v=>{const n=reportMicros(v);if(n===null)throw Error('STATEMENT_AMOUNT_INVALID');return n;};
      const subsets=shown.reduce(([dr,cr],r)=>[dr+exact(r.debit),cr+exact(r.credit)],[0n,0n]);
      if(filters.source!=='all')subset=h('p',{class:'mp-info'},`مجموع الحركات المفلترة: مدين ${reportDecimal(subsets[0])}، دائن ${reportDecimal(subsets[1])} ${company.currency}. هاد مش رصيد الحساب.`);
      snapshot={title:'كشف حساب '+party.name,business:company.name,name:'statement-'+range.from+'-'+range.to,scope:[`الفترة: ${filterDateLabel(range)}`,`نوع الحركة: ${movementLabels[filters.source]}`,`الترتيب: ${sortLabels[filters.sort]}`,`العملة: ${company.currency}`],
        totals:[['الرصيد الافتتاحي لكل الحساب',asMoney(report.opening)],['الرصيد الختامي لكل الحساب',asMoney(report.closing)],['مدين الحركات المعروضة',reportDecimal(subsets[0])],['دائن الحركات المعروضة',reportDecimal(subsets[1])]],
        columns:['التاريخ','البيان','مدين','دائن','رصيد الحساب'],rows:shown.map(r=>[r.date,text(r.memo)?r.memo:'حركة حساب',asMoney(r.debit),asMoney(r.credit),asMoney(r.balance)])};
      checkedAt=Date.now();expBtn.disabled=false;}
    }catch{snapshot=null;expBtn.disabled=true;subset=h('p',{role:'status'},'ما قدرنا نتحقق من المبالغ للتصدير.');}
    body.replaceChildren(h('dl',{class:'mp-metrics'},metric('الرصيد الافتتاحي',report.opening),metric('الرصيد الختامي',report.closing)),h('section',{},h('div',{class:'mp-section-name'},h('h2',{},'حركات الفترة')),rows,issue,subset),h('p',{class:'mp-info'},icon('info'),'اتجاه الرصيد الختامي: '+balanceDirection(report.closing)+'. افتح صف الفاتورة لعرض المستند حيث تسمح الصلاحية.'),h('div',{class:'mp-statement-pay'},canUse?h('a',{class:'btn mp-primary',href:target},icon('wallet'),pay):null),h('details',{class:'mp-extra-options mp-statement-export'},h('summary',{},'تفاصيل القيود والتصدير'),h('a',{class:'mp-outline',href:statementPath(id,supplier,range,true)},'كشف الحساب التفصيلي والطباعة والتصدير')));
  }
  async function load(){
    fetchCtrl?.abort();const req=fetchCtrl=new AbortController();verified=null;snapshot=null;expBtn.disabled=true;chips.replaceChildren();body.replaceChildren();rangeShown.textContent=purchaseRangeLabel(range.from,range.to);periodBtn.disabled=false;
    const status=text=>body.replaceChildren(h('p',{class:'mp-detail-status',role:'status'},text),button('أعد التحميل',load));
    if(!active()||signal.aborted)return;
    if(!navigator.onLine){status('كشف الحساب المؤكّد يحتاج إنترنت.');return;}
    if(!validPartyAccountId(id)){status('رابط الجهة غير صحيح.');return;}
    body.append(h('p',{class:'mp-detail-status',role:'status'},'جارٍ تحميل كشف الحساب…'));
    const requestRange={...range}, reqSignal=AbortSignal.any([signal,req.signal,AbortSignal.timeout(15000)]);
    try{
      const query=new URLSearchParams({select:'id,business_id,name,party_type',id:'eq.'+id,business_id:'eq.'+biz,limit:'2'}).toString();
      const [rows,raw]=await Promise.all([select('parties',query,{signal:reqSignal}),read('report_party_statement',{p_business:biz,p_party:id,p_from:requestRange.from,p_to:requestRange.to},{signal:reqSignal})]);
      if(!current(req))return;
      const row=Array.isArray(rows)&&rows.length===1&&rows[0];
      if(!row||row.id!==id||row.business_id!==biz||!text(row.name)||!['both','supplier','customer'].includes(row.party_type))throw Error('STATEMENT_PARTY_INVALID');
      party=row;verified=verifiedStatement(raw,id,requestRange);
      const supplier=statementKind(party.party_type,originSupplier);head.textContent=party.name;sub.textContent=party.party_type==='both'?'كشف حساب جهة بتتعامل معنا كعميل ومورد · الرصيد لكامل الحساب.':'كشف حساب '+(supplier?'مورد':'عميل')+' · كل الأرقام من حساب هذا الطرف.';back.href=accountsPath(originSupplier);
      draw(verified);
      const metadata=await readMetadata(verified.rows,{select,biz,party:id,signal:reqSignal});if(current(req))draw(verified,metadata);
    }catch{if(current(req))status('ما قدرنا نتحقق من كشف الحساب للفترة المختارة.');}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  shell.partyStatement={dispose(){life.abort();fetchCtrl?.abort();if(period.open)period.close();if(more.open)more.close();}};load();return shell;
}
