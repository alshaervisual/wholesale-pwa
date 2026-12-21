import {h,today,monthStart, loadingSkeleton } from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {currentLanguage,mkText} from './mikyal-more.js';
import {accountsPath,balanceDirection,validPartyAccountId} from './mikyal-party-accounts.js';
import {purchaseRangeLabel} from './mikyal-purchase-register.js';
import {isDate,statementRange} from './mikyal-product-range.js';
import {filterAction,filterChip,filterDateLabel,filterDefault,reportFilters,reportToolbar} from './mikyal-report-filters.js';
import {reportDecimal,reportMicros} from './mikyal-report-detail-data.js';
export {statementRange};

const text = v => typeof v==='string'&&!!v.trim();
const numeric = v => (typeof v==='number'||typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v));
const names={sales_invoices:'فاتورة بيع',purchase_invoices:'فاتورة شراء'};
const inverseTable={sales_invoices:'customer_id',purchase_invoices:'supplier_id',payments:'party_id'};
const shortDay=Object.fromEntries([['ar','ar-EG-u-nu-latn'],['en','en-GB']].map(([lang,locale])=>[lang,new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',timeZone:'UTC'})]));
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
export async function readStatementMetadata(rows,{select,biz,party,signal}){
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
const balanceNote="الرصيد الموجب = الطرف مدين لنا، السالب = نحن مدينون له (أو رصيد دائن للزبون)";
export function statementNote(value,lang){
  return lang==='en'&&value===balanceNote?'A positive balance means this account owes us. A negative balance means we owe this account, or the customer has a credit balance.':typeof value==='string'?value:'';
}
export function statementMemo(row,sourceInfo,lang){
  const T=(ar,en)=>mkText(ar,en,lang);
  if(!text(row.memo))return T('حركة حساب','Account movement');
  if(lang!=='en')return row.memo;
  const m=sourceInfo?.get(row.source+':'+row.source_id);
  if(!m)return row.memo;
  const label=row.source==='sales_invoices'?'Sales invoice':row.source==='purchase_invoices'?'Purchase invoice':null;
  if(label&&row.memo===names[row.source]+' '+m.doc_no)return label+' '+m.doc_no;
  if(row.source==='payments'){
    if(m.direction==='in'&&row.memo==='قبض '+m.doc_no)return 'Receipt '+m.doc_no;
    if(m.direction==='out'&&row.memo==='دفع '+m.doc_no)return 'Payment '+m.doc_no;
  }
  return row.memo;
}
const button = (label,action,glyph,attrs={})=>h('button',{class:'mp-outline',type:'button',onclick:action,...attrs},glyph?icon(glyph):null,label);
export function mountPartyStatement({ctx,biz,company,id,supplier:originSupplier,initialRange,active,canPay,canOpen,read,select,applyTheme}){
  let lang=currentLanguage();const T=(ar,en)=>mkText(ar,en,lang);
  const life=new AbortController(),signal=life.signal;let fetchCtrl,party=null,range=initialRange||{from:monthStart(),to:today()},verified=null,verifiedMetadata=null,phase='loading';
  const current=req=>!signal.aborted&&!req.signal.aborted&&fetchCtrl===req&&active();
  const more=pilotMore('ar',ctx,{onLanguage(next,sheet){lang=next;sheet.close();paint();}}), nav=pilotNav('more','ar',e=>more.openMore(e.currentTarget));nav.querySelector('button').setAttribute('aria-current','page');
  const mode=button('',()=>{applyTheme();mode.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},null,{class:'mp-theme','aria-label':'تبديل الوضع الداكن'});mode.append(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},company.name))),mode);
  const head=h('h1',{},'كشف الحساب'),sub=h('p',{class:'muted'}),back=h('a',{class:'mp-text-btn mp-sp-back',href:accountsPath(originSupplier)},icon('left'),'رجوع ',h('span',{},' · الحسابات'));
  const mast=h('header',{class:'mp-head'},back,head,sub);
  const movementLabels={all:'كل الحركات',purchase_invoices:'المشتريات',sales_invoices:'المبيعات',payments:'دفعات وقبض',supplierPayments:'دفعات المورد الأصلية',other:'حركات أخرى'};
  const sortLabels={oldest:'الأقدم أولاً',newest:'الأحدث أولاً'};
  const movementsEn={all:'All movements',purchase_invoices:'Purchases',sales_invoices:'Sales',payments:'Payments and receipts',supplierPayments:'Original supplier payments',other:'Other movements'},sortEn={oldest:'Oldest first',newest:'Newest first'};
  const labelOf=key=>T(movementLabels[key],movementsEn[key]),sortOf=key=>T(sortLabels[key],sortEn[key]);
  let filters={...range,source:'all',sort:'oldest'},snapshot=null,checkedAt=0,exporting=false;
  const rangeShown=h('span',{class:'mp-register-range',role:'status'});
  const picker=reportFilters({get:()=>filters,defaults:()=>({...filterDefault(),source:'all',sort:'oldest'}),onApply:next=>{filters=next;range={from:next.from,to:next.to};return load();},locale:()=>lang,dimensions:()=>[['source',T('نوع الحركة','Movement type'),Object.keys(movementLabels).map(k=>[k,labelOf(k)])],['sort',T('الترتيب','Sort order'),Object.keys(sortLabels).map(k=>[k,sortOf(k)])]]});
  const period=picker.sheet,periodBtn=filterAction('تصفية وفرز',picker.open,'report-filters');periodBtn.setAttribute('aria-haspopup','dialog');
  const fresh=()=>snapshot&&active()&&shell.isConnected&&!signal.aborted&&navigator.onLine&&Date.now()-checkedAt<120000;
  const expBtn=filterAction('معاينة وتصدير',async()=>{if(!fresh()||exporting)return;const doc=snapshot;exporting=true;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&snapshot===doc)await showReportExport(doc,{fresh:()=>fresh()&&snapshot===doc,signal,businessId:biz,read});}finally{exporting=false;}
  },'report-export','download');expBtn.disabled=true;
  const chips=h('div',{class:'mp-report-chips'});
  const body=h('div',{class:'mp-statement-content'});
  const shell=h('div',{class:'mk-purchase mk-party-statement',dir:'rtl'},brand,h('div',{class:'mp-body'},mast,reportToolbar(rangeShown,periodBtn,expBtn),chips,body),h('div',{class:'mp-dock'},nav),more,period);
  const amount=v=>h('bdi',{dir:'ltr'},format.format(Math.abs(v)),' ',h('small',{class:'mp-currency'},company.currency));
  const when=d=>shortDay[lang].format(new Date(d+'T12:00:00Z'));
  function draw(report,metadata=null,renew=true){
    const supplier=statementKind(party.party_type,originSupplier),sourceInfo=metadata?.results;
    const metric=(name,v)=>h('div',{},h('dt',{},name),h('dd',{},amount(v),h('small',{class:'mp-statement-dir'},v===0?T('صفر','Zero'):v<0?T('علينا','We owe'):T('إلنا','Owes us'))));
    const rows=h('div',{class:'mp-archive-list mp-statement-rows'});
    const possibleLink=(r,m)=>m?.status==='posted'&&canOpen(r.source)?(r.source==='purchase_invoices'?'#/purchases/detail/':'#/sales/detail/')+r.source_id:null;
    const payMeta=r=>sourceInfo?.get('payments:'+r.source_id);
    const paymentUnverified=filters.source==='supplierPayments'&&report.rows.some(r=>{if(r.source!=='payments')return false;const m=payMeta(r);return !m||!['supplier','customer'].includes(m.ledger)||!['in','out'].includes(m.direction)||m.reversal_of!==null&&!validPartyAccountId(m.reversal_of);});
    const shown=paymentUnverified?[]:report.rows.filter(r=>filters.source==='all'||(filters.source==='other'?!Object.hasOwn(inverseTable,r.source):filters.source==='supplierPayments'?r.source==='payments'&&payMeta(r)?.ledger==='supplier'&&payMeta(r)?.direction==='out'&&payMeta(r)?.reversal_of===null&&r.debit>0&&r.credit===0:r.source===filters.source));
    if(filters.sort==='newest')shown.reverse();
    chips.replaceChildren(filterChip(T('الحركة','Movement'),labelOf(filters.source)),filterChip(T('الترتيب','Sort'),sortOf(filters.sort)));
    for(const r of shown){
      const m=sourceInfo?.get(r.source+':'+r.source_id),isInvoice=Object.hasOwn(names,r.source),payment=r.source==='payments';
      const link=isInvoice&&m?possibleLink(r,m):null;
      const cashName=payment&&m&&text(m.cash_accounts?.name)?m.cash_accounts.name:null;
      const ordinaryPayment=payment&&m&&((m.direction==='in'&&r.memo==='قبض '+m.doc_no)||(m.direction==='out'&&r.memo==='دفع '+m.doc_no));
      const delta=r.debit-r.credit, hasBoth=r.debit>0&&r.credit>0, title=isInvoice&&m&&r.memo===names[r.source]+' '+m.doc_no?T(names[r.source],r.source==='sales_invoices'?'Sales invoice':'Purchase invoice'):ordinaryPayment?(m.direction==='in'?T('قبض','Receipt'):T('دفعة','Payment')):text(r.memo)?r.memo:T('حركة حساب','Account movement');
      const detail=isInvoice&&m?[h('bdi',{dir:'ltr'},m.doc_no),' · ',when(r.date)]:[when(r.date),cashName?' · '+cashName:null];
      const entry=h(link?'a':'div',{class:'mp-archive-row mp-statement-row',href:link,dataset:{source:r.source||'',sourceId:r.source_id||''}},h('span',{class:'mp-bill-mark'},icon(isInvoice?'receipt':payment?'wallet':'clipboard-list')),h('span',{class:'mp-bill-who'},h('strong',{},title),h('small',{},detail)),h('span',{class:'mp-archive-amount'},h('strong',{},amount(delta)),h('small',{class:'mp-bill-state mp-direction'},icon('info'),hasBoth||delta===0?T('صافي الحركة','Net movement'):delta>0?T('مدين','Debit'):T('دائن','Credit'))));
      rows.append(entry);
    }
    if(!shown.length)rows.append(h('p',{class:'mp-register-blank'},paymentUnverified?(metadata?T('ما قدرنا نتحقق من كل الدفعات للتصفية.','Could not verify all payments for this filter.'):T('جارٍ التحقق من الدفعات…','Verifying payments…')):filters.source==='all'?T('ما في حركات مسجّلة لهالفترة.','No movements were posted for this period.'):T('ما في حركات مطابقة للتصفية.','No movements match these filters.')));
    const needsMeta=report.rows.some(r=>Object.hasOwn(inverseTable,r.source)&&(!sourceInfo?.has(r.source+':'+r.source_id)||(r.source==='payments'&&!text(sourceInfo?.get(r.source+':'+r.source_id)?.cash_accounts?.name))));
    const issue=needsMeta?(metadata?h('p',{class:'mp-statement-meta',role:'status'},T('بعض أسماء الصناديق أو روابط المستندات ما قدرنا نتحقق منها.','Some account names or document links could not be verified.'),button(T('أعد التحقق','Verify again'),load)):h('p',{class:'mp-statement-meta',role:'status'},T('جارٍ التحقق من المستندات المرتبطة…','Verifying linked documents…'))):null;
    const metadataLoading=needsMeta&&!metadata?loadingSkeleton('compact'):null;
    const canUse=canPay(supplier,id),pay=supplier?T('دفعة لمورد','Pay supplier'):T('قبض من عميل','Receive from customer');
    const rpath=range.from+'/'+range.to;
    const target=supplier?'#/finance/supplier-pay/'+id+'//statement/'+rpath:'#/finance/receive/'+id+'/statement/'+rpath;
    const asMoney=v=>{const n=reportMicros(v);if(n===null)throw Error('STATEMENT_AMOUNT_INVALID');return reportDecimal(n);};
    let subset=null;
    try{
      if(paymentUnverified){snapshot=null;expBtn.disabled=true;}else{
      const exact=v=>{const n=reportMicros(v);if(n===null)throw Error('STATEMENT_AMOUNT_INVALID');return n;};
      const subsets=shown.reduce(([dr,cr],r)=>[dr+exact(r.debit),cr+exact(r.credit)],[0n,0n]);
      if(filters.source!=='all')subset=h('p',{class:'mp-info'},T(`مجموع الحركات المفلترة: مدين ${reportDecimal(subsets[0])}، دائن ${reportDecimal(subsets[1])} ${company.currency}. هاد مش رصيد الحساب.`,`Filtered movements: debit ${reportDecimal(subsets[0])}, credit ${reportDecimal(subsets[1])} ${company.currency}. This is not the account balance.`));

      const dates=lang==='en'?(range.from===range.to?range.from:`${range.from} to ${range.to}`):filterDateLabel(range);
      snapshot={locale:lang,title:T('كشف حساب ','Account statement: ')+party.name,business:company.name,name:'statement-'+range.from+'-'+range.to,
        scope:[T('الفترة: ','Period: ')+dates,T('نوع الحركة: ','Movement type: ')+labelOf(filters.source),T('الترتيب: ','Sort order: ')+sortOf(filters.sort),T('العملة: ','Currency: ')+company.currency],
        totals:[[T('الرصيد الافتتاحي لكل الحساب','Opening balance (full account)'),asMoney(report.opening)],[T('الرصيد الختامي لكل الحساب','Closing balance (full account)'),asMoney(report.closing)],[T('مدين الحركات المعروضة','Debit (displayed movements)'),reportDecimal(subsets[0])],[T('دائن الحركات المعروضة','Credit (displayed movements)'),reportDecimal(subsets[1])]],
        columns:[T('التاريخ','Date'),T('البيان','Description'),T('مدين','Debit'),T('دائن','Credit'),T('رصيد الحساب','Account balance')],rows:shown.map(r=>[r.date,statementMemo(r,sourceInfo,lang),asMoney(r.debit),asMoney(r.credit),asMoney(r.balance)])};
      if(renew)checkedAt=Date.now();expBtn.disabled=false;}
    }catch{snapshot=null;expBtn.disabled=true;subset=h('p',{role:'status'},T('ما قدرنا نتحقق من المبالغ للتصدير.','Could not verify the export amounts.'));}
    body.replaceChildren(h('dl',{class:'mp-metrics'},metric(T('الرصيد الافتتاحي','Opening balance'),report.opening),metric(T('الرصيد الختامي','Closing balance'),report.closing)),h('section',{},h('div',{class:'mp-section-name'},h('h2',{},T('حركات الفترة','Movements in this period'))),rows,issue,metadataLoading,subset),h('p',{class:'mp-info'},icon('info'),T('اتجاه الرصيد الختامي: ','Closing balance: ')+balanceDirection(report.closing,lang)+T('. افتح صف الفاتورة لعرض المستند حيث تسمح الصلاحية.','. Open an invoice row when your access allows it.')),h('div',{class:'mp-statement-pay'},canUse?h('a',{class:'btn mp-primary',href:target},icon('wallet'),pay):null),h('details',{class:'mp-extra-options mp-statement-export'},h('summary',{},T('تفاصيل القيود والتصدير','Ledger details and export')),h('a',{class:'mp-outline',href:statementPath(id,supplier,range,true)},T('كشف الحساب التفصيلي والطباعة والتصدير','Detailed statement, print and export'))));
  }
  const statusCopy={loading:['جارٍ تحميل كشف الحساب…','Loading statement…'],offline:['كشف الحساب المؤكّد يحتاج إنترنت.','Connect to the internet to verify the statement.'],invalid:['رابط الجهة غير صحيح.','This account link is invalid.'],failed:['ما قدرنا نتحقق من كشف الحساب للفترة المختارة.','Could not verify the statement for these dates.']};
  function status(state){phase=state;body.replaceChildren(h('p',{class:'mp-detail-status',role:'status','data-wireframe-status':state==='loading'},T(...statusCopy[state])),state==='loading'?loadingSkeleton('statement'):button(T('أعد التحميل','Reload'),load));}
  function paint(renew=false){
    shell.lang=lang;shell.dir=lang==='en'?'ltr':'rtl';brand.querySelector('strong').textContent=T('مكيال','Mikyal');mode.setAttribute('aria-label',T('تبديل الوضع الداكن','Switch theme'));
    periodBtn.lastChild.textContent=T('تصفية وفرز','Filter and sort');expBtn.lastChild.textContent=T('معاينة وتصدير','Preview and export');shell.querySelector('.mp-report-toolbar-actions').setAttribute('aria-label',T('إجراءات التقرير','Report actions'));
    back.childNodes[1].textContent=T('رجوع ','Back ');back.querySelector('span').textContent=T(' · الحسابات',' · Accounts');rangeShown.textContent=purchaseRangeLabel(range.from,range.to,lang);
    if(!active()){body.replaceChildren();snapshot=null;expBtn.disabled=true;return;}
    if(phase==='ready'&&verified&&party){head.textContent=party.name;sub.textContent=party.party_type==='both'?T('كشف حساب جهة بتتعامل معنا كعميل ومورد · الرصيد لكامل الحساب.','Customer and supplier account. The balance is for the full account.'):statementKind(party.party_type,originSupplier)?T('كشف حساب مورد · كل الأرقام من حساب هذا الطرف.','Supplier statement. All amounts are from this account.'):T('كشف حساب عميل · كل الأرقام من حساب هذا الطرف.','Customer statement. All amounts are from this account.');draw(verified,verifiedMetadata,renew);}
    else {head.textContent=T('كشف الحساب','Account statement');sub.textContent='';status(phase);}
  }
  async function load(){
    fetchCtrl?.abort();const req=fetchCtrl=new AbortController();verified=verifiedMetadata=null;snapshot=null;expBtn.disabled=true;chips.replaceChildren();body.replaceChildren();rangeShown.textContent=purchaseRangeLabel(range.from,range.to,lang);periodBtn.disabled=false;
    if(!active()||signal.aborted)return;
    if(!navigator.onLine){status('offline');return;}
    if(!validPartyAccountId(id)){status('invalid');return;}
    status('loading');
    const requestRange={...range}, reqSignal=AbortSignal.any([signal,req.signal,AbortSignal.timeout(15000)]);
    try{
      const query=new URLSearchParams({select:'id,business_id,name,party_type',id:'eq.'+id,business_id:'eq.'+biz,limit:'2'}).toString();
      const [rows,raw]=await Promise.all([select('parties',query,{signal:reqSignal}),read('report_party_statement',{p_business:biz,p_party:id,p_from:requestRange.from,p_to:requestRange.to},{signal:reqSignal})]);
      if(!current(req))return;
      const row=Array.isArray(rows)&&rows.length===1&&rows[0];
      if(!row||row.id!==id||row.business_id!==biz||!text(row.name)||!['both','supplier','customer'].includes(row.party_type))throw Error('STATEMENT_PARTY_INVALID');
      party=row;verified=verifiedStatement(raw,id,requestRange);
      phase='ready';back.href=accountsPath(originSupplier);paint(true);
      const metadata=await readStatementMetadata(verified.rows,{select,biz,party:id,signal:reqSignal});if(current(req)){verifiedMetadata=metadata;draw(verified,metadata);}
    }catch{if(current(req))status('failed');}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  shell.partyStatement={dispose(){life.abort();fetchCtrl?.abort();if(period.open)period.close();if(more.open)more.close();}};paint();load();return shell;
}
