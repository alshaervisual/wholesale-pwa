import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decimal,dateValid,saleDraft,salePayments } from '../js/mikyal-sale-data.js';
const product = {id:'p',allow_fractional:false};
const catalog = { byId:{p:product},unitById:{unit:{id:'unit',product_id:'p',conversion_to_base:1}, box:{id:'box',product_id:'p',conversion_to_base:12}} };
const l = { product_id:'p',unit_id:'unit',qty:'1',price:'12.50',discount:'' };
test('Arabic numbers and strict validated dates',()=>{
  assert.equal(decimal('١٬٢٣٤٫٥'),1234.5);
  assert.equal(decimal('۰٫۳۵'),.35);
  for(const malformed of ['','7x','1..2','1,2','-3','1e2','1.1234567']) assert.equal(decimal(malformed),null);
  assert.ok(dateValid('2028-02-29'));assert.ok(!dateValid('2026-02-29'));assert.ok(!dateValid('2026-06-31'));
});
test('Preserves scoped IDs and validates line, fractional policy, discounts and batch override',()=>{
  const d=saleDraft([{...l,unit_id:'box',qty:'0.5'}],'',catalog);
  assert.equal(d.total,6.25);assert.equal(d.items[0].unit_id,'box');
  assert.equal(saleDraft([{...l,qty:'0.5'}],'',catalog).error,'invalidQty');
  assert.equal(saleDraft([{...l,price:''}],'',catalog).error,'invalidPrice');
  assert.equal(saleDraft([{...l,price:'0'}],'',catalog).total,0);
  assert.equal(saleDraft([{...l,unit_id:'other'}],'',catalog).error,'invalidUnit');
  assert.equal(saleDraft([{...l,discount:'15'}],'',catalog).error,'invalidDiscount');
  assert.equal(saleDraft([{...l,batches:[{batch_id:'b',qty_base:2}],reason:'Pick'}],'',catalog).error,'invalidBatch');
  assert.equal(saleDraft([{...l,batches:[{batch_id:'b',qty_base:1}],reason:'Pick'}],'',catalog).items[0].override_reason,'Pick');
});
test('Distributes invoice discount without making a line negative; rounds like post_sale',()=>{
  const d=saleDraft([l,{...l,price:'0.02'},{...l,price:'6.54'}],'15.11',catalog);
  assert.equal(d.total,15.11);assert.ok(d.items.every(x=>x.qty*x.price>=x.discount));
  const frac={...catalog,byId:{p:{...product,allow_fractional:true}}};
  assert.equal(saleDraft([{...l,qty:'0.25',price:'0.000002'}],'',frac).total,.000001);
  assert.equal(saleDraft([l],'12.51',catalog).error,'invalidTarget');
});
test('Uses scoped account IDs; rejects overpayment; supports split and on-account',()=>{
  const account=[{id:'a'},{id:'b'}];
  assert.deepEqual(salePayments('full',[{cash:'a'}],12.5,account),{payments:[{cash_account_id:'a',amount:12.5}],paid:12.5});
  assert.deepEqual(salePayments('debt',[],12.5,account),{payments:[],paid:0});
  assert.equal(salePayments('full',[{cash:'x'}],12.5,account).error,'invalidPayment');
  assert.equal(salePayments('partial',[{cash:'a',amount:'12.51'}],12.5,account).error,'overpay');
  assert.equal(salePayments('partial',[{cash:'a',amount:'12.5'}],12.5,account).error,'partialCheck');
  assert.equal(salePayments('partial',[{cash:'a',amount:'0.1'},{cash:'b',amount:'0.2'}],12.5,account).paid,.3);
});
test('Catalog status restricts the exact sale line, including active no-sale',()=>{
  for(const [status,is_active,allowed] of [['active',true,true],['no_purchase',true,true],['no_sale',true,false],['paused',true,false],['discontinued',false,false],['active',false,false]]){
    const c={...catalog,byId:{p:{...product,status,is_active}}};
    const r=saleDraft([l],'',c);
    assert.equal(r.error,allowed?undefined:'notForSale',status);
  }
});
