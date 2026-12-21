import {h,fmt,loadingSkeleton} from './util.js';
import {iconEl as icon} from './icons.js';
import {download,toCsv,toXlsx} from './export.js';
import {pdfFromPages,encodeCanvas} from './mikyal-copy-paper.js';

const safeCsv=v=>typeof v==='string'&&/^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(v)&&!/^[-+]?\d+\.\d+$/u.test(v)?"'"+v:v;
export const reportSheetRows=model=>[[model.business],[model.title],...model.scope.map(v=>[v]),...model.totals,[...model.columns],...model.rows];
export const reportCsv=model=>toCsv(reportSheetRows(model).map(r=>r.map(safeCsv)));
const localeOf=model=>model.locale==='en'?'en':'ar';
const btn=(label,fn,id,glyph)=>h('button',{type:'button',class:'mp-outline',id,onclick:fn},glyph?icon(glyph):null,label);

export async function showReportExport(model,{fresh,signal,businessId,read}){
  if(!fresh()||signal?.aborted)return;
  const lang=localeOf(model),dir=lang==='en'?'ltr':'rtl',T=(ar,en)=>lang==='en'?en:ar;
  const balances=model.visual?.kind==='balances';
  const own=new AbortController(),renderSignal=signal?AbortSignal.any([own.signal,signal]):own.signal;
  const notice=h('p',{class:'mp-report-export-note',role:'status','data-wireframe-status':true},T('جارٍ إعداد الملف…','Preparing the file…'));
  const zoom=btn(T('تكبير الورقة','Zoom in'),()=>{const on=pagesNode.classList.toggle('is-zoom');zoom.setAttribute('aria-pressed',String(on));zoom.textContent=on?T('تصغير الورقة','Zoom out'):T('تكبير الورقة','Zoom in');},'report-preview-zoom');zoom.hidden=true;zoom.setAttribute('aria-pressed','false');
  const summary=h('dl',{class:'mp-report-preview-summary'},model.totals.map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},h('bdi',{dir:balances?'ltr':'auto'},balances?fmt(value,6)+' '+model.visual.company.currency:value)))));
  const loading=loadingSkeleton('detail');
  const paper=h('div',{class:'mp-report-paper-pages'},loading),pagesNode=h('div',{class:'mp-report-paper'},h('div',{class:'mp-report-preview-meta'},h('div',{class:'mrb-preview-context'},h('p',{},balances?[model.visual.summaryScope[0].val,' · ',model.visual.summaryScope[1].val]:model.scope[0]||''),zoom),summary),paper);
  const header=h('header',{},h('div',{},h('h2',{id:'report-export-title'},T('معاينة التقرير','Report preview')),h('small',{dir:'auto'},model.title)),btn(T('إغلاق','Close'),()=>preview.close(),null,'x'));
  const packet=h('div',{class:'mp-report-export-actions'});
  const preview=h('dialog',{class:'mp-report-export mrb-export-preview',dir,lang,'aria-labelledby':'report-export-title'},header,pagesNode,notice,packet);
  const expired=()=>T('النتيجة تغيّرت. أعد فتح المعاينة من التقرير.','The results have changed. Open the preview again from the report.');
  const optionNote=h('p',{role:'status',class:'mp-report-export-note'});
  const link=(label,fn,id,glyph)=>btn(label,()=>{if(!fresh()||signal?.aborted){(options.open?optionNote:files.open?sheetNote:notice).textContent=expired();return;}return fn();},id,glyph);
  const xls=link('Excel',()=>download(model.name+'.xlsx',toXlsx(reportSheetRows(model),T('تقرير','Report'),{rtl:lang==='ar'})),'report-xlsx','layout-grid');
  const csv=link('CSV',()=>download(model.name+'.csv',reportCsv(model)),'report-csv','list');
  const sheetNote=h('p',{role:'status',class:'mp-report-export-note'});
  const files=h('dialog',{class:'mp-picker-sheet mp-report-share',dir,lang,'aria-labelledby':'report-share-title'},h('header',{},h('h2',{id:'report-share-title'},T('مشاركة التقرير','Share report')),btn(T('إلغاء','Cancel'),()=>files.close())),sheetNote);
  const closeOptions=btn('',()=>options.close(),'shared-report-export-close','x');closeOptions.setAttribute('aria-label',T('إغلاق','Close'));
  const choices=h('div',{class:'mk-dock-menu-links mrb-export-options'},xls,csv);
  const options=h('dialog',{id:'report-export-menu',class:'mk-dock-menu mrb-export-sheet',dir,lang,'aria-labelledby':'shared-report-export-heading'},h('header',{class:'mk-dock-menu-head'},h('h2',{id:'shared-report-export-heading'},T('تصدير التقرير','Export report')),closeOptions),choices,optionNote);
  const launch=btn(T('تصدير التقرير','Export report'),()=>{optionNote.textContent='';options.showModal();},'report-export-options','download');
  launch.classList.add('mp-report-main-export');launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-controls',options.id);
  options.addEventListener('click',e=>{if(e.target===options){const r=options.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)options.close();}});
  const cleanup=()=>{own.abort();for(const dialog of [files,options]){if(dialog.open)dialog.close();dialog.remove();}preview.remove();signal?.removeEventListener('abort',onAbort);};
  const onAbort=()=>preview.close();preview.addEventListener('close',cleanup,{once:true});signal?.addEventListener('abort',onAbort,{once:true});
  document.body.append(preview,files,options);preview.showModal();packet.append(launch);
  try{
    const storeRequest=businessId&&read?Promise.resolve().then(()=>read('get_store_settings',{p_business:businessId},{signal:AbortSignal.any([renderSignal,AbortSignal.timeout(2500)])})).catch(()=>null):null;
    const [engine,store]=await Promise.all([import('./mikyal-statement-image.js'),storeRequest]);if(!preview.open||!fresh())throw Error();
    const scoped=store&&(!store.business_id||store.business_id===businessId)?store:null;
    const text=value=>typeof value==='string'&&value.trim()?value:'';
    const issuer={name:text(scoped?.store_name)||text(model.business),phone:text(scoped?.phone),address:text(scoped?.address)};
    if(!issuer.name)throw Error('REPORT_ISSUER_UNAVAILABLE');
    const visual={...model,kind:'report',...model.visual,issuer,lang,T};
    const pages=await engine.statementSharePages(visual,renderSignal);
    const pdf=new File([await pdfFromPages(pages,false)],model.name+'.pdf',{type:'application/pdf'});
    const png=pages.length===1?new File([await encodeCanvas(pages[0])],model.name+'.png',{type:'image/png'}):null;
    if(!preview.open||!fresh())throw Error();
    const previewPages=pages.map((page,i)=>{
      const height=Math.min(page.height,Number(page.dataset.contentHeight)||page.height);
      const crop=h('canvas',{width:page.width,height,'aria-label':T('معاينة الصفحة ','Preview page ')+(i+1),role:'img'});crop.getContext('2d').drawImage(page,0,0);return crop;
    });
    paper.replaceChildren(...previewPages);notice.textContent='';zoom.hidden=false;
    const save=()=>download(pdf.name,pdf);
    const print=()=>{
      if(document.querySelector('.mp-report-print'))return;
      const root=h('div',{class:'mp-report-print'},pages.map(page=>{const copy=h('canvas',{width:page.width,height:page.height});copy.getContext('2d').drawImage(page,0,0);return copy;}));
      document.body.append(root);document.body.classList.add('mp-report-printing');
      const done=()=>{clearTimeout(timer);window.removeEventListener('afterprint',done);root.remove();document.body.classList.remove('mp-report-printing');};
      const timer=setTimeout(done,120000);window.addEventListener('afterprint',done,{once:true});try{window.print();}catch{done();}
    };
    const share=file=>{
      if(!fresh()||signal?.aborted){sheetNote.textContent=T('النتيجة تغيّرت. أعد فتح المعاينة.','The results have changed. Open the preview again.');return;}
      const fallback=()=>{sheetNote.textContent=T('المشاركة المباشرة غير متاحة هنا. احفظ الملف وشاركه من جهازك.','Direct sharing is not available here. Save the file, then share it from your device.');};
      try{if(!navigator.share||!navigator.canShare?.({files:[file]})){fallback();return;}return navigator.share({title:model.title,files:[file]}).then(()=>files.close()).catch(e=>{if(e?.name!=='AbortError')fallback();});}catch{fallback();}
    };
    files.insertBefore(h('div',{class:'mp-report-share-actions'},btn(T('مشاركة PDF','Share PDF'),()=>share(pdf),'report-share-pdf'),png?btn(T('مشاركة صورة','Share image'),()=>share(png),'report-share-image'):h('p',{class:'mp-report-export-note'},T('التقرير فيه أكثر من صفحة، شاركه PDF.','This report has more than one page. Share it as a PDF.')),link(T('حفظ PDF','Save PDF'),save,'report-share-save'),png?link(T('حفظ صورة','Save image'),()=>download(png.name,png),'report-image-save'):null),sheetNote);
    const directShare=link(T('مشاركة','Share'),()=>{if(options.open)options.close();files.showModal();},'report-share','share-2');
    const savePdf=link('PDF',save,'report-pdf','file-text');
    const printAction=link(T('طباعة','Print'),()=>{if(options.open)options.close();print();},'report-print','printer');
    {
      let imageActive=false;
      const image=fmt=>link(fmt.toUpperCase(),async()=>{
        if(imageActive)return;imageActive=true;optionNote.textContent=T('جارٍ تجهيز الصورة…','Preparing the image…');
        try{const blob=await engine.statementImageFile(visual,fmt,renderSignal);if(!options.open||!fresh())return;download(model.name+'.'+fmt,blob);optionNote.textContent=T('بدأ تنزيل الصورة.','Image download started.');}
        catch{if(options.open)optionNote.textContent=T('ما قدرنا ننزّل الصورة. نزّل التقرير كامل بصيغة PDF أو Excel.','Could not download the image. Use PDF or Excel for the complete report.');}finally{imageActive=false;}
      },'report-download-'+fmt,'download');
      choices.append(savePdf,printAction,image('png'),image('svg'),directShare);
    }
  }catch{loading.remove();notice.removeAttribute('data-wireframe-status');if(preview.open)notice.textContent=fresh()?T('ما قدرنا نجهّز المعاينة أو PDF. جرّب فترة أقصر، أو استخدم Excel أو CSV.','Could not prepare the preview or PDF. Try a shorter date range, or use Excel or CSV.'):T('النتيجة تغيّرت. أعد فتح المعاينة من التقرير.','The results have changed. Open the preview again from the report.');}
}
