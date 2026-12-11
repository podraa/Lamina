/* Ordinary workspace motion is an optional enhancement, never a navigation dependency.
 * Reuse verified broadcast WebP sources; keep the broadcast player independent.
 * Context-aware observer + queue, no offscreen speculative downloads. */
(()=>{
'use strict';
function createScheduler({maxLoading=3,maxHeavy=3,maxActive=24,maxHeavyBytes=12*1024*1024,eligible,canStart=()=>true,load,dispose,onState=()=>{}}){
 const entries=new Map(),failed=new Set();let enabled=true,clock=0;
 function stop(e){
  if(e.state==='idle')return;
  const media=e.media;e.media=null;e.token++;e.state='idle';
  if(media)dispose(media,e.node);onState(e.node,'still');
 }
 function pump(){
  if(!enabled)return;
  let loading=0,heavy=0,heavyBytes=0,active=0;
  for(const e of entries.values())if(e.state!=='idle'){active++;if(e.state==='loading')loading++;if(e.source.kind==='webp'){heavy++;heavyBytes+=e.source.bytes||0;}}
  for(const e of [...entries.values()].sort((a,b)=>a.order-b.order)){
   if(loading>=maxLoading||active>=maxActive)break;
   if(e.state!=='idle'||!e.visible||!eligible(e.node)||failed.has(e.source.url)||!canStart(e.node,e.source))continue;
   if(e.source.kind==='webp'&&(heavy>=maxHeavy||(heavy>0&&heavyBytes+(e.source.bytes||0)>maxHeavyBytes)))continue;
   e.state='loading';const token=++e.token;loading++;active++;if(e.source.kind==='webp'){heavy++;heavyBytes+=e.source.bytes||0;}onState(e.node,'loading');
   let media;
   try{
    media=load(e.node,e.source);e.media=media;
    Promise.resolve(media.ready).then(()=>{
     if(e.token!==token||e.media!==media)return;
     if(!enabled||!e.visible||!eligible(e.node)){stop(e);pump();return;}
     e.state='playing';onState(e.node,'playing');pump();
    },()=>{
     if(e.token!==token||e.media!==media)return;
     failed.add(e.source.url);stop(e);pump();
    });
   }catch{failed.add(e.source.url);stop(e);}
  }
 }
 function register(node,source){remove(node);if(source)entries.set(node,{node,source,visible:false,state:'idle',media:null,token:0,order:++clock});}
 function remove(node){const e=entries.get(node);if(!e)return;stop(e);entries.delete(node);}
 function visible(node,value){const e=entries.get(node);if(!e)return;e.visible=!!value;if(!e.visible)stop(e);pump();}
 function setEnabled(value){enabled=!!value;if(!enabled){for(const e of entries.values())stop(e);}else pump();}
 function reconcile(){for(const e of [...entries.values()])if(!eligible(e.node))remove(e.node);pump();}
 function metrics(){const out={registered:entries.size,active:0,loading:0,playing:0,webp:0,webpBytes:0,failedSources:failed.size};for(const e of entries.values())if(e.state!=='idle'){out.active++;out[e.state]++;if(e.source.kind==='webp'){out.webp++;out.webpBytes+=e.source.bytes||0;}}return out;}
 return {register,remove,visible,setEnabled,reconcile,metrics,pump};
}
// Keep the default static. Only a deliberate Free Agency preview, selected
// roster, profile portrait or live leaderboard winner may animate.
function motionContext(node){
 if(node.closest('.bd-desk'))return 'static';
 if(node.closest('.fa-motion-preview'))return 'preview';
 if(node.closest('.selected-roster-grid,.stat-mon-hero,.dv-live .dv-lead'))return 'auto';
 return 'static';
}
window.LaminaVisibleSprites={createScheduler,motionContext};
if(!window.IntersectionObserver||!window.MutationObserver)return;
const registrations=new WeakMap(),observed=new Set(),inViewport=new WeakMap();
let hovered=null,selected=null;
const P=()=>window.SBL?.pokemon;
const eligible=node=>node.isConnected&&motionContext(node)!=='static'&&!!registrations.get(node);
const wantsMotion=node=>motionContext(node)==='auto'||motionContext(node)==='preview'&&(node===hovered||(!hovered&&node===selected));
const sync=node=>{if(node&&observed.has(node))scheduler.visible(node,!!inViewport.get(node)&&wantsMotion(node));};
const allowed=()=>!document.hidden&&!!P()?.animationAllowed();
const scheduler=createScheduler({
 eligible,
 // Extremely large originals are only useful in large portrait slots. A lone
 // large portrait may exceed the aggregate source-byte budget; never stack it.
 maxActive:window.matchMedia?.('(max-width: 767px)')?.matches?12:24,
 canStart:(node,source)=>source.kind!=='webp'||source.bytes<=12*1024*1024||!!node.closest('dialog')&&node.getBoundingClientRect().width>=96,
 load(node,source){
  const img=document.createElement('img');img.className='lm-visible-motion';img.alt='';img.setAttribute('aria-hidden','true');img.decoding='async';
  let timer,finish;
  const ready=new Promise((resolve,reject)=>{
   let settled=false;
   finish=(ok)=>{if(settled)return;settled=true;clearTimeout(timer);img.onload=null;img.onerror=null;ok?resolve():reject(Error('Animation unavailable'));};
   img.onload=()=>finish(!!img.naturalWidth&&(!source.width||(img.naturalWidth===source.width&&img.naturalHeight===source.height)));
   img.onerror=()=>finish(false);timer=setTimeout(()=>finish(false),12000);
  });
  node.append(img);img.src=source.url;
  return {img,ready,cancel:()=>finish(false)};
 },
 dispose(media){media.cancel();media.img.removeAttribute('src');media.img.remove();},
 onState(node,state){node.dataset.visibleMotion=state;}
});
const observer=new IntersectionObserver(items=>{for(const i of items){inViewport.set(i.target,i.isIntersecting&&i.intersectionRatio>0);sync(i.target);}},{threshold:[0,.01]});
function unobserve(node){observer.unobserve(node);inViewport.delete(node);observed.delete(node);scheduler.remove(node);delete node.dataset.visibleMotion;}
function observe(node){
 if(!allowed()||!eligible(node)||observed.has(node))return;
 const source=P()?.animationCandidate(registrations.get(node));
 if(!source)return;
 node.classList.add('lm-visible-sprite');observed.add(node);scheduler.register(node,source);observer.observe(node);
}
function register(node,name){unobserve(node);registrations.set(node,name);node.classList.add('lm-visible-sprite');node.dataset.visibleSprite='true';observe(node);}
function unregister(node){if(hovered===node)hovered=null;if(selected===node){selected.closest('.fa-motion-preview')?.setAttribute('aria-pressed','false');selected=null;}unobserve(node);registrations.delete(node);delete node.dataset.visibleSprite;node.classList.remove('lm-visible-sprite');}
function scan(root){if(!allowed()||root.nodeType!==1)return;if(root.matches('[data-visible-sprite]'))observe(root);for(const n of root.querySelectorAll('[data-visible-sprite]'))observe(n);}
let scheduled=false;
function refresh(){
 if(selected)selected.closest('.fa-motion-preview')?.setAttribute('aria-pressed','false');hovered=null;selected=null;
 scheduler.setEnabled(false);
 for(const n of [...observed])unobserve(n);
 scheduler.setEnabled(allowed());if(allowed())scan(document.body);
}
const mutation=new MutationObserver(records=>{
 if(!observed.size&&!allowed())return;
 for(const r of records)for(const n of r.addedNodes)scan(n);
 if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;for(const n of [...observed])if(!eligible(n)){if(hovered===n)hovered=null;if(selected===n)selected=null;unobserve(n);}sync(selected);scheduler.reconcile();});}
});
mutation.observe(document.body,{childList:true,subtree:true});
const previewButton=target=>target?.closest?.('.fa-motion-preview');
const previewNode=button=>button?.querySelector('[data-visible-sprite]');
function changeHover(next){const old=hovered;hovered=next;sync(old);sync(selected);sync(next);}
document.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse'||!allowed())return;const button=previewButton(e.target);if(button&&!button.contains(e.relatedTarget))changeHover(previewNode(button));});
document.addEventListener('pointerout',e=>{if(e.pointerType!=='mouse')return;const button=previewButton(e.target);if(button&&!button.contains(e.relatedTarget)&&hovered===previewNode(button))changeHover(null);});
document.addEventListener('click',e=>{
 const button=previewButton(e.target),node=previewNode(button);if(!node||!allowed())return;
 const old=selected;if(old)old.closest('.fa-motion-preview')?.setAttribute('aria-pressed','false');
 selected=old===node?null:node;if(selected)button.setAttribute('aria-pressed','true');
 sync(old);sync(selected);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){changeHover(null);scheduler.setEnabled(false);}else refresh();});
window.matchMedia?.('(prefers-reduced-motion: reduce)')?.addEventListener?.('change',refresh);
window.navigator?.connection?.addEventListener?.('change',refresh);
window.LaminaVisibleSprites=Object.assign(window.LaminaVisibleSprites,{register,unregister,refresh,metrics:scheduler.metrics});
scheduler.setEnabled(allowed());
})();
