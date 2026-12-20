import { h, $, toast, errText } from './util.js';
import * as D from './idb.js';
import * as API from './api.js';
import * as SY from './sync.js';
import { loadCatalog, can } from './data.js';
import { beginLaunch, finishLaunch, beginRouteLoading, finishRouteLoading } from './mikyal-loading.js';

export const ctx = { business: null, businesses: [], perms: [], user: null };
import { iconEl as icon } from './icons.js';
import { mikyalMark } from './mikyal-pilot-ui.js';
const NAVICON = { dashboard: 'layout-grid', sales: 'shopping-cart', purchases: 'arrow-down-left', items: 'package', inventory: 'clipboard-list', finance: 'wallet', reports: 'chart-bar', invoices: 'receipt', sync: 'refresh-cw', settings: 'settings' };
const NAV = [
  ['dashboard', 'لوحة التحكم', 'dashboard', null], ['sales', 'المبيعات', 'sales', 'sales.create'], ['purchases', 'المشتريات', 'purchases', 'purchases.create'],
  ['items', 'الأصناف والجهات', 'items', null], ['inventory', 'المخزون والجرد', 'inventory', null], ['finance', 'المال والحسابات', 'finance', 'finance.manage'],
  ['invoices', 'كاشف الفواتير', 'invoices', null], ['reports', 'التقارير', 'reports', 'reports.view'], ['sync', 'المزامنة', 'sync', null], ['settings', 'الإعدادات', 'settings', null]];
