// عميل Supabase خفيف: auth + rpc عبر fetch. المفتاح المستخدم هو anon العام فقط (لا service_role).
import { kvGet, kvSet, replaceIf } from './idb.js';
let cfg;
export async function config() {
  if (cfg) return cfg;
  const c = await kvGet('config');
  try { const r = await fetch('config.json', { cache: 'no-store' }); if (r.ok) { cfg = await r.json(); await kvSet('config', cfg); return cfg; } } catch {}
  if (c) { cfg = c; return cfg; }
  throw new ApiError('config.json غير موجود: انسخ config.json.example وعبّئه', 0, 'NO_CONFIG');
}
export class ApiError extends Error { constructor(msg, status, code, offline = false) { super(msg); this.status = status; this.code = code; this.offline = offline; } }
let session = null, revision = 0, persisted = Promise.resolve();
const signals = typeof window!=='undefined'&&typeof BroadcastChannel==='function' ? new BroadcastChannel('mikyal-auth-v1') : null;
const stale = () => new ApiError('تغيّرت الجلسة',401,'SESSION_CHANGED');
const sessionKey = s => s?.local_session_id || s?.user?.id;
const appendSave=(value,version,expected)=>persisted=persisted.catch(()=>{}).then(()=>replaceIf('session',value,current=>version===revision&&(expected==null||sessionKey(current)===expected)));
export async function loadSession() {
  const version=revision;await persisted;const saved=(await kvGet('session')) || null;
  if(version===revision)session=saved;return session;
}
export const getSession = () => session;
async function saveSession(s,version,expected) {
  if(version!==revision||!await appendSave(s,version,expected)||version!==revision)throw stale();
  session=s;
}
export async function logout() {
  const old=session,version=++revision;session=null;
  if(old)signals?.postMessage({type:'signin-ended',id:sessionKey(old)});
  try{if(old)await appendSave(null,version,sessionKey(old));}catch{return {revoked:false,localCleared:false};}
  if(!old?.access_token)return {revoked:false};
  try {
    await raw('/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+old.access_token},signal:AbortSignal.timeout(5000)});
    return {revoked:true};
  } catch {return {revoked:false};}
}
signals?.addEventListener('message',ev=>{
  if(!session||!(ev.data?.type==='signin-ended'&&sessionKey(session)===ev.data.id||ev.data?.type==='signin-changed'&&sessionKey(session)!==ev.data.id))return;
  ++revision;session=null;globalThis.dispatchEvent?.(new Event('mikyal:session-ended'));
});

async function raw(path, opts = {}) {
  const c = await config();
  let r;
  try { r = await fetch(c.supabaseUrl.replace(/\/$/, '') + path, { ...opts, headers: { 'Content-Type': 'application/json', apikey: c.supabaseAnonKey, ...(opts.headers || {}) } }); }
  catch (e) { if (opts.signal?.aborted) throw opts.signal.reason; throw new ApiError('لا يوجد اتصال بالخادم', 0, 'OFFLINE', true); }
  let body = null; try { body = await r.json(); } catch {}
  if (!r.ok) throw new ApiError((body && (body.message || body.error_description || body.msg)) || ('HTTP ' + r.status), r.status, body && (body.code || body.error_code || body.error), false);
  return body;
}
function tokens(b,id) { return { access_token: b.access_token, refresh_token: b.refresh_token, expires_at: Date.now() + (b.expires_in || 3600) * 1000 - 30000, user: b.user, local_session_id:id }; }
export async function login(email, password) {
  const version=++revision;
  const data=await raw('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});
  await saveSession(tokens(data,crypto.randomUUID()),version);
  signals?.postMessage({type:'signin-changed',id:sessionKey(session)});return session;
}
export async function signup(email, password) { return raw('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) }); }
let refreshing = null;
async function refresh(version) {
  if(version!==revision)throw stale();
  const old=session;
  if (!old?.refresh_token) throw new ApiError('انتهت الجلسة', 401, 'NO_SESSION');
  if(refreshing?.version===version)return refreshing.task;
  const task=raw('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:old.refresh_token})})
    .then(data=>saveSession(tokens(data,sessionKey(old)),version,sessionKey(old)))
    .finally(()=>{if(refreshing?.task===task)refreshing=null;});
  refreshing={version,task};return task;
}
export const passwordRecoveryEnabled=async()=> (await config()).passwordRecoveryEnabled===true;
const recoverSlot='mikyal:pending-password-recovery:v1';
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export async function recover(email) {
  if(!await passwordRecoveryEnabled())throw new ApiError('Password recovery unavailable',403,'RECOVERY_DISABLED');
  const callback=new URL(location.pathname,location.origin);callback.searchParams.set('recovery','1');
  const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  await kvSet(recoverSlot,{verifier,email,expires:Date.now()+60*60*1000});
  try{return await raw('/auth/v1/recover?redirect_to='+encodeURIComponent(callback),{method:'POST',body:JSON.stringify({email,code_challenge:challenge,code_challenge_method:'s256'})});}
  catch(e){await replaceIf(recoverSlot,null,x=>x?.verifier===verifier).catch(()=>{});throw e;}
}
export async function beginRecovery(code){
  if(!await passwordRecoveryEnabled())throw new ApiError('Password recovery unavailable',403,'RECOVERY_DISABLED');
  const pending=await kvGet(recoverSlot);
  if(typeof code!=='string'||!/^[a-zA-Z0-9_-]{6,256}$/.test(code)||!pending?.verifier||Date.now()>=pending.expires||!await replaceIf(recoverSlot,null,x=>x?.verifier===pending.verifier))throw new ApiError('Recovery link expired',400,'RECOVERY_LINK_INVALID');
  const reply=await raw('/auth/v1/token?grant_type=pkce',{method:'POST',body:JSON.stringify({auth_code:code,code_verifier:pending.verifier})});
  const token=reply?.access_token;
  if(!token||reply?.user?.email?.toLowerCase()!==pending.email.toLowerCase())throw new ApiError('Recovery link did not match',400,'RECOVERY_LINK_INVALID');
  let used=false;
  return async password=>{
    if(used)throw stale();
    await raw('/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+token},body:JSON.stringify({password})});used=true;
    let revoked=false;
    try{await raw('/auth/v1/logout?scope=global',{method:'POST',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(5000)});revoked=true;}catch{}
    return {revoked};
  };
}
async function authed(path, opts = {}) {
  if (!session) throw new ApiError('غير مسجّل الدخول', 401, 'NO_SESSION');
  const version=revision;
  if (Date.now() > session.expires_at) { try { await refresh(version); } catch (e) { if (!e.offline) throw e; } }
  const call=async()=>{
    if(version!==revision||!session)throw stale();
    const body=await raw(path,{...opts,headers:{...(opts.headers||{}),Authorization:'Bearer '+session.access_token}});
    if(version!==revision||!session)throw stale();return body;
  };
  try {return await call();}
  catch(e){if(e.status===401&&version===revision){await refresh(version);return call();}throw e;}
}
// PostgREST reads remain under RLS; both RPCs and reads share one session guard.
export const select = (table, query = '', { signal } = {}) => authed('/rest/v1/' + table + (query ? '?' + query : ''), { method: 'GET', signal });
export const rpc=(fn,args={}, {signal}={})=>authed('/rest/v1/rpc/'+fn,{method:'POST',signal,body:JSON.stringify(args)});

// Owner-only backend upload. Never put image contents in local persistence or the outbox.
export const writeSaleSignature = (body, {signal} = {}) => authed('/functions/v1/mikyal-sale-signature', {method:'POST',signal,cache:'no-store',body:JSON.stringify(body)});
