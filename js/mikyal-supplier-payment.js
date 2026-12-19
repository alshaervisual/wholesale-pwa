import {h, today, errText, uuid} from './util.js';
import {iconEl as icon} from './icons.js';
import {latin, numInput} from './fields.js';
import {sel, field} from './ui.js';
import {mikyalMark, pilotNav, pilotMore} from './mikyal-pilot-ui.js';

const micros=value=>{
  const raw=latin(value).trim();if(raw==='')return 0;
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,6})?$/.test(raw))return null;
  const n=Math.round(Number(raw.replaceAll(',',''))*1e6);return Number.isSafeInteger(n)?n:null;
};
export function supplierPaymentAllocation(amount, selected, invoices){
  const total=micros(amount);let allocated=0;const allocations=[], seen=new Set();
  if(total===null||total<=0)return {error:'amount'};
  for(const [id,value] of selected){
    const part=micros(value);if(part===null)return {error:'portion',id};if(part===0)continue;
    const invoice=invoices.find(r=>r.id===id);if(!invoice||seen.has(id))return {error:'invoice',id};seen.add(id);
    const max=micros(invoice.outstanding);if(max===null||part>max)return {error:'limit',id};
    allocated+=part;if(allocated>total)return {error:'total'};
    allocations.push({purchase_invoice_id:id,amount:part/1e6});
  }
  return {amount:total/1e6,allocated:allocated/1e6,unallocated:(total-allocated)/1e6,allocations};
}
const strictDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const normalize=rows=>{if(!Array.isArray(rows))throw Error('ردّ السجل غير صحيح');const ids=new Set();for(const r of rows){if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.doc_no!=='string'||!r.doc_no.trim()||!(micros(r.outstanding)>0))throw Error('ردّ السجل غير صحيح');ids.add(r.id);}return rows;};
const steps={amount:'أدخل مبلغ دفعة صحيح وأكبر من صفر.',portion:'أدخل مبلغاً صحيحاً لكل فاتورة (حتى ٦ منازل عشرية).',invoice:'إحدى الفواتير المختارة ليست ضمن الفواتير المفتوحة لهالمورّد.',limit:'مبلغ التخصيص أكبر من المتبقي على إحدى الفواتير.',total:'مجموع التخصيص أكبر من مبلغ الدفعة.'};
const outline=(text,onclick,extra={})=>h('button',{type:'button',class:'mp-outline',onclick,...extra},text);
export function mountSupplierPayment({ctx,business,active,canPost,parties,cashAccounts,read,submit,readOp,start,backHref,backLabel,applyTheme}){
  const lifecycle=new AbortController(), signal=lifecycle.signal,currentHash=location.hash;
  const values=new Map(), dateDefault=today(), seed=parties.some(p=>p.id===start.party)?start.party:'';
  let invoices=[], request, saving=false, tracked=null, status='idle', lastKey='', lastId='', reviewSheet=null;
  const format=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
  const currency=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=n=>h('bdi',{dir:'ltr'},format.format(n),currency?[' ',h('small',{class:'mp-currency'},currency)]:null);
  const party=sel([['','اختر المورّد'],...parties.map(p=>[p.id,p.name])],seed,{id:'mp-sp-party'});
  const cash=sel([['','اختر الصندوق'],...cashAccounts.map(c=>[c.id,c.name])],'',{id:'mp-sp-cash'});
  const date=h('input',{id:'mp-sp-date',type:'date',value:dateDefault});
  const amount=numInput({kind:'qty',attrs:{id:'mp-sp-amount','aria-label':'المبلغ',placeholder:'0.00'}});
  amount.addEventListener('blur',()=>{const m=micros(amount.value);if(amount.value.trim()&&m!==null)amount.value=format.format(m/1e6).replaceAll(',','');});
  const list=h('div',{class:'mp-sp-allocations'}), selExtra=h('details',{class:'mp-extra-options'}), extraItems=h('div',{class:'mp-sp-candidates'});
  selExtra.append(h('summary',{},'اختَر الفواتير'),extraItems);
  const onInv=h('dd',{id:'mp-sp-on'}), without=h('dd',{id:'mp-sp-unallocated'}), totalLabel=h('span',{id:'mp-sp-total',class:'mp-dock-total'});
  const warning=h('p',{id:'mp-sp-warning',class:'mp-validation',role:'status'}), result=h('div',{class:'mp-status',role:'status',hidden:true});
  const currentScope=()=>!signal.aborted&&active()&&parties.some(p=>p.id===party.value);
  const eligible=(id,docs=invoices)=>docs.find(r=>r.id===id);
  function repaintTotals(){
    const total=micros(amount.value)||0, allocated=[...values.values()].reduce((a,v)=>a+(micros(v)||0),0);
    onInv.replaceChildren(money(allocated/1e6));without.replaceChildren(allocated<=total?money((total-allocated)/1e6):'راجع المبالغ');totalLabel.replaceChildren(money(total/1e6));
  }
  function repaintInvoices(){
    list.replaceChildren();extraItems.replaceChildren();selExtra.hidden=invoices.length<2&&values.size===0||status!=='ready';
    if(status!=='ready'){
      const text=status==='loading'?'جارٍ التحقق من فواتير المورّد…':status==='offline'?'ما بنقدر نتحقق من الفواتير بدون إنترنت. الدفعة بلا فاتورة ممكنة إذا اخترتها صراحة.':status==='error'?'ما قدرنا نحمّل الفواتير. أعد المحاولة، أو اختر دفعة بلا فاتورة.':'اختَر المورّد لعرض فواتيره المفتوحة.';
      list.append(h('p',{class:'mp-register-blank',role:'status'},text));
      if(status==='offline'||status==='error')list.append(outline('أعد التحميل',load));
    }
    for(const [id,value] of values){
      const invoice=eligible(id);if(!invoice){if(value.trim())list.append(h('p',{class:'mp-register-blank'},'فاتورة مختارة لم تعد ضمن الفواتير المفتوحة.',outline('احذف تخصيصها',()=>{values.delete(id);repaintInvoices();})));continue;}
      const input=numInput({kind:'qty',value,attrs:{class:'mp-sp-amount',id:'mp-sp-allocation-'+id,'aria-label':'المبلغ لهذه الفاتورة '+invoice.doc_no,placeholder:'0.00'},onValue:(_,node)=>{values.set(id,node.value);repaintTotals();}});
      input.addEventListener('blur',()=>{const m=micros(input.value);if(input.value.trim()&&m!==null){input.value=format.format(m/1e6).replaceAll(',','');values.set(id,input.value);}});
      list.append(h('article',{class:'mp-sp-allocation'},h('div',{class:'mp-board-line-head'},h('bdi',{dir:'ltr'},invoice.doc_no),money(Number(invoice.outstanding))),h('p',{class:'muted'},status==='ready'?'الباقي على الفاتورة قبل الدفع':'آخر متبقي تحققنا منه؛ غير مؤكد الآن'),field('المبلغ لهذه الفاتورة',input,input.id)));
    }
    if(status==='ready'&&!invoices.length)list.append(h('p',{class:'mp-register-blank'},'ما في فواتير مفتوحة. الدفعة بتبقى بلا فاتورة.'));
    for(const r of invoices){const pick=h('input',{type:'checkbox',checked:values.has(r.id),onchange:e=>{if(e.target.checked)values.set(r.id,'');else if(!values.get(r.id)||micros(values.get(r.id))===0||window.confirm('إزالة مبلغ التخصيص لهذه الفاتورة؟'))values.delete(r.id);repaintInvoices();repaintTotals();const next=extraItems.querySelector(`[data-choice="${CSS.escape(r.id)}"] input`);next?.focus();}});extraItems.append(h('label',{dataset:{choice:r.id}},pick,h('bdi',{dir:'ltr'},r.doc_no),' · ',money(Number(r.outstanding))));}
    repaintTotals();
  }
  async function load(){
    request?.abort();const get=new AbortController();request=get;
    if(!currentScope()){status='idle';invoices=[];repaintInvoices();return;}
    if(!navigator.onLine){status='offline';repaintInvoices();return;}
    const owner=party.value;status='loading';repaintInvoices();
    try{const r=normalize(await read('open_invoices',{p_business:business.id,p_party:owner,p_ledger:'supplier'},{signal:AbortSignal.any([signal,get.signal,AbortSignal.timeout(12000)])}));
      if(get.signal.aborted||!currentScope()||party.value!==owner)return;
      invoices=r;status='ready';if(!values.size){const one=r.find(x=>owner===seed&&x.id===start.invoice)||(r.length===1?r[0]:null);if(one)values.set(one.id,'');}repaintInvoices();
    }catch(e){if(!get.signal.aborted&&currentScope()&&owner===party.value){status=e.offline?'offline':'error';repaintInvoices();}}
  }
  let selectedParty=party.value;
  party.addEventListener('change',()=>{if([...values.values()].some(v=>micros(v)>0)&&!window.confirm('تغيير المورّد يلغي مبالغ التخصيص المدخلة. تكمل؟')){party.value=selectedParty;return;}selectedParty=party.value;values.clear();invoices=[];load();});
  amount.addEventListener('input',repaintTotals);
  function renderResult(op,id){
    const bad=['rejected','conflict'].includes(op.status),success=op.status==='processed'&&op.result?.id===id&&!!op.result?.doc_no;
    result.hidden=false;result.dataset.state=bad?'rejected':success?'posted':'queued';
    result.replaceChildren(h('strong',{},bad?'ما تسجّلت الدفعة: '+errText({message:op.error||''}):success?'تسجّلت الدفعة في مكيال':op.status==='processed'?'وصل رد بدون رقم مؤكد. افتح سجل المزامنة.':'انحفظت عالجهاز وبانتظار المزامنة.'),success?h('p',{},'رقم الدفعة: ',h('bdi',{dir:'ltr'},op.result.doc_no)):h('a',{href:'#/sync'},'سجل هذا الجهاز'));
    return {bad,success};
  }
  async function openReview(){
    if(saving||reviewSheet?.open)return;
    if(!currentScope()||!canPost()){warning.textContent='اختَر مورّداً مسموحاً وتأكد من صلاحية تسجيل الدفعة.';return;}
    if(!cashAccounts.some(c=>c.id===cash.value)||!strictDate(date.value)){warning.textContent='اختَر الصندوق وتاريخ الحركة.';return;}
    const snapshot={party_id:party.value,cash_account_id:cash.value,date:date.value,rawAmount:amount.value,selected:[...values]};
    const validated=supplierPaymentAllocation(snapshot.rawAmount,snapshot.selected,invoices);
    if(validated.error){warning.textContent=steps[validated.error];return;}
    if(validated.allocations.length){
      if(status!=='ready'||!navigator.onLine){warning.textContent='التخصيص يحتاج تحقق من الفواتير المفتوحة بالإنترنت.';return;}
      saving=true;review.disabled=true;
      try{
        const fresh=normalize(await read('open_invoices',{p_business:business.id,p_party:snapshot.party_id,p_ledger:'supplier'},{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])}));
        if(!currentScope()||snapshot.party_id!==party.value||snapshot.cash_account_id!==cash.value||snapshot.date!==date.value||snapshot.rawAmount!==amount.value||JSON.stringify(snapshot.selected)!==JSON.stringify([...values]))return;
        const after=supplierPaymentAllocation(snapshot.rawAmount,snapshot.selected,fresh);
        if(after.error){invoices=fresh;repaintInvoices();warning.textContent=steps[after.error];return;}
        invoices=fresh;
      }catch{if(currentScope())warning.textContent='ما قدرنا نتحقق من التخصيص. ما تسجّل شي.';return;}
      finally{saving=false;review.disabled=false;}
    }
    warning.textContent='';
    const draft={party_id:snapshot.party_id,cash_account_id:snapshot.cash_account_id,date:snapshot.date,direction:'out',ledger:'supplier',amount:validated.amount,allocations:validated.allocations};
    const key=JSON.stringify(draft);if(key!==lastKey){lastId=uuid();lastKey=key;}const payload={...draft,id:lastId};
    const row=(title,value)=>h('div',{},h('dt',{},title),h('dd',{},value));
    const sheet=h('dialog',{class:'mp-review',dir:'rtl','aria-labelledby':'mp-sp-review-title'});reviewSheet=sheet;
    const confirm=h('button',{type:'button',id:'mp-sp-confirm',class:'btn mp-primary',onclick:async()=>{
      if(saving||!currentScope()||!canPost()){warning.textContent='ما قدرنا نثبت صلاحية الحفظ.';return;}
      saving=true;review.disabled=true;confirm.disabled=true;sheet.close();
      try{const op=await submit('payment',payload,'دفعة لمورّد');if(!currentScope())return;
        const stamp=renderResult(op,payload.id);if(!stamp.bad){if(!stamp.success&&op.op_id)tracked={opId:op.op_id,id:payload.id};values.clear();amount.value='';lastKey='';lastId='';load();}else if(op.status==='conflict'){load();}
      }catch(e){if(currentScope())warning.textContent='ما قدرنا نتأكد من الحفظ. افحص سجل المزامنة قبل إعادة المحاولة.';}
      finally{saving=false;review.disabled=false;}
    }},'تأكيد الحفظ');
    sheet.append(h('h2',{id:'mp-sp-review-title'},'راجع دفعة المورّد'),h('dl',{},row('المورّد',parties.find(p=>p.id===draft.party_id)?.name),row('الصندوق',cashAccounts.find(c=>c.id===draft.cash_account_id)?.name),row('تاريخ الحركة',h('bdi',{dir:'ltr'},draft.date)),row('الدفعة',money(validated.amount)),validated.allocations.map(a=>row(eligible(a.purchase_invoice_id)?.doc_no,money(a.amount))),row('بلا فاتورة',money(validated.unallocated))),h('div',{class:'mp-review-actions'},outline('ارجع للتعديل',()=>sheet.close(),{autofocus:true}),confirm));
    sheet.addEventListener('close',()=>{sheet.remove();if(reviewSheet===sheet)reviewSheet=null;if(review.isConnected)review.focus();},{once:true});document.body.append(sheet);sheet.showModal();
  }
  window.addEventListener('syncstate',async()=>{const t=tracked;if(!t||!currentScope())return;const op=await readOp(t.opId);if(t===tracked&&op&&currentScope()&&['processed','conflict','rejected'].includes(op.status)){tracked=null;renderResult(op,t.id);load();}},{signal});
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  const mode=h('button',{class:'mp-theme','aria-label':'تبديل الوضع الداكن',type:'button',onclick:()=>{applyTheme();mode.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}},icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},business.name))),mode);
  const more=pilotMore('ar',ctx), nav=pilotNav('more','ar',()=>more.showModal());nav.querySelector('button').setAttribute('aria-current','page');nav.querySelector('a[href="#/sales/list"]').href='#/purchases/list';
  const review=h('button',{id:'mp-sp-review',type:'button',class:'btn mp-primary',onclick:openReview},icon('check'),'مراجعة الحركة');
  const title=h('header',{class:'mp-head'},h('a',{class:'mp-text-btn mp-sp-back',href:backHref},icon('left'),'رجوع ',h('span',{},' · '+backLabel)),h('h1',{},'دفعة لمورد'),h('p',{class:'muted'},'الدفعة منفصلة. فيك تحسب جزء منها على فاتورة محددة.'));
  const section=(title,...content)=>h('section',{},h('div',{class:'mp-section-name'},h('h2',{},title)),content);
  const shell=h('div',{class:'mk-purchase mk-supplier-pay',dir:'rtl'},brand,h('div',{class:'mp-body'},title,
    section('تفاصيل الدفعة',h('div',{class:'mp-fields'},field('المورد',party,party.id),field('الصندوق',cash,cash.id),field('تاريخ الحركة',date,date.id),field('المبلغ',amount,amount.id))),
    section('كم من الدفعة لهالفاتورة؟',list,h('dl',{class:'mp-metrics'},h('div',{},h('dt',{},'على الفاتورة'),onInv),h('div',{},h('dt',{},'بلا فاتورة'),without))),
    h('p',{class:'mp-info'},icon('info'),'أي جزء ما ربطته بفاتورة ما بينقص من باقيها. إذا ما قدرنا نجيب الفواتير، ما بنقول إنها فاضية.'),selExtra,result),h('div',{class:'mp-dock'},h('div',{class:'mp-dock-action'},review,totalLabel,warning),nav),more);
  const changed=()=>saving||!!amount.value.trim()||date.value!==dateDefault||[...values.values()].some(v=>micros(v)>0);
  shell.supplierPaymentDraft={changed,currentHash,ask:()=>window.confirm('إذا طلعت هلق، بتنحذف مسوّدة الدفعة. تكمل؟'),dispose(){lifecycle.abort();reviewSheet?.close();if(more.open)more.close();}};
  window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue='';}},{signal});
  load();repaintTotals();return shell;
}
