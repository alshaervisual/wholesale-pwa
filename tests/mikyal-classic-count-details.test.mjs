import test from 'node:test';
import assert from 'node:assert/strict';
import {matchCountDamageDetails,readCountDamageUnits,postedAverageBaseCost} from '../js/mikyal-classic-count-details.js';

const id=x=>'00000000-0000-4000-8000-'+String(x).padStart(12,'0');
const biz=id(1),p1=id(2),p2=id(3),u1=id(4),u2=id(5),doc=id(6),day='2026-12-01',range={from:day,to:'2026-12-19'};
const name='عدس بلدي';
const counted={count_no:'CN-6',date:day,type:'periodic',product:name,system:20,counted:19,diff:-1,disposition:'adjust_stock',cost:2.125};
const damaged={date:day,type:'damage',product:name,qty:3,reason:'ملاحظة أصلية',cost:6.375};
const count=(line,productId=p1,parts=[{unit_id:u2,qty:2}])=>({id:id(line),business_id:biz,stock_count_id:doc,product_id:productId,system_quantity_base:'20.000000',counted_quantity_base:19,difference_quantity_base:-1,disposition:'adjust_stock',cost_amount:2.125,parts,product:{id:productId,business_id:biz,name},header:{id:doc,business_id:biz,count_no:'CN-6',count_date:day,count_type:'periodic',status:'approved'}});
const damage=(line,productId=p1)=>({id:id(line),business_id:biz,product_id:productId,event_date:day,event_type:'damage',quantity_base:'3.00',reason:'ملاحظة أصلية',cost_amount:6.375,posted_at:'2026-12-01T12:00:00Z',product:{id:productId,business_id:biz,name}});
const unit=(key,product_id,is_base,unit_name)=>({id:key,business_id:biz,product_id,is_base,unit_name});

test('joins exact scoped source lines, never by display name or position',()=>{
  const other={...damaged,qty:4};const second={...damage(22,p2),quantity_base:4};
  const details=matchCountDamageDetails([damaged,other],[second,damage(21)],{kind:'damage',biz});
  assert.equal(details[0].productId,p1);assert.equal(details[1].productId,p2);
  assert.deepEqual(matchCountDamageDetails([damaged,damaged],[damage(21),damage(22,p2)],{kind:'damage',biz}),[null,null]);
  assert.deepEqual(matchCountDamageDetails([damaged],[{...damage(21),reason:'غير مطابق'}],{kind:'damage',biz}),[null]);
  assert.deepEqual(matchCountDamageDetails([damaged],[{...damage(21),business_id:id(19)}],{kind:'damage',biz}),[null]);
  assert.deepEqual(matchCountDamageDetails([counted,counted],[count(21),count(22,p1,[{unit_id:u2,qty:3}])],{kind:'count',biz}),[null,null]);
  assert.deepEqual(matchCountDamageDetails([counted],[count(21,p1,null)],{kind:'count',biz}),[{productId:p1,parts:null,zeroVerified:true}]);
});

test('requests only business and date scoped evidence and only unit IDs for corroborated products',async()=>{
  const calls=[];const signal=new AbortController().signal,active=()=>true;
  const result=await readCountDamageUnits({counts:[counted],damage:[damaged]},{biz,range,signal,active,select:async(t,raw,o)=>{
    const q=new URLSearchParams(raw);assert.equal(q.get('business_id'),'eq.'+biz);assert.equal(signal,o.signal);calls.push(t);
    if(t==='stock_count_items'){assert.equal(q.get('header.business_id'),'eq.'+biz);assert.equal(q.get('header.and'),`(count_date.gte.${range.from},count_date.lte.${range.to})`);return [count(21)];}
    if(t==='damage_events'){assert.equal(q.get('and'),`(event_date.gte.${range.from},event_date.lte.${range.to})`);return [damage(22)];}
    assert.equal(t,'product_units');assert.equal(q.get('product_id'),'in.('+p1+')');assert.doesNotMatch(q.get('select'),/price|cost/);return [unit(u1,p1,true,'كغ'),unit(u2,p1,false,'كرتونة')];
  }});
  assert.deepEqual(calls,['stock_count_items','damage_events','product_units']);
  assert.deepEqual(result,{counts:[{base:'كغ',parts:[{qty:2,name:'كرتونة'}],zeroVerified:true}],damage:[{base:'كغ',parts:null,zeroVerified:true}]});
});

test('RLS denial or missing rows leaves Count unit unresolved, permission revocation stops all follow-up reads',async()=>{
  let permitted=true;
  const select=async t=>{if(t==='stock_count_items')return [];if(t==='damage_events')return [damage(21)];return [unit(u1,p1,true,'كغ')];};
  const opts={biz,range,signal:new AbortController().signal,active:()=>permitted,select};
  assert.deepEqual(await readCountDamageUnits({counts:[counted],damage:[damaged]},opts),{counts:[null],damage:[{base:'كغ',parts:null,zeroVerified:true}]});
  const calls=[];
  const lost=await readCountDamageUnits({counts:[counted],damage:[damaged]},{...opts,select:async t=>{calls.push(t);permitted=false;return select(t);}});
  assert(!calls.includes('product_units'));assert.deepEqual(lost,{counts:[null],damage:[null]});
});


test('historical price uses priced posted quantity, never catalog price or fake zero',()=>{
 assert.equal(postedAverageBaseCost({...counted,cost:6.375,diff:-3},'count'),2.125);
 assert.equal(postedAverageBaseCost({...counted,type:'opening',cost:10,counted:4,diff:100},'count'),2.5);
 assert.equal(postedAverageBaseCost({...counted,disposition:'informational',cost:0},'count',true),null);
 assert.equal(postedAverageBaseCost({...counted,diff:0,cost:0},'count',true),null);
 assert.equal(postedAverageBaseCost({...counted,type:'legacy',cost:7},'count'),null);
 assert.equal(postedAverageBaseCost({...damaged,cost:0},'damage'),null);
 assert.equal(postedAverageBaseCost({...damaged,cost:0},'damage',true),0);
 assert.equal(postedAverageBaseCost({...damaged,cost:6.375,qty:0},'damage',true),null);
 assert.equal(postedAverageBaseCost({...damaged,cost:6.375,default_purchase_price:99},'damage'),2.125);
});
