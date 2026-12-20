import test from 'node:test';
import assert from 'node:assert/strict';
import {reportDecimal,reportMicros,verifyDetailFilter,supplierReportRows} from '../js/mikyal-report-detail-data.js';
import {reportCsv} from '../js/mikyal-report-export.js';

test('money uses explicit six-place precision and rejects unsafe numeric input',()=>{
  assert.equal(reportDecimal(reportMicros('9007199254.740993')),'9007199254.740993');
  assert.equal(reportMicros(9007199254.740993),null);
  assert.equal(reportMicros('0.0000001'),null);
  assert.equal(reportDecimal(reportMicros('-0.000001')),'-0.000001');
  assert.equal(reportDecimal(reportMicros('150.2500')),'150.25');
});
test('one-day filters are accepted, reversed dates and ungrounded sorts are not',()=>{
  const v={from:'2026-12-19',to:'2026-12-19',supplier:'',place:'',sort:'newest'};
  assert.deepEqual(verifyDetailFilter('payment',v),v);
  assert.throws(()=>verifyDetailFilter('payment',{...v,to:'2026-12-18'}));
  assert.throws(()=>verifyDetailFilter('payment',{...v,sort:'random'}));
});
test('dedicated payment rejects mirrored or null-ledger rows, rather than exporting a partial result',async()=>{
  const biz='90000000-0000-4000-8000-000000000001',sup='90000000-0000-4000-8000-000000000002',acct='90000000-0000-4000-8000-000000000003',id='90000000-0000-4000-8000-000000000004';
  const options={suppliers:new Map([[sup,'Supplier']]),places:new Map([[acct,'Cash']])};
  const filters={from:'2026-12-19',to:'2026-12-19',supplier:sup,place:acct,sort:'newest'};
  const original={id,business_id:biz,party_id:sup,cash_account_id:acct,payment_date:filters.from,doc_no:'PAY-1',amount:'2.15',currency_code:'ILS',ledger:'supplier',direction:'out',status:'posted',reversal_of:null};
  for(const broken of [{ledger:null},{reversal_of:id},{status:'reversed'},{direction:'in'}])await assert.rejects(supplierReportRows(async()=>[{...original,...broken}],biz,'payment',filters,options),/REPORT_ROW_INVALID/);
  const good=await supplierReportRows(async(_,q)=>new URLSearchParams(q).has('id')?[]:[original],biz,'payment',filters,options);
  assert.equal(good.rows.length,1);assert.equal(good.totals.get('ILS'),2150000n);
});
test('CSV prevents formula interpretation of source text and retains signed numeric values',()=>{
  const csv=reportCsv({business:'Test',title:'Test',scope:[],totals:[],columns:['Party','Value'],rows:[[' =SUM(7)','-80.00'],['@subject',1],['\t=4',2]]});
  assert.match(csv,/' =SUM\(7\),-80\.00/);assert.match(csv,/'@subject,1/);assert.match(csv,/'\t=4,2/);
});
