import {h} from './util.js';

const styles=[
  ['.mp-brandbar','.mk-purchase','.mp-brand > :last-child'],
  ['.ms-header','.mk-sale','.ms-brand-id'],
  ['.mk-header','.mk-home','.mk-business-text'],
  ['.mk-reg-header','.mk-register','.mk-reg-brand > :last-child'],
  ['#statusbar',null,null]
];
const headers=styles.map(([selector])=>selector).join(',');
const headingSelector='h1,.top h2,.mk-work-heading h2';
const visibleHeading=root=>[...root.querySelectorAll(headingSelector)].find(node=>!node.closest('dialog,[hidden],.side'));

// The existing title and theme bar stays in the normal page flow until it reaches the top.
export function installPageHeaders(app){
  if(!app)return;
  let instance;
  function draw(){
    const header=[...app.querySelectorAll(headers)].find(node=>!node.closest('dialog,[hidden]')&&node.getClientRects().length);
    if(!header)return;
    const [,scope,brand]=styles.find(([selector])=>header.matches(selector));
    const root=scope?header.closest(scope):app.querySelector('#main');
    if(!root)return;
    const holder=brand?header.querySelector(brand):header;
    if(!holder)return;
    if(instance?.header!==header||!holder.contains(instance.title)){
      header.classList.add('mk-pinned-page-header');
      const title=h('span',{class:'mk-pinned-page-title',dir:'auto',hidden:true});
      holder.classList.add('mk-pinned-page-label');holder.prepend(title);
      instance={header,title};
    }
    const {title}=instance;
    const heading=visibleHeading(root),text=heading?.textContent.trim()||'';
    if(title.textContent!==text){title.textContent=text;title.title=text;title.hidden=!text;}
  }
  const observer=new MutationObserver(records=>{
    if(!instance?.header.isConnected||!instance.title.isConnected){draw();return;}
    if(records.some(({target,addedNodes})=>{
      const el=target.nodeType===1?target:target.parentElement;
      return el?.closest(headingSelector)||[...addedNodes].some(node=>node.nodeType===1&&(node.matches(headers+','+headingSelector)||node.querySelector(headers+','+headingSelector)));
    }))draw();
  });
  observer.observe(app,{childList:true,characterData:true,subtree:true});
  addEventListener('mikyal:language',()=>queueMicrotask(draw));
  draw();
}
