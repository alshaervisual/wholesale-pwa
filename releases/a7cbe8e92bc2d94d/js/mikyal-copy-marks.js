import qr from './vendor/qrcode-generator.mjs';

// The database guarantees sales_invoices.id as the primary key; doc_no is display-only.
export function invoiceQR(id) {
 if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) throw Error('Missing canonical sale ID');
 const code=qr(0,'M');code.addData(`MIKYAL:SALE:${id.toLowerCase()}`);code.make();return code;
}
const quiet=4;
export function qrSvg(code,label){
 const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 const n=code.getModuleCount(),size=n+2*quiet;
 svg.setAttribute('viewBox',`0 0 ${size} ${size}`);svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.setAttribute('class','mk-copy-qr');svg.setAttribute('shape-rendering','crispEdges');
 const bg=document.createElementNS(ns,'rect');bg.setAttribute('width',size);bg.setAttribute('height',size);bg.setAttribute('fill','#fff');svg.append(bg);
 const cells=[];for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(code.isDark(row,col))cells.push(`M${col+quiet},${row+quiet}h1v1h-1z`);
 path.setAttribute('d',cells.join(''));path.setAttribute('fill','#000');svg.append(path);return svg;
}
export function paperQR(ctx,code,anchor,y,maxWidth,pixelScale,fromRight){
 const n=code.getModuleCount(), modulePx=Math.floor(maxWidth*pixelScale/(n+2*quiet));
 if(modulePx<3)throw Error('QR would be too small to print');
 const step=modulePx/pixelScale,size=(n+2*quiet)*step,x=Math.round((fromRight?anchor-size:anchor)*pixelScale)/pixelScale;
 y=Math.round(y*pixelScale)/pixelScale;ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size);ctx.fillStyle='#000';
 for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(code.isDark(row,col))ctx.fillRect(x+(col+quiet)*step,y+(row+quiet)*step,step,step);
 return size;
}

const s=3,box=120,size=s*box,center=size/2, face='"Mikyal Arabic", "Mikyal Inter", sans-serif';
function font(px){return `700 ${px}px ${face}`;}
const graphemes = v => typeof Intl.Segmenter==='function'
 ? Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(v),x=>x.segment)
 : (v.match(/(?:[^\p{M}]\p{M}*|\p{M}+)/gu)||[]);
function nameParts(value,ctx,available){
 if(ctx.measureText(value).width<=available)return [value];
 const units=graphemes(value);
 const result=[];let current='';for(const unit of units){
  if(current&&ctx.measureText(current+unit).width>available){
   const breakAt=current.lastIndexOf(' ');
   if(breakAt>=0){result.push(current.slice(0,breakAt));current=current.slice(breakAt+1);}else{result.push(current);current='';}
  }
  current+=unit;
 }
 if(current.trim())result.push(current.trim());return result;
}
export function stampCanvas(name,date,dir,color,label){
 const output=document.createElement('canvas');output.width=output.height=size;
 const ctx=output.getContext('2d'), measure=document.createElement('canvas').getContext('2d');
 name=String(name??'').trim().replace(/\s+/gu,' ');
 const angle=2.65;let f=11,names,radii;
 // Prefer one curved line; for longer names use as many as three concentric
 // arcs. Shape each entire Arabic run first, never split it into drawn letters.
 for(;f>=5.5;f-=.5){
  measure.font=font(f);
  const one=measure.measureText(name).width;
  if(one<=angle*46){names=[name];radii=[46];break;}
  if(f>8)continue;
  const two=nameParts(name,measure,angle*37);
  if(two.length<=2){names=two;radii=[47,37];break;}
  if(f>7)continue;
  const three=nameParts(name,measure,angle*29);
  if(three.length<=3){names=three;radii=[48,39,30];break;}
 }
 function fit(value,capacity,start,min){
  value=String(value??'');let px=start;
  for(;px>min;px-=.5){measure.font=font(px);if(measure.measureText(value).width<=capacity)return [value,px];}
  measure.font=font(min);if(measure.measureText(value).width<=capacity)return [value,min];
  const chars=graphemes(value);while(chars.length&&measure.measureText(chars.join('')+'…').width>capacity)chars.pop();
  return [chars.join('').trimEnd()+'…',min];
 }
 // The full legal/store name remains in the invoice header even on unusually long seals.
 if(!names){const short=fit(name,angle*46,9,6);names=[short[0]];radii=[46];f=short[1];}
 ctx.strokeStyle=color;
 for(const [r,w] of [[58,2.6],[54,1]]){ctx.lineWidth=w*s;ctx.beginPath();ctx.arc(center,center,r*s,0,Math.PI*2);ctx.stroke();}
 function nameArc(value,baseline,px,locale){
  const strip=document.createElement('canvas'),g=strip.getContext('2d');g.font=font(px*s);
  const width=Math.ceil(g.measureText(value).width+6*s),height=Math.ceil(px*3*s),textBaseline=px*1.5*s;
  strip.width=width;strip.height=height;g.font=font(px*s);g.textAlign='center';g.textBaseline='alphabetic';g.direction=locale;g.fillStyle=color;g.fillText(value,width/2,textBaseline);
  const src=g.getImageData(0,0,width,height).data;
  const dest=ctx.getImageData(0,0,size,size),out=dest.data;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const dx=x+.5-center,dy=y+.5-center,r=Math.hypot(dx,dy);
   const sy=Math.floor(textBaseline+baseline*s-r);if(sy<0||sy>=height)continue;
   const sx=Math.floor(width/2+Math.atan2(dx,-dy)*baseline*s);if(sx<0||sx>=width)continue;
   const i=4*(sy*width+sx),j=4*(y*size+x),alpha=src[i+3];if(alpha<=out[j+3])continue;
   out[j]=src[i];out[j+1]=src[i+1];out[j+2]=src[i+2];out[j+3]=alpha;
  }
  ctx.putImageData(dest,0,0);
 }
 names.forEach((n,i)=>nameArc(n,radii[i],f,dir));
 // The store name alone follows the ring. Read the approval and date normally.
 const [status,statusPx]=fit(label,86,16,8), [day,dayPx]=fit(date,88,12,8);
 const centerLine=(value,px,offset,locale)=>{
  if(!value)return;
  ctx.direction=locale;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=font(px*s);ctx.fillStyle=color;ctx.fillText(value,center,center+offset*s);
 };
 centerLine(status,statusPx,0,dir);
 centerLine(day,dayPx,17,'ltr');
 return output;
}
