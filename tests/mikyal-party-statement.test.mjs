import test from 'node:test';
import assert from 'node:assert/strict';
import {statementKind,statementRange,statementSources,verifiedStatement} from '../js/mikyal-party-statement.js';
const party='c4959ea7-cc03-4919-9484-99028f08ac3b',doc='953ffcbe-99a2-4d14-ab1c-311bb8844042',date='2026-12-19';
const range={from:'2026-12-01',to:date};const row={date,source:'purchase_invoices',source_id:doc,debit:'0',credit:'276.00',balance:'-1136.00'};const full={party_id:party,opening_balance:-860,closing_balance:'-1136',rows:[row]};
test('retains the server signed opening, closing and movements and validates exact scope',()=>{
  assert.deepEqual(verifiedStatement(full,party,range),{opening:-860,closing:-1136,rows:[{...row,debit:0,credit:276,balance:-1136}]});
  assert.throws(()=>verifiedStatement({...full,party_id:doc},party,range));
  assert.throws(()=>verifiedStatement({...full,rows:[{...row,date:'2026-12-20'}]},party,range));
  assert.throws(()=>verifiedStatement({...full,rows:[{...row,credit:null}]},party,range));
});
test('deduplicates permitted references and ignores unrelated journal source tables',()=>{
  assert.deepEqual(statementSources([row,row,{source:'audit_log',source_id:doc},{source:'payments',source_id:'invalid'}]),{purchase_invoices:[doc]});
  assert.deepEqual(statementRange(range.from,range.to),range);assert.equal(statementRange(range.to,range.from),null);assert.equal(statementRange('2026-02-30',date),null);
  assert.equal(statementKind('both',true),true);assert.equal(statementKind('customer',true),false);
});
