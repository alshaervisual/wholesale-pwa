import {h} from './util.js';
import {iconEl as icon} from './icons.js';
import {download,toCsv,toXlsx} from './export.js';
import {readyPaperFont,pdfFromPages,encodeCanvas} from './mikyal-copy-paper.js';

const safeCsv=v=>typeof v==='string'&&/^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(v)&&!/^[-+]?\d+\.\d+$/u.test(v)?"'"+v:v;
export const reportSheetRows=model=>[[model.business],[model.title],...model.scope.map(v=>[v]),...model.totals,[...model.columns],...model.rows];
export const reportCsv=model=>toCsv(reportSheetRows(model).map(r=>r.map(safeCsv)));
const btn=(label,fn,id,glyph)=>h('button',{type:'button',class:'mp-outline',id,onclick:fn},glyph?icon(glyph):null,label);

function renderPages(model){
  const width=794,height=1122,left=42,right=width-left,inner=right-left,maxY=height-58;
  const pages=[];let c,y;
  const font=(size,weight=400)=>`${weight} ${size}px "Mikyal Arabic","Mikyal Inter",sans-serif`;
  function text(v,x,cy,size,weight=400,color='#171b1a',rtl=true){c.font=font(size,weight);c.textBaseline='middle';c.textAlign=rtl?'right':'left';c.direction=rtl?'rtl':'ltr';c.fillStyle=color;c.fillText(v,x,cy);}
  function wrap(v,w,size,weight=400){c.font=font(size,weight);return String(v??'').split(/\r?\n/).flatMap(p=>{
    let line='';const out=[];
    for(const token of p.split(/\s+/u)){
      const next=line?line+' '+token:token;
      if(c.measureText(next).width<=w){line=next;continue;}
      if(line)out.push(line);line='';
      for(const ch of Array.from(token)){if(line&&c.measureText(line+ch).width>w){out.push(line);line='';}line+=ch;}
    }
    return [...out,line];
  });}
  const cols=model.columns.length===6?[.14,.16,.23,.21,.15,.11]:model.columns.length===5?[.14,.39,.15,.15,.17]:model.columns.map(()=>1/model.columns.length);
  const marks=cols.map((w,i)=>({at:right-inner*cols.slice(0,i).reduce((a,b)=>a+b,0)-6,w:inner*w-12}));
  function pane(row,heading=false){
    const lines=marks.map(({w},i)=>wrap(row[i],w,12,heading?700:400)),block=9+Math.max(...lines.map(v=>v.length))*18;
    if(!heading&&y+block>maxY)begin(false);
    if(y+block>maxY)throw Error('REPORT_ROW_TOO_TALL');
    c.fillStyle=heading?'#eaf3ee':'#fff';c.fillRect(left,y,inner,block);
    lines.forEach((l,i)=>l.forEach((line,j)=>text(line,marks[i].at,y+11+j*18,12,heading?700:400,heading?'#0c4b3e':'#171b1a')));
    y+=block;c.fillStyle='#d9ddd9';c.fillRect(left,y,inner,1);
  }
  function begin(full){
    if(pages.length>=100)throw Error('REPORT_TOO_MANY_PAGES');
    const page=document.createElement('canvas');page.width=width*2;page.height=height*2;pages.push(page);c=page.getContext('2d');c.scale(2,2);c.fillStyle='white';c.fillRect(0,0,width,height);
    y=40;c.fillStyle='#0c4b3e';c.fillRect(left,y,inner,4);y+=25;
    for(const l of wrap(model.business,inner,15,700)){text(l,right,y,15,700,'#0c4b3e');y+=22;}
    for(const l of wrap(model.title,inner,25,700)){text(l,right,y+4,25,700);y+=33;}
    for(const field of model.scope)for(const l of wrap(field,inner,13)){text(l,right,y,13,400,'#515956');y+=19;}
    if(full)for(const values of model.totals)for(const l of wrap(values.join('  ·  '),inner,14,700)){text(l,right,y,14,700);y+=22;}
    y+=8;if(y>maxY-80)throw Error('REPORT_HEADER_TOO_TALL');pane(model.columns,true);
  }
  begin(true);for(const row of model.rows)pane(row);
  if(!model.rows.length){text('ما في حركات مطابقة لعوامل التصفية.',right,y+20,14);}
  pages.forEach((page,i)=>{c=page.getContext('2d');c.fillStyle='#d9ddd9';c.fillRect(left,height-47,inner,1);text('مكيال',right,height-28,14,700,'#0c4b3e');text(`${i+1} / ${pages.length}`,left,height-28,12,400,'#515956',false);});
  return pages;
}

