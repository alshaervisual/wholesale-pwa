import {validPartyAccountId as idOk} from './mikyal-party-accounts.js';
import {statementRange} from './mikyal-product-range.js';

const sortKeys=new Set(['newest','oldest','highest','lowest']);
export const reportMoneyCode=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v);
const text=v=>typeof v==='string'&&!!v.trim();
export const reportMicros=v=>{
  const match=/^(-?)(\d{1,14})(?:\.(\d{1,6}))?$/.exec(String(v));
  if(!match)return null;const value=BigInt(match[2])*1000000n+BigInt((match[3]||'').padEnd(6,'0'));
  return typeof v==='number'&&value>BigInt(Number.MAX_SAFE_INTEGER)?null:(match[1]?-value:value);
};
export const reportDecimal=v=>{
  const digits=(v<0n?-v:v).toString().padStart(7,'0');return `${v<0n?'-':''}${digits.slice(0,-6)}.${digits.slice(-6).replace(/0+$/,'').padEnd(2,'0')}`;
};
export const dateText=d=>`\u2066${d}\u2069`;
const bothIds=v=>v===''||idOk(v);
const need=(ok,code)=>{if(!ok)throw Error(code);};
const dateCols={purchase:'document_date',payment:'payment_date'};
export const detailTitle={purchase:'مشتريات الموردين',payment:'دفعات الموردين'};
export const detailCols={purchase:['التاريخ','رقم المستند','المورد','المستودع','المبلغ','العملة'],payment:['التاريخ','رقم المستند','المورد','الصندوق','المبلغ','العملة']};
export const sortNames={newest:'الأحدث أولاً',oldest:'الأقدم أولاً',highest:'أعلى مبلغ أولاً',lowest:'أقل مبلغ أولاً'};
export function verifyDetailFilter(kind,f){
  need(Object.hasOwn(dateCols,kind)&&f&&statementRange(f.from,f.to)&&bothIds(f.supplier)&&bothIds(f.place)&&sortKeys.has(f.sort),'REPORT_FILTER_INVALID');
  return {from:f.from,to:f.to,supplier:f.supplier,place:f.place,sort:f.sort};
}
// Read to an empty cursor page. A shorter page may be a server-enforced cap, not exhaustion.
async function pages(select,table,scope,verify,signal){
  const out=[];let cursor='';
  for(let n=0;n<64;n++){
    signal?.throwIfAborted();
    const rows=await select(table,new URLSearchParams({...scope,order:'id.asc',limit:'250',...(cursor?{id:'gt.'+cursor}:{})}).toString(),{signal});
    signal?.throwIfAborted();
    need(Array.isArray(rows)&&rows.length<=250,'REPORT_PAGE_INVALID');if(!rows.length)return out;
    for(const row of rows){need(row&&idOk(row.id)&&row.id>cursor&&verify(row),'REPORT_ROW_INVALID');cursor=row.id;out.push(row);}
  }
  throw Error('REPORT_RESULT_TOO_WIDE');
}
export async function supplierReportChoices(select,biz,kind,signal){
  const base={business_id:'eq.'+biz};
  const supplier=p=>p.business_id===biz&&text(p.name)&&['supplier','both'].includes(p.party_type);
  const place=p=>p.business_id===biz&&text(p.name);
  const [suppliers,places]=await Promise.all([
    pages(select,'parties',{...base,select:'id,business_id,name,party_type',party_type:'in.(supplier,both)'},supplier,signal),
    pages(select,kind==='purchase'?'warehouses':'cash_accounts',{...base,select:'id,business_id,name'},place,signal),
  ]);
  const list=rs=>new Map(rs.sort((a,b)=>a.name.localeCompare(b.name,'ar')||a.id.localeCompare(b.id)).map(r=>[r.id,r.name]));
  return {suppliers:list(suppliers),places:list(places)};
}
export async function supplierReportRows(select,biz,kind,requested,choices,signal){
  const f=verifyDetailFilter(kind,requested),date=dateCols[kind],buy=kind==='purchase', p=buy?'supplier_id':'party_id',place=buy?'warehouse_id':'cash_account_id',val=buy?'grand_total':'amount';
  need((!f.supplier||choices.suppliers.has(f.supplier))&&(!f.place||choices.places.has(f.place)),'REPORT_SELECTION_UNKNOWN');
  const scope={business_id:'eq.'+biz,and:`(${date}.gte.${f.from},${date}.lte.${f.to})`,status:'eq.posted',...(f.supplier?{[p]:'eq.'+f.supplier}:{}),...(f.place?{[place]:'eq.'+f.place}:{}),...(buy?{superseded_by:'is.null'}:{ledger:'eq.supplier',direction:'eq.out',reversal_of:'is.null'}),
    select:`id,business_id,${p},${place},${date},doc_no,${val},currency_code,status,${buy?'superseded_by':'ledger,direction,reversal_of'}`};
  const accept=r=>r.business_id===biz&&statementRange(r[date],r[date])&&r[date]>=f.from&&r[date]<=f.to&&r.status==='posted'&&text(r.doc_no)&&reportMoneyCode(r.currency_code)&&
    choices.suppliers.has(r[p])&&choices.places.has(r[place])&&(!f.supplier||r[p]===f.supplier)&&(!f.place||r[place]===f.place)&&
    (buy?r.superseded_by===null:r.ledger==='supplier'&&r.direction==='out'&&r.reversal_of===null)&&reportMicros(r[val])!==null&&(buy?reportMicros(r[val])>=0n:reportMicros(r[val])>0n);
  const raw=await pages(select,buy?'purchase_invoices':'payments',scope,accept,signal);
  const rows=raw.map(r=>({id:r.id,date:r[date],doc:r.doc_no,supplier:choices.suppliers.get(r[p]),place:choices.places.get(r[place]),amount:reportMicros(r[val]),currency:r.currency_code}));
  const amountSort=f.sort==='highest'||f.sort==='lowest';
  rows.sort((a,b)=>{
    if(amountSort){const byCurrency=a.currency.localeCompare(b.currency);if(byCurrency)return byCurrency;if(a.amount!==b.amount)return (a.amount<b.amount?-1:1)*(f.sort==='highest'?-1:1);}
    return (a.date.localeCompare(b.date)*(f.sort==='oldest'?1:-1))||a.id.localeCompare(b.id);
  });
  const totals=new Map();for(const r of rows)totals.set(r.currency,(totals.get(r.currency)||0n)+r.amount);
  return {rows,totals};
}