function applyTheme(t) { document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0E1626' : '#FAFAF7'; }
try { applyTheme(localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')); } catch { applyTheme('light'); }

if ('serviceWorker' in navigator) {
  const installWorker = () => {const run=()=>navigator.serviceWorker.register('sw.js').catch(()=>{});if('requestIdleCallback' in window) requestIdleCallback(run,{timeout:1500});else setTimeout(run,0);};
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

async function boot() {
  beginLaunch();
  try { await API.loadSession(); }
  catch { renderLogin(); return authToast('تعذّر استرجاع تسجيل الدخول. جرّب تسجّل من جديد.', 'error'); }
  if (!API.getSession()) return renderLogin();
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
function entryTheme() {
  const draw = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    const label = dark ? 'الوضع الفاتح' : 'الوضع الداكن';
    button.setAttribute('aria-label', label);button.title=label;
    button.replaceChildren(icon(dark ? 'sun' : 'moon'));
  };
  const button=h('button',{type:'button',class:'mk-entry-theme',onclick:()=>{
    const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
    applyTheme(next);try{localStorage.setItem('theme',next);}catch{} draw();
  }});
  draw();return button;
}
function entryShell(mode, form) {
  const login=mode==='login';
  return h('main',{class:'mk-entry',lang:'ar','aria-labelledby':'mk-entry-title'},
    h('div',{class:'mk-entry-wrap'},
      h('header',{class:'mk-entry-top'},h('div',{class:'mk-entry-brand'},h('span',{class:'mk-entry-logo','aria-hidden':'true'},mikyalMark()),h('strong',{},'مكيال')),entryTheme()),
      h('div',{class:'mk-entry-grid'},
        h('section',{class:'mk-entry-hero'},h('span',{class:'mk-entry-kicker'},'مساحة العمل'),h('h1',{id:'mk-entry-title'},login?'تسجيل الدخول':'إنشاء حساب'),h('p',{},login?'ارجع لفواتيرك ومخزونك وحساباتك.':'أنشئ حسابك وبعدها جهّز منشأتك.'),h('div',{class:'mk-entry-scope','aria-hidden':'true'},[['receipt','الفواتير'],['package','المخزون'],['wallet','الحسابات']].map(([glyph,label])=>h('span',{},icon(glyph),label)))),
        h('div',{class:'mk-entry-body'},form,h('p',{class:'mk-entry-foot'},icon('info'),'أول تسجيل دخول يحتاج إنترنت. بعدها بتقدر تشتغل محلياً عهالجهاز.')))));
}
function renderLogin(mode = 'login') {
  const em = h('input', { type: 'email', id: 'email', autocomplete: 'username', required: true, inputmode: 'email', dir: 'ltr', placeholder: 'name@example.com', autocapitalize: 'none', spellcheck: 'false' });
  const pw = h('input', { type: 'password', id: 'pw', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minlength: 8, dir: 'ltr', placeholder: mode === 'login' ? 'كلمة المرور' : '8 أحرف على الأقل' });
  const eye = h('button', { type: 'button', class: 'eye', id: 'pw-eye', 'aria-label': 'إظهار كلمة المرور', 'aria-pressed': 'false', onclick: () => { const show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(show)); eye.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'); eye.replaceChildren(icon(show ? 'eye-off' : 'eye')); } }, icon('eye'));
  let waiting = false;
  const f = h('form', { class: 'mk-entry-form', onsubmit: async ev => {
    ev.preventDefault();
    if (waiting) return;
    waiting = true; f.setAttribute('aria-busy','true'); f.querySelectorAll('button').forEach(x=>x.disabled=true);
    try {
      if (mode === 'signup') { await API.signup(em.value, pw.value); renderLogin(); return authToast('تم إنشاء الحساب. إن طُلب تأكيد البريد فأكّده ثم سجّل الدخول', 'ok'); }
      await API.login(em.value, pw.value); clearAuthNotices(); await boot();
    } catch (e) { authToast(e.offline ? 'يلزم اتصال بالإنترنت لتسجيل الدخول' : errText(e), 'error'); }
    finally { waiting=false; f.removeAttribute('aria-busy'); f.querySelectorAll('button').forEach(x=>x.disabled=false); }
  } },
    h('div',{class:'mk-entry-field'},h('label',{for:'email'},'البريد الإلكتروني'),h('div',{class:'mk-entry-input'},icon('mail'),em)),
    h('div',{class:'mk-entry-field'},h('label',{for:'pw'},'كلمة المرور'),h('div',{class:'mk-entry-input'},icon('lock'),pw,eye)),
    mode==='login'?h('button',{type:'button',class:'mk-entry-link',id:'forgot',onclick:async()=>{
      if(!em.value.trim())return authToast('اكتب بريدك أولاً ثم اضغط «نسيت كلمة المرور»','error');
      try{await API.recover(em.value.trim());authToast('إن كان البريد مسجّلاً فسيصلك رابط إعادة تعيين كلمة المرور','ok');}catch(x){authToast(errText(x),'error');}
    }},'نسيت كلمة المرور؟'):null,
    h('button',{type:'submit',class:'mk-entry-submit',id:'loginbtn'},mode==='login'?'دخول':'إنشاء الحساب',icon('left')),
    h('div',{class:'mk-entry-switch'},h('span',{},mode==='login'?'أول مرة على مكيال؟':'عندك حساب؟'),h('button',{type:'button',class:'mk-entry-link',id:'authswitch',onclick:()=>{
      clearAuthNotices();renderLogin(mode==='login'?'signup':'login');$('#email')?.focus();
    }},mode==='login'?'أنشئ حساب':'تسجيل الدخول')));
  $('#app').replaceChildren(entryShell(mode,f));
  finishLaunch();
}
function renderSetup() {
  const nm=h('input',{id:'bname',required:true,placeholder:'مثال: متجر الساحة',autocomplete:'organization'});
  const form=h('form',{class:'mk-entry-form mk-entry-setup-form',onsubmit:async ev=>{
    ev.preventDefault();const btn=ev.currentTarget.querySelector('button');if(btn.disabled)return;
    const name=nm.value.trim();if(!name){authToast('اكتب اسم المحل أولاً','error');return;}
    btn.disabled=true;try{await API.rpc('create_business',{p_name:name});clearAuthNotices();await boot();}catch(e){authToast(errText(e),'error');}finally{btn.disabled=false;}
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
let navigation = 0, initialRoute = true, legacyListeners = null, home = null, sale = null, routed = false;
addEventListener('hashchange', () => { if (routed) route(); });
function renderShell() {
  legacyListeners?.abort();
  legacyListeners = new AbortController();
  const { signal } = legacyListeners;
  const menuItems = () => {
    const perms=SY.state.pullAccess?.business===ctx.business?SY.state.pullAccess.permissions:ctx.perms;
    return NAV.filter(n=>!n[3]||can(perms,n[3])||(n[0]==='reports'&&(can(perms,'reports.view_cost')||can(perms,'finance.manage'))));
  };
  const items=menuItems();
  const SHORT = { items: 'الأصناف', inventory: 'المخزون', finance: 'المال', invoices: 'الفواتير' };
  const link = (n, cls = '') => h('a', { href: '#/' + n[0], dataset: { nav: n[0] }, class: cls, 'aria-label': n[1] }, icon(NAVICON[n[2]]), h('span', { class: 'nl-full' }, n[1]), h('span', { class: 'nl-short' }, SHORT[n[0]] || n[1]));
  const bar = h('div', { class: 'bar', id: 'statusbar' });
  const main = h('main', { class: 'main', id: 'main' });
  const side=h('nav',{class:'side'},h('h1',{},h('i'),ctx.businesses.find(x=>x.id===ctx.business)?.name||'محل الجملة'),items.map(n=>link(n)));
  const dock=bottomNav(items,link);
  $('#app').replaceChildren(h('div',{},bar,h('div',{class:'shell'},side,main),dock));
  let key=items.map(x=>x[0]).join('|');
  const refreshMenus=()=>{
    if(signal.aborted)return;
    const next=menuItems();const value=next.map(x=>x[0]).join('|');if(key===value)return;key=value;
    side.replaceChildren(side.firstElementChild,...next.map(n=>link(n)));dock.updateLinks(next);markNavCurrent();
  };
  readyForCatalog.then(refreshMenus);addEventListener('syncstate',refreshMenus,{signal});
  addEventListener('syncstate', updateBar, { signal }); updateBar();
}
function bottomNav(items, link) {
  const entry=(group,href,glyph,label)=>h('a',{href,dataset:{dockGroup:group}},icon(glyph),h('span',{},label));
  const menu=h('dialog',{class:'mk-dock-menu',id:'moresheet','aria-labelledby':'mk-dock-menu-title'});
  const btn=h('button',{type:'button',class:'morebtn',id:'morebtn','aria-haspopup':'dialog','aria-expanded':'false','aria-controls':'moresheet',onclick:()=>{
    menu.showModal();btn.setAttribute('aria-expanded','true');
  }},icon('ellipsis'),h('span',{},'المزيد'));
  const closeBtn=h('button',{type:'button',class:'mk-entry-theme',id:'moreclose','aria-label':'إغلاق',onclick:()=>menu.close()},icon('x'));
  const grouped=new Set(['dashboard','inventory']);
  const links=h('div',{class:'mk-dock-menu-links'});
  const updateLinks=next=>{const focused=links.contains(document.activeElement)?document.activeElement.dataset.nav:null;links.replaceChildren(...next.filter(n=>!grouped.has(n[0])).map(n=>link(n)));if(focused)([...links.children].find(a=>a.dataset.nav===focused)||closeBtn).focus();};
  updateLinks(items);
  menu.append(h('div',{class:'mk-dock-menu-head'},h('h2',{id:'mk-dock-menu-title'},'المزيد من الأقسام'),closeBtn),links);
  menu.addEventListener('close',()=>{btn.setAttribute('aria-expanded','false');if(btn.isConnected&&btn.getClientRects().length)btn.focus();});
  menu.addEventListener('click',e=>{if(e.target.closest('a[href]')||e.target===menu)menu.close();});
  const nav=h('nav',{class:'mk-legacy-dock mk-mobile-dock','aria-label':'التنقل الرئيسي'},
    entry('dashboard','#/dashboard','home','الرئيسية'),entry('invoices','#/sales/list','receipt','الفواتير'),entry('inventory','#/inventory','package','المخزون'),btn);
  const host=h('div',{class:'mk-legacy-dock-host'},nav,menu);host.updateLinks=updateLinks;return host;
}
function markNavCurrent(){
  document.querySelectorAll('[data-nav]').forEach(a => {
    const active = a.dataset.nav === current;
    a.classList.toggle('on', active);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const group=['sales','purchases','invoices'].includes(current)?'invoices':current;
  document.querySelectorAll('[data-dock-group]').forEach(a=>{
    if(a.dataset.dockGroup===group)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
  });
  const more=$('#morebtn');
  if(more)more.classList.toggle('on',!['dashboard','invoices','inventory'].includes(group));
}
async function updateBar() {
  const bar = $('#statusbar'); if (!bar) return; const c = await SY.counts(); const S = SY.state;
  const st = !navigator.onLine ? ['off', 'غير متصل — تعمل محلياً'] : S.flushing ? ['sync', 'جارٍ المزامنة…'] : c.pending ? ['sync', 'بانتظار المزامنة'] : ['', 'متصل ومتزامن'];
  bar.replaceChildren(h('span', { id: 'conn' }, h('i', { class: 'dot ' + st[0] }), st[1]),
    h('span', { class: 'tools' }, c.pending ? h('a', { href: '#/sync', id: 'pendingcount' }, `معلّقة: ${c.pending}`) : '', ' ', c.failed ? h('a', { href: '#/sync', class: 'bad', id: 'failedcount' }, icon('triangle-alert'), ` فاشلة: ${c.failed}`) : '',
      S.lastSync ? h('span', { class: 'muted' }, ' آخر مزامنة ' + new Date(S.lastSync).toLocaleTimeString('ar')) : '',
      h('button', { class: 'iconbtn', id: 'themebtn', title: 'الوضع الداكن/الفاتح', 'aria-label': 'تبديل الوضع الداكن', onclick: () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; applyTheme(t); try { localStorage.setItem('theme', t); } catch {} } }, icon('moon'))));
}
async function route() {
  const epoch = ++navigation;
  try { await renderRoute(epoch); }
  finally { if (epoch === navigation) { finishRouteLoading(); finishLaunch(); } }
}
async function renderRoute(epoch) {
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
  current = NAV.some(([route]) => route === name) ? name : 'dashboard';
  beginRouteLoading(current === 'sales' && sub && sub !== 'new' ? 'register' : current);
  if (current !== 'sales' || (sub && sub !== 'new')) { sale?.dispose(); sale = null; }
  if (current !== 'sales' || !sub || sub === 'new') { register?.dispose(); register = null; }
  if (current === 'dashboard') {
    if (home) return;
    legacyListeners?.abort(); legacyListeners = null;
    try {
      // Load only the home module on this route, without loading catalog rows for a summary.
      const { mountHome } = await homeModule();
      if (epoch !== navigation) return;
      home = mountHome($('#app'), ctx, { applyTheme, focus: !initialRoute });
    } catch {
      if (epoch === navigation) $('#app').replaceChildren(h('p', { role: 'alert' }, 'تعذّر فتح الرئيسية. حدّث الصفحة وحاول مجددًا.'));
    } finally { if (epoch === navigation) initialRoute = false; }
    return;
  }
  try { await routeStyles(); }
  catch {
    if (epoch === navigation) {
      home?.dispose(); home = null;
      $('#app').replaceChildren(h('p',{role:'alert'},'تعذّر تحميل شكل الصفحة. حدّث الصفحة وحاول مجددًا.'));
    }
    return;
  }
  if (epoch !== navigation) return;
  if (current === 'sales' && sub && sub !== 'new') {
    const app = $('#app');
    try {
      const {mountRegister} = await import('./mikyal-register.js');
      if (epoch !== navigation) return;
      home?.dispose(); home = null;
      legacyListeners?.abort(); legacyListeners = null;
      register?.dispose();
      register = mountRegister(app, ctx, {detail:sub==='detail' ? docId : null, applyTheme, focus:!initialRoute});
    } catch {if (epoch === navigation) {home?.dispose();home=null;app.replaceChildren(h('p', {role:'alert'}, 'تعذّر فتح الفواتير. حاول مجددًا.'));}}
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
      home?.dispose(); home = null;
      legacyListeners?.abort(); legacyListeners = null;
      sale = mountSale(app, ctx, { catalog, scope: actor && scope?.user === actor ? scope : null, applyTheme, focus: !initialRoute, manageCatalog });
    } catch {
      if (epoch === navigation) {home?.dispose();home=null;app.replaceChildren(h('p', { role: 'alert' }, 'تعذّر فتح فاتورة البيع. حدّث الصفحة وحاول مجددًا.'));}
    } finally { if (epoch === navigation) initialRoute = false; }
    return;
  }
  home?.dispose(); home = null; initialRoute = false;
  if (!$('#main')) renderShell();
  markNavCurrent();
  const main = $('#main'); const routeName = current;
  main.replaceChildren(h('div', { class: 'mk-route-placeholder', 'aria-hidden':'true' }));
  try {
    const [{ views }] = await Promise.all([import('./views.js'), readyForCatalog.then(loadCatalog)]);
    if (epoch !== navigation) return;
    const content = await views[routeName](ctx);
    if (epoch === navigation) main.replaceChildren(content);
  } catch (e) {
    if (epoch === navigation) main.replaceChildren(h('div', { class: 'card bad' }, 'تعذّر التحميل: ' + errText(e)));
  }
}
export const refresh = route;
export async function switchBusiness(id) { await D.kvSet('business_id', id); location.reload(); }
export async function doLogout() { await API.logout(); await D.kvSet('business', null); location.hash = ''; location.reload(); }
boot();
