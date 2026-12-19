// One existing, permission-gated server read. Values from the local outbox never enter it.
export const METRICS = Object.freeze([
  { key: 'net_sales', icon: 'shopping-cart' },
  { key: 'gross_profit', icon: 'chart-bar' },
  { key: 'net_profit', icon: 'wallet' },
]);
export const QUEUE_STATES = Object.freeze(['pending', 'sending', 'conflict', 'rejected']);

export function monthRange(date = new Date()) {
  const end = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, i) => String(part).padStart(i === 0 ? 4 : 2, '0')).join('-');
  return { from: `${end.slice(0, 7)}-01`, to: end };
}

export function reportValues(payload, range) {
  if (payload?.from !== range.from || payload?.to !== range.to) return null;
  const entries = [...METRICS.map(m=>m.key),'cash_total','receivables','payables','stock_value_now','operating_expenses'].flatMap((key) => {
    const raw = payload[key];
    const valid = typeof raw === 'number' || (typeof raw === 'string' && /^-?\d+(\.\d+)?$/.test(raw));
    return valid && Number.isFinite(Number(raw)) ? [[key, raw]] : [];
  });
  return entries.length ? Object.fromEntries(entries) : null;
}

export function queueCounts(records, business) {
  const counts = { pending: 0, failed: 0 };
  for (const op of records) {
    if (!business || op.business_id !== business) continue;
    if (op.status === 'pending' || op.status === 'sending') counts.pending++;
    if (op.status === 'conflict' || op.status === 'rejected') counts.failed++;
  }
  return counts;
}

export function scopedQueueCounts(records,business,actor,device){
  const own=records.filter(x=>x.actor_id===actor&&x.device_id===device);
  return {...queueCounts(own,actor&&device?business:null),unattributed:records.some(x=>x.business_id===business&&(!x.actor_id||!x.device_id)&&QUEUE_STATES.includes(x.status))};
}
