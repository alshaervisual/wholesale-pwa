// Shared read validation without importing rendered report views.
import {statementRange} from './mikyal-product-range.js';

export const countDamageLabels=Object.freeze({damage:'تالف',loss:'فاقد',expiry:'منتهي',breakage:'كسر',theft:'سرقة مسجّلة',other:'حادث آخر',count_increase:'زيادة قيد الجرد'});
export const reportText=v=>typeof v==='string'&&!!v.trim();
export const reportNumber=v=>(typeof v==='number'||typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v));
export const validPartyAccountId = value => typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const types=['customer','supplier','both'];
const numeric = value => (typeof value==='number'||typeof value==='string'&&/^-?\d+(?:\.\d+)?$/.test(value))&&Number.isFinite(Number(value));
export function verifiedPartyAccounts(rows){
  if(!Array.isArray(rows))throw Error('ACCOUNTS_READ_INVALID');
  const ids=new Set();
  return rows.map(row=>{
    if(!row||!validPartyAccountId(row.party_id)||ids.has(row.party_id)||typeof row.name!=='string'||!row.name.trim()||!types.includes(row.type)||!numeric(row.balance)||Math.abs(Number(row.balance))<=0.000001)throw Error('ACCOUNTS_READ_INVALID');
    ids.add(row.party_id);return {...row,balance:Number(row.balance)};
  }).sort((a,b)=>Math.abs(b.balance)-Math.abs(a.balance));
}
export function checkedCountDamage(data,period){
  if(!data||!Array.isArray(data.counts)||!Array.isArray(data.damage))throw Error('INVENTORY_REPORT_BAD');
  const base=r=>r&&reportText(r.product)&&statementRange(r.date,r.date)&&r.date>=period.from&&r.date<=period.to;
  if(!data.counts.every(r=>base(r)&&reportText(r.count_no)&&reportNumber(r.system)&&reportNumber(r.counted)&&reportNumber(r.diff))||!data.damage.every(r=>base(r)&&Object.hasOwn(countDamageLabels,r.type)&&reportNumber(r.qty)&&Number(r.qty)>0&&reportText(r.reason)))throw Error('INVENTORY_ROWS_BAD');
  return {counts:data.counts,damage:data.damage};
}
