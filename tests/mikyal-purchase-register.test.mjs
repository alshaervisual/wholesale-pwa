import test from 'node:test';
import assert from 'node:assert/strict';
import { purchaseRangeLabel, purchaseRegisterRows } from '../js/mikyal-purchase-register.js';

const period={from:'2026-12-01',to:'2026-12-19'};
test('exact date range including both boundaries and invalid Gregorian dates',()=>{
  assert.equal(purchaseRangeLabel(period.from,period.to),'من 1 إلى 19 ديسمبر 2026');
  assert.equal(purchaseRangeLabel('2026-12-19','2026-12-19'),'19 ديسمبر 2026');
  assert.equal(purchaseRangeLabel('2026-11-30','2026-12-01'),'من 30 نوفمبر 2026 إلى 1 ديسمبر 2026');
  assert.equal(purchaseRangeLabel('2026-02-30','2026-03-02'),'');
  assert.equal(purchaseRangeLabel('2026-12-09','2026-12-01'),'');
});
test('keeps server invoice total and outstanding, including real zero and negative; missing is not zero',()=>{
  const doc=(id,date,total,outstanding)=>({id,date,doc_no:'P-'+id,total,outstanding});
  const x=purchaseRegisterRows([doc('start','2026-12-01','120.00','0'),doc('end','2026-12-19',99,-1),doc('missing','2026-12-18',null,''),doc('outside','2026-12-20',99,5),doc('start','2026-12-01',99,5),doc('bad','2026-12-00',1,2)],period);
  assert.deepEqual(x.map(r=>[r.id,r.total,r.outstanding]),[['start',120,0],['end',99,-1],['missing',null,null]]);
  assert.throws(()=>purchaseRegisterRows({error:'not an array'},period));
  assert.equal(purchaseRegisterRows(Array.from({length:20},(_,i)=>doc(String(i),'2026-12-01',2,1)),period).length,15);
});
