import {latin} from './fields.js';

export const previewNumber=value=>{
  if(typeof value==='number')return Number.isFinite(value)&&value>=0?value:null;
  if(typeof value!=='string')return null;
  const s=latin(value).trim();
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))return null;
  const n=Number(s.replace(/,/g,''));return Number.isFinite(n)?n:null;
};
const round=n=>Number.isFinite(n)&&Math.abs(n)<1e12?Math.round(n*1e6)/1e6:null;
export const sameUnits=(first,second)=>first.length===second.length&&first.every(u=>second.some(v=>u.id===v.id&&u.is_base===v.is_base&&Number(u.conversion_to_base)===Number(v.conversion_to_base)));
export function countValueLine(units, parts, averageCost){
  if(!Array.isArray(units)||!parts)return null;
  const ref=new Map(units.map(u=>[u.id,u]));let quantity=0,retail=0,priceMissing=false,any=false;
  for(const [id,raw] of Object.entries(parts)){
    if(raw===''||raw==null)continue;
    const u=ref.get(id),n=previewNumber(raw),factor=previewNumber(u?.conversion_to_base);
    if(!u||n===null||!factor)return null;
    any=true;quantity+=n*factor;
    if(n>0){const p=previewNumber(u.default_sale_price);if(p===null)priceMissing=true;else retail+=n*p;}
  }
  if(!any||(quantity=round(quantity))===null)return null;
  const baseCost=previewNumber(averageCost);
  return {quantity,cost:quantity===0?0:baseCost===null?null:round(quantity*baseCost),retail:priceMissing?null:round(retail)};
}
export function countValueTotals(lines){
  const rows=lines.filter(Boolean);
  const total=key=>{const values=rows.map(r=>r[key]).filter(n=>n!==null);return {amount:values.length?round(values.reduce((a,n)=>a+n,0)):null,missing:rows.length-values.length};};
  return {count:rows.length,cost:total('cost'),retail:total('retail')};
}
// Count residual only: confirmed stock already reflects any posted sales and other movements.
export function stockoutEstimate({marked,counted,confirmed,price,averageCost}){
  const q=previewNumber(confirmed),p=previewNumber(price),c=previewNumber(averageCost);
  if(!marked||counted!==0||q===null)return null;
  const revenue=q===0?0:p===null?null:round(q*p),capital=q===0?0:c===null?null:round(q*c);
  const delta=revenue===null||capital===null?null:round(revenue-capital);
  return {quantity:q,revenue,capital,profit:delta===null?null:Math.max(delta,0),loss:delta===null?null:Math.max(-delta,0),margin:delta!==null&&revenue>0?round(delta/revenue*100):null};
}
