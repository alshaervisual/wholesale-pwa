import {h} from './util.js';
import {confirmBox} from './ui.js';
import {getSession,rpc,writeSaleSignature} from './api.js';
import {state as sync} from './sync.js';
import {signatureSetting,prepareSignatureFile} from './mikyal-signature-data.js';

export function saleSignatureCard(business){
 const life=new AbortController(),initialRoute=location.hash,uid=getSession()?.user?.id;
 const alive=()=>!life.signal.aborted&&location.hash===initialRoute&&business===sync.business&&!!uid&&uid===getSession()?.user?.id;
 const scope=()=>AbortSignal.any([life.signal,AbortSignal.timeout(20000)]);
 const card=h('section',{id:'mk-signature-card',class:'card',hidden:true,'aria-labelledby':'mk-signature-head'});
 const status=h('p',{class:'muted',id:'mk-signature-state'});
 const feedback=h('p',{class:'muted',role:'status','aria-live':'polite'});
 const panel=h('div',{id:'mk-signature-panel',hidden:true});
 const input=h('input',{id:'mk-signature-input',type:'file',accept:'image/png,image/jpeg','aria-describedby':'mk-signature-file-hint'});
 const chosen=h('img',{id:'mk-signature-preview',hidden:true,alt:'معاينة صورة التوقيع قبل حفظها'});
 const fileName=h('span',{class:'muted',id:'mk-signature-file-name'},'ما اخترت صورة بعد.');
 const save=h('button',{class:'btn',id:'mk-signature-save',type:'button',disabled:true},'حفظ التوقيع');
 const disable=h('button',{class:'btn sec',id:'mk-signature-disable',type:'button',disabled:true},'إيقاف التوقيع');
 const retry=h('button',{class:'btn sec',id:'mk-signature-retry',type:'button',hidden:true},'تحقّق مرة ثانية');
 let active,selected=null,url=null,working=false,version=0;
 function clearPreview(){selected=null;version++;if(url)URL.revokeObjectURL(url);url=null;chosen.removeAttribute('src');chosen.hidden=true;fileName.textContent='ما اخترت صورة بعد.';input.value='';}
 function controls(){const ready=alive()&&navigator.onLine&&!working&&active!==undefined;input.disabled=!ready;save.disabled=!ready||!selected;disable.disabled=!ready||active===null;}
 function render(){card.hidden=false;panel.hidden=active===undefined;retry.hidden=active!==undefined;status.textContent=active===undefined?'ما قدرنا نتحقق من إعداد التوقيع.':active?'التوقيع مفعّل للفواتير الجديدة.':'ما في توقيع مفعّل. الفواتير الجديدة بتطلع بختم المحل.';controls();}
 async function refresh(){
  active=undefined;
  if(!alive())return;
  if(!navigator.onLine){render();feedback.textContent='إعداد التوقيع يحتاج إنترنت.';return;}
  try{const value=signatureSetting(await rpc('get_sale_signature_setting_v1',{p_business:business},{signal:scope()}));if(!alive()||!navigator.onLine)return;active=value;feedback.textContent='';render();}
  catch(e){if(!alive())return;if(e?.status===403||e?.code==='42501'){card.hidden=true;return;}render();feedback.textContent='اتصل بالإنترنت وحاول مرة ثانية. ما غيّرنا أي شيء.';}
 }
 async function commit(removing){
  if(!alive()||!navigator.onLine||working||active===undefined||(removing?active===null:!selected))return;
  const file=selected,before=active;
  if(removing&&!(await confirmBox('توقف التوقيع للفواتير الجديدة؟ الفواتير السابقة بتحتفظ بتوقيعها.')))return;
  if(!alive()||!navigator.onLine||working||before!==active||(!removing&&file!==selected))return;
  working=true;controls();feedback.textContent='جارٍ الحفظ…';
  try{
   const image=removing?null:await prepareSignatureFile(file);if(!alive()||!navigator.onLine)return;
   const result=signatureSetting(await writeSaleSignature({business,expected:before,image},{signal:scope()}));
   if(!alive())return;active=result;clearPreview();render();feedback.textContent=removing?'أوقفنا التوقيع للفواتير الجديدة.':'حفظنا التوقيع للفواتير الجديدة.';
  }catch(e){
   if(!alive())return;
   if(e?.status===422||e?.message==='INVALID_FILE'){feedback.textContent='الصورة غير صالحة. اختَر PNG أو JPG بحجم 1 ميغابايت أو أقل.';clearPreview();}
   else {clearPreview();await refresh();if(!alive())return;feedback.textContent=e?.status===409?'الإعداد تغيّر من مكان ثاني. راجع الحالة واختر الصورة من جديد.':'ما قدرنا نؤكد الحفظ. راجع الحالة قبل إعادة المحاولة.';}
  }finally{working=false;controls();}
 }
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];clearPreview();const v=version;controls();feedback.textContent='';if(!file)return;
  if(!['image/png','image/jpeg'].includes(file.type)||!file.size||file.size>1048576){feedback.textContent='اختَر PNG أو JPG بحجم 1 ميغابايت أو أقل.';return;}
  url=URL.createObjectURL(file);chosen.src=url;
  try{await chosen.decode();if(version!==v||!alive())return;if(chosen.naturalWidth>2048||chosen.naturalHeight>2048||chosen.naturalWidth*chosen.naturalHeight>1048576)throw Error();selected=file;fileName.textContent=file.name;chosen.hidden=false;controls();}
  catch{if(version===v&&alive()){clearPreview();feedback.textContent='ما قدرنا نفتح الصورة. جرّب PNG أو JPG أصغر.';controls();}}
 });
 retry.addEventListener('click',refresh);save.addEventListener('click',()=>commit(false));disable.addEventListener('click',()=>commit(true));
 window.addEventListener('hashchange',()=>{clearPreview();life.abort();},{once:true,signal:life.signal});
 window.addEventListener('offline',()=>{clearPreview();active=undefined;render();feedback.textContent='إعداد التوقيع يحتاج إنترنت.';},{signal:life.signal});
 window.addEventListener('online',refresh,{signal:life.signal});
 panel.append(h('div',{class:'mk-signature-picker'},input,h('label',{for:'mk-signature-input',class:'btn sec'},'اختر صورة التوقيع'),fileName),h('p',{class:'muted',id:'mk-signature-file-hint'},'PNG أو JPG، حتى 1 ميغابايت. خلفية شفافة أفضل.'),chosen,h('div',{class:'row'},save,disable));
 card.append(h('h3',{id:'mk-signature-head'},'توقيع صاحب المحل'),h('p',{class:'muted'},'التوقيع بينحفظ على الفاتورة وقت تسجيلها. تغييره أو إيقافه ما بيغيّر نسخ الفواتير السابقة.'),status,panel,retry,feedback);
 queueMicrotask(refresh);return card;
}
