import {fmt} from './util.js';
import {mikyalMark} from './mikyal-pilot-ui.js';
import {statementIdentity,statementPattern,issuerDetails} from './mikyal-statement-export-paper.js';
import {encodeCanvas,readyPaperFont,pdfFromPages} from './mikyal-copy-paper.js';

const W=880, M=38, I=W-2*M, maxSvg=100_000, maxCanvas=4096;
const C={paper:'#ffffff',ink:'#171b1a',dim:'#515956',brand:'#006452',rule:'#d9ddd9',tint:'#f6f6f3',head:'#edf1ee',mint:'#e9f5ef',mintRule:'#9bcab8'};
const arabicRange='U+0600-06FF,U+0750-077F,U+0870-08FF,U+200C-200E,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FEFC,U+102E0-102FB,U+10E60-10E7F,U+1EC70-1ECBF,U+1ED00-1ED4F';
const fonts=[['Mikyal Arabic',400,'ibm-plex-sans-arabic-400.woff2',arabicRange],['Mikyal Arabic',700,'ibm-plex-sans-arabic-700.woff2',arabicRange],['Mikyal Inter','400 700','inter-latin.woff2','']];
const base=new URL('../fonts/mikyal/',import.meta.url);
const numericText=value=>typeof value==='number'||/^-?[\d,.]+(?: [A-Z]{3})?$/.test(String(value));
const esc=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/gu,'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const firstDirection=(s,fallback)=>{for(const ch of String(s)){if(/\p{Letter}/u.test(ch))return /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u.test(ch)?'rtl':'ltr';}return fallback;};

