import {actionIssue} from './mikyal-action-feedback.js';
import {h, today, errText, uuid, loadingSkeleton} from './util.js';
import {iconEl as icon} from './icons.js';
import {latin, numInput} from './fields.js';
import {sel, field} from './ui.js';
import {mikyalMark, pilotNav, pilotMore} from './mikyal-pilot-ui.js';
import {currentLanguage,mkText} from './mikyal-more.js';

const PAYMENT_EN={
  "أدخل مبلغ دفعة صحيح وأكبر من صفر.": "Enter a valid amount greater than zero.",
  "أدخل مبلغاً صحيحاً لكل فاتورة (حتى ٦ منازل عشرية).": "Enter a valid amount for each invoice (up to 6 decimal places).",
  "إحدى الفواتير المختارة ليست ضمن الفواتير المفتوحة لهالطرف.": "A selected invoice is no longer open for this account.",
  "مبلغ التخصيص أكبر من المتبقي على إحدى الفواتير.": "An allocation exceeds the balance still due on an invoice.",
  "مجموع التخصيص أكبر من مبلغ الدفعة.": "Total allocations exceed the payment amount.",
  "دفعة لهذه الفاتورة": "Receipt for this invoice",
  "قبض من عميل": "Customer receipt",
  "دفعة لمورد": "Supplier payment",
  "العميل": "Customer",
  "المورّد": "Supplier",
  "المورد": "Supplier",
  "القبض": "receipt",
  "الدفعة": "payment",
  "اختر الصندوق": "Choose a cash account",
  "المبلغ": "Amount",
  "أختار المبالغ بنفسي": "Enter amounts manually",
  "توزيع تلقائي، الأقدم أولاً": "Allocate oldest first",
  "بلا توزيع على الفواتير": "Do not allocate to invoices",
  "اختَر الفواتير": "Choose invoices",
  "غير متاح": "Unavailable",
  "راجع المبالغ": "Check the amounts",
  "ما بنقدر نتحقق من الفواتير بدون إنترنت. اختر بلا توزيع إذا بدك تكمل.": "We can't verify invoices offline. Choose no allocation if you want to continue.",
  "ما بنقدر نتحقق من الفواتير بدون إنترنت. الدفعة بلا فاتورة ممكنة إذا اخترتها صراحة.": "We can't verify invoices offline. An unallocated payment is possible if you choose it explicitly.",
  "ما قدرنا نحمّل الفواتير. أعد المحاولة، أو اختر بلا توزيع.": "Couldn't load invoices. Try again or choose no allocation.",
  "ما قدرنا نحمّل الفواتير. أعد المحاولة، أو اختر دفعة بلا فاتورة.": "Couldn't load invoices. Try again or record a payment without an invoice.",
  "ما قدرنا نتحقق من نفس الفاتورة المفتوحة. ما رح نختار فاتورة ثانية.": "Couldn't verify this exact open invoice. We won't choose a different invoice.",
  "أعد التحميل": "Reload invoices",
  "كل المبلغ رح يبقى بلا فاتورة.": "The full amount will remain unallocated.",
  "رح يتوزّع المبلغ من أقدم فاتورة مفتوحة، والباقي بلا فاتورة.": "Allocation starts with the oldest open invoice. Any remainder stays unallocated.",
  "فاتورة مختارة لم تعد ضمن الفواتير المفتوحة.": "A selected invoice is no longer open.",
  "احذف تخصيصها": "Remove allocation",
  "المبلغ لهذه الفاتورة": "Amount for this invoice",
  "الباقي على الفاتورة قبل الدفع": "Balance due before this payment",
  "آخر متبقي تحققنا منه؛ غير مؤكد الآن": "Last verified balance; not confirmed now",
  "ما في فواتير مفتوحة. المبلغ بيبقى بلا فاتورة.": "No open invoices. The amount stays unallocated.",
  "إزالة مبلغ التخصيص لهذه الفاتورة؟": "Remove the allocation for this invoice?",
  "تسجّل القبض في مكيال": "Receipt recorded in Mikyal",
  "تسجّلت الدفعة في مكيال": "Payment recorded in Mikyal",
  "وصل رد بدون رقم مؤكد. افتح سجل المزامنة.": "The server did not confirm a reference number. Open Device activity.",
  "انحفظت عالجهاز وبانتظار المزامنة.": "Saved on this device and waiting to sync.",
  "رقم القبض: ": "Receipt no. ",
  "رقم الدفعة: ": "Payment no. ",
  "سجل هذا الجهاز": "Device activity",
  "اختَر الصندوق وتاريخ الحركة.": "Choose the cash account and transaction date.",
  "ما قدرنا نتحقق من الفواتير. أعد التحميل، أو اختَر «بلا توزيع على الفواتير» صراحة.": "Couldn't verify open invoices. Reload or explicitly choose no allocation to invoices.",
  "للمراجعة من الفاتورة، حط كامل الدفعة على نفس الفاتورة.": "For this preview, allocate the full amount to the same invoice.",
  "التخصيص يحتاج تحقق من الفواتير المفتوحة بالإنترنت.": "Connect to the internet to verify open invoices before allocating.",
  "ما قدرنا نتحقق من التخصيص. ما تسجّل شي.": "Couldn't verify the allocation. Nothing was recorded.",
  "ما قدرنا نثبت صلاحية الحفظ أو تغيّرت المسودة.": "Couldn't verify permission to save, or the draft has changed.",
  "ما قدرنا نتحقق من الفواتير الآن. ما تسجّل شي.": "Couldn't verify open invoices now. Nothing was recorded.",
  "تغيّرت المسودة أو صلاحية الحفظ. ما تسجّل شي.": "The draft or save permission changed. Nothing was recorded.",
  "تغيّر المتبقي أو التوزيع. أغلق المراجعة وراجع الأرقام الجديدة. ما تسجّل شي.": "The balance or allocation changed. Close the review and check the updated amounts. Nothing was recorded.",
  "ما قدرنا نتأكد من الحفظ. افحص سجل المزامنة قبل إعادة المحاولة.": "Couldn't confirm the save. Check Device activity before trying again.",
  "تأكيد القبض": "Confirm receipt",
  "تأكيد الحفظ": "Confirm payment",
  "مراجعة القبض": "Review receipt",
  "راجع دفعة المورّد": "Review supplier payment",
  "الصندوق": "Cash account",
  "تاريخ الحركة": "Transaction date",
  "إغلاق": "Close",
  "هذي معاينة فقط. الحفظ من الفاتورة غير مفعّل حتى يتحقّق الخادم من النسخة عند التسجيل.": "Preview only. Saving from the invoice is disabled until the server can verify its version at posting.",
  "بلا فاتورة": "Unallocated",
  "ارجع للتعديل": "Back to editing",
  "تبديل الوضع الداكن": "Toggle dark mode",
  "مكيال": "Mikyal",
  "معاينة الدفعة": "Preview receipt",
  "مراجعة الحركة": "Review transaction",
  "رجوع ": "Back ",
  "المبلغ يتراجع على نفس الفاتورة فقط. الحفظ من هالمسار مش مفعّل.": "Review the amount for this invoice only. You can't save from this screen.",
  "الدفعة منفصلة. فيك تحسب جزء منها على فاتورة محددة.": "This is a separate transaction. You can allocate part of it to an invoice.",
  "تفاصيل الدفعة": "Transaction details",
  "كم من الدفعة لهالفاتورة؟": "How much goes to invoices?",
  "على الفاتورة": "Allocated to invoices",
  "أي جزء ما ربطته بفاتورة ما بينقص من باقيها. إذا ما قدرنا نجيب الفواتير، ما بنقول إنها فاضية.": "An unallocated amount does not reduce any invoice balance. If we can't load invoices, that doesn't mean there are none.",
  "خيارات التوزيع": "Allocation options",
  "طريقة توزيع المبلغ": "Allocation method",
  "نموذج القبض القديم": "Classic receipt form",
};
const paymentErrorEn=Object.freeze({INVALID_PAYMENT:'The payment is no longer valid.',INVALID_CASH_ACCOUNT:'Check the selected cash account.',INSUFFICIENT_CASH:'The selected cash account does not have enough funds.',INVALID_CUSTOMER:'Check the selected customer.',INVALID_SUPPLIER:'Check the selected supplier.',INVALID_ALLOCATION:'Check the invoice allocations.',ALLOCATION_DIRECTION:'The allocation does not match the transaction type.',INVALID_INVOICE:'An invoice is no longer open for this account.',OVER_ALLOCATION:'An allocation exceeds the current invoice balance.',ALLOCATION_EXCEEDS_PAYMENT:'Allocations exceed the payment amount.'});
function englishPaymentError(error){const text=String(error||''),code=text.split(/[:\s]/)[0];return /^Permission denied/i.test(text)?'You do not have permission for this transaction.':Object.hasOwn(paymentErrorEn,code)?paymentErrorEn[code]:'Open Device activity for the specific reason.';}


