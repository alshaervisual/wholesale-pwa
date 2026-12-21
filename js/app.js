import { installPageHeaders } from './mikyal-page-header.js';
import { h, $, toast, errText } from './util.js';
import * as D from './idb.js';
import * as API from './api.js';
import * as SY from './sync.js';
import { loadCatalog, can } from './data.js';
import { beginLaunch, finishLaunch, beginRouteLoading, finishRouteLoading } from './mikyal-loading.js';
import { actionBusy, actionIssue, clearActionIssue } from './mikyal-action-feedback.js';

export const ctx = { business: null, businesses: [], perms: [], user: null };
import { iconEl as icon } from './icons.js';
import { mikyalMark } from './mikyal-pilot-ui.js';
import {currentLanguage,sectionEntries,sharedMore,useLanguage,mkText} from './mikyal-more.js';
const NAVICON = { dashboard: 'layout-grid', sales: 'shopping-cart', purchases: 'arrow-down-left', items: 'package', inventory: 'clipboard-list', finance: 'wallet', reports: 'chart-bar', invoices: 'receipt', sync: 'refresh-cw', settings: 'settings' };
const NAV = [
  ['dashboard', 'لوحة التحكم', 'dashboard', null], ['sales', 'المبيعات', 'sales', 'sales.create'], ['purchases', 'المشتريات', 'purchases', 'purchases.create'],
  ['items', 'الأصناف والجهات', 'items', null], ['inventory', 'المخزون والجرد', 'inventory', null], ['finance', 'المال والحسابات', 'finance', 'finance.manage'],
  ['invoices', 'كاشف الفواتير', 'invoices', null], ['reports', 'التقارير', 'reports', 'reports.view'], ['sync', 'المزامنة', 'sync', null], ['settings', 'الإعدادات', 'settings', null]];
const LEGACY_NAV_EN={dashboard:'Home',sales:'Sales',purchases:'Purchases',items:'Products and contacts',inventory:'Inventory',finance:'Money and accounts',invoices:'Invoice finder',reports:'Reports',sync:'Sync',settings:'Settings'};
const NAV_SHORT={items:'الأصناف',inventory:'المخزون',finance:'المال',invoices:'الفواتير'};
const localizeLegacyShell=()=>['settings','items','sync','invoices','reports','finance','inventory'].includes(current);
const localizedShellEnglish=()=>localizeLegacyShell()&&currentLanguage()==='en';
function paintLocalizedShell(){
  const side=document.querySelector('.shell>.side');if(!side)return;
  const en=localizedShellEnglish();side.lang=en?'en':'ar';
  if(localizeLegacyShell())document.querySelector('.mk-legacy-dock-host')?.refreshLocale?.();
  for(const [key,ar] of NAV){const link=side.querySelector(`[data-nav="${key}"]`);if(!link)continue;const label=en?LEGACY_NAV_EN[key]:ar;link.setAttribute('aria-label',label);link.querySelector('.nl-full').textContent=label;link.querySelector('.nl-short').textContent=en?label:(NAV_SHORT[key]||ar);}
}
function applyTheme(t) { document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0E1626' : '#FAFAF7'; }
try { applyTheme(localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')); } catch { applyTheme('light'); }

if ('serviceWorker' in navigator) {
  const installWorker = () => {const run=()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});if('requestIdleCallback' in window) requestIdleCallback(run,{timeout:1500});else setTimeout(run,0);};
  if(document.readyState==='complete')installWorker();else addEventListener('load',installWorker,{once:true});
}

const homeModule = () => import('./mikyal-home.js');
let routeStyleRequest;
const routeStyles = () => routeStyleRequest ??= Promise.allSettled([...document.querySelectorAll('link[data-route-style]')].map(link => {
  if (link.sheet) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = error => {
      link.onload = link.onerror = null;
      if (error) { link.removeAttribute('href'); reject(Error('ROUTE_STYLE_UNAVAILABLE')); }
      else resolve();
    };
    link.onload = () => finish(false);
    link.onerror = () => finish(true);
    link.href = link.dataset.routeStyle;
  });
})).then(results => {
  if (results.some(r => r.status === 'rejected')) { routeStyleRequest = undefined; throw Error('ROUTE_STYLE_UNAVAILABLE'); }
});