// One layout for PNG and SVG. Print stays native so long reports can paginate and its text remains selectable.
function layout(model){
  const {lang,T,company,issuer,account,range,opening,closing,note,columns,rows}=model;
  const snapshot=model.kind==='balances',shared=snapshot||model.kind==='report',title=shared?model.title:T('كشف الحساب','Account statement');
  const en=lang==='en',dir=en?'ltr':'rtl',start=en?'left':'right',end=en?'right':'left';
  const face=en?'"Mikyal Inter","Mikyal Arabic",sans-serif':'"Mikyal Arabic","Mikyal Inter",sans-serif';
  const marks=Array.from(mikyalMark().querySelectorAll('path'),p=>p.getAttribute('d'));
  const cv=document.createElement('canvas'),ctx=cv.getContext('2d');if(!ctx)throw Error('STATEMENT_IMAGE_UNAVAILABLE');
  const shapes=[],font=(size,weight)=>`${weight} ${size}px ${face}`;
  const graphemes=globalThis.Intl?.Segmenter?new Intl.Segmenter(lang,{granularity:'grapheme'}):null;
  const rect=(x,y,w,h,fill,stroke='none',r=0)=>shapes.push({type:'rect',x,y,w,h,fill,stroke,r});
  const txt=(value,x,y,size,weight=400,fill=C.ink,align=start,direction=dir)=>shapes.push({type:'text',value,x,y,size,weight,fill,align,direction});
  const left=(offset,w)=>en?M+offset:W-M-offset-w;
  const at=(offset,w,align)=>left(offset,w)+(align==='right'?w:0);
  const lines=(value,w,size,weight=400)=>{
    const str=String(value??'');if(str.length>12000)throw Error('STATEMENT_IMAGE_TOO_LONG');
    ctx.font=font(size,weight);const fits=v=>ctx.measureText(v).width<=w;
    return str.split(/\r\n|\r|\n/u).flatMap(para=>{
      const out=[];let line='';
      for(const token of para.trim().split(/\s+/u)){
        if(!token)continue;const next=line?line+' '+token:token;if(fits(next)){line=next;continue;}
        if(line)out.push(line);line='';if(fits(token)){line=token;continue;}
        for(const ch of graphemes?Array.from(graphemes.segment(token),v=>v.segment):Array.from(token)){
          if(line&&!fits(line+ch)){out.push(line);line='';}line+=ch;
        }
      }
      return [...out,line];
    });
  };
  const block=(seq,x,y,size,lh,weight,fill,align,direction)=>{seq.forEach((v,j)=>txt(v,x,y+j*lh,size,weight,fill,align,direction));return seq.length*lh;};
  const brandW=49,brandX=left(0,brandW),{brand,description,issuedBy}=statementIdentity(T);rect(brandX,27,brandW,brandW,C.brand,'none',13);shapes.push({type:'logo',x:brandX+10,y:37,paths:marks});
  txt(brand,at(63,330,start),48,23,700);const descLines=lines(description,325,13);
  block(descLines,at(63,325,start),72,13,19,400,C.dim,start,dir);
  const issueX=at(I-367,367,end),issuerLines=lines(issuer.name,365,16,700);
  txt(issuedBy,issueX,45,13,700,C.dim,end);block(issuerLines,issueX,69,16,20,700,C.brand,end,firstDirection(issuer.name,dir));
  let issueY=69+(issuerLines.length-1)*20;
  for(const [label,value,nativeDir] of issuerDetails(issuer,T)){
    const v=label+' '+(nativeDir==='ltr'?'\u2066'+value+'\u2069':value),seq=lines(v,365,13);
    issueY+=16;block(seq,issueX,issueY,13,17,400,C.dim,end,dir);issueY+=(seq.length-1)*17;
  }
  let y=Math.max(92,72+(descLines.length-1)*19+17,issueY+18);rect(M,y,I,1,C.rule);y+=54;
  const titleLines=lines(title,I,37,700);block(titleLines,at(0,I,start),y,37,42,700,C.ink,start,dir);y+=38+(titleLines.length-1)*42;
  if(shared&&!snapshot){
    const fields=model.scope||[];
    if(fields.length){for(const field of fields){const seq=lines(field,I,15,600);y+=block(seq,at(0,I,start),y,15,21,600,C.dim,start,firstDirection(field,dir));}y+=10;}
  }else{
    const settings=snapshot?model.summaryScope.map((field,i)=>({...field,w:[250,362,162][i]})):[{w:250,label:T('الطرف','Account'),val:account},{w:362,label:T('الفترة','Period'),val:'\u2066'+range.from+'\u2069 '+T('إلى','to')+' \u2066'+range.to+'\u2069',direction:dir},{w:162,label:T('العملة','Currency'),val:company.currency,direction:'ltr'}];
    let offset=0,metaHeight=0;for(const {w,label,val,direction} of settings){
      const x=at(offset,w,start);txt(label,x,y,13,700,C.dim);const seq=lines(val,w,17,700);
      metaHeight=Math.max(metaHeight,block(seq,x,y+24,17,21,700,C.ink,start,direction??firstDirection(val,dir)));offset+=w+15;
    }
    y+=27+metaHeight;
  }
  if(!model.continuation){
    const cardW=(I-13)/2,balances=shared?model.totals:[[T('الرصيد الافتتاحي','Opening balance'),opening],[T('الرصيد الختامي','Closing balance'),closing]];
    for(let i=0;i<balances.length;i+=2){
      let pairHeight=88;
      const pair=balances.slice(i,i+2).map(([label,value])=>{
        const shown=(!shared||snapshot)?fmt(value,6)+' '+company.currency:typeof value==='number'?fmt(value,6):value;
        const top=lines(label,cardW-36,15,700),main=lines(shown,cardW-36,shared&&!snapshot?24:30,700);
        if(!shared&&main.length>1)throw Error('STATEMENT_IMAGE_TOO_LONG');
        pairHeight=Math.max(pairHeight,82+(top.length-1)*20+(main.length-1)*29);return [top,main];
      });
      pair.forEach(([top,main],j)=>{
        const x=left(j*(cardW+13),cardW),labelX=start==='right'?x+cardW-18:x+18;
        rect(x,y,cardW,pairHeight,j?C.mint:C.tint,j?C.mintRule:C.rule,12);block(top,labelX,y+27,15,20,700,C.dim,start,dir);
        const value=balances[i+j][1];block(main,labelX,y+64+(top.length-1)*20,shared&&!snapshot?24:30,29,700,j?C.brand:C.ink,start,numericText(value)||!shared?'ltr':firstDirection(value,dir));
      });
      y+=pairHeight+22;
    }
  }
  y+=21;txt(snapshot?T('أرصدة الجهات','Account balances'):shared?T('بيانات التقرير','Report data'):T('حركات الحساب','Account transactions'),at(0,I,start),y,19,700);y+=17;
  const scheme=snapshot?[.56,.20,.24]:shared?({2:[.66,.34],3:[.44,.28,.28],4:[.42,.22,.18,.18],5:[.17,.32,.17,.16,.18],6:[.14,.15,.24,.18,.17,.12]}[columns.length]||columns.map(()=>1/columns.length)):[.18,.43,.12,.12,.15];
  const widths=scheme.map(frac=>frac*I),tail=widths.length-1;
  const cells=widths.map((w,i)=>({offset:widths.slice(0,i).reduce((a,b)=>a+b,0)+10,w:w-20,align:i>=(shared&&widths.length===2?1:2)?end:start}));
  const top=y;
  function row(data,heading=false){
    if(y>maxSvg)throw Error('STATEMENT_IMAGE_TOO_LONG');
    const wrap=cells.map(({w},i)=>lines(data[i],w,heading?14:15,heading||i===tail?700:400));
    const height=17+Math.max(...wrap.map(l=>l.length))*21;rect(M,y,I,height,heading?C.head:'none');
    cells.forEach(({offset,w,align},i)=>block(wrap[i],at(offset,w,align),y+24,heading?14:15,21,heading||i===tail?700:400,i===tail&&!heading?C.brand:heading?C.dim:C.ink,align,heading?dir:shared?(numericText(data[i])?'ltr':firstDirection(data[i],dir)):i===1?firstDirection(data[i],dir):'ltr'));
    y+=height;rect(M,y-1,I,1,C.rule);
  }
  row(columns,true);
  for(const r of rows)row(r.map((v,i)=>shared?(typeof v==='number'?fmt(v,6):v):i<2?v:fmt(v,6)));
  if(!rows.length){y+=30;txt(snapshot?T('ما في أرصدة غير صفرية ضمن عوامل التصفية.','No nonzero balances match these filters.'):shared?T('ما في نتائج مطابقة لعوامل التصفية.','No results match these filters.'):T('ما في حركات مسجّلة لهالفترة.','No movements were posted for this period.'),at(10,I-20,start),y,15,400,C.dim);y+=15;}
  rect(M,top,I,y-top,'none',C.rule);
  if(note){y+=20;rect(M,y,I,1,C.rule);y+=23;y+=block(lines(note,I,13),at(0,I,start),y,13,19,400,C.dim,start,firstDirection(note,dir));}
  const height=y+23;if(height>maxSvg)throw Error('STATEMENT_IMAGE_TOO_LONG');
  return {shapes,lang,face,font,height,title};
}

