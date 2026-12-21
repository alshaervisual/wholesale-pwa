// Camera and keyboard scanners share the caller's exact text-code handler.
import { h } from './util.js';
export const cameraSupported = () => 'BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia;
export async function scanWithCamera(onCode, options = {}) {
  const { signal, show, error, locale=()=>'ar' } = options;
  const T=(ar,en)=>locale()==='en'?en:ar;
  const fail = msg => error ? error(msg) : alert(msg);
  if (signal?.aborted) return;
  if (!cameraSupported()) return fail(T('كاميرا المسح غير مدعومة في هذا المتصفح. استخدم ماسحاً أو اكتب الباركود يدوياً.','This browser cannot scan with its camera. Use a scanner or type the barcode.'));
  let det, stream;
  try {
    const wanted = ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code'];
    const available = typeof BarcodeDetector.getSupportedFormats === 'function' ? await BarcodeDetector.getSupportedFormats() : wanted;
    const formats=wanted.filter(format=>available.includes(format));
    if (!formats.length || signal?.aborted) return signal?.aborted ? undefined : fail(T('كاميرا المسح غير مدعومة في هذا المتصفح.','This browser cannot scan with its camera.'));
    det = new BarcodeDetector({ formats });
    stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment' } });
  } catch { if (!signal?.aborted) fail(T('لم يُسمح باستخدام الكاميرا','Camera permission was not granted.')); return; }
  if (signal?.aborted) { stream.getTracks().forEach(t=>t.stop()); return; }
  const video=h('video',{autoplay:true,playsinline:true,muted:true,style:'width:100%;border-radius:10px;background:#000'});
  video.srcObject=stream;
  return new Promise(resolve=>{
    let live=true, timer, dialog, backdrop;
    function stop(){
      if(!live)return;live=false;clearTimeout(timer);
      signal?.removeEventListener('abort',stop);stream.getTracks().forEach(track=>track.stop());
      video.srcObject=null;if(dialog?.open)dialog.close();backdrop?.remove();resolve();
    }
    try {
      if(show){dialog=show(video);dialog.addEventListener('close',stop,{once:true});}
      else {
        backdrop=h('div',{class:'modal-bg'},h('div',{class:'modal'},h('h3',{},T('وجّه الكاميرا نحو الباركود','Point the camera at the barcode')),video,h('button',{class:'btn sec',style:'margin-top:8px',onclick:stop},T('إغلاق','Close'))));
        document.body.append(backdrop);
      }
      signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted){stop();return;}
      const tick=async()=>{
        if(!live)return;
        try{const codes=await det.detect(video);if(live && codes.length){const code=String(codes[0].rawValue);stop();onCode(code);return;}}
        catch{/* A frame may not be ready yet. */}
        if(live)timer=setTimeout(tick,250);
      };
      video.addEventListener('playing',tick,{once:true});
    } catch {stop();fail(T('تعذّر فتح الكاميرا','Could not open the camera.'));}
  });
}
