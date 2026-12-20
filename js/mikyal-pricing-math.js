// Fixed-scale input, exact rational intermediate values, and final display rounding.
const scale=1000000n;
const results=['capital','revenue','profit','markup','margin','unitCost','unitSale'];
export function parsePricingDecimal(value){
  if(value==null)return null;
  const s=String(value).trim().replace(/[٠-٩۰-۹]/g,ch=>String(ch.charCodeAt(0)-(ch<='٩'?0x660:0x6f0))).replace(/٫/g,'.');
  if(!/^(?:\d{1,12}(?:\.\d{0,6})?|\.\d{1,6})$/.test(s))return null;
  const [a,b='']=s.split('.');return BigInt(a||'0')*scale+BigInt(b.padEnd(6,'0'));
}
export function pricingText(n,d,places=6){
  if(typeof n!=='bigint'||typeof d!=='bigint'||d<=0n||!Number.isInteger(places)||places<0||places>6)return null;
  const digit=10n**BigInt(places),abs=n<0n?-n:n,x=(2n*abs*digit+d)/(2n*d);
  const decimal=places?(x%digit).toString().padStart(places,'0').replace(/0+$/,''):'';
  return (n<0n&&x!==0n?'-':'')+(x/digit).toString()+(decimal?'.'+decimal:'');
}
export function productPriceEstimate({buy,sell,packCount,unitsPerPack,sellBy}){
  const b=parsePricingDecimal(buy),s=parsePricingDecimal(sell),p=parsePricingDecimal(packCount),u=parsePricingDecimal(unitsPerPack);
  if(b===null||s===null||p===null||u===null||p<=0n||u<scale||p%scale!==0n||!['pack','unit'].includes(sellBy))return null;
  const packRevenue=s*(sellBy==='unit'?u:scale),packCost=b*scale,totalScale=scale**3n;
  const delta=packRevenue-packCost;
  return {capital:[packCost*p,totalScale],revenue:[packRevenue*p,totalScale],profit:[delta*p,totalScale],markup:packCost>0n?[delta*100n,packCost]:null,margin:packRevenue>0n?[delta*100n,packRevenue]:null,unitCost:[b,u],unitSale:sellBy==='unit'?[s,scale]:[s,u]};
}
export function formatPriceEstimate(values){
  return Object.fromEntries(results.map(key=>[key,values?.[key]?pricingText(...values[key],['margin','markup'].includes(key)?2:6):null]));
}
export function recordedDecimal(value){const parsed=parsePricingDecimal(value);return parsed===null?null:pricingText(parsed,scale,6);}
