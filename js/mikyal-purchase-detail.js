import {h} from './util.js';
import {iconEl as icon} from './icons.js';

const amount = v => (typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(Number(v));
const validId = value => typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const text = v => typeof v==='string'&&!!v.trim();
const moneyFormat = new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
const qtyFormat = new Intl.NumberFormat('en',{maximumFractionDigits:6});
const dateFormat = new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const isoDate = d => typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;

export function verifiedPurchaseDetail(id,biz,inv,rows){
  const row=Array.isArray(rows)&&rows.length===1&&rows[0];
  if(!row||row.id!==id||row.business_id!==biz||row.status!=='posted'||!(/^[A-Z]{3}$/.test(row.currency_code||''))||row.doc_no!==inv?.doc_no||!(row.superseded_by===null||validId(row.superseded_by)&&row.superseded_by!==id))throw Error('DETAIL_UNVERIFIED');
  if(inv.id!==id||inv.kind!=='purchase'||!text(inv.doc_no)||!text(inv.party)||!text(inv.party_id)||!isoDate(inv.date)||!amount(inv.total)||!amount(inv.outstanding)||!Array.isArray(inv.items)||!inv.items.length||!(inv.supplier_invoice_no==null||typeof inv.supplier_invoice_no==='string'))throw Error('DETAIL_INVALID');
  const ids=new Set();
  for(const r of inv.items){if(!r||!text(r.line_id)||ids.has(r.line_id)||!text(r.name)||!text(r.unit)||![r.qty,r.price,r.discount,r.total].every(amount))throw Error('DETAIL_LINES_INVALID');ids.add(r.line_id);}
  return {...inv,currency:row.currency_code,superseded_by:row.superseded_by};
}
export const detailMoney=(n,currency)=>h('bdi',{dir:'ltr'},moneyFormat.format(Number(n)),' ',h('small',{class:'mp-currency'},currency));
export const detailDate=d=>dateFormat.format(new Date(d+'T12:00:00Z'));

export function purchaseDetailView(inv,{pay,actions,oldNote}){
  const money=n=>detailMoney(n,inv.currency);
  const pair=(label,value)=>h('div',{},h('dt',{},label),h('dd',{},value));
  const section=(label,body)=>h('section',{},h('div',{class:'mp-section-name'},h('h2',{},label)),body);
  const ref=inv.supplier_invoice_no?.trim();
  return h('div',{id:'invoice',class:'mp-detail'},
    h('dl',{class:'mp-metrics'},pair('إجمالي الفاتورة',money(inv.total)),pair('المتبقي على الفاتورة',money(inv.outstanding))),
    section('بيانات المستند',h('dl',{class:'mp-detail-rows'},pair('الجهة',inv.party),pair('رقم الفاتورة',h('bdi',{dir:'ltr'},inv.doc_no)),pair('تاريخ الفاتورة',detailDate(inv.date)),pair('مرجع المورد',ref?h('bdi',{dir:'ltr'},ref):h('span',{class:'muted'},'ما في مرجع مضاف')))),
    section('بنود الفاتورة',h('div',{class:'mp-detail-rows'},inv.items.map(row=>h('article',{class:'mp-detail-line'},h('div',{class:'mp-board-line-head'},h('strong',{},row.name),money(row.total)),h('p',{},qtyFormat.format(row.qty)+' '+row.unit,' · ',money(row.price),' للوحدة',Number(row.discount)>0?[' · خصم ',money(row.discount)]:null))))),
    h('p',{class:'mp-info'},icon('info'),'الباقي ممكن يقل بسبب مرتجع أو تعديل بالحساب، مش بس بسبب دفعة.'),oldNote,
    h('div',{class:'mp-detail-actions'},pay,actions));
}
