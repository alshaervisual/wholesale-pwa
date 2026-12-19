import { h, norm, today, monthStart } from './util.js';
import { iconEl as icon } from './icons.js';

const LIMIT = 15;
const dayText = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const sheetDate = new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const dayNumber = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day:'numeric',timeZone:'UTC'});
const monthYear = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {month:'long',year:'numeric',timeZone:'UTC'});
const parseDate = value => {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const dt = new Date(value+'T12:00:00Z');
  return !Number.isNaN(dt.valueOf())&&dt.toISOString().slice(0,10)===value?dt:null;
};
export function purchaseRangeLabel(from,to) {
  const first=parseDate(from),last=parseDate(to);
  if(!first||!last||last<first)return '';
  if(from===to)return dayText.format(first);
  return from.slice(0,7)===to.slice(0,7)?`من ${dayNumber.format(first)} إلى ${dayNumber.format(last)} ${monthYear.format(last)}`:`من ${dayText.format(first)} إلى ${dayText.format(last)}`;
}
const amount = v => (typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(Number(v)) ? Number(v) : null;
export function purchaseRegisterRows(docs,{from,to}) {
  if(!Array.isArray(docs))throw new TypeError('Invalid register response');
  const ids = new Set();
  return docs.filter(r=>{
    if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.doc_no!=='string'||!r.doc_no.trim()||!parseDate(r.date)||r.date<from||r.date>to)return false;
    ids.add(r.id);return true;
  }).slice(0,LIMIT).map(r=>({...r,total:amount(r.total),outstanding:amount(r.outstanding)}));
}
const validId = value => typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export function purchaseRevisionRows(docs,meta,biz){
  if(!Array.isArray(meta))throw new TypeError('Invalid revision metadata');
  const known=new Map(),wanted=new Set(docs.map(r=>r.id));
  for(const r of meta){
    if(!r||!wanted.has(r.id)||known.has(r.id)||r.business_id!==biz||r.status!=='posted'||typeof r.doc_no!=='string'||!(r.superseded_by===null||validId(r.superseded_by)&&r.superseded_by!==r.id))throw new TypeError('Invalid revision metadata');
    known.set(r.id,r);
  }
  return docs.map(r=>{const facts=known.get(r.id);return {...r,revision:facts?.doc_no===r.doc_no?(facts.superseded_by===null?'current':'old'):'unknown'};});
}
export function createPurchaseRegister({biz,active,read,readRevision,showMoney,openInvoice,signal}) {
  let range={from:monthStart(),to:today()}, data=[], pending=null, shown=false, status='idle', missed=false,revisionIssue=false;
  const input=h('input',{id:'purchase-register-search',type:'search',placeholder:'رقم الفاتورة أو اسم الجهة',autocomplete:'off',enterkeyhint:'search'});
  const filter=h('button',{id:'purchase-register-filter',type:'button',class:'mp-theme','aria-label':'عوامل التصفية','aria-haspopup':'dialog',onclick:openFilters},icon('funnel'));
  const meta=h('p',{class:'mp-register-range',id:'purchase-register-range',role:'status'});
  const list=h('div',{class:'mp-archive-list',id:'mp-recent','aria-busy':'false'});
  const suffix=' · ضمن النتائج المحمّلة';
  input.setAttribute('aria-describedby',meta.id);
  const search=h('div',{class:'mp-register-search'},h('label',{for:input.id},'بحث في السجل',h('span',{class:'mp-register-searchfield'},icon('search'),input)),filter);
  const info=h('p',{class:'mp-info'},icon('info'),'باقي الفاتورة غير الرصيد الكلّي مع العميل أو المورد.');
  const el=h('section',{class:'mp-archive',hidden:true},h('div',{},search,meta,list),info);
  function draw(){
    const q=norm(input.value), rows=data.filter(r=>!q||norm(r.doc_no).includes(q)||norm(r.party||'').includes(q));
    list.setAttribute('aria-busy',String(status==='loading'));
    const period=purchaseRangeLabel(range.from,range.to);
    meta.textContent=status==='ready'?period+suffix+(data.length===LIMIT?' (آخر 15 فاتورة)':''):period;
    if(status==='loading'){list.replaceChildren(h('p',{class:'mp-register-blank',role:'status'},'جارٍ تحميل فواتير الشراء…'));return;}
    if(status==='offline'||status==='error'){
      list.replaceChildren(h('div',{class:'mp-register-blank'},h('p',{role:'status'},status==='offline'?'السجل المؤكّد يحتاج إنترنت. الفواتير غير المرسلة موجودة في سجل هذا الجهاز.':'ما قدرنا نحمّل السجل. جرّب مرة ثانية.'),h('button',{class:'mp-outline',type:'button',onclick:load},'أعد التحميل')));return;
    }
    const itemRow=r=>{
      const out=r.outstanding;
      const statusPill=out===null?h('small',{class:'mp-bill-state neutral'},'المتبقي غير ظاهر'):out===0?h('small',{class:'mp-bill-state ok'},icon('check'),'لا متبقي'):h('small',{class:'mp-bill-state '+(out>0?'warn':'neutral')},icon(out>0?'triangle-alert':'info'),'متبقي ',showMoney(out,false));
      return h('button',{class:'mp-archive-row',type:'button','aria-label':'عرض/طباعة '+r.doc_no+(r.party?' '+r.party:''),dataset:{purchaseId:r.id},onclick:()=>{if(active())openInvoice(r.id,load);}},
        h('span',{class:'mp-bill-mark'},icon('receipt')),h('span',{class:'mp-bill-who'},h('strong',{},r.party||'المورّد غير ظاهر'),h('small',{},h('bdi',{dir:'ltr'},r.doc_no),' · ',dayText.format(parseDate(r.date))),r.revision==='old'?h('small',{class:'mp-old-badge'},icon('clipboard-list'),'نسخة قديمة'):r.revision==='unknown'?h('small',{class:'mp-old-badge mp-revision-unknown'},icon('info'),'حالة النسخة غير مؤكَّدة'):null),
        h('span',{class:'mp-archive-amount'},h('strong',{},r.total===null?'المجموع غير ظاهر':showMoney(r.total)),statusPill));
    };
    list.replaceChildren(...(rows.length?rows.map(itemRow):[h('p',{class:'mp-register-blank',role:'status'},q?'لا نتائج مطابقة ضمن الفواتير المحمّلة.':'ما في فواتير شراء مسجّلة في هالفترة.')]));
    if(revisionIssue)list.append(h('div',{class:'mp-register-blank'},h('p',{role:'status'},'ما قدرنا نتحقق أي الفواتير نسخ قديمة. الأرقام ما تغيّرت.'),h('button',{class:'mp-outline',type:'button',onclick:load},'أعد التحقق')));
    if(missed)list.append(h('p',{class:'mp-register-blank',role:'status'},'تعذّر عرض بعض الفواتير من ردّ الخادم.'));
  }
  async function load(){
    if(!shown||!active()||signal.aborted)return;
    pending?.abort();pending=new AbortController();const req=pending;
    const wanted={...range};data=[];missed=false;revisionIssue=false;
    if(!navigator.onLine){status='offline';draw();return;}
    status='loading';draw();
    try{
      const response=await read('list_documents',{p_business:biz,p_kind:'purchase',p_from:wanted.from,p_to:wanted.to,p_limit:LIMIT},{signal:AbortSignal.any([signal,req.signal,AbortSignal.timeout(12000)])});
      const rows=purchaseRegisterRows(response,wanted);
      let marked=rows;
      if(rows.length){try{if(!rows.every(r=>validId(r.id)))throw Error('REGISTER_IDS_INVALID');marked=purchaseRevisionRows(rows,await readRevision(rows.map(r=>r.id),AbortSignal.any([signal,req.signal,AbortSignal.timeout(12000)])),biz);}catch{marked=rows.map(r=>({...r,revision:'unknown'}));}}
      if(req.signal.aborted||signal.aborted||!active()||pending!==req)return;
      data=marked;missed=rows.length!==response.length;revisionIssue=marked.some(r=>r.revision==='unknown');status='ready';draw();
    }catch(e){if(req.signal.aborted||signal.aborted||!active()||pending!==req)return;status=e?.offline||!navigator.onLine?'offline':'error';draw();}
  }
  let filters=null;
  function openFilters(){
    if(filters?.open)return;
    const from=h('input',{type:'date',id:'purchase-period-from',value:range.from,required:true}),to=h('input',{type:'date',id:'purchase-period-to',value:range.to,required:true});
    const label=(caption,field)=>{const note=h('small',{class:'mp-period-date'});const refresh=()=>{const parsed=parseDate(field.value);note.textContent=parsed?sheetDate.format(parsed):'';};refresh();field.addEventListener('input',refresh);field.addEventListener('change',refresh);return h('label',{for:field.id},caption,field,note);};
    const error=h('p',{class:'mp-register-error',role:'status'});
    const form=h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();if(!parseDate(from.value)||!parseDate(to.value)||from.value>to.value){error.textContent='اختَر تاريخ بداية قبل أو نفس تاريخ النهاية.';return;}range={from:from.value,to:to.value};filters.close();load();}},label('من',from),label('إلى',to),error,h('button',{class:'btn mp-primary',type:'submit'},'تطبيق'),h('p',{class:'muted'},'البحث داخل النتائج المحمّلة من الفترة، لا كل قاعدة البيانات.'));
    filters=h('dialog',{class:'mp-picker-sheet mp-register-period','aria-labelledby':'purchase-register-period-title'},h('header',{},h('h2',{id:'purchase-register-period-title'},'فترة السجل'),h('button',{class:'mp-outline',type:'button',onclick:()=>filters.close()},'إلغاء')),form);
    const d=filters;d.addEventListener('close',()=>{d.remove();if(filters===d)filters=null;if(filter.isConnected&&shown)filter.focus();},{once:true});el.append(d);d.showModal();
  }
  input.addEventListener('input',()=>{if(status==='ready')draw();});
  window.addEventListener('online',()=>{if(shown&&status==='offline')load();},{signal});
  window.addEventListener('offline',()=>{if(shown)load();},{signal});
  signal.addEventListener('abort',()=>{pending?.abort();filters?.close();},{once:true});
  return {el,refresh:load,setVisible(v){if(shown===v)return;shown=v;el.hidden=!v;if(v)load();else {pending?.abort();filters?.close();}}};
}
