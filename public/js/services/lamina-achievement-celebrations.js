/* Nonmodal first-unlock celebrations. Existing gallery owns rarity semantics. */
(function(global){
'use strict';
const order={unrated:0,poke:1,great:2,ultra:3,master:4,cherish:5};
const timings={unrated:5500,poke:5500,great:6500,ultra:7500,master:9000,cherish:9000};
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
function rankRewards(items,rarity){
 const unique=new Map();
 for(const d of items||[]){if(!d||typeof d.id!=='string'||typeof d.name!=='string'||unique.has(d.id))continue;const tier=rarity(d);unique.set(d.id,{...d,tier:Object.hasOwn(order,tier)?tier:'unrated'});}
 return [...unique.values()].sort((a,b)=>order[b.tier]-order[a.tier]||a.id.localeCompare(b.id));
}
function badge(tier){
 const b=node('span','lag-ball lag-ball-'+tier);b.setAttribute('aria-hidden','true');
 b.append(node('span','lag-ball-band'),node('span','lag-ball-centre'));if(tier==='master')b.append(node('span','lag-ball-mark','M'));
 return b;
}
function create({rarity,tiers,onOpen=()=>{},valid=()=>true}={}){
 let pending=[],active=null,timer=null;
 const clearTimer=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
 function remove(){clearTimer();if(active){active.panel.remove();active=null;}}
 function finish(){remove();pump();}
 function schedule(){
  clearTimer();if(!active||active.panel.contains(document.activeElement)||active.panel.matches(':hover'))return;
  timer=setTimeout(finish,timings[active.top.tier]||5500);
 }
 function pump(){
  if(active||!pending.length||!valid())return;
  const batch=pending.shift(),items=rankRewards(batch.items,rarity);
  if(!items.length){pump();return;}
  const top=items[0],panel=node('aside','lamina-unlock');panel.dataset.tier=top.tier;panel.setAttribute('aria-label',batch.preview?'Achievement animation preview':'Achievement unlocked');
  const visual=node('div','lamina-unlock-visual');visual.setAttribute('aria-hidden','true');visual.append(node('span','lamina-unlock-ring'),node('span','lamina-unlock-ring second'),badge(top.tier));
  const content=node('div','lamina-unlock-content'),announcement=node('div','lamina-unlock-live');announcement.setAttribute('role','status');announcement.setAttribute('aria-live','polite');
  announcement.append(node('p','lamina-unlock-kicker',batch.preview?'Animation preview':items.length===1?'Achievement unlocked':items.length+' achievements unlocked'),node('strong','lamina-unlock-name',top.name),node('span','lamina-unlock-rarity',tiers[top.tier]||'Rarity pending'));
  content.append(announcement,node('p','lamina-unlock-description',top.description||''));
  if(items.length>1){
   const extra=node('p','lamina-unlock-extra',items.slice(1,4).map(x=>x.name).join(' · ')+(items.length>4?' · +'+(items.length-4)+' more':''));
   content.append(extra);
  }
  const actions=node('div','lamina-unlock-actions');if(!batch.preview){const open=node('button','lamina-unlock-open','View achievements');open.type='button';open.addEventListener('click',()=>{finish();onOpen(batch.scope);});actions.append(open);}
  const close=node('button','lamina-unlock-close','Dismiss');close.type='button';close.addEventListener('click',finish);actions.append(close);content.append(actions);
  panel.append(visual,content);document.body.append(panel);active={panel,top,batch};
  panel.addEventListener('mouseenter',clearTimer);panel.addEventListener('mouseleave',schedule);panel.addEventListener('focusin',clearTimer);panel.addEventListener('focusout',()=>queueMicrotask(schedule));
  schedule();
 }
 return {
  push(items,scope){
   if(!valid()||!items?.length)return;
   // Merge queued batches for the same account and league. Never flood the
   // page with one overlay per achievement from a replay import.
   const last=pending.at(-1);if(last&&!last.preview&&last.scope===scope)last.items.push(...items);else pending.push({items:[...items],scope,preview:false});pump();
  },
  preview(tier){
   if(!Object.hasOwn(order,tier))return;
   if(active?.batch.preview)remove();pending=pending.filter(b=>!b.preview);
   // The preview uses only a local example; no claim or receipt is created.
   const demo={id:'preview-'+tier,name:'Achievement preview',description:'A sample of the '+(tiers[tier]||tier)+' unlock reveal.',previewTier:tier};
   // For a preview, explicitly supply the selected rarity rather than
   // inferring it from an example rule (which could reveal a secret).
   pending.unshift({items:[demo],preview:true});pump();
  },
  clear(){pending=[];remove();}
 };
}
global.LaminaAchievementCelebrations={create:(options)=>create({...options,rarity:d=>d.previewTier||options.rarity(d)}),rankRewards};
})(typeof globalThis!=='undefined'?globalThis:this);
