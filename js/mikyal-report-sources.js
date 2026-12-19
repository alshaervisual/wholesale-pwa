import {validPartyAccountId as idOk,verifiedPartyAccounts} from './mikyal-party-accounts.js';
import {statementRange} from './mikyal-product-range.js';
import {checkedCountDamage} from './mikyal-inventory-reports.js';
const moneyCode=x=>typeof x==='string'&&/^[A-Z]{3}$/.test(x);
const text=x=>typeof x==='string'&&!!x.trim();
const need=(ok,name)=>{if(!ok)throw Error(name);};
function micros(raw){
  const x=typeof raw==='number'&&Number.isFinite(raw)?String(raw):raw;if(typeof x!=='string')return null;
  const m=/^(-?)(\d+)(?:\.(\d{1,6}))?$/.exec(x);if(!m)return null;
  return (m[1]? -1n:1n)*(BigInt(m[2])*1000000n+BigInt((m[3]||'').padEnd(6,'0')));
}
function finiteAmount(n){need(n!==null&&n<=BigInt(Number.MAX_SAFE_INTEGER)&&n>=BigInt(Number.MIN_SAFE_INTEGER),'REPORT_AMOUNT_RANGE');return Number(n)/1000000;}
export async function postedPurchaseTotal(select,business,range,opts){
  need(moneyCode(business?.currency)&&statementRange(range?.from,range?.to),'PURCHASE_SCOPE');
  const scope={select:'id,business_id,document_date,status,superseded_by,grand_total,currency_code',business_id:'eq.'+business.id,and:'(document_date.gte.'+range.from+',document_date.lte.'+range.to+')',status:'eq.posted',superseded_by:'is.null',order:'id.asc',limit:'500'};
  let total=0n,last='';
  for(let page=0;page<20;page++){
    const rows=await select('purchase_invoices',new URLSearchParams({...scope,...(last?{id:'gt.'+last}:{})}).toString(),opts);
    need(Array.isArray(rows)&&rows.length<=500,'PURCHASE_ROWS');
    for(const r of rows){
      const amount=micros(r?.grand_total),id=r?.id?.toLowerCase?.();
      need(idOk(id)&&id>last&&r.business_id===business.id&&r.status==='posted'&&r.superseded_by===null&&r.currency_code===business.currency&&statementRange(r.document_date,r.document_date)&&r.document_date>=range.from&&r.document_date<=range.to&&amount!==null&&amount>=0n,'PURCHASE_ROW_SCOPE');
      total+=amount;last=id;
    }
    if(rows.length<500)return finiteAmount(total);
  }
  throw Error('REPORT_WIDER_THAN_LIMIT');
}
const documentKinds={
 sale:{table:'sales_invoices',party:'customer_id',allowed:['customer','both'],route:'#/sales/detail/'},
 purchase:{table:'purchase_invoices',party:'supplier_id',allowed:['supplier','both'],route:'#/purchases/detail/'},
};
export async function latestPostedDocument(select,business,kind,opts){
  const src=documentKinds[kind];need(!!src,'HOME_DOC_KIND');
  const join=`parties!${src.table}_${src.party}_business_id_fkey(id,business_id,name,party_type)`;
  const query={select:`id,business_id,doc_no,document_date,posted_at,status,superseded_by,currency_code,grand_total,${src.party},${join}`,business_id:'eq.'+business.id,status:'eq.posted',superseded_by:'is.null',posted_at:'not.is.null',order:'posted_at.desc,id.desc',limit:'1'};
  const rows=await select(src.table,new URLSearchParams(query).toString(),opts);need(Array.isArray(rows)&&rows.length<=1,'HOME_DOC_ROWS');if(!rows.length)return null;
  const x=rows[0],p=x?.parties,party=x?.[src.party],d=micros(x?.grand_total);
  need(x&&idOk(x.id)&&x.business_id===business.id&&x.status==='posted'&&x.superseded_by===null&&text(x.doc_no)&&statementRange(x.document_date,x.document_date)&&text(x.posted_at)&&Number.isFinite(Date.parse(x.posted_at))&&moneyCode(x.currency_code)&&d!==null&&d>=0n,'HOME_DOC_SOURCE');
  if(!(kind==='sale'&&party===null&&p===null))need(idOk(party)&&p?.id===party&&p.business_id===business.id&&text(p.name)&&src.allowed.includes(p.party_type),'HOME_DOC_PARTY');
  return {kind,id:x.id,code:x.doc_no,party:p?.name??null,date:x.document_date,posted:x.posted_at,currency:x.currency_code,total:finiteAmount(d),href:src.route+encodeURIComponent(x.id)};
}
export function homeBalances(data){const list=verifiedPartyAccounts(data);let receivable=0n,payable=0n;for(const x of list){const raw=micros(x.balance);need(raw!==null,'HOME_BALANCE_NUM');if(raw>0n)receivable+=raw;else payable-=raw;}return {receivable:finiteAmount(receivable),payable:finiteAmount(payable)};}
export function homeStockActivity(raw,range){const r=checkedCountDamage(raw,range);return {counts:r.counts.length,damage:r.damage.length};}
