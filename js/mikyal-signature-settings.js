import {actionIssue, buttonAction} from './mikyal-action-feedback.js';
import {h} from './util.js';
import {confirmBox} from './ui.js';
import {getSession,rpc,writeSaleSignature} from './api.js';
import {state as sync} from './sync.js';
import {signatureSetting,prepareSignatureFile} from './mikyal-signature-data.js';

export function saleSignatureCard(business,{text:T=(ar)=>ar,node:N=(ar)=>ar,bind=(paint)=>paint()}={}){
 const life=new AbortController(),initialRoute=location.hash,uid=getSession()?.user?.id;
 const alive=()=>!life.signal.aborted&&location.hash===initialRoute&&business===sync.business&&!!uid&&uid===getSession()?.user?.id;
 const scope=()=>AbortSignal.any([life.signal,AbortSignal.timeout(20000)]);
 const card=h('section',{id:'mk-signature-card',class:'card',hidden:true,'aria-labelledby':'mk-signature-head'});
 const status=h('p',{class:'muted',id:'mk-signature-state'});
 const feedback=h('p',{class:'muted',role:'status','aria-live':'polite'});
 const panel=h('div',{id:'mk-signature-panel',hidden:true});
 const input=h('input',{id:'mk-signature-input',type:'file',accept:'image/png,image/jpeg','aria-describedby':'mk-signature-file-hint'});
 const chosen=h('img',{id:'mk-signature-preview',hidden:true});
 const fileName=h('span',{class:'muted',id:'mk-signature-file-name',dir:'auto'});
 const save=h('button',{class:'btn',id:'mk-signature-save',type:'button',disabled:true},N('حفظ التوقيع','Save signature'));
 const disable=h('button',{class:'btn sec',id:'mk-signature-disable',type:'button',disabled:true},N('إيقاف التوقيع','Turn off signature'));
 const retry=h('button',{class:'btn sec',id:'mk-signature-retry',type:'button',hidden:true},N('تحقّق مرة ثانية','Check again'));
 let active,selected=null,url=null,working=false,version=0;
 let feedbackMessage=['',''];
 const updateCopy=()=>{
  chosen.alt=T('معاينة صورة التوقيع قبل حفظها','Preview the signature image before saving');
  fileName.textContent=selected?selected.name:T('ما اخترت صورة بعد.','No image selected.');
  feedback.textContent=T(...feedbackMessage);
  status.textContent=active===undefined?T('ما قدرنا نتحقق من إعداد التوقيع.','Could not verify the signature setting.'):active?T('التوقيع مفعّل للفواتير الجديدة.','The signature is on for new invoices.'):T('ما في توقيع مفعّل. الفواتير الجديدة بتطلع بختم المحل.','No signature is active. New invoices will use the store stamp.');
 };
 bind(updateCopy);
 const message=(ar='',en='')=>{feedbackMessage=[ar,en];updateCopy();};
 function clearPreview(){selected=null;version++;if(url)URL.revokeObjectURL(url);url=null;chosen.removeAttribute('src');chosen.hidden=true;updateCopy();input.value='';}
 function controls(){const ready=alive()&&navigator.onLine&&!working&&active!==undefined;input.disabled=!ready;save.disabled=!ready||!selected;disable.disabled=!ready||active===null;}
 function render(){card.hidden=false;panel.hidden=active===undefined;retry.hidden=active!==undefined;updateCopy();controls();}
 async function refresh(){
  active=undefined;
  if(!alive())return;
  if(!navigator.onLine){render();message('إعداد التوقيع يحتاج إنترنت.','Signature settings need an internet connection.');return;}
  try{const value=signatureSetting(await rpc('get_sale_signature_setting_v1',{p_business:business},{signal:scope()}));if(!alive()||!navigator.onLine)return;active=value;message();render();}
  catch(e){if(!alive())return;if(e?.status===403||e?.code==='42501'){card.hidden=true;return;}render();message('اتصل بالإنترنت وحاول مرة ثانية. ما غيّرنا أي شيء.','Connect to the internet and try again. No changes were made.');}
 }
 async function commit(removing){
  if(!alive()||!navigator.onLine||working||active===undefined||(removing?active===null:!selected))return;
  const file=selected,before=active;
  if(removing&&!(await confirmBox(T('توقف التوقيع للفواتير الجديدة؟ الفواتير السابقة بتحتفظ بتوقيعها.','Turn off the signature for new invoices? Previous invoices will keep their signatures.'),{locale:T('ar','en')})))return;
  if(!alive()||!navigator.onLine||working||before!==active||(!removing&&file!==selected))return;
  const button=removing?disable:save;working=true;controls();message();
  try{
   const image=removing?null:await prepareSignatureFile(file);if(!alive()||!navigator.onLine)return;
   const result=signatureSetting(await writeSaleSignature({business,expected:before,image},{signal:scope()}));
   if(!alive())return;active=result;clearPreview();render();removing?message('أوقفنا التوقيع للفواتير الجديدة.','Signature turned off for new invoices.'):message('حفظنا التوقيع للفواتير الجديدة.','Signature saved for new invoices.');
  }catch(e){
   if(!alive())return;
   if(e?.status===422||e?.message==='INVALID_FILE'){actionIssue(button,T('الصورة غير صالحة.','This image is not valid.'),T('اختَر PNG أو JPG بحجم 1 ميغابايت أو أقل.','Choose a PNG or JPG up to 1 MB.'));clearPreview();}
   else {clearPreview();await refresh();if(!alive())return;e?.status===409?actionIssue(button,T('الإعداد تغيّر من مكان ثاني.','The setting changed elsewhere.'),T('راجع الحالة واختر الصورة من جديد.','Check the current setting and choose the image again.')):actionIssue(button,T('ما قدرنا نؤكد الحفظ.','Could not confirm the save.'),T('راجع الحالة قبل إعادة المحاولة.','Check the current setting before trying again.'));}
  }finally{working=false;controls();}
 }
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];clearPreview();const v=version;controls();message();if(!file)return;
  if(!['image/png','image/jpeg'].includes(file.type)||!file.size||file.size>1048576){message('اختَر PNG أو JPG بحجم 1 ميغابايت أو أقل.','Choose a PNG or JPG up to 1 MB.');return;}
  url=URL.createObjectURL(file);chosen.src=url;
  try{await chosen.decode();if(version!==v||!alive())return;if(chosen.naturalWidth>2048||chosen.naturalHeight>2048||chosen.naturalWidth*chosen.naturalHeight>1048576)throw Error();selected=file;updateCopy();chosen.hidden=false;controls();}
  catch{if(version===v&&alive()){clearPreview();message('ما قدرنا نفتح الصورة. جرّب PNG أو JPG أصغر.','Could not open the image. Try a smaller PNG or JPG.');controls();}}
 });
 retry.addEventListener('click',buttonAction(retry,refresh));save.addEventListener('click',buttonAction(save,()=>commit(false)));disable.addEventListener('click',buttonAction(disable,()=>commit(true)));
 window.addEventListener('hashchange',()=>{clearPreview();life.abort();},{once:true,signal:life.signal});
 window.addEventListener('offline',()=>{clearPreview();active=undefined;render();message('إعداد التوقيع يحتاج إنترنت.','Signature settings need an internet connection.');},{signal:life.signal});
 window.addEventListener('online',refresh,{signal:life.signal});
 panel.append(h('div',{class:'mk-signature-picker'},input,h('label',{for:'mk-signature-input',class:'btn sec'},N('اختر صورة التوقيع','Choose a signature image')),fileName),h('p',{class:'muted',id:'mk-signature-file-hint'},N('PNG أو JPG، حتى 1 ميغابايت. خلفية شفافة أفضل.','PNG or JPG, up to 1 MB. A transparent background works best.')),chosen,h('div',{class:'row'},save,disable));
 card.append(h('h3',{id:'mk-signature-head'},N('توقيع صاحب المحل','Store owner’s signature')),h('p',{class:'muted'},N('التوقيع بينحفظ على الفاتورة وقت تسجيلها. تغييره أو إيقافه ما بيغيّر نسخ الفواتير السابقة.','The signature is saved when a sales invoice is posted. Changes do not affect earlier invoices.')),status,panel,retry,feedback);
 queueMicrotask(refresh);return card;
}
