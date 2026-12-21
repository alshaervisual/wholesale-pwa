import {h,norm,today, loadingSkeleton } from './util.js';
import {iconEl as icon} from './icons.js';
import {rpc,select,getSession} from './api.js';
import {mikyalMark,pilotNav,pilotMore,salesRoute,isEn} from './mikyal-pilot-ui.js';
import {state as sync} from './sync.js';
import {dateValid} from './mikyal-sale-data.js';
import {saleId,saleNumber,saleRegisterRows,saleMetadata,saleDetail,verifiedSaleReceipt,saleReceiptOpen,saleReceiptPath} from './mikyal-sale-register-data.js';
const retained=new Map(),limit=20;
const num=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
const qty=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const button=(text,fn,cls='mk-reg-secondary',glyph,attrs={})=>h('button',{class:cls,type:'button',onclick:fn,...attrs},glyph?icon(glyph):null,text);
const anchor=(text,href,cls='mk-reg-secondary',glyph)=>h('a',{class:cls,href},glyph?icon(glyph):null,text);
export function mountRegister(container,ctx,{detail=null,applyTheme,focus=false,read=rpc,selectRows=select}={}){
 const en=isEn(),t=(ar,eng)=>en?eng:ar,business=ctx.business,biz=ctx.businesses?.find(row=>row.id===business),actor=getSession()?.user?.id;
 const permissions=()=>!actor||getSession()?.user?.id!==actor?[]:sync.pullAccess?.business===business?sync.pullAccess.permissions:ctx.perms||[];
 const mayRead=()=>permissions().some(p=>['sales.create','reports.view','reports.view_cost'].includes(p));
 const mayCreate=()=>permissions().includes('sales.create');
 const mayReceipt=()=>!!actor&&sync.business===business&&!!sync.device&&['sales.create','finance.manage','sync.use'].every(p=>permissions().includes(p));
 const authKey=JSON.stringify([actor||null,business]);const finish=today();
 const state=retained.get(authKey)||{q:'',from:finish.slice(0,7)+'-01',to:finish,scroll:0};retained.set(authKey,state);
 const lifecycle=new AbortController(),{signal}=lifecycle;
 let action=null,epoch=0,options=[],metadata=new Map(),activeDialog=null,openOwner=null,restoreScroll=true,detailChoice=null,detailRenderActions=null,priorReadAccess=mayRead();
 const prior={title:document.title,lang:document.documentElement.lang,dir:document.documentElement.dir,live:container.getAttribute('aria-live')};
 const root=h('div',{class:'mk-register mk-sale-register-board',dir:en?'ltr':'rtl',lang:en?'en':'ar',dataset:{view:detail?'detail':'list'}});
 container.removeAttribute('aria-live');container.replaceChildren(root);
 document.documentElement.dir=root.dir;document.documentElement.lang=root.lang;document.title=t('الفواتير | مكيال','Invoices | Mikyal');
 const money=(n,currency,{code=true}={})=>h('bdi',{dir:'ltr',class:'mk-reg-amount'},!currency||saleNumber(n)===null?t('غير متاح','Unavailable'):[num.format(saleNumber(n)),code?[' ',h('small',{},currency)]:null]);
 const dateFormat=new Intl.DateTimeFormat(en?'en-GB':'ar-EG-u-ca-gregory-nu-latn',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
 const dateText=iso=>dateFormat.format(new Date(iso+'T12:00:00Z'));
 const heading=h('h1',{tabindex:'-1'},detail?t('تفاصيل فاتورة بيع','Sales invoice details'):t('سجل المبيعات','Sales invoices'));
 const sub=h('p',{},detail?'':t('الفواتير المسجّلة فقط. اللي لسه ما انرسل بتلاقيه في سجل هذا الجهاز.','Posted invoices only. Find unsent work in This device.'));
 const status=h('p',{class:'mk-reg-note',role:'status'}),body=h('div',{class:'mk-reg-content'}),panel=h('aside',{class:'mk-reg-list-aside','aria-label':t('فواتير البيع','Sales invoices')});
 const query=h('input',{type:'search',value:state.q,placeholder:t('رقم الفاتورة أو اسم الجهة','Invoice number or customer'),oninput:e=>{state.q=e.target.value;drawList();}});
 const list=h('div',{class:'mk-reg-list'}),tabs=h('nav',{class:'mk-reg-board-tabs','aria-label':t('الفواتير','Invoices')});
 const more=pilotMore(root.lang,ctx,{onLanguage:(_next,sheet)=>{sheet.close();window.dispatchEvent(new Event('mikyal:refresh-register'));}});
 const registerDialog=dialog=>{dialog.addEventListener('close',()=>{if(activeDialog!==dialog)return;activeDialog=null;const owner=openOwner;openOwner=null;owner?.focus({preventScroll:true});},{signal});return dialog;};
 const show=(dialog,owner)=>{if(activeDialog?.open)return;activeDialog=dialog;openOwner=owner;dialog.showModal();};
 registerDialog(more);
 const nav=pilotNav('sales',root.lang,e=>show(more,e.currentTarget));
 const theme=button('',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme?.(next);try{localStorage.setItem('theme',next)}catch{}theme.replaceChildren(icon(next==='dark'?'sun':'moon'));theme.setAttribute('aria-label',themeLabel(next));},'mk-reg-secondary mk-reg-icon',document.documentElement.dataset.theme==='dark'?'sun':'moon');
 const themeLabel=mode=>mode==='dark'?t('عرض النمط الفاتح','Light theme'):t('عرض النمط الداكن','Dark theme');theme.setAttribute('aria-label',themeLabel(document.documentElement.dataset.theme));
 const brand=h('div',{class:'mk-reg-brand'},h('span',{class:'mk-reg-mark'},mikyalMark()),h('div',{},h('strong',{},t('مكيال','Mikyal')),h('small',{},biz?.name)));
 const header=h('header',{class:'mk-reg-header'},brand,theme);
 const from=h('input',{type:'date',required:true,value:state.from}),to=h('input',{type:'date',required:true,value:state.to});
 const error=h('p',{class:'mk-reg-note',role:'alert'}),dateSheet=registerDialog(h('dialog',{class:'mk-register-dialog mk-reg-board-sheet','aria-label':t('فترة السجل','Invoice period')},
  h('div',{class:'mk-register-dialog-head'},h('h2',{},t('فترة السجل','Invoice period')),button(t('إغلاق','Close'),()=>dateSheet.close())),
  h('div',{class:'mk-reg-fields'},h('label',{},t('من','From'),from),h('label',{},t('إلى','To'),to)),error,
  button(t('تطبيق','Apply'),()=>{if(!dateValid(from.value)||!dateValid(to.value)||from.value>to.value){error.textContent=t('حدّد بداية ونهاية صحيحة.','Enter a valid date range.');return;}state.from=from.value;state.to=to.value;state.scroll=0;restoreScroll=false;dateSheet.close();load();},'mk-reg-primary')));
 const filters=button('',e=>{from.value=state.from;to.value=state.to;error.textContent='';show(dateSheet,e.currentTarget);},'mk-reg-secondary mk-reg-icon','funnel',{'aria-label':t('الفترة','Period'),'aria-haspopup':'dialog'});
 const back=detail?anchor(h('span',{},h('strong',{},t('رجوع','Back')),' · ',t('سجل المبيعات','Sales invoices')),salesRoute(),'mk-reg-back','left'):null;
 const intro=h('div',{class:'mk-reg-intro'},back,heading,sub);
 const search=h('label',{class:'mk-reg-search'},h('span',{},t('بحث في السجل','Search invoices')),h('span',{class:'mk-reg-query-box'},icon('search'),query));
 const tools=h('div',{class:'mk-reg-tools'},search,filters);
 const info=text=>h('p',{class:'mk-reg-info'},icon('info'),text);
 const listFooter=h('div',{class:'mk-reg-list-footer'},info(t('باقي الفاتورة غير الرصيد الكلي مع العميل أو المورد.','The balance on an invoice is not the customer or supplier’s total balance.')),anchor(t('سجل هذا الجهاز','This device'),'#/sync','mk-reg-device-link','refresh-cw'));
 if(!detail)listFooter.hidden=true;
 body.append(...(detail?[]:[tools]),status,list,...(detail?[]:[listFooter]));
 const main=h('main',{class:'mk-reg-main'},intro,...(detail?[]:[tabs]),body);
 root.append(header,nav,main,panel,more,dateSheet);if(focus)heading.focus({preventScroll:true});
 function refreshTabs(){if(detail||tabs.dataset.enabled===String(mayCreate()))return;tabs.dataset.enabled=String(mayCreate());tabs.replaceChildren(...[mayCreate()?anchor(t('فاتورة جديدة','New invoice'),salesRoute('new'),''):null,h('span',{'aria-current':'page'},t('الفواتير المسجّلة','Posted invoices'))].filter(Boolean));}
 function rowsInto(target,entries,selected,meta=metadata){target.replaceChildren(...entries.map(row=>{
  const m=meta.get(row.id),curr=m?.currency_code,due=saleNumber(row.outstanding),noBalance=due===0&&curr;
  const ref=h('div',{class:'mk-reg-row-ref'},h('bdi',{dir:'ltr'},row.doc_no),' · ',h('time',{datetime:row.date},dateText(row.date)));
  const state=m?.superseded_by?h('span',{class:'mk-reg-status pending'},icon('receipt'),t('نسخة سابقة','Previous revision')):!curr||m.status!=='posted'?null:
    h('span',{class:'mk-reg-status '+(noBalance?'confirmed':'pending')},icon(noBalance?'check':'triangle-alert'),due>0?t('متبقي ','Remaining '):due<0?t('متبقي بالسالب ','Negative balance '):t('لا متبقي','No balance'),due!==0?money(due,curr,{code:false}):null);
  return h('a',{href:salesRoute('detail/'+row.id),class:'mk-reg-row'+(row.id===selected?' selected':''),'aria-current':row.id===selected?'page':null,onclick:()=>{if(!detail)stateForScroll();}},
   h('span',{class:'mk-reg-row-icon'},icon('receipt')),h('div',{class:'mk-reg-row-label'},h('strong',{},row.party||t('زبون نقدي','Walk-in customer')),ref),h('div',{class:'mk-reg-row-figure'},money(row.total,curr),state));
 }));}
 function stateForScroll(){state.scroll=window.scrollY;}
 function drawList(){
  if(detail||!body.dataset.loaded)return;
  const term=norm(state.q.trim());const found=options.filter(r=>!term||norm(r.doc_no).includes(term)||norm(r.party||'').includes(term));
  rowsInto(list,found,null);
  if(!found.length)list.append(h('p',{class:'mk-reg-empty'},term?t('ما في فواتير مطابقة ضمن النتائج المحمّلة.','No matches in the loaded results.'):t('ما في فواتير مسجّلة بهاي الفترة.','No posted invoices in this period.')));
  listFooter.hidden=false;
 }
 function ledger(rows){return h('dl',{class:'mk-reg-ledger'},rows.map(([key,value])=>h('div',{},h('dt',{},key),h('dd',{},value))));}
 function showDetail(inv,meta,req){
  const currency=meta?.currency_code,current=meta?.status==='posted'&&meta.superseded_by===null;
  sub.textContent=!meta?t('ما قدرنا نثبت حالة الفاتورة وعملتها.','Could not verify invoice status or currency.'):meta.superseded_by?t('نسخة سابقة · للقراءة فقط.','Previous revision, read only.'):current?t('فاتورة مسجّلة في مكيال','Posted in Mikyal'):t('هذه النسخة غير مسجّلة.','This record is not posted.');
  const section=(title,el)=>h('section',{class:'mk-reg-section'},h('h2',{},title),el),value=n=>money(n,currency);
  const outputStatus=h('p',{class:'mk-reg-note',role:'status'}),drawerStatus=h('p',{class:'mk-reg-note',role:'status'}),controls=h('div',{class:'mk-reg-actions'}),choice=h('div',{class:'mk-reg-sheet-links'});
  const drawer=registerDialog(h('dialog',{class:'mk-register-dialog mk-reg-board-sheet mk-reg-detail-actions','aria-label':t('إجراءات الفاتورة','Invoice actions')},h('div',{class:'mk-register-dialog-head'},h('h2',{},t('إجراءات الفاتورة','Invoice actions')),button(t('إغلاق','Close'),()=>drawer.close())),choice,drawerStatus));
  drawer.addEventListener('close',()=>{if(req.signal.aborted||!list.contains(drawer))drawer.remove();},{signal});
  const output=async e=>{
   const btn=e.currentTarget;btn.disabled=true;drawerStatus.textContent='';outputStatus.textContent='';
   try{
    const {openVerifiedSaleCopy,copyErrorText}=await import('./mikyal-copy.js');
    if(req.signal.aborted||!btn.isConnected)return;
    drawer.close();
    try{await openVerifiedSaleCopy({business,id:inv.id,host:root,lang:root.lang,read,signal:AbortSignal.any([signal,req.signal])});}
    catch(err){if(btn.isConnected)outputStatus.textContent=copyErrorText(err,root.lang);}
   }catch{if(btn.isConnected)outputStatus.textContent=t('تعذّر فتح نسخة الفاتورة.','Could not open the invoice copy.');}
   finally{btn.disabled=false;}
  };
  choice.append(...[current?button(t('نسخة الفاتورة','Invoice copy'),output,'mk-reg-secondary','receipt'):h('p',{class:'mk-reg-note'},t('النسخة الرسمية تحتاج فاتورة مسجّلة وحالية.','An official copy needs a verified current posted invoice.')),
    current&&permissions().includes('cashier.sales_actions')?anchor(t('تعديل، مرتجع أو عكس','Edit, return or reverse'),'#/invoices/current/sale/'+encodeURIComponent(inv.id),'mk-reg-secondary','undo-2'):null,
    meta?.superseded_by?anchor(t('افتح النسخة التالية','Open next revision'),salesRoute('detail/'+meta.superseded_by),'mk-reg-secondary','receipt'):null,
    anchor(t('فتح كاشف الفواتير','Open invoice finder'),'#/invoices','mk-reg-secondary','search')].filter(Boolean));
  const acts=button(t('إجراءات','Actions'),e=>show(drawer,e.currentTarget),'mk-reg-secondary','chevron-down',{'aria-haspopup':'dialog'});
  detailChoice=null;detailRenderActions=()=>{
   const url=detailChoice&&mayReceipt()&&navigator.onLine?saleReceiptPath(detailChoice):'';
   if(controls.dataset.payUrl===url)return;
   controls.dataset.payUrl=url;
   controls.replaceChildren(...[url?h('a',{class:'mk-reg-primary',href:url,'aria-describedby':'mk-reg-pay-preview'},icon('wallet'),t('تسجيل دفعة','Record payment')):null,acts,url?h('span',{class:'mk-reg-preview-tag',id:'mk-reg-pay-preview'},t('معاينة فقط','Preview only')):null].filter(Boolean));
  };detailRenderActions();
  list.replaceChildren(h('div',{class:'mk-reg-totals'},h('div',{},h('span',{},t('إجمالي الفاتورة','Invoice total')),value(inv.total)),h('div',{},h('span',{},t('المتبقي على الفاتورة','Remaining balance')),value(inv.outstanding))),
   section(t('بيانات المستند','Document details'),ledger([[t('الجهة','Customer'),inv.party||t('زبون نقدي','Walk-in customer')],[t('رقم الفاتورة','Invoice number'),h('bdi',{dir:'ltr'},inv.doc_no)],[t('تاريخ الفاتورة','Invoice date'),h('time',{datetime:inv.date},dateText(inv.date))]])),
   section(t('بنود الفاتورة','Items'),h('ul',{class:'mk-reg-items',role:'list'},inv.items.map(row=>h('li',{},h('div',{},h('strong',{},row.name),h('small',{},h('bdi',{dir:'ltr'},qty.format(saleNumber(row.qty))),` ${row.unit} · `,value(row.price),t(' للوحدة',' per unit'),saleNumber(row.discount)>0?[' · ',t('خصم ','Discount '),value(row.discount)]:null)),value(row.total))))),
   info(t('الباقي ممكن يقل بسبب مرتجع أو تعديل بالحساب، مش بس بسبب دفعة.','A return or adjustment can reduce the balance, as well as a payment.')),
   controls,h('details',{class:'mk-reg-extra'},h('summary',{},t('معلومات إضافية','More invoice information')),ledger([[t('المبلغ المدفوع','Posted payments'),value(inv.paid)],...(typeof inv.notes==='string'&&inv.notes.trim()?[[t('ملاحظة','Note'),inv.notes]]:[])])),outputStatus,drawer);
  return mayReceipt()?verifiedSaleReceipt(inv,meta,inv.party_id,biz?.currency):null;
 }
 const opt=req=>({signal:AbortSignal.any([signal,req.signal,AbortSignal.timeout(12000)])});
 const request=(name,args,req)=>read(name,{p_business:business,...args},opt(req));
 const range=()=>({p_kind:'sale',p_from:state.from,p_to:state.to,p_limit:limit});
 const docs=async req=>saleRegisterRows(await request('list_documents',range(),req),state.from,state.to);
 const metaFor=async(rows,req)=>rows.length?saleMetadata(selectRows,business,rows,opt(req)).catch(()=>new Map()):new Map();
 async function load(){
  const token=++epoch;action?.abort();const req=action=new AbortController();
  if(activeDialog?.classList.contains('mk-reg-detail-actions'))activeDialog.close();
  delete body.dataset.loaded;list.replaceChildren();panel.replaceChildren();listFooter.hidden=true;options=[];metadata=new Map();detailChoice=null;detailRenderActions=null;
  const live=()=>!signal.aborted&&!req.signal.aborted&&token===epoch;
  if(!mayRead()){status.textContent=t('ما عندك صلاحية تشوف الفاتورة أو السجل.','You do not have permission to view this invoice or list.');return;}
  if(!navigator.onLine){status.textContent=t('اتصل بالإنترنت لعرض الفواتير المسجّلة. الشغل المحلي موجود في سجل هذا الجهاز.','Connect to view posted invoices. Local work is in This device.');if(!detail)listFooter.hidden=false;return;}
  if(detail&&!saleId(detail)){status.textContent=t('رابط الفاتورة غير صحيح. ارجع للسجل.','This invoice link is invalid. Return to the list.');return;}
  status.replaceChildren(h('span',{class:'mk-wireframe-status'},t('جارٍ التحميل…','Loading…')),loadingSkeleton(detail?'detail':'list'));
  try{
   if(detail){
    const inv=saleDetail(await request('get_invoice',{p_kind:'sale',p_id:detail},req),detail);
    const m=(await metaFor([inv],req)).get(inv.id);if(!live())return;
    const expected=showDetail(inv,m,req);status.textContent='';
    if(expected){
     request('open_invoices',{p_party:expected.party,p_ledger:'customer'},req).then(result=>{if(live()&&saleReceiptOpen(result,expected)&&mayReceipt()){detailChoice=expected;detailRenderActions?.();}}).catch(()=>{});
    }
    const desktop=matchMedia('(min-width:1000px)');let requested=false;
    const neighbors=()=>{
     if(!desktop.matches||requested||!live())return;requested=true;
     const sibling=h('div',{class:'mk-reg-list'});
     panel.replaceChildren(h('h2',{},t('فواتير البيع','Sales invoices')),sibling,anchor(t('عرض القائمة','View list'),salesRoute(),'mk-reg-secondary mk-reg-view-list'));
     docs(req).then(async result=>{
      const n=await metaFor(result,req);if(!live())return;
      if(m)n.set(inv.id,m);
      if(!result.some(row=>row.id===inv.id))result=[inv,...result];
      rowsInto(sibling,result,detail,n);
     }).catch(()=>{if(live())sibling.replaceChildren(h('p',{class:'mk-reg-note'},t('القائمة غير متاحة. تفاصيل الفاتورة ظاهرة.','The list is unavailable; invoice details are shown.')));});
    };desktop.addEventListener('change',neighbors,{signal:req.signal});neighbors();
   }else{
    const data=await docs(req),meta=await metaFor(data,req);if(!live())return;options=data;metadata=meta;
    body.dataset.loaded='true';
    status.replaceChildren(...[t(`${dateText(state.from)} إلى ${dateText(state.to)} · ضمن النتائج المحمّلة.`,`${dateText(state.from)} to ${dateText(state.to)} · searches loaded results.`),meta.size<data.length?h('small',{},t(' ما قدرنا نثبت عملة أو حالة بعض الفواتير.',' Could not verify currency or status for some invoices.')):null].filter(Boolean));
    drawList();if(restoreScroll&&state.scroll){const y=state.scroll;requestAnimationFrame(()=>{if(live())window.scrollTo(0,y);});}restoreScroll=false;
   }
  }catch(e){if(!live())return;const denied=e?.status===403||e?.code==='42501';status.textContent=denied?t('ما عندك صلاحية تشوف الفاتورة أو السجل.','You do not have permission to view this invoice or list.'):t('تعذّر تحميل البيانات. تأكد من الاتصال وحاول مرة ثانية.','Could not load. Check your connection and try again.');if(!denied)list.append(button(t('حاول مرة ثانية','Try again'),load));if(!detail)listFooter.hidden=false;}
 }
 window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});window.addEventListener('syncstate',()=>{refreshTabs();detailRenderActions?.();const can=mayRead();if(can!==priorReadAccess){priorReadAccess=can;load();}},{signal});refreshTabs();load();
 return {dispose(){if(!detail&&body.dataset.loaded)stateForScroll();if(activeDialog?.open)activeDialog.close();lifecycle.abort();action?.abort();root.remove();document.documentElement.dir=prior.dir;document.documentElement.lang=prior.lang;document.title=prior.title;if(prior.live!==null)container.setAttribute('aria-live',prior.live);}};
}
