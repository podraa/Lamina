/* Read-only site admin view. All rates use distinct verified accounts. */
(function(global){
'use strict';
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const number=n=>Number(n).toLocaleString();
const percent=n=>n===null?'N/A':n===0?'0%':n<0.1?'<0.1%':Number(n.toFixed(1))+'%';
const gallery=()=>global.LaminaAchievementGallery;
const tier=d=>gallery()?.rarity(d)||'unrated';
const tierLabel=d=>gallery()?.tiers[tier(d)]||'Rarity pending';
function option(select,label,value){const n=node('option','',label);n.value=value;select.append(n);}
function field(label,control){const n=node('label','aa-field');n.append(node('span','',label),control);return n;}
function metric(label,value){const n=node('div','aa-metric');n.append(node('span','',label),node('strong','',value));return n;}
function awardLabel(a){const row=node('div','aa-award-label');row.append(node('strong','',a.name),node('small','aa-muted',tierLabel(a)+(a.source==='discovery'?' · Account-wide discovery':'')));return row;}
function dashboard(data){
 const root=node('div','aa-dashboard'),byId=new Map(data.achievements.map(a=>[a.id,a]));
 const summary=node('div','aa-metrics');
 summary.append(metric('Eligible accounts',number(data.eligibleUsers)),metric('Accounts with unlocks',number(data.usersWithUnlocks)),metric('Unique unlocks',number(data.uniqueUnlocks)),metric('Unclaimed achievements',number(data.achievements.filter(a=>!a.unlockedUsers).length)));
 const controls=node('div','aa-controls'),mode=node('select'),search=node('input'),rarity=node('select'),sort=node('select');
 option(mode,'By achievement','achievement');option(mode,'By member','member');
 search.type='search';search.placeholder='Search achievements or members';
 option(rarity,'All rarities','');for(const [k,v] of Object.entries(gallery()?.tiers||{}))option(rarity,v,k);
 option(sort,'Rarest first','rare');option(sort,'Most unlocked first','common');option(sort,'Name A–Z','name');
 controls.append(field('View',mode),field('Search',search),field('Rarity',rarity),field('Sort',sort));
 const list=node('div','aa-list');root.append(summary,controls,list);
 const holders=new Map();
 for(const m of data.members)for(const id of m.achievementIds){if(!holders.has(id))holders.set(id,[]);holders.get(id).push(m.name);}
 function paint(){
  list.replaceChildren();
  const q=search.value.trim().toLocaleLowerCase(),matchesName=x=>String(x).toLocaleLowerCase().includes(q),matchesTier=a=>!rarity.value||tier(a)===rarity.value;
  sort.disabled=mode.value==='member';sort.closest('label').hidden=sort.disabled;
  if(mode.value==='member'){
   for(const m of data.members){
    const awards=m.achievementIds.map(id=>byId.get(id)).filter(Boolean),visible=awards.filter(a=>matchesTier(a)&&(matchesName(m.name)||matchesName(a.name)));
    if((q||rarity.value)&&!visible.length&&!(matchesName(m.name)&&!rarity.value))continue;
    const detail=node('details','aa-entry'),line=node('summary','aa-row');
    line.append(node('strong','',m.name),node('span','aa-count',number(awards.length)+' unlocked'));
    const body=node('div','aa-detail');
    for(const a of visible.sort((a,b)=>a.name.localeCompare(b.name))){const r=node('div','aa-person-award');r.append(awardLabel(a),node('span','aa-count',percent(a.unlockRate)+' of accounts'));body.append(r);}
    if(!visible.length)body.append(node('p','aa-muted',awards.length?'No matching achievements.':'No achievements unlocked.'));
    detail.append(line,body);list.append(detail);
   }
  }else{
   const rows=data.achievements.filter(a=>matchesTier(a)&&(matchesName(a.name)||matchesName(a.id)||(holders.get(a.id)||[]).some(matchesName)));
   rows.sort((a,b)=>sort.value==='name'?a.name.localeCompare(b.name):(sort.value==='common'?b.unlockedUsers-a.unlockedUsers:a.unlockedUsers-b.unlockedUsers)||a.name.localeCompare(b.name));
   for(const a of rows){
    const detail=node('details','aa-entry'),line=node('summary','aa-row'),stats=node('div','aa-rate'),track=node('div','aa-track'),fill=node('div','aa-fill');
    fill.dataset.tier=tier(a);fill.style.width=(a.unlockRate??0)+'%';track.setAttribute('aria-hidden','true');track.append(fill);
    stats.append(node('strong','',percent(a.unlockRate)),track,node('small','aa-muted',number(a.unlockedUsers)+' / '+number(a.eligibleUsers)+' accounts'));
    line.append(awardLabel(a),stats);
    const body=node('div','aa-detail');body.append(node('p','aa-muted',a.description),node('h4','','Unlocked by'));
    const names=(holders.get(a.id)||[]).slice().sort((x,y)=>x.localeCompare(y));
    if(!names.length)body.append(node('p','aa-muted','No unlocks yet.'));
    else{const users=node('ul','aa-holders');for(const name of names)users.append(node('li','',name));body.append(users);}
    detail.append(line,body);list.append(detail);
   }
  }
  if(!list.children.length)list.append(node('p','aa-muted','No matching results.'));
 }
 for(const c of [mode,rarity,sort])c.addEventListener('change',paint);search.addEventListener('input',paint);paint();
 return root;
}
function render(root,{league,leagueName,valid,load}){
 const head=node('div','aa-heading'),copy=node('div'),actions=node('div','aa-controls'),scope=node('select'),refresh=node('button','small-button','Refresh');
 copy.append(node('h3','','Achievement analytics'),node('p','aa-muted','Verified unlocks · all seasons · site administrators only'));
 option(scope,'All of Lamina','');option(scope,leagueName||'Selected league',league);
 refresh.type='button';actions.append(field('Scope',scope),refresh);head.append(copy,actions);
 const explain=node('p','aa-muted'),status=node('p','aa-muted'),body=node('div');status.setAttribute('role','status');
 root.append(head,explain,status,body);let generation=0;
 async function paint(){
  if(!valid())return;
  const gen=++generation,selected=scope.value||null;
  explain.textContent='Unlock rate = unique accounts who earned an achievement ÷ sign-in-eligible accounts with active '+(selected?'membership in this league':'league membership anywhere in Lamina')+'. Includes accounts with no awards. '+(selected?'Battle awards are from this league; discovery awards are account-wide.':'Battle awards are deduplicated across leagues; discovery awards are account-wide.')+' Historical test awards and invalidated replay awards are excluded.';
  body.replaceChildren();status.textContent='Loading verified achievement data…';
  try{
   const data=await load(selected);if(!valid()||gen!==generation)return;
   if(data.leagueId!==selected||data.readOnly!==true)throw Error('Scope mismatch');
   if(!data.ready){status.textContent='This scope is too large to calculate an exact rate. Choose a smaller scope or refresh after an analytics update.';return;}
   status.textContent=data.eligibleUsers?'':'No eligible accounts in this scope. Rates are unavailable.';
   body.append(dashboard(data));
  }catch{if(valid()&&gen===generation)status.textContent='Achievement analytics unavailable. Refresh to retry.';}
 }
 refresh.addEventListener('click',()=>void paint());scope.addEventListener('change',()=>void paint());root.addEventListener('lamina-achievement-analytics-reopen',()=>void paint());queueMicrotask(()=>void paint());
}
global.LaminaAchievementAnalytics={render,dashboard,percent};
})(globalThis);
