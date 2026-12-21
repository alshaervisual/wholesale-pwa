import {h} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark} from './mikyal-pilot-ui.js';
import {getSession,rpc,select} from './api.js';
import {state as sync} from './sync.js';
import {download} from './export.js';
import {CopyError,makeSaleCopy,outDate,outNumber,outQty,saleCopyFilters} from './mikyal-copy-data.js';
import {loadSavedSignature} from './mikyal-signature-data.js';
import {ar,en} from './mikyal-copy-text.js';
const maxAge=120000;
const labels=lang=>lang==='en'?en:ar;
export const copyErrorText=(error,lang)=>error?.code==='signatureDenied'?labels(lang).signatureDenied:error?.code==='signatureRead'?labels(lang).signatureRead:error?.code==='ineligible'||error?.code==='42501'||error?.status===401||error?.status===403?labels(lang).ineligible:labels(lang).missing;
let css;
function readyStyle(){
 if(css)return css;
 css=new Promise((resolve,reject)=>{
   const el=h('link',{rel:'stylesheet',href:new URL('../css/mikyal-copy.css',import.meta.url).href});
   el.onload=resolve;el.onerror=()=>{css=null;el.remove();reject(new Error('Preview stylesheet not ready'));};document.head.append(el);
 });return css;
}
const svgPaths={share:['M12 15V3m-4 4 4-4 4 4','M5 10H4v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V10h-1'], print:['M6 9V3h12v6','M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2','M6 14h12v7H6z','M17 12h1'],image:['M3 3h18v18H3z','m3 17 6-6 4 4 3-3 5 5','M16 8h.01']};
function glyph(name){
 if(!svgPaths[name])return icon(name);
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ic');s.setAttribute('aria-hidden','true');
 svgPaths[name].forEach(d=>{const p=document.createElementNS(ns,'path');p.setAttribute('d',d);s.append(p);});return s;
}
const bidi=value=>h('bdi',{dir:'ltr'},value);
const button=(label,fn,{id,className='mk-copy-action',name}={})=>h('button',{id,type:'button',class:className,onclick:fn},name?glyph(name):null,label);
const sessionKey=()=>getSession()?.local_session_id||getSession()?.user?.id;
export async function openVerifiedSaleCopy({business,id,host,lang='ar',signal,read=rpc,readRows=select}){
 await readyStyle();
 const uid=sessionKey(),alive=()=>host?.isConnected&&!signal?.aborted&&sync.business===business&&!!uid&&sessionKey()===uid;
 if(!alive()||!navigator.onLine)throw new CopyError('ineligible');
 const filter=saleCopyFilters(business,id);
 // Bounded reads on explicit open only, never a per-row request or a cached image.
 const checkedAt=Date.now();
 const deadline=AbortSignal.timeout(12000),requestSignal=signal?AbortSignal.any([signal,deadline]):deadline;
 // Fetch the document first, then check its authoritative status/identity and the store settings.
 const invoice=await read('get_invoice',{p_business:business,p_kind:'sale',p_id:id},{signal:requestSignal});
 const [rows,store,signature]=await Promise.all([readRows('sales_invoices',filter,{signal:requestSignal}),read('get_store_settings',{p_business:business},{signal:requestSignal}),read('get_sale_copy_signature_v1',{p_business:business,p_invoice:id},{signal:requestSignal}).catch(error=>{if(error?.code==='42501'||error?.status===403)throw new CopyError('signatureDenied');if(error?.code==='P0002'&&/ineligible/.test(error.message))throw new CopyError('ineligible');throw new CopyError('signatureRead');})]);
 if(!alive()||requestSignal.aborted||!host?.isConnected)throw new CopyError('ineligible');
 const doc=makeSaleCopy({business,id,invoice,rows,store});
 const saved=await loadSavedSignature(signature).catch(()=>{throw new CopyError('signatureRead');});
 if(!alive()||requestSignal.aborted||!navigator.onLine||!host.isConnected){saved?.release();throw new CopyError('ineligible');}
 try{
  const dialog=await openCopyDialog(host,doc,lang,{fresh:()=>alive()&&navigator.onLine&&Date.now()-checkedAt<maxAge,signal,savedImage:saved?.image,onCleanup:saved?.release});
  if(!dialog)saved?.release();return dialog;
 }catch(e){saved?.release();throw e;}
}
// Tests use this entry with an explicitly labeled synthetic image, not the production flow above.
export async function openCopyDialog(host,d,lang,{fresh=()=>false,signal,savedImage=null,onCleanup,testImage=null,testLabel=false}={}){
 await readyStyle();
 if(signal?.aborted||!host?.isConnected)return null;
 const image=savedImage??testImage;
 const t=labels(lang),dir=lang==='en'?'ltr':'rtl';
 const docName=`sale-${d.docNo.replace(/[^a-z0-9._-]/gi,'_')}`;
 const keys=['subtotal','discount','total','paid','due']; let isThermal=d.thermalDefault,rev=0,disposed=false,built=null;
 const life=new AbortController(), opts={signal:life.signal};
 const note=h('p',{class:'mk-copy-notice',role:'status'}), paperSlot=h('div',{class:'mk-copy-preview'}), sheetNote=h('p',{class:'mk-copy-notice',role:'status'});
 const dialog=h('dialog',{class:'mk-copy-dialog',id:'invoice-doc',dir,lang,'aria-labelledby':'mk-copy-title'}),
       sheet=h('dialog',{class:'mk-copy-dialog mk-copy-share',dir,lang,'aria-labelledby':'mk-copy-share-title'});
 const sheetFile=h('div',{class:'mk-copy-file'});
 const date=outDate(d.date), money=(n,showCode=false)=>bidi(`${outNumber.format(n)}${showCode?' '+d.currency:''}`);
 const valid=(message=note)=>{ if(fresh())return true; message.textContent=t.stale;return false; };
 const supports=file=>{try{return !!(file&&navigator.canShare?.({files:[file]})&&navigator.share);}catch{return false;}};
 function downloadPdf(message=note){if(!valid(message))return;if(!built)return void(message.textContent=t.wait);download(built.pdf.name,built.pdf);}
 function shareFile(which){
   if(!valid(sheetNote))return;
   if(!built)return void(sheetNote.textContent=t.wait);
   if(which==='png'&&!built.png)return void(sheetNote.textContent=t.multi);
   const file=built[which];if(!supports(file))return void(sheetNote.textContent=t.unsupported);
   // Invoke sharing directly within the click, with a file already prepared.
   try { return navigator.share({files:[file],title:`${t.sale} ${d.docNo}`}).then(()=>sheet.close()).catch(e=>{if(e?.name!=='AbortError')sheetNote.textContent=t.unsupported;}); }
   catch {sheetNote.textContent=t.unsupported;}
 }
 function doPrint(){
   if(!valid()||!built)return;
   const printRoot=h('div',{class:'mk-copy-print',id:'mk-copy-print',dir,lang});
   for(const cv of built.pages){const image=h('canvas',{width:cv.width,height:cv.height});image.getContext('2d').drawImage(cv,0,0);printRoot.append(h('div',{class:'mk-copy-print-page',style:`height:${isThermal?(80*cv.height/cv.width).toFixed(3):297}mm`},image));}
   const printSize=isThermal?`${80}mm ${(80*Math.max(...built.pages.map(x=>x.height/x.width))).toFixed(3)}mm`:'A4';
   const pageRules=h('style',{},`@page { size: ${printSize}; margin: 0; } .mk-copy-print { width: ${isThermal?80:210}mm; }`);
   if(document.getElementById('mk-copy-print'))return;
   document.body.append(pageRules,printRoot);document.body.classList.add('mk-copy-printing');
   const done=()=>{clearTimeout(printTimeout);window.removeEventListener('afterprint',done);document.body.classList.remove('mk-copy-printing');printRoot.remove();pageRules.remove();};
   const printTimeout=setTimeout(done,120000);
   window.addEventListener('afterprint',done,{once:true});
   try {window.print();}catch{done();note.textContent=t.error;}
 }
 const btnShare=button(t.share,()=>{if(!valid())return;sheetNote.textContent=built&&!built.png?t.multi:'';sheet.showModal();},{id:'inv-share',name:'share',className:'mk-copy-action mk-copy-primary'});
 const btnSave=button(t.save,()=>downloadPdf(),{id:'inv-pdf',name:'download'}),btnPrint=button(t.print,doPrint,{id:'inv-print',name:'print'});
 const sharePdf=button([h('span',{},t.sharePdf,h('small',{},t.pdfHint)),glyph('left')],()=>shareFile('pdf'),{id:'mk-share-pdf',name:'share',className:'mk-copy-share-row'});
 const shareImg=button([h('span',{},t.shareImage,h('small',{},t.imageHint)),glyph('left')],()=>shareFile('png'),{id:'mk-share-png',name:'image',className:'mk-copy-share-row'});
 const saveSheet=button([h('span',{},t.savePdf,h('small',{},t.saveHint)),glyph('left')],()=>downloadPdf(sheetNote),{name:'download',className:'mk-copy-share-row'});
 const a4=button('A4',()=>switchSize(false),{id:'mk-copy-a4',className:'mk-copy-switch'});
 const roll=button(t.thermal,()=>switchSize(true),{id:'inv-thermal',className:'mk-copy-switch'});
 const blocked=()=>{built=null;paperSlot.replaceChildren();onCleanup?.();note.textContent=t.stale;sheetNote.textContent=t.stale;[btnSave,btnPrint,btnShare,sharePdf,shareImg,saveSheet].forEach(b=>b.disabled=true);};
 function switchSize(next){if(next===isThermal||!valid())return;isThermal=next;draw();}
 function basePreview({invoiceQR,qrSvg,stampCanvas}){
   const header=h('header',{class:'mk-copy-doc-head'},h('div',{},h('h3',{},d.storeName),d.address?h('p',{},d.address):null,d.phone?h('p',{},`${t.storePhone}: `,bidi(d.phone)):null),
     h('div',{},h('h4',{},t.sale),h('div',{},bidi(d.docNo)),h('p',{},`${t.currency}: `,bidi(d.currency))));
   const meta=h('div',{class:'mk-copy-doc-meta'},h('span',{},`${t.customer}: `,h('strong',{},d.party||t.walkin)),h('span',{},`${t.date}: `,bidi(date)));
   const labels=[t.unit,t.qty,t.price,t.discount,t.lineTotal];
   const fields=r=>[r.unit,bidi(outQty.format(r.qty)),money(r.price),money(r.discount),money(r.total)];
   const list=h('ul',{class:'mk-copy-linecards',role:'list'},d.items.map(r=>h('li',{},h('strong',{},r.name),h('dl',{},fields(r).map((v,i)=>h('div',{},h('dt',{},labels[i]),h('dd',{},v)))))));
   const table=h('table',{class:'mk-copy-doc-table'},h('thead',{},h('tr',{},[t.item,...labels].map(l=>h('th',{scope:'col'},l)))),
      h('tbody',{},d.items.map(r=>h('tr',{},h('th',{scope:'row'},r.name),fields(r).map(v=>h('td',{},v))))));
   const totals=h('dl',{class:'mk-copy-amounts'},keys.map((k,i)=>h('div',{class:i===2?'net':null},h('dt',{},t[k]),h('dd',{},money([d.subtotal,d.discount,d.total,d.paid,d.remaining][i],true)))));
   const identity=image?h('div',{class:'mk-copy-signature'},h('img',{src:image.src,alt:t.signature}),h('small',{},t.signature)):
     h('div',{class:'mk-copy-stamp',role:'img','aria-label':`${t.stamp}: ${d.storeName}، ${t.approved}، ${date}`},stampCanvas(d.storeName,date,dir,isThermal?'#171717':'#0c4b3e',t.approved));
   const optional=d.stamp!=='معتمد'&&d.stamp!=='Approved'&&!image?h('p',{class:'mk-copy-custom-stamp'},d.stamp):null;
   return h('article',{class:`mk-copy-paper${isThermal?' mk-copy-roll':''}`},header,testLabel?h('p',{class:'mk-copy-demo'},t.demo):null,meta,table,list,totals,
    d.notes?h('p',{class:'mk-copy-paper-note'},`${t.note}: ${d.notes}`):null,d.footer?h('p',{class:'mk-copy-paper-note'},d.footer):null,optional,
    h('div',{class:'mk-copy-doc-identity'},h('div',{class:'mk-copy-qr-block'},qrSvg(invoiceQR(d.id),t.qr),bidi(d.docNo)),identity),h('div',{class:'mk-copy-fingerprint'},mikyalMark(),h('span',{},t.company)));
 }
 async function draw(){
   const run=++rev;built=null;[btnPrint,btnSave,sharePdf,shareImg,saveSheet].forEach(b=>b.disabled=true);
   for(const [control,val] of [[a4,!isThermal],[roll,isThermal]])control.setAttribute('aria-pressed',String(val));
   if(!valid())return;
   note.textContent=t.wait;sheetFile.replaceChildren(glyph('receipt'),h('div',{},h('strong',{},t.sale,' ',bidi(d.docNo)),h('small',{},isThermal?t.thermal:'PDF · A4')));
   // Coalesce duplicate assets into the same lazy module load.
   try {
    const [{renderCopyPages,pdfFromPages,readyPaperFont,encodeCanvas},marks]=await Promise.all([import('./mikyal-copy-paper.js'),import('./mikyal-copy-marks.js')]);
    if(disposed||run!==rev)return;
    await readyPaperFont();
    if(disposed||run!==rev)return;if(!fresh()){blocked();return;}
    paperSlot.replaceChildren(basePreview(marks));
    const pages=renderCopyPages(d,t,dir,isThermal,{signatureImage:image,testLabel});
    const [pdf,png]=await Promise.all([pdfFromPages(pages,isThermal),pages.length===1?encodeCanvas(pages[0]):null]);
    if(disposed||run!==rev)return;if(!fresh()){blocked();return;}
    built={pages,pdf:new File([pdf],`${docName}.pdf`,{type:pdf.type}),png:png?new File([png],`${docName}.png`,{type:png.type}):null};
    note.textContent='';sheetNote.textContent=pages.length>1?t.multi:'';[btnPrint,btnSave,sharePdf,saveSheet].forEach(b=>b.disabled=false);shareImg.disabled=!built.png;
    dialog.dataset.pages=String(pages.length);
   } catch {if(!disposed&&run===rev){note.textContent=t.error;sheetNote.textContent=t.error;}}
 }
 dialog.append(h('div',{class:'mk-copy-chrome'},h('div',{class:'mk-copy-mast'},h('div',{},h('span',{class:'mk-copy-mark'},mikyalMark()),t.company),button(t.close,()=>dialog.close(),{name:'x',className:'mk-copy-close'})),
  h('div',{class:'mk-copy-body'},h('div',{class:'mk-copy-title'},h('h2',{id:'mk-copy-title'},t.heading),h('span',{},t.reg)),
    h('p',{class:'mk-copy-lead'},bidi(d.docNo),' · ',t.lead),h('div',{class:'mk-copy-actions'},btnShare,btnSave,btnPrint),note,
    h('div',{class:'mk-copy-switch-row'},h('h3',{},t.preview),h('div',{class:'mk-copy-toggle'},a4,roll)),paperSlot)));
 sheet.append(h('div',{class:'mk-copy-sheet-head'},h('h2',{id:'mk-copy-share-title'},t.shareTitle),button(t.cancel,()=>sheet.close())),sheetFile,sharePdf,shareImg,saveSheet,sheetNote,h('p',{class:'mk-copy-privacy'},t.privacy));
 host.append(dialog,sheet);
 const expire=window.setTimeout(blocked,maxAge);
 window.addEventListener('offline',blocked,opts);
 const cleanup=()=>{if(disposed)return;disposed=true;built=null;onCleanup?.();window.clearTimeout(expire);life.abort();if(sheet.open)sheet.close();sheet.remove();dialog.remove();};
 dialog.addEventListener('close',cleanup,{once:true});
 signal?.addEventListener('abort',()=>{if(dialog.open)dialog.close();cleanup();},{once:true,signal:life.signal});
 dialog.showModal();draw();return dialog;
}
