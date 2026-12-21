import {h} from './util.js';
import {currentLanguage} from './mikyal-more.js';

const styles=[
  ['.mp-brandbar','.mk-purchase','.mp-brand > :last-child',null],
  ['.ms-header','.mk-sale','.ms-brand-id','.ms-header-inner > .ms-tools:last-child'],
  ['.mk-header','.mk-home','.mk-business-text','.mk-header-tools'],
  ['.mk-reg-header','.mk-register','.mk-reg-brand > :last-child',null],
  ['#statusbar',null,null,'.tools']
];
const headers=styles.map(([selector])=>selector).join(',');
const headingSelector='h1,.top h2,.mk-work-heading h2';
const labels={ar:['English','عرض الصفحة بالإنجليزية','en'],en:['العربية','Show page in Arabic','ar']};
const visibleHeading=root=>[...root.querySelectorAll(headingSelector)].find(node=>!node.closest('dialog,[hidden],.side'));

// The shortcut invokes each page's existing locale path, including any draft guards.
export function installPageHeaders(app){
  if(!app)return;
  let instance,focusFrom=null;
  function draw(){
    const header=[...app.querySelectorAll(headers)].find(node=>!node.closest('dialog,[hidden]')&&node.getClientRects().length);
    if(!header)return;
    const [,scope,brand,tools]=styles.find(([selector])=>header.matches(selector));
    const root=scope?header.closest(scope):app.querySelector('#main');
    if(!root)return;
    const placement=tools?header.querySelector(tools):header;
    if(!placement)return;
    const currentMenu=[...root.children].find(node=>node.matches('dialog.mk-shared-more'))||app.querySelector('#moresheet');
    if(instance?.header!==header||!placement.contains(instance.button)){
      header.classList.add('mk-pinned-page-header');
      const title=h('span',{class:'mk-pinned-page-title',dir:'auto'});
      const button=h('button',{class:'mk-pinned-language',type:'button',onclick:()=>{
        if(document.querySelector('dialog[open]')||!instance?.menu?.isConnected)return;
        const from=location.hash,top=window.scrollY;
        if(instance.menu.changeLanguage?.()!==true)return;
        focusFrom=from;draw();
        const restore=()=>{if(location.hash===from)window.scrollTo({top,behavior:'instant'});};
        restore();requestAnimationFrame(restore);
      }});
      const holder=brand?header.querySelector(brand):header;
      if(holder){holder.classList.add('mk-pinned-page-label');holder.prepend(title);}
      if(tools)placement.insertBefore(button,placement.lastElementChild);
      else {const theme=placement.lastElementChild;placement.append(h('div',{class:'mk-pinned-page-tools'},button,theme));}
      instance={header,title,button,menu:currentMenu};
    }else instance.menu=currentMenu;
    const {title,button}=instance;
    const heading=visibleHeading(root),text=heading?.textContent.trim()||'';
    if(title.textContent!==text){title.textContent=text;title.title=text;title.hidden=!text;}
    const [label,accessible,lang]=labels[currentLanguage()==='en'?'en':'ar'];
    if(button.textContent!==label){button.textContent=label;button.lang=lang;button.setAttribute('aria-label',accessible);}
    button.hidden=!currentMenu;
    if(focusFrom===location.hash&&button.isConnected&&!button.hidden){focusFrom=null;button.focus({preventScroll:true});}
    else if(focusFrom!==null&&focusFrom!==location.hash)focusFrom=null;
  }
  const observer=new MutationObserver(records=>{
    if(!instance?.header.isConnected||!instance.button.isConnected){draw();return;}
    if(records.some(({target,addedNodes})=>{
      const el=target.nodeType===1?target:target.parentElement;
      return el?.closest(headingSelector)||[...addedNodes].some(node=>node.nodeType===1&&(node.matches(headers+','+headingSelector)||node.querySelector(headers+','+headingSelector)));
    }))draw();
  });
  observer.observe(app,{childList:true,characterData:true,subtree:true});
  addEventListener('mikyal:language',()=>queueMicrotask(draw));
  draw();
}
