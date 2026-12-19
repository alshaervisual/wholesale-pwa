import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedStockCatalog,stockItems,verifiedStockCosts} from '../js/mikyal-stock.js';
const business_id='shop',products=[{business_id,id:'a',name:'أرز',sku:'ABC',reorder_level_base:3},{business_id,id:'b',name:'زيت',reorder_level_base:0},{business_id:'other',id:'x',name:'Other',reorder_level_base:0}];
const payload={server_time:'2026-12-19T10:00:00Z',products,warehouses:[{business_id,id:'m',name:'رئيسي'},{business_id,id:'s',name:'ثاني'}],product_units:[{business_id,id:'u',product_id:'a',unit_name:'كيس',conversion_to_base:1,is_base:true,level_no:1}],product_barcodes:[{id:'barcode',business_id,product_id:'a',product_unit_id:'u',barcode:'0012'}],product_categories:[],stock:[{product_id:'a',warehouse_id:'m',qty_base:'5'},{product_id:'a',warehouse_id:'s',qty_base:2}]};
test('verified business inventory keeps warehouse quantities, zeros and thresholds separate',()=>{
 const c=verifiedStockCatalog(payload,business_id);assert.equal(stockItems(c,'m',{query:'٠٠١٢'})[0].qty,5);assert.equal(stockItems(c,'all',{query:'ABC'})[0].qty,7);assert.equal(stockItems(c,'m').length,2);assert.deepEqual(stockItems(c,'s',{low:true}).map(x=>[x.id,x.qty]),[['a',2],['b',0]]);assert.throws(()=>verifiedStockCatalog({...payload,stock:[...payload.stock,payload.stock[0]]},business_id));
});
test('costs must cover the same products and quantities, with actual null average allowed',()=>{
 const c=verifiedStockCatalog(payload,business_id);const rows=[{product_id:'a',qty_base:5,value:18,avg_unit_cost:'3.6'},{product_id:'b',qty_base:0,value:0,avg_unit_cost:null}];
 assert.deepEqual(verifiedStockCosts(rows,stockItems(c,'m')).get('b'),{value:0,avg:null});assert.throws(()=>verifiedStockCosts(rows,stockItems(c,'s')));assert.throws(()=>verifiedStockCosts(rows.slice(0,1),stockItems(c,'m')));
});
