import {dateValid} from './mikyal-sale-data.js';
export const saleId=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export const saleCode=v=>typeof v==='string'&&!!v.trim()&&v.length<=128;
export const saleCurrency=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v);
export const saleNumber=v=>{
 const n=typeof v==='number'||(typeof v==='string'&&/^-?\d+(?:\.\d{1,6})?$/.test(v))?Number(v):NaN;
 return Number.isFinite(n)&&Number.isSafeInteger(Math.round(n*1e6))&&Math.abs(n-Math.round(n*1e6)/1e6)<1e-9?n:null;
};
const partyName=v=>v==null||typeof v==='string';
const statusValues=new Set(['draft','posted','void','reversed']);
export const saleMetaFields='id,business_id,status,superseded_by,currency_code,customer_id,document_date,doc_no';
export function saleRegisterRows(result,from,to){
 if(!Array.isArray(result)||result.length>20)throw Error('SALE_LIST_UNVERIFIED');
 const seen=new Set();
 for(const row of result){
  if(!saleId(row?.id)||seen.has(row.id)||!saleCode(row.doc_no)||!dateValid(row.date)||row.date<from||row.date>to||!partyName(row.party)||![row.total,row.outstanding].every(v=>saleNumber(v)!==null)||saleNumber(row.total)<0)throw Error('SALE_LIST_UNVERIFIED');
  seen.add(row.id);
 }
 return result;
}
export async function saleMetadata(select,business,invoices,options){
 if(!saleId(business)||!Array.isArray(invoices)||!invoices.length||invoices.length>20||!invoices.every(r=>saleId(r.id)))throw Error('SALE_META_SCOPE');
 const ids=new Map(invoices.map(r=>[r.id,r]));
 const params=new URLSearchParams({select:saleMetaFields,business_id:`eq.${business}`,id:ids.size===1?`eq.${invoices[0].id}`:`in.(${[...ids.keys()].join(',')})`});
 const result=await select('sales_invoices',params.toString(),options);
 if(!Array.isArray(result)||result.length>ids.size)throw Error('SALE_META_SCOPE');
 const matched=new Map();
 for(const row of result){
  const inv=ids.get(row?.id);
  if(!inv||matched.has(row.id)||row.business_id!==business||!statusValues.has(row.status)||!saleCurrency(row.currency_code)||!(row.superseded_by===null||saleId(row.superseded_by)&&row.superseded_by!==row.id)||!(row.customer_id===null||saleId(row.customer_id)))throw Error('SALE_META_SCOPE');
  if(row.doc_no!==inv.doc_no||row.document_date!==inv.date)continue;
  if(Object.hasOwn(inv,'party_id')&&row.customer_id!==inv.party_id)continue;
  matched.set(row.id,row);
 }
 return matched;
}
export function saleDetail(result,id){
 if(!saleId(id)||result?.kind!=='sale'||result.id!==id||!saleCode(result.doc_no)||!dateValid(result.date)||!partyName(result.party)||!(result.party_id==null||saleId(result.party_id))||![result.total,result.outstanding,result.paid].every(v=>saleNumber(v)!==null)||saleNumber(result.total)<0||!Array.isArray(result.items)||!result.items.length)throw Error('SALE_DETAIL_UNVERIFIED');
 for(const line of result.items)if(!line||typeof line.name!=='string'||!line.name.trim()||typeof line.unit!=='string'||!line.unit.trim()||![line.qty,line.price,line.total,line.discount].every(v=>saleNumber(v)!==null)||saleNumber(line.qty)<=0||[line.price,line.total,line.discount].some(v=>saleNumber(v)<0))throw Error('SALE_LINE_UNVERIFIED');
 return result;
}
export function verifiedSaleReceipt(inv,meta,party,currency){
 if(!meta||meta.id!==inv.id||meta.status!=='posted'||meta.superseded_by!==null||!saleId(party)||inv.party_id!==party||meta.customer_id!==party||!saleCurrency(currency)||meta.currency_code!==currency||!(saleNumber(inv.outstanding)>0.000001))return null;
 return {id:inv.id,party,code:inv.doc_no,currency};
}
export function saleReceiptOpen(invoices,choice){
 if(!choice||!Array.isArray(invoices))return null;
 const rows=invoices.filter(row=>row?.id===choice.id);
 return rows.length===1&&rows[0].doc_no===choice.code&&dateValid(rows[0].date)&&saleNumber(rows[0].outstanding)>0.000001?rows[0]:null;
}
export const saleReceiptPath=({party,id})=>`#/finance/customer-receipt/${party}/sale/${id}`;
