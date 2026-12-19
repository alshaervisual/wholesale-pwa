import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeEdit,restriction,confirmedRevision,allocationRows} from '../js/mikyal-correction-data.js';
import {checkedFinderRows,payState} from '../js/mikyal-invoice-finder.js';
const product='3cd9604b-868f-4685-8703-30e8c287d949',unit='42517d05-c77d-426b-9836-4e4644574167',inv='ec47fb12-7f58-46e2-b612-af4be211bc51',next='3fe83e28-f6f4-4cc7-b6ad-64bcf524df39',all='4aee99dd-839a-4ba7-93ba-588d2898230f',pays='49180a50-85e1-4ef2-9518-1aa84c7a2542';
const row={product_id:product,unit_id:unit,qty:'٣٠',price:'١٠٫٥٠',discount:'0',conv:'1'};
test('correction estimates decimal totals, reallocation cap, unallocated surplus and exact base units',()=>{
 const x=summarizeEdit([row],400,false);assert.equal(x.total,315);assert.equal(x.applied,315);assert.equal(x.unallocated,85);assert.equal(x.due,0);assert.equal(x.quantities.get(product),30);
 const small={...row,qty:'0.000001',price:'0.5'};const y=summarizeEdit([small,small],null,false);assert.equal(y.lines[0].line,.000001);assert.equal(y.total,.000001);assert.equal(y.due,null);
 assert.throws(()=>summarizeEdit([{...row,discount:'400'}],0,false));assert.throws(()=>summarizeEdit([{...row,qty:'0'}],0,false));
});
test('allocations are exact, scoped and include only posted payments',()=>{
 const r={id:all,business_id:'b',sales_invoice_id:inv,allocated_amount:23.5,payment_id:pays,payments:{id:pays,business_id:'b',status:'posted'}};
 assert.equal(allocationRows([r],{id:inv,kind:'sale'},'b'),23.5);assert.equal(allocationRows([{...r,payments:{...r.payments,status:'reversed'}}],{id:inv,kind:'sale'},'b'),0);
 assert.throws(()=>allocationRows([r,{...r}],{id:inv,kind:'sale'},'b'));assert.throws(()=>allocationRows([{...r,business_id:'other'}],{id:inv,kind:'sale'},'b'));
});
test('posted replacement confirmation requires a matching old identity, server response and exact revision',()=>{
 const base={id:inv,doc_no:'S-00001',meta:{status:'posted',edit_revision:1,superseded_by:null}};const n={id:next,doc_no:'S-00001',total:315,meta:{status:'posted',edit_revision:2,supersedes:inv,superseded_by:null}};const response={id:next,replaced:inv,revision:2,doc_no:'S-00001',total:315};
 assert.equal(confirmedRevision(response,base,n),true);assert.equal(confirmedRevision({...response,doc_no:'S-00009'},base,n),false);assert.equal(confirmedRevision(response,base,{...n,meta:{...n.meta,superseded_by:inv}}),false);
 assert.equal(restriction(base,{has_returns:true,consumed:true}),'return');assert.equal(restriction({...base,meta:{...base.meta,superseded_by:next}},{has_returns:true}),'stale');
});
test('finder treats outstanding as balance, even after a return or supplier discount',()=>{
 const date='2026-12-19',range={from:date,to:date};const x={id:inv,doc_no:'S-00001',party:null,date,total:100,outstanding:-10};assert.deepEqual(checkedFinderRows([x],range,'sale'),[x]);assert.equal(payState(x),'paid');assert.throws(()=>checkedFinderRows([x,x],range,'sale'));assert.throws(()=>checkedFinderRows([x],range,'purchase'));
});
