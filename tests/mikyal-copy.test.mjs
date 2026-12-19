import test from 'node:test';
import assert from 'node:assert/strict';
import {invoiceQR} from '../js/mikyal-copy-marks.js';

const bits=qr=>Array.from({length:qr.getModuleCount()},(_,y)=>Array.from({length:qr.getModuleCount()},(_,x)=>qr.isDark(y,x)?'1':'0').join('')).join('');
const id='10000000-0000-4000-8000-00000000004a',replacement='10000000-0000-4000-8000-00000000004b';
test('sale QR uses stable canonical UUID, not the display number or a replacement row',()=>{
 assert.equal(bits(invoiceQR(id)),bits(invoiceQR(id.toUpperCase())));
 assert.notEqual(bits(invoiceQR(id)),bits(invoiceQR(replacement)));
 assert.throws(()=>invoiceQR('S-01042'),/canonical sale ID/);
});
