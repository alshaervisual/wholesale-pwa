// Local draft calculations only. Accounting and stock remain under the existing server contract.
import {invoiceProductBlock} from './mikyal-product-status.js';
const digits = s => String(s ?? '').trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, ',');
export function decimal(value, maxPlaces = 6) {
  const s = digits(value);
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(s) || (s.split('.')[1]?.length || 0) > maxPlaces) return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) && n <= 1e9 ? n : null;
}
export const sellable = p => !invoiceProductBlock(p,'sale');
const fixed = (v, places = 6) => Number(v.toFixed(places));
export const paymentTotal = (rows = []) => fixed(rows.reduce((n, p) => n + p.amount, 0));
export function dateValid(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < '0001-01-01' || s > '2999-12-31') return false;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s;
}
export function saleDraft(lines, target, catalog) {
  if (!lines.length) return { error: 'noLines' };
  const products = catalog.byId || {}, units = catalog.unitById || {};
  let subtotal = 0, exactPicos = 0n;
  const items = [];
  for (const line of lines) {
    const p = products[line.product_id], u = units[line.unit_id];
    const qty = decimal(line.qty, 6), price = decimal(line.price, 6);
    const discount = line.discount === '' ? 0 : decimal(line.discount, 2);
    if(p&&!sellable(p))return {error:'notForSale',line};
    if (!p || !u || u.is_active === false || u.product_id !== p.id || !(Number(u.conversion_to_base) > 0)) return { error: 'invalidUnit', line };
    if (!(qty > 0) || (p.allow_fractional === false && !Number.isInteger(fixed(qty * u.conversion_to_base)))) return { error: 'invalidQty', line };
    if (price === null) return { error: 'invalidPrice', line };
    const gross = qty * price;
    if (discount === null || discount > gross + 1e-9) return { error: 'invalidDiscount', line };
    if (line.batches?.length && (Math.abs(line.batches.reduce((sum, row) => sum + row.qty_base, 0) - qty * u.conversion_to_base) > 1e-6 || String(line.reason || '').trim().length < 3)) return { error: 'invalidBatch', line };
    exactPicos += BigInt(Math.round(qty * 1e6)) * BigInt(Math.round(price * 1e6)) - BigInt(Math.round(discount * 100)) * 10000000000n;
    subtotal += gross - discount;
    items.push({ product_id: p.id, unit_id: u.id, qty, price, discount, ...(line.batches?.length ? { batches: line.batches, override_reason: line.reason } : {}) });
  }
  if (target !== '') {
    const t = decimal(target, 2);
    if (t === null || t > subtotal + 1e-9) return { error: 'invalidTarget' };
    // Same cents-based distributed invoice discount; cap each share by its line net.
    const nets = items.map(i => i.qty * i.price - i.discount);
    const cents = Math.round((subtotal - t) * 100);
    const capacities = nets.map(net => Math.floor(net * 100 + 1e-7));
    if (cents > capacities.reduce((n, v) => n + v, 0)) return { error: 'invalidTarget' };
    const tail = [0];
    for (let i = capacities.length - 1; i >= 0; i--) tail[i] = capacities[i] + (tail[i + 1] || 0);
    let left = cents;
    items.forEach((item, i) => {
      const planned = i === items.length - 1 ? left : Math.round(cents * nets[i] / (subtotal || 1));
      const share = Math.min(left, capacities[i], Math.max(planned, left - (tail[i + 1] || 0)));
      item.discount = fixed(item.discount + share / 100, 2);
      left -= share;
    });
    exactPicos -= BigInt(cents) * 10000000000n;
  }
  const micros = (exactPicos + 500000n) / 1000000n;
  if (micros > BigInt(Number.MAX_SAFE_INTEGER)) return { error: 'invalidTarget' };
  return { items, total: Number(micros) / 1e6 };
}
export function salePayments(mode, rows, total, cash) {
  if (mode === 'debt') return { payments: [], paid: 0 };
  const payments = [];
  for (const row of rows) {
    const amount = mode === 'full' ? total : decimal(row.amount);
    if (mode === 'full' && amount === 0) continue;
    if (!(amount > 0) || !cash.some(c => c.id === row.cash)) return { error: 'invalidPayment' };
    payments.push({ cash_account_id: row.cash, amount });
  }
  const paid = paymentTotal(payments);
  if (!payments.length && total !== 0) return { error: 'invalidPayment' };
  if (paid > total) return { error: 'overpay' };
  if (mode === 'partial' && paid >= total) return { error: 'partialCheck' };
  return { payments, paid };
}
