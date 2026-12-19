import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedPurchaseDetail} from '../js/mikyal-purchase-detail.js';
import {purchaseRevisionRows} from '../js/mikyal-purchase-register.js';
const biz='fixture business', id='953ffcbe-99a2-4d14-ab1c-311bb8844042',old='c3206d3e-0a18-45fe-a517-a29dd8e85108';
const detail={id,kind:'purchase',doc_no:'P-00322',party:'Fixture Supplier',party_id:'other-id',date:'2026-12-19',total:276,outstanding:196,supplier_invoice_no:'SUP-216',items:[{line_id:'fixture-line',name:'Rice',unit:'Carton',qty:2,price:138,discount:0,total:276}]};
const meta={id,business_id:biz,doc_no:detail.doc_no,currency_code:'EUR',status:'posted',superseded_by:null};
test('detail uses historical document currency and keeps supplier reference separate',()=>{
  assert.equal(verifiedPurchaseDetail(id,biz,detail,[meta]).currency,'EUR');
  assert.equal(verifiedPurchaseDetail(id,biz,detail,[meta]).supplier_invoice_no,'SUP-216');
  for(const change of [{business_id:'wrong'},{status:'draft'},{doc_no:'P-00326'},{superseded_by:id},{currency_code:null}])assert.throws(()=>verifiedPurchaseDetail(id,biz,detail,[{...meta,...change}]));
  assert.throws(()=>verifiedPurchaseDetail(id,biz,{...detail,items:[]},[meta]));
});
test('register labels only checked successor links, retains current and old rows in returned order',()=>{
  const docs=[{id,doc_no:detail.doc_no},{id:old,doc_no:'P-00322~1'}],prev={...meta,id:old,doc_no:'P-00322~1',superseded_by:id};
  assert.deepEqual(purchaseRevisionRows(docs,[prev,meta],biz).map(r=>r.revision),['current','old']);
  assert.deepEqual(purchaseRevisionRows(docs,[meta],biz).map(r=>r.revision),['current','unknown']);
  assert.deepEqual(purchaseRevisionRows(docs,[meta,{...prev,doc_no:'changed since read'}],biz).map(r=>r.revision),['current','unknown']);
  assert.throws(()=>purchaseRevisionRows(docs,[meta,{...prev,business_id:'wrong business'}],biz));
  assert.throws(()=>purchaseRevisionRows(docs,[meta,meta],biz));
});