function drawCanvas(scene,{paperHeight=scene.height,maxRate=2.5}={}){
  const {shapes,font}=scene,height=paperHeight;
  if(height>maxCanvas)throw Error('STATEMENT_PNG_TOO_LONG');
  const rate=Math.min(maxRate,maxCanvas/height,maxCanvas/W),canvas=document.createElement('canvas');
  canvas.width=Math.round(W*rate);canvas.height=Math.round(height*rate);const c=canvas.getContext('2d');if(!c)throw Error('STATEMENT_IMAGE_UNAVAILABLE');
  c.scale(canvas.width/W,canvas.height/height);c.fillStyle=C.paper;c.fillRect(0,0,W,height);
  const weave=statementPattern;
  const strokes=weave.strokes.map(([color,width,d])=>[color,width,new Path2D(d)]);
  c.lineJoin='round';c.lineCap='round';
  for(let y=0;y<height;y+=weave.height){for(let x=0;x<W;x+=weave.width){
    c.save();c.translate(x,y);for(const [color,width,path] of strokes){c.strokeStyle=color;c.lineWidth=width;c.stroke(path);}c.restore();
  }}
  c.lineWidth=1;
  for(const s of shapes){
    if(s.type==='text'){c.font=font(s.size,s.weight);c.textBaseline='alphabetic';c.textAlign=s.align;c.direction=s.direction;c.fillStyle=s.fill;c.fillText(s.value,s.x,s.y);}
    if(s.type==='rect'){c.beginPath();if(s.r)c.roundRect(s.x,s.y,s.w,s.h,s.r);else c.rect(s.x,s.y,s.w,s.h);if(s.fill!=='none'){c.fillStyle=s.fill;c.fill();}if(s.stroke!=='none'){c.strokeStyle=s.stroke;c.stroke();}}
    if(s.type==='logo'){c.save();c.translate(s.x,s.y);c.scale(1.2,1.2);c.strokeStyle='white';c.lineWidth=1.6;c.lineJoin='round';c.lineCap='round';for(const d of s.paths)c.stroke(new Path2D(d));c.restore();}
  }
  return canvas;
}

