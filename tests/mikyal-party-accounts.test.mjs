import test from 'node:test';
import assert from 'node:assert/strict';
import {accountMatches, balanceDirection, verifiedPartyAccounts} from '../js/mikyal-party-accounts.js';
const dual={party_id:'ffcf62c3-9b9c-470a-97ec-65bb387e2e49',name:'مؤسسة مشتركة',type:'both',balance:'30.00'};
const vendor={party_id:'c4959ea7-cc03-4919-9484-99028f08ac3b',name:'توريدات الوادي',type:'supplier',balance:-1056};
test('both account tabs use the same only net and filter by its sign',()=>{
  const rows=verifiedPartyAccounts([dual,vendor]);assert.equal(balanceDirection(rows[0].balance),'دائن علينا');assert.equal(balanceDirection(rows[1].balance),'مدين لنا');
  assert.deepEqual(accountMatches(rows,{}).map(r=>r.balance),[30]);
  assert.deepEqual(accountMatches(rows,{supplier:true,query:'الوادي',direction:'payable'}).map(r=>r.balance),[-1056]);
  assert.deepEqual(accountMatches(rows,{supplier:true,direction:'receivable'}).map(r=>r.balance),[30]);
});
test('do not turn missing, duplicate, malformed or zero results into new balances',()=>{
  assert.deepEqual(verifiedPartyAccounts([]),[]);assert.throws(()=>verifiedPartyAccounts(null));assert.throws(()=>verifiedPartyAccounts([dual,dual]));
  for(const balance of [null,'',0,'0.00','0.000001','unknown'])assert.throws(()=>verifiedPartyAccounts([{...dual,balance}]));
});
