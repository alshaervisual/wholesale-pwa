import {h} from './util.js';
import {iconEl as icon} from './icons.js';
import {actionIssue} from './mikyal-action-feedback.js';

const idOk=v=>typeof v==='string'&&/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v);
const amountOk=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const text=(lang,ar,en)=>lang()==='en'?en:ar;
const stateKeys=['needs_request','pending','approved','declined','consumed','expired','cancelled','unavailable'];
const reviewId=op=>op?.type==='sale_edit'?op.payload?.doc?.id:op?.type==='sale'?op.payload?.id:null;
export const needsMarginReview=op=>op?.status==='rejected'&&op.error_code==='BELOW_COST_APPROVAL_REQUIRED'&&idOk(reviewId(op));

export function marginReviewControls({op,lang,read,business,active,retry}){
  if(!needsMarginReview(op))return null;
  const T=(ar,en)=>text(lang,ar,en), p=h('p',{role:'status',class:'muted'}), slot=h('div',{class:'mk-work-actions'});
  const panel=h('div',{class:'mk-margin-cashier'},p,slot);
  const edit=op.type==='sale_edit';let current='needs_request',busy=false;
  const hints={needs_request:()=>edit?T('التعديل ما تسجّل. السعر بعد الخصم بده موافقة صاحب المحل.','The edit is not posted. This price after discount needs the shop owner’s approval.'):T('الفاتورة ما تسجّلت. هالخصم بده موافقة صاحب المحل.','The invoice is not posted. This discount needs the shop owner’s approval.'),
    pending:()=>edit?T('الطلب عند صاحب المحل. النسخة الحالية ما تغيّرت.','The request is with the shop owner. The current invoice has not changed.'):T('الطلب عند صاحب المحل. الفاتورة لسه ما تسجّلت.','The request is with the shop owner. The invoice is still not posted.'),
    approved:()=>edit?T('صاحب المحل وافق على هالتعديل. بتقدر تعيد إرساله متل ما هو.','The shop owner approved this edit. You can resend it without changes.'):T('صاحب المحل وافق على هالفاتورة. بتقدر تعيد إرسالها متل ما هي.','The shop owner approved this invoice. You can resend it without changes.'),
    declined:()=>edit?T('صاحب المحل رفض التعديل. النسخة الحالية ما تغيّرت.','The shop owner declined the edit. The current invoice has not changed.'):T('صاحب المحل رفض الطلب. الفاتورة ما تسجّلت.','The shop owner declined. The invoice is not posted.'),
    expired:()=>T('انتهت الموافقة. أعد التحقق من نفس الفاتورة إذا بدك ترسل طلب جديد.','Approval expired. Recheck this invoice if you need another request.'),
    consumed:()=>T('هالموافقة استُخدمت. راجع نتيجة الفاتورة من السجل.','This approval was used. Check the invoice result in Device activity.'),
    cancelled:()=>T('هالطلب انلغى.','This request was cancelled.'),
    unavailable:()=>T('ما قدرنا نلاقي طلب مرتبط بهالفاتورة.','No review is available for this invoice.')};
  const request=async(send)=>{
    const result=await read('cashier_margin_status_v1',{p_business:business,p_sale:reviewId(op),p_request:send});
    if(!stateKeys.includes(result?.state))throw Error('MARGIN_UNVERIFIED');
    return result.state;
  };
  const btn=(label,fn)=>h('button',{class:'btn sec',type:'button',onclick:async ev=>{
    if(!active()||!panel.isConnected||busy)return;const button=ev.currentTarget;
    if(!navigator.onLine)return actionIssue(button,T('بتحتاج إنترنت للموافقة.','Connect to the internet for approval.'),T('ارجع جرّب لما يرجع الاتصال.','Try after reconnecting.'));
    busy=true;button.disabled=true;
    try{await fn();}catch{if(active()&&panel.isConnected)actionIssue(button,T('ما قدرنا نتحقق من الطلب.','Could not verify the request.'),T('افتح سجل الجهاز وتحقق مرة ثانية.','Open Device activity and check again.'));}
    finally{busy=false;button.disabled=false;}
  }},label);
  function paint(){
    p.textContent=hints[current]();
    const check=btn(T('تحقّق من الموافقة','Check approval'),async()=>{const next=await request(false);if(active()&&panel.isConnected){current=next;paint();}});
    const send=btn(T('اطلب موافقة صاحب المحل','Request owner approval'),async()=>{const next=await request(true);if(active()&&panel.isConnected){current=next;paint();}});
    const again=btn(current==='expired'?T('أعد التحقق من الفاتورة','Recheck invoice'):edit?T('أعد إرسال نفس التعديل','Resend this edit'):T('أعد إرسال نفس الفاتورة','Resend this invoice'),async()=>{
      const next=await request(false);if(!active()||!panel.isConnected)return;
      if(!['approved','expired'].includes(next)){current=next;paint();return;}
      await retry?.(op);
    });
    slot.replaceChildren(...(current==='needs_request'?[send,check]:current==='approved'||current==='expired'?[again,check]:[check]));
  }
  paint();return panel;
}

