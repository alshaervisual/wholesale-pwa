import test from 'node:test';
import assert from 'node:assert/strict';
import {countValueLine,countValueTotals,previewNumber,sameUnits,stockoutEstimate} from '../js/mikyal-count-value.js';
const units=[{id:'base',is_base:true,conversion_to_base:1,default_sale_price:12},{id:'carton',conversion_to_base:6,default_sale_price:64},{id:'bundle',conversion_to_base:12,default_sale_price:120},{id:'pallet',conversion_to_base:48,default_sale_price:420}];
test('a counted mix sums each physical quantity once; cost and package retail use different price sources',()=>{
 const v=countValueLine(units,{pallet:'١',bundle:'1',carton:'2',base:'3'},8);
 assert.deepEqual(v,{quantity:75,cost:600,retail:704});assert.equal(sameUnits(units,[...units].reverse()),true);assert.equal(sameUnits(units,units.slice(0,2)),false);
});
test('unknown is not zero; totals show the priced subset without counting unknown prices as zero',()=>{
 assert.equal(countValueLine(units,{},8),null);assert.equal(countValueLine(units,{foreign:'2'},8),null);assert.equal(previewNumber('12.30oops'),null);
 assert.deepEqual(countValueLine(units,{base:'0'},null),{quantity:0,cost:0,retail:0});
 const unknown=countValueLine([{...units[0],default_sale_price:null}],{base:'2'},null);
 assert.deepEqual(countValueTotals([unknown,{quantity:3,cost:23,retail:40}]),{count:2,cost:{amount:23,missing:1},retail:{amount:40,missing:1}});
});
test('explicit stock-out only estimates the residual; net gain and loss remain separate',()=>{
 assert.equal(stockoutEstimate({marked:true,counted:null,confirmed:10,price:12,averageCost:8}),null);
 assert.equal(stockoutEstimate({marked:true,counted:0,confirmed:null,price:12,averageCost:8}),null);
 assert.deepEqual(stockoutEstimate({marked:true,counted:0,confirmed:10,price:12,averageCost:8}),{quantity:10,revenue:120,capital:80,profit:40,loss:0,margin:33.333333});
 assert.deepEqual(stockoutEstimate({marked:true,counted:0,confirmed:10,price:5,averageCost:8}),{quantity:10,revenue:50,capital:80,profit:0,loss:30,margin:-60});
 assert.deepEqual(stockoutEstimate({marked:true,counted:0,confirmed:0,price:null,averageCost:null}),{quantity:0,revenue:0,capital:0,profit:0,loss:0,margin:null});
});
