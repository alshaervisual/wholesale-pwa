// عميل Supabase خفيف: auth + rpc عبر fetch. المفتاح المستخدم هو anon العام فقط (لا service_role).
import { kvGet, kvSet } from './idb.js';
let cfg;
export async function config() {
  if (cfg) return cfg;
  const c = await kvGet('config');
  try { const r = await fetch('config.json', { cache: 'no-store' }); if (r.ok) { cfg = await r.json(); await kvSet('config', cfg); return cfg; } } catch {}
  if (c) { cfg = c; return cfg; }
  throw new ApiError('config.json غير موجود: انسخ config.json.example وعبّئه', 0, 'NO_CONFIG');
}
export class ApiError extends Error { constructor(msg, status, code, offline = false) { super(msg); this.status = status; this.code = code; this.offline = offline; } }
let session = null;
export async function loadSession() { session = (await kvGet('session')) || null; return session; }
export const getSession = () => session;
async function saveSession(s) { session = s; await kvSet('session', s); }
export async function logout() { session = null; await kvSet('session', null); }

async function raw(path, opts = {}) {
  const c = await config();
  let r;
  try { r = await fetch(c.supabaseUrl.replace(/\/$/, '') + path, { ...opts, headers: { 'Content-Type': 'application/json', apikey: c.supabaseAnonKey, ...(opts.headers || {}) } }); }
  catch (e) { if (opts.signal?.aborted) throw opts.signal.reason; throw new ApiError('لا يوجد اتصال بالخادم', 0, 'OFFLINE', true); }
  let body = null; try { body = await r.json(); } catch {}
  if (!r.ok) throw new ApiError((body && (body.message || body.error_description || body.msg)) || ('HTTP ' + r.status), r.status, body && (body.code || body.error_code || body.error), false);
  return body;
}
function tokens(b) { return { access_token: b.access_token, refresh_token: b.refresh_token, expires_at: Date.now() + (b.expires_in || 3600) * 1000 - 30000, user: b.user }; }
export async function login(email, password) { await saveSession(tokens(await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }))); return session; }
export async function signup(email, password) { return raw('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) }); }
let refreshing = null;
async function refresh() {
  if (!session?.refresh_token) throw new ApiError('انتهت الجلسة', 401, 'NO_SESSION');
  refreshing ||= raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) })
    .then(b => saveSession(tokens(b))).finally(() => { refreshing = null; });
  await refreshing;
}
export async function recover(email) { return raw('/auth/v1/recover', { method: 'POST', body: JSON.stringify({ email }) }); }
async function authed(path, opts = {}) {
  if (!session) throw new ApiError('غير مسجّل الدخول', 401, 'NO_SESSION');
  if (Date.now() > session.expires_at) { try { await refresh(); } catch (e) { if (!e.offline) throw e; } }
  const call = () => raw(path, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + session.access_token } });
  try { return await call(); } catch (e) { if (e.status === 401) { await refresh(); return call(); } throw e; }
}
// قراءة مباشرة لجدول تحت سياسات RLS (للقراءة فقط؛ مثل audit_logs). query بصيغة PostgREST.
export const select = (table, query = '', { signal } = {}) => authed('/rest/v1/' + table + (query ? '?' + query : ''), { method: 'GET', signal });
export async function rpc(fn, args = {}, { signal } = {}) {
  if (!session) throw new ApiError('غير مسجّل الدخول', 401, 'NO_SESSION');
  if (Date.now() > session.expires_at) { try { await refresh(); } catch (e) { if (!e.offline) throw e; } }
  const call = () => raw('/rest/v1/rpc/' + fn, { signal, method: 'POST', body: JSON.stringify(args), headers: { Authorization: 'Bearer ' + session.access_token } });
  try { return await call(); }
  catch (e) { if (e.status === 401) { await refresh(); return call(); } throw e; }
}

// Owner-only backend upload. Never put image contents in local persistence or the outbox.
export const writeSaleSignature = (body, {signal} = {}) => authed('/functions/v1/mikyal-sale-signature', {method:'POST',signal,cache:'no-store',body:JSON.stringify(body)});
