/* Shared presentation primitives for the authenticated workspace and its
   read-only public adapter. No data fetching, permissions, or account state. */
(()=>{
 'use strict';
 const text=x=>x==null?'':String(x);
 const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=text(value);return n;};
 function card(title,body=null){
  const panel=el('section','panel'),head=el('div','panel-title');
  head.append(el('h3','',title));panel.append(head);
  if(body!==null)panel.append(el('p','subtitle',body));
  return {panel,head};
 }
 function metric(label,value,hint=''){
  const box=el('div','metric');box.append(el('span','label',label),el('strong','number',value),el('span','hint',hint));return box;
 }
 function heading(title,sub=null,action=null){
  const head=el('header','view-header'),left=el('div');
  left.append(el('h2','',title));if(sub)left.append(el('p','',sub));head.append(left);
  if(action){const wrap=el('div','view-action');wrap.append(action);head.append(wrap);}return head;
 }
 function rosterGrid(roster,sprite){
  const list=el('div','selected-roster-grid');
  for(const mon of roster||[]){
   const tile=el('div','selected-mon');
   tile.append(sprite(mon),el('strong','',mon.name),el('span','muted',mon.points==null?'Unpriced':mon.points+' pts'));
   list.append(tile);
  }
  return list;
 }
 // Public views use the same existing sprite URL resolver and fallback, but
 // never access account preferences, replay notes or animated sprite state.
 function publicSprite(mon){
  const name=text(mon.name),glyph=el('span','mon-glyph taken');
  glyph.setAttribute('aria-hidden','true');
  const fallback=()=>{glyph.replaceChildren();glyph.textContent=name.slice(0,1).toUpperCase();};
  const urls=window.SBL?.pokemon?.staticSpriteUrlCandidates?.(name,'3d')||[];
  if(!urls.length){fallback();return glyph;}
  const img=el('img','workspace-sprite');img.alt='';img.loading='lazy';img.decoding='async';let i=0;
  img.addEventListener('error',()=>{if(++i<urls.length)img.src=urls[i];else fallback();});
  glyph.append(img);img.src=urls[0];return glyph;
 }
 window.LaminaWorkspaceUI=Object.freeze({card,metric,heading,rosterGrid,publicSprite});
})();
