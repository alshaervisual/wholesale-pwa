import {needsMarginReview,marginReviewControls} from './mikyal-margin-review.js';
import {currentLanguage,mkText} from './mikyal-more.js';
import {h, loadingSkeleton} from './util.js';
import {iconEl as icon} from './icons.js';
import {reportFrame} from './mikyal-reports-board.js';
import {validPartyAccountId as goodId} from './mikyal-party-accounts.js';
import {amt,bdi,action,note,inset,val,link,findPath,invoicePath,numValid,stringOk} from './mikyal-invoice-finder.js';
import {readCorrectionInvoice} from './mikyal-correction-data.js';
const paths={history:'',local:'/local',server:'/server',audit:'/audit',personal:'/personal',team:'/team',revisions:'/revisions'};
const url=(v='history')=>'#/sync'+paths[v];
const revisionPath=(kind,id)=>url('revisions')+'/'+kind+'/'+encodeURIComponent(id);
const english = {
 'إيقاف مزامنة جهاز': 'Device sync disabled',
 'قبض من عميل': 'Customer receipt',
 'مرتجع مبيعات': 'Sales return',
 'إلغاء طلب تعديل بخصم': 'Edit discount request cancelled',
 "سجلات العمليات": "Operation logs",
 "اعرف وين تسجّلت العملية قبل ما تقرأ حالتها.": "Check where each operation was recorded and what its status means.",
 "إرسال هذا الجهاز": "This device's outbox",
 "المنشأة المختارة · عمليات هذا الجهاز فقط.": "Selected business · operations on this device only.",
 "وصل لمكيال": "Received by Mikyal",
 "آخر 100 عملية واردة للمنشأة · كل الأجهزة.": "Last 100 received operations for this business · all devices.",
 "سجل التدقيق": "Audit log",
 "الأحداث الحساسة المسموح بقراءتها · الأحدث أولاً.": "Sensitive events you have permission to see · newest first.",
 "تاريخ الفاتورة": "Invoice revisions",
 "قراءة النسخ المتعاقبة فقط.": "Read-only history of invoice revisions.",
 "فاتورة بيع": "Sales invoice",
 "فاتورة شراء": "Purchase invoice",
 "تعديل فاتورة بيع": "Sales invoice edit",
 "تعديل فاتورة شراء": "Purchase invoice edit",
 "تعديل جرد": "Stock count adjustment",
 "اعتماد جرد": "Stock count approval",
 "تالف": "Damaged stock",
 "مرتجع بيع": "Sales return",
 "مرتجع شراء": "Purchase return",
 "دفعة": "Payment",
 "مصروف": "Expense",
 "نقل بين صناديق": "Cash account transfer",
 "تحديث بيانات": "Record update",
 "إضافة باركود": "Barcode added",
 "فواتير البيع": "Sales invoices",
 "فواتير الشراء": "Purchase invoices",
 "الجرد": "Stock counts",
 "مسودات الجرد": "Stock count drafts",
 "التالف": "Damaged stock",
 "الدفعات": "Payments",
 "نقل الصناديق": "Cash account transfers",
 "المصروفات": "Expenses",
 "المزامنة": "Sync",
 "عمليات أخرى": "Other operations",
 "اختيار دفعة من المخزون يدوياً": "Manual stock batch selection",
 "إيقاف مستخدم": "User deactivated",
 "إضافة مستخدم": "User added",
 "تفعيل توقيع المحل": "Store signature enabled",
 "إيقاف توقيع المحل": "Store signature disabled",
 "استيراد بيانات": "Data import",
 "عكس مستند": "Document reversal",
 "عكس فاتورة بيع": "Sales invoice reversal",
 "تسوية بيع غير مفصّل": "Unitemized sale settled",
 "بانتظار الإرسال": "Waiting to send",
 "قيد الإرسال": "Sending",
 "سجّلها مكيال": "Recorded by Mikyal",
 "مرفوضة": "Rejected",
 "راجع التعارض": "Review conflict",
 "ملغاة محلياً": "Discarded on this device",
 "وصلت، لم تُسجّل": "Received, not recorded",
 "مقبولة للإجراء": "Accepted for processing",
 "تعارض": "Conflict",
 "الفاتورة تغيّرت قبل التسجيل.": "The invoice changed before posting.",
 "رصيد الصنف ما بكفّي للعملية.": "There is not enough stock for this operation.",
 "توزيع الدفعة صار أكبر من المتبقي.": "The payment allocation exceeds the remaining balance.",
 "رصيد الصنف تغيّر قبل التسجيل، فما تسجّل العدّ.": "The stock balance changed before posting, so the count was not recorded.",
 "على الفاتورة مرتجع مسجّل.": "The invoice already has a recorded return.",
 "طلع جزء من بضاعة فاتورة الشراء من المخزون.": "Some items on this purchase invoice have already left inventory."
};
const labels={history:['سجلات العمليات','اعرف وين تسجّلت العملية قبل ما تقرأ حالتها.'],local:['إرسال هذا الجهاز','المنشأة المختارة · عمليات هذا الجهاز فقط.'],server:['وصل لمكيال','آخر 100 عملية واردة للمنشأة · كل الأجهزة.'],audit:['سجل التدقيق','الأحداث الحساسة المسموح بقراءتها · الأحدث أولاً.'],revisions:['تاريخ الفاتورة','قراءة النسخ المتعاقبة فقط.']};
const localTypes={sale:'فاتورة بيع',purchase:'فاتورة شراء',sale_edit:'تعديل فاتورة بيع',purchase_edit:'تعديل فاتورة شراء',stock_count:'تعديل جرد',stock_count_approve:'اعتماد جرد',damage:'تالف',sales_return:'مرتجع بيع',purchase_return:'مرتجع شراء',payment:'دفعة',expense:'مصروف',cash_transfer:'نقل بين صناديق',upsert:'تحديث بيانات',barcode_add:'إضافة باركود'};
const tables={sales_invoices:'فواتير البيع',purchase_invoices:'فواتير الشراء',stock_counts:'الجرد',stock_count_drafts:'مسودات الجرد',damage_events:'التالف',payments:'الدفعات',cash_transfers:'نقل الصناديق',expenses:'المصروفات',sync_operations:'المزامنة',operations:'عمليات أخرى'};
const actions={cashier_receipt:'قبض من عميل',cashier_return:'مرتجع مبيعات',cashier_edit_margin_cancelled:'إلغاء طلب تعديل بخصم',revoke_device:'إيقاف مزامنة جهاز',edit_sale:'تعديل فاتورة بيع',edit_purchase:'تعديل فاتورة شراء',manual_batch_override:'اختيار دفعة من المخزون يدوياً',override_batch:'اختيار دفعة من المخزون يدوياً',deactivate_member:'إيقاف مستخدم',add_member:'إضافة مستخدم',sale_signature_activate:'تفعيل توقيع المحل',sale_signature_disable:'إيقاف توقيع المحل',import_opening_data:'استيراد بيانات',reverse_document:'عكس مستند',reverse_sale:'عكس فاتورة بيع',settle_unitemized_sale:'تسوية بيع غير مفصّل'};
const localStatus={pending:['بانتظار الإرسال','info'],sending:['قيد الإرسال','info'],processed:['سجّلها مكيال','ok'],rejected:['مرفوضة','warn'],conflict:['راجع التعارض','warn'],discarded:['ملغاة محلياً','neutral']};
const serverStatus={queued:['وصلت، لم تُسجّل','info'],accepted:['مقبولة للإجراء','info'],processed:['سجّلها مكيال','ok'],rejected:['مرفوضة','warn'],conflict:['تعارض','warn']};
const reasons={EDIT_CONFLICT:'الفاتورة تغيّرت قبل التسجيل.',INSUFFICIENT_STOCK:'رصيد الصنف ما بكفّي للعملية.',OVER_ALLOCATION:'توزيع الدفعة صار أكبر من المتبقي.',STOCK_COUNT_STALE:'رصيد الصنف تغيّر قبل التسجيل، فما تسجّل العدّ.',HAS_RETURNS:'على الفاتورة مرتجع مسجّل.',PURCHASE_CONSUMED:'طلع جزء من بضاعة فاتورة الشراء من المخزون.'};
const knownLabel=(table,key)=>Object.hasOwn(table,key)?table[key]:key;
export const logCopy=(group,key,language)=>{
  const table={type:localTypes,table:tables,action:actions,code:reasons}[group];
  const ar=knownLabel(table,key);
  return mkText(ar,Object.hasOwn(english,ar)?english[ar]:ar,language);
};
const presentTime=str=>typeof str==='string'&&Number.isFinite(Date.parse(str));
const time=(str,d,lang)=>new Intl.DateTimeFormat(lang==='en'?'en-GB':'ar-PS',{...(d?{dateStyle:'medium'}:{}),timeStyle:'short',numberingSystem:'latn'}).format(new Date(str));
const list=(...rows)=>h('div',{class:'mp-archive-list'},rows);
const empty=(text,btn)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},text),btn);
const card=(title,sub,ic,status,href,act)=>h(href?'a':act?'button':'div',{type:act?'button':null,onclick:act,href,class:'mp-archive-row mp-inv-report-row mp-log-row'},h('span',{class:'mp-bill-mark'},icon(ic)),h('span',{class:'mp-bill-who'},h('strong',{},title),sub?h('small',{},sub):null),status?h('span',{class:'mp-bill-state '+status[1],'data-quiet-status':status[1]==='ok'},status[1]==='ok'?null:icon(status[1]==='warn'?'triangle-alert':'info'),status[0]):href||act?icon('chevron-left'):null);
export function localLogRows(rows,scope){
  if(!Array.isArray(rows))throw Error('LOCAL_LOG_UNVERIFIED');
  const selected=rows.filter(r=>r.business_id===scope.business&&r.actor_id===scope.actor&&r.device_id===scope.device);if(!selected.every(x=>presentTime(x.created_at)&&stringOk(x.type)&&goodId(x.op_id)&&Object.hasOwn(localStatus,x.status)))throw Error('LOCAL_ROW_UNVERIFIED');
  return {rows:selected,hasOlder:rows.some(x=>x.business_id===scope.business&&(!x.actor_id||!x.device_id))};
}
export function serverLogRows(rows){
  if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!x||!presentTime(x.received_at)||!stringOk(x.type)||!Object.hasOwn(serverStatus,x.status)))throw Error('SERVER_LOG_UNVERIFIED');return rows;
}
export function mountOperationLogs({onLanguage,ctx,business,actor,device,deviceBlocked=()=>false,mode,kind,id,active,mayAudit,mayServer,mayTeam,mayInvoice,read,select,local,retry,applyTheme}){
  const language=currentLanguage(),T=(ar,en)=>mkText(ar,en,language),L=ar=>T(ar,english[ar]??ar),status=pair=>[L(pair[0]),pair[1]];
  const personal=mode==='personal',team=mode==='team',activity=personal||team;
  const activityTitle=team?T('نشاط فريق المحل','Shop team activity'):T('سجل نشاطي','My activity');
  const sourceNote=T('وقت مكيال من الخادم. وقت الجهاز ممكن يختلف. العمليات اللي كانت بلا جهاز مؤكد بتظهر بهالشكل.','Mikyal time comes from the server. Device time can differ. Activity without a verified device is marked.');
  const pageSize=35;
  let activityRows=[],activityZone;
  function exactTime(value,zone){
    if(!presentTime(value))throw Error('ACTIVITY_TIME');
    const rendered=new Intl.DateTimeFormat(language==='en'?'en-GB':'ar-PS',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short',timeZone:zone,numberingSystem:'latn'}).format(new Date(value));
    return h('time',{datetime:value,title:value,dir:'auto'},rendered);
  }
  function validateActivity(data){
    const {timezone,events}=data??{};
    if(typeof timezone!=='string'||!Array.isArray(events)||events.length>pageSize+1||events.some(x=>!x||!['sync','audit'].includes(x.source)||!stringOk(x.key)||!stringOk(x.action)||typeof x.registered_device!=='boolean'||!presentTime(x.server_time)||(x.device_time!=null&&!presentTime(x.device_time))))throw Error('ACTIVITY_SCOPE_UNVERIFIED');
    return {timezone,events};
  }
  const {frame,header,body,more}=reportFrame({ctx,business,applyTheme,language,onLanguage,modifier:'mk-operation-logs'});
  const lifetime=new AbortController(),signal=lifetime.signal;let request;const here=r=>active()&&!signal.aborted&&(!r||r===request&&!r.signal.aborted);
  const area=h('div',{class:'mp-report-content mp-logs-content'}),caption=h('p',{class:'muted'}),head=h('h1',{},activity?activityTitle:L(labels[mode][0]));
  const prev=()=>h('a',{class:'mp-text-btn mp-sp-back mp-correction-link',href:mode==='history'?'#/dashboard':url()},icon('left'),T("رجوع ","Back "),h('span',{},' · '+(mode==='history'?T("الرئيسية","Home"):T("السجلات","Logs"))));
  header.append(prev(),head,caption);caption.textContent=activity?sourceNote:L(labels[mode][1]);
  const sections=[['history',T("نظرة عامة","Overview")],['personal',T('نشاطي','My activity')],...(mayTeam()?[['team',T('الفريق','Team')]]:[]),['local',T("هذا الجهاز","This device")],...(mayServer()?[['server',T("الخادم","Server")]]:[]),...(mayAudit()?[['audit',T("التدقيق","Audit")]]:[])];
  if(mode!=='revisions')body.append(h('nav',{class:'mp-tabs mp-profile-tabs mp-log-tabs','aria-label':T("مصادر السجل","Log sources")},sections.map(([key,label])=>h('a',{href:url(key),'aria-current':mode===key?'page':null},label))));body.append(area);
  const detail=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period',dir:frame.dir,'aria-labelledby':'mp-log-dialog-title'});frame.append(detail);
  const reasonText=x=>(Object.hasOwn(reasons,x.error_code)?L(reasons[x.error_code]):'')||(stringOk(x.error)?x.error:T("ما وصل سبب مفصّل لهالعملية.","No detailed reason was provided."));
  function showReason(x){
    detail.replaceChildren(h('header',{},h('h2',{id:'mp-log-dialog-title'},T('مراجعة عملية محلية','Review a local operation')),action(T('إغلاق','Close'),()=>detail.close(),'x')),
      needsMarginReview(x)?marginReviewControls({op:x,lang:()=>language,read,business:business.id,active:()=>here()&&detail.open,retry:async op=>{
        const latest=(await local()).find(row=>row.op_id===op.op_id&&needsMarginReview(row));if(!latest||!here()||!detail.open)throw Error('OPERATION_CHANGED');
        if(!await retry?.(latest))throw Error('OPERATION_CHANGED');detail.close();
      }}):h('p',{},reasonText(x)),note(T('قراءة السبب ما بتعيد إرسال العملية.','Viewing the reason does not send the operation again.')));
    detail.showModal();
  }
  const dashboard=()=>area.replaceChildren(list(card(T('سجل نشاطي','My activity'),T('نشاطك المؤكد في المحل، من كل أجهزتك','Your confirmed shop activity from all your devices'),'check',null,url('personal')),mayTeam()?card(T('نشاط فريق المحل','Shop team activity'),T('الأحداث المؤكدة بحسابات المحل','Confirmed events from this shop’s accounts'),'file-text',null,url('team')):null,card(T("هذا الجهاز","This device"),T("عمليات هذا الجهاز للمنشأة المختارة","Operations on this device for the selected business"),'package',null,url('local')),mayServer()?card(T("وصل لمكيال","Received by Mikyal"),T("آخر العمليات الواردة من الأجهزة","Latest operations received from devices"),'file-text',null,url('server')):null,mayAudit()?card(T("سجل التدقيق","Audit log"),T("التعديلات والأحداث المسموح بقراءتها","Changes and events you have permission to see"),'check',null,url('audit')):null,mayInvoice('sale')||mayInvoice('purchase')?card(T("تاريخ نسخة الفاتورة","Invoice revision history"),T("قراءة النسخ المتعاقبة فقط","Read-only revision history"),'receipt',null,url('revisions')):null),note(T("وصول العملية مش معناه إنها تسجّلت. مجموع الحسابات بتلاقيه بالتقارير.","A received operation may not have been recorded yet. See Reports for account totals.")));
  function picker(){area.replaceChildren(list(mayInvoice('sale')?card(T("اختَر فاتورة بيع","Choose a sales invoice"),T("افتح الفاتورة وبعدين سجل التعديلات","Open the invoice, then view its revision history"),'receipt',null,findPath('sale')):null,mayInvoice('purchase')?card(T("اختَر فاتورة شراء","Choose a purchase invoice"),T("افتح الفاتورة وبعدين سجل التعديلات","Open the invoice, then view its revision history"),'receipt',null,findPath('purchase')):null),note(T("ما في فاتورة محددة للعرض. اختَر الفاتورة من سجلها أولاً.","No invoice selected. Choose one in the invoice register first.")));}
  async function load(append=false){
    append=append===true;
    if(!here())return;if(mode==='history'){dashboard();return;}if(mode==='revisions'&&!id){picker();return;}
    if(team&&!mayTeam()||mode==='server'&&!mayServer()||mode==='audit'&&!mayAudit()||mode==='revisions'&&!mayInvoice(kind)){area.replaceChildren(note(T("حسابك ما معه صلاحية قراءة هالسجل.","Your account cannot read this log."),'warn'));return;}
    request?.abort();const r=new AbortController();request=r;area.replaceChildren(h('p',{class:'mk-wireframe-status',role:'status'},T("جارٍ قراءة السجل…","Loading the log…")),loadingSkeleton('table'));const o={signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(13000)])};
    if(mode!=='local'&&!navigator.onLine){area.replaceChildren(empty(T("السجل المؤكد يحتاج إنترنت.","Connect to the internet to read the confirmed log."),action(T("أعد التحميل","Try again"),load)));return;}
    try{
      if(activity){
        const previous=append?activityRows.at(-1):null;
        const payload={p_business:business.id,p_team:team,p_limit:pageSize,...(previous?{p_after_time:previous.server_time,p_after_key:previous.key}:{})};
        const data=validateActivity(await read('list_personal_activity_v1',payload,o));
        if(!here(r)||team&&!mayTeam())return;
        activityZone=data.timezone;
        activityRows=[...(append?activityRows:[]),...data.events.slice(0,pageSize)];
        const rows=activityRows.map(x=>{
          const label=(localTypes[x.action]||actions[x.action])?L(localTypes[x.action]||actions[x.action]):T('حدث مسجّل','Recorded event')+' · '+x.action;
          const who=team?(x.person||T('اسم الحساب غير محفوظ','Account name unavailable')):T('حسابي','My account');
          const device=x.device||(x.registered_device?T('جهاز مسجل بلا اسم','Unnamed registered device'):T('الجهاز غير موثّق','Device not verified'));
          const badge=x.source==='sync'&&Object.hasOwn(serverStatus,x.status)?status(serverStatus[x.status]):null;
          const when=[who,' · ',device,h('br'),T('وقت مكيال: ','Mikyal time: '),exactTime(x.server_time,activityZone),x.device_time?[h('br'),T('وقت الجهاز المبلّغ: ','Reported device time: '),exactTime(x.device_time,activityZone)]:null];
          return card(label,when,'file-text',badge);
        });
        area.replaceChildren(...[rows.length?list(rows):empty(T('ما في نشاط مؤكد لعرضه.','No confirmed activity to show.')),data.events.length>pageSize?action(T('اعرض نشاط أقدم','Show older activity'),()=>load(true)):null,note(T('السجل يعرض الأحداث اللي وصلتنا. العمل المحفوظ فقط على هالجهاز تلاقيه بتبويب هذا الجهاز.','This log shows received events. Work saved only on this device is in the This device tab.'))].filter(Boolean));
      }else if(mode==='local'){
        if(!device())throw Error('DEVICE_SCOPE_UNAVAILABLE');const {rows,hasOlder}=localLogRows(await local(),{business:business.id,actor,device:device()});if(!here(r))return;
        const relevant=rows.filter(x=>x.status!=='discarded'),pending=relevant.filter(x=>['pending','sending'].includes(x.status)).length,failed=relevant.filter(x=>['rejected','conflict'].includes(x.status));
        area.replaceChildren(...[deviceBlocked()?note(T('مزامنة هالجهاز موقوفة. العمليات المحفوظة عليه ما انمسحت.','Sync is disabled for this device. Saved work was not erased.'),'warn'):null,h('dl',{class:'mp-metrics'},val(T("تنتظر الإرسال","Waiting to send"),bdi(String(pending))),val(T("تحتاج مراجعة","Need review"),bdi(String(failed.length)))),relevant.length?list(relevant.map(x=>card(L(localTypes[x.type])||T("عملية ","Operation: ")+x.type,[time(x.created_at,false,language),' · ',x.status==='pending'?T("حفظ محلي","Saved on this device"):L(localStatus[x.status][0])],'receipt',status(localStatus[x.status]),null,failed.includes(x)?()=>showReason(x):null))):empty(T("ما في عمليات مؤكدة النسبة لهالحساب وهذا الجهاز.","No operations could be verified for this account and device.")),failed.length?inset(T("معاينة المراجعة","Review issues"),action(failed.length===1?T('عرض سبب الرفض','View rejection reason'):T('عرض سبب آخر عملية تحتاج مراجعة','View the latest issue'),()=>showReason(failed[0]),'info')):null,hasOlder?note(T("في سجلات أقدم بلا هوية الجهاز والحساب؛ ما حسبناها ضمن القائمة الجديدة.","Older records without a known device and account are not included.")):null,link(T("السجل القديم وإجراءات المزامنة","Classic log and sync actions"),'#/sync/classic','refresh-cw'),note(T("عرض السجل ما بيعيد الإرسال. افحص سبب الرفض قبل أي إعادة محاولة.","Viewing the log does not resend anything. Check why an operation was rejected before retrying."))].filter(Boolean));
      }else if(mode==='server'){
        const rows=serverLogRows(await read('list_sync_log',{p_business:business.id,p_limit:100},o));if(!here(r)||!mayServer())return;
        area.replaceChildren(rows.length?list(rows.map(x=>card(L(tables[x.type])||T("عملية ","Operation: ")+x.type,[time(x.received_at,true,language),x.device?' · '+x.device:null,x.reason?' · '+x.reason:null],'receipt',status(serverStatus[x.status])))):empty(T("ما في عمليات واردة ضمن السجل.","No received operations in this log.")),note(T("العملية المرفوضة ما تسجّلت. هاي القائمة للي بيدير المستخدمين.","Rejected operations were not recorded. This list is for people who manage users.")));
      }else if(mode==='audit'){
        const p=new URLSearchParams({select:'id,business_id,action,entity_table,entity_id,reason,occurred_at',business_id:'eq.'+business.id,order:'occurred_at.desc,id.desc',limit:'100'});
        const rows=await select('audit_logs',p.toString(),o);if(!here(r)||!mayAudit())return;if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!x||x.business_id!==business.id||!presentTime(x.occurred_at)||!stringOk(x.action)||!stringOk(x.entity_table)))throw Error('AUDIT_SCOPE_UNVERIFIED');
        area.replaceChildren(rows.length?list(rows.map(x=>{const kind=x.action==='edit_sale'&&x.entity_table==='sales_invoices'?'sale':x.action==='edit_purchase'&&x.entity_table==='purchase_invoices'?'purchase':null;const href=kind&&mayInvoice(kind)&&goodId(x.entity_id)?revisionPath(kind,x.entity_id):null;return card(L(actions[x.action])||T("حدث ","Event: ")+x.action,[time(x.occurred_at,true,language),x.reason?' · '+x.reason:null],kind?'receipt':'file-text',null,href);})):empty(T("ما في أحداث تدقيق متاحة.","No audit events available.")),note(T("أحدث 100 حدث. السجل مش كل الحركات ولا تاريخ أسعار الأصناف.","Latest 100 audit events. This is not a full transaction or product price history.")));
      }else if(mode==='revisions'){
        if(!goodId(id))throw Error('REVISION_ID_INVALID');
        const curr=await readCorrectionInvoice({read,select,business:business.id,kind,id,opts:o});if(!here(r)||!mayInvoice(kind))return;
        caption.replaceChildren(kind==='sale'?T("بيع · ","Sale · "):T("شراء · ","Purchase · "),bdi(curr.doc_no),T(" · السجل ما بيغيّر الفاتورة."," · Reading this log does not change the invoice."));
        const q=new URLSearchParams({select:'business_id,doc_kind,doc_no,revision_no,original_invoice_id,replacement_invoice_id,edited_at,reason,old_total:diff->>old_total,new_total:diff->>new_total',business_id:'eq.'+business.id,doc_kind:'eq.'+kind,replacement_invoice_id:'eq.'+id,limit:'2'});
        const rows=await select('invoice_revisions',q.toString(),o);if(!here(r)||!mayInvoice(kind))return;
        if(!Array.isArray(rows)||rows.length>1)throw Error('REVISION_SCOPE');
        const x=rows[0];if(!x){if(curr.meta.supersedes)throw Error('REVISION_MISSING');area.replaceChildren(empty(T("ما في مراجعة مسجّلة لهاي النسخة.","No revision was recorded for this version.")),link(T("افتح سجل الفاتورة","Open invoice history"),invoicePath('history',kind,id),'receipt'));return;}
        if(x.business_id!==business.id||x.doc_kind!==kind||x.doc_no!==curr.doc_no.replace(/~[1-9][0-9]*$/,'')||x.replacement_invoice_id!==id||x.original_invoice_id!==curr.meta.supersedes||x.revision_no!==curr.meta.edit_revision||!presentTime(x.edited_at)||!stringOk(x.reason)||!numValid(x.old_total)||!numValid(x.new_total)||Number(x.new_total)!==Number(curr.total))throw Error('REVISION_SCOPE');const money=n=>amt(curr.meta.currency_code,n);
        area.replaceChildren(inset(T("نسخة معدّلة","Revised version"),list(card(T("المراجعة ","Revision ")+x.revision_no,[time(x.edited_at,true,language),' · ',x.reason],'receipt',[T("للقراءة فقط","Read only"),'info'])),h('dl',{class:'mp-detail-rows'},val(T("الإجمالي السابق","Previous total"),money(x.old_total)),val(T("الإجمالي بعد المراجعة","Revised total"),money(x.new_total)))),note(T("الأرقام بعد المراجعة تخص النسخة البديلة. مرجع الفاتورة المشترك ما يعني إن النسختين لازم ينحسبوا مع بعض.","Revised figures belong to the replacement invoice. The shared invoice reference does not mean both versions should be counted.")),link(T("سجل التعديلات الكامل","Full revision history"),invoicePath('history',kind,id),'receipt'));
      }
    }catch(e){if(here(r))area.replaceChildren(e?.status===403?note(T("حسابك ما معه صلاحية قراءة هالسجل.","Your account cannot read this log."),'warn'):empty(T("ما قدرنا نتحقق من السجل.","Could not verify the log."),action(T("أعد التحميل","Try again"),load)));}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});if(mode==='local')window.addEventListener('syncstate',load,{signal});
  frame.reportsBoard={dispose(){lifetime.abort();request?.abort();for(const d of [detail,more])if(d.open)d.close();}};load();return frame;
}
