import test from 'node:test';
import assert from 'node:assert/strict';
import {supplierPaymentAllocation} from '../js/mikyal-supplier-payment.js';
const invoices=[{id:'P',outstanding:196},{id:'Q',outstanding:'25.000001'}];
test('manual supplier payment has exact chosen invoices and remainder, never automatic allocation',()=>{
 assert.deepEqual(supplierPaymentAllocation('١٢٠٫٠٠',[['P','100.00']],invoices),{amount:120,allocated:100,unallocated:20,allocations:[{purchase_invoice_id:'P',amount:100}]});
 assert.deepEqual(supplierPaymentAllocation('120',[['P',''],['Q','']],invoices).allocations,[]);
 assert.equal(supplierPaymentAllocation('0.300001',[['P','0.10'],['Q','0.2']],invoices).unallocated,0.000001);
});
test('validates positive amount and selected invoice caps, no duplicate target or float rounding issue',()=>{
 assert.equal(supplierPaymentAllocation('120',[['P','100'],['Q','21']],invoices).error,'total');
 assert.equal(supplierPaymentAllocation('220',[['P','197']],invoices).error,'limit');
 assert.equal(supplierPaymentAllocation('120',[['Z','20']],invoices).error,'invoice');
 assert.equal(supplierPaymentAllocation('120',[['P','20'],['P','10']],invoices).error,'invoice');
 assert.equal(supplierPaymentAllocation('120',[['P','-10']],invoices).error,'portion');
 assert.equal(supplierPaymentAllocation('0',[],invoices).error,'amount');
});
