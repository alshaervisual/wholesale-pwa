import {h, norm, today} from './util.js';
import {iconEl as icon} from './icons.js';
import {rpc, getSession} from './api.js';
import {mikyalMark, pilotNav, pilotMore, salesRoute, isEn} from './mikyal-pilot-ui.js';
import {state as sync} from './sync.js';
const retained=new Map();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const limit=20;
const num=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
const get=(o,k)=>{const x=o?.[k];return (typeof x==='number'||(typeof x==='string' && /^-?\d+(\.\d+)?$/.test(x)))&&Number.isFinite(Number(x))?Number(x):null;};
const button=(text,fn,cls='mk-reg-secondary',glyph)=>h('button',{class:cls,type:'button',onclick:fn},glyph?icon(glyph):null,text);
const anchor=(text,href,cls='mk-reg-secondary',glyph)=>h('a',{class:cls,href},glyph?icon(glyph):null,text);
export function mountRegister(container,ctx,{detail=null,applyTheme,focus=false,read=rpc}={}){
 const en=isEn(), t=(ar,enText)=>en?enText:ar;
 const biz=ctx.businesses?.find(x=>x.id===ctx.business), currency=/^[A-Z]{3}$/.test(biz?.currency||'')?biz.currency:'';
 const permissions=()=>sync.pullAccess?.business===ctx.business?sync.pullAccess.permissions:ctx.perms||[];
 const authKey=JSON.stringify([getSession()?.user?.id||null,ctx.business]);
 const finish=today();const state=retained.get(authKey)||{q:'',from:finish.slice(0,7)+'-01',to:finish,scroll:0};retained.set(authKey,state);
 const lifecycle=new AbortController();const {signal}=lifecycle;let action=null,epoch=0,options=[],openOwner=null;
 const prior={title:document.title,lang:document.documentElement.lang,dir:document.documentElement.dir,live:container.getAttribute('aria-live')};
 const root=h('div',{class:'mk-register',dir:en?'ltr':'rtl',lang:en?'en':'ar'});container.removeAttribute('aria-live');container.replaceChildren(root);
 document.documentElement.dir=root.dir; document.documentElement.lang=root.lang;document.title=t('الفواتير | مكيال','Invoices | Mikyal');
 const money=(v)=>h('bdi',{dir:'ltr',class:'mk-reg-amount'},v==null?t('غير متاح','Unavailable'):[num.format(v),currency?h('small',{},currency):null]);
 const heading=h('h1',{tabindex:'-1'},detail?t('تفاصيل فاتورة بيع','Sales invoice'):t('سجل المبيعات','Sales invoices'));
 const status=h('p',{class:'mk-reg-note',role:'status'}), body=h('div',{class:'mk-reg-content'}), panel=h('aside',{class:'mk-reg-list-aside','aria-label':t('فواتير البيع','Sales invoices')});
 const query=h('input',{type:'search',value:state.q,placeholder:t('رقم الفاتورة أو اسم العميل','Invoice number or customer'),oninput:e=>{state.q=e.target.value;drawList();}});
 const list=h('div',{class:'mk-reg-list'});
 const more=pilotMore(root.lang,ctx);
 const theme=button('',()=>{const name=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme?.(name);try{localStorage.setItem('theme',name)}catch{}theme.replaceChildren(icon(name==='dark'?'sun':'moon'));theme.setAttribute('aria-label',name==='dark'?t('عرض النمط الفاتح','Light theme'):t('عرض النمط الداكن','Dark theme'));},'mk-reg-secondary mk-reg-icon',document.documentElement.dataset.theme==='dark'?'sun':'moon');
 theme.setAttribute('aria-label',document.documentElement.dataset.theme==='dark'?t('عرض النمط الفاتح','Light theme'):t('عرض النمط الداكن','Dark theme'));
 const close=(dialog)=>{dialog.addEventListener('close',()=>{openOwner?.focus({preventScroll:true});openOwner=null;},{signal});};close(more);
 const show=(dialog,owner)=>{if(more.open||dateSheet.open)return;openOwner=owner;dialog.showModal();};
 const nav=pilotNav('sales',root.lang,e=>show(more,e.currentTarget));
 const brand=h('div',{class:'mk-reg-brand'},h('span',{class:'mk-reg-mark'},mikyalMark()),h('div',{},t('مكيال','Mikyal'),h('small',{},biz?.name||t('الفواتير','Invoices'))));
 const header=h('header',{class:'mk-reg-header'},brand,theme);
 const from=h('input',{type:'date',required:true,value:state.from}), to=h('input',{type:'date',required:true,value:state.to});
 const error=h('p',{class:'mk-reg-note',role:'alert'});
 const dateText=iso=>new Intl.DateTimeFormat(en?'en':'ar-PS-u-ca-gregory-nu-arab',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));
 const dateSheet=h('dialog',{class:'mk-register-dialog','aria-label':t('فترة السجل','Invoice period')},
  h('div',{class:'mk-register-dialog-head'},h('h2',{},t('فترة السجل','Invoice period')),button(t('إلغاء','Cancel'),()=>dateSheet.close())),
  h('div',{class:'mk-reg-fields'},h('label',{},t('من','From'),from),h('label',{},t('إلى','To'),to)),error,
  button(t('تطبيق','Apply'),()=>{if(!from.value||!to.value||from.value>to.value){error.textContent=t('حدّد بداية ونهاية صحيحة.','Enter a valid date range.');return;}state.from=from.value;state.to=to.value;dateSheet.close();load();},'mk-reg-primary'));
 close(dateSheet);
 const filters=button(t('الفترة','Period'),e=>{from.value=state.from;to.value=state.to;error.textContent='';show(dateSheet,e.currentTarget);},'mk-reg-secondary','calendar');
 const saleAccess=()=>permissions().includes('sales.create');const cta=h('div',{class:'mk-reg-actions'});
 const intro=h('div',{class:'mk-reg-intro'},detail?anchor(t('رجوع · سجل المبيعات','Back · Sales invoices'),salesRoute(),'mk-reg-back','left'):null,heading,
  h('p',{},detail?t('الأرقام من الفاتورة اللي سجّلها مكيال.','Amounts are from the invoice on the server.'):t('ابحث في آخر الفواتير المحمّلة للفترة. اللي لسه ما انرسل بتلاقيه في سجل هذا الجهاز.','Search the latest invoices loaded for this period. Unsent work is in This device.')));
 const search=h('label',{class:'mk-reg-search'},h('span',{},t('بحث في السجل','Search invoices')),query);
 body.append(...(detail?[]:[h('div',{class:'mk-reg-tools'},search,filters)]),status,list);
 const main=h('main',{class:'mk-reg-main'},intro,cta,body);
 root.append(header,nav,main,panel,more,dateSheet);if(focus)heading.focus({preventScroll:true});
 function refreshCTA(){const enabled=saleAccess();if(detail||cta.dataset.enabled===String(enabled))return;cta.dataset.enabled=String(enabled);cta.replaceChildren(...[enabled?anchor(t('فاتورة بيع جديدة','New sales invoice'),salesRoute('new'),'mk-reg-primary','plus'):null,anchor(t('سجل هذا الجهاز','This device'),'#/sync','mk-reg-secondary','refresh-cw')].filter(Boolean));}
 function rowsInto(target,entries,selected){target.replaceChildren(...entries.map(row=>{
   const total=get(row,'total'), due=get(row,'outstanding');
   const info=h('div',{class:'mk-reg-row-label'},h('strong',{},row.party||t('زبون نقدي','Walk-in customer')),h('div',{class:'mk-reg-row-ref'},h('bdi',{dir:'ltr'},row.doc_no),row.date?h('span',{},dateText(row.date)):null));
   const bits=h('div',{class:'mk-reg-row-figure'},money(total),due==null?null:h('span',{class:due>0?'mk-reg-status pending':'mk-reg-status confirmed'},due>0?t('متبقي ','Remaining '):t('لا متبقي','No balance'),due>0?money(due):null));
   return h('a',{href:salesRoute('detail/'+row.id),class:'mk-reg-row'+(row.id===selected?' selected':''),'aria-current':row.id===selected?'page':null,onclick:()=>{if(!detail)state.scroll=window.scrollY;}},h('span',{class:'mk-reg-row-icon'},icon('receipt')),info,bits);
 }));}
 function drawList(){if(detail||!body.dataset.loaded)return;const term=norm(state.q.trim());const found=options.filter(r=>!term||norm(r.doc_no).includes(term)||norm(r.party||'').includes(term));rowsInto(list,found,null);if(!found.length)list.append(h('p',{class:'mk-reg-empty'},t('ما في فواتير مطابقة ضمن النتائج المحمّلة.','No matches in the loaded results.')));}
 function ledger(rows){return h('dl',{class:'mk-reg-ledger'},rows.map(([k,v])=>h('div',{},h('dt',{},k),h('dd',{},v))));}
 function showDetail(inv){
  heading.replaceChildren(t('فاتورة بيع ','Sales invoice '),h('bdi',{dir:'ltr'},inv.doc_no));
  const label=(ar,enText)=>t(ar,enText);const section=(title,el)=>h('section',{class:'mk-reg-section'},h('h2',{},title),el);
  const outputStatus=h('p',{class:'mk-reg-note',role:'status'});
  const output=button(t('نسخة الفاتورة','Invoice copy'),async e=>{
    const btn=e.currentTarget;btn.disabled=true;outputStatus.textContent='';
    try {
     const {openVerifiedSaleCopy,copyErrorText}=await import('./mikyal-copy.js');
     if(signal.aborted||!btn.isConnected)return;
     try {await openVerifiedSaleCopy({business:ctx.business,id:inv.id,host:root,lang:root.lang,read,signal:AbortSignal.any([signal,action.signal])});}
     catch(err){if(btn.isConnected)outputStatus.textContent=copyErrorText(err,root.lang);}
    }catch{if(btn.isConnected)outputStatus.textContent=t('تعذّر فتح نسخة الفاتورة.','Could not open the invoice copy.');}
    finally {btn.disabled=false;}
  },'mk-reg-primary','receipt');
  list.replaceChildren(h('div',{class:'mk-reg-totals'},h('div',{},h('span',{},label('إجمالي الفاتورة','Invoice total')),money(get(inv,'total'))),h('div',{},h('span',{},label('المتبقي على الفاتورة','Remaining balance')),money(get(inv,'outstanding')))),
   section(label('بيانات الفاتورة','Invoice details'),ledger([[label('الجهة','Customer'),inv.party||label('زبون نقدي','Walk-in customer')],[label('رقم الفاتورة','Invoice number'),h('bdi',{dir:'ltr'},inv.doc_no)],[label('التاريخ','Date'),dateText(inv.date)],[label('المبلغ المدفوع','Paid amount'),money(get(inv,'paid'))]])),
   section(label('بنود الفاتورة','Items'),h('ul',{class:'mk-reg-items'},inv.items.map(x=>h('li',{},h('div',{},h('strong',{},x.name),h('small',{},h('bdi',{dir:'ltr'},x.qty),` ${x.unit} · `,money(get(x,'price')),label(' للوحدة',' per unit'))),money(get(x,'total')))))),
   h('p',{class:'mk-reg-info'},label('الباقي ممكن يقل بسبب مرتجع أو تغيير بالحساب، مش بس دفعة.','A return or adjustment can reduce the balance, as well as a payment.')),
   h('div',{class:'mk-reg-actions'},inv.doc_no.includes('~')?null:output,anchor(label('فتح كاشف الفواتير','Open invoice finder'),'#/invoices','mk-reg-secondary','ellipsis')),outputStatus);
 }
 const request=(name,args,req)=>read(name,{p_business:ctx.business,...args},{signal:AbortSignal.any([signal,req.signal,AbortSignal.timeout(12000)])});
 const range=()=>({p_kind:'sale',p_from:state.from,p_to:state.to,p_limit:limit});
 const rows=v=>{if(!Array.isArray(v))throw new Error('Malformed invoice list');return v.filter(x=>uuid.test(x?.id)&&typeof x.doc_no==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date));};
 async function load(){
  const token=++epoch;action?.abort();const req=action=new AbortController();delete body.dataset.loaded;list.replaceChildren();panel.replaceChildren();
  if(!navigator.onLine){status.textContent=t('اتصل بالإنترنت لعرض الفواتير المسجّلة. الشغل المحلي موجود في سجل هذا الجهاز.','Connect to view posted invoices. Local work is in This device.');return;}
  if(detail&&!uuid.test(detail)){status.textContent=t('رابط الفاتورة غير صحيح. ارجع للسجل.','This invoice link is invalid. Return to the list.');return;}
  status.textContent=t('جارٍ التحميل…','Loading…');
  try{
   if(detail){const result=await request('get_invoice',{p_kind:'sale',p_id:detail},req);if(signal.aborted||token!==epoch)return;if(result?.kind!=='sale'||result.id!==detail||!Array.isArray(result.items)||typeof result.doc_no!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(result.date))throw new Error('Invalid invoice');showDetail(result);status.textContent=result.doc_no.includes('~')?t('نسخة سابقة · للقراءة فقط.','Previous revision · read only.'):'';
    const desktop=matchMedia('(min-width:1000px)');let requested=false;
    const neighbors=()=>{if(!desktop.matches||requested||token!==epoch)return;requested=true;
      panel.replaceChildren(h('h2',{},t('فواتير البيع','Sales invoices')),h('div',{class:'mk-reg-list'}));const sibling=panel.lastChild;
      request('list_documents',range(),req).then(x=>{if(signal.aborted||token!==epoch)return;let docs=rows(x);if(!docs.some(v=>v.id===result.id))docs.unshift({id:result.id,doc_no:result.doc_no,party:result.party,date:result.date,total:result.total,outstanding:result.outstanding});rowsInto(sibling,docs,detail);}).catch(()=>{if(!signal.aborted&&token===epoch)sibling.replaceChildren(h('p',{class:'mk-reg-note'},t('القائمة غير متاحة. تفاصيل الفاتورة ظاهرة.','The list is unavailable; invoice details are shown.')));});
    };desktop.addEventListener('change',neighbors,{signal:req.signal});neighbors();
   }else{options=rows(await request('list_documents',range(),req));if(signal.aborted||token!==epoch)return;body.dataset.loaded='true';status.textContent=t(`${dateText(state.from)} إلى ${dateText(state.to)} · حتى ${limit} فاتورة · البحث هون ضمن النتائج المحمّلة.`,`${dateText(state.from)} – ${dateText(state.to)} · up to ${limit} invoices · searches loaded results.`);drawList();if(state.scroll)requestAnimationFrame(()=>scrollTo(0,state.scroll));}
  }catch(e){if(signal.aborted||token!==epoch)return;const denied=e?.status===403||e?.code==='42501';status.textContent=denied?t('ما عندك صلاحية تشوف الفاتورة أو السجل.','You do not have permission to view this invoice or list.'):t('تعذّر تحميل البيانات. تأكد من الاتصال وحاول مرة ثانية.','Could not load. Check your connection and try again.');if(!denied)list.append(button(t('حاول مرة ثانية','Try again'),load));}
 }
 window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});window.addEventListener('syncstate',refreshCTA,{signal});refreshCTA();load();
 return {dispose(){if(!detail)state.scroll=window.scrollY;lifecycle.abort();action?.abort();for(const d of [more,dateSheet])if(d.open)d.close();root.remove();document.documentElement.dir=prior.dir;document.documentElement.lang=prior.lang;document.title=prior.title;if(prior.live!==null)container.setAttribute('aria-live',prior.live);}};
}
