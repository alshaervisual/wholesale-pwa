import { h, $, toast, errText, today, monthStart, money } from './util.js';
import * as D from './idb.js';
import * as API from './api.js';
import * as SY from './sync.js';
import { loadCatalog, can } from './data.js';
import { views } from './views.js';

export const ctx = { business: null, businesses: [], perms: [], user: null };
const NAV = [
  ['dashboard', 'لوحة التحكم', '📊', null], ['sales', 'المبيعات', '🛒', 'sales.create'], ['purchases', 'المشتريات', '📦', 'purchases.create'],
  ['items', 'الأصناف والجهات', '🏷️', null], ['inventory', 'المخزون والجرد', '🧮', null], ['finance', 'المال والحسابات', '💰', 'finance.manage'],
  ['reports', 'التقارير', '📈', 'reports.view'], ['sync', 'المزامنة', '🔄', null], ['settings', 'الإعدادات', '⚙️', null]];

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

async function boot() {
  await API.loadSession();
  if (!API.getSession()) return renderLogin();
  try { await enterBusiness(); } catch (e) { if (e.offline) await enterOffline(); else { toast(errText(e), 'error'); renderLogin(); } }
}
async function enterOffline() {   // بدون اتصال: نستخدم آخر منشأة محفوظة محلياً
  const b = await D.kvGet('business'); if (!b) { toast('لا اتصال ولا بيانات محلية: اتصل بالإنترنت أول مرة', 'error'); return renderLogin(); }
  ctx.business = b.id; ctx.businesses = [b]; ctx.perms = (await D.kvGet('permissions')) || [];
  await startApp(b.id);
}
async function enterBusiness() {
  const bs = await API.rpc('my_businesses'); ctx.businesses = bs;
  if (!bs.length) return renderSetup();
  const savedId = await D.kvGet('business_id'); const b = bs.find(x => x.id === savedId) || bs[0];
  await D.kvSet('business', b); await D.kvSet('business_id', b.id); ctx.business = b.id;
  await startApp(b.id, true);
}
async function startApp(bid, online) {
  let dev = await D.kvGet('device_' + bid);
  if (!dev && navigator.onLine) { dev = await API.rpc('register_device', { p_business: bid, p_label: navigator.userAgent.slice(0, 60), p_fingerprint: await fingerprint() }); await D.kvSet('device_' + bid, dev); }
  await SY.init(bid, dev);
  if (online && navigator.onLine) { try { await SY.flush(); await SY.pull(); } catch {} }
  ctx.perms = (await D.kvGet('permissions')) || [];
  await loadCatalog(); renderShell();
}
async function fingerprint() { let f = await D.kvGet('fingerprint'); if (!f) { f = crypto.randomUUID(); await D.kvSet('fingerprint', f); } return f; }

