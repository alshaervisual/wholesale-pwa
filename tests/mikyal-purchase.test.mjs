import test from 'node:test';
import assert from 'node:assert/strict';
import { purchaseIssue, purchaseTotals } from '../js/mikyal-purchase-data.js';
const lines=[{ product_id:'p1',unit_id:'u1',qty:1.5,price:10.25,discount:1.25 },{ product_id:'p2',unit_id:'u2',qty:2,price:5.125,discount:0.25 }];
const payments=[{cash_account_id:'cash',amount:5},{cash_account_id:'bank',amount:6}];
const draft={items:lines,payments,cashIds:new Set(['cash','bank']),warehouseId:'wh',supplierId:'p',date:'2024-02-29',mode:'partial'};
test('uses raw line totals and keeps requested payment separate from remaining',()=>{
  assert.deepEqual(purchaseTotals(lines,payments),{total:24.125,requested:11,remaining:13.125,over:0});
  assert.deepEqual(purchaseTotals(Array.from({length:2},()=>({qty:0.3,price:0.000014,discount:0})),[]),{total:0.000008,requested:0,remaining:0.000008,over:0});
});
test('rejects invalid scope and portions rather than making a new draft payable',()=>{
  assert.equal(purchaseIssue(draft),null);
  assert.equal(purchaseIssue({...draft,date:'2024-02-31'}),'date');
  assert.equal(purchaseIssue({...draft,payments:[{cash_account_id:'other',amount:1}]}),'payment');
  assert.equal(purchaseIssue({...draft,payments:[{cash_account_id:'cash',amount:24.12501}]}),'over');
  assert.equal(purchaseIssue({...draft,items:[{...lines[0],discount:17}]}),'line');
  assert.equal(purchaseIssue({...draft,payments:[],mode:'debt'}),null);
});