function coreStylesReady() {
  return Promise.all([...document.querySelectorAll('[data-core-style]')].map(link => new Promise((resolve,reject)=>{
    const expire=setTimeout(()=>settle(false),15000);
    function done(){settle(link.dataset.ready==='yes');}
    function settle(ok){clearTimeout(expire);link.removeEventListener('load',done);link.removeEventListener('error',done);if(ok)resolve();else reject(Error('CORE_STYLE_UNAVAILABLE'));}
    if(link.dataset.ready) return done();
    link.addEventListener('load',done,{once:true});link.addEventListener('error',done,{once:true});
  })));
}
let entryRecoveryEnabled=false;
async function boot() {
  beginLaunch();
  const recoverySetting=API.passwordRecoveryEnabled().catch(()=>false).then(enabled=>entryRecoveryEnabled=enabled);
  const entry=new URL(location.href);
  if(entry.searchParams.has('recovery')||entry.searchParams.has('code')){
    const recovery=entry.searchParams.get('recovery')==='1',code=entry.searchParams.get('code');
    history.replaceState(null,'',entry.pathname);
    if(recovery&&await recoverySetting){
      try{await API.loadSession();if(API.getSession())throw Error('SIGN_OUT_FIRST');return renderPasswordReset(await API.beginRecovery(code));}
      catch{renderLogin();return authToast(mkText('رابط الاسترجاع ما اشتغل. سجّل خروجك إذا لزم، واطلب رابط جديد وافتحه بنفس المتصفح.','The reset link could not be used. Sign out if needed, then request a new link and open it in the same browser.'),'error');}
    }
  }
  try { await API.loadSession(); }
  catch { renderLogin(); return authToast('تعذّر استرجاع تسجيل الدخول. جرّب تسجّل من جديد.', 'error'); }
  if (!API.getSession()) {await recoverySetting;return renderLogin();}
  // Fetch the Home module in parallel with business selection, without mounting or reading until the scope is ready.
  if (!location.hash || location.hash === '#/dashboard' || location.hash === '#/') homeModule().catch(() => {});
  else routeStyles().catch(() => {});
  try { await enterBusiness(); } catch (e) {
    if (e.offline) {
      try { await enterOffline(); return; } catch (offlineError) { e = offlineError; }
    }
    toast(errText(e), 'error'); renderLogin();
  }
}
async function enterOffline() {   // بدون اتصال: نستخدم آخر منشأة محفوظة محلياً
  const b = await D.kvGet('business'); const a = await D.kvGet('mikyal_sale_access');
  const actor = API.getSession()?.user?.id;
  if (!actor || !b || a?.business !== b.id || a.user !== actor) { toast('لا توجد بيانات محلية لهذا الحساب. اتصل بالإنترنت وسجّل الدخول أولاً.', 'error'); return renderLogin(); }
  ctx.business = b.id; ctx.businesses = [b]; ctx.perms = a.permissions || [];
  await startApp(b.id);
}
async function enterBusiness() {
  const bs = await API.rpc('my_businesses', undefined, { signal: AbortSignal.timeout(16000) }); ctx.businesses = bs;
  if (!bs.length) return renderSetup();
  const savedId = await D.kvGet('business_id'); const b = bs.find(x => x.id === savedId) || bs[0];
  await D.kvSet('business', b); await D.kvSet('business_id', b.id); ctx.business = b.id;
  await startApp(b.id, true);
}
let readyForCatalog = Promise.resolve();
async function startApp(bid, online) {
  const actor = API.getSession()?.user?.id;
  const key = 'device_' + bid + ':' + actor;
  const oldDevice = actor ? await D.kvGet(key) : null;
  if (online) ctx.perms = [];
  await SY.init(bid, oldDevice);
  readyForCatalog = (async () => {
    if (!actor || !online || !navigator.onLine) return;
    if (!oldDevice) {
      try {
        // Migrate only with a positive current server match. Never transfer a device or queue to a different actor.
        const dev = await accountDevice(bid, actor);
        if (API.getSession()?.user?.id !== actor || SY.state.business !== bid) return;
        if (dev) {
          await D.kvSet(key, dev); SY.state.device = dev;
          await SY.recoverSending();
        }
      } catch { /* server reads can still work with no device */ }
    }
    try {
      await SY.flush();
      if (!SY.state.pullAccess) await SY.pull();
      if (SY.state.pullAccess?.business === bid && API.getSession()?.user?.id === actor) ctx.perms = SY.state.pullAccess.permissions;
    } catch { /* individual routes render unavailable/offline states */ }
  })();
  routed = true;
  route();
}
async function accountDevice(bid, actor) {
  const legacy = await D.kvGet('device_' + bid);
  const physical = await D.kvGet('fingerprint');
  if (legacy || physical) {
    const q = new URLSearchParams({business_id:'eq.'+bid,user_id:'eq.'+actor,select:'id,user_id,business_id,is_active,revoked_at',limit:'2'});
    if (physical) q.set('device_fingerprint','eq.'+physical);
    else q.set('id','eq.'+legacy);
    const rows = await API.select('devices', q.toString());
    if (rows.length > 1) return null;
    if (rows.length === 1) {
      const d = rows[0];
      return d.business_id === bid && d.user_id === actor && d.is_active === true && !d.revoked_at ? d.id : null;
    }
  }
  const key = 'fingerprint:' + actor;
  let fp = await D.kvGet(key);
  if (!fp) { fp = crypto.randomUUID(); await D.kvSet(key, fp); }
  if (API.getSession()?.user?.id !== actor) return null;
  return API.rpc('register_device', { p_business: bid, p_label: navigator.userAgent.slice(0, 60), p_fingerprint: fp });
}

