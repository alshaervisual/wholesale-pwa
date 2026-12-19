import {h} from './util.js';
import {iconEl as icon} from './icons.js';
import {reportFrame} from './mikyal-reports-board.js';
import {validPartyAccountId as goodId} from './mikyal-party-accounts.js';
import {amt,bdi,action,note,inset,val,link,findPath,invoicePath,numValid,stringOk} from './mikyal-invoice-finder.js';
import {readCorrectionInvoice} from './mikyal-correction-data.js';
const paths={history:'',local:'/local',server:'/server',audit:'/audit',revisions:'/revisions'};
const url=(v='history')=>'#/sync'+paths[v];
const revisionPath=(kind,id)=>url('revisions')+'/'+kind+'/'+encodeURIComponent(id);
const labels={history:['سجلات العمليات','اعرف وين تسجّلت العملية قبل ما تقرأ حالتها.'],local:['إرسال هذا الجهاز','المنشأة المختارة · عمليات هذا الجهاز فقط.'],server:['وصل لمكيال','آخر 100 عملية واردة للمنشأة · كل الأجهزة.'],audit:['سجل التدقيق','الأحداث الحساسة المسموح بقراءتها · الأحدث أولاً.'],revisions:['تاريخ الفاتورة','قراءة النسخ المتعاقبة فقط.']};
const localTypes={sale:'فاتورة بيع',purchase:'فاتورة شراء',sale_edit:'تعديل فاتورة بيع',purchase_edit:'تعديل فاتورة شراء',stock_count:'تعديل جرد',stock_count_approve:'اعتماد جرد',damage:'تالف',sales_return:'مرتجع بيع',purchase_return:'مرتجع شراء',payment:'دفعة',expense:'مصروف',cash_transfer:'نقل بين صناديق',upsert:'تحديث بيانات',barcode_add:'إضافة باركود'};
const tables={sales_invoices:'فواتير البيع',purchase_invoices:'فواتير الشراء',stock_counts:'الجرد',stock_count_drafts:'مسودات الجرد',damage_events:'التالف',payments:'الدفعات',cash_transfers:'نقل الصناديق',expenses:'المصروفات',sync_operations:'المزامنة',operations:'عمليات أخرى'};
const actions={edit_sale:'تعديل فاتورة بيع',edit_purchase:'تعديل فاتورة شراء',manual_batch_override:'اختيار دفعة من المخزون يدوياً',override_batch:'اختيار دفعة من المخزون يدوياً',deactivate_member:'إيقاف مستخدم',add_member:'إضافة مستخدم',sale_signature_activate:'تفعيل توقيع المحل',sale_signature_disable:'إيقاف توقيع المحل',import_opening_data:'استيراد بيانات',reverse_document:'عكس مستند',reverse_sale:'عكس فاتورة بيع',settle_unitemized_sale:'تسوية بيع غير مفصّل'};
const localStatus={pending:['بانتظار الإرسال','info'],sending:['قيد الإرسال','info'],processed:['سجّلها مكيال','ok'],rejected:['مرفوضة','warn'],conflict:['راجع التعارض','warn'],discarded:['ملغاة محلياً','neutral']};
const serverStatus={queued:['وصلت، لم تُسجّل','info'],accepted:['مقبولة للإجراء','info'],processed:['سجّلها مكيال','ok'],rejected:['مرفوضة','warn'],conflict:['تعارض','warn']};
const reasons={EDIT_CONFLICT:'الفاتورة تغيّرت قبل التسجيل.',INSUFFICIENT_STOCK:'رصيد الصنف ما بكفّي للعملية.',OVER_ALLOCATION:'توزيع الدفعة صار أكبر من المتبقي.',STOCK_COUNT_STALE:'رصيد الصنف تغيّر قبل التسجيل، فما تسجّل العدّ.',HAS_RETURNS:'على الفاتورة مرتجع مسجّل.',PURCHASE_CONSUMED:'طلع جزء من بضاعة فاتورة الشراء من المخزون.'};
const presentTime=str=>typeof str==='string'&&Number.isFinite(Date.parse(str));
const time=(str,d=true)=>new Intl.DateTimeFormat('ar-PS',{...(d?{dateStyle:'medium'}:{}),timeStyle:'short',numberingSystem:'latn'}).format(new Date(str));
const list=(...rows)=>h('div',{class:'mp-archive-list'},rows);
const empty=(text,btn)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},text),btn);
const card=(title,sub,ic,status,href,act)=>h(href?'a':act?'button':'div',{type:act?'button':null,onclick:act,href,class:'mp-archive-row mp-inv-report-row mp-log-row'},h('span',{class:'mp-bill-mark'},icon(ic)),h('span',{class:'mp-bill-who'},h('strong',{},title),sub?h('small',{},sub):null),status?h('span',{class:'mp-bill-state '+status[1]},icon(status[1]==='warn'?'triangle-alert':status[1]==='ok'?'check':'info'),status[0]):href||act?icon('chevron-left'):null);
export function localLogRows(rows,scope){
  if(!Array.isArray(rows))throw Error('LOCAL_LOG_UNVERIFIED');
  const selected=rows.filter(r=>r.business_id===scope.business&&r.actor_id===scope.actor&&r.device_id===scope.device);if(!selected.every(x=>presentTime(x.created_at)&&stringOk(x.type)&&goodId(x.op_id)&&Object.hasOwn(localStatus,x.status)))throw Error('LOCAL_ROW_UNVERIFIED');
  return {rows:selected,hasOlder:rows.some(x=>x.business_id===scope.business&&(!x.actor_id||!x.device_id))};
}
export function serverLogRows(rows){
  if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!x||!presentTime(x.received_at)||!stringOk(x.type)||!Object.hasOwn(serverStatus,x.status)))throw Error('SERVER_LOG_UNVERIFIED');return rows;
}
export function mountOperationLogs({ctx,business,actor,device,mode,kind,id,active,mayAudit,mayServer,mayInvoice,read,select,local,applyTheme}){
  const {frame,header,body,more}=reportFrame({ctx,business,applyTheme,modifier:'mk-operation-logs'});
  const lifetime=new AbortController(),signal=lifetime.signal;let request;const here=r=>active()&&!signal.aborted&&(!r||r===request&&!r.signal.aborted);
  const area=h('div',{class:'mp-report-content mp-logs-content'}),caption=h('p',{class:'muted'}),head=h('h1',{},labels[mode][0]);
  const prev=()=>h('a',{class:'mp-text-btn mp-sp-back mp-correction-link',href:mode==='history'?'#/dashboard':url()},icon('left'),'رجوع ',h('span',{},' · '+(mode==='history'?'الرئيسية':'السجلات')));
  header.append(prev(),head,caption);caption.textContent=labels[mode][1];
  const sections=[['history','نظرة عامة'],['local','هذا الجهاز'],...(mayServer()?[['server','الخادم']]:[]),...(mayAudit()?[['audit','التدقيق']]:[])];
  if(mode!=='revisions')body.append(h('nav',{class:'mp-tabs mp-profile-tabs mp-log-tabs','aria-label':'مصادر السجل'},sections.map(([key,label])=>h('a',{href:url(key),'aria-current':mode===key?'page':null},label))));body.append(area);
  const detail=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period',dir:'rtl','aria-labelledby':'mp-log-dialog-title'});frame.append(detail);
  const reasonText=x=>(Object.hasOwn(reasons,x.error_code)?reasons[x.error_code]:'')||(stringOk(x.error)?x.error:'ما وصل سبب مفصّل لهالعملية.');
  function showReason(x){detail.replaceChildren(h('header',{},h('h2',{id:'mp-log-dialog-title'},'مراجعة عملية محلية'),action('إغلاق',()=>detail.close(),'x')),h('p',{},reasonText(x)),note('قراءة السبب ما بتعيد إرسال العملية.'));detail.showModal();}
  const dashboard=()=>area.replaceChildren(list(card('هذا الجهاز','عمليات هذا الجهاز للمنشأة المختارة','package',null,url('local')),mayServer()?card('وصل لمكيال','آخر العمليات الواردة من الأجهزة','file-text',null,url('server')):null,mayAudit()?card('سجل التدقيق','التعديلات والأحداث المسموح بقراءتها','check',null,url('audit')):null,mayInvoice('sale')||mayInvoice('purchase')?card('تاريخ نسخة الفاتورة','قراءة النسخ المتعاقبة فقط','receipt',null,url('revisions')):null),note('وصول العملية مش معناه إنها تسجّلت. مجموع الحسابات بتلاقيه بالتقارير.'));
  function picker(){area.replaceChildren(list(mayInvoice('sale')?card('اختَر فاتورة بيع','افتح الفاتورة وبعدين سجل التعديلات','receipt',null,findPath('sale')):null,mayInvoice('purchase')?card('اختَر فاتورة شراء','افتح الفاتورة وبعدين سجل التعديلات','receipt',null,findPath('purchase')):null),note('ما في فاتورة محددة للعرض. اختَر الفاتورة من سجلها أولاً.'));}
  async function load(){
    if(!here())return;if(mode==='history'){dashboard();return;}if(mode==='revisions'&&!id){picker();return;}
    if(mode==='server'&&!mayServer()||mode==='audit'&&!mayAudit()||mode==='revisions'&&!mayInvoice(kind)){area.replaceChildren(note('حسابك ما معه صلاحية قراءة هالسجل.','warn'));return;}
    request?.abort();const r=new AbortController();request=r;area.replaceChildren(empty('جارٍ قراءة السجل…'));const o={signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(13000)])};
    if(mode!=='local'&&!navigator.onLine){area.replaceChildren(empty('السجل المؤكد يحتاج إنترنت.',action('أعد التحميل',load)));return;}
    try{
      if(mode==='local'){
        if(!device())throw Error('DEVICE_SCOPE_UNAVAILABLE');const {rows,hasOlder}=localLogRows(await local(),{business:business.id,actor,device:device()});if(!here(r))return;
        const relevant=rows.filter(x=>x.status!=='discarded'),pending=relevant.filter(x=>['pending','sending'].includes(x.status)).length,failed=relevant.filter(x=>['rejected','conflict'].includes(x.status));
        area.replaceChildren(...[h('dl',{class:'mp-metrics'},val('تنتظر الإرسال',bdi(String(pending))),val('تحتاج مراجعة',bdi(String(failed.length)))),relevant.length?list(relevant.map(x=>card(localTypes[x.type]||'عملية '+x.type,[time(x.created_at,false),' · ',x.status==='pending'?'حفظ محلي':localStatus[x.status][0]],'receipt',localStatus[x.status],null,failed.includes(x)?()=>showReason(x):null))):empty('ما في عمليات مؤكدة النسبة لهالحساب وهذا الجهاز.'),failed.length?inset('معاينة المراجعة',action('عرض سبب '+(failed.length===1?'الرفض':'آخر عملية تحتاج مراجعة'),()=>showReason(failed[0]),'info')):null,hasOlder?note('في سجلات أقدم بلا هوية الجهاز والحساب؛ ما حسبناها ضمن القائمة الجديدة.'):null,link('السجل القديم وإجراءات المزامنة','#/sync/classic','refresh-cw'),note('عرض السجل ما بيعيد الإرسال. افحص سبب الرفض قبل أي إعادة محاولة.')].filter(Boolean));
      }else if(mode==='server'){
        const rows=serverLogRows(await read('list_sync_log',{p_business:business.id,p_limit:100},o));if(!here(r)||!mayServer())return;
        area.replaceChildren(rows.length?list(rows.map(x=>card(tables[x.type]||'عملية '+x.type,[time(x.received_at),x.device?' · '+x.device:null,x.reason?' · '+x.reason:null],'receipt',serverStatus[x.status]))):empty('ما في عمليات واردة ضمن السجل.'),note('العملية المرفوضة ما تسجّلت. هاي القائمة للي بيدير المستخدمين.'));
      }else if(mode==='audit'){
        const p=new URLSearchParams({select:'id,business_id,action,entity_table,entity_id,reason,occurred_at',business_id:'eq.'+business.id,order:'occurred_at.desc,id.desc',limit:'100'});
        const rows=await select('audit_logs',p.toString(),o);if(!here(r)||!mayAudit())return;if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!x||x.business_id!==business.id||!presentTime(x.occurred_at)||!stringOk(x.action)||!stringOk(x.entity_table)))throw Error('AUDIT_SCOPE_UNVERIFIED');
        area.replaceChildren(rows.length?list(rows.map(x=>{const kind=x.action==='edit_sale'&&x.entity_table==='sales_invoices'?'sale':x.action==='edit_purchase'&&x.entity_table==='purchase_invoices'?'purchase':null;const href=kind&&mayInvoice(kind)&&goodId(x.entity_id)?revisionPath(kind,x.entity_id):null;return card(actions[x.action]||'حدث '+x.action,[time(x.occurred_at),x.reason?' · '+x.reason:null],kind?'receipt':'file-text',null,href);})):empty('ما في أحداث تدقيق متاحة.'),note('أحدث 100 حدث. السجل مش كل الحركات ولا تاريخ أسعار الأصناف.'));
      }else if(mode==='revisions'){
        if(!goodId(id))throw Error('REVISION_ID_INVALID');
        const curr=await readCorrectionInvoice({read,select,business:business.id,kind,id,opts:o});if(!here(r)||!mayInvoice(kind))return;
        caption.replaceChildren(kind==='sale'?'بيع · ':'شراء · ',bdi(curr.doc_no),' · السجل ما بيغيّر الفاتورة.');
        const q=new URLSearchParams({select:'business_id,doc_kind,doc_no,revision_no,original_invoice_id,replacement_invoice_id,edited_at,reason,old_total:diff->>old_total,new_total:diff->>new_total',business_id:'eq.'+business.id,doc_kind:'eq.'+kind,replacement_invoice_id:'eq.'+id,limit:'2'});
        const rows=await select('invoice_revisions',q.toString(),o);if(!here(r)||!mayInvoice(kind))return;
        if(!Array.isArray(rows)||rows.length>1)throw Error('REVISION_SCOPE');
        const x=rows[0];if(!x){if(curr.meta.supersedes)throw Error('REVISION_MISSING');area.replaceChildren(empty('ما في مراجعة مسجّلة لهاي النسخة.'),link('افتح سجل الفاتورة',invoicePath('history',kind,id),'receipt'));return;}
        if(x.business_id!==business.id||x.doc_kind!==kind||x.doc_no!==curr.doc_no.replace(/~[1-9][0-9]*$/,'')||x.replacement_invoice_id!==id||x.original_invoice_id!==curr.meta.supersedes||x.revision_no!==curr.meta.edit_revision||!presentTime(x.edited_at)||!stringOk(x.reason)||!numValid(x.old_total)||!numValid(x.new_total)||Number(x.new_total)!==Number(curr.total))throw Error('REVISION_SCOPE');const money=n=>amt(curr.meta.currency_code,n);
        area.replaceChildren(inset('نسخة معدّلة',list(card('المراجعة '+x.revision_no,[time(x.edited_at),' · ',x.reason],'receipt',['للقراءة فقط','info'])),h('dl',{class:'mp-detail-rows'},val('الإجمالي السابق',money(x.old_total)),val('الإجمالي بعد المراجعة',money(x.new_total)))),note('الأرقام بعد المراجعة تخص النسخة البديلة. مرجع الفاتورة المشترك ما يعني إن النسختين لازم ينحسبوا مع بعض.'),link('سجل التعديلات الكامل',invoicePath('history',kind,id),'receipt'));
      }
    }catch(e){if(here(r))area.replaceChildren(e?.status===403?note('حسابك ما معه صلاحية قراءة هالسجل.','warn'):empty('ما قدرنا نتحقق من السجل.',action('أعد التحميل',load)));}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});if(mode==='local')window.addEventListener('syncstate',load,{signal});
  frame.reportsBoard={dispose(){lifetime.abort();request?.abort();for(const d of [detail,more])if(d.open)d.close();}};load();return frame;
}
