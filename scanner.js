// قارئ الباركود: (1) ماسح USB/بلوتوث يعمل كلوحة مفاتيح (Enter بعد الكود) داخل حقل البحث، (2) كاميرا الجوال عبر BarcodeDetector إن توفّر.
// الباركود يُعامل نصاً دائماً (لا تحويل إلى رقم) حتى لا تضيع الأصفار البادئة.
import { h } from './util.js';
export const cameraSupported = () => 'BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia;
export async function scanWithCamera(onCode) {
  if (!cameraSupported()) { alert('كاميرا المسح غير مدعومة في هذا المتصفح. استخدم ماسحاً أو اكتب الباركود يدوياً.'); return; }
  const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'] });
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { alert('لم يُسمح باستخدام الكاميرا'); return; }
  const v = h('video', { autoplay: true, playsinline: true, muted: true, style: 'width:100%;border-radius:10px;background:#000' }); v.srcObject = stream;
  const bg = h('div', { class: 'modal-bg' }, h('div', { class: 'modal' }, h('h3', {}, 'وجّه الكاميرا نحو الباركود'), v, h('button', { class: 'btn sec', style: 'margin-top:8px', onclick: stop }, 'إغلاق')));
  let live = true; document.body.append(bg);
  function stop() { live = false; stream.getTracks().forEach(t => t.stop()); bg.remove(); }
  const tick = async () => { if (!live) return; try { const r = await det.detect(v); if (r.length) { const code = r[0].rawValue; stop(); onCode(String(code)); return; } } catch {} setTimeout(tick, 250); };
  v.addEventListener('playing', tick);
}