const clearAuthNotices = () => $('#toasts')?.replaceChildren();
const authToast = (message, kind) => { clearAuthNotices(); toast(message,kind); };
function entryTheme(lang = currentLanguage()) {
  const draw = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    const label = dark ? mkText('الوضع الفاتح','Light mode',lang) : mkText('الوضع الداكن','Dark mode',lang);
    button.setAttribute('aria-label', label);button.title=label;
    button.replaceChildren(icon(dark ? 'sun' : 'moon'));
  };
  const button=h('button',{type:'button',class:'mk-entry-theme',onclick:()=>{
    const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
    applyTheme(next);try{localStorage.setItem('theme',next);}catch{} draw();
  }});
  draw();return button;
}
function entryShell(mode, form, lang, switchLanguage) {
  const login=mode==='login', reset=mode==='reset', t=(ar,en)=>mkText(ar,en,lang);
  const l=h('button',{type:'button',class:'mk-more-language mk-entry-language',lang:lang==='ar'?'en':'ar',onclick:switchLanguage},t('English','العربية'));
  return h('main',{class:'mk-entry',lang,dir:lang==='ar'?'rtl':'ltr','aria-labelledby':'mk-entry-title'},
    h('div',{class:'mk-entry-wrap'},
      h('header',{class:'mk-entry-top'},h('div',{class:'mk-entry-brand'},h('span',{class:'mk-entry-logo','aria-hidden':'true'},mikyalMark()),h('strong',{},t('مكيال','Mikyal'))),h('div',{class:'mk-entry-top-actions'},l,entryTheme(lang))),
      h('div',{class:'mk-entry-grid'},
        h('section',{class:'mk-entry-hero'},h('span',{class:'mk-entry-kicker'},t('مساحة العمل','Workspace')),h('h1',{id:'mk-entry-title'},login?t('تسجيل الدخول','Sign in'):reset?t('تعيين كلمة مرور جديدة','Set a new password'):t('إنشاء حساب','Create an account')),h('p',{},login?t('ارجع لفواتيرك ومخزونك وحساباتك.','Open your invoices, stock and accounts.'):reset?t('بعد تغيير كلمة المرور، منطلب إنهاء جلسات الحساب على كل الأجهزة.','After the password changes, we’ll request sign-out on all devices.'):t('أنشئ حسابك وبعدها جهّز منشأتك.','Create an account, then set up your business.')),h('div',{class:'mk-entry-scope','aria-hidden':'true'},[['receipt',t('الفواتير','Invoices')],['package',t('المخزون','Inventory')],['wallet',t('الحسابات','Accounts')]].map(([glyph,label])=>h('span',{},icon(glyph),label)))),
        h('div',{class:'mk-entry-body'},form,h('p',{class:'mk-entry-foot'},icon('info'),t('أول تسجيل دخول يحتاج إنترنت. بعدها بتقدر تشتغل محلياً عهالجهاز.','The first sign-in needs an internet connection. You can work offline on this device afterward.'))))));
}
function renderLogin(mode='login', preserved=null) {
  const lang=currentLanguage(),t=(ar,en)=>mkText(ar,en,lang);
  const em=h('input',{type:'email',id:'email',autocomplete:'username',required:true,inputmode:'email',dir:'ltr',placeholder:'name@example.com',autocapitalize:'none',spellcheck:'false',value:preserved?.email||''});
  const pw=h('input',{type:'password',id:'pw',autocomplete:mode==='login'?'current-password':'new-password',required:true,minlength:8,dir:'ltr',placeholder:t('كلمة المرور','Password'),value:preserved?.password||''});
  const eye=h('button',{type:'button',class:'eye',id:'pw-eye','aria-label':t('إظهار كلمة المرور','Show password'),'aria-pressed':'false',onclick:()=>{const show=pw.type==='password';pw.type=show?'text':'password';eye.setAttribute('aria-pressed',String(show));eye.setAttribute('aria-label',show?t('إخفاء كلمة المرور','Hide password'):t('إظهار كلمة المرور','Show password'));eye.replaceChildren(icon(show?'eye-off':'eye'));}},icon('eye'));
  const buttonText=mode==='login'?t('دخول','Sign in'):t('إنشاء الحساب','Create account');
  const label=h('span',{class:'mk-entry-submit-label'},buttonText);
  const authIssue=(button,e)=>{
    if(e.offline||!navigator.onLine)return actionIssue(button,t('ما في اتصال بالإنترنت.','No internet connection.'),t('اتصل بالإنترنت وجرّب مرة ثانية.','Reconnect and try again.'));
    if(e.code==='invalid_credentials')return actionIssue(button,t('البريد أو كلمة المرور غير صحيحة.','The email or password is incorrect.'),entryRecoveryEnabled?t('تأكّد منهم أو اضغط «نسيت كلمة المرور؟».','Check both, or choose Forgot your password?'):t('تأكّد من البريد وكلمة المرور وحاول مرة ثانية.','Check your email and password and try again.'));
    if(e.code==='email_not_confirmed')return actionIssue(button,t('البريد لسه ما تأكّد.','The email address is not confirmed.'),t('افتح رسالة التأكيد ببريدك، وبعدين جرّب الدخول.','Open the confirmation email, then try signing in.'));
    actionIssue(button,t('ما قدرنا نكمل الطلب.','Could not complete the request.'),t('تأكّد من البيانات وحاول مرة ثانية.','Check the details and try again.'));
  };
  let waiting=false;
  const f=h('form',{class:'mk-entry-form',onsubmit:async ev=>{
    ev.preventDefault();if(waiting)return;waiting=true;const btn=ev.submitter||f.querySelector('#loginbtn');clearActionIssue(btn);
    const finish=actionBusy(btn,{label:mode==='login'?t('جارٍ التحقق من تسجيل الدخول…','Checking your sign-in…'):t('جارٍ إنشاء الحساب…','Creating the account…'),mode:'brand'});
    f.setAttribute('aria-busy','true');f.querySelectorAll('button').forEach(x=>x.disabled=true);
    try {
      if(mode==='signup'){await API.signup(em.value,pw.value);renderLogin();return authToast(t('تم إنشاء الحساب. إن طُلب تأكيد البريد فأكّده ثم سجّل الدخول','Account created. If asked to confirm your email, do that before signing in.'),'ok');}
      await API.login(em.value,pw.value);clearAuthNotices();await boot();
    }catch(e){authIssue(btn,e);}
    finally{finish?.();waiting=false;f.removeAttribute('aria-busy');f.querySelectorAll('button').forEach(x=>x.disabled=false);}
  }},
    h('div',{class:'mk-entry-field'},h('label',{for:'email'},t('البريد الإلكتروني','Email address')),h('div',{class:'mk-entry-input'},icon('mail'),em)),
    h('div',{class:'mk-entry-field'},h('label',{for:'pw'},t('كلمة المرور','Password')),h('div',{class:'mk-entry-input'},icon('lock'),pw,eye)),
    mode==='login'&&entryRecoveryEnabled?h('button',{type:'button',class:'mk-entry-link',id:'forgot','data-action-progress':t('جارٍ إرسال الرابط…','Sending the link…'),onclick:async ev=>{
      const button=ev.currentTarget;
      if(!em.value.trim())return actionIssue(button,t('ما في عنوان بريد.','No email address entered.'),t('اكتب بريدك أولاً وبعدين اطلب الرابط.','Enter your email address, then request the link.'));
      try{await API.recover(em.value.trim());authToast(t('إذا البريد مسجّل بيوصلك رابط تغيير كلمة المرور. افتحه بنفس المتصفح.','If this email has an account, we’ll send a reset link. Open it in this same browser.'),'ok');}catch(e){authIssue(button,e);}
    }},t('نسيت كلمة المرور؟','Forgot your password?')):mode==='login'?h('p',{class:'muted',id:'mk-recovery-hold'},t('استعادة كلمة المرور بالبريد مش مفعّلة حالياً.','Password recovery by email is not available yet.')):null,
    h('button',{type:'submit',class:'mk-entry-submit'+(mode==='login'?' mk-entry-login-submit':''),id:'loginbtn'},label,icon('left')),
    h('div',{class:'mk-entry-switch'},h('span',{},mode==='login'?t('أول مرة على مكيال؟','New to Mikyal?'):t('عندك حساب؟','Already have an account?')),h('button',{type:'button',class:'mk-entry-link',id:'authswitch',onclick:()=>{
      clearAuthNotices();renderLogin(mode==='login'?'signup':'login');$('#email')?.focus();
    }},mode==='login'?t('أنشئ حساب','Create an account'):t('تسجيل الدخول','Sign in'))));
  $('#app').replaceChildren(entryShell(mode,f,lang,()=>{
    if(waiting)return;useLanguage(lang==='ar'?'en':'ar');clearAuthNotices();renderLogin(mode,{email:em.value,password:pw.value});$('.mk-entry-language')?.focus();
  }));
  finishLaunch();
}
function renderPasswordReset(change){
  const lang=currentLanguage(),t=(ar,en)=>mkText(ar,en,lang);
  const input=id=>h('input',{id,type:'password',autocomplete:'new-password',minlength:8,required:true,dir:'ltr'});
  const pw=input('reset-password'),again=input('reset-repeat');let waiting=false;
  const submit=h('button',{type:'submit',class:'mk-entry-submit'},t('احفظ كلمة المرور الجديدة','Save new password'));
  const f=h('form',{class:'mk-entry-form',onsubmit:async ev=>{
    ev.preventDefault();if(waiting)return;clearActionIssue(submit);
    if(pw.value!==again.value)return actionIssue(submit,t('كلمتا المرور مش متطابقتين.','The passwords do not match.'));
    waiting=true;const finish=actionBusy(submit,{label:t('جارٍ حفظ كلمة المرور…','Saving password…'),mode:'brand'});
    try{
      const {revoked}=await change(pw.value);pw.value=again.value='';renderLogin();
      authToast(revoked?t('تم تغيير كلمة المرور وإنهاء الجلسات. سجّل دخولك من جديد.','Password updated and sessions signed out. Sign in again.'):t('تم تغيير كلمة المرور، بس ما قدرنا نأكد إنهاء الجلسات الثانية.','Password updated. We could not confirm sign-out on other devices.'),revoked?'ok':'error');
    }catch{actionIssue(submit,t('ما قدرنا نحفظ كلمة المرور.','Could not save the new password.'),t('جرّب كلمة مرور أقوى أو اطلب رابط جديد.','Try a stronger password or request a new link.'));}
    finally{waiting=false;finish?.();}
  }},h('div',{class:'mk-entry-field'},h('label',{for:pw.id},t('كلمة المرور الجديدة','New password')),h('div',{class:'mk-entry-input'},icon('lock'),pw)),
  h('div',{class:'mk-entry-field'},h('label',{for:again.id},t('أعد كتابة كلمة المرور','Confirm password')),h('div',{class:'mk-entry-input'},icon('lock'),again)),submit,
  h('button',{type:'button',class:'mk-entry-link',onclick:()=>{if(!waiting)renderLogin();}},t('رجوع لتسجيل الدخول','Back to sign in')));
  $('#app').replaceChildren(entryShell('reset',f,lang,()=>{if(waiting)return;useLanguage(lang==='ar'?'en':'ar');renderPasswordReset(change);}));
  finishLaunch();pw.focus();
}
function renderSetup() {
  const nm=h('input',{id:'bname',required:true,placeholder:'مثال: متجر الساحة',autocomplete:'organization'});
  const form=h('form',{class:'mk-entry-form mk-entry-setup-form',onsubmit:async ev=>{
    ev.preventDefault();const btn=ev.currentTarget.querySelector('button');if(btn.disabled)return;
    clearActionIssue(btn);const name=nm.value.trim();if(!name){actionIssue(btn,'اسم المحل ناقص.','اكتب الاسم قبل إنشاء المنشأة.');return;}
    const finish=actionBusy(btn,{label:'جارٍ إنشاء المنشأة…'});btn.disabled=true;try{await API.rpc('create_business',{p_name:name});clearAuthNotices();await boot();}catch(e){actionIssue(btn,e.offline?'ما في اتصال بالإنترنت.':'ما قدرنا نتأكد من إنشاء المنشأة.','تأكّد من الاتصال ومن قائمة المنشآت قبل ما تعيد الطلب.');}finally{finish?.();btn.disabled=false;}
  }},h('h2',{},'اسم المنشأة'),h('p',{class:'mk-entry-setup-copy'},'اختَر الاسم اللي بدك يظهر في مساحة العمل.'),
     h('div',{class:'mk-entry-field'},h('label',{for:'bname'},'اسم المحل'),h('div',{class:'mk-entry-input'},icon('store'),nm)),
     h('button',{type:'submit',class:'mk-entry-submit',id:'createbiz'},'إنشاء المنشأة',icon('left')));
  const hero=h('section',{class:'mk-entry-hero'},h('span',{class:'mk-entry-kicker'},'البداية مع مكيال'),h('h1',{id:'mk-entry-title'},'إعداد منشأتك'),h('p',{},'بتبدأ بمستودع وصندوق وحسابات جاهزة. إنت المالك.'));
  const defaults=h('ul',{class:'mk-entry-ready','aria-label':'ما يتم تجهيزه تلقائياً'},[['package','المستودع الرئيسي'],['wallet','صندوق نقدي'],['list','شجرة الحسابات والأدوار']].map(([glyph,label])=>h('li',{},icon(glyph),label)));
  $('#app').replaceChildren(h('main',{class:'mk-entry mk-entry-setup',lang:'ar','aria-labelledby':'mk-entry-title'},h('div',{class:'mk-entry-wrap'},
    h('header',{class:'mk-entry-top'},h('div',{class:'mk-entry-brand'},h('span',{class:'mk-entry-logo','aria-hidden':'true'},mikyalMark()),h('strong',{},'مكيال')),entryTheme()),
    h('div',{class:'mk-entry-grid'},h('div',{class:'mk-entry-setup-side'},hero,defaults),form))));
  finishLaunch();
}

