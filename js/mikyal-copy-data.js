// A customer-facing copy is made from verified sale data, not the draft or outbox totals.
import { dateValid } from './mikyal-sale-data.js';
const idPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const scalar = value => typeof value==='number' ? value : typeof value==='string'&&/^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
const amount = value => {const n=scalar(value);if(!Number.isFinite(n)||n<0)throw new CopyError('data');return n;};
const text = (value,required=false) => {if(value==null&&!required)return '';if(typeof value!=='string'||(required&&!value.trim()))throw new CopyError('data');return value.trim();};
export class CopyError extends Error { constructor(code) { super(code);this.code=code; } }
export function saleCopyFilters(business,id){
 if(typeof business!=='string'||!business||!/^[\w-]+$/.test(business)||!idPattern.test(id||''))throw new CopyError('data');
 return new URLSearchParams({select:'id,business_id,status,superseded_by,currency_code',business_id:`eq.${business}`,id:`eq.${id}`,limit:'1'}).toString();
}
export function makeSaleCopy({business,id,invoice,rows,store}){
 if(!Array.isArray(rows)||rows.length!==1)throw new CopyError('ineligible');
 const [record]=rows;
 if(record.id!==id||record.business_id!==business||record.status!=='posted'||record.superseded_by!==null)throw new CopyError('ineligible');
 if(invoice?.kind!=='sale'||invoice.id!==id||!dateValid(invoice.date)||!Array.isArray(invoice.items)||!invoice.items.length)throw new CopyError('data');
 if(!store||typeof store.thermal_default!=='boolean')throw new CopyError('settings');
 const currency=record.currency_code;
 if(typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency))throw new CopyError('data');
 const docNo=text(invoice.doc_no,true);
 // The established printed barcode is Code 128-B. Do not encode a different string silently.
 if(!/^[\x20-\x7e]{1,72}$/.test(docNo))throw new CopyError('reference');
 const storeName=text(store.store_name,true);
 return Object.freeze({docNo,date:invoice.date,currency,party:text(invoice.party),notes:text(invoice.notes),
  subtotal:amount(invoice.subtotal),discount:amount(invoice.discount),total:amount(invoice.total),paid:amount(invoice.paid),remaining:amount(invoice.outstanding),
  items:invoice.items.map(i=>({name:text(i.name,true),unit:text(i.unit,true),qty:amount(i.qty),price:amount(i.price),discount:amount(i.discount),total:amount(i.total)})),
  storeName,phone:text(store.phone),address:text(store.address),footer:text(store.invoice_footer),stamp:text(store.stamp_text)||'معتمد',thermalDefault:store.thermal_default});
}
export const outNumber = new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
export const outQty = new Intl.NumberFormat('en',{maximumFractionDigits:6});
export const outDate = iso=>{const [y,m,d]=iso.split('-');return `${d}/${m}/${y}`;};
