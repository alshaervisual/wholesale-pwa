import {test} from 'node:test';
import assert from 'node:assert/strict';
import {saleNumber,saleRegisterRows,saleMetadata,saleDetail,verifiedSaleReceipt,saleReceiptOpen,saleReceiptPath} from '../js/mikyal-sale-register-data.js';
const business='20000000-0000-4000-8000-000000000041',id='20000000-0000-4000-8000-000000000042',party='20000000-0000-4000-8000-000000000043',replacement='20000000-0000-4000-8000-000000000044';
const inv={id,kind:'sale',date:'2026-12-19',doc_no:'S-01042',party:'Shop',party_id:party,total:360,paid:100,outstanding:260,items:[{name:'Rice',unit:'Case',price:120,discount:0,total:360,qty:3}]};
const meta={id,business_id:business,currency_code:'ILS',doc_no:inv.doc_no,document_date:inv.date,customer_id:party,status:'posted',superseded_by:null};
test('register rejects duplicate or out-of-period rows and aliases no currency or amount',()=>{
 assert.deepEqual(saleRegisterRows([inv],'2026-12-19','2026-12-19'),[inv]);
 for(const rows of [[inv,inv],[{...inv,date:'2026-02-30'}],[{...inv,date:'2026-12-20'}],[{...inv,total:true}],[{...inv,outstanding:'1e-8'}]])assert.throws(()=>saleRegisterRows(rows,'2026-12-19','2026-12-19'));
 assert.equal(saleNumber(-12.000001),-12.000001);assert.equal(saleNumber(0),0);assert.equal(saleNumber(null),null);
});
test('metadata checks exact scoped posted identity and only uses its actual currency',async()=>{
 const fake=value=>async(table,filters)=>{const q=new URLSearchParams(filters);assert.equal(table,'sales_invoices');assert.equal(q.get('business_id'),'eq.'+business);assert.equal(q.get('id'),'eq.'+id);return value;};
 assert.equal((await saleMetadata(fake([meta]),business,[inv])).get(id).currency_code,'ILS');
 assert.equal((await saleMetadata(fake([{...meta,doc_no:'S-01042~1'}]),business,[inv])).size,0);
 assert.equal((await saleMetadata(fake([{...meta,customer_id:replacement}]),business,[inv])).size,0);
 for(const bad of [[{...meta,business_id:replacement}],[meta,meta],[{...meta,superseded_by:id}],[{...meta,currency_code:'?'}]])await assert.rejects(()=>saleMetadata(fake(bad),business,[inv]));
});
test('the exact receipt route refuses settled, previous, mismatched or ambiguous invoices',()=>{
 assert.equal(saleDetail(inv,id),inv);assert.throws(()=>saleDetail({...inv,items:[]},id));
 const choice=verifiedSaleReceipt(inv,meta,party,'ILS');assert.equal(saleReceiptPath(choice),`#/finance/customer-receipt/${party}/sale/${id}`);
 for(const value of [verifiedSaleReceipt(inv,{...meta,superseded_by:replacement},party,'ILS'),verifiedSaleReceipt(inv,meta,party,'USD'),verifiedSaleReceipt({...inv,outstanding:0},meta,party,'ILS'),verifiedSaleReceipt(inv,meta,replacement,'ILS'),saleReceiptOpen([inv,inv],choice),saleReceiptOpen([{...inv,doc_no:'S-01042~1'}],choice),saleReceiptOpen([{...inv,id:replacement}],choice)])assert.equal(value,null);
 assert.equal(saleReceiptOpen([inv],choice),inv);
});