let current = 'dashboard';
let register = null;
let navigation = 0, initialRoute = true, legacyListeners = null, home = null, sale = null, routed = false, mountedHash = null;
addEventListener('hashchange', () => { if (routed) route(); });
addEventListener('mikyal:refresh-register',()=>{if(routed&&current==='sales'&&location.hash.split('/')[2]&&location.hash.split('/')[2]!=='new')route();});
addEventListener('mikyal:refresh-finder',()=>{if(routed&&current==='invoices'&&document.querySelector('.mk-invoice-finder'))route();});
addEventListener('mikyal:refresh-correction',()=>{const frame=document.querySelector('.mk-invoice-correction-page'),draft=frame?.invoiceCorrection;if(!routed||current!=='invoices'||!draft||draft.changed())return;draft.dispose();frame.invoiceCorrection=null;route();});
addEventListener('mikyal:refresh-logs',()=>{if(routed&&current==='sync'&&document.querySelector('.mk-operation-logs'))route();});
addEventListener('mikyal:refresh-stock',()=>{if(routed&&current==='inventory'&&/^#\/inventory(?:[/?](?:list|quick)?|$)/.test(location.hash))route();});
function renderShell() {
  legacyListeners?.abort();
  legacyListeners = new AbortController();
  const { signal } = legacyListeners;
  const menuItems = () => {
    const perms=SY.state.pullAccess?.business===ctx.business?SY.state.pullAccess.permissions:ctx.perms;
    if(perms.includes('cashier.workspace'))return NAV.filter(n=>['dashboard','sales','invoices','sync','settings'].includes(n[0]));
    return NAV.filter(n=>!n[3]||can(perms,n[3])||(n[0]==='reports'&&(can(perms,'reports.view_cost')||can(perms,'finance.manage'))));
  };
  const items=menuItems();
  const link = (n, cls = '') => h('a', { href: '#/' + n[0], dataset: { nav: n[0] }, class: cls, 'aria-label': n[1] }, icon(NAVICON[n[2]]), h('span', { class: 'nl-full' }, n[1]), h('span', { class: 'nl-short' }, NAV_SHORT[n[0]] || n[1]));
  const bar = h('div', { class: 'bar', id: 'statusbar' });
  const main = h('main', { class: 'main', id: 'main' });
  const side=h('nav',{class:'side'},h('h1',{},h('i'),ctx.businesses.find(x=>x.id===ctx.business)?.name||'محل الجملة'),items.map(n=>link(n)));
  const dock=bottomNav(()=>SY.state.pullAccess?.business===ctx.business?SY.state.pullAccess.permissions:ctx.perms);
  $('#app').replaceChildren(h('div',{},bar,h('div',{class:'shell'},side,main),dock));
  let key=items.map(x=>x[0]).join('|');
  const refreshMenus=()=>{
    if(signal.aborted)return;
    const next=menuItems();const value=next.map(x=>x[0]).join('|');if(key===value)return;key=value;
    side.replaceChildren(side.firstElementChild,...next.map(n=>link(n)));dock.updateLinks();markNavCurrent();
  };
  readyForCatalog.then(refreshMenus);addEventListener('syncstate',refreshMenus,{signal});
  addEventListener('syncstate', updateBar, { signal });
  addEventListener('mikyal:language',()=>{if(localizeLegacyShell()){paintLocalizedShell();void updateBar();}},{signal});
  paintLocalizedShell();void updateBar();
}
function bottomNav(perms) {
  const entry=(group,href,glyph)=>h('a',{href,dataset:{dockGroup:group}},icon(glyph),h('span'));
  const dash=entry('dashboard','#/dashboard','home'),inv=entry('invoices','#/sales/list','receipt'),stock=entry('inventory','#/inventory','package');
  const tools=entry('pricing','#/pricing','chart-bar');
  const refreshLabels=(lang)=>{const en=lang==='en';nav.lang=lang;nav.dir=en?'ltr':'rtl';nav.setAttribute('aria-label',en?'Main navigation':'التنقل الرئيسي');dash.lastElementChild.textContent=en?'Home':'الرئيسية';inv.lastElementChild.textContent=en?'Invoices':'الفواتير';stock.lastElementChild.textContent=en?'Inventory':'المخزون';tools.lastElementChild.textContent=en?'Tools':'الأدوات';if(perms().includes('cashier.workspace')){if(stock.isConnected)stock.replaceWith(tools);}else if(tools.isConnected){tools.replaceWith(stock);}btn.lastElementChild.textContent=en?'More':'المزيد';};
  const menu=sharedMore({items:()=>sectionEntries(perms()),onLanguage:refreshLabels});
  menu.id='moresheet';
  const btn=h('button',{type:'button',class:'morebtn',id:'morebtn','aria-haspopup':'dialog','aria-expanded':'false','aria-controls':'moresheet',onclick:()=>{
    menu.openMore(btn);btn.setAttribute('aria-expanded','true');
  }},icon('ellipsis'),h('span'));
  menu.addEventListener('close',()=>btn.setAttribute('aria-expanded','false'));
  const nav=h('nav',{class:'mk-legacy-dock mk-mobile-dock'},dash,inv,perms().includes('cashier.workspace')?tools:stock,btn);refreshLabels(currentLanguage());
  const host=h('div',{class:'mk-legacy-dock-host'},nav,menu);host.updateLinks=()=>{menu.refreshMore();refreshLabels(currentLanguage());};host.refreshLocale=()=>refreshLabels(currentLanguage());return host;
}
function markNavCurrent(){
  document.querySelectorAll('[data-nav]').forEach(a => {
    const active = a.dataset.nav === current;
    a.classList.toggle('on', active);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  paintLocalizedShell();
  const group=['sales','purchases','invoices'].includes(current)?'invoices':current;
  document.querySelectorAll('[data-dock-group]').forEach(a=>{
    if(a.dataset.dockGroup===group)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
  });
  const more=$('#morebtn');
  if(more)more.classList.toggle('on',!['dashboard','invoices','inventory'].includes(group));
}
async function updateBar() {
  const bar = $('#statusbar'); if (!bar) return; const c = await SY.counts(); const S = SY.state;
  if(bar!==$('#statusbar'))return;
  const en=localizedShellEnglish(),T=(ar,eng)=>en?eng:ar;bar.lang=en?'en':'ar';
  const st=!navigator.onLine?['off',T('غير متصل — تعمل محلياً','Offline · working on this device')]:S.flushing?['sync',T('جارٍ المزامنة…','Syncing…')]:c.pending?['sync',T('بانتظار المزامنة','Waiting to sync')]:current==='sync'&&c.failed?['',T('متصل','Online')]:['',T('متصل ومتزامن','Online and synced')];
  bar.replaceChildren(h('span',{id:'conn'},h('i',{class:'dot '+st[0]}),st[1]),
    h('span',{class:'tools'},c.pending?h('a',{href:'#/sync',id:'pendingcount'},T(`معلّقة: ${c.pending}`,`Pending: ${c.pending}`)):'',' ',c.failed?h('a',{href:'#/sync',class:'bad',id:'failedcount'},icon('triangle-alert'),T(` فاشلة: ${c.failed}`,` Failed: ${c.failed}`)):'',
      S.lastSync?h('span',{class:'muted'},T(' آخر مزامنة ',' Last sync ')+new Date(S.lastSync).toLocaleTimeString(en?'en-GB':'ar')):'',
      h('button',{class:'iconbtn',id:'themebtn',title:T('الوضع الداكن/الفاتح','Light or dark mode'),'aria-label':T('تبديل الوضع الداكن','Toggle dark mode'),onclick:()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(t);try{localStorage.setItem('theme',t);}catch{}}},icon('moon'))));
}
function retireStandalone(){
  home?.dispose();home=null;
  sale?.dispose();sale=null;
  register?.dispose();register=null;
}
function retireToStandalone(){retireStandalone();legacyListeners?.abort();legacyListeners=null;}
function commitLegacy(content){
  if(!$('#main')){retireStandalone();renderShell();}
  $('#main').replaceChildren(content);markNavCurrent();
}
async function route() {
  const epoch=++navigation,app=$('#app'),previous=app.querySelector('#main > *')||app.firstElementChild;
  try {await renderRoute(epoch);}
  finally {if(epoch===navigation){
    const next=app.querySelector('#main > *')||app.firstElementChild,hash=location.hash;
    // Reset once, on the finished destination. Never clamp the old scroll to a temporary shell.
    if(previous!==next&&mountedHash!==null&&mountedHash!==hash&&!app.querySelector('.mk-register[data-view=list]'))window.scrollTo({top:0,left:0,behavior:'instant'});
    mountedHash=hash;finishRouteLoading();finishLaunch();
  }}
}
async function renderRoute(epoch) {
  const wasLocalizedShell=localizeLegacyShell();
  document.querySelector('#mk-pricing')?.pricing?.dispose();
  const [name, sub, docId] = (location.hash.replace('#/', '') || 'dashboard').split('/');
  const correction=document.querySelector('.mk-invoice-correction'),correctionDraft=correction?.invoiceCorrection;
  if(correctionDraft){
    if(correctionDraft.currentHash&&correctionDraft.currentHash===location.hash)return;
    if(correctionDraft.changed?.()){
      const target=location.hash||'#/dashboard';history.replaceState(history.state,'',correctionDraft.currentHash);
      correctionDraft.ask(()=>{correctionDraft.dispose();correction.invoiceCorrection=null;location.hash=target;});return;
    }
    correctionDraft.dispose();correction.invoiceCorrection=null;
  }
  const reports=document.querySelector('.mk-reports-board');if(reports?.reportsBoard){reports.reportsBoard.dispose();reports.reportsBoard=null;}
  const stock=document.querySelector('.mk-stock-board,.mk-product-profile,.mk-inventory-report');if(stock?.stockBoard){stock.stockBoard.dispose();stock.stockBoard=null;}
  const statement=document.querySelector('.mk-party-statement');if(statement?.partyStatement){statement.partyStatement.dispose();statement.partyStatement=null;}
  const directory=document.querySelector('.mk-party-accounts');if(directory?.accountDirectory){directory.accountDirectory.dispose();directory.accountDirectory=null;}
  const payPage=document.querySelector('.mk-supplier-pay'),supplierPayment=payPage?.supplierPaymentDraft;
  if(supplierPayment){
    const target=location.hash;
    if(target===supplierPayment.currentHash)return;
    if(supplierPayment.changed()&&!supplierPayment.ask()){history.replaceState(history.state,'',supplierPayment.currentHash);return;}
    supplierPayment.dispose();payPage.supplierPaymentDraft=null;
  }
  const currentPurchase=document.querySelector('.mk-purchase')?.purchaseDraft;
  if(currentPurchase&&current==='purchases'){
    if(name==='purchases'){currentPurchase.show(sub, docId);return;}
    if(currentPurchase.changed()){
      const target=location.hash||'#/dashboard';history.replaceState(history.state,'',currentPurchase.currentHash());
      currentPurchase.ask(()=>{currentPurchase.dispose();const pg=document.querySelector('.mk-purchase');if(pg)pg.purchaseDraft=null;location.hash=target;});return;
    }
    currentPurchase.dispose();
  }
  if (sale?.hasUnsaved() && (name!=='sales'||(sub&&sub!=='new'))) {
    const target=location.hash||'#/dashboard';history.replaceState(history.state,'','#/sales');
    sale.askLeave(()=>{location.hash=target;});return;
  }
  current = (name==='pricing'||NAV.some(([route]) => route === name)) ? name : 'dashboard';
  if(wasLocalizedShell!==localizeLegacyShell())void updateBar();
  const routeKind=current==='sales'&&sub&&sub!=='new'?'register':current;
  const routeWireframe={dashboard:'dashboard',register:'list',sales:'detail',purchases:sub==='list'?'list':'detail',items:'catalog',inventory:'catalog',reports:'report',finance:'form',invoices:'list',sync:'table',settings:'form'};
  beginRouteLoading(routeKind,routeWireframe[routeKind]||'list');
  if (current === 'dashboard') {
    if (home) return;
    try {
      // Load only the home module on this route, without loading catalog rows for a summary.
      const { mountHome } = await homeModule();
      if (epoch !== navigation) return;
      retireToStandalone();home = mountHome($('#app'), ctx, { applyTheme, focus: !initialRoute });
    } catch {
      if(epoch===navigation){retireToStandalone();$('#app').replaceChildren(h('p',{role:'alert'},'تعذّر فتح الرئيسية. حدّث الصفحة وحاول مجددًا.'));}
    } finally { if (epoch === navigation) initialRoute = false; }
    return;
  }
  try { await routeStyles(); }
  catch {
    if (epoch === navigation) {
      retireToStandalone();$('#app').replaceChildren(h('p',{role:'alert'},'تعذّر تحميل شكل الصفحة. حدّث الصفحة وحاول مجددًا.'));
    }
    return;
  }
  if (epoch !== navigation) return;
  // Navigation reflects the server-issued workspace marker. It is not the access boundary.
  if(!['sales','pricing','invoices','settings','sync'].includes(current)||current==='invoices'||current==='sync'){
    await readyForCatalog;if(epoch!==navigation)return;
    const verified=SY.state.pullAccess?.business===ctx.business?SY.state.pullAccess.permissions:ctx.perms;
    const section=(sub||'').split('?')[0];
    const ownActions=verified.includes('cashier.sales_actions');
    const allowedReceipt=ownActions&&current==='finance'&&section==='customer-receipt';
    if(verified.includes('cashier.workspace')&&(!['invoices','sync'].includes(current)&&!allowedReceipt||
       current==='invoices'&&(['history','purchase'].includes(section)||section==='edit'&&(!ownActions||docId!=='sale'))||
       current==='invoices'&&section==='classic'&&(docId||'').split('?')[0]==='purchase'||
       current==='sync'&&['server','audit','revisions','classic'].includes(section))){
      commitLegacy(h('section',{class:'card',role:'status'},h('h1',{},mkText('هالقسم مش ضمن صلاحيتك','This page is outside your access')),
        h('a',{href:'#/dashboard'},mkText('ارجع لشغلك','Back to My work'))));return;
    }
  }
  if (current==='pricing') {
    const app=$('#app');
    try {
      const {mountPricing}=await import('./mikyal-pricing.js');
      if(epoch!==navigation)return;
      retireToStandalone();app.replaceChildren(mountPricing(ctx,{applyTheme,focus:!initialRoute}));
    } catch {
      if(epoch===navigation){retireToStandalone();app.replaceChildren(h('p',{role:'alert'},mkText('تعذّر فتح التسعير. حدّث الصفحة وحاول مجدداً.','Could not open Pricing. Reload and try again.')));}
    } finally {if(epoch===navigation)initialRoute=false;}
    return;
  }
  const classicPath=sub?.split('?')[0],classicKey=docId?.split('?')[0];
  if(current==='reports'&&(classicPath==='classic'||classicPath==='statement-classic')){
    const app=$('#app');
    try{
      const needsCatalog=classicPath==='statement-classic'||['statement','item'].includes(classicKey)||!classicKey;
      const [{classicDatedDestination}]=await Promise.all([import('./views.js'),needsCatalog?readyForCatalog.then(loadCatalog):null]);if(epoch!==navigation)return;
      const content=await classicDatedDestination(ctx,applyTheme);if(epoch!==navigation)return;
      if(content){retireToStandalone();app.replaceChildren(content);}
    }catch{if(epoch===navigation){retireToStandalone();app.replaceChildren(h('p',{class:'rdp-notice',role:'alert'},mkText('تعذّر فتح التقارير القديمة. حدّث الصفحة وحاول مرة ثانية.','Could not open Classic reports. Reload and try again.')));}}
    finally{if(epoch===navigation)initialRoute=false;}
    return;
  }
  if (current === 'sales' && sub && sub !== 'new') {
    const app = $('#app');
    try {
      const {mountRegister} = await import('./mikyal-register.js');
      if (epoch !== navigation) return;
      retireToStandalone();
      register = mountRegister(app, ctx, {detail:sub==='detail' ? docId : null, applyTheme, focus:!initialRoute});
    } catch {if (epoch === navigation) {retireToStandalone();app.replaceChildren(h('p', {role:'alert'}, 'تعذّر فتح الفواتير. حاول مجددًا.'));}}
    finally {if (epoch === navigation) initialRoute = false;}
    return;
  }
  if (current === 'sales') {
    if (sale) return;
    const app = $('#app');
    try {
      const mod = import('./mikyal-sale.js');
      await readyForCatalog;
      const [{ mountSale }, catalog, scope] = await Promise.all([mod, loadCatalog(), D.kvGet('mikyal_sale_access')]);
      if (epoch !== navigation) return;
      const actor = API.getSession()?.user?.id;
      const business=ctx.business, device=SY.state.device;
      const manageCatalog=async(request,{active,changed,signal})=>{
        const canWrite=()=>!!actor&&epoch===navigation&&ctx.business===business&&API.getSession()?.user?.id===actor&&device===SY.state.device&&active();
        if(!canWrite())return;
        const {saleCatalogEditor}=await import('./views.js');
        if(canWrite())await saleCatalogEditor(request,{active:canWrite,changed,signal,scope:{actor,business,active:canWrite}});
      };
      retireToStandalone();sale = mountSale(app, ctx, { catalog, scope: actor && scope?.user === actor ? scope : null, applyTheme, focus: !initialRoute, manageCatalog });
    } catch {
      if (epoch === navigation) {retireToStandalone();app.replaceChildren(h('p', { role: 'alert' }, 'تعذّر فتح فاتورة البيع. حدّث الصفحة وحاول مجددًا.'));}
    } finally { if (epoch === navigation) initialRoute = false; }
    return;
  }
  initialRoute=false;
  const routeName=current;
  try {
    const [{views}]=await Promise.all([import('./views.js'),readyForCatalog.then(loadCatalog)]);
    if(epoch!==navigation)return;
    const content=await views[routeName](ctx);
    if(epoch===navigation)commitLegacy(content);
  }catch(e){
    if(epoch===navigation)commitLegacy(h('div',{class:'card bad',role:'alert'},'تعذّر التحميل: '+errText(e)));
  }
}
export const refresh = route;
export async function switchBusiness(id) { await D.kvSet('business_id', id); location.reload(); }
function retireSession(){routed=false;++navigation;location.hash='';retireToStandalone();renderLogin();}
addEventListener('mikyal:session-ended',retireSession);
export async function doLogout() {
  const ending=API.logout();retireSession();
  const {revoked,localCleared}=await ending;
  if(localCleared===false&&!API.getSession())return authToast(mkText('ما تأكّدنا من مسح تسجيل الدخول المحفوظ على هالجهاز.','We could not confirm this device cleared the saved sign-in.'),'error');
  if(!revoked&&!API.getSession())authToast(mkText('سجّلنا خروجك من التطبيق. ما قدرنا نأكد إنهاء الجلسة على الخادم.','You signed out of the app. We could not confirm that the server session ended.'),'error');
}
installPageHeaders($('#app'));
coreStylesReady().then(boot,()=>window.dispatchEvent(new Event('mikyal:startup-error')));