async function svg(scene,signal){
  const {shapes,height,lang,title,face}=scene;
  const read=async(file)=>{const r=await fetch(new URL(file,base),{signal,mode:'same-origin'});if(!r.ok)throw Error('STATEMENT_IMAGE_FONT_UNAVAILABLE');return r;};
  const rules=fonts.map(async([family,weight,name,range])=>{
    const bytes=new Uint8Array(await (await read(name)).arrayBuffer());if(bytes.length>250_000||bytes[0]!==119||bytes[1]!==79||bytes[2]!==70||bytes[3]!==50)throw Error('STATEMENT_IMAGE_FONT_INVALID');
    let binary='';for(let start=0;start<bytes.length;start+=8192)binary+=String.fromCharCode(...bytes.subarray(start,start+8192));
    return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${btoa(binary)}) format('woff2');${range?'unicode-range:'+range+';':''}}`;
  });
  const legal=['OFL-IBMPlexSansArabic.txt','OFL-Inter.txt'].map(async file=>(await read(file)).text());
  const [css,licenses]=await Promise.all([Promise.all(rules),Promise.all(legal)]);signal?.throwIfAborted();
  const body=shapes.map(s=>{
    if(s.type==='rect')return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r}" fill="${s.fill}" stroke="${s.stroke}"/>`;
    if(s.type==='logo')return `<g transform="translate(${s.x} ${s.y}) scale(1.2)" fill="none" stroke="white" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${s.paths.map(d=>`<path d="${esc(d)}"/>`).join('')}</g>`;
    const anchor=(s.align==='right')===(s.direction==='rtl')?'start':'end';
    return `<text x="${s.x}" y="${s.y}" font-size="${s.size}" font-weight="${s.weight}" fill="${s.fill}" text-anchor="${anchor}" direction="${s.direction}" unicode-bidi="embed">${esc(s.value)}</text>`;
  }).join('');
  const weave=statementPattern;
  const pattern=`<defs><pattern id="mse-pattern" width="${weave.width}" height="${weave.height}" patternUnits="userSpaceOnUse">${weave.strokes.map(([stroke,width,d])=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</pattern></defs>`;
  const doc=`<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${lang}" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" role="img" aria-labelledby="statement-title"><title id="statement-title">${esc(title)}</title><metadata>${esc(licenses.join('\n\n'))}</metadata><style>${css.join('')}</style><rect width="${W}" height="${height}" fill="${C.paper}"/>${pattern}<rect width="${W}" height="${height}" fill="url(#mse-pattern)" aria-hidden="true"/><g font-family="${esc(face)}">${body}</g></svg>`;
  return new Blob([doc],{type:'image/svg+xml;charset=utf-8'});
}

export async function statementImageFile(model,format,signal){
  if(!['png','svg'].includes(format))throw Error('STATEMENT_IMAGE_INVALID_FORMAT');
  await readyPaperFont();signal?.throwIfAborted();
  const scene=layout(model);const blob=await (format==='png'?encodeCanvas(drawCanvas(scene),'image/png'):svg(scene,signal));signal?.throwIfAborted();return blob;
}

// Use the same visual renderer for a portable, paginated sharing PDF; Print remains selectable text.
export async function statementSharePages(model,signal){
  await readyPaperFont();signal?.throwIfAborted();
  const sheet=Math.round(W*297/210),pages=[],all=model.rows;let start=0;
  do{
    signal?.throwIfAborted();if(pages.length===(model.kind?100:16))throw Error('STATEMENT_SHARE_TOO_LONG');
    let low=1,high=Math.min(all.length-start,35),best=0,scene=layout({...model,continuation:start>0,rows:[]});
    if(scene.height>sheet)throw Error('STATEMENT_SHARE_TOO_LONG');
    while(low<=high){const n=Math.floor((low+high)/2),candidate=layout({...model,continuation:start>0,rows:all.slice(start,start+n)});
      if(candidate.height<=sheet){best=n;scene=candidate;low=n+1;}else high=n-1;
    }
    if(all.length&&!best)throw Error('STATEMENT_SHARE_TOO_LONG');
    const canvas=drawCanvas(scene,{paperHeight:sheet,maxRate:1.4});
    if(model.kind){canvas.dataset.contentHeight=String(Math.ceil(canvas.height*scene.height/sheet));if(pages.length%4===3)await new Promise(resolve=>setTimeout(resolve,0));}
    pages.push(canvas);start+=best;
  }while(start<all.length);
  if(model.kind)pages.forEach((page,i)=>{
    const ctx=page.getContext('2d');ctx.save();ctx.setTransform(page.width/W,0,0,page.height/sheet,0,0);ctx.font='600 13px "Mikyal Inter",sans-serif';ctx.direction='ltr';ctx.textAlign=model.lang==='en'?'right':'left';ctx.textBaseline='bottom';ctx.fillStyle=C.dim;
    ctx.fillText(`${i+1} / ${pages.length}`,model.lang==='en'?W-M:M,sheet-9);ctx.restore();
  });
  signal?.throwIfAborted();return pages;
}
export async function statementSharePdf(model,signal){
  const pages=await statementSharePages(model,signal),pdf=await pdfFromPages(pages,false);signal?.throwIfAborted();return pdf;
}
