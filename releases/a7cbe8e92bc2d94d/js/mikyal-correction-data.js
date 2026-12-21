import {validPartyAccountId as idOk} from './mikyal-party-accounts.js';
import {statementRange} from './mikyal-product-range.js';
import {kinds,numValid,stringOk} from './mikyal-invoice-finder.js';
export const goodId=idOk;
export const amountOk=v=>numValid(v)&&Number(v)>=0;
export const verifiedRange=d=>!!statementRange(d,d);
export function correctionInvoice(data,meta,business,kind,id){
  if(!Array.isArray(meta)||meta.length!==1)throw Error('CORRECTION_METADATA');const m=meta[0];
  if(!data||m.id!==id||data.id!==id||m.business_id!==business||data.kind!==kind||!stringOk(m.doc_no)||m.doc_no!==data.doc_no||m.document_date!==data.date||!verifiedRange(data.date)||!(/^[A-Z]{3}$/.test(m.currency_code||''))||!['posted','void','draft','reversed'].includes(m.status)||!Number.isInteger(m.edit_revision)||m.edit_revision<0||m.superseded_by!==null&&!idOk(m.superseded_by)||m.supersedes!==null&&!idOk(m.supersedes)||!amountOk(data.total)||!numValid(data.outstanding)||!Array.isArray(data.items)||!(kind==='sale'&&data.party_id===null&&data.party===null)&&(!idOk(data.party_id)||!stringOk(data.party)))throw Error('CORRECTION_INVOICE');
  const ids=new Set();for(const r of data.items){if(!r||!idOk(r.line_id)||ids.has(r.line_id)||!stringOk(r.name)||!stringOk(r.unit)||!amountOk(r.qty)||Number(r.qty)<=0||!amountOk(r.price)||!amountOk(r.total)||!amountOk(r.discount))throw Error('CORRECTION_LINE');ids.add(r.line_id);}
  return {...data,meta:m};
}
export async function readCorrectionInvoice({read,select,business,kind,id,opts}){
  const query=new URLSearchParams({select:'id,business_id,doc_no,document_date,status,currency_code,supersedes,superseded_by,edit_revision',id:'eq.'+id,business_id:'eq.'+business,limit:'2'});
  const [data,meta]=await Promise.all([read('get_invoice',{p_business:business,p_kind:kind,p_id:id},opts),select(kinds[kind].table,query.toString(),opts)]);
  return correctionInvoice(data,meta,business,kind,id);
}
export function editSource(src,inv,biz,kind){
  if(!src||src.id!==inv.id||src.doc_no!==inv.doc_no||src.date!==inv.date||src.party_id!==inv.party_id||Number(src.total)!==Number(inv.total)||src.edit_revision!==inv.meta.edit_revision||src.superseded_by!==inv.meta.superseded_by||!idOk(src.warehouse_id)||typeof src.has_returns!=='boolean'||kind==='purchase'&&typeof src.consumed!=='boolean'||!Array.isArray(src.items)||src.items.length!==inv.items.length)throw Error('EDIT_SOURCE_CHANGED');
  for(const [i,r] of src.items.entries()){const line=inv.items[i];if(!r||!idOk(r.product_id)||!idOk(r.unit_id)||!amountOk(r.qty)||Number(r.qty)!==Number(line.qty)||!amountOk(r.price)||Number(r.price)!==Number(line.price)||!amountOk(r.discount)||Number(r.discount)!==Number(line.discount))throw Error('EDIT_LINES_CHANGED');}
  return src;
}
export function restriction(inv,src){
  if(inv.meta.superseded_by)return 'stale';if(inv.meta.status!=='posted')return 'inactive';if(src?.has_returns)return 'return';if(src?.consumed)return 'consumed';return '';
}
const SCALE=1000000n;
const digits=v=>{const text=String(v??'').replace(/[٠-٩۰-۹]/g,d=>String((d.charCodeAt(0)&15))).replace(/٫/g,'.').trim();const match=/^(\d{1,9})(?:\.(\d{0,6}))?$/.exec(text);if(!match)return null;return BigInt(match[1])*SCALE+BigInt((match[2]||'').padEnd(6,'0'));};
const round6=(v)=>(v+SCALE/2n)/SCALE;
export const fixed6=n=>Number(n)/1e6;
export function summarizeEdit(rows,paid,walkin){
  const lines=[];let gross=0n;const quantities=new Map();
  for(const r of rows){const qty=digits(r.qty),price=digits(r.price),discount=digits(r.discount),conv=digits(r.conv);
    if(!idOk(r.product_id)||!idOk(r.unit_id)||qty===null||qty<=0n||price===null||discount===null||conv===null||conv<=0n)throw Error('EDIT_AMOUNTS_INVALID');
    const lineNet=qty*price-discount*SCALE,line=lineNet<0n?-round6(-lineNet):round6(lineNet),base=round6(qty*conv);if(line<0n||base<=0n)throw Error('EDIT_AMOUNTS_INVALID');gross+=lineNet;
    const vals={product_id:r.product_id,unit_id:r.unit_id,qty:fixed6(qty),price:fixed6(price),discount:fixed6(discount)};
    lines.push({vals,line:fixed6(line),base:fixed6(base)});quantities.set(r.product_id,(quantities.get(r.product_id)||0)+fixed6(base));
  }
  const total=gross<0n?-round6(-gross):round6(gross);
  if(!lines.length||total<0n||total>BigInt(Number.MAX_SAFE_INTEGER))throw Error('EDIT_EMPTY_OR_LIMIT');
  if(paid!==null&&!amountOk(paid))throw Error('EDIT_PAID_INVALID');const newTotal=fixed6(total),applied=walkin?null:paid===null?null:Math.min(newTotal,Number(paid));
  return {items:lines.map(x=>x.vals),lines,total:newTotal,quantities,applied,due:walkin?0:applied===null?null:Math.max(0,newTotal-applied),unallocated:applied===null?null:Math.max(0,Number(paid)-applied)};
}
export function allocationRows(rows,inv,biz){
  if(!Array.isArray(rows)||rows.length>=1000)throw Error('EDIT_ALLOCATIONS_UNVERIFIED');const seen=new Set(),col=inv.kind==='sale'?'sales_invoice_id':'purchase_invoice_id';let paid=0;
  for(const r of rows){const p=r?.payments;if(r?.business_id!==biz||r?.[col]!==inv.id||!idOk(r?.id)||seen.has(r.id)||!amountOk(r.allocated_amount)||!idOk(r.payment_id)||p?.id!==r.payment_id||p?.business_id!==biz||typeof p.status!=='string')throw Error('EDIT_ALLOCATIONS_MISMATCH');seen.add(r.id);if(p.status==='posted')paid+=Number(r.allocated_amount);}
  return paid;
}
export function confirmedRevision(x,old,actual){return actual?.meta.status==='posted'&&actual?.meta.superseded_by===null&&actual?.meta.supersedes===old.id&&actual?.meta.edit_revision===old.meta.edit_revision+1&&x?.id===actual.id&&x?.replaced===old.id&&x?.revision===actual.meta.edit_revision&&x?.doc_no===actual.doc_no&&actual.doc_no===old.doc_no&&amountOk(x.total)&&Number(x.total)===Number(actual.total);}