export async function showReportExport(model,{fresh,signal}){
  if(!fresh()||signal?.aborted)return;
  const notice=h('p',{class:'mp-report-export-note',role:'status'},'جارٍ إعداد الملف…');
  const zoom=btn('تكبير الورقة',()=>{const on=pagesNode.classList.toggle('is-zoom');zoom.setAttribute('aria-pressed',String(on));zoom.textContent=on?'تصغير الورقة':'تكبير الورقة';},'report-preview-zoom');zoom.hidden=true;zoom.setAttribute('aria-pressed','false');
  const summary=h('dl',{class:'mp-report-preview-summary'},model.totals.map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},h('bdi',{},value)))));
  const paper=h('div',{class:'mp-report-paper-pages'}),pagesNode=h('div',{class:'mp-report-paper'},h('div',{class:'mp-report-preview-meta'},model.scope.length?h('p',{},model.scope.join(' · ')):null,summary,zoom),paper);
  const header=h('header',{},h('div',{},h('h2',{id:'report-export-title'},'معاينة التقرير'),h('small',{},model.title)),btn('إغلاق',()=>preview.close(),null,'x'));
  const packet=h('div',{class:'mp-report-export-actions'});
  const preview=h('dialog',{class:'mp-report-export',dir:'rtl','aria-labelledby':'report-export-title'},header,pagesNode,notice,packet);
  const link=(label,fn,id)=>btn(label,()=>{if(!fresh()||signal?.aborted){notice.textContent='النتيجة تغيّرت. أعد فتح المعاينة من التقرير.';return;}fn();},id);
  const xls=link('Excel',()=>download(model.name+'.xlsx',toXlsx(reportSheetRows(model))),'report-xlsx');
  const csv=link('CSV',()=>download(model.name+'.csv',reportCsv(model)),'report-csv');
  const sheetNote=h('p',{role:'status',class:'mp-report-export-note'});
  const files=h('dialog',{class:'mp-picker-sheet mp-report-share',dir:'rtl','aria-labelledby':'report-share-title'},h('header',{},h('h2',{id:'report-share-title'},'مشاركة التقرير'),btn('إلغاء',()=>files.close())),sheetNote);
  const cleanup=()=>{if(files.open)files.close();files.remove();preview.remove();signal?.removeEventListener('abort',onAbort);};
  const onAbort=()=>preview.close();preview.addEventListener('close',cleanup,{once:true});signal?.addEventListener('abort',onAbort,{once:true});
  document.body.append(preview,files);preview.showModal();packet.append(xls,csv);
  try{
    await readyPaperFont('rtl');if(!preview.open||!fresh())throw Error();
    const pages=renderPages(model);const pdf=new File([await pdfFromPages(pages,false)],model.name+'.pdf',{type:'application/pdf'});
    const png=pages.length===1?new File([await encodeCanvas(pages[0])],model.name+'.png',{type:'image/png'}):null;
    if(!preview.open||!fresh())throw Error();
    paper.replaceChildren(...pages);notice.textContent='';zoom.hidden=false;
    const save=()=>download(pdf.name,pdf);
    const print=()=>{
      if(document.querySelector('.mp-report-print'))return;
      const root=h('div',{class:'mp-report-print'},pages.map(page=>{const copy=h('canvas',{width:page.width,height:page.height});copy.getContext('2d').drawImage(page,0,0);return copy;}));
      const dimensions=h('style',{},'@page {size:A4; margin:0}');
      document.body.append(dimensions,root);document.body.classList.add('mp-report-printing');
      const done=()=>{clearTimeout(timer);window.removeEventListener('afterprint',done);root.remove();dimensions.remove();document.body.classList.remove('mp-report-printing');};
      const timer=setTimeout(done,120000);window.addEventListener('afterprint',done,{once:true});try{window.print();}catch{done();}
    };
    const share=file=>{
      if(!fresh()||signal?.aborted){sheetNote.textContent='النتيجة تغيّرت. أعد فتح المعاينة.';return;}
      const fallback=()=>{sheetNote.textContent='المشاركة المباشرة غير متاحة هنا. احفظ الملف وشاركه من جهازك.';};
      try{if(!navigator.share||!navigator.canShare?.({files:[file]})){fallback();return;}navigator.share({title:model.title,files:[file]}).then(()=>files.close()).catch(e=>{if(e?.name!=='AbortError')fallback();});}catch{fallback();}
    };
    files.insertBefore(h('div',{class:'mp-report-share-actions'},btn('مشاركة PDF',()=>share(pdf),'report-share-pdf'),png?btn('مشاركة صورة',()=>share(png),'report-share-image'):h('p',{class:'mp-report-export-note'},'التقرير فيه أكثر من صفحة، شاركه PDF.'),link('حفظ PDF',save,'report-share-save'),png?link('حفظ صورة',()=>download(png.name,png),'report-image-save'):null),sheetNote);
    packet.prepend(link('مشاركة',()=>files.showModal(),'report-share'),link('حفظ PDF',save,'report-pdf'),link('طباعة',print,'report-print'));
  }catch{if(preview.open)notice.textContent=fresh()?'ما قدرنا نجهّز المعاينة أو PDF. جرّب فترة أقصر، أو استخدم Excel أو CSV.':'النتيجة تغيّرت. أعد فتح المعاينة من التقرير.';}
}