function renderLogin(mode = 'login') {
  const em = h('input', { type: 'email', id: 'email', autocomplete: 'username', required: true }), pw = h('input', { type: 'password', id: 'pw', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minlength: 8 });
  const f = h('form', { class: 'login card', onsubmit: async ev => {
    ev.preventDefault();
    try {
      if (mode === 'signup') { await API.signup(em.value, pw.value); toast('تم إنشاء الحساب. إن طُلب تأكيد البريد فأكّده ثم سجّل الدخول', 'ok'); return renderLogin(); }
      await API.login(em.value, pw.value); await boot();
    } catch (e) { toast(e.offline ? 'يلزم اتصال بالإنترنت لتسجيل الدخول' : errText(e), 'error'); }
  } }, h('h2', {}, 'نظام محل الجملة'), h('label', { for: 'email' }, 'البريد الإلكتروني'), em, h('label', { for: 'pw' }, 'كلمة المرور (8 أحرف فأكثر)'), pw,
    h('button', { class: 'btn', style: 'width:100%;margin-top:12px', id: 'loginbtn' }, mode === 'login' ? 'دخول' : 'إنشاء حساب'),
    h('p', { class: 'muted' }, h('a', { href: '#', onclick: e => { e.preventDefault(); renderLogin(mode === 'login' ? 'signup' : 'login'); } }, mode === 'login' ? 'ليس لديك حساب؟ أنشئ حساباً' : 'لديك حساب؟ سجّل الدخول')));
  $('#app').replaceChildren(f);
}
function renderSetup() {
  const nm = h('input', { id: 'bname', required: true, placeholder: 'اسم المحل' });
  $('#app').replaceChildren(h('form', { class: 'login card', onsubmit: async ev => { ev.preventDefault(); try { await API.rpc('create_business', { p_name: nm.value }); await boot(); } catch (e) { toast(errText(e), 'error'); } } },
    h('h2', {}, 'إنشاء المنشأة'), h('p', { class: 'muted' }, 'سيُنشأ المستودع الرئيسي والصندوق وشجرة الحسابات والأدوار تلقائياً. أنت المالك.'), h('label', {}, 'اسم المحل'), nm, h('button', { class: 'btn', style: 'width:100%;margin-top:12px', id: 'createbiz' }, 'إنشاء')));
}

let current = 'dashboard';
function renderShell() {
  const items = NAV.filter(n => !n[3] || can(ctx.perms, n[3]) || (n[0] === 'reports' && can(ctx.perms, 'reports.view_cost')));
  const link = (n, cls = '') => h('a', { href: '#/' + n[0], dataset: { nav: n[0] }, class: cls }, h('span', {}, n[2]), ' ', n[1]);
  const bar = h('div', { class: 'bar', id: 'statusbar' });
  const main = h('main', { class: 'main', id: 'main' });
  $('#app').replaceChildren(h('div', {}, bar, h('div', { class: 'shell' }, h('nav', { class: 'side' }, h('h1', {}, '🏪 ' + (ctx.businesses[0]?.name || 'محل الجملة')), items.map(n => link(n))), main), h('nav', { class: 'bottom' }, items.map(n => link(n)))));
  addEventListener('hashchange', route); window.addEventListener('syncstate', updateBar); updateBar(); route();
}
async function updateBar() {
  const bar = $('#statusbar'); if (!bar) return; const c = await SY.counts(); const S = SY.state;
  const st = !navigator.onLine ? ['off', 'غير متصل — تعمل محلياً'] : S.flushing ? ['sync', 'جارٍ المزامنة…'] : c.pending ? ['sync', 'بانتظار المزامنة'] : ['', 'متصل ومتزامن'];
  bar.replaceChildren(h('span', { id: 'conn' }, h('i', { class: 'dot ' + st[0] }), st[1]),
    h('span', {}, c.pending ? h('a', { href: '#/sync', id: 'pendingcount' }, `معلّقة: ${c.pending}`) : '', ' ', c.failed ? h('a', { href: '#/sync', class: 'bad', id: 'failedcount' }, `⚠ فاشلة: ${c.failed}`) : '',
      S.lastSync ? h('span', { class: 'muted' }, ' آخر مزامنة ' + new Date(S.lastSync).toLocaleTimeString('ar')) : ''));
}
async function route() {
  const name = (location.hash.replace('#/', '') || 'dashboard').split('/')[0]; current = views[name] ? name : 'dashboard';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === current));
  const main = $('#main'); main.replaceChildren(h('p', { class: 'muted' }, 'جارٍ التحميل…'));
  try { await loadCatalog(); main.replaceChildren(await views[current](ctx)); } catch (e) { main.replaceChildren(h('div', { class: 'card bad' }, 'تعذّر التحميل: ' + errText(e))); }
}
export const refresh = route;
export async function switchBusiness(id) { await D.kvSet('business_id', id); location.reload(); }
export async function doLogout() { await API.logout(); await D.kvSet('business', null); location.hash = ''; location.reload(); }
boot();