export function ownerMarginPanel({business,lang,read,active}){
  const T=(ar,en)=>text(lang,ar,en), heading=h('h2',{id:'mk-margin-owner-title'}), note=h('p',{class:'muted'}), list=h('div',{class:'mk-margin-requests'});
  const refresh=h('button',{type:'button',class:'btn sec',id:'mk-margin-refresh',onclick:()=>load()},icon('refresh-cw'),h('span'));
  const panel=h('section',{class:'mk-work-panel mk-margin-owner','aria-labelledby':heading.id},heading,note,list,refresh);
  const displayTime=(value,zone)=>{
    const locale=lang()==='en'?'en-GB':'ar';
    try{return new Date(value).toLocaleString(locale,{timeZone:zone||'UTC',timeZoneName:'short'});}
    catch{return new Date(value).toLocaleString(locale,{timeZone:'UTC',timeZoneName:'short'});}
  };
  const format=(value,currency)=>new Intl.NumberFormat(lang()==='en'?'en-GB':'ar-u-nu-latn',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:6}).format(value);
  const valid=x=>idOk(x?.sale_id)&&typeof x.cashier==='string'&&/^[A-Z]{3}$/.test(x.currency||'')&&Number.isFinite(Date.parse(x.requested_at||''))&&Array.isArray(x.lines)&&x.lines.length>0&&x.lines.every(z=>typeof z.product==='string'&&typeof z.unit==='string'&&[z.quantity,z.net,z.cost,z.discount].every(amountOk))&&amountOk(x.payment_total);
  let requestToken=0;
  function row(x){
    const reason=h('textarea',{rows:2,minlength:3,maxlength:360,required:true});
    const controls=h('div',{class:'mk-work-actions'});
    let busy=false;
    const choice=(ok)=>h('button',{type:'button',class:ok?'btn':'btn sec',onclick:async ev=>{
      const button=ev.currentTarget;
      if(!active()||!panel.isConnected||busy)return;
      const value=reason.value.trim();if(value.length<3||value.length>360){actionIssue(button,T('اكتب سبب القرار.','Enter a reason for the decision.'),T('السبب بينحفظ بسجل التدقيق.','The reason is kept in the audit log.'));reason.focus();return;}
      busy=true;for(const b of controls.children)b.disabled=true;
      try{
        const result=await read('decide_cashier_margin_review_v1',{p_business:business,p_sale:x.sale_id,p_requested_at:x.requested_at,p_approve:ok,p_reason:value});
        if(!active()||!panel.isConnected)return;
        if(result?.state!==(ok?'approved':'declined'))throw Error('MARGIN_DECISION_UNVERIFIED');
        await load();
      }catch{if(active()&&panel.isConnected)actionIssue(button,T('ما قدرنا نثبت قرارك.','Could not confirm the decision.'),T('حدّث قائمة الطلبات قبل إعادة المحاولة.','Refresh requests before retrying.'));}
      finally{busy=false;for(const b of controls.children)b.disabled=false;}
    }},ok?(x.kind==='sale_edit'?T('وافق على هالتعديل','Approve this edit'):T('وافق على هالفاتورة','Approve this invoice')):T('ارفض الطلب','Decline request'));
    controls.append(choice(true),choice(false));
    const metric=(label,value)=>h('span',{},label,': ',format(value,x.currency));
    return h('article',{class:'card mk-margin-request'},h('h3',{},x.cashier),h('p',{class:'muted'},x.device?x.device+' · ':null,h('time',{datetime:x.requested_at},displayTime(x.requested_at,x.shop_timezone))),
      x.kind==='sale_edit'?h('p',{},T('تعديل فاتورة ','Invoice edit '),h('bdi',{},x.original_doc_no),' · ',x.edit_reason):null,
      h('ul',{class:'mk-margin-lines'},x.lines.map(line=>h('li',{},h('strong',{},line.product,' · ',line.quantity,' ',line.unit),h('div',{},metric(T('بعد الخصم','After discount'),line.net),metric(T('التكلفة','Cost'),line.cost),metric(T('الخصم','Discount'),line.discount))))),
      x.kind==='sale_edit'&&amountOk(x.original_total)&&amountOk(x.previous_paid)?h('p',{},metric(T('إجمالي الفاتورة قبل التعديل','Original total'),x.original_total),' · ',metric(T('المقبوض سابقاً','Previously received'),x.previous_paid)):null,
      h('p',{},metric(x.kind==='sale_edit'?T('دفعة جديدة في المسودة','New payment in draft'):T('المدفوع في المسودة','Payment in draft'),x.payment_total)),h('label',{},T('سبب القرار','Reason for decision'),reason),controls);
  }
  async function load(){
    const token=++requestToken;if(!active()||!panel.isConnected)return;
    try{
      const rows=await read('list_cashier_margin_reviews_v1',{p_business:business});
      if(token!==requestToken||!active()||!panel.isConnected)return;
      if(!Array.isArray(rows)||rows.length>100||!rows.every(valid))throw Error('MARGIN_UNVERIFIED');
      list.replaceChildren(...(rows.length?rows.map(row):[h('p',{class:'muted',role:'status'},T('ما في طلبات خصم بانتظارك.','No discount requests are waiting.'))]));
    }catch{if(token===requestToken&&active()&&panel.isConnected)list.replaceChildren(h('p',{role:'alert'},T('ما قدرنا نتحقق من طلبات الخصم.','Could not verify discount requests.')));}
  }
  function localize(){heading.textContent=T('موافقات الخصم','Discount approvals');note.textContent=T('الطلبات اللي بتنزّل قيمة بند تحت التكلفة. الموافقة ما بتسجّل الفاتورة لحالها.','Requests that take a line below cost. Approval does not post the invoice.');refresh.lastElementChild.textContent=T('حدّث الطلبات','Refresh requests');if(panel.isConnected&&list.childElementCount)list.replaceChildren();}
  localize();return {panel,localize};
}
