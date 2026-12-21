// Button-local feedback. Domain handlers still own every validation, confirmation and write.
const pending = new WeakMap(), problems = new WeakMap();
let nextId = 0;
const element = (tag, css) => Object.assign(document.createElement(tag),{className:css});
const english = button => {
  const local=button.closest('[lang],[dir=ltr],[dir=rtl]');
  return local?.lang?local.lang.toLowerCase().startsWith('en'):local?.dir==='ltr';
};
const choice = (button,ar,en) => english(button)?en:ar;
function describe(button,id,add){
  const existing=(button.getAttribute('aria-describedby')||'').trim().split(/\s+/).filter(Boolean);
  const ids=new Set(existing);if(add)ids.add(id);else ids.delete(id);
  if(ids.size)button.setAttribute('aria-describedby',[...ids].join(' '));else button.removeAttribute('aria-describedby');
}
export function clearActionIssue(button){
  const node=problems.get(button);if(!node)return;
  describe(button,node.id,false);node.remove();problems.delete(button);
}
export function actionIssue(button,reason,next){
  if(!button?.isConnected)return;
  clearActionIssue(button);
  const node=element('p','mk-action-error');node.id='mk-button-error-'+(++nextId);
  node.setAttribute('role','alert');node.lang=english(button)?'en':'ar';node.dir=english(button)?'ltr':'rtl';
  node.append(reason);if(next)node.append(' ',next);
  button.after(node);problems.set(button,node);describe(button,node.id,true);
}
export function actionBusy(button,{label,mode='spinner',delay=110}={}){
  if(pending.has(button))return null;
  let idle,visual,timer;
  const ariaLabel=button.getAttribute('aria-label'), oldBusy=button.getAttribute('aria-busy'),oldDisabled=button.getAttribute('aria-disabled');
  const text=label||button.dataset.actionProgress||choice(button,'جارٍ التنفيذ…','Working…');
  const finish=()=>{
    clearTimeout(timer);pending.delete(button);
    if(oldBusy===null)button.removeAttribute('aria-busy');else button.setAttribute('aria-busy',oldBusy);
    if(oldDisabled===null)button.removeAttribute('aria-disabled');else button.setAttribute('aria-disabled',oldDisabled);
    if(visual){
      if(button.getAttribute('aria-label')===text){if(ariaLabel===null)button.removeAttribute('aria-label');else button.setAttribute('aria-label',ariaLabel);}
      if(idle.parentNode===button)idle.replaceWith(...idle.childNodes);
      visual.remove();delete button.dataset.actionBusy;
    }
  };
  pending.set(button,finish);button.setAttribute('aria-busy','true');if(oldDisabled===null)button.setAttribute('aria-disabled','true');
  const paint=()=>{
    if(!button.isConnected||pending.get(button)!==finish)return;
    const iconOnly=!(button.textContent||'').trim();
    visual=element('span','mk-action-state');visual.setAttribute('aria-hidden','true');
    const glyph=mode==='brand'?document.querySelector('#mk-launch .mk-launch-static')?.cloneNode(true):null;
    if(glyph)glyph.setAttribute('class','mk-entry-loading-glyph');
    const mark=glyph||element('i','mk-action-spinner');visual.append(mark);
    if(!iconOnly){const message=element('span','mk-action-progress-text');message.textContent=text;visual.append(message);}
    idle=element('span','mk-action-idle');idle.append(...button.childNodes);
    button.append(idle,visual);button.dataset.actionBusy='';button.setAttribute('aria-label',text);
  };
  if(delay>0)timer=setTimeout(paint,delay);else paint();
  return finish;
}
export function buttonAction(button,handler){
  return function(event){
    if(pending.has(button)){event.preventDefault();return;}
    clearActionIssue(button);
    const result=handler.call(this,event);
    // Ordinary clicks, opening a sheet, and keyboard controls do not get loading UI.
    if(!result||typeof result.then!=='function')return result;
    const finish=actionBusy(button);
    return Promise.resolve(result).catch(error=>{
      if(error?.name==='AbortError'||problems.has(button))return;
      if(error?.offline||!navigator.onLine)actionIssue(button,choice(button,'الاتصال بالإنترنت مش متاح.','No internet connection.'),choice(button,'اتصل بالإنترنت وافحص حالة العملية قبل ما تعيدها.','Reconnect and check whether the action completed before trying again.'));
      else actionIssue(button,choice(button,'ما قدرنا نتأكد من نتيجة العملية.','Could not confirm the result.'),choice(button,'افحص الحالة الحالية قبل ما تعيدها.','Check the current state before trying again.'));
    }).finally(()=>finish?.());
  };
}

export function formAction(handler){
  return function(event){
    const trigger=event.submitter;
    if(trigger?.tagName!=='BUTTON')return handler.call(this,event);
    return buttonAction(trigger,handler).call(this,event);
  };
}
