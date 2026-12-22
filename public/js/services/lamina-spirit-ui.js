/* Earned cosmetics renderer. Entitlement and projection come from the server. */
(function(global){
'use strict';
const TITLES=Object.freeze({'acuity-title':'Sage of Acuity','verity-title':'Heart of Verity','valor-title':'Will of Valor','guardian-title':'Guardian of the Three Lakes'});
const PALETTE=Object.freeze({id:'threefold-spirit',name:'Threefold Spirit',group:'Earned',bg:'#0b1117',panel:'#141c24',panelAlt:'#1b2630',border:'#34414a',text:'#f2f0e9',textDim:'#adb7be',accent:'#e7cda5',accentText:'#0b1117',accent2:'#95c8d8'});
const ASSET='/assets/cosmetics/covenant/v2/';
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
function crest(large=false){
 const img=el('img','spirit-crest'+(large?' spirit-crest-large':''));img.src=ASSET+(large?'crest.webp':'crest-small.webp');img.alt='Spirit Crest';img.width=large?120:24;img.height=large?120:24;img.decoding='async';img.title='Spirit Crest · Guardian of the Three Lakes';return img;
}
function name(label,appearance){
 const n=el('span','spirit-identity');n.append(el('span','spirit-identity-name',label));
 if(appearance?.crest)n.append(crest());
 if(appearance?.title&&Object.hasOwn(TITLES,appearance.title))n.title=TITLES[appearance.title];
 return n;
}
function appendMark(node,appearance){
 if(!appearance?.crest&&!appearance?.title)return node;
 node.classList.add('spirit-identity-inline');if(appearance.crest)node.append(crest());
 if(Object.hasOwn(TITLES,appearance.title)){node.title=TITLES[appearance.title];node.setAttribute('aria-label',node.textContent+' · '+TITLES[appearance.title]+(appearance.crest?' · Spirit Crest':''));}
 return node;
}
function banner(label,appearance,{anchors}={}){
 if(!appearance?.banner)return null;
 const hero=el('section','spirit-banner'),body=el('div','spirit-banner-body'),copy=el('div','spirit-banner-copy');
 if(appearance.crest)body.append(crest(true));
 copy.append(el('span','spirit-banner-kicker','Covenant of Spirit'),el('strong','spirit-banner-name',label||'Covenant of Spirit'));
 if(Object.hasOwn(TITLES,appearance.title))copy.append(el('span','spirit-banner-title',TITLES[appearance.title]));
 const triad=el('span','spirit-triad');triad.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)triad.append(el('i'));copy.append(triad);
 const mons=anchors||appearance.anchors;if(Array.isArray(mons)&&mons.length===3&&mons.every(x=>typeof x==='string'))copy.append(el('small','spirit-banner-anchors',mons.join(' · ')));
 body.append(copy);hero.append(body);return hero;
}
function reveal({onClose=()=>{}}={}){
 const d=el('dialog','spirit-reveal'),body=el('div','spirit-reveal-body');
 const head=el('h2','','Recognised by the Three');d.setAttribute('aria-label','Covenant of Spirit unlocked');
 body.append(el('small','spirit-banner-kicker','Covenant of Spirit'),crest(true),head,el('p','','Knowledge to understand. Emotion to connect. Willpower to endure.'),el('p','muted','Your exclusive titles, banner, crest and Threefold Spirit theme are available in your collection.'));
 const close=el('button','primary-action','View collection');close.type='button';close.addEventListener('click',()=>d.close());body.append(close);d.append(body);document.body.append(d);d.addEventListener('close',()=>{d.remove();onClose();},{once:true});d.showModal();close.focus();
}
global.LaminaSpiritUI={TITLES,PALETTE,crest,name,appendMark,banner,reveal};
})(window);
