/* Authenticated league directory. All data comes from the verified account profile. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const roleName=r=>({owner:'League owner',admin:'League admin',commissioner:'League admin',manager:'League admin',player:'Player',spectator:'Spectator'}[r]||'Member');
const initials=name=>String(name||'League').trim().split(/\s+/).slice(0,2).map(x=>x.charAt(0).toUpperCase()).join('').slice(0,2);
const workspace=id=>'/lamina-workspace.html?league='+encodeURIComponent(id)+'&view=home';
const clearIntent=()=>{try{for(const k of ['invite','join','create'])sessionStorage.removeItem('lamina:entry:'+k);}catch{}};
let cards=[],generation=0,accountId='',appearance=null,saving=false,appearanceLoading=null;
const appearancePath='/api/pilot/personal/preferences/account';
const themeApi=()=>globalThis.window?.SBLTheme;
const localKey=(id,key)=>'lamina:account:'+id+':'+key;
function cached(key,fallback){try{return localStorage.getItem(localKey(accountId,key))??fallback;}catch{return fallback;}}
function store(key,value){try{if(accountId)localStorage.setItem(localKey(accountId,key),String(value));}catch{}}
const standardPalettes=()=>themeApi()?.list()||[];
function paletteList(p){
 const w=globalThis.window,spirit=(w?.LaminaSpiritUI?.PALETTES||[]).filter(t=>p?.spirit?.allowedThemes?.includes(t.id));
 const victor=(p?.victorRewards?.allowedThemes||[]).map(id=>w?.LaminaVictorRewards?.themePalette(id)).filter(Boolean);
 return [...standardPalettes(),...spirit,...victor];
}
function allowedPalette(value,p){return paletteList(p).find(t=>t.id===value);}
function applyPalette(value,p=null){
 const selected=allowedPalette(({trainer:'snowfall',clubhouse:'lavender-light'})[value]||value,p)||standardPalettes().find(t=>t.id==='snowfall')||themeApi()?.resolve('snowfall');
 if(selected){
  globalThis.window?.LaminaEntryTheme?.apply(selected);
  if(document.body?.dataset)document.body.dataset.dashboardPalette=selected.id;
 }
 return selected?.id||'snowfall';
}
function disableAppearance(){
 $('dashboardTheme').disabled=!appearance||saving;
 $('dashboardSprite').disabled=!appearance||saving;
 $('dashboardMotion').disabled=!appearance||saving||appearance.spriteStyle==='2d';
}
function displayAppearance(p){
 appearance=p;
 const palettes=paletteList(p),options=$('dashboardTheme'),seen=new Set();
 options.replaceChildren();
 for(const [label,ids] of [['Favourites',p.themeFavorites||[]],['Recently used',p.themeRecent||[]],['Earned',palettes.filter(t=>t.group==='Earned').map(t=>t.id)],['Themes',palettes.map(t=>t.id)]]){
  const group=node('optgroup');group.label=label;
  for(const id of ids){const t=palettes.find(x=>x.id===id);if(t&&!seen.has(id)){seen.add(id);const o=node('option','',t.name);o.value=id;group.append(o);}}
  if(group.children.length)options.append(group);
 }
 options.value=p.theme;$('dashboardSprite').value=p.spriteStyle;$('dashboardMotion').checked=p.animatedSprites;disableAppearance();
}
async function loadAppearance(id=accountId){
 if(appearanceLoading)return appearanceLoading;
 const gen=generation;
 $('appearanceStatus').textContent='Loading appearance preferences…';disableAppearance();
 const job=(async()=>{
  try{
   const p=await json(appearancePath,{headers:{accept:'application/json','x-lamina-expected-account':id}});
   if(gen!==generation||accountId!==id||p.accountId!==id)return;
   const theme=applyPalette(p.theme||cached('theme','snowfall'),p);
   const next={...p,theme,spriteStyle:['2d','3d'].includes(p.spriteStyle)?p.spriteStyle:cached('sprite','3d')==='2d'?'2d':'3d',animatedSprites:p.animatedSprites!==false};
   store('theme',theme);store('sprite',next.spriteStyle);store('animated-sprites',next.animatedSprites?'on':'off');store('favorites',JSON.stringify(p.themeFavorites||[]));store('recent',JSON.stringify(p.themeRecent||[]));
   displayAppearance(next);$('appearanceStatus').textContent='';
  }catch(e){if(gen===generation&&accountId===id){$('appearanceStatus').textContent='Appearance could not be loaded. Reopen this menu to retry.';disableAppearance();}}
 })();
 appearanceLoading=job;try{await job;}finally{if(appearanceLoading===job)appearanceLoading=null;}
}
async function saveAppearance(field,value){
 const id=accountId,gen=generation;if(!appearance||saving||!id)return;
 const before=appearance;
 if(field==='theme'&&!allowedPalette(value,before))return;
 saving=true;disableAppearance();$('appearanceStatus').textContent='Saving…';
 const save=async patch=>{const r=await json(appearancePath,{method:'PUT',headers:{accept:'application/json','content-type':'application/json','x-lamina-expected-account':id},body:JSON.stringify(patch)});if(r.saved!==true)throw Error('Preference save not confirmed');};
 try{
  await save({[field]:value});if(accountId!==id||generation!==gen)return;
  const next={...before,[field]:value};
  if(field==='theme'){
   next.theme=applyPalette(value,before);store('theme',next.theme);
   const recent=[next.theme,...(before.themeRecent||[]).filter(x=>x!==next.theme)].slice(0,12);
   try{await save({themeRecent:recent});next.themeRecent=recent;store('recent',JSON.stringify(recent));}catch{/* the theme itself was saved; recent list can refresh later */}
  }
  if(field==='spriteStyle')store('sprite',value);
  if(field==='animatedSprites')store('animated-sprites',value?'on':'off');
  if(accountId===id&&generation===gen){displayAppearance(next);$('appearanceStatus').textContent='Saved to your account.';}
 }catch(e){if(accountId===id&&generation===gen){displayAppearance(before);$('appearanceStatus').textContent=e.message||'Preference not saved.';}}
 finally{if(accountId===id&&generation===gen){saving=false;disableAppearance();}}
}
async function json(url,options={}){
 const r=await fetch(url,{credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'},...options});
 let value;try{value=await r.json();}catch{value={};}
 if(!r.ok){const e=new Error(value?.error||'The account service is unavailable.');e.status=r.status;throw e;}
 return value;
}
function feedback(value){$('dashboardFeedback').textContent=value;}
function filter(){
 const q=$('leagueSearch').value.trim().toLowerCase();let hits=0;
 for(const item of cards){item.card.hidden=!!q&&!item.search.includes(q);if(!item.card.hidden)hits++;}
 $('leagueNoMatch').hidden=!!hits||!cards.length;
}
function card(member,assignment){
 const a=node('a','league-card');a.href=workspace(member.leagueId);
 const top=node('div','league-card-top'),symbol=node('span','league-initials',initials(member.leagueName));symbol.setAttribute('aria-hidden','true');
 const title=node('span','league-card-name',member.leagueName);
 top.append(symbol,title);
 const own=node('p','league-assignment',assignment?.franchiseName?assignment.franchiseName:member.memberType==='spectator'?'Non-playing membership':'No franchise assigned');
 const role=node('p','league-role',member.role==='player'&&member.memberType==='spectator'?'Spectator':roleName(member.role));
 const end=node('span','league-card-footer','→');end.setAttribute('aria-hidden','true');
 a.append(top,own,role,end);
 return {card:a,search:(member.leagueName+' '+(assignment?.franchiseName||'')).toLowerCase()};
}
function paint(profile){
 const all=(Array.isArray(profile.memberships)?profile.memberships:[]).filter(m=>m.leagueId&&m.leagueName);
 const active=all.filter(m=>m.membershipStatus==='active');
 const requests=all.filter(m=>['pending','rejected'].includes(m.membershipStatus));
 const assignments=Array.isArray(profile.franchiseAssignments)?profile.franchiseAssignments:[];
 cards=active.map(m=>card(m,assignments.find(a=>a.leagueId===m.leagueId&&a.assignmentStatus==='active')));
 $('activeLeagueGrid').replaceChildren(...cards.map(x=>x.card));
 $('leagueDirectory').hidden=!cards.length;
 $('leagueSearchWrap').hidden=cards.length<5;
 $('leagueSearch').value='';
 filter();
 $('leagueEmpty').hidden=!!active.length;
 $('leagueSubtitle').textContent=active.length?active.length+' active '+(active.length===1?'league':'leagues'):'Create or join a league to get started.';
 $('leagueRequestList').replaceChildren(...requests.map(m=>{
  const row=node('div','league-request-row');row.append(node('strong','',m.leagueName),node('small','',m.membershipStatus==='pending'?'Awaiting commissioner approval':'Request not approved'));return row;
 }));
 $('leagueRequests').hidden=!requests.length;
 $('dashboardAccount').hidden=false;$('leagueActions').hidden=false;
 feedback('');
}
async function start(){
 const id=++generation;feedback('Loading your leagues…');$('dashboardRetry').hidden=true;
 try{
  const profile=await json('/api/pilot/me');
  if(id!==generation)return;
  if(profile.identityMatchesLegacy!==true||!profile.accountId)throw Error('Account access could not be verified.');
  clearIntent();accountId=profile.accountId;
  // Only account-scoped standard palettes may be used before the server
  // has confirmed ownership of any earned palette.
  applyPalette(cached('theme','snowfall'));
  paint(profile);$('appearanceOpen').disabled=false;
  await Promise.all([loadAppearance(accountId),(async()=>{try{const access=await json('/api/pilot/admin/access');if(id===generation)$('siteAdminLink').hidden=access?.siteAdmin?.isSiteAdmin!==true;}catch{}})()]);
 }catch(e){
  if(id!==generation)return;
  if(e.status===401){location.replace('/auth-pilot.html');return;}
  feedback(e.message||'Could not load your leagues.');$('dashboardRetry').hidden=false;
 }
}
$('leagueSearch').addEventListener('input',filter);
$('appearanceOpen').addEventListener('click',()=>{if(!accountId)return;const d=$('appearanceDialog');if(!d.open)d.showModal();if(!appearance)void loadAppearance();});
$('appearanceClose').addEventListener('click',()=>$('appearanceDialog').close());
$('dashboardTheme').addEventListener('change',e=>void saveAppearance('theme',e.target.value));
$('dashboardSprite').addEventListener('change',e=>void saveAppearance('spriteStyle',e.target.value));
$('dashboardMotion').addEventListener('change',e=>void saveAppearance('animatedSprites',e.target.checked));
$('dashboardRetry').addEventListener('click',()=>void start());
$('dashboardSignOut').addEventListener('click',async()=>{
 const b=$('dashboardSignOut');if(b.disabled)return;b.disabled=true;
 try{await json('/api/auth/sign-out',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});clearIntent();location.replace('/');}
 catch(e){feedback(e.message||'Unable to sign out.');b.disabled=false;}
});
void start();
})();
