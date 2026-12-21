import {currentLanguage,mkText} from './mikyal-more.js';
import {h,norm,today, loadingSkeleton } from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {statementRange,validProductRangeLabel} from './mikyal-product-range.js';
import {validPartyAccountId as validId} from './mikyal-party-accounts.js';
import {scanWithCamera,cameraSupported} from './scanner.js';
export const kinds={sale:{label:'البيع',party:'العميل',table:'sales_invoices',legacy:'sales'},purchase:{label:'الشراء',party:'المورد',table:'purchase_invoices',legacy:'purchases'}};
export const tender={all:'كل الحالات',open:'عليها متبقي',partial:'باقي جزء من الإجمالي',debt:'باقي كامل الإجمالي',paid:'ما عليها متبقي'};
export const cap=500;
export const numValid=x=>(typeof x==='number'||typeof x==='string'&&/^-?\d+(?:\.\d+)?$/.test(x))&&Number.isFinite(Number(x));
export const stringOk=x=>typeof x==='string'&&!!x.trim();
export const amountFmt=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
export const dateFmt=new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC',numberingSystem:'latn'});
export const viewDate=x=>dateFmt.format(new Date(x+'T12:00:00Z'));
export const bdi=x=>h('bdi',{dir:'ltr'},x);
export const amt=(currency,n)=>h('bdi',{dir:'ltr'},amountFmt.format(Number(n)),' ',h('small',{class:'mp-currency'},currency));
export const note=(copy,tone='info')=>h('p',{class:'mp-info '+(tone==='warn'?'mp-correction-warning':'')},icon(tone==='warn'?'triangle-alert':'info'),copy);
export const action=(label,fn,glyph,options={})=>h('button',{type:'button',class:'mp-outline',onclick:fn,...options},glyph?icon(glyph):null,label);
export const inset=(name,...content)=>h('section',{class:'mp-correction-part'},h('div',{class:'mp-section-name'},h('h2',{},name)),content);
export const val=(label,content)=>h('div',{},h('dt',{},label),h('dd',{},content));
export const link=(label,url,glyph)=>h('a',{class:'mp-outline mp-correction-link',href:url},glyph?icon(glyph):null,label);
export const readDate=()=>{const d=new Date();d.setDate(d.getDate()-90);return {from:new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10),to:today()};};
export const findPath=(kind,range,filter='',q='')=>{const p=new URLSearchParams();if(range){p.set('from',range.from);p.set('to',range.to);}if(filter&&filter!=='all')p.set('status',filter);if(q)p.set('q',q);return '#/invoices/'+kind+(p.size?'?'+p:'');};
export const invoicePath=(mode,kind,id,from='')=>'#/invoices/'+mode+'/'+kind+'/'+encodeURIComponent(id)+(from?'?back='+encodeURIComponent(from):'');
export const payState=r=>Number(r.outstanding)<=.000001?'paid':Number(r.outstanding)>=Number(r.total)-.000001?'debt':'partial';
export const fitsTender=(r,f)=>f==='all'||(f==='open'?payState(r)!=='paid':payState(r)===f);
export function checkedFinderRows(rows,range,kind){
  if(!Array.isArray(rows)||rows.length>cap)throw Error('DOCUMENT_LIST_INVALID');const ids=new Set();
  for(const r of rows){if(!validId(r?.id)||ids.has(r.id)||!stringOk(r.doc_no)||!statementRange(r.date,r.date)||r.date<range.from||r.date>range.to||!(kind==='sale'&&r.party===null)&&!stringOk(r.party)||!numValid(r.total)||Number(r.total)<0||!numValid(r.outstanding)||!Number.isFinite(Number(r.outstanding)))throw Error('DOCUMENT_ROW_INVALID');ids.add(r.id);}
  return rows;
}
export function correctionsShell({ctx,business,applyTheme,modifier='',currentKind,language='ar',onLanguage,canChangeLanguage}){
  const more=pilotMore(language,ctx,{onLanguage,canChangeLanguage}),nav=pilotNav('sales',language,e=>more.openMore(e.currentTarget));nav.querySelector('[aria-current]').href=findPath(currentKind);
  const theme=action('',()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},document.documentElement.dataset.theme==='dark'?'sun':'moon',{class:'mp-theme','aria-label':mkText('تبديل الوضع الداكن','Switch theme',language)});
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},mkText('مكيال','Mikyal',language)),h('small',{},business.name))),theme);
  const header=h('header',{class:'mp-head'}),body=h('div',{class:'mp-body'},header),dock=h('div',{class:'mp-dock'},nav),frame=h('div',{class:'mk-purchase mk-invoice-correction '+modifier,lang:language,dir:language==='en'?'ltr':'rtl'},brand,body,dock,more);
  return {frame,body,header,dock,more};
}
export function mountInvoiceFinder({onLanguage,ctx,business,applyTheme,active,allowed,kind,params,read,select}){
  const language=currentLanguage(),T=(ar,en)=>mkText(ar,en,language),englishDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const kindLabel=k=>T(kinds[k].label,k==='sale'?'Sales':'Purchases');
  const tenderLabel=k=>T(tender[k],{all:'All payment states',open:'Balance remaining',partial:'Partly unpaid',debt:'Full amount unpaid',paid:'No balance remaining'}[k]);
  const {frame,header,body,more}=correctionsShell({ctx,business,applyTheme,language,onLanguage:(_lang,dialog)=>{keepLocation();dialog.close();onLanguage?.();},modifier:'mk-invoice-finder',currentKind:kind});
  const life=new AbortController(),signal=life.signal;let req,scanReq,state='loading',docs=[],versions=new Map();
  let period=statementRange(params.get('from'),params.get('to'))||readDate(),filter=Object.hasOwn(tender,params.get('status'))?params.get('status'):'all';
  const opts=r=>({signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(12000)])});
  const alive=r=>!signal.aborted&&active(kind)&&(!r||!r.signal.aborted);
  const query=h('input',{id:'mp-invoice-find',type:'search',autocomplete:'off',maxlength:120,enterkeyhint:'search',placeholder:T('رقم الفاتورة أو '+kinds[kind].party,kind==='sale'?'No. or customer':'No. or supplier'),value:(params.get('q')||'').slice(0,120)});
  const from=h('input',{id:'mp-find-from',type:'date',required:true}),to=h('input',{id:'mp-find-to',type:'date',required:true});
  const status=h('select',{id:'mp-find-tender'},Object.keys(tender).map(value=>h('option',{value},tenderLabel(value))));
  const msg=h('p',{class:'mp-register-error',role:'alert'}),feedback=h('p',{class:'mp-register-error',role:'status'}),results=h('div',{class:'mp-archive-list mp-find-results'});
  const sheet=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period',dir:frame.dir,'aria-labelledby':'mp-find-sheet-title'});
  const openPeriod=()=>{msg.textContent='';from.value=period.from;to.value=period.to;status.value=filter;sheet.showModal();};
  const field=(title,node)=>h('label',{for:node.id},title,node);
  sheet.append(h('header',{},h('h2',{id:'mp-find-sheet-title'},T("الفترة","Date range")),action(T("إلغاء","Cancel"),()=>sheet.close())),h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();const r=statementRange(from.value,to.value);if(!r){msg.textContent=T("اختَر بداية ونهاية بالترتيب الصحيح.","Choose a start date on or before the end date.");return;}const changed=r.from!==period.from||r.to!==period.to;period=r;filter=status.value;keepLocation();if(changed)return load().finally(()=>sheet.close());draw();sheet.close();}},h('div',{class:'mp-profile-period-pair'},field(T("من","From"),from),field(T("إلى","To"),to)),field(T("حالة الدفع","Payment state"),status),msg,h('button',{class:'btn mp-primary',type:'submit'},T("تطبيق","Apply"))));
  const dateCopy=h('p',{class:'muted mp-find-caption'}),tabbar=h('nav',{class:'mp-tabs mp-profile-tabs','aria-label':T("نوع الفاتورة","Invoice type")},Object.keys(kinds).filter(allowed).map(k=>h('a',{href:findPath(k,period),dataset:{kind:k},'aria-current':kind===k?'page':null},kindLabel(k))));
  header.append(h('h1',{},T("كاشف الفواتير","Invoice finder")),h('p',{class:'muted'},kind==='sale'?T("ابحث برقم الفاتورة أو الطرف ضمن النتائج المحمّلة.","Search loaded results by invoice number or customer."):T("قائمة أولية بحسب الفترة. البحث مش فهرس لكل الأرشيف.","Search loaded purchase invoices in this period, not the full archive.")));
  const cam=cameraSupported()?action(T("مسح باركود الفاتورة","Scan invoice barcode"),()=>scanWithCamera(scan),'scan-barcode',{class:'mp-theme','aria-label':T("مسح باركود الفاتورة","Scan invoice barcode")}):null;if(cam)cam.replaceChildren(icon('scan-barcode'));
  body.append(tabbar,h('section',{class:'mp-find-body'},h('div',{class:'mp-register-search mp-stock-search'},h('label',{for:query.id},T('بحث في فواتير '+kinds[kind].label,kind==='sale'?'Search sales invoices':'Search purchase invoices'),h('span',{class:'mp-register-searchfield'},icon('search'),query)),action(T("الفترة","Date range"),openPeriod,'calendar'),cam),dateCopy,feedback,results),note(ctx.perms?.includes('cashier.workspace')?T("هون بتظهر بس فواتير البيع اللي سجلتها بحسابك. إذا ما لقيت فاتورتك وسّع الفترة أو امسح رقمها.","Only sales invoices recorded on your account appear here. Widen the dates or scan your invoice if it is not listed."):T("عدم ظهور النتيجة هون ما يعني إن الفاتورة مش موجودة. وسّع الفترة أو حدّد تاريخها.","An invoice may exist even if it does not appear here. Widen the period or search its exact date.")),link(T("الكاشف القديم","Classic invoice finder"), '#/invoices/classic/'+kind));frame.append(sheet);
  function keepLocation(){if(alive()){history.replaceState(history.state,'',findPath(kind,period,filter,query.value.trim()));for(const a of tabbar.querySelectorAll('a'))a.href=findPath(a.dataset.kind,period);}}
  const matched=()=>{const q=norm(query.value);return docs.filter(r=>(!q||norm(r.doc_no).includes(q)||norm(r.party||'').includes(q))&&fitsTender(r,filter));};
  const open=id=>{if(alive())location.hash=invoicePath('current',kind,id,location.hash);};
  const empty=(copy,retry=false)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},copy),retry?action(T("أعد التحميل","Try again"),load):null);
  function draw(){
    dateCopy.textContent=language==='en'?englishDate.formatRange(new Date(period.from+'T12:00:00Z'),new Date(period.to+'T12:00:00Z')):validProductRangeLabel(period);dateCopy.textContent+=(filter==='all'?'':' · '+tenderLabel(filter));
    const shown=matched();
    if(state!=='ready'){if(state==='loading'){results.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T('جارٍ تحميل الفواتير…','Loading invoices…')),loadingSkeleton('list'));return;}results.replaceChildren(empty(state==='offline'?T("كاشف الفواتير يحتاج إنترنت.","Connect to the internet to search invoices."):T("ما قدرنا نتحقق من الفواتير.","Could not verify the invoices."),true));return;}
    if(!shown.length){results.replaceChildren(empty(docs.length?T("ما في مطابقة داخل النتائج المحمّلة.","No matches in the loaded results."):T("ما في فواتير مسجّلة ضمن الفترة المختارة.","No posted invoices in this period.")));return;}
    results.replaceChildren(...shown.map(r=>{
      const st=payState(r);return h('a',{class:'mp-archive-row mp-inv-report-row',href:invoicePath('current',kind,r.id,location.hash)},h('span',{class:'mp-bill-mark'},icon('receipt')),h('span',{class:'mp-bill-who'},h('strong',{},r.party??T("بيع نقدي","Cash sale")),h('small',{},bdi(r.doc_no),' · ',language==='en'?englishDate.format(new Date(r.date+'T12:00:00Z')):viewDate(r.date))),h('span',{class:'mp-archive-amount'},h('strong',{},amt(business.currency,r.total)),h('small',{class:'mp-bill-state '+(st==='paid'?'ok':'warn'),'data-quiet-status':st==='paid'},st==='paid'?null:icon('triangle-alert'),tenderLabel(st)),versions.get(r.id)?.superseded_by?h('small',{class:'mp-bill-state neutral'},T("نسخة قديمة","Older version")):null));
    }));if(docs.length===cap)results.prepend(empty(T('معروض آخر '+cap+' فاتورة من الفترة؛ ضيّق الفترة عشان تلاقي الفاتورة.',`Showing the last ${cap} invoices for this period. Narrow the dates to find an invoice.`)));
  }
  async function load(){req?.abort();scanReq?.abort();const r=new AbortController();req=r;docs=[];versions=new Map();if(!alive(r))return;feedback.textContent='';if(!navigator.onLine){state='offline';draw();return;}
    const range={...period};state='loading';draw();try{const rows=await read('list_documents',{p_business:business.id,p_kind:kind,p_from:range.from,p_to:range.to,p_limit:cap},opts(r));if(alive(r)&&r===req){docs=checkedFinderRows(rows,range,kind);state='ready';draw();for(let i=0;i<docs.length;i+=35){const part=docs.slice(i,i+35),ids=part.map(x=>x.id),byId=new Map(part.map(x=>[x.id,x]));try{const q=new URLSearchParams({select:'id,business_id,doc_no,status,superseded_by',business_id:'eq.'+business.id,id:'in.('+ids.join(',')+')',limit:String(ids.length)});const info=await select(kinds[kind].table,q.toString(),opts(r));if(!alive(r)||r!==req)return;if(Array.isArray(info))for(const x of info){if(x.business_id===business.id&&x.status==='posted'&&x.doc_no===byId.get(x.id)?.doc_no&&(x.superseded_by===null||validId(x.superseded_by)))versions.set(x.id,x);}draw();}catch{if(!alive(r)||r!==req)return;break;}}}}catch{if(alive(r)&&r===req){state='error';draw();}}
  }
  async function scan(code){const value=String(code||'').trim().toUpperCase();if(!alive())return;
    if(!/^[A-Z0-9-]{2,60}$/.test(value)){feedback.textContent=T("الباركود ما فيه رقم فاتورة معروف.","This barcode does not contain a recognized invoice number.");return;}
    const hit=docs.filter(x=>x.doc_no.toUpperCase()===value);if(hit.length===1){open(hit[0].id);return;}
    if(!navigator.onLine){feedback.textContent=T("تحقّق الباركود يحتاج إنترنت.","Connect to the internet to verify the barcode.");return;}
    scanReq?.abort();const r=new AbortController();scanReq=r;feedback.textContent=T("جارٍ التحقق من رقم الفاتورة…","Checking the invoice number\u2026");try{
      const p=new URLSearchParams({select:'id,business_id,doc_no,status,superseded_by',business_id:'eq.'+business.id,doc_no:'eq.'+value,status:'eq.posted',superseded_by:'is.null',limit:'2'});
      const rows=await select(kinds[kind].table,p.toString(),opts(r));if(!alive(r)||r!==scanReq)return;
      if(Array.isArray(rows)&&rows.length===1&&rows[0].business_id===business.id&&rows[0].doc_no===value&&rows[0].status==='posted'&&rows[0].superseded_by===null&&validId(rows[0].id))open(rows[0].id);
      else feedback.textContent=T("ما لقينا فاتورة حالية مطابقة تماماً للباركود.","No current invoice exactly matches this barcode.");
    }catch{if(alive(r)&&r===scanReq)feedback.textContent=T("ما قدرنا نتحقق من الباركود.","Could not verify the barcode.");}
  }
  query.addEventListener('input',()=>{scanReq?.abort();feedback.textContent='';keepLocation();draw();},{signal});
  query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const list=matched().filter(x=>norm(x.doc_no)===norm(query.value));if(list.length===1)open(list[0].id);else if(list.length===0&&/^[A-Za-z0-9-]{2,60}$/.test(query.value.trim()))scan(query.value);}}, {signal});
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  frame.invoiceCorrection={dispose(){life.abort();req?.abort();scanReq?.abort();if(sheet.open)sheet.close();if(more.open)more.close();}};load();return frame;
}