const micros=value=>{
  const raw=latin(value).trim();if(raw==='')return 0;
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,6})?$/.test(raw))return null;
  const n=Math.round(Number(raw.replaceAll(',',''))*1e6);return Number.isSafeInteger(n)?n:null;
};
export function supplierPaymentAllocation(amount, selected, invoices, ledger='supplier'){
  const total=micros(amount);let allocated=0;const allocations=[], seen=new Set();
  if(total===null||total<=0)return {error:'amount'};
  for(const [id,value] of selected){
    const part=micros(value);if(part===null)return {error:'portion',id};if(part===0)continue;
    const invoice=invoices.find(r=>r.id===id);if(!invoice||seen.has(id))return {error:'invoice',id};seen.add(id);
    const max=micros(invoice.outstanding);if(max===null||part>max)return {error:'limit',id};
    allocated+=part;if(allocated>total)return {error:'total'};
    allocations.push({[ledger==='customer'?'sales_invoice_id':'purchase_invoice_id']:id,amount:part/1e6});
  }
  return {amount:total/1e6,allocated:allocated/1e6,unallocated:(total-allocated)/1e6,allocations};
}
export function receiptOldestFirst(amount, invoices){
  const total=micros(amount);if(total===null||total<=0)return {error:'amount'};
  let left=total;const selected=[];
  for(const row of invoices){if(!left)break;const max=micros(row.outstanding);if(max===null||max<=0)return {error:'invoice'};const take=Math.min(max,left);left-=take;selected.push([row.id,(take/1e6).toFixed(6)]);}
  return supplierPaymentAllocation(amount,selected,invoices,'customer');
}
const strictDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const normalize=rows=>{if(!Array.isArray(rows))throw Error('ردّ السجل غير صحيح');const ids=new Set();for(const r of rows){if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.doc_no!=='string'||!r.doc_no.trim()||!(micros(r.outstanding)>0))throw Error('ردّ السجل غير صحيح');ids.add(r.id);}return rows;};
const normalizePromise=async result=>normalize(await result);
const outline=(text,onclick,extra={})=>h('button',{type:'button',class:'mp-outline',onclick,...extra},text);
export function mountSupplierPayment({ctx,business,active,canPost,parties,cashAccounts,read,submit,readOp,start,backHref,backLabel,applyTheme,ledger='supplier',classicHref}){
  const T=ar=>mkText(ar,PAYMENT_EN[ar]??ar);
  const label=(ar,en=PAYMENT_EN[ar]??ar)=>{const n=document.createTextNode(mkText(ar,en));localized.push(()=>{n.data=mkText(ar,en);});return n;};
  const localized=[];
  const steps=()=>({amount:T('أدخل مبلغ دفعة صحيح وأكبر من صفر.'),portion:T('أدخل مبلغاً صحيحاً لكل فاتورة (حتى ٦ منازل عشرية).'),invoice:T('إحدى الفواتير المختارة ليست ضمن الفواتير المفتوحة لهالطرف.'),limit:T('مبلغ التخصيص أكبر من المتبقي على إحدى الفواتير.'),total:T('مجموع التخصيص أكبر من مبلغ الدفعة.')});
  const receipt=ledger==='customer', exactPreview=receipt&&start.previewOnly===true, titleText=exactPreview?'دفعة لهذه الفاتورة':receipt?'قبض من عميل':'دفعة لمورد',noun=receipt?'العميل':'المورّد',eventName=receipt?'القبض':'الدفعة',invoiceKey=receipt?'sales_invoice_id':'purchase_invoice_id';
  const lifecycle=new AbortController(), signal=lifecycle.signal,currentHash=location.hash;
  const values=new Map(), dateDefault=today(), seed=parties.some(p=>p.id===start.party)?start.party:'';
  let invoices=[], request, saving=false, tracked=null, status='idle', lastKey='', lastId='', reviewSheet=null;
  const format=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
  const currency=/^[A-Z]{3}$/.test(business.currency||'')?business.currency:'';
  const money=n=>h('bdi',{dir:'ltr'},format.format(n),currency?[' ',h('small',{class:'mp-currency'},currency)]:null);
  const party=sel([['',receipt?mkText('اختر العميل','Choose a customer'):mkText('اختر المورّد','Choose a supplier')],...parties.map(p=>[p.id,p.name])],seed,{id:'mp-sp-party'});
  if(exactPreview)party.disabled=true;
  const cash=sel([['',T('اختر الصندوق')],...cashAccounts.map(c=>[c.id,c.name])],'',{id:'mp-sp-cash'});
  const date=h('input',{id:'mp-sp-date',type:'date',value:dateDefault});
  const amount=numInput({kind:'qty',attrs:{id:'mp-sp-amount','aria-label':T('المبلغ'),placeholder:'0.00'}});
  amount.addEventListener('blur',()=>{const m=micros(amount.value);if(amount.value.trim()&&m!==null)amount.value=format.format(m/1e6).replaceAll(',','');});
  const modeChoice=sel([['manual',T('أختار المبالغ بنفسي')],['oldest',T('توزيع تلقائي، الأقدم أولاً')],['none',T('بلا توزيع على الفواتير')]],'manual',{id:'mp-receipt-mode'});
  const list=h('div',{class:'mp-sp-allocations'}), selExtra=h('details',{class:'mp-extra-options'}), extraItems=h('div',{class:'mp-sp-candidates'});
  selExtra.append(h('summary',{},label('اختَر الفواتير')),extraItems);
  const onInv=h('dd',{id:'mp-sp-on'}), without=h('dd',{id:'mp-sp-unallocated'}), totalLabel=h('span',{id:'mp-sp-total',class:'mp-dock-total'});
  const warning=h('p',{id:'mp-sp-warning',class:'mp-validation',role:'status'}), result=h('div',{class:'mp-status',role:'status',hidden:true});
  const currentScope=()=>!signal.aborted&&active()&&parties.some(p=>p.id===party.value);
  const eligible=(id,docs=invoices)=>docs.find(r=>r.id===id);
  const calc=(raw,chosen,docs,mode)=>mode==='oldest'?receiptOldestFirst(raw,docs):supplierPaymentAllocation(raw,mode==='none'?[]:chosen,docs,ledger);
  function repaintTotals(){
    const total=micros(amount.value)||0, mode=modeChoice.value;
    if(mode==='oldest'&&status!=='ready'){onInv.replaceChildren(T('غير متاح'));without.replaceChildren(T('غير متاح'));totalLabel.replaceChildren(money(total/1e6));return;}
    const allocated=mode==='oldest'?((receiptOldestFirst(amount.value,invoices).allocated||0)*1e6):mode==='none'?0:[...values.values()].reduce((a,v)=>a+(micros(v)||0),0);
    onInv.replaceChildren(money(allocated/1e6));without.replaceChildren(allocated<=total?money((total-allocated)/1e6):T('راجع المبالغ'));totalLabel.replaceChildren(money(total/1e6));
  }
  function repaintInvoices(){
    list.replaceChildren();extraItems.replaceChildren();selExtra.hidden=modeChoice.value!=='manual'||status!=='ready'||(receipt?invoices.length<2:invoices.length<2&&values.size===0);
    if(status!=='ready'){
      const text=status==='loading'?mkText('جارٍ التحقق من فواتير '+noun+'…','Checking open invoices…'):status==='offline'?(receipt?T('ما بنقدر نتحقق من الفواتير بدون إنترنت. اختر بلا توزيع إذا بدك تكمل.'):T('ما بنقدر نتحقق من الفواتير بدون إنترنت. الدفعة بلا فاتورة ممكنة إذا اخترتها صراحة.')):status==='error'?(receipt?T('ما قدرنا نحمّل الفواتير. أعد المحاولة، أو اختر بلا توزيع.'):T('ما قدرنا نحمّل الفواتير. أعد المحاولة، أو اختر دفعة بلا فاتورة.')):mkText('اختَر '+noun+' لعرض الفواتير المفتوحة.',receipt?'Choose a customer to see open invoices.':'Choose a supplier to see open invoices.');
      list.append(h('p',{class:'mp-register-blank',role:'status','data-wireframe-status':status==='loading'},exactPreview&&status!=='loading'?T('ما قدرنا نتحقق من نفس الفاتورة المفتوحة. ما رح نختار فاتورة ثانية.'):text));if(status==='loading')list.append(loadingSkeleton());
      if(status==='offline'||status==='error')list.append(outline(T('أعد التحميل'),load));
    }
    if(modeChoice.value==='none'){list.append(h('p',{class:'mp-register-blank'},T('كل المبلغ رح يبقى بلا فاتورة.')));repaintTotals();return;}
    if(modeChoice.value==='oldest'){list.append(h('p',{class:'mp-register-blank'},T('رح يتوزّع المبلغ من أقدم فاتورة مفتوحة، والباقي بلا فاتورة.')));repaintTotals();return;}
    for(const [id,value] of values){
      const invoice=eligible(id);if(!invoice){if(value.trim())list.append(h('p',{class:'mp-register-blank'},T('فاتورة مختارة لم تعد ضمن الفواتير المفتوحة.'),outline(T('احذف تخصيصها'),()=>{values.delete(id);repaintInvoices();})));continue;}
      const input=numInput({kind:'qty',value,attrs:{class:'mp-sp-amount',id:'mp-sp-allocation-'+id,'aria-label':T('المبلغ لهذه الفاتورة')+' '+invoice.doc_no,placeholder:'0.00'},onValue:(_,node)=>{values.set(id,node.value);repaintTotals();}});
      input.addEventListener('blur',()=>{const m=micros(input.value);if(input.value.trim()&&m!==null){input.value=format.format(m/1e6).replaceAll(',','');values.set(id,input.value);}});
      list.append(h('article',{class:'mp-sp-allocation'},h('div',{class:'mp-board-line-head'},h('bdi',{dir:'ltr'},invoice.doc_no),money(Number(invoice.outstanding))),h('p',{class:'muted'},status==='ready'?T('الباقي على الفاتورة قبل الدفع'):T('آخر متبقي تحققنا منه؛ غير مؤكد الآن')),field(T('المبلغ لهذه الفاتورة'),input,input.id)));
    }
    if(status==='ready'&&!invoices.length)list.append(h('p',{class:'mp-register-blank'},T('ما في فواتير مفتوحة. المبلغ بيبقى بلا فاتورة.')));
    for(const r of invoices){const pick=h('input',{type:'checkbox',checked:values.has(r.id),onchange:e=>{if(e.target.checked)values.set(r.id,'');else if(!values.get(r.id)||micros(values.get(r.id))===0||window.confirm(T('إزالة مبلغ التخصيص لهذه الفاتورة؟')))values.delete(r.id);repaintInvoices();repaintTotals();const next=extraItems.querySelector(`[data-choice="${CSS.escape(r.id)}"] input`);next?.focus();}});extraItems.append(h('label',{dataset:{choice:r.id}},pick,h('bdi',{dir:'ltr'},r.doc_no),' · ',money(Number(r.outstanding))));}
    repaintTotals();
  }
  async function load(){
    request?.abort();const get=new AbortController();request=get;
    if(!currentScope()){status='idle';invoices=[];repaintInvoices();return;}
    if(!navigator.onLine){status='offline';repaintInvoices();return;}
    const owner=party.value;status='loading';repaintInvoices();
    try{const options={signal:AbortSignal.any([signal,get.signal,AbortSignal.timeout(12000)])};const r=normalize(await(exactPreview?start.verifyExact(owner,options):read('open_invoices',{p_business:business.id,p_party:owner,p_ledger:ledger},options)));
      if(get.signal.aborted||!currentScope()||party.value!==owner)return;
      invoices=r;status='ready';if(!values.size){const one=r.find(x=>owner===seed&&x.id===start.invoice)||(r.length===1?r[0]:null);if(one)values.set(one.id,'');}repaintInvoices();
    }catch(e){if(!get.signal.aborted&&currentScope()&&owner===party.value){status=e.offline?'offline':'error';repaintInvoices();}}
  }
  let selectedParty=party.value;
  party.addEventListener('change',()=>{if([...values.values()].some(v=>micros(v)>0)&&!window.confirm(mkText('تغيير '+noun+' يلغي مبالغ التخصيص المدخلة. تكمل؟',receipt?'Changing the customer clears the allocations. Continue?':'Changing the supplier clears the allocations. Continue?'))){party.value=selectedParty;return;}selectedParty=party.value;values.clear();invoices=[];load();});
  amount.addEventListener('input',repaintTotals);modeChoice.addEventListener('change',()=>{warning.textContent='';repaintInvoices();});
  let lastResult=null;
  function renderResult(op,id,reveal=true){
    lastResult=[op,id];
    const bad=['rejected','conflict'].includes(op.status),success=op.status==='processed'&&op.result?.id===id&&!!op.result?.doc_no;
    result.hidden=false;result.dataset.state=bad?'rejected':success?'posted':'queued';
    result.replaceChildren(h('strong',{},bad?mkText('ما قدرنا نسجّل '+eventName+': '+errText({message:op.error||''}),(receipt?'Receipt not recorded. ':'Payment not recorded. ')+englishPaymentError(op.error)):success?(receipt?T('تسجّل القبض في مكيال'):T('تسجّلت الدفعة في مكيال')):op.status==='processed'?T('وصل رد بدون رقم مؤكد. افتح سجل المزامنة.'):T('انحفظت عالجهاز وبانتظار المزامنة.')),success?h('p',{},receipt?T('رقم القبض: '):T('رقم الدفعة: '),h('bdi',{dir:'ltr'},op.result.doc_no)):h('a',{href:'#/sync'},T('سجل هذا الجهاز')));
    if(reveal)result.scrollIntoView({block:'nearest'});
    return {bad,success};
  }
  const findFresh=owner=>{const options={signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])};return normalizePromise(exactPreview?start.verifyExact(owner,options):read('open_invoices',{p_business:business.id,p_party:owner,p_ledger:ledger},options));};
  const matches=s=>currentScope()&&s.party_id===party.value&&s.cash_account_id===cash.value&&s.date===date.value&&s.rawAmount===amount.value&&s.mode===modeChoice.value&&JSON.stringify(s.selected)===JSON.stringify([...values]);
  async function openReview(){
    if(saving||reviewSheet?.open)return;
    if(!currentScope()||!canPost()){warning.textContent=mkText('اختَر '+noun+' وتأكد من صلاحيتك لتسجيل الحركة.',receipt?'Choose a customer and check that you have permission to record a receipt.':'Choose a supplier and check that you have permission to record a payment.');return;}
    if(!cashAccounts.some(c=>c.id===cash.value)||!strictDate(date.value)){warning.textContent=T('اختَر الصندوق وتاريخ الحركة.');return;}
    const snapshot={party_id:party.value,cash_account_id:cash.value,date:date.value,rawAmount:amount.value,selected:[...values],mode:modeChoice.value};
    if(receipt&&snapshot.mode!=='none'&&(status!=='ready'||!navigator.onLine)){warning.textContent=T('ما قدرنا نتحقق من الفواتير. أعد التحميل، أو اختَر «بلا توزيع على الفواتير» صراحة.');return;}
    let validated=calc(snapshot.rawAmount,snapshot.selected,invoices,snapshot.mode);
    if(validated.error){warning.textContent=steps()[validated.error];return;}
    if(exactPreview&&(validated.allocations.length!==1||validated.allocations[0].sales_invoice_id!==start.invoice||validated.unallocated!==0)){warning.textContent=T('للمراجعة من الفاتورة، حط كامل الدفعة على نفس الفاتورة.');return;}
    const needsRead=validated.allocations.length>0||receipt&&snapshot.mode!=='none';
    if(needsRead){
      if(status!=='ready'||!navigator.onLine){warning.textContent=T('التخصيص يحتاج تحقق من الفواتير المفتوحة بالإنترنت.');return;}
      saving=true;review.disabled=true;
      try{
        const fresh=await findFresh(snapshot.party_id);
        if(!matches(snapshot))return;
        const after=calc(snapshot.rawAmount,snapshot.selected,fresh,snapshot.mode);
        invoices=fresh;repaintInvoices();
        if(after.error){warning.textContent=steps()[after.error];return;}
        validated=after;
      }catch{if(currentScope())warning.textContent=T('ما قدرنا نتحقق من التخصيص. ما تسجّل شي.');return;}
      finally{saving=false;review.disabled=false;}
    }
    warning.textContent='';
    const draft={party_id:snapshot.party_id,cash_account_id:snapshot.cash_account_id,date:snapshot.date,direction:receipt?'in':'out',ledger,amount:validated.amount,allocations:validated.allocations};
    const key=JSON.stringify(draft);if(key!==lastKey){lastId=uuid();lastKey=key;}const payload={...draft,id:lastId};
    const row=(title,value)=>h('div',{},h('dt',{},title),h('dd',{},value));
    const sheet=h('dialog',{class:receipt?'mp-review mp-receipt-review':'mp-review',dir:currentLanguage()==='en'?'ltr':'rtl',lang:currentLanguage(),'aria-labelledby':'mp-sp-review-title'});reviewSheet=sheet;
    const issue=(reason,next)=>actionIssue(confirm,T(reason),next?mkText(...next,currentLanguage()):undefined);
    const confirm=h('button',{type:'button',id:'mp-sp-confirm',class:'btn mp-primary','data-action-progress':mkText('جارٍ تسجيل الحركة…','Recording transaction…',currentLanguage()),onclick:async()=>{
      if(exactPreview||saving)return;
      if(!matches(snapshot)||!canPost())return issue('ما قدرنا نثبت صلاحية الحفظ أو تغيّرت المسودة.',['ارجع وراجع البيانات والصلاحية.','Go back and check the details and your access.']);
      saving=true;review.disabled=true;confirm.disabled=true;
      try{
        if(receipt&&needsRead){
          let fresh;try{fresh=await findFresh(snapshot.party_id);}catch{return issue('ما قدرنا نتحقق من الفواتير الآن. ما تسجّل شي.',['تحقّق من الاتصال وبعدين راجع الفواتير.','Check your connection, then verify the invoices.']);}
          if(!matches(snapshot)||!canPost())return issue('تغيّرت المسودة أو صلاحية الحفظ. ما تسجّل شي.',['ارجع وراجع البيانات والصلاحية.','Go back and check the details and your access.']);
          const newer=calc(snapshot.rawAmount,snapshot.selected,fresh,snapshot.mode);invoices=fresh;repaintInvoices();
          if(newer.error||JSON.stringify(newer.allocations)!==JSON.stringify(draft.allocations))return issue('تغيّر المتبقي أو التوزيع. أغلق المراجعة وراجع الأرقام الجديدة. ما تسجّل شي.');
        }
        const op=await submit('payment',payload,receipt?'قبض من عميل':'دفعة لمورّد');if(!currentScope())return;
        const stamp=renderResult(op,payload.id,!['rejected','conflict'].includes(op.status));if(!stamp.bad){sheet.close();if(!stamp.success&&op.op_id)tracked={opId:op.op_id,id:payload.id};values.clear();amount.value='';modeChoice.value='manual';lastKey='';lastId='';load();}else{actionIssue(confirm,result.querySelector('strong').textContent,mkText('ارجع وراجع تفاصيل العملية بسجل المزامنة قبل المحاولة.','Go back and check Device activity before trying again.',currentLanguage()));if(op.status==='conflict')load();}
      }catch(e){if(currentScope())issue('ما قدرنا نتأكد من الحفظ. افحص سجل المزامنة قبل إعادة المحاولة.');}
      finally{saving=false;review.disabled=false;confirm.disabled=false;}
    }},receipt?T('تأكيد القبض'):T('تأكيد الحفظ'));
    const title=h('h2',{id:'mp-sp-review-title'},receipt?T('مراجعة القبض'):T('راجع دفعة المورّد'));
    const reviewRows=()=>[row(T(noun),parties.find(p=>p.id===draft.party_id)?.name),row(T('الصندوق'),cashAccounts.find(c=>c.id===draft.cash_account_id)?.name),row(T('تاريخ الحركة'),h('bdi',{dir:'ltr'},draft.date))];
    if(receipt){
      sheet.append(h('div',{class:'mp-receipt-review-head'},title,outline(T('إغلاق'),()=>{if(!saving)sheet.close();},{autofocus:true})),h('p',{class:'mp-receipt-review-story'},mkText('المبلغ ','Amount: '),money(validated.amount),'. ',validated.allocations.length?validated.allocations.map((a,i)=>[i?mkText('، ', '; '):mkText('منه ','Allocated: '),money(a.amount),mkText(' للفاتورة ',' to invoice '),h('bdi',{dir:'ltr'},eligible(a[invoiceKey])?.doc_no)]):null,validated.allocations.length?mkText('، و','. '):'',money(validated.unallocated),mkText(' غير موزّع. المراجعة ما بتسجّل أي حركة.',' unallocated. Reviewing does not record a transaction.')),h('dl',{class:'mp-receipt-review-context'},reviewRows()),h('div',{class:'mp-review-actions'},exactPreview?h('p',{role:'status'},T('هذي معاينة فقط. الحفظ من الفاتورة غير مفعّل حتى يتحقّق الخادم من النسخة عند التسجيل.')):confirm));
    }else{
      sheet.append(title,h('dl',{},reviewRows(),row(T('الدفعة'),money(validated.amount)),validated.allocations.map(a=>row(eligible(a[invoiceKey])?.doc_no,money(a.amount))),row(T('بلا فاتورة'),money(validated.unallocated))),h('div',{class:'mp-review-actions'},outline(T('ارجع للتعديل'),()=>{if(!saving)sheet.close();},{autofocus:true}),confirm));
    }
    sheet.addEventListener('cancel',ev=>{if(saving)ev.preventDefault();});
    sheet.addEventListener('close',()=>{sheet.remove();if(reviewSheet===sheet)reviewSheet=null;if(review.isConnected)review.focus();},{once:true});document.body.append(sheet);sheet.showModal();
  }
  window.addEventListener('syncstate',async()=>{const t=tracked;if(!t||!currentScope())return;const op=await readOp(t.opId);if(t===tracked&&op&&currentScope()&&['processed','conflict','rejected'].includes(op.status)){tracked=null;renderResult(op,t.id);load();}},{signal});
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  const mode=h('button',{class:'mp-theme','aria-label':T('تبديل الوضع الداكن'),type:'button',onclick:()=>{applyTheme();mode.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}},icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},label('مكيال')),h('small',{},business.name))),mode);
  const more=pilotMore('ar',ctx), nav=pilotNav('more','ar',e=>more.openMore(e.currentTarget));nav.querySelector('button').setAttribute('aria-current','page');nav.querySelector('a[href="#/sales/list"]').href='#/purchases/list';
  const review=h('button',{id:'mp-sp-review',type:'button',class:'btn mp-primary','data-action-progress':mkText('جارٍ التحقق…','Checking…',currentLanguage()),onclick:openReview},icon('check'),exactPreview?label('معاينة الدفعة'):label('مراجعة الحركة'));
  const title=h('header',{class:'mp-head'},h('a',{class:'mp-text-btn mp-sp-back',href:backHref},icon('left'),label('رجوع '),h('span',{},' · ',label(...backLabel))),h('h1',{},label(titleText)),h('p',{class:'muted'},exactPreview?label('المبلغ يتراجع على نفس الفاتورة فقط. الحفظ من هالمسار مش مفعّل.'):label('الدفعة منفصلة. فيك تحسب جزء منها على فاتورة محددة.')));
  const section=(title,...content)=>h('section',{},h('div',{class:'mp-section-name'},h('h2',{},title)),content);
  const shell=h('div',{class:'mk-purchase mk-supplier-pay'+(receipt?' mk-customer-receipt':''),dir:currentLanguage()==='en'?'ltr':'rtl',lang:currentLanguage()},brand,h('div',{class:'mp-body'},title,result,
    section(label('تفاصيل الدفعة'),h('div',{class:'mp-fields'},field(label(receipt?'العميل':'المورد'),party,party.id),field(label('الصندوق'),cash,cash.id),field(label('تاريخ الحركة'),date,date.id),field(label('المبلغ'),amount,amount.id))),
    section(label('كم من الدفعة لهالفاتورة؟'),list,h('dl',{class:'mp-metrics'},h('div',{},h('dt',{},label('على الفاتورة')),onInv),h('div',{},h('dt',{},label('بلا فاتورة')),without))),
    h('p',{class:'mp-info'},icon('info'),label('أي جزء ما ربطته بفاتورة ما بينقص من باقيها. إذا ما قدرنا نجيب الفواتير، ما بنقول إنها فاضية.')),exactPreview?null:selExtra,receipt&&!exactPreview?h('details',{class:'mp-extra-options mp-receipt-options'},h('summary',{},label('خيارات التوزيع')),field(label('طريقة توزيع المبلغ'),modeChoice,modeChoice.id),classicHref?h('a',{href:classicHref},label('نموذج القبض القديم')):null):null),h('div',{class:'mp-dock'},h('div',{class:'mp-dock-action'},review,totalLabel,warning),nav),more);
  const changed=()=>saving||!!amount.value.trim()||date.value!==dateDefault||[...values.values()].some(v=>micros(v)>0);
  shell.supplierPaymentDraft={changed,currentHash,ask:()=>window.confirm(mkText('إذا طلعت هلق، بتنحذف مسوّدة '+eventName+'. تكمل؟',receipt?'Leaving now discards the receipt draft. Continue?':'Leaving now discards the payment draft. Continue?')),dispose(){lifecycle.abort();reviewSheet?.close();if(more.open)more.close();}};
  window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue='';}},{signal});
  if(receipt)nav.querySelector('a[href="#/purchases/list"]').href='#/sales/list';
  function paintLanguage(){
    const lang=currentLanguage(),en=lang==='en';shell.lang=lang;shell.dir=en?'ltr':'rtl';nav.refreshLabels(lang);
    localized.forEach(paint=>paint());
    mode.setAttribute('aria-label',T('تبديل الوضع الداكن'));amount.setAttribute('aria-label',T('المبلغ'));
    party.options[0].text=receipt?mkText('اختر العميل','Choose a customer'):mkText('اختر المورّد','Choose a supplier');
    cash.options[0].text=T('اختر الصندوق');
    ['أختار المبالغ بنفسي','توزيع تلقائي، الأقدم أولاً','بلا توزيع على الفواتير'].forEach((key,i)=>modeChoice.options[i].text=T(key));
    warning.textContent='';repaintInvoices();if(lastResult)renderResult(...lastResult,false);
    more.dispatchEvent(new Event('mikyal:locale-refresh'));
  }
  window.addEventListener('mikyal:language',paintLanguage,{signal});
  paintLanguage();load();return shell;
}
