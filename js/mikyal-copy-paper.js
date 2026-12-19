// Isolated sale copy compositor. All three exports use these same pages and figures.
import { code128Widths } from './invoicedoc.js';
import { iconEl as icon } from './icons.js';
import { outDate, outNumber, outQty } from './mikyal-copy-data.js';
const sumNames=['subtotal','discount','total','paid','due'];
const encoder = new TextEncoder();
export const encodeCanvas=(cv,type='image/png')=>new Promise((resolve,reject)=>cv.toBlob(v=>v?resolve(v):reject(new Error('Image export failed')),type,.94));
export async function readyPaperFont(dir){
 const face=dir==='rtl'?'Mikyal Arabic':'Mikyal Inter';
 for(const weight of [400,700]) if(!(await document.fonts.load(`${weight} 14px "${face}"`,dir==='rtl'?'مكيال':'Mikyal')).length)throw new Error('Paper font not ready');
}
const maxPages=100;
export function renderCopyPages(d,t,dir,thermal,{testImage=null,testLabel=false}={}){
 // testImage is injected only by the isolated gallery. The app does not load or store real signatures.
 const W=thermal?302:794,H=thermal?1040:1122,M=thermal?15:54,inner=W-2*M,res=2;
 const ink='#171b1a',dim=thermal?'#343434':'#515956',rule=thermal?'#a6a6a6':'#d9ddd9',green=thermal?'#171717':'#0c4b3e';
 const front=dir==='rtl'?W-M:M,far=dir==='rtl'?M:W-M,edge=dir==='rtl'?'right':'left',other=dir==='rtl'?'left':'right';
 const arFace='"Mikyal Arabic", "Mikyal Inter", sans-serif', enFace='"Mikyal Inter", "Mikyal Arabic", sans-serif';
 const plans=[];let p,x,y;
 const font=(size,weight)=>`${weight} ${size}px ${dir==='rtl'?arFace:enFace}`;
 function txt(v,px,py,size=13,weight=400,color=ink,align=edge,locale=dir,max){
  x.direction=locale;x.textAlign=align;x.textBaseline='middle';x.font=font(size,weight);x.fillStyle=color;
  if(max&&x.measureText(v).width>max){while(size>10&&x.measureText(v).width>max){size--;x.font=font(size,weight);}if(x.measureText(v).width>max)throw Error('Paper item too wide');}
  x.fillText(v,px,py);
 }
 function wrapped(v,max,size,weight=400){
  x.font=font(size,weight);const list=[];
  for(const part of String(v).split(/\r?\n/)){
   let line='';
   for(const word of part.trim().split(/\s+/u)){
    if(!word)continue;const next=line?`${line} ${word}`:word;
    if(x.measureText(next).width<=max){line=next;continue;}
    if(line)list.push(line);line='';
    for(const glyph of Array.from(word)){
     if(line&&x.measureText(line+glyph).width>max){list.push(line);line='';}line+=glyph;
    }
   }
   list.push(line);
  }
  return list;
 }
 function line(yPos,color=rule,width=1){x.strokeStyle=color;x.lineWidth=width;x.beginPath();x.moveTo(M,yPos);x.lineTo(W-M,yPos);x.stroke();}
 function begin(){
   if(plans.length>=maxPages)throw Error('Document exceeds supported pages');
   p=document.createElement('canvas');p.width=W*res;p.height=H*res;x=p.getContext('2d');x.scale(res,res);x.fillStyle='#fff';x.fillRect(0,0,W,H);plans.push({canvas:p,ink:x,footerY:0});y=M;
   line(y,green,3);y+=thermal?11:18;
   const split=thermal?inner:inner*.54;const align=thermal?'center':edge;const at=thermal?W/2:front;
   const nm=wrapped(d.storeName,split,thermal?18:25,700), step=thermal?24:32;
   nm.forEach(s=>{txt(s,at,y+step/2,thermal?18:25,700,green,align);y+=step;});
   for(const value of [d.address,d.phone?`${t.storePhone}: \u2066${d.phone}\u2069`:'']){
    if(!value)continue;
    for(const s of wrapped(value,split,thermal?11:13)){txt(s,at,y+8,thermal?11:13,400,dim,align);y+=17;}
   }
   if(thermal){y+=8;txt(t.sale,W/2,y+8,15,700,ink,'center');y+=23;txt(d.docNo,W/2,y+7,12,700,ink,'center','ltr',inner);y+=18;}
   else {
    txt(t.sale,far,M+32,22,700,ink,other);
    txt(d.docNo,far,M+60,14,700,ink,other,'ltr',inner*.42);
    y=Math.max(y,M+77);
   }
   txt(`${t.currency}: \u2066${d.currency}\u2069`,at,y+8,12,400,dim,align);y+=22;
   if(testLabel){txt(t.demo,W/2,y+8,12,700,dim,'center');y+=24;}
   line(y);y+=8;
   const party=wrapped(`${t.customer}: ${d.party||t.walkin}`,thermal?inner:inner*.62,12,700);
   party.forEach(s=>{txt(s,front,y+8,12,700);y+=18;});
   if(thermal){txt(`${t.date}: \u2066${outDate(d.date)}\u2069`,front,y+8,11,400,dim);y+=19;}
   else txt(`${t.date}: \u2066${outDate(d.date)}\u2069`,far,y-party.length*18+8,12,400,dim,other);
   line(y);y+=9;
   if(y>H/2)throw Error('Store header too long');
 }
 const labels=[t.item,t.unit,t.qty,t.price,t.discount,t.lineTotal];
 const widths=(thermal?[.17,.13,.25,.19,.26]:[.30,.14,.10,.16,.13,.17]).map(v=>v*inner);
 function col(j,align='center'){
  const start=widths.slice(0,j).reduce((n,v)=>n+v,0),shift=align==='center'?widths[j]/2:5;
  return dir==='rtl'?W-M-start-shift:M+start+shift;
 }
 function headings(){
  if(thermal)return;
  x.fillStyle='#edf2ee';x.fillRect(M,y,inner,25);
  labels.forEach((l,j)=>txt(l,col(j,j===0?edge:'center'),y+13,12,700,green,j===0?edge:'center',dir,widths[j]-8));y+=25;
 }
 function ensure(block,items=false){ if(y+block>H-M-30){ finishPage();begin();if(items)headings(); } }
 function finishPage(){plans.at(-1).footerY=thermal?y+15:H-M+4;}
 begin();headings();
 for(const r of d.items){
   const size=thermal?11:13, pad=thermal?14:18, from=thermal?0:1;
   const name=wrapped(r.name,thermal?inner:widths[0]-10,size,700),unit=wrapped(r.unit,widths[thermal?0:1]-7,size,700);
   const h=thermal?name.length*16+Math.max(1,unit.length)*15+26:Math.max(name.length,unit.length)*pad+10;
   ensure(h+3,true);
   if(y+h>H-M-30)throw Error('Invoice line cannot fit on a page');
   if(thermal){name.forEach((s,i)=>txt(s,front,y+10+i*16,size,700));y+=name.length*16;labels.slice(1).forEach((l,j)=>txt(l,col(j),y+8,10,400,dim,'center',dir,widths[j]-3));y+=15;unit.forEach((s,i)=>txt(s,col(0),y+8+i*15,size,700,ink,'center'));}
   else {name.forEach((s,i)=>txt(s,col(0,edge),y+12+i*pad,size,700));unit.forEach((s,i)=>txt(s,col(1),y+12+i*pad,size,400,ink,'center'));}
   [outQty.format(r.qty),...['price','discount','total'].map(k=>outNumber.format(r[k]))].forEach((v,i)=>txt(v,col(from+1+i),y+(thermal?8:12),size,i===3?700:400,ink,'center','ltr',widths[from+1+i]-4));
   y+=thermal?Math.max(1,unit.length)*15+11:h;line(y);y+=2;
 }
 y+=6;
 ensure(thermal?117:150);
 const sumW=thermal?inner:290;const a=thermal?front:dir==='rtl'?M+sumW:W-M-sumW;
 const values=[d.subtotal,d.discount,d.total,d.paid,d.remaining];
 sumNames.forEach((k,i)=>{
  const hot=i===2,colr=hot?green:ink,rh=thermal?22:28;
  if(hot) {x.strokeStyle=rule;x.beginPath();x.moveTo(a,y);x.lineTo(far,y);x.stroke();}
  txt(t[k],a,y+rh/2,hot?15:12,i>=2?700:400,colr,edge);
  txt(`${outNumber.format(values[i])} ${d.currency}`,far,y+rh/2,hot?15:12,i>=2?700:400,colr,other,'ltr',sumW*.52);
  y+=rh;
 });
 for(const v of [d.notes?`${t.note}: ${d.notes}`:'',d.footer,(!testImage&&d.stamp!=='معتمد'&&d.stamp!=='Approved')?d.stamp:'']) if(v){
   y+=6;
   for(const s of wrapped(v,inner,12)){ensure(19);txt(s,front,y+9,12,400,dim);y+=19;}
 }
 const last=thermal?93:125;let extendedSealName=[];
 ensure(last+13);y+=9;line(y);y+=8;
 const r=thermal?28:44, sx=dir==='rtl'?M+r:W-M-r,sy=y+r;
 if(testImage){
   const w=thermal?96:148, h=thermal?37:54; const q=Math.min(w/testImage.naturalWidth,h/testImage.naturalHeight);
   const imageX=dir==='rtl'?M+w/2:W-M-w/2;
   x.drawImage(testImage,imageX-testImage.naturalWidth*q/2,y+6,testImage.naturalWidth*q,testImage.naturalHeight*q);
   txt(t.signature,imageX,y+h+10,thermal?8:11,700,ink,'center');
 }else{
   x.strokeStyle=green;for(const [rw,lw] of [[r,2],[r-4,1]]){x.lineWidth=lw;x.beginPath();x.arc(sx,sy,rw,0,Math.PI*2);x.stroke();}
   const stampName=wrapped(d.storeName,r*1.65,thermal?7:9,700);
   const sealFits=stampName.length<=2;
   if(sealFits)stampName.forEach((s,i)=>txt(s,sx,sy-r*.52+(i-(stampName.length-1)/2)*(thermal?7:9),thermal?7:9,700,green,'center'));
   else txt(t.stamp,sx,sy-r*.52,thermal?7:9,700,green,'center');
   const stampLabel=wrapped(dir==='rtl'?'معتمد':'Approved',r*1.52,thermal?10:14,700);
   const printableStamp=stampLabel.length<=2?stampLabel:[stampLabel[0],stampLabel[1].slice(0,-1)+'…'];
   printableStamp.forEach((s,i)=>txt(s,sx,sy+(i-(printableStamp.length-1)/2)*(thermal?11:16),thermal?10:14,700,green,'center'));
   txt(outDate(d.date),sx,sy+r*.57,thermal?7:9,700,green,'center','ltr');
   if(!sealFits) extendedSealName=wrapped(d.storeName,inner,10,700);
 }
 const code=code128Widths(d.docNo), units=Array.from(code,c=>Number(c)).reduce((n,v)=>n+v,0),barW=thermal?124:226,m=Math.min(thermal?1.4:1.9,barW/(units+20));
 if(m<.52)throw Error('Barcode too wide for this paper');
 let off=dir==='rtl'?W-M-(units+10)*m:M+10*m;x.fillStyle='#000';const barcodeY=y+12;
 Array.from(code).forEach((w,i)=>{const n=Number(w)*m;if(i%2===0)x.fillRect(off,barcodeY,n,thermal?26:36);off+=n;});
 txt(d.docNo,front,barcodeY+(thermal?36:46),thermal?8:10,700,ink,edge,'ltr',barW);
 y+=last;
 for(const part of extendedSealName){ensure(15);txt(part,far,y+7,10,700,green,other);y+=15;}
 finishPage();
 const paths=Array.from(icon('layers').querySelectorAll('path'),e=>new Path2D(e.getAttribute('d')));
 return plans.map(({canvas,ink:ctx,footerY},i)=>{
   x=ctx;const markSize=thermal?14:18;const pos=dir==='rtl'?front-markSize:front;
   x.save();x.translate(pos,footerY-markSize/2);x.scale(markSize/24,markSize/24);x.lineWidth=1.65;x.strokeStyle=green;x.lineCap='round';x.lineJoin='round';paths.forEach(path=>x.stroke(path));x.restore();
   txt(t.company,dir==='rtl'?pos-5:pos+markSize+5,footerY,thermal?10:12,700,green);
   txt(`${t.page} \u2066${i+1}\u2069 ${t.of} \u2066${plans.length}\u2069`,far,footerY,thermal?8:10,400,dim,other);
   if(!thermal)return canvas;
   const crop=document.createElement('canvas');crop.width=canvas.width;crop.height=Math.min(canvas.height,Math.ceil((footerY+16)*res));crop.getContext('2d').drawImage(canvas,0,0);return crop;
 });
}
export async function pdfFromPages(pages,thermal){
 const imgs=await Promise.all(pages.map(p=>encodeCanvas(p,'image/jpeg').then(b=>b.arrayBuffer()).then(b=>new Uint8Array(b))));
 const mm=72/25.4,w=(thermal?80:210)*mm, bytes=[],off=[];let length=0;
 const append=v=>{const a=typeof v==='string'?encoder.encode(v):v;bytes.push(a);length+=a.length;};
 const start=n=>{off[n]=length;append(`${n} 0 obj\n`);};
 const obj=(n,s)=>{start(n);append(s);append('\nendobj\n');};
 append('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
 pages.forEach((p,i)=>{
  const n=3+i*3, im=imgs[i], h=thermal?w*p.height/p.width:297*mm;
  obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(3)} ${h.toFixed(3)}] /Resources << /XObject << /Im ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
  start(n+1);append(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.length} >>\nstream\n`);append(im);append('\nendstream\nendobj\n');
  const draw=`q ${w.toFixed(3)} 0 0 ${h.toFixed(3)} 0 0 cm /Im Do Q`;obj(n+2,`<< /Length ${encoder.encode(draw).length} >>\nstream\n${draw}\nendstream`);
 });
 const xref=length;append(`xref\n0 ${off.length}\n0000000000 65535 f \n`);
 for(let n=1;n<off.length;n++)append(`${String(off[n]).padStart(10,'0')} 00000 n \n`);
 append(`trailer\n<< /Size ${off.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
 return new Blob(bytes,{type:'application/pdf'});
}
