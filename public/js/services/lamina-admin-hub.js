/* Site admin navigation only. Existing privileged endpoints remain authoritative. */
(function(global){
'use strict';
const groups=[
 {label:'Workspace',items:[['overview','Overview','Platform totals and tool directory'],['live-activity','Live activity','Online members and general activity'],['user-analytics','User analytics','Usage trends and general page activity']]},
 {label:'Battle systems',items:[['parser-testing','Parser testing','Test replay calculations in isolation'],['parser-registry','Parser registry','Review and activate parser releases'],['achievement-testing','Achievement testing','Test conditions and record verified awards'],['achievement-analytics','Achievement analytics','Member collections and measured unlock rates'],['elo','Elo ratings','Coach ratings and historical imports'],['mvp-setup','MVP setup','Voting schema and activation']]},
 {label:'Site operations',items:[['accounts','Accounts','Account recovery and privileged access'],['infrastructure','Infrastructure','Database readiness and reconciliation'],['discord-bot','Discord bot','Connect results and trade channels, configure automation and slash commands'],['release-spotlight','Release spotlight','Manage feature announcements']]},
 {label:'Cosmetics & design',items:[['design-preview','Cosmetics preview','Preview trophies, frames, profile cosmetics, themes, rewards and visual designs'],['victors-sorrow','The Victor’s Sorrow','Private adventure playtest; no rewards or progress awarded']]}
];
const items=()=>groups.flatMap(g=>g.items);
const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
function navigation(select){
 const nav=node('nav','sah-navigation');nav.setAttribute('aria-label','Site admin tools');
 const desktop=node('div','sah-sidebar');const mobile=node('div','sah-mobile-nav');
 const picker=node('select','sah-picker');picker.setAttribute('aria-label','Choose site admin tool');
 const home=node('button','sah-home','Overview');home.type='button';home.addEventListener('click',()=>select('overview'));
 mobile.append(home,picker);
 for(const g of groups){
  const block=node('div','sah-nav-group');block.append(node('p','sah-group-label',g.label));
  const opt=node('optgroup');opt.label=g.label;
  for(const [key,label] of g.items){
   const btn=node('button','section-tab',label);btn.type='button';btn.dataset.section=key;btn.addEventListener('click',()=>select(key));block.append(btn);
   const o=node('option','',label);o.value=key;opt.append(o);
  }
  desktop.append(block);picker.append(opt);
 }
 picker.addEventListener('change',()=>select(picker.value));nav.append(desktop,mobile);
 return {nav,sync(key){picker.value=key;home.setAttribute('aria-pressed',String(key==='overview'));for(const b of nav.querySelectorAll('button[data-section]'))b.setAttribute('aria-pressed',String(b.dataset.section===key));}};
}
function directory(open,status={}){
 const root=node('div','sah-directory');
 for(const g of groups){
  const block=node('section','sah-tool-group');block.append(node('h3','',g.label));
  for(const [key,label,desc] of g.items){if(key==='overview')continue;const b=node('button','sah-tool');b.type='button';b.dataset.adminTool=key;
   const copy=node('div','sah-tool-copy');copy.append(node('strong','',label),node('small','',desc));b.append(copy);
   if(status[key])b.append(node('span','sah-tool-status',status[key]));
   const arrow=node('span','sah-arrow','›');arrow.setAttribute('aria-hidden','true');b.append(arrow);b.addEventListener('click',()=>open(key));block.append(b);
  }
  root.append(block);
 }
 return root;
}
global.LaminaAdminHub={groups,items,navigation,directory};
})(globalThis);
