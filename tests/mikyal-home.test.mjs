import assert from 'node:assert/strict';
import test from 'node:test';
import { monthRange, queueCounts, reportValues } from '../js/mikyal-home-data.js';

test('period is device-local and ends on the same local day, including leap day and January', () => {
  assert.deepEqual(monthRange(new Date(2024, 1, 29, 23, 59)), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(monthRange(new Date(2027, 0, 1, 0, 3)), { from: '2027-01-01', to: '2027-01-01' });
});

test('financial numbers are exact response fields, never calculated or filled with zero', () => {
  const r = { from: '2026-12-01', to: '2026-12-19' };
  assert.deepEqual(reportValues({ ...r, net_sales: 0, gross_profit: '-0.000001', net_profit: null, unitemized_pending_amount: 123456 }, r), { net_sales: 0, gross_profit: '-0.000001' });
  for (const bad of [null, {}, { ...r }, { ...r, net_sales: '12xyz', gross_profit: true, net_profit: Infinity }, { ...r, from: '2026-11-01', net_sales: 12 }]) assert.equal(reportValues(bad, r), null);
});

test('queue includes only active statuses for the selected business', () => {
  const rows = ['pending', 'sending', 'conflict', 'rejected', 'processed', 'discarded'].map(status => ({ status, business_id: 'a', payload: { total: 999 } }));
  rows.push({ status: 'pending', business_id: 'b' }, { status: 'rejected' });
  assert.deepEqual(queueCounts(rows, 'a'), { pending: 2, failed: 2 });
  assert.deepEqual(queueCounts(rows, 'b'), { pending: 1, failed: 0 });
  assert.deepEqual(queueCounts(rows, 'c'), { pending: 0, failed: 0 });
  assert.deepEqual(queueCounts(rows, null), { pending: 0, failed: 0 });
});
