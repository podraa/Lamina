/* Lamina staging workspace.
   One UI, shared colour palettes. Session-scoped D1 reads. No Supabase calls.
   No invented league records; missing metrics and votes are explicitly marked. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const LEAGUE_DASHBOARD='/lamina-leagues.html';
const sectionTitles={home:'Home','my-team':'My Team',rosters:'Rosters',social:'Social hub',draft:'Draft','draft-room':'Draft room','free-agency':'Free Agency',season:'Season',ladder:'Ladder',stats:'Statistics',replays:'Replays',trades:'Trades',prep:'Match Prep',mvp:'MVP Voting',admin:'League Admin','site-admin':'Site Admin Hub',settings:'Appearance'};
const s={leagueId:'',leagueName:'',seasonName:'',view:'home',theme:'trainer',profile:null,league:null,adminAccess:null,data:{},filters:{query:'',status:'all',sort:'name',min:'',max:'',hideMegas:false},selected:null,renderId:0,loading:false};
const htmlText=x=>x==null?'':String(x);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=htmlText(text);return n;};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const fmt=x=>x===null||x===undefined||!Number.isFinite(Number(x))?'—':Number(x).toLocaleString('en-AU');
const store={
 get(key,fallback=null){try{return localStorage.getItem(key)??fallback;}catch{return fallback;}},
 set(key,value){try{localStorage.setItem(key,String(value));return true;}catch{return false;}},
 remove(key){try{localStorage.removeItem(key);}catch{}}
};
const safeMsg=e=>htmlText(e?.message||e||'Unable to load data');
function note(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);}
function childrenEmpty(root,message,description){
  const wrap=el('div','empty-state');append(wrap,el('strong','',message),el('p','',description||''));root.append(wrap);return wrap;
}
function card(title,body=null){
  if(window.LaminaWorkspaceUI)return window.LaminaWorkspaceUI.card(title,body);
  const panel=el('section','panel');const head=el('div','panel-title');
  append(head,el('h3','',title));panel.append(head);
  if(body!==null)panel.append(el('p','subtitle',body));return {panel,head};
}
function metric(label,value,hint=''){
  if(window.LaminaWorkspaceUI)return window.LaminaWorkspaceUI.metric(label,value,hint);
  const box=el('div','metric');append(box,el('span','label',label),el('strong','number',value),el('span','hint',hint));return box;
}
function metrics(items){const m=el('div','metrics');for(const [label,val,sub] of items)m.append(metric(label,val,sub));return m;}
function heading(title,sub=null,action=null){
  if(window.LaminaWorkspaceUI)return window.LaminaWorkspaceUI.heading(title,sub,action);
  const head=el('header','view-header');
  const left=el('div');append(left,el('h2','',title));if(sub)left.append(el('p','',sub));head.append(left);
  if(action){const wrap=el('div','view-action');wrap.append(action);head.append(wrap);}return head;
}
function btn(text,onClick,cls='small-button'){
  const b=el('button',cls,text);b.type='button';b.addEventListener('click',onClick);return b;
}
function link(text,url,cls='link-action'){
  const a=el('a',cls,text);a.href=url;return a;
}
function icon(availability='unknown',name='?',style){
 const k=el('span','mon-glyph '+availability);
 k.setAttribute('aria-hidden','true');k.dataset.spriteName=name;if(style)k.dataset.spriteOverride=style;
 paintWorkspaceSprite(k,name,style);return k;
}
function paintWorkspaceSprite(k,name,style){
 window.LaminaVisibleSprites?.unregister(k);
 const urls=window.SBL?.pokemon?.staticSpriteUrlCandidates?.(name,style)||[];
 if(!urls.length){k.textContent=name.slice(0,1).toUpperCase();return;}
 const img=el('img','workspace-sprite');img.alt='';img.loading=style==='broadcast'?'eager':'lazy';img.decoding='async';
 let i=0;
 const source=()=>{img.src=urls[i];};
 img.addEventListener('error',()=>{if(img.parentNode!==k)return;if(++i<urls.length)source();else{window.LaminaVisibleSprites?.unregister(k);k.replaceChildren();k.textContent=name.slice(0,1).toUpperCase();}});
 k.replaceChildren(img);source();if(!style)window.LaminaVisibleSprites?.register(k,name);
}
function refreshWorkspaceSprites(){
 renderedViews.clear();
 document.querySelectorAll('[data-sprite-name]:not([data-sprite-override])').forEach(n=>{
  if(n.closest('.bd-desk'))return;
  paintWorkspaceSprite(n,n.dataset.spriteName);
 });
 document.querySelectorAll('[data-crest-sprites]').forEach(n=>{try{paintCrest(n,JSON.parse(n.dataset.crestSprites),n.dataset.crestLabel);}catch{}});
 window.LaminaVisibleSprites?.refresh();
}
function tag(text,kind=''){return el('span','chip '+kind,text);}
function line(label,value){
  const row=el('div');append(row,el('dt','',label),el('dd','',value));return row;
}
function detailsPanel(title,description,entries=[]){
 const p=el('section','panel detail-panel');
 const badge=el('div','detail-logo',title.charAt(0).toUpperCase());
 append(p,badge,el('h3','',title),el('p','muted small',description));
 const dl=el('dl','detail-list');for(const [label,value] of entries)dl.append(line(label,value));p.append(dl);
 return p;
}
function activeMembership(){return (s.profile?.memberships||[]).find(m=>m.leagueId===s.leagueId&&m.membershipStatus==='active');}
function activeAssignment(){return (s.profile?.franchiseAssignments||[]).find(a=>a.leagueId===s.leagueId&&a.assignmentStatus==='active')||null;}
function seasonText(){return s.seasonName||'No active season';}
function leagueAdminRole(){return s.adminAccess?.leagueAdministration?.find(x=>x.leagueId===s.leagueId)?.role||null;}
function actualSiteAdmin(){return s.adminAccess?.siteAdmin?.isSiteAdmin===true;}
function actualLeagueAdmin(){return ['owner','admin','commissioner','manager'].includes(leagueAdminRole());}
function canSiteAdmin(){return !s.userPreview&&actualSiteAdmin();}
function canLeagueAdmin(){return !s.userPreview&&actualLeagueAdmin();}
async function refreshAdminAccess(){
 const account=s.profile?.accountId;if(!account)return false;
 for(let attempt=0;attempt<2;attempt++){
  try{const access=await request('/api/pilot/admin/access');if(access.readOnly!==true)throw Error('Invalid admin access response');if(s.profile?.accountId!==account)return false;s.adminAccess=access;updateAdminNav();return true;}
  catch(e){if(s.profile?.accountId!==account)return false;if(e.status===401||e.status===403){s.adminAccess=null;updateAdminNav();return false;}if(attempt===0)await new Promise(resolve=>setTimeout(resolve,350));}
 }
 note('Admin permissions could not be refreshed. Retry from the workspace.',true);return false;
}

function updateAdminNav(){
 const league=canLeagueAdmin(),site=canSiteAdmin();
 if(!site)clearVictorAdminPreview();
 $('leagueAdminNav').hidden=!league;$('siteAdminNav').hidden=!site;
 syncMobileNavigation();
 const toggle=$('userPreviewToggle'),banner=$('userPreviewBanner');toggle.hidden=!(actualSiteAdmin()||actualLeagueAdmin()||s.userPreview);toggle.textContent=s.userPreview?'Exit preview':'View as user';toggle.setAttribute('aria-pressed',String(!!s.userPreview));banner.hidden=!s.userPreview;


}

function toggleUserPreview(){
 if(!s.userPreview&&!actualSiteAdmin()&&!actualLeagueAdmin())return;
 transitions.cancel();celebrationService?.clear();s.userPreview=!s.userPreview;resetSpirit();void hydratePreferences();s.renderId++;s.data={};readCache.clear();renderedViews.clear();
 document.querySelectorAll('dialog[open]').forEach(d=>d.close());
 const root=$('viewRoot');root.replaceChildren();root.dataset.view='';root.dataset.league='';updateAdminNav();
 setView('my-team');
}
function stamp(){return 'Staging snapshot · '+seasonText();}
function currentScope(){return s.profile?.accountId+'|'+s.leagueId;}
function accountKey(field){return 'lamina:account:'+s.profile?.accountId+':'+field;}
function accountList(field){try{const v=JSON.parse(store.get(accountKey(field),'[]'));return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}catch{return [];}}
function saveAccountList(field,values){if(s.profile?.accountId)store.set(accountKey(field),JSON.stringify(values));}
function watchKey(){return 'lamina:watch:'+currentScope();}
function notesKey(){return 'lamina:notes:'+currentScope();}
function watched(){try{const v=JSON.parse(store.get(watchKey(),'[]'));return Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,200):[];}catch{return [];}}
const preferenceService=window.SBL.laminaPreferences.create({account:()=>s.profile?.accountId,league:()=>s.leagueId,onError:e=>note('Account preference not synced: '+safeMsg(e),true)});
const persistPreference=(patch,league=s.leagueId)=>preferenceService.save(patch,league);
let spiritPreferenceScope='',verifiedSpirit=null,verifiedVictor=null,spiritDirectory=new Map(),themeChoiceRevision=0;
let victorAdminPreview=null;
// Private try-ons remain separate from durable account-owned Victor rewards.
function victorPreviewActive(){return !!victorAdminPreview&&canSiteAdmin()&&victorAdminPreview.scope===currentScope();}
function clearVictorAdminPreview(restore=true){
 if(!victorAdminPreview)return;
 victorAdminPreview=null;delete document.body.dataset.victorAdminPreview;
 document.querySelector('#victorAdminCrest')?.remove();
 document.querySelectorAll('.victor-admin-profile-preview').forEach(n=>n.remove());
 renderedViews.clear();
 if(restore){setTheme(s.theme||'snowfall',false);refreshSpiritHeader();}
}
function paintVictorAdminCrest(){
 document.querySelector('#victorAdminCrest')?.remove();
 if(!victorPreviewActive())return;
 const {key,mod}=victorAdminPreview,r=mod.REWARDS[key],canvas=el('canvas','victor-admin-crest');
 canvas.id='victorAdminCrest';canvas.width=96;canvas.height=96;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',r.crest+' · site-admin preview');canvas.title=r.title+' · site-admin preview';
 mod.paintRewardCrest(canvas,key);document.querySelector('.header-inner .brand')?.append(canvas);
}
function applyVictorAdminPreview(key,mod){
 if(!canSiteAdmin()||!Object.hasOwn(mod.REWARDS,key))return false;
 clearVictorAdminPreview();
 victorAdminPreview={key,mod,scope:currentScope()};document.body.dataset.victorAdminPreview=key;
 const palette=mod.workspaceRewardPalette(key);
 if(palette){
  document.body.dataset.theme='palette';document.body.removeAttribute('data-spirit-theme');document.body.removeAttribute('data-spirit-variant');spiritUI.syncEditionHeader(null);
  const {roles,dark}=window.SBLTheme.workspacePalette(palette),design=window.SBLTheme.designPalette(palette);
  for(const [k,v] of Object.entries(design.roles))document.body.style.setProperty('--dv-'+k,v);
  document.body.dataset.dvPanelBorder=String(design.panelBorder);
  for(const [k,v] of Object.entries(roles))if(/^#[0-9a-f]{6}$/i.test(v||''))document.body.style.setProperty('--'+k,v);
  document.body.dataset.paletteMode=dark?'dark':'light';document.documentElement.style.colorScheme=dark?'dark':'light';
  const trigger=$('themePickerButton');if(trigger){trigger.textContent=palette.name+' · Preview';trigger.style.setProperty('--palette-dot',palette.accent);}
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',palette.bg);
 }
 refreshSpiritHeader();renderedViews.clear();return true;
}
function victorAdminProfile(){
 if(!victorPreviewActive())return null;
 const {key,mod}=victorAdminPreview,r=mod.REWARDS[key],p=el('section','panel victor-admin-profile-preview');
 p.append(el('small','muted','Site-admin try-on · not shared with other coaches'));
 const banner=el('canvas','victor-admin-banner');banner.width=840;banner.height=240;banner.setAttribute('role','img');banner.setAttribute('aria-label',r.banner+' · preview');mod.paintRewardBanner(banner,key);
 const crest=el('canvas','victor-admin-crest-large');crest.width=140;crest.height=140;crest.setAttribute('role','img');crest.setAttribute('aria-label',r.crest+' · preview');mod.paintRewardCrest(crest,key);
 const copy=append(el('div','victor-admin-copy'),el('strong','',r.title),el('span','muted',r.crest+' · '+r.banner),el('small','muted','Museum relic: '+r.relic));
 p.append(banner,append(el('div','victor-admin-identity'),crest,copy));return p;
}
// Render controls while a pageTabs panel is detached; only user actions need
// a mounted panel. A background read may settle before or after insertion.
function victorWait(promise,message='Reward verification timed out. Please retry.'){
 let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),15000);})]).finally(()=>clearTimeout(timer));
}
function renderVictorAdminWardrobe(host){
 if(!canSiteAdmin())return;
 const scope=currentScope(),renderId=s.renderId,p=card('Admin reward access','Unlock all three path sets and mastery for your own account. This does not record a quest completion. Temporary try-ons remain available below.');
 const controls=el('div','victor-admin-choices'),status=el('p','small muted','Loading reward designs…'),sample=el('div','victor-admin-sample'),grantStatus=el('p','small muted'),grantActions=el('div','toolbar'),equipHost=el('div');status.setAttribute('role','status');grantStatus.setAttribute('role','status');p.panel.append(grantActions,grantStatus,controls,status,sample);host.append(p.panel,equipHost);
 const current=()=>canSiteAdmin()&&scope===currentScope()&&s.renderId===renderId&&s.view==='site-admin';
 const valid=()=>current()&&p.panel.isConnected&&!host.hidden;
 const mod=window.LaminaVictorRewards;
 if(!mod){status.textContent='Reward designs could not be loaded. Reload Lamina and try again.';grantActions.append(btn('Reload page',()=>{if(valid())window.location.reload();},'small-button'));return;}
 let granting=false,loading=false,ready=false;
 const grant=btn('Unlock all rewards permanently',async()=>{
  if(!valid()||granting||!ready)return;granting=true;ready=false;grant.disabled=true;retry.hidden=true;grantStatus.textContent='Saving your account entitlement…';
  try{
   await victorWait(persistPreference({victorAdminUnlock:true}),'The unlock could not be confirmed yet. Retry verification before unlocking again.');
   const prefs=await victorWait(fetchPreferences());if(!current())return;
   if(!prefs?.victorRewards?.adminGrant)throw Error('Unlock could not be verified. Retry verification.');
   if(valid())clearVictorAdminPreview();ready=true;syncGrant();paint();
  }catch(e){if(current()){grantStatus.textContent=safeMsg(e);retry.hidden=false;}}finally{granting=false;}
 },'primary-action');
 const retry=btn('Retry verification',()=>{if(valid())void load();},'small-button');retry.hidden=true;
 grant.disabled=true;grantActions.append(grant,retry,btn('Manage appearance',()=>{if(valid())setView('settings');},'small-button'));
 function syncGrant(){
  if(!current())return;
  const owned=victorAllowed()?verifiedVictor.owned.length:0,granted=!!verifiedVictor?.adminGrant&&victorAllowed();
  grant.disabled=!ready||granted;grant.textContent=granted?'All rewards permanently unlocked':'Unlock all rewards permanently';
  grantStatus.textContent=owned?owned+' / 4 reward sets owned by your account. Equipping affects your real profile.':'No permanent Victor reward sets unlocked yet.';
  equipHost.replaceChildren();if(owned)renderVictorAppearance(equipHost);
 }
 function paint(){sample.replaceChildren();const active=victorPreviewActive();for(const b of controls.querySelectorAll('[data-victor-set]'))b.setAttribute('aria-pressed',String(active&&b.dataset.victorSet===victorAdminPreview.key));status.textContent=active?'Previewing '+mod.REWARDS[victorAdminPreview.key].name+'. No account reward or theme preference has changed.':'Choose any reward set to try it on.';if(active)sample.append(victorAdminProfile());}
 async function load(){
  if(!current()||loading||granting)return;loading=true;ready=false;grant.disabled=true;retry.hidden=true;grantStatus.textContent='Checking account reward ownership…';
  try{const prefs=await victorWait(fetchPreferences());if(!current())return;if(!prefs)throw Error('Account reward verification could not be completed.');ready=true;syncGrant();}
  catch(e){if(current()){grantStatus.textContent=safeMsg(e);retry.hidden=false;}}
  finally{loading=false;}
 }
 try{
  for(const key of [...mod.PATHS,'mastery']){
   const r=mod.REWARDS[key],b=btn('',()=>{if(valid()&&applyVictorAdminPreview(key,mod))paint();},'victor-admin-choice');b.dataset.victorSet=key;b.setAttribute('aria-pressed','false');
   const c=el('canvas','victor-admin-crest-large');c.width=140;c.height=140;c.setAttribute('aria-hidden','true');mod.paintRewardCrest(c,key);
   b.append(c,append(el('span'),el('strong','',r.theme||r.title),el('small','muted',r.name)));controls.append(b);
  }
  const actions=el('div','toolbar');actions.append(btn('Reset try-on',()=>{if(valid()){clearVictorAdminPreview();paint();}},'small-button'),btn('View My Team',()=>{if(valid())setView('my-team');},'small-button'));p.panel.append(actions);paint();void load();
 }catch(e){status.textContent='Reward designs could not be loaded: '+safeMsg(e);grantActions.append(btn('Reload page',()=>{if(valid())window.location.reload();},'small-button'));}
}
const spiritUI=window.LaminaSpiritUI;
const spiritThemeId='threefold-spirit';
const victorUI=window.LaminaVictorRewards;
const isVictorTheme=id=>typeof id==='string'&&id.startsWith('victor-');
function victorAllowed(){return !s.userPreview&&spiritPreferenceScope===currentScope()&&!!verifiedVictor?.owned?.length;}
const victorThemeAllowed=id=>victorAllowed()&&verifiedVictor.allowedThemes?.includes(id)&&!!victorUI?.themePalette(id);
const restrictedTheme=id=>isSpiritTheme(id)||isVictorTheme(id);
const restrictedThemeAllowed=id=>isVictorTheme(id)?victorThemeAllowed(id):spiritThemeAllowed(id);
function paintVictorAccountCrest(){document.querySelector('#victorAccountCrest')?.remove();if(!victorPreviewActive()&&victorAllowed()&&verifiedVictor.equipped?.crest){const n=victorUI?.crestNode(verifiedVictor.equipped.crest);if(n){n.id='victorAccountCrest';n.title=victorUI.REWARDS[verifiedVictor.equipped.crest].crest;document.querySelector('.header-inner .brand')?.append(n);}}}
const isSpiritTheme=id=>spiritUI.PALETTES.some(t=>t.id===id);
const spiritThemeAllowed=id=>spiritAllowed()&&verifiedSpirit.allowedThemes?.includes(id);
function spiritAllowed(){return !s.userPreview&&spiritPreferenceScope===currentScope()&&verifiedSpirit?.unlocked===true;}
function spiritById(id){return spiritPreferenceScope===currentScope()?spiritDirectory.get(id)||null:null;}
function resetSpirit(){clearVictorAdminPreview();window.LaminaCosmeticCopy?.set({});spiritPreferenceScope='';verifiedSpirit=null;verifiedVictor=null;spiritDirectory.clear();themeChoiceRevision++;spiritUI.syncEditionHeader(null);document.body.removeAttribute('data-spirit-theme');document.body.removeAttribute('data-spirit-variant');document.querySelector('#spiritAccountCrest')?.remove();document.querySelector('#championAccountMark')?.remove();document.querySelector('#victorAccountCrest')?.remove();if(restrictedTheme(s.theme))setTheme('snowfall',false);}
function refreshSpiritHeader(){document.querySelector('#spiritAccountCrest')?.remove();document.querySelector('#championAccountMark')?.remove();if(!s.userPreview&&spiritPreferenceScope===currentScope()){const badge=window.LaminaChampionships?.mark(verifiedSpirit?.championships);if(badge){badge.id='championAccountMark';badge.title='Your '+badge.title;document.querySelector('.header-inner .brand')?.append(badge);}}if(!s.userPreview&&spiritPreferenceScope===currentScope()&&verifiedSpirit?.crest&&!(victorAllowed()&&verifiedVictor.equipped?.crest)&&!victorPreviewActive()){const n=spiritUI.crest(false,verifiedSpirit.adminGranted);n.id='spiritAccountCrest';if(document.body.dataset.spiritVariant)document.querySelector('.header-inner .brand')?.append(n);else document.querySelector('.header-inner .league-switch')?.after(n);}paintVictorAccountCrest();paintVictorAdminCrest();}
async function fetchPreferences(league=s.leagueId){
 const scope=currentScope();const p=await preferenceService.load(league);
 if(scope===currentScope()&&league===s.leagueId&&p){
  window.LaminaCosmeticCopy?.set(p.cosmeticCopy||{});spiritPreferenceScope=scope;verifiedSpirit=p.spirit||null;verifiedVictor=p.victorRewards||null;spiritDirectory=new Map((p.spiritPublic||[]).map(x=>[x.franchiseId,x]));
  const select=$('themeSelect');if(select){for(const o of [...select.options])if(restrictedTheme(o.value))o.remove();for(const t of themeList().filter(t=>restrictedTheme(t.id)))select.append(new Option(t.name,t.id));const names=new Map(themeList().map(t=>[t.id,t.name]));for(const option of select.options)if(names.has(option.value))option.textContent=names.get(option.value);const trigger=$('themePickerButton');if(trigger&&names.has(s.theme)&&!victorPreviewActive())trigger.textContent=names.get(s.theme);}
  if(restrictedTheme(s.theme)&&!restrictedThemeAllowed(s.theme))setTheme('snowfall',false);
  refreshSpiritHeader();
 }
 return p;
}
async function hydratePreferences(){
 const scope=currentScope(),league=s.leagueId;
 try{const p=await fetchPreferences(league);if(scope!==currentScope()||!p)return;
 setTheme(p.theme||store.get(accountKey('theme'),'snowfall'),false);
 const sprite=p.spriteStyle||store.get(accountKey('sprite'),'3d');window.SBL.pokemon.setSpriteStyle(sprite,false);store.set(accountKey('sprite'),window.SBL.pokemon.getSpriteStyle());
 const animated=p.animatedSprites!==false;window.SBL.pokemon.setAnimatedSprites(animated);store.set(accountKey('animated-sprites'),animated?'on':'off');
 if(Array.isArray(p.themeFavorites))saveAccountList('favorites',p.themeFavorites);
 if(Array.isArray(p.themeRecent))saveAccountList('recent',p.themeRecent);
 if(Array.isArray(p.watchlist))store.set(watchKey(),JSON.stringify(p.watchlist));
 }catch{/* existing browser preferences remain available offline */}
}
function toggleWatch(name){
 const set=new Set(watched());if(set.has(name))set.delete(name);else set.add(name);
 const list=[...set].slice(0,200);store.set(watchKey(),JSON.stringify(list));
 void persistPreference({watchlist:list}).catch(()=>{});
}
function themeList(){return [...window.SBLTheme.list().map(t=>window.LaminaCosmeticCopy?.palette(t)||t),...spiritUI.PALETTES.filter(t=>spiritThemeAllowed(t.id)),...(victorAllowed()?(verifiedVictor.allowedThemes||[]).map(id=>victorUI?.themePalette(id)).filter(Boolean):[])];}
function setTheme(value,sync=true){
 const hadVictorPreview=!!victorAdminPreview;clearVictorAdminPreview(false);if(hadVictorPreview&&restrictedTheme(value)&&sync)setTheme(s.theme,false);
 const legacy={trainer:'snowfall',clubhouse:'lavender-light'};
 const revision=++themeChoiceRevision,scope=currentScope();
 if(restrictedTheme(value)&&!restrictedThemeAllowed(value))value='snowfall';
 if(restrictedTheme(value)&&sync){
  void persistPreference({theme:value}).then(()=>{
   if(revision!==themeChoiceRevision||scope!==currentScope()||!restrictedThemeAllowed(value))return;
   setTheme(value,false);const recent=[value,...accountList('recent').filter(x=>x!==value)].slice(0,12);saveAccountList('recent',recent);void persistPreference({themeRecent:recent}).catch(()=>{});
  }).catch(()=>{});return;
 }
 const standardPalette=window.SBLTheme.resolve(value==='custom'?'snowfall':legacy[value]||value||'snowfall');
 const palette=victorUI?.themePalette(value)||spiritUI.PALETTES.find(t=>t.id===value)||(window.LaminaCosmeticCopy?.palette(standardPalette)||standardPalette);
 s.theme=palette.id;document.body.dataset.theme='palette';if(isVictorTheme(palette.id)&&victorThemeAllowed(palette.id)&&victorUI.PATHS.includes(palette.edition))document.body.dataset.victorEdition=palette.edition;else delete document.body.dataset.victorEdition;if(isSpiritTheme(palette.id)&&spiritThemeAllowed(palette.id)){document.body.dataset.spiritTheme='true';document.body.dataset.spiritVariant=palette.variant;spiritUI.syncEditionHeader(palette);}else{document.body.removeAttribute('data-spirit-theme');document.body.removeAttribute('data-spirit-variant');spiritUI.syncEditionHeader(null);}
 const {roles,dark}=window.SBLTheme.workspacePalette(palette);
 const design=window.SBLTheme.designPalette(palette);
 for(const [key,color] of Object.entries(design.roles))document.body.style.setProperty('--dv-'+key,color);
 document.body.dataset.dvPanelBorder=String(design.panelBorder);
 for(const [key,color] of Object.entries(roles))if(/^#[0-9a-f]{6}$/i.test(color||''))document.body.style.setProperty('--'+key,color);
 document.body.dataset.paletteMode=dark?'dark':'light';document.documentElement.style.colorScheme=dark?'dark':'light';
 $('themeSelect').value=palette.id;if(s.profile?.accountId)store.set(accountKey('theme'),palette.id);
 const trigger=$('themePickerButton');if(trigger){trigger.textContent=palette.name;trigger.style.setProperty('--palette-dot',palette.accent);}

 document.querySelectorAll('[data-palette-id]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.paletteId===palette.id)));
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',palette.bg);
 if(hadVictorPreview)refreshSpiritHeader();
 if(sync&&s.profile&&s.leagueId){const recent=[palette.id,...accountList('recent').filter(x=>x!==palette.id)].slice(0,12);saveAccountList('recent',recent);void persistPreference({theme:palette.id}).catch(()=>{});void persistPreference({themeRecent:recent}).catch(()=>{});}
}
const readCache=window.LaminaNavigationCache.create();
const renderedViews=window.LaminaNavigationCache.createViews();
const transitions=window.LaminaTransitions.create();
const cacheable=window.LaminaNavigationCache.viewEligible;
let cacheOwner=s.data;
function syncCache(){if(cacheOwner!==s.data){readCache.clear();cacheOwner=s.data;}}
async function request(path){
 syncCache();
 const loader=async()=>{
   const r=await fetch(path,{method:'GET',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}});
   let value={};try{value=await r.json();}catch{}
   if(!r.ok){const e=new Error(value.error||'Request failed with status '+r.status);e.status=r.status;throw e;}
   return value;
 };
 return window.LaminaNavigationCache.eligible(path)?readCache.read(path,loader):loader();
}
async function scopedRead(path,section){
 const league=s.leagueId,owner=s.data;
 const response=await request(path+encodeURIComponent(league));
 if(owner!==s.data||league!==s.leagueId)throw Error('League changed during request');
 if(response.readOnly!==true||response.league?.leagueId!==league||(section&&response.section!==section))throw Error('League response scope check failed');
 if(response.season?.name)s.seasonName=response.season.name;
 return response;
}
async function readSection(section,force=false){
 const league=s.leagueId;
 const [data,prefs]=await Promise.all([scopedRead('/api/pilot/read/'+encodeURIComponent(section)+'/',section),section==='rosters'?fetchPreferences(league).catch(()=>null):null]);
 if(section!=='rosters'||!prefs||prefs.seasonId!==data.season?.id||league!==s.leagueId)return data;
 const byId=new Map((prefs.signatures||[]).map(t=>[t.franchiseId,t.signaturePokemon])),lakeGuardians=new Set(prefs.lakeGuardians||[]),spirit=new Map((prefs.spiritPublic||[]).map(t=>[t.franchiseId,t]));
 return {...data,teams:(data.teams||[]).map(t=>({...t,signaturePokemon:byId.get(t.franchise?.franchiseId)||null,lakeGuardian:lakeGuardians.has(t.franchise?.franchiseId),spirit:spirit.get(t.franchise?.franchiseId)||null}))};
}
async function myTeam(force=false){
 const league=s.leagueId;
 const [team,prefs,publicProfile]=await Promise.all([scopedRead('/api/pilot/my-team/'),fetchPreferences(league).catch(()=>null),preferenceService.loadOwnProfile(league).catch(()=>null)]);
 return {...team,preferences:prefs?.seasonId===team.season?.id?prefs:null,publicProfile:publicProfile?.profiles?.find(p=>p.own)||null};
}
async function leagueRules(force=false){return scopedRead('/api/pilot/rules/');}
async function replayPerformance(force=false){return scopedRead('/api/pilot/replay-facts/');}
async function detailedStats(){const league=s.leagueId,owner=s.data;const r=await request('/api/pilot/replay-facts/'+encodeURIComponent(league)+'?detail=1'+(canSiteAdmin()?'&diagnostics=1':''));if(owner!==s.data||league!==s.leagueId||r.readOnly!==true||r.league?.leagueId!==league)throw Error('Stats scope check failed');return r;}
async function overview(force=false){return scopedRead('/api/pilot/leagues/');}
const remembered=new Map();
function uiState(view=s.view){
 const key=currentScope()+'|'+view;
 if(!remembered.has(key))remembered.set(key,{});
 return remembered.get(key);
}
function rememberTab(key){uiState().tab=key;s.subview=key;}
function updateLocation(){
 const u=new URL(location.href),tab=s.subview;
 u.searchParams.set('view',s.view==='my-team'?(tab==='mvp'?'mvp':tab==='account'?'settings':'my-team'):s.view==='season'?(tab==='standings'?'ladder':'season'):s.view==='admin'&&['replays','users','admin-mvp','admin-rosters','admin-fa','career-history','permissions','draft','finals'].includes(tab)?tab:s.view);
 if(s.leagueId)u.searchParams.set('league',s.leagueId);else u.searchParams.delete('league');history.replaceState(null,'',u);
}
function prefetch(which){
 if(!s.leagueId||!s.profile||navigator.connection?.saveData||/^(slow-2g|2g)$/.test(navigator.connection?.effectiveType||''))return;
 const league=encodeURIComponent(s.leagueId),view=normalizeView(which);
 const paths={home:['read/season','ladder','my-team','read/rosters','trade-history'],rosters:['read/rosters'], 'free-agency':['read/free-agency','rules'],season:['read/season','ladder','read/rosters'],stats:['read/rosters','ladder'],'my-team':['my-team'],prep:['read/rosters','my-team'],trades:['trade-history']}[view]||[];
 for(const p of paths)void request('/api/pilot/'+p+'/'+league).catch(()=>{});
 if(view==='stats')void request('/api/pilot/replay-facts/'+league+'?detail=1').catch(()=>{});
}
function animateIn(node){
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!node.animate)return;
 node.animate([{opacity:.88},{opacity:1}],{duration:130,easing:'ease-out'});
}
const primaryView=view=>['rosters','free-agency','trades'].includes(view)?'rosters':view;
function syncPrepNavigation(){
 const allowed=!!(activeAssignment()||canSiteAdmin());
 for(const b of document.querySelectorAll('[data-view="prep"],[data-mobile-view="prep"]'))b.hidden=!allowed;
 document.querySelector('.mobile-dock')?.classList.toggle('four-sections',!allowed);
}
function renderShell(){
 syncPrepNavigation();
 syncPresenceControl();void pulsePresence();
 $('sideSeason').textContent=seasonText();$('sideSeason').title=seasonText();
 document.querySelectorAll('button[data-view]').forEach(b=>{
   if(b.dataset.view===primaryView(s.view))b.setAttribute('aria-current','page');
   else b.removeAttribute('aria-current');
 });
 syncMobileNavigation();
}
function syncMobileNavigation(){
 const buttons=[...document.querySelectorAll('[data-mobile-view]')];
 for(const b of buttons){if(!b.hidden&&b.dataset.mobileView===primaryView(s.view))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 const more=$('mobileMore');if(more){const primary=window.matchMedia('(max-width: 780px)').matches?buttons:[...document.querySelectorAll('.nav-inner button[data-view]')];if(primary.some(b=>!b.hidden&&b.hasAttribute('aria-current')))more.removeAttribute('aria-current');else more.setAttribute('aria-current','page');}
}
function installWorkspaceSearch(){
 const trigger=$('workspaceSearch'),dialog=$('workspaceSearchDialog'),input=$('workspaceSearchInput'),results=$('workspaceSearchResults'),status=$('workspaceSearchStatus');
 if(!trigger||!dialog)return;let index=[],generation=0;
 const normal=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]+/g,'');
 const pages=()=>[...document.querySelectorAll('.nav-inner button[data-view],.top-actions button[data-view]')].filter(b=>!b.hidden&&!b.disabled).map(b=>({label:b.textContent.trim(),detail:'Page',go:()=>b.click()}));
 function goRoster(team){const state=uiState('rosters');state.selected=team;state.query='';renderedViews.clear();if(s.view==='rosters'){s.selected=team;void refreshView();}else setView('rosters');}
 function goAgency(name){const state=uiState('free-agency');state.filters={query:name,availability:'available',mega:'all',type:'',min:'',max:'',move:'',ability:'',stat:'',statMin:'',statMax:'',sort:'points'};renderedViews.clear();if(s.view==='free-agency')void refreshView();else setView('free-agency');}
 function paint(){const q=normal(input.value),items=[...pages(),...index],rows=(q?items.filter(x=>normal(x.label+' '+x.detail).includes(q)).sort((a,b)=>Number(normal(b.label)===q)-Number(normal(a.label)===q)||Number(normal(b.label).startsWith(q))-Number(normal(a.label).startsWith(q))||a.label.localeCompare(b.label)):items.filter(x=>x.detail==='Page')).slice(0,30);
 results.replaceChildren();for(const item of rows){const b=btn('',()=>{dialog.close();item.go();},'workspace-search-result');b.append(el('strong','',item.label),el('small','muted',item.detail),el('span','workspace-search-arrow','›'));results.append(b);}if(!rows.length)results.append(el('p','small muted','No matching results.'));}
 async function open(){
  if(dialog.open||!s.profile||!s.leagueId)return;const id=++generation,scope=currentScope(),league=s.leagueId;index=[];input.value='';status.textContent='Searching '+s.leagueName+' · loading roster and Free Agency index';dialog.showModal();input.focus();paint();
  const [r,f]=await Promise.allSettled([readSection('rosters'),readSection('free-agency')]);if(id!==generation||!dialog.open||scope!==currentScope()||league!==s.leagueId)return;
  if(r.status==='fulfilled')for(const team of window.LaminaSeasonHub.visibleRosters(r.value.teams||[])){index.push({label:team.franchiseName,detail:'Franchise',go:()=>goRoster(team.franchiseName)});for(const mon of team.pokemon||[])index.push({label:mon.name,detail:'Roster · '+team.franchiseName,go:()=>goRoster(team.franchiseName)});}
  if(f.status==='fulfilled')for(const mon of f.value.pokemon||[])if(mon.availability==='available')index.push({label:mon.name,detail:'Free Agency · '+(mon.points??'?')+' pts',go:()=>goAgency(mon.name)});
  status.textContent='Search '+s.leagueName+' · pages, franchises and Pokémon'+(r.status==='rejected'||f.status==='rejected'?' · some records unavailable':'');paint();
 }
 trigger.addEventListener('click',()=>void open());input.addEventListener('input',paint);
 $('workspaceSearchClose').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{generation++;index=[];results.replaceChildren();});
 input.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus();}else if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click();}});
 results.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();const buttons=[...results.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);if(e.key==='ArrowUp'&&i===0)input.focus();else buttons[Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();});
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){e.preventDefault();void open();}});
}
function installMobileNavigation(){
 const dialog=$('mobileWorkspaceMenu'),more=$('mobileMore'),body=$('mobileMenuBody');
 if(!dialog||!more||!body)return;
 const close=() => {if(dialog.open)dialog.close();};
 for(const b of document.querySelectorAll('[data-mobile-view]'))b.addEventListener('click',()=>setView(b.dataset.mobileView));
 const section=(title,items)=>{
   const section=el('section','mobile-menu-section'),grid=el('div','mobile-menu-grid');section.append(el('h3','',title),grid);
   for(const [label,original,description] of items){
     if(!original||original.hidden||original.disabled)continue;
     const item=btn('',()=>{close();original.click();},'mobile-menu-item');
     item.append(el('strong','',label),el('small','muted',description),el('span','mobile-menu-chevron','›'));
     if(original.getAttribute('aria-current')==='page')item.setAttribute('aria-current','page');grid.append(item);
   }if(grid.childElementCount)body.append(section);
 };
 const nav=view=>document.querySelector('button[data-view="'+view+'"]');
 more.addEventListener('click',()=>{
   if(dialog.open)return;body.replaceChildren();
   $('workspaceMenuLeague').textContent=s.leagueName||'Lamina';
   section('Workspace',[
     ['My leagues',$('myLeaguesNav'),'Switch, create or join a league'],
     ['League overview',nav('home'),'Current league summary'],
     ['Draft room',nav('draft-room'),'Live draft and board'],
     ['Social',nav('social'),'Profiles and achievements']
   ]);
   section('Administration',[
     ['League Admin',nav('admin'),'Manage this league'],
     ['Admin Hub',nav('site-admin'),'Platform tools'],
     [$('userPreviewToggle').textContent,$('userPreviewToggle'),'Switch preview mode']
   ]);
   section('Account',[
     ['Account',document.querySelector('.top-actions [data-view="settings"]'),'Profile and preferences'],
     ['Appearance',$('themePickerButton'),'Change colour theme'],
     ['Refresh league',$('quickRefresh'),'Reload current data'],
     ['Sign out',$('workspaceSignOut'),'End this session']
   ]);
   dialog.showModal();more.setAttribute('aria-expanded','true');
 });
 $('mobileMenuClose').addEventListener('click',close);
 dialog.addEventListener('close',()=>more.setAttribute('aria-expanded','false'));
 dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
 const media=window.matchMedia('(max-width: 780px)');media.addEventListener('change',()=>close());
 syncMobileNavigation();
}
function normalizeView(view){return ['replays','users','admin-mvp','admin-rosters','admin-fa','career-history','permissions','draft','finals'].includes(view)?'admin':view==='ladder'?'season':view==='mvp'?'my-team':sectionTitles[view]?view:'home';}
function setView(which,updateURL=true){
 transitions.cancel();
 const tab=which==='ladder'?'standings':which==='replays'?'replays':which==='users'?'users':['admin-mvp','admin-rosters','admin-fa','career-history','permissions','draft','finals'].includes(which)?which:which==='mvp'?'mvp':null;
 which=normalizeView(which);
 s.subview=tab||uiState(which).tab||(which==='my-team'?'overview':which==='season'?'fixtures':null);
 if(which==='admin'&&!canLeagueAdmin()){which='home';s.subview=null;}
 if(which==='site-admin'&&!canSiteAdmin())which='home';
 if(!s.leagueId&&canSiteAdmin())which='site-admin';
 if(which==='prep'&&!activeAssignment()&&!canSiteAdmin())which='stats';
 if(s.view===which&&$('viewRoot').dataset.view===which&&$('viewRoot').dataset.league===s.leagueId&&!$('viewRoot').inert){const existing=[...$('viewRoot').querySelectorAll('.section-tab')].find(b=>b.dataset.section===s.subview);if(existing){existing.click();return;}if(!tab){void refreshDiscoveryMarks();return;}}
 renderedViews.sync(currentScope(),s.data);
 const root=$('viewRoot');if(root.dataset.league===s.leagueId&&cacheable(root.dataset.view))renderedViews.scroll(root.dataset.view,window.scrollY);
 document.querySelectorAll('dialog.stat-dialog[open],dialog.lamina-mon-picker[open]').forEach(d=>d.close());
 s.view=which;s.selected=uiState(which).selected||null;s.renderId++;
 if(updateURL)updateLocation();
 renderShell();refreshView();

 document.querySelector('.account-menu')?.removeAttribute('open');
}
function loading(root){
 const p=card('Loading current league data…');for(let i=0;i<4;i++)p.panel.append(el('div','loading-placeholder'));root.append(p.panel);
}
async function refreshView(force=false){
 void checkAchievementCelebrations(force);
 transitions.cancel();
 const id=++s.renderId,view=s.view,root=$('viewRoot'),league=s.leagueId,owner=s.data;
 const valid=()=>id===s.renderId&&view===s.view&&league===s.leagueId&&owner===s.data;
 renderedViews.sync(currentScope(),s.data);
 if(force){readCache.clear();cacheOwner=s.data;renderedViews.clear();}
 const sameLeague=root.dataset.league===league;
 const previousView=root.dataset.view;
 if(!sameLeague)root.replaceChildren();
 const cached=!force&&view!=='draft-room'&&view!=='social'&&cacheable(view)?renderedViews.get(view):null;
 if(cached){
   root.inert=true;
   await transitions.swap(()=>{
     if(root.firstElementChild!==cached.node)root.replaceChildren(cached.node);
     root.dataset.league=league;root.dataset.view=view;
     root.inert=false;root.removeAttribute('aria-busy');document.body.classList.remove('view-pending');
     if(view==='stats')s.subview=uiState(view).tab||null;
     if(window.scrollY!==cached.scroll)window.scrollTo({top:cached.scroll,behavior:'instant'});
     note('');void refreshDiscoveryMarks();
   },{valid,animate:sameLeague&&previousView!==view,target:()=>root.firstElementChild});
   return;
 }
 root.inert=true;root.setAttribute('aria-busy','true');document.body.classList.add('view-pending');
 const finish=()=>{if(id===s.renderId){root.inert=false;root.removeAttribute('aria-busy');document.body.classList.remove('view-pending');}};
 if(!s.leagueId&&view!=='site-admin'){root.replaceChildren();finish();childrenEmpty(root,'Sign in to see your league.','Sign in with your activated league account.').append(link('Sign in','/auth-pilot.html','primary-action'));return;}
 if(view==='settings'){root.replaceChildren();renderSettings(root);root.dataset.view=view;root.dataset.league=league;finish();note('');return;}
 if(view==='draft-room'){root.replaceChildren();root.dataset.view=view;root.dataset.league=league;finish();note('');const scope=currentScope();window.LaminaDraftRoom.render(root,{league,valid:()=>root.isConnected&&scope===currentScope()&&s.view==='draft-room'&&s.renderId===id,preview:()=>s.userPreview,icon,spiritFor:spiritById,onHistory:()=>setView('season'),onSetup:()=>setView('admin'),onSaved:()=>{readCache.clear();renderedViews.clear();}});return;}
 if(view==='admin'&&!canLeagueAdmin()||view==='site-admin'&&!canSiteAdmin()){
   root.replaceChildren();finish();childrenEmpty(root,'Administrative access unavailable.','Your account does not have the required active role in this league.');return;
 }
 if(!root.children.length)loading(root);
 note('');
 // Retain mounted content until replacement is ready.
 try{
   let data;
   if(view==='home'){
     const settled=await Promise.allSettled([readSection('season',force),request('/api/pilot/ladder/'+encodeURIComponent(league)),myTeam(force),readSection('rosters',force),request('/api/pilot/trade-history/'+encodeURIComponent(league))]);
     if(settled.every(x=>x.status==='rejected'))throw settled[0].reason;
     data={};
     const keys=['season','ladder','my-team','rosters','trades'];
     keys.forEach((key,i)=>{const item=settled[i];data[key]=item.status==='fulfilled'&&item.value?.league?.leagueId===league?item.value:null;});
     if(data.ladder?.season?.id!==data.season?.season?.id)data.ladder=null;
     data.unavailable=keys.filter(k=>!data[k]);
   }else if(view==='ladder'){
     const [ladder,rosters]=await Promise.all([request('/api/pilot/ladder/'+encodeURIComponent(league)),readSection('rosters',force).catch(()=>null)]);
     if(ladder.readOnly!==true||ladder.league?.leagueId!==league)throw Error('Ladder response scope check failed');data={...ladder,signatureTeams:rosters?.season?.id===ladder.season?.id?rosters.teams:[]};
   }else if(view==='my-team'){
     const [team,performance,rules,mvp,achievements,previewRosters]=await Promise.all([myTeam(force),replayPerformance(force).catch(()=>null),leagueRules(force).catch(()=>null),request('/api/pilot/mvp/'+encodeURIComponent(league)).catch(()=>null),scopedRead('/api/pilot/achievements/').catch(()=>null),actualSiteAdmin()?readSection('rosters',force).catch(()=>null):null]);
     data={...team,performance,achievements,previewRosters:previewRosters?.season?.id===team.season?.id?previewRosters:null,leagueRules:rules,mvp:mvp?.league?.leagueId===league?mvp:null};
   }
   else if(view==='social'){
     data=await preferenceService.loadSocial(league);
     if(data?.readOnly!==true||data.leagueId!==league||!Array.isArray(data.profiles))throw Error('Social gallery scope check failed');
   }
   else if(view==='stats'){
     const [performance,rosters,ladder]=await Promise.all([detailedStats().catch(()=>null),readSection('rosters',force).catch(()=>null),request('/api/pilot/ladder/'+encodeURIComponent(league)).catch(()=>null)]);
     if(!performance&&!rosters&&!ladder)throw Error('League statistics could not be loaded');
     const seasonId=performance?.season?.id||rosters?.season?.id||ladder?.season?.id;
     const scoped=x=>x?.league?.leagueId===league&&x?.season?.id===seasonId?x:null;
     data={performance:scoped(performance),rosters:scoped(rosters),ladder:scoped(ladder)};
   }
   else if(view==='season'){
     const [seasonData,ladder,editor,rosters,mapper,finals]=await Promise.all([readSection('season',force),request('/api/pilot/ladder/'+encodeURIComponent(league)).catch(()=>null),canLeagueAdmin()?request('/api/pilot/fixture-editor/'+encodeURIComponent(league)).catch(()=>null):null,readSection('rosters',force).catch(()=>null),canLeagueAdmin()?request('/api/pilot/admin/showdown-mapper/'+encodeURIComponent(league)).catch(()=>null):null,request('/api/pilot/finals/'+encodeURIComponent(league)).catch(()=>null)]);
     data=seasonData;
     data.ladder=ladder?.league?.leagueId===s.leagueId&&ladder.season?.id===data.season?.id?ladder:null;
     data.results=data.ladder&&!ladder.partialReplayIndex?ladder.matchResults||[]:null;data.finals=finals?.league?.leagueId===league&&finals.season?.id===data.season?.id?finals:null;
     data.editor=canLeagueAdmin()&&editor?.league?.leagueId===league&&editor.season?.id===data.season?.id?editor:null;data.fixtureMapper=canLeagueAdmin()&&mapper?.league?.leagueId===league&&mapper.season?.id===data.season?.id?mapper:null;data.rosters=rosters?.league?.leagueId===league&&rosters.season?.id===data.season?.id?rosters:null;
   }
   else if(view==='rosters')data=await readSection('rosters',force);
   else if(view==='trades'){
     data=await request('/api/pilot/trade-history/'+encodeURIComponent(s.leagueId));
     if(data.league?.leagueId!==s.leagueId)throw Error('Trade history scope check failed');
   }
   else if(view==='free-agency'){
     const [pool,rules]=await Promise.all([readSection('free-agency',force),leagueRules(force).catch(()=>null)]);data={...pool,leagueRules:rules};
   }
   else if(view==='prep'){
     // Local, read-only admin measurement. Never transmit or persist telemetry.
     const prepAudit=canSiteAdmin()?{startedAt:globalThis.performance.now()}:null;
     const scout=async()=>{const start=globalThis.performance.now();try{return await request('/api/pilot/replay-facts/'+encodeURIComponent(league)+'?scouting=1&prepIdentity=1');}catch{return null;}finally{if(prepAudit)prepAudit.scoutingReadMs=Math.round(globalThis.performance.now()-start);}};
     const [rosters,team,note,performance,fixtures]=await Promise.all([readSection('rosters',force),myTeam(force),request('/api/pilot/personal/notes/'+encodeURIComponent(league)).catch(()=>({source:'unavailable',content:null})),scout(),readSection('season',force).catch(()=>null)]);
     const scopedPerformance=performance?.league?.leagueId===league&&performance?.season?.id===rosters?.season?.id?performance:null;
     if(prepAudit){prepAudit.scoutingJsonBytes=scopedPerformance?new TextEncoder().encode(JSON.stringify(scopedPerformance)).length:null;prepAudit.scoutingGames=scopedPerformance?.scoutingGames?.length??null;prepAudit.scoutingSource=scopedPerformance?.source??null;}
     data={rosters,team,note,performance:scopedPerformance,fixtures:fixtures?.league?.leagueId===league&&fixtures?.season?.id===rosters?.season?.id?fixtures:null,prepAudit};
   }
   else if(view==='replays'){
     data=await readSection('replays',force);
     if(canLeagueAdmin()){
       data.importInfo=await request('/api/pilot/replay-import/'+encodeURIComponent(s.leagueId)).catch(()=>null);
       if(data.importInfo?.league?.leagueId!==s.leagueId)data.importInfo=null;
     }
   }
   else if(view==='mvp'){
     data=await request('/api/pilot/mvp/'+encodeURIComponent(s.leagueId));
     if(data.league?.leagueId!==s.leagueId||typeof data.readOnly!=='boolean'||!Array.isArray(data.matches))throw Error('MVP response scope check failed');
   }
   else if(view==='admin'){
     data=await request('/api/pilot/admin/overview/'+encodeURIComponent(s.leagueId));
     if(data.readOnly!==true||data.league?.leagueId!==s.leagueId)throw Error('League admin scope check failed');
     const [people,mvp,rosterEditor,repair,health,mapper,replays,importInfo,colours,finals]=await Promise.all([
       ...['admin/people','mvp','roster-editor','admin/participation-repair','admin/data-health','admin/showdown-mapper'].map(p=>request('/api/pilot/'+p+'/'+encodeURIComponent(league)).catch(()=>null)),
       readSection('replays',force).catch(()=>null),request('/api/pilot/replay-import/'+encodeURIComponent(league)).catch(()=>null),request('/api/pilot/admin/colours/'+encodeURIComponent(league)).catch(()=>null),request('/api/pilot/finals/'+encodeURIComponent(league)).catch(()=>null)
     ]);
     const scoped=x=>x?.league?.leagueId===league?x:null;
     data.people=people?.readOnly===true?scoped(people):null;data.mvp=scoped(mvp);data.rosterEditor=scoped(rosterEditor);data.repair=scoped(repair);data.health=health?.readOnly===true?scoped(health):null;
     data.mapper=scoped(mapper);data.colours=scoped(colours);data.finals=scoped(finals);data.replayData=scoped(replays);data.replayImport=scoped(importInfo);
     if(data.replayData)data.replayData.importInfo=data.replayImport;
   }
   else if(view==='site-admin'){
     data=await request('/api/pilot/admin/site');
     if(data.readOnly!==true||data.siteAdmin?.isSiteAdmin!==true)throw Error('Site admin scope check failed');
     [data.mvpSetup,data.parsers,data.infrastructure,data.elo]=await Promise.all([request('/api/pilot/admin/mvp-setup').catch(()=>null),request('/api/pilot/admin/parsers').catch(()=>null),request('/api/pilot/admin/infrastructure').catch(()=>null),league?request('/api/pilot/ladder/'+encodeURIComponent(league)+'?elo=1').catch(()=>null):null]);if(data.elo?.league?.leagueId!==league)data.elo=null;
   }
   else data=await readSection(view,force);
   if(id!==s.renderId||view!==s.view||league!==s.leagueId||owner!==s.data)return;
   const next=el('div','view-content');
   if(primaryView(view)==='rosters')renderTeamsNavigation(next,view);
   ({home:renderHome,'my-team':renderTeamPage,rosters:renderRosters,social:renderSocialHub,draft:renderDraftHistory,'free-agency':renderAgency,season:renderSeasonPage,ladder:renderLadder,stats:renderStats,replays:renderReplays,trades:renderTrades,prep:renderPrep,mvp:renderMvp,admin:renderAdminPage,'site-admin':renderSiteAdmin})[view](next,data);
   await transitions.swap(()=>{
     root.replaceChildren(next);root.dataset.league=league;root.dataset.view=view;
     if(cacheable(view))renderedViews.put(view,next);
     if(previousView!==view||!sameLeague){if(window.scrollY!==0)window.scrollTo({top:0,behavior:'instant'});}
     $('sideSeason').textContent=seasonText();$('sideSeason').title=seasonText();note('');void refreshDiscoveryMarks();
   },{valid,animate:!force&&sameLeague&&previousView!==view&&!!previousView,target:()=>next});
 }catch(e){
   if(id!==s.renderId)return;
   if(e?.status===401||e?.status===403){resetSpirit();renderedViews.clear();readCache.clear();root.replaceChildren();childrenEmpty(root,'Access unavailable.',safeMsg(e));}
   else if(previousView!==view||!sameLeague||!root.children.length){root.replaceChildren();childrenEmpty(root,'This view is unavailable.',safeMsg(e));}
   note('Could not load '+sectionTitles[view]+': '+safeMsg(e),true);
 }finally{finish();}
}
const discoveryPath='/api/pilot/discoveries',discoveryAdminPath='/api/pilot/admin/discoveries';
async function discoveryRequest(path,payload){
 const r=await fetch(path,{method:payload?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{accept:'application/json',...(s.profile?.accountId?{'x-lamina-expected-account':s.profile.accountId}:{}),...(payload?{'content-type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Discovery unavailable');return data;
}
function discoveryAllowed(){return !s.userPreview&&!!s.profile?.accountId;}
// Poll only the signed-in, real workspace while visible. The server consumes
// account/league receipts atomically; the client never invents an award.
let celebrationService=null,celebrationBusy=false,celebrationPending=false,celebrationLast=new Map();
function celebrationAllowed(){
 return discoveryAllowed()&&!!s.leagueId&&document.visibilityState==='visible'&&s.view!=='draft-room'&&
  !(s.view==='my-team'&&actualSiteAdmin()&&['coach','spectator'].includes(uiState('my-team').layoutPreview));
}
function getCelebrationService(){
 if(!celebrationService)celebrationService=window.LaminaAchievementCelebrations.create({
  rarity:window.LaminaAchievementGallery.rarity,tiers:window.LaminaAchievementGallery.tiers,
  valid:()=>celebrationAllowed(),
  onOpen:scope=>{
   if(currentScope()!==scope||!celebrationAllowed())return;
   const state=uiState('my-team');state.layoutPreview='actual';state.tab='achievements';setView('my-team');
  }
 });
 return celebrationService;
}
async function checkAchievementCelebrations(force=false){
 if(!celebrationAllowed()||!window.LaminaAchievementCelebrations)return;
 if(celebrationBusy){if(force)celebrationPending=true;return;}
 const scope=currentScope(),league=s.leagueId,now=Date.now();
 if(!force&&now-(celebrationLast.get(scope)||0)<90000)return;
 celebrationLast.set(scope,now);celebrationBusy=true;
 try{
  const r=await fetch('/api/pilot/achievement-celebrations/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify({action:'check'})});
  if(!r.ok)return;const data=await r.json();
  if(currentScope()!==scope||!celebrationAllowed()||data.leagueId!==league||!data.ready)return;
  if(Array.isArray(data.notifications)&&data.notifications.length)getCelebrationService().push(data.notifications,scope);
 }catch{/* Celebrations never block normal workspace navigation. */}
 finally{celebrationBusy=false;if(celebrationPending){celebrationPending=false;void checkAchievementCelebrations(true);}}
}
function installAchievementCelebrations(){
 setInterval(()=>void checkAchievementCelebrations(),30000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void checkAchievementCelebrations();});
}
function renderAchievementCelebrationPreview(root){
 if(!canSiteAdmin()||!window.LaminaAchievementCelebrations)return;
 const c=card('Achievement celebration preview','Preview each rarity without granting an award or changing a receipt.');
 const pick=el('select');pick.setAttribute('aria-label','Preview achievement rarity');
 const field=el('label','collection-field');field.append(el('span','small muted','Rarity'),pick);
 for(const [id,name] of Object.entries(window.LaminaAchievementGallery.tiers))if(id!=='unrated')pick.append(new Option(name,id));
 c.panel.append(append(el('div','collection-preview-controls'),field,btn('Preview unlock animation',()=>{if(canSiteAdmin())getCelebrationService().preview(pick.value);},'primary-action')));root.append(c.panel);
}

// On each view or tab mount, hide irrelevant marks until the account's
// current next steps have been checked. Cached panels cannot display old marks.
let discoveryMarkRevision=0,spiritPractice=null;
let covenantObserver=null,covenantMount=null;
function clearCovenantFieldwork(){
 covenantObserver?.disconnect();covenantObserver=null;covenantMount=null;
 document.querySelectorAll('[data-covenant-embedded],.covenant-journal').forEach(n=>n.remove());
}
function showCovenantFieldwork(archive,{scope,revision,practice}){
 const valid=()=>scope===currentScope()&&revision===discoveryMarkRevision&&discoveryAllowed();
 if(!practice){
  const journal=el('details','panel covenant-journal');journal.append(el('summary','','Covenant journal · '+archive.trial+' '+(archive.stage+1)+' / '+archive.total+' · '+(archive.recovered||0)+' / '+(archive.totalNotes||archive.notes.length)+' accounts recovered'),el('p','',archive.locationHint));
  if(archive.casebook?.length)journal.append(spiritUI.casebook(archive.casebook));$('viewRoot').prepend(journal);
 }
 const paint=()=>{
  if(!valid())return;
  for(const note of archive.notes){
   const host=[...document.querySelectorAll('[data-covenant-anchor]')].find(n=>n.dataset.covenantAnchor===note.slot&&!n.closest('[hidden]')&&(!n.closest('dialog')||n.closest('dialog').open));
   const attached=[...document.querySelectorAll('[data-covenant-embedded]')].filter(n=>n.dataset.covenantNote===note.record);
   for(const node of attached)if(!host||node.parentElement!==host)node.remove();
   if(!host||attached.some(n=>n.parentElement===host))continue;
   const panel=spiritUI.fieldNote(note,{valid:()=>valid()&&host.isConnected,submit:link=>discoveryRequest(practice?discoveryAdminPath:discoveryPath,{action:practice?'spirit-preview-locate':'spirit-inspect',stage:archive.stage,...link,...(practice?{snapshot:activeSpiritPractice()?.snapshot}:{})}),onLinked:result=>{
    if(practice)spiritPractice={...activeSpiritPractice(),...result};renderedViews.clear();
    if(result.state.found){void refreshDiscoveryMarks();openSpiritTrace(result.state,!!practice);}
    else {void refreshDiscoveryMarks();}
   }});
   panel.dataset.covenantEmbedded='true';host.append(panel);
  }
 };
 covenantMount=paint;covenantObserver=new MutationObserver(()=>covenantMount?.());
 covenantObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-covenant-anchor','hidden','open']});paint();
}

function activeSpiritPractice(){
 if(spiritPractice&&(!canSiteAdmin()||!discoveryAllowed()||spiritPractice.scope!==currentScope()))spiritPractice=null;
 return spiritPractice;
}
function launchSpiritPractice(session){
 if(!canSiteAdmin()||!discoveryAllowed())return;
 spiritPractice={...session,scope:currentScope()};renderedViews.clear();setView('home');void refreshDiscoveryMarks();
}
function stopSpiritPractice(){
 spiritPractice=null;renderedViews.clear();void refreshDiscoveryMarks();
}
function openSpiritTrace(q,simulation){
 const scope=currentScope(),valid=()=>scope===currentScope()&&discoveryAllowed()&&(!simulation||!!activeSpiritPractice());
 spiritUI.openPuzzle(q,{valid,simulation,submit:answer=>{
  if(!valid())throw Error('Account or preview changed.');
  const practice=simulation?activeSpiritPractice():null;
  return discoveryRequest(simulation?discoveryAdminPath:discoveryPath,{action:simulation?'spirit-preview-answer':'spirit-answer',stage:q.stage,answer,...(practice?{snapshot:practice.snapshot}:{})});
 },onSolved:result=>{
  if(simulation){const practice=activeSpiritPractice();if(practice)spiritPractice={...practice,...result};}
  renderedViews.clear();void refreshDiscoveryMarks();
 }});
}
function paintSpiritPracticeDock(){
 const root=$('viewRoot');root.querySelector('.spirit-practice-dock')?.remove();
 const p=activeSpiritPractice();if(!p)return;
 const q=p.state,bar=el('section','panel spirit-practice-dock'),controls=el('div','spirit-test-controls');
 bar.append(el('h3','','Private Covenant exploration'),el('p','small muted','Simulation only. Real discoveries and achievements are untouched.'));
 if(q.completed)bar.append(el('p','','All 13 stages complete.'),el('p','spirit-story-lesson',q.lesson||''));
 else{bar.append(el('p','',q.trial+' · '+(q.stage+1)+' / '+q.total+' — '+(q.found?'Trace found. Resume its inscription.':q.locationHint)));if(q.casebook?.length)bar.append(spiritUI.casebook(q.casebook));if(q.found)controls.append(btn('Resume inscription',()=>openSpiritTrace(q,true),'primary-action'));}
 controls.append(btn('End rehearsal',()=>stopSpiritPractice(),'small-button'));bar.append(controls);root.prepend(bar);
}
async function refreshDiscoveryMarks(preserve=null){
 const scope=currentScope(),revision=++discoveryMarkRevision;
 clearCovenantFieldwork();paintSpiritPracticeDock();
 const rows=[...$('viewRoot').querySelectorAll('[data-discovery-place]')].filter(row=>!row.closest('.section-pane[hidden]'));
 for(const row of rows){
  row.querySelector('.spirit-record-register')?.remove();
  for(const mark of row.querySelectorAll('.archive-inspect-mark')){mark.hidden=true;mark.disabled=true;}
  if(row!==preserve){row.hidden=true;row.querySelector('[role="status"]').textContent='';row.querySelector('.archive-open-collection')?.remove();}
 }
 if(!discoveryAllowed()||!rows.length)return;
 try{
  const practice=activeSpiritPractice();
  const data=practice?{ready:true,places:[],spirit:practice.archive}:await discoveryRequest(discoveryPath+'?view=marks');
  if(revision!==discoveryMarkRevision||scope!==currentScope()||!discoveryAllowed()||data.ready!==true||!Array.isArray(data.places))return;
  for(const row of rows){
   if(!row.isConnected||row.closest('.section-pane[hidden]'))continue;
   const legacyPlace=row.dataset.discoveryPlace,place=legacyPlace==='stats'&&['records','battles','replays'].includes(s.subview)?'stats-'+(s.subview==='replays'?'battles':s.subview):legacyPlace;
   const eligible=data.places.includes(legacyPlace),mark=row.querySelector('.archive-inspect-mark');
   const valid=()=>row.isConnected&&scope===currentScope()&&revision===discoveryMarkRevision&&discoveryAllowed();
   const register=Array.isArray(data.spirit?.notes)?null:spiritUI.archivePanel(data.spirit,place,{valid,submit:link=>discoveryRequest(practice?discoveryAdminPath:discoveryPath,{action:practice?'spirit-preview-locate':'spirit-inspect',stage:data.spirit.stage,...link,...(practice?{snapshot:practice.snapshot}:{})}),onLinked:result=>{
    if(practice)spiritPractice={...practice,...result};
    renderedViews.clear();if(result.state.found){void refreshDiscoveryMarks();openSpiritTrace(result.state,!!practice);}else{row.querySelector('[role="status"]').textContent='Record linked. Continue investigation.';}
   }});
   row.hidden=!eligible&&!register&&row!==preserve;mark.hidden=!eligible;mark.disabled=!eligible;
   if(register)row.append(register);

  }
  if(Array.isArray(data.spirit?.notes))showCovenantFieldwork(data.spirit,{scope,revision,practice});
 }catch{/* Fail closed. Ordinary workspace pages remain usable; revisit to retry. */}
}
function appendDiscoveryMark(root,place){
 if(!discoveryAllowed())return;
 const scope=currentScope(),wrap=el('div','archive-mark-row'),status=el('span','small muted');
 wrap.dataset.discoveryPlace=place;wrap.hidden=true;
 status.setAttribute('role','status');
 const open=btn('Open discoveries',()=>{if(discoveryAllowed()&&currentScope()===scope){const state=uiState('my-team');state.layoutPreview='actual';state.tab='discoveries';setView('my-team');}},'small-button archive-open-collection');
 const mark=btn('◇',async()=>{
  if(mark.disabled||mark.hidden||wrap.hidden||!discoveryAllowed()||currentScope()!==scope)return;
  const valid=()=>wrap.isConnected&&currentScope()===scope&&discoveryAllowed();
  mark.disabled=true;open.remove();status.className='small muted';status.textContent='Inspecting…';
  try{
   const x=await discoveryRequest(discoveryPath,{action:'inspect',place});
   if(valid()){
    if(typeof x.message!=='string')throw Error('Archive returned an unexpected response');
    status.textContent=x.message==='Nothing unusual here.'?'This trace is no longer available.':x.message;
    if(x.message!=='Nothing unusual here.'){renderedViews.clear();wrap.append(open);}
    // Keep the clue readable, but remove its consumed button. The server
    // decides whether a second independent trail still needs the location.
    mark.hidden=true;void refreshDiscoveryMarks(wrap);
   }
  }catch(e){if(valid()){status.className='small alert';status.textContent='Could not inspect this mark. '+(e?.name==='TimeoutError'||e?.name==='AbortError'?'Request timed out.':safeMsg(e).replace(/[.!?]+$/,''))+'. Try again.';mark.disabled=false;}}
 },'small-button archive-inspect-mark');
 mark.hidden=true;mark.disabled=true;mark.setAttribute('aria-label','Inspect the archive mark');mark.title='Inspect the archive mark';
 wrap.append(mark,status);root.append(wrap);
}
function lakeCovenantBanner(){
 const banner=el('div','lake-covenant-banner'),seals=el('div','lake-covenant-seals'),copy=el('div','lake-covenant-copy');
 seals.setAttribute('aria-hidden','true');
 for(const seal of ['knowledge','emotion','willpower']){const gem=el('span','lake-covenant-seal');gem.dataset.seal=seal;seals.append(gem);}
 copy.append(el('small','',spiritUI.label('banner.legacy.name','Covenant of the Lakes')),el('strong','',spiritUI.label('title.keeper.name','Keeper of the Three Lakes')));
 banner.append(seals,copy);return banner;
}
function renderVictorAppearance(root){
 if(!victorAllowed()||!victorUI)return;
 const scope=currentScope(),p=card('The Victor’s Sorrow','Equip your permanently owned sets or mix their crest, banner and title. Themes are available in the Earned section of Colour themes. Victor banners appear when your profile banner is set to Equipped appearance.');
 const content=el('div','victor-permanent-wardrobe'),feedback=el('p','small muted');feedback.setAttribute('role','status');p.panel.append(content,feedback);root.append(p.panel);
 let saving=false;
 const current=()=>scope===currentScope()&&victorAllowed();
 const valid=()=>p.panel.isConnected&&current();
 function draw(){
  if(!current())return;content.replaceChildren();const a=verifiedVictor,eq=a.equipped||{};
  const collection=el('div','victor-permanent-sets');content.append(collection);
  for(const key of a.owned){
   const r=victorUI.REWARDS[key];if(!r)continue;
   const tile=el('article','victor-permanent-set'),banner=victorUI.bannerNode(key),crest=victorUI.crestNode(key,{large:true});
   const equipped=eq.crest===key&&eq.banner===key&&eq.title===key&&(key==='mastery'||s.theme==='victor-theme-'+key);
   const b=btn(equipped?'Equipped':'Equip full set',()=>void save({victorEquipSet:key}),'small-button');b.disabled=equipped;
   tile.append(banner,append(el('div','victor-admin-identity'),crest,append(el('div','victor-admin-copy'),el('strong','',r.theme||r.title),el('span','muted',r.name),el('small','muted',r.relic))),b);collection.append(tile);
  }
  const custom=el('div','victor-permanent-selects');
  for(const field of ['crest','banner','title']){
   const label=el('label','filter-field',field[0].toUpperCase()+field.slice(1)),select=el('select');select.append(new Option('None',''));for(const key of a.owned){const r=victorUI.REWARDS[key];if(r)select.append(new Option(r[field],key));}
   select.value=eq[field]||'';select.addEventListener('change',()=>void save({victorAppearance:{crest:eq.crest||null,banner:eq.banner||null,title:eq.title||null,[field]:select.value||null}}));label.append(select);custom.append(label);
  }
  content.append(el('h4','','Mix your cosmetics'),custom);
 }
 async function save(patch){
  if(!valid()||saving)return;saving=true;feedback.textContent='Saving appearance…';for(const b of content.querySelectorAll('button,select'))b.disabled=true;
  try{clearVictorAdminPreview();await victorWait(persistPreference(patch),'Appearance save could not be confirmed. Try again.');const prefs=await victorWait(fetchPreferences());if(!valid())return;if(!prefs)throw Error('Appearance could not be verified. Try again.');if(patch.victorEquipSet&&patch.victorEquipSet!=='mastery'){setTheme(prefs.theme||'snowfall',false);}renderedViews.clear();readCache.clear();draw();feedback.textContent='Appearance saved to your account.';}
  catch(e){if(valid()){draw();feedback.textContent=safeMsg(e);}}
  finally{saving=false;}
 }
 draw();
}
function renderSpiritAppearance(root,{scope=currentScope(),anchors=null}={}){
 const p=card('Covenant appearance','Equip each earned reward independently. Your theme is personal; equipped cosmetics are visible in your participating leagues.');
 const controls=el('div','spirit-reward-grid'),feedback=el('p','small muted');feedback.setAttribute('role','status');p.panel.append(controls,feedback);root.append(p.panel);let saving=false;
 const valid=()=>p.panel.isConnected&&scope===currentScope()&&discoveryAllowed();
 function render(prefs){
  if(!valid())return;const a=prefs?.spirit;controls.replaceChildren();if(!a){feedback.textContent='No verified covenant rewards yet.';return;}
  const preview=spiritUI.banner(activeAssignment()?.franchiseName||'Covenant of Spirit',{...a,banner:true},{anchors});if(a.unlocked&&preview)controls.append(preview);
  const row=(name,description,button)=>{const copy=append(el('div'),el('strong','',name),el('p','small muted',description));controls.append(append(el('div','spirit-reward-row'),copy,button));};
  const select=el('select');select.setAttribute('aria-label','Equipped covenant title');select.append(new Option('No title',''));for(const id of a.titles||[]){if(Object.hasOwn(spiritUI.TITLES,id))select.append(new Option(spiritUI.TITLES[id],id));}select.value=a.title||'';
  select.addEventListener('change',()=>void save({spiritTitle:select.value||null}));row('Title','One equipped title at a time.',select);
  if(a.unlocked){
   row(spiritUI.label('crest.spirit.name','Spirit Crest'),spiritUI.label('crest.spirit.description','Visible beside your coach identity.'),btn(a.crest?'Unequip':'Equip',()=>void save({spiritCrest:!a.crest}),'small-button'));
   row(spiritUI.label('banner.covenant.name','Covenant banner'),spiritUI.label('banner.covenant.description','Visible on your profile.'),btn(a.banner?'Unequip':'Equip',()=>void save({spiritBanner:!a.banner}),'small-button'));
   row(spiritUI.label('collection.guardian.name','Guardian profile collection'),spiritUI.label('collection.guardian.description','Three exclusive lake banners and the Guardian frame for your public coach profile.'),btn('Customize profile',()=>{if(valid())setView('social');},'small-button'));
   if(!a.adminGranted)row('Personal companions','Share the three frozen companion names on your public banner.',btn(a.shareAnchors?'Hide':'Share',()=>void save({spiritShareAnchors:!a.shareAnchors}),'small-button'));
   if(a.firstVictor)controls.append(el('p','spirit-first-victor-note',spiritUI.label('title.first-victor.name','First Victor of the Covenant')+' · All three Guardian editions are yours. Equip or switch themes whenever you like.'));
   if(a.themeChoiceRequired){
    const choices=el('div','spirit-theme-choices');controls.append(el('h3','','Choose your Covenant theme'),el('p','small muted','Preview and compare all three editions. Permanently unlock only one when you are ready. You can still use ordinary themes.'),choices);
    for(const t of spiritUI.PALETTES){const tile=el('article','spirit-theme-choice'),sample=spiritUI.themeSample(t);const actions=el('div','spirit-theme-choice-actions');actions.append(btn('Preview',()=>spiritUI.previewTheme(t,{onChoose:id=>{if(valid())void save({spiritThemeChoice:id});}}),'small-button'));tile.append(sample,el('strong','',t.name),el('p','small muted',t.description),actions);choices.append(tile);}
   }else for(const t of spiritUI.PALETTES.filter(t=>(a.allowedThemes||(a.unlocked?[spiritThemeId]:[])).includes(t.id)))row(t.name,t.description,btn(s.theme===t.id?'Use standard theme':'Equip theme',()=>void save({theme:s.theme===t.id?'snowfall':t.id}),'small-button'));
  }
 }
 async function save(patch){if(!valid()||saving)return;saving=true;feedback.textContent='Saving…';for(const c of controls.querySelectorAll('button,select'))c.disabled=true;
  try{await persistPreference(patch,s.leagueId);const prefs=await fetchPreferences(s.leagueId);if(!valid()||!prefs)return;if(patch.theme||patch.spiritThemeChoice)setTheme(prefs.theme||'snowfall',false);renderedViews.clear();readCache.clear();render(prefs);feedback.textContent='Appearance saved.';}
  catch(e){if(valid()){feedback.textContent=safeMsg(e);for(const c of controls.querySelectorAll('button,select'))c.disabled=false;}}
  finally{saving=false;}
 }
 void fetchPreferences(s.leagueId).then(render).catch(e=>{if(valid())feedback.textContent=safeMsg(e);});
}
function renderDiscoveries(root){
 if(activeSpiritPractice()){
  const cabinet=el('section','panel');cabinet.append(el('h3','','Rehearsal museum'));
  for(const [label,slot,needed] of [['The Hidden Layer','museum-layer',0],['Seal of Acuity','museum-acuity',4],['Seal of Verity','museum-verity',8]]){if(activeSpiritPractice().state.stage<needed)continue;const item=el('article','archive-artifact');item.dataset.covenantAnchor=slot;item.append(el('h4','',label),el('p','small muted','Simulated artifact'));cabinet.append(item);}root.append(cabinet);appendDiscoveryMark(root,'museum');return;
 }
 if(!discoveryAllowed()){childrenEmpty(root,'Account preview','Discoveries belong to your real account.');return;}
 const scope=currentScope(),valid=()=>root.isConnected&&currentScope()===scope&&discoveryAllowed();
 appendDiscoveryMark(root,'museum');
 const p=card('Discoveries','Follow traces across Lamina. Everything you recover is preserved in your personal museum.');
 const status=el('p','small muted','Opening the archive…');status.setAttribute('role','status');
 const content=el('div','archive-content'),refresh=btn('Refresh collection',()=>void load(),'small-button');
 p.panel.classList.add('archive-panel');p.panel.append(append(el('div','archive-collection-toolbar'),status,refresh),content);root.append(p.panel);let busy=false;
 function challenge(title,hint,id,endsAt,originStage=null){
  const c=card(title,hint),input=el('input'),form=el('form','archive-answer'),message=el('p','small muted');
  c.panel.classList.add('archive-trail');
  input.type='text';input.placeholder='Your answer';input.maxLength=80;input.autocomplete='off';input.setAttribute('aria-label','Answer for '+title);
  message.setAttribute('role','status');
  const submit=btn('Try answer',()=>{},'primary-action');submit.type='submit';form.append(input,submit);
  if(endsAt)c.panel.append(el('p','small muted','Closes '+new Date(endsAt).toLocaleString()));
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(submit.disabled||busy||!valid()||!input.value.trim())return;
   busy=true;submit.disabled=true;refresh.disabled=true;message.textContent='Checking…';
   try{const x=await discoveryRequest(discoveryPath,originStage===null?{action:'solve',id,answer:input.value}:{action:id==='covenant-of-spirit-v2'?'spirit-answer':'origin-answer',stage:originStage,answer:input.value});
    if(valid()&&x.saved){renderedViews.clear();status.textContent=x.completed===false?'Cipher fragment verified.':'Discovery recorded.';await load(true);if(id==='covenant-of-spirit-v2'&&x.completed===true&&!x.alreadyOwned&&valid())spiritUI.reveal({onClose:()=>{if(valid())void checkAchievementCelebrations(true);}});else if(x.completed!==false)void checkAchievementCelebrations(true);}
   }catch(e){if(valid())message.textContent=safeMsg(e);}
   finally{busy=false;submit.disabled=false;refresh.disabled=false;}
  });c.panel.append(form,message);return c.panel;
 }
 function paint(data){
  content.replaceChildren();
  if(!data.ready){status.textContent='The archive is not open yet.';return;}
  status.textContent=data.collection.length?data.collection.length+' '+(data.collection.length===1?'discovery':'discoveries')+' recorded':'Nothing has been recorded yet.';
  const trails=el('div','archive-trails'),events=el('div','archive-trails');
  function trace(title,hint,target=trails){const c=card(title);c.panel.classList.add('archive-trail');c.panel.append(el('p','',hint));target.append(c.panel);}
  if(data.trail?.stage===1)trace('A fragment',data.trail.hint);
  if(data.trail?.stage===2)trails.append(challenge('The final fragment',data.trail.hint,'layer'));
  if(data.event)events.append(challenge('An unfamiliar disturbance',data.event.hint,'anomaly',data.event.endsAt));
  if(data.extensionUnavailable)trails.append(el('p','alert','The next archive trail is temporarily unavailable. Your existing discoveries are safe. Contact a site administrator.'));
  if(data.lostTrail){
   if(data.lostTrail.stage===3)trails.append(challenge('The restored impressions',data.lostTrail.hint,'lost-page'));
   else trace('An erased reference',data.lostTrail.hint);
  }
  if(data.visitorEvent){
   if(data.visitorEvent.stage===2)events.append(challenge('The visitor’s message',data.visitorEvent.hint,'visitor',data.visitorEvent.endsAt));
   else trace('A visitor’s trace',data.visitorEvent.hint,events);
  }
  if(data.spirit?.available&&!data.spirit.started&&!data.originCipher){
   const c=card('A resonance beneath the lakes','The two restored traces and the full spectrum of battle honours have opened a path. Three accounts await reconstruction. Recover the records, connect their evidence, and preserve the original impressions.');
   const begin=btn('Begin the covenant',async()=>{if(busy||!valid())return;busy=true;begin.disabled=true;try{await discoveryRequest(discoveryPath,{action:'spirit-start'});if(valid()){await load(true);void refreshDiscoveryMarks();}}catch(e){if(valid())status.textContent=safeMsg(e);}finally{busy=false;begin.disabled=false;}},'primary-action');
   c.panel.append(begin);trails.append(c.panel);
  }
  if(data.spirit?.started&&!data.spirit.completed){
   const q=data.spirit;
   if(!q.found)trails.append(spiritUI.storyClue(q));
   else trails.append(spiritUI.puzzlePanel(q,{valid,submit:answer=>discoveryRequest(discoveryPath,{action:'spirit-answer',stage:q.stage,answer}),onSolved:async x=>{
    if(!valid()||!x.saved)return;renderedViews.clear();await load(true);if(x.completed&&!x.alreadyOwned&&valid())spiritUI.reveal({onClose:()=>{if(valid())void checkAchievementCelebrations(true);}});else void refreshDiscoveryMarks();
   }}));
  }
  if(data.originCipher&&(!data.spirit?.started||data.spirit.completed)){
   const o=data.originCipher;
   trails.append(challenge('Trial of the Lake Guardians · '+(o.stage+1)+' / '+o.total+': '+o.title,o.hint,'origin-cipher',null,o.stage));
  }
  if(trails.childElementCount)content.append(append(el('section','archive-section'),el('h3','','Current trace'),trails));
  if(events.childElementCount)content.append(append(el('section','archive-section'),el('h3','','Time-limited traces'),events));
  const museum=append(el('section','archive-section'),el('h3','','Museum'));
  const honours=el('div','museum-honours');museum.append(honours);
  if(typeof preferenceService!=='undefined'&&preferenceService.loadSocial)void preferenceService.loadSocial(s.leagueId).then(group=>{if(!valid()||!honours.isConnected)return;const mine=group?.profiles?.find(p=>p.own);if(mine)honours.replaceChildren(spiritUI.profileTrophies(mine));}).catch(()=>{});

  if(!data.collection.length){
   const empty=el('div','archive-empty'),mark=el('div','archive-artifact-mark');mark.dataset.mark='layers';mark.setAttribute('aria-hidden','true');
   empty.append(mark,append(el('div'),el('strong','','An empty collection'),el('p','muted','Your museum is waiting for its first artifact.')));museum.append(empty);
  }
  for(const [kind,label] of [['artifact','Archive artifacts'],['spirit seal','Lake seals'],['event artifact','Secret event artifacts']]){
   const rewards=data.collection.filter(r=>r.kind===kind);
   if(!rewards.length)continue;
   const grid=el('div','archive-grid');museum.append(el('h4','archive-group-label',label),grid);
   for(const reward of rewards){
    const tile=el('article','archive-artifact'),mark=el('div','archive-artifact-mark'),copy=el('div','archive-artifact-copy');
    mark.dataset.mark=['layers','anomaly','page','visitor','origin'].includes(reward.mark)?reward.mark:'anomaly';mark.setAttribute('aria-hidden','true');
    if(['spirit','acuity','verity','valor'].includes(reward.mark)){mark.className='spirit-museum-mark';if(reward.mark==='spirit')mark.append(spiritUI.crest(true));else{const img=el('img','spirit-seal');img.alt='';img.src='/assets/cosmetics/covenant/v2/'+reward.mark+'.webp';img.loading='lazy';mark.append(img);}}
    copy.append(el('h4','',spiritUI.artifactName(reward)),el('p','',spiritUI.artifactDescription(reward)),el('small','muted','Discovered '+new Date(reward.claimedAt).toLocaleDateString()));
    const anchor={layer:'museum-layer','spirit-acuity':'museum-acuity','spirit-verity':'museum-verity'}[reward.id];if(anchor)copy.dataset.covenantAnchor=anchor;
    tile.append(mark,copy);grid.append(tile);
   }
  }
  if(data.collection.some(r=>r.id==='origin-cipher')){
   const reward=card('Your covenant','An exclusive title and banner. Equip it to display on My Team and on your franchise’s roster in leagues where you participate.');
   const action=btn('Checking reward…',()=>void change(),'primary-action'),feedback=el('p','small muted');
   action.disabled=true;feedback.setAttribute('role','status');
   let equipped=false;
   const rewardValid=()=>valid()&&reward.panel.isConnected;
   function sync(p){if(!rewardValid())return;if(!p?.lakeGuardianUnlocked)throw Error('Reward ownership could not be verified');equipped=p.lakeGuardian===true;action.textContent=equipped?'Unequip title and banner':'Equip title and banner';action.disabled=false;}
   async function change(){
    if(action.disabled||!rewardValid())return;
    action.disabled=true;feedback.textContent='Saving…';
    try{await persistPreference({lakeGuardian:!equipped},s.leagueId);if(!rewardValid())return;const p=await fetchPreferences(s.leagueId);sync(p);readCache.clear();renderedViews.clear();feedback.textContent=equipped?'Title and banner equipped.':'Title and banner unequipped.';}
    catch(e){if(rewardValid()){feedback.textContent=safeMsg(e);action.disabled=false;}}
   }
   reward.panel.append(lakeCovenantBanner(),action,feedback);museum.append(reward.panel);
   void fetchPreferences(s.leagueId).then(sync).catch(e=>{if(rewardValid())feedback.textContent=safeMsg(e);});
  }
  if(data.collection.some(r=>['spirit-acuity','spirit-verity','spirit-valor','covenant-of-spirit-v2'].includes(r.id)))renderSpiritAppearance(museum,{scope,anchors:data.spirit?.anchors||null});
  // This hidden entrance is returned only for genuine champions or Covenant victors.
  if(!s.userPreview)void fetch('/api/pilot/victors-sorrow?access=1',{credentials:'same-origin',cache:'no-store'}).then(async r=>{
   if(!r.ok||!(await r.json()).eligible||!valid()||!museum.isConnected)return;
   const quest=card('The Victor’s Sorrow','Beyond the crown, a forgotten door awaits.');const link=el('a','primary-action','Enter the hidden journey');link.href='/quest/victors-sorrow';quest.panel.append(link);museum.append(quest.panel);
  }).catch(()=>{});
  content.append(museum);
 }
 async function load(internal=false){
  if((busy&&!internal)||!valid())return;
  refresh.disabled=true;
  try{const data=await discoveryRequest(discoveryPath);if(valid())paint(data);}
  catch(e){if(valid())status.textContent=safeMsg(e);}
  finally{refresh.disabled=false;}
 }
 root.addEventListener('lamina-discovery-reopen',()=>{if(valid())void load();});
 queueMicrotask(()=>{if(valid())void load();});
}
function showDiscoveryEventPreview(event){
 if(!canSiteAdmin()||!event.preview?.steps?.length)return;
 const dialog=el('dialog','stat-dialog archive-event-preview'),body=el('div','stat-dialog-body'),head=el('div','stat-dialog-head');
 dialog.setAttribute('aria-label',event.title+' preview');head.append(el('h2','',event.title+' preview'),btn('Close',()=>dialog.close(),'small-button'));dialog.append(head,body);document.body.append(dialog);
 const steps=event.preview.steps,reward=event.preview.reward;let index=0;
 function paint(){
  if(!canSiteAdmin()){dialog.close();return;}
  body.replaceChildren(el('p','small muted','Private preview only. No event, achievement or artifact will be recorded.'));
  if(index<steps.length){
   const step=steps[index],trace=card(step.title,step.hint);trace.panel.classList.add('archive-trail');
   body.append(el('p','archive-preview-location',step.location),trace.panel);
   if(step.challenge){const answer=el('input');answer.type='text';answer.placeholder='Your answer';answer.setAttribute('aria-label','Example answer field');answer.disabled=true;trace.panel.append(answer,el('p','small muted','The real event checks the answer on the server.'));}
  }else if(reward){
   const tile=el('article','archive-artifact'),mark=el('div','archive-artifact-mark'),copy=el('div','archive-artifact-copy');mark.dataset.mark=reward.mark;mark.setAttribute('aria-hidden','true');
   copy.append(el('h4','',window.LaminaSpiritUI?.artifactName?.(reward)??reward.name),el('p','',window.LaminaSpiritUI?.artifactDescription?.(reward)??reward.description),el('small','muted','Reward preview'));tile.append(mark,copy);body.append(tile);
  }
  const controls=el('div','archive-event-actions'),back=btn('Previous',()=>{index--;paint();},'small-button');back.disabled=index===0;
  const next=btn(index===steps.length?'Done':index===steps.length-1?'Preview reward':'Next clue',()=>{if(index===steps.length)dialog.close();else{index++;paint();}},'primary-action');controls.append(back,next);body.append(controls);
 }
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});paint();dialog.showModal();
}
function renderDiscoveryEventAdmin(root){
 if(!canSiteAdmin())return;
 const p=card('Secret events','Open time-limited discoveries for all Lamina accounts. Events are not announced, and earned artifacts remain permanently owned.');
 const status=el('p','small muted','Checking event state…');status.setAttribute('role','status');
 const scope=currentScope(),valid=()=>canSiteAdmin()&&p.panel.isConnected&&currentScope()===scope&&s.view==='site-admin';
 const events=el('div','archive-event-grid'),health=el('div'),reload=btn('Refresh',()=>void load(),'small-button');
 p.panel.classList.add('archive-panel');
 let data=null,busy=false;
 function paint(){
  reload.disabled=busy;events.replaceChildren();health.replaceChildren();
  if(!data?.ready){status.textContent='Discovery migration is not installed.';return;}
  status.textContent=data.extendedReady?'Archive and extended trails are available to signed-in accounts.':'The extended archive migration is not installed. The Anomaly remains available.';
  if(data.otherAccountProgress){
   const progress=data.otherAccountProgress,summary=card('Other accounts’ discoveries','Excludes your own account. Counts are persisted, not estimated. Claims are lifetime totals.');
   const line=(name,value)=>summary.panel.append(append(el('div'),el('strong','small',name),el('p','small muted',value)));
   const trail=(name,value)=>{if(value)line(name,value.started+' started · '+value.ready+' reached answer · '+value.claimed+' collected');};
   trail('The Hidden Layer',progress.layer);
   trail('The Lost Page',progress.lostPage);
   trail('Covenant of the Lakes',progress.originCipher);
   if(progress.spirit)line('Covenant of Spirit',progress.spirit.started+' started · '+progress.spirit.claimed+' collected');
   if(progress.anomaly)line('The Anomaly',progress.anomaly.attempted+' attempted · '+progress.anomaly.claimed+' collected');
   if(progress.visitor){trail('The Visitor',progress.visitor);summary.panel.append(el('p','small muted','Visitor progress is for its current event generation; collected is lifetime.'));}
   health.append(summary.panel);
  }
  const list=data.events||[{id:'anomaly',title:'The Anomaly',hours:72,...data.event}];
  for(const event of list){
   const item=card(event.title,event.hours+'-hour discovery window');item.panel.classList.add('archive-event');item.panel.dataset.active=String(!!event.active);
   const launch=btn('Launch secret event',()=>void change(event,'launch'),'primary-action');
   const stop=btn('Close event',()=>void change(event,'stop'));
   launch.disabled=busy||event.active;stop.disabled=busy||!event.active;
   const state=el('p','archive-event-state',event.active?'Active until '+new Date(event.endsAt).toLocaleString():'Inactive');
   const preview=btn('Preview event',()=>{if(valid())showDiscoveryEventPreview(event);},'small-button');preview.disabled=!event.preview?.steps?.length;
   item.panel.append(state,append(el('div','archive-event-actions'),preview,launch,stop));
   events.append(item.panel);
  }
 }
 async function load(){try{const x=await discoveryRequest(discoveryAdminPath);if(valid()){data=x;paint();}}catch(e){if(valid())status.textContent=safeMsg(e);}}
 async function change(event,action){
  if(busy||!valid()||!data?.ready)return;
  if(!confirm(action==='launch'?'Launch '+event.title+' for '+event.hours+' hours? All eligible accounts can discover the artifact while the event is active.':'Close '+event.title+' now? Existing artifact ownership will be preserved.'))return;
  busy=true;paint();let error='';
  try{await discoveryRequest(discoveryAdminPath,{action,eventId:event.id,generation:event.generation,confirm:true});}
  catch(e){error=safeMsg(e);}
  finally{busy=false;if(valid()){await load();if(error)status.textContent=error;}}
 }
 p.panel.append(status,health,events,reload);root.append(p.panel);queueMicrotask(()=>{if(valid())void load();});
}

function renderHome(root,data){
 const my=data['my-team'],active=activeAssignment(),ladder=data.ladder;
 const teams=window.LaminaSeasonHub.visibleRosters(data.rosters?.teams),byName=new Map(teams.map(t=>[t.franchiseName,t]));
 const verified=ladder&&!ladder.partialReplayIndex?ladder.matchResults||[]:[];
 const week=window.LaminaSeasonHub.currentRound(data.season?.rounds,verified);
 const weekLabel=week.week==null?'Season schedule':/^week\b/i.test(week.week)?week.week:'Week '+week.week;
 const featured=name=>byName.get(name)?.signaturePokemon||byName.get(name)?.pokemon?.slice().sort((a,b)=>(b.points??-1)-(a.points??-1))[0]?.name;
 const crest=name=>{const mon=featured(name);return mon?icon('taken',mon):el('span','hub-initial',String(name||'?').slice(0,1));};
 const score=m=>m.result?m.result.homeScore+' : '+m.result.awayScore:'VS';
 const own=active&&my?.season?.myParticipationStatus!=='sitting_out'?week.matches.find(m=>[m.home,m.away].includes(active.franchiseName)):null;
 const header=el('section','league-hub-head'),copy=el('div','hub-heading');
 copy.append(el('span','eyebrow',seasonText()),el('h2','',s.leagueName||'League'),el('p','',teams.length+' active franchises'+(week.week==null?'':' · '+weekLabel)));
 const status=el('div','hub-progress');status.dataset.covenantAnchor='home-progress';status.append(el('strong','',week.allComplete?'Schedule complete':weekLabel),el('span','',ladder&&!ladder.partialReplayIndex?week.complete+' / '+week.total+' results verified':'Results not yet verified'));
 const progress=el('progress');progress.max=week.total||1;progress.value=week.complete;progress.setAttribute('aria-label','Verified results in round');status.append(progress);
 header.append(copy,status);root.append(header);
 if(active){const personal=el('div','hub-personal');window.LaminaChampionships?.frame(personal,spiritById(active.franchiseId)?.championships);personal.append(spiritUI.appendMark(el('div','',active.franchiseName),spiritById(active.franchiseId)),el('span','muted',my?.season?.myParticipationStatus==='sitting_out'?'Sitting out this season':own?'Your '+weekLabel.toLowerCase()+' match is '+(own.result?'recorded':'awaiting a result'):'No personal fixture in this round'),btn('My Team',()=>setView('my-team')));root.append(personal);}
 const main=el('div','hub-summary-grid'),roundCard=card('Your match',weekLabel);
 const games=el('div','hub-match-list');
 for(const m of own?[own]:[]){const row=el('div','hub-match'+(m===own?' hub-own-match':'')),home=el('div','hub-team'),away=el('div','hub-team hub-away');
 home.append(crest(m.home),spiritUI.appendMark(el('strong','',m.home),byName.get(m.home)?.spirit));away.append(spiritUI.appendMark(el('strong','',m.away),byName.get(m.away)?.spirit),crest(m.away));
 const middle=el('div','hub-score');middle.append(el('strong','',score(m)),el('small','muted',m.result?'Final':'Pending'));row.append(home,middle,away);games.append(row);}
 if(!own)games.append(el('p','muted','No personal fixture in this round.'));
 roundCard.panel.append(games);if(own&&active){const opponent=byName.get(own.home===active.franchiseName?own.away:own.home),opponentId=opponent?.franchise?.franchiseId;if(opponentId)roundCard.panel.append(btn('Prepare matchup',()=>{uiState('prep').fixtureTarget={seasonId:data.rosters?.season?.id,opponentId,week:week.week};setView('prep');},'primary-action'));}roundCard.panel.append(btn('Full fixture →',()=>{uiState('season').manualWeek=false;uiState('season').tab='fixtures';setView('season');}));
 const standing=card('Standings','Verified league results');standing.panel.dataset.covenantAnchor='home-standings';
 const groups=ladder?.groups||[];
 for(const g of groups){const list=el('div','hub-standings');if(groups.length>1)list.append(el('h4','muted',g.name));for(const t of (g.standings||[]).slice(0,4)){const row=el('div','hub-standing-row');row.append(el('span','hub-rank',t.games>0?String(t.rank):'–'),crest(t.team),spiritUI.appendMark(el('strong','',t.team),byName.get(t.team)?.spirit),el('span','hub-record',t.games>0?t.wins+'–'+t.losses:'No games'));list.append(row);}standing.panel.append(list);}
 if(!groups.length)standing.panel.append(el('p','muted','Standings unavailable.'));
 standing.panel.append(btn('Full ladder →',()=>setView('ladder')));
 const movements=card('Recent movements');movements.panel.dataset.covenantAnchor='home-movements';
 for(const t of (data.trades?.trades||[]).slice(0,4)){const row=el('div','hub-movement'),label=el('div');label.append(el('strong','',t.franchises.map(f=>f.franchise).join(' · ')),el('small','muted',t.kind==='free_agency'?'Free Agency':'Trade'));const sprites=el('div','hub-movement-sprites');for(const n of t.franchises.flatMap(f=>f.received||[]).slice(0,5))sprites.append(icon('taken',n));row.append(label,sprites);movements.panel.append(row);}
 if(!data.trades?.trades?.length)movements.panel.append(el('p','muted',data.trades?'No recorded movements.':'Movement history unavailable.'));
 movements.panel.append(btn('All movements →',()=>setView('trades')));
 main.append(roundCard.panel,standing.panel,movements.panel);root.append(main);
 if(data.unavailable?.length)root.append(el('p','small muted','Some league data is unavailable. Refresh to retry.'));
 appendDiscoveryMark(root,'home');
}
function smallLine(left,right){
 const r=el('div','team-line');append(r,el('strong','',left),el('span','count',right));return r;
}
function matchup(match,caption){
 const wrap=el('div','match-grid');
 append(wrap,el('div','', ''));wrap.lastChild.append(el('span','match-crest','◇'),el('strong','',match?.home||'TBA'));
 wrap.append(el('span','versus','VS'));
 const a=el('div');append(a,el('span','match-crest','◆'),el('strong','',match?.away||'TBA'));wrap.append(a);
 wrap.append(el('span','week',caption));return wrap;
}
function pageTabs(root,items,initial,paint,{navigation=null}={}){
 const tabs=el('div','section-tabs'),body=el('div','section-body'),panels=new Map();let custom=null;
 const select=key=>{
   if(!items.some(x=>x[0]===key))return;
   if(panels.has(key)&&!panels.get(key).hidden){transitions.cancel();rememberTab(key);updateLocation();if(root.isConnected)void refreshDiscoveryMarks();return;}
   const scope=currentScope(),id=s.renderId;
   const update=()=>{
     let panel=panels.get(key);const existed=!!panel;
     if(!panel){panel=el('div','section-pane');paint(panel,key);panels.set(key,panel);body.append(panel);}
     rememberTab(key);updateLocation();
     if(custom)custom.sync(key);else for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.section===key));
     for(const [k,p] of panels)p.hidden=k!==key;
     if(existed&&key==='discoveries')panel.dispatchEvent(new Event('lamina-discovery-reopen'));
     if(existed&&key==='achievements')panel.dispatchEvent(new Event('lamina-achievements-reopen'));
     if(existed&&key==='career')panel.dispatchEvent(new Event('lamina-career-reopen'));
     if(existed&&key==='achievement-analytics')panel.dispatchEvent(new Event('lamina-achievement-analytics-reopen'));
     if(existed&&key==='release-spotlight')panel.dispatchEvent(new Event('lamina-spirit-admin-reopen'));
     if(root.isConnected)void refreshDiscoveryMarks();
   };
   if(!root.isConnected||!panels.size){update();return;}
   void transitions.swap(update,{valid:()=>root.isConnected&&currentScope()===scope&&id===s.renderId,target:()=>panels.get(key)}).catch(e=>note(safeMsg(e),true));
 };
 if(navigation){custom=navigation(select);const shell=el('div','sah-shell');shell.append(custom.nav,body);root.append(shell);}
 else{for(const [key,label] of items){const b=btn(label,()=>select(key),'section-tab');b.dataset.section=key;tabs.append(b);}root.append(tabs,body);}
 select(items.some(x=>x[0]===initial)?initial:items[0][0]);
}
function renderCoachAchievements(root,data){
 const league=s.leagueId,scope=currentScope();
 const valid=()=>root.isConnected&&currentScope()===scope;
 const options=data?.preview?{}:{
  loadShowcase:async()=>{const p=await fetchPreferences(league);if(!valid()||!p)throw Error('Preference scope changed');return p.achievementShowcase??null;},
  saveShowcase:async ids=>{if(!valid())throw Error('Preference scope changed');const saved=await persistPreference({achievementShowcase:ids},league);if(valid()){readCache.clear();renderedViews.clear();}return saved;}
 };
 let current=data,loading=false;
 window.LaminaAchievementGallery.render(root,current,options);
 async function refresh(){
  if(loading||current?.preview||!valid()||!discoveryAllowed())return;
  loading=true;
  try{
   const fresh=await discoveryRequest('/api/pilot/achievements/'+encodeURIComponent(league));
   if(!valid()||fresh?.league?.leagueId!==league||fresh.readOnly!==true)return;
   if(JSON.stringify(fresh)!==JSON.stringify(current)){current=fresh;root.replaceChildren();window.LaminaAchievementGallery.render(root,current,options);}
  }catch{/* Retain the last verified collection when refresh fails. */}
  finally{loading=false;}
 }
 root.addEventListener('lamina-achievements-reopen',()=>void refresh());
 queueMicrotask(()=>{if(valid())void refresh();});
}
// Layout-only simulation; real account and server permissions are unchanged.
function myTeamPreviewData(data,mode,teamId){
 const catalog=data.achievements?{...data.achievements,definitions:(data.achievements.definitions||[]).filter(r=>!r.secret),awards:[],complete:false,preview:true}:null;
 if(mode==='spectator')return {...data,activeFranchise:null,season:data.season?{...data.season,myParticipationStatus:'not_recorded'}:null,rosterStatus:'no_active_franchise',roster:[],rosterPoints:0,preferences:null,performance:null,mvp:null,achievements:catalog,layoutPreview:true};
 if(mode!=='coach')return data;
 const t=(data.previewRosters?.teams||[]).find(t=>t.franchise?.participation==='participating'&&t.franchise?.franchiseId===teamId);
 if(!t)return null;
 return {...data,activeFranchise:{franchiseId:t.franchise.franchiseId,franchiseName:t.franchiseName},season:{...data.season,myParticipationStatus:'participating'},rosterStatus:t.pokemon?.length?'available':'empty',roster:t.pokemon||[],rosterPoints:t.knownPoints||0,preferences:{canEditSignature:true,signaturePokemon:t.signaturePokemon||null},mvp:null,achievements:catalog,layoutPreview:true};
}
function renderTeamPage(root,data){
 const state=uiState('my-team'),allowed=actualSiteAdmin(),mode=allowed&&['spectator','coach'].includes(state.layoutPreview)?state.layoutPreview:'actual';
 const teams=allowed?(data.previewRosters?.teams||[]).filter(t=>t.franchise?.participation==='participating'&&t.franchise?.franchiseId):[];
 const teamId=teams.some(t=>t.franchise.franchiseId===state.layoutTeamId)?state.layoutTeamId:teams[0]?.franchise.franchiseId;
 const shown=myTeamPreviewData(data,mode,teamId);
 const pageHeading=heading('My Team',shown?.layoutPreview?shown?.activeFranchise?.franchiseName||seasonText():null);pageHeading.classList.add('profile-page-heading');root.append(pageHeading);
 if(!shown?.layoutPreview&&!s.userPreview&&shown?.publicProfile){
  const hero=spiritUI.profileHero(shown.publicProfile,{legacyBanner:lakeCovenantBanner});hero.classList.add('my-team-profile-hero');root.append(hero);
  const edit=btn('Customize in Social',()=>setView('social'),'small-button');edit.classList.add('my-team-profile-edit');root.append(edit);
 }
 if(!shown?.layoutPreview&&victorPreviewActive()){const preview=victorAdminProfile();if(preview)root.append(preview);}
 if(allowed){
  const p=card('My Team preview','Super admin only. Inspect the layout without changing your real membership or franchise assignment.');p.panel.classList.add('my-team-layout-preview');
  const controls=el('div','toolbar'),select=el('select');select.setAttribute('aria-label','My Team preview mode');
  for(const [value,label] of [['actual','Actual account'],['spectator','Spectator view'],['coach','Participating coach view']])select.append(new Option(label,value));
  select.value=mode;
  const redraw=()=>{transitions.cancel();renderedViews.clear();root.replaceChildren();renderTeamPage(root,data);};
  select.addEventListener('change',()=>{if(!actualSiteAdmin())return;state.layoutPreview=select.value;redraw();});controls.append(select);
  if(mode==='coach'){
   const pick=el('select');pick.setAttribute('aria-label','Preview participating franchise');
   for(const t of teams)pick.append(new Option(t.franchiseName,t.franchise.franchiseId));
   pick.value=teamId||'';pick.disabled=!teams.length;
   pick.addEventListener('change',()=>{if(!actualSiteAdmin())return;state.layoutTeamId=pick.value;redraw();});controls.append(pick);
  }
  if(mode!=='actual')controls.append(btn('Return to actual account',()=>{state.layoutPreview='actual';redraw();}));
  p.panel.append(controls);
  if(mode!=='actual')p.panel.append(el('p','muted small','Layout preview only. Published roster and statistics may be shown. Private account data and actions are not simulated.'));
  root.append(p.panel);
 }
 if(!shown){childrenEmpty(root,'No participating franchise available','Publish a participating roster to preview a coach layout.');return;}
 const achievementsVisible=shown.achievements?.published===true||canSiteAdmin();
 pageTabs(root,[['overview','Roster'],...(achievementsVisible?[['achievements','Achievements']]:[]),...(!shown.layoutPreview?[['career','Career']]:[]),...(!shown.layoutPreview&&discoveryAllowed()?[['discoveries','Discoveries']]:[]),['mvp','MVP voting']],s.subview,(body,tab)=>{
   if(tab==='overview'){renderTeam(body,shown);if(!shown.layoutPreview)appendDiscoveryMark(body,'team');}
   else if(tab==='achievements')renderCoachAchievements(body,shown.achievements);
   else if(tab==='career'&&!shown.layoutPreview)renderCareer(body);
   else if(tab==='discoveries'&&!shown.layoutPreview)renderDiscoveries(body);
   else if(shown.layoutPreview)childrenEmpty(body,tab==='mvp'?'MVP voting preview':'Account preview','Private ballots and account settings are not available in layout preview. No changes can be submitted.');
   else if(tab==='mvp'){if(shown.mvp)renderMvp(body,shown.mvp,{review:!shown.mvp.viewer?.participating&&shown.mvp.viewer?.leagueAdmin===true});else childrenEmpty(body,'MVP unavailable','Voting data could not be loaded.');}
   else renderSettings(body);
 });
}
function renderCareer(root){
 const league=s.leagueId,scope=currentScope(),id=s.renderId;
 const valid=()=>root.isConnected&&currentScope()===scope&&s.renderId===id&&s.view==='my-team'&&s.subview==='career'&&(!actualSiteAdmin()||!['coach','spectator'].includes(uiState('my-team').layoutPreview));
 const content=el('div');root.append(content);appendDiscoveryMark(root,'career');
 window.LaminaCareer.render(content,{league,valid,load:()=>request('/api/pilot/career/'+encodeURIComponent(league)),loadCatalogue:()=>request('/api/pilot/catalogue?all=1'),sprite:name=>icon('taken',name)});
}
function renderSeasonHistory(root){
 const league=s.leagueId,scope=currentScope(),valid=()=>root.isConnected&&s.leagueId===league&&scope===currentScope()&&s.view==='season';
 const p=card('Season history','Historical season records retained by Lamina.');root.append(p.panel);appendDiscoveryMark(root,'history');
 const status=el('p','muted small','Loading history…');p.panel.append(status);
 void request('/api/pilot/season-history/'+encodeURIComponent(league)).then(data=>{
  if(!valid())return;if(data.league?.leagueId!==league||data.readOnly!==true)throw Error('History scope check failed');
  status.textContent=data.note;
  if(!data.seasons?.length&&!data.legacy?.length&&!data.imported?.length){p.panel.append(el('p','muted','No historical seasons recorded yet.'));p.panel.dataset.covenantAnchor='history-final';return;}
  for(const [title,items] of [['Past seasons',data.seasons],['Imported legacy seasons',data.legacy],['Historical career imports',data.imported]]){
   if(!items?.length)continue;const section=card(title);
   for(const item of items){
    section.panel.append(smallLine(item.name,[item.seasonKey?'Season '+item.seasonKey:'',item.status,item.snapshotAvailable?'Frozen snapshot retained':''].filter(Boolean).join(' · ')));
    if(item.history){
     const archive=el('details','lc-history-archive');archive.append(el('summary','','Historical records'));
     if(item.history.champion)archive.append(smallLine('Champion',item.history.champion));
     for(const mvp of item.history.mvps||[])archive.append(smallLine('Season MVP',mvp.pokemon+' · '+mvp.team));
     for(const team of item.history.teams||[]){const group=el('section','lc-season-block'),grid=el('div','lc-season-roster');group.append(el('h4','',team.name));for(const m of team.pokemon||[]){const tile=el('div','lc-season-mon');tile.append(icon('taken',m.name),el('span','',m.name),el('small','muted',m.drafted?'Drafted':'Roster record'));grid.append(tile);}group.append(grid);archive.append(group);}
     section.panel.append(archive);
    }
    if(item.summary){
     const detail=el('details');detail.append(el('summary','','Final standings'));
     if(item.summary.champion)detail.append(smallLine('Champion',item.summary.champion));
     detail.append(smallLine('Verified regular-season matches',String(item.summary.matchCount)));
     for(const group of item.summary.groups){detail.append(el('h4','',group.name));for(const team of group.teams)detail.append(smallLine(team.rank+'. '+team.team,team.wins+'–'+team.losses+' · Diff '+(team.differential>0?'+':'')+team.differential));}
     section.panel.append(detail);
    }
   }
   p.panel.append(section.panel);
  }
  (p.panel.querySelector('details:not(.lc-history-archive)')||p.panel.querySelector('details')||p.panel).dataset.covenantAnchor='history-final';
 }).catch(e=>{if(valid()){status.textContent=safeMsg(e);p.panel.dataset.covenantAnchor='history-final';}});
}
function renderSeasonPage(root,data){
 root.append(heading('Season',seasonText()));
 pageTabs(root,[['fixtures','Fixtures & results'],['standings','Ladder'],...(data.finals?.visible===true?[['finals','Finals']]:[]),['pickem','Pick’em'],['history','History']],s.subview,(body,tab)=>{
   if(tab==='fixtures'){renderSeason(body,data);appendDiscoveryMark(body,'fixtures');}
   else if(tab==='finals')renderFinals(body,data.finals,false);
   else if(tab==='pickem')renderPickem(body,data);
   else if(tab==='history')renderSeasonHistory(body);
   else if(data.ladder)renderLadder(body,{...data.ladder,signatureTeams:data.rosters?.teams||[]});
   else childrenEmpty(body,'Ladder unavailable','Current standings could not be verified.');
 });
}
function renderPickem(root,data){
 const scope=currentScope(),league=s.leagueId,seasonId=data.season?.id;
 const valid=()=>root.isConnected&&scope===currentScope()&&s.view==='season';
 const pickemPath='/api/pilot/pickem/'+encodeURIComponent(league);let selected=null,busy=false;
 const post=async payload=>{if(!valid())throw Error('League changed');const r=await fetch(pickemPath,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),x=await r.json();if(!r.ok||!x.saved)throw Error(x.error||'Pick not saved');};
 const teams=new Map((data.rosters?.teams||[]).map(t=>[t.franchiseName,t]));
 async function load(){if(busy)return;busy=true;try{
  const x=await request(pickemPath);if(!valid())return;root.replaceChildren(heading('Pick’em','Predict the winners and compare your picks with the league.'));
  if(!x.ready){root.append(el('p','muted','Pick’em has not been enabled yet.'));if(canSiteAdmin())root.append(btn('Enable Pick’em',async()=>{try{await post({action:'setup',confirm:true});await load();}catch(e){note(safeMsg(e),true);}},'primary-action'));return;}
  if(x.league?.leagueId!==league||x.season?.id!==seasonId)throw Error('Season changed');
  if(!x.calendar||!x.verified)root.append(el('p','muted','Picks are unavailable until the season calendar and fixture results are verified.'));
  if(!x.eligible)root.append(el('p','muted','Active participating coaches and league administrators can submit picks.'));
  const weeks=[...new Set(x.matches.map(m=>m.week))].sort((a,b)=>a-b);
  if(!weeks.includes(selected))selected=x.matches.find(m=>m.open)?.week??weeks.at(-1);
  const nav=el('div','pickem-weeks');for(const week of weeks){const b=btn('Week '+week,()=>{selected=week;void load();},'fixture-week-button');b.setAttribute('aria-pressed',String(week===selected));nav.append(b);}root.append(nav);
  const games=x.matches.filter(m=>m.week===selected),open=games.some(m=>m.roundOpen),personalLocked=games.some(m=>m.personalLocked),picked=games.filter(m=>m.pick).length,settled=games.filter(m=>m.winner).length,correct=games.filter(m=>m.winner&&m.pick===m.winner&&m.pickCounted!==false).length,deadline=games[0]?.locksAt,first=games.some(m=>m.lockReason==='first-result'),manual=games.some(m=>m.lockReason==='manual');
  const layout=el('div','pickem-layout'),main=el('section','pickem-main'),side=el('aside','pickem-sidebar');
  const banner=el('section','pickem-round-summary');const copy=el('div');copy.append(el('small','muted','ROUND '+(selected??'')),el('h3','','Your predictions'),el('p','muted',manual?'Round locked by an administrator.':first?'Round locked: first result recorded.':open&&personalLocked?'Your predictions are locked. You can unlock them before the round closes.':open?'Open until the first game result or week end.':'Round closed or unavailable.'));banner.append(copy,tag(open?(personalLocked?'My picks locked':'Open'):first||manual?'Locked':'Closed',open&&!personalLocked?'available':''));
  const totals=el('div','pickem-round-totals');for(const [name,value] of [['Picks',picked+' / '+games.length],['Correct',correct+' / '+settled]])totals.append(metric(name,value));banner.append(totals);if(open&&deadline)banner.append(el('small','muted','Latest possible close: '+new Date(deadline).toLocaleString()));
  if(x.eligible&&open){
   const controls=el('div','pickem-lock-controls'),week=selected,unlocking=personalLocked;
   const own=btn(unlocking?'Unlock my picks':'Lock my picks',async()=>{
    if(busy||!valid()||!confirm(unlocking?'Unlock your Week '+week+' predictions for editing?':'Lock your '+picked+' saved Week '+week+' predictions? This only affects your picks.'))return;
    busy=true;own.disabled=true;try{await post({action:unlocking?'unlock-mine':'lock-mine',seasonId,week,confirm:true});note(unlocking?'Your picks are unlocked.':'Your picks are locked.');}catch(e){note(safeMsg(e),true);}finally{busy=false;if(valid())void load();}
   },'small-button pickem-lock-button');own.disabled=!unlocking&&!picked;
   controls.append(own,el('small','muted','Only affects your own predictions.'));banner.append(controls);
  }
  if(x.canLockRound&&!s.userPreview&&(open||games.some(m=>m.canUnlock))){
   const unlocking=!open,week=selected;
   const controls=el('div','pickem-lock-controls'),lock=btn(unlocking?'Unlock round picks':'Lock round picks',async()=>{
    const prompt=unlocking?'Reopen Week '+week+' predictions for everyone? Existing picks will be kept.':'Lock all Week '+week+' predictions for everyone? Existing picks will be kept. You can reopen the round before the first result or week end.';
    if(busy||!valid()||!confirm(prompt))return;
    busy=true;lock.disabled=true;try{await post({action:unlocking?'unlock-round':'lock-round',seasonId,week,confirm:true});note(unlocking?'Round picks reopened.':'Round picks locked.');}catch(e){note(safeMsg(e),true);}finally{busy=false;if(valid())void load();}
   },'small-button pickem-lock-button');
   controls.append(lock,el('small','muted',unlocking?'Reopen this manually locked week. Automatic result locks and deadlines still apply.':'Close this week before the first battle starts.'));banner.append(controls);
  }main.append(banner);
  const list=el('div','pickem-list');
  for(const [i,m] of games.entries()){
   const row=el('article','pickem-row'),head=el('div','pickem-match-head'),pair=el('div','pickem-pair');
   const status=m.pickCounted===false?'Late · not scored':m.winner?(m.pick===m.winner?'Correct · +1':m.pick?'Incorrect':'No pick'):m.open?(m.pick?'Saved':'Choose winner'):m.personalLocked&&m.roundOpen?(m.pick?'Saved · locked':'Not picked'):'Locked';
   head.append(el('small','muted','Match '+(i+1)),tag(status,m.winner&&m.pick===m.winner?'available':''));
   const odds=m.winner?null:window.LaminaStatsUI.fixtureOdds(data.ladder,m.week,m.home,m.away);
   for(const [j,team] of [m.home,m.away].entries()){
    const t=teams.get(team),b=applyFranchiseColour(btn('',async()=>{if(busy||!valid())return;busy=true;try{await post({action:'pick',seasonId,week:m.week,home:m.home,away:m.away,winner:team});}catch(e){note(safeMsg(e),true);}finally{busy=false;if(valid())void load();}},'pickem-choice'),t?.colour);
    b.setAttribute('aria-pressed',String(m.pick===team));b.setAttribute('aria-label','Predict '+team);b.disabled=!m.open;
    const name=el('span','pickem-team-copy');name.append(el('strong','',team));if(odds)name.append(el('small','muted',(j?odds.awayPercent:odds.homePercent)+'% estimated win chance'));
    b.append(franchiseCrest(t,team),name,el('span','pickem-choice-mark',m.winner===team?'✓':m.pick===team?'●':'○'));pair.append(b);
   }
   row.append(head,pair);if(m.winner)row.append(el('small','muted','Winner: '+m.winner));
   const canInspect=m.revealMode==='site-admin'&&canSiteAdmin(),publicResults=m.roundSettled===true;
   if(canInspect||publicResults){const box=el('details','pickem-revealed'),entries=(m.revealedPicks||[]).filter(p=>canInspect||p.status==='correct');box.append(el('summary','',canInspect?'Submitted predictions ('+entries.length+')':'Correct predictions ('+entries.length+')'));for(const p of entries){const line=el('div','pickem-reveal-row');line.append(el('strong','',p.participant),el('span','',p.pick),tag(p.status==='late'?'Late · not scored':p.status==='pending'?'Awaiting result':p.status==='correct'?'Correct':'Incorrect'));box.append(line);}if(!entries.length)box.append(el('p','muted','No '+(canInspect?'submitted':'correct')+' predictions.'));row.append(box);}list.append(row);
  }main.append(list);
  const panel=card('Season leaderboard','One point per correct winner prediction.');panel.panel.classList.add('pickem-board');
  if(!x.leaderboard.length)panel.panel.append(el('p','muted','No settled picks yet.'));else for(const [i,r] of x.leaderboard.entries()){const line=el('div','pickem-board-row');line.append(el('span','pickem-board-rank',i+1),el('strong','',r.franchise),el('span','pickem-board-score',r.points+' pts'),el('small','muted',r.settled+' settled'));panel.panel.append(line);}
  side.append(panel.panel,el('p','small muted','Picks are private while a round is open. Administrators can inspect locked predictions; correct predictions become public after all results for the week are verified. Estimates are simple season Elo, not betting recommendations. No stakes or payouts.'));layout.append(main,side);root.append(layout);
 }catch(e){if(valid())root.replaceChildren(el('p','muted',safeMsg(e)));}finally{busy=false;}}
 queueMicrotask(()=>{if(valid())void load();});
}
function renderSignaturePick(root,data){
 const prefs=data.preferences;if(!prefs?.canEditSignature||!data.roster?.length||!data.season?.id)return;
 if(data.layoutPreview){
  const p=card('Signature Pokémon','Choose a Pokémon from your current roster to represent your franchise. This preference is saved separately for each league.');
  const current=prefs.signaturePokemon||null,preview=el('div','signature-preview'),change=btn(current?'Change signature':'Choose Pokémon',()=>{},'primary-action'),clear=btn('Use automatic pick',()=>{});
  change.disabled=clear.disabled=true;clear.hidden=!current;preview.append(selectedSprite(current,'Automatic roster pick'));
  p.panel.append(append(el('div','signature-choice'),preview,append(el('div','signature-actions'),change,clear)));root.append(p.panel);return;
 }

 const p=card('Signature Pokémon','Choose a Pokémon from your current roster to represent your franchise. This preference is saved separately for each league.');
 const scope=currentScope(),league=data.league.leagueId,seasonId=data.season.id;
 let current=prefs.signaturePokemon||null;
 const preview=el('div','signature-preview'),change=btn('Choose Pokémon',()=>openMonPicker({title:'Choose your signature Pokémon',candidates:data.roster,selected:current?[current]:[],onApply:v=>void save(v[0]||null)}),'primary-action'),clear=btn('Use automatic pick',()=>void save(null));
 function paint(){preview.replaceChildren(selectedSprite(current,'Automatic roster pick'));change.textContent=current?'Change signature':'Choose Pokémon';clear.hidden=!current;}
 async function save(name){if(scope!==currentScope()||!p.panel.isConnected)return;change.disabled=clear.disabled=true;
 try{const r=await persistPreference({signature:{name,seasonId}},league);if(scope!==currentScope())return;current=r.signaturePokemon;paint();readCache.clear();renderedViews.clear();note('Signature preference saved.');}catch{}finally{change.disabled=clear.disabled=false;}}
 const row=el('div','signature-choice');row.append(preview,append(el('div','signature-actions'),change,clear));p.panel.append(row);paint();root.append(p.panel);
}
function renderTeam(root,data){
 const a=data.activeFranchise,season=data.season;
 root.append(heading(a?.franchiseName||'Roster'));
 
 if(data.rosterStatus==='sitting_out'){
   root.append(el('div','alert','Your franchise assignment is preserved, but you are sitting out this season. The private roster is intentionally hidden.'));
   root.append(btn('View other participating franchises  →',()=>setView('rosters'),'primary-action'));
   return;
 }
 if(!a){
   const p=card('Following the league','You are not assigned to a participating franchise in this league.');
   p.panel.append(el('p','muted','You can still explore published rosters, fixtures, standings and battle statistics.'),append(el('div','toolbar'),btn('View rosters',()=>setView('rosters'),'primary-action'),btn('View season',()=>setView('season')),btn('View statistics',()=>setView('stats'))));
   root.append(p.panel);return;
 }
 if(data.rosterStatus!=='available'&&data.rosterStatus!=='empty'){
   root.append(el('div','alert','Current roster not available: '+(data.rosterStatus||'unknown')+'.'));
 }
 renderSignaturePick(root,data);
 const trade=data.leagueRules;
 if(trade?.status==='configured'&&trade.rules){
   const rule=trade.rules;
   const override=a?.franchiseName&&Object.prototype.hasOwnProperty.call(rule.teamSalaryCaps||{},a.franchiseName);
   const cap=override?rule.teamSalaryCaps[a.franchiseName]:rule.salaryCap;
   const capDisplay=cap===null?'Cap-free':cap+' pts';
   const rulesPanel=card('League roster rules','Configured in D1 for the active season.');
   rulesPanel.panel.append(smallLine('Salary cap',capDisplay));
   rulesPanel.panel.append(smallLine('Roster size',rule.minRosterSize+' to '+(rule.maxRosterSize===null?'unlimited':rule.maxRosterSize)));
   rulesPanel.panel.append(smallLine('Team trade limit',String(rule.teamTradeLimit)));
   rulesPanel.panel.append(smallLine('Free Agency limit',String(rule.freeAgencyTradeLimit)));
   root.append(rulesPanel.panel);
 }else{
   root.append(el('div','alert',trade?.status==='not_configured'?
     'League roster rules have not been configured. This is not a cap-free league declaration.':
     'Configured trade rules could not be verified in D1. Do not assume a salary cap.'));
 }
 const p=card('Roster');
 const list=window.LaminaWorkspaceUI?.rosterGrid(data.roster||[],mon=>icon('taken',mon.name))||el('div','selected-roster-grid');
 if(!window.LaminaWorkspaceUI)for(const mon of data.roster||[]){const m=el('div','selected-mon');append(m,icon('taken',mon.name),el('strong','',mon.name),el('span','muted',mon.points==null?'Unpriced':mon.points+' pts'));list.append(m);}
 if(!list.children.length)childrenEmpty(list,'No published roster','There are no Pokémon recorded for this franchise in the current season.');
 p.panel.append(list);root.append(p.panel);
 if(a?.franchiseId){
   const stats=data.performance;
   const rows=(stats?.pokemon||[]).filter(x=>x.franchiseId===a.franchiseId).sort((x,y)=>y.games-x.games||y.kills-x.kills).slice(0,12);
   if(rows.length){
     const table=card('Your season performance','Verified imported replay appearances and recorded KOs, using canonical franchise aliases.');
     for(const mon of rows)table.panel.append(smallLine(mon.species,mon.games+' brought · '+mon.kills+' K / '+mon.deaths+' D'));
     root.append(table.panel);
   }else{
     root.append(el('div','alert','No franchise-attributed replay statistics are available yet. Missing aliases, incomplete replay imports or a new season may explain this.'));
   }
 }
}
function applyFranchiseColour(node,colour){
 if(/^#[0-9a-f]{6}$/i.test(colour||''))node.style.setProperty('--team-color',colour);else node.style.removeProperty('--team-color');return node;
}
function franchiseCard(t,onClick){
 const b=applyFranchiseColour(el('button','roster-card'),t.colour);b.type='button';
 b.append(el('span','franchise-symbol',t.franchiseName.slice(0,1).toUpperCase()));
 b.append(el('strong','',t.franchiseName));
 b.append(el('small','',(t.pokemonCount||0)+' Pokémon · '+fmt(t.knownPoints)+' known pts'+(t.franchise?.participation==='not_recorded'?' · Participation unconfirmed':'')));
 b.addEventListener('click',onClick);return b;
}
function renderTeamsNavigation(root,active){
 const bar=el('nav','section-tabs teams-route-tabs');bar.setAttribute('aria-label','Teams sections');
 for(const [view,label] of [['rosters','Rosters'],['free-agency','Free Agency'],['trades','Transactions']]){
  const b=btn(label,()=>setView(view),'section-tab');b.setAttribute('aria-pressed',String(active===view));if(active===view)b.setAttribute('aria-current','page');bar.append(b);
 }
 root.append(bar);
}
function renderSocialHub(root,data){
 const pageHeading=heading('Social hub');pageHeading.classList.add('profile-page-heading');root.append(pageHeading);appendDiscoveryMark(root,'social');
 if(!discoveryAllowed()){childrenEmpty(root,'Account preview','The social gallery reflects your real league account.');return;}
 const scope=currentScope(),league=s.leagueId,valid=()=>root.isConnected&&currentScope()===scope&&s.view==='social'&&discoveryAllowed();
 const mine=data.profiles.find(p=>p.own),other=data.profiles.filter(p=>!p.own).at(-1)||mine;
 const {freeBanners,guardianBanners,championBanners,isGuardianBanner}=spiritUI;
 const defaultProfile={headline:'',bio:'',accent:'slate',banner:'auto',frame:'standard'};
 const settings=p=>({...defaultProfile,...p.profile});
 const toolbar=el('div','social-directory-toolbar'),search=el('input','roster-search'),status=el('p','small muted social-directory-count'),filters=el('div','social-directory-filters');
 status.setAttribute('role','status');search.type='search';search.placeholder='Find a coach or franchise';search.setAttribute('aria-label','Find a coach or franchise');
 toolbar.append(search);if(mine)toolbar.append(btn('My profile',()=>openProfile(mine),'primary-action'));
 let filter='all';
 for(const [value,label] of [['all','All coaches'],['champions','Champions'],['showcases','Showcases']]){
  const button=btn(label,()=>{filter=value;paint();},'section-tab');button.dataset.socialFilter=value;filters.append(button);
 }
 const grid=el('div','social-profile-grid');root.append(toolbar,filters,status,grid);
 function profileBanner(p,profile,options={}){return spiritUI.profileBanner(p,profile,{...options,legacyBanner:lakeCovenantBanner});}
 function honorMark(p,profile){return spiritUI.profileHonor(p,profile);}
 function profileIdentity(p,profile,options){return spiritUI.profileIdentity(p,profile,options);}
 function profileNumbers(p){return spiritUI.profileNumbers(p);}
 function openProfile(p){
  if(!valid())return;
  const d=el('dialog','stat-dialog social-profile-dialog'),head=el('div','stat-dialog-head'),body=el('div','stat-dialog-body');
  const close=btn('Close',()=>d.close(),'small-button');head.append(el('h2','',p.name),close);d.append(head,body);d.setAttribute('aria-label',p.name+' profile');
  let profile=settings(p),saving=false;
  function draw(){
   body.replaceChildren();
   const hero=spiritUI.profileHero(p,{profile,legacyBanner:lakeCovenantBanner});body.append(hero);
   if(p.own){
    const controls=el('div','social-profile-actions'),feedback=el('p','small muted');feedback.setAttribute('role','status');
    const share=btn(p.museumShared?'Hide museum':'Display museum',async()=>{
     if(!valid()||share.disabled)return;share.disabled=true;
     try{await persistPreference({shareMuseum:!p.museumShared},league);if(valid()&&d.open){d.close();readCache.clear();renderedViews.clear();void refreshView(true);}}
     catch(e){if(d.open){feedback.textContent=safeMsg(e);share.disabled=false;}}
    },'small-button');
    controls.append(btn('Edit profile',edit,'primary-action'),btn('Edit showcase',()=>{d.close();const state=uiState('my-team');state.tab='achievements';state.layoutPreview='actual';setView('my-team');},'small-button'),btn('Manage cosmetics',()=>{d.close();uiState('settings').accountTab='appearance';setView('settings');},'small-button'),share);
    body.append(controls,feedback);
   }
   if(p.covenantHonor==='earned'||p.profileRewards?.guardian&&!p.profileRewards?.adminIssued){
    const award=el('section','coach-guardian-award');award.append(spiritUI.crest(true),append(el('div'),el('h3','',p.firstVictor?spiritUI.label('title.first-victor.name','First Victor of the Covenant'):spiritUI.TITLES['guardian-title']),el('p','',p.firstVictor?'First recorded completion · All three Guardian editions unlocked':'Covenant of Spirit completed')));body.append(award);
   }
   body.append(spiritUI.profileTrophies(p,{includeMuseum:true}));
  }
  function edit(){
   if(!valid()||saving)return;
   body.querySelector('.coach-profile-form')?.remove();
   const form=el('form','coach-profile-form panel'),headline=el('input'),bio=el('textarea'),accent=el('select'),feedback=el('p','small muted'),preview=el('div','coach-banner-edit-preview'),choices=el('div','coach-banner-picker');
   headline.maxLength=60;headline.value=profile.headline;headline.placeholder='Profile headline';bio.maxLength=280;bio.rows=4;bio.value=profile.bio;bio.placeholder='Tell the league about yourself';
   const field=(label,input)=>{const l=el('label','filter-field',label);l.append(input);return l;};
   for(const [id,label] of [['slate','Slate'],['gold','Gold'],['blue','Ocean'],['green','Forest'],['rose','Rose'],['violet','Amethyst']])accent.append(new Option(spiritUI.label('accent.'+id+'.name',label),id));accent.value=profile.accent;
   let selectedBanner=profile.banner,selectedFrame=profile.frame;
   const frame=btn('',()=>{selectedFrame=selectedFrame==='guardian'?'standard':'guardian';paintPreview();},'small-button');frame.dataset.frameToggle='true';
   const paintPreview=()=>{const draft={...profile,accent:accent.value,banner:selectedBanner,frame:selectedFrame};preview.dataset.frame=selectedFrame;preview.dataset.accent=accent.value;preview.replaceChildren(profileBanner(p,draft));frame.setAttribute('aria-pressed',String(selectedFrame==='guardian'));frame.textContent='Use '+(selectedFrame==='guardian'?spiritUI.label('frame.standard.name','Standard frame'):spiritUI.label('frame.guardian.name','Guardian frame'));for(const b of choices.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.bannerChoice===selectedBanner));};
   for(const [id,label] of [...freeBanners,...(p.championships?.length?[...spiritUI.seasonBanners(p.championships),...championBanners]:[]),...(p.profileRewards?.guardian?guardianBanners:[]),...(p.victorRewards?.owned||[]).flatMap(k=>victorUI?.REWARDS[k]?[['victor-banner-'+k,victorUI.REWARDS[k].banner]]:[])]){
    const b=btn('',()=>{selectedBanner=id;paintPreview();},'coach-banner-choice');b.dataset.bannerChoice=id;
    b.append(profileBanner(p,{...profile,banner:id,accent:profile.accent},{compact:true}),el('span','',label));choices.append(b);
   }
   const go=el('button','primary-action','Save profile');go.type='submit';
   form.append(el('h3','','Customize your profile'),field('Headline',headline),field('Biography',bio),field('Profile colour',accent),el('h4','','Profile banner'),preview,choices);
   if(p.profileRewards?.guardian)form.append(el('h4','','Covenant rewards'),frame);
   form.append(append(el('div','toolbar'),go,btn('Cancel',draw,'small-button')),feedback);feedback.setAttribute('role','status');body.prepend(form);
   accent.addEventListener('change',paintPreview);paintPreview();
   form.addEventListener('submit',async e=>{e.preventDefault();if(saving||!valid()||!d.open)return;saving=true;go.disabled=true;const next={headline:headline.value,bio:bio.value,accent:accent.value,banner:selectedBanner,frame:selectedFrame};
    try{await persistPreference({publicProfile:next},league);if(valid()&&d.open){profile={...next,headline:next.headline.trim(),bio:next.bio.trim()};p.profile=profile;if(p.profileRewards?.guardian&&(selectedFrame==='guardian'||isGuardianBanner(selectedBanner)))p.covenantHonor=p.profileRewards.adminIssued?'admin':'earned';else if(p.covenantHonor==='admin'||!p.museumShared&&!p.spirit?.crest&&!p.spirit?.banner&&p.spirit?.title!=='guardian-title')delete p.covenantHonor;draw();paint();}}
    catch(e){if(d.open)feedback.textContent=safeMsg(e);}finally{saving=false;go.disabled=false;}
   });headline.focus();
  }
  draw();document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();close.focus();
 }
 function artifact(item){return spiritUI.profileArtifact(item);}
 function paint(){
  grid.replaceChildren();const query=search.value.trim().toLowerCase();
  const profiles=data.profiles.filter(p=>(p.name+' '+(p.franchise||'')).toLowerCase().includes(query)&&(filter!=='champions'||p.championships?.length)&&(filter!=='showcases'||p.showcase?.length||p.museumShared&&p.museum?.length));
  status.textContent=profiles.length+' of '+data.profiles.length+' league members';
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.socialFilter===filter));
  for(const p of profiles){
   const profile=settings(p),card=el('article','panel social-profile-card'),identity=profileIdentity(p,profile);
   card.dataset.accent=profile.accent;card.dataset.frame=profile.frame;window.LaminaChampionships?.frame(card,p.championships);
   card.append(profileBanner(p,profile),identity);
   if(p.own)identity.dataset.covenantAnchor='social-own';if(p===other){const marginalia=el('div','social-fieldwork-anchor');marginalia.dataset.covenantAnchor='social-other';card.append(marginalia);}
   const honor=honorMark(p,profile);if(honor)card.append(honor);
   card.append(profileNumbers(p));
   if(p.championships?.length){const rail=window.LaminaChampionships?.rail(p.championships,{compact:true,limit:4});if(rail){const cabinet=el('div','social-cabinet social-champion-cabinet');cabinet.append(el('h4','','Championship trophies'),rail);card.append(cabinet);}}
   if(p.showcase?.length){
    const cabinet=el('div','social-cabinet');cabinet.append(el('h4','','Achievement showcase'));
    for(const a of p.showcase.slice(0,2)){const r=window.LaminaAchievementGallery.rarity(a),item=el('div','social-pin');item.dataset.rarity=r;item.append(el('span','',a.name),el('small','muted',window.LaminaAchievementGallery.tiers[r]||r));cabinet.append(item);}
    if(p.showcase.length>2)cabinet.append(el('small','muted','+'+(p.showcase.length-2)+' more in profile'));card.append(cabinet);
   }else if(p.own){const cabinet=el('div','social-cabinet');cabinet.append(el('h4','','Achievement showcase'),el('p','small muted','Choose your unlocked favourites in My Team → Achievements → Showcase.'));card.append(cabinet);}
   if(p.museumShared&&p.museum?.length){
    const museum=el('div','social-cabinet social-museum-preview');museum.append(el('h4','','Museum'));
    const items=el('div','social-artifacts');for(const item of p.museum.slice(0,3))items.append(artifact(item));
    museum.append(items);if(p.museum.length>3)museum.append(el('small','muted','+'+(p.museum.length-3)+' more in profile'));card.append(museum);
   }
   card.append(btn('View profile',()=>openProfile(p),'small-button social-profile-open'));
   card.addEventListener('click',e=>{if(!e.target.closest('button,a,input,select,textarea,.covenant-field-note'))openProfile(p);});grid.append(card);
  }
  if(!profiles.length)grid.append(el('p','muted','No matching league profiles.'));
 }
 search.addEventListener('input',paint);paint();
}
function renderRosters(root,data){
 const teams=window.LaminaSeasonHub.visibleRosters(data.teams);root.append(heading('Rosters'));appendDiscoveryMark(root,'rosters');
 if(data.reconciliationStatus==='reconciliation_required')root.append(el('p','small muted','Some ownership records need reconciliation in Admin.'));
 if(!teams.length){childrenEmpty(root,'No published rosters','');return;}
 const layout=el('div','roster-board'),picker=el('div','team-card-list'),detail=el('section','roster-selected panel'),search=el('input','roster-search');
 search.type='search';search.placeholder='Find franchise';search.setAttribute('aria-label','Find franchise');search.value=uiState('rosters').query||'';
 const left=el('section','team-browser panel');left.append(el('h3','','Active franchises'),search,picker);
 let displayed=null,requested=null;
 const choose=t=>{
   if(requested===t.franchiseName&&displayed===t.franchiseName)return;
   const was=displayed;requested=t.franchiseName;
   // Warm only the incoming roster; avoid animation on individual sprites.
   for(const mon of t.pokemon){const src=window.SBL?.pokemon?.spriteUrlCandidates?.(mon.name,window.SBL.pokemon.getSpriteStyle())?.[0];if(src){const image=new Image();image.src=src;}}
   const update=()=>{
   displayed=t.franchiseName;
   s.selected=t.franchiseName;uiState('rosters').selected=t.franchiseName;
   for(const b of picker.querySelectorAll('button[data-franchise]'))b.setAttribute('aria-pressed',String(b.dataset.franchise===t.franchiseName));
   detail.replaceChildren();applyFranchiseColour(detail,t.colour);
   const header=el('div','selected-roster-header');header.append(spiritUI.appendMark(el('h3','',t.franchiseName),t.spirit),el('p','muted',t.pokemonCount+' Pokémon · '+fmt(t.knownPoints)+' pts'));detail.append(header);
   if(t.spirit?.victorTitle&&victorUI?.REWARDS[t.spirit.victorTitle])detail.append(el('p','spirit-title-label',victorUI.REWARDS[t.spirit.victorTitle].title));else if(t.spirit?.title)detail.append(el('p','spirit-title-label',spiritUI.TITLES[t.spirit.title]||''));
   const grid=el('div','selected-roster-grid');
   for(const mon of [...t.pokemon].sort((a,b)=>(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name))){
     const tile=btn('',()=>void openWorkspaceAnalysis(data,a=>a.profile(mon,t.franchiseName)),'selected-mon roster-profile-trigger');tile.setAttribute('aria-label','View '+mon.name+' profile for '+t.franchiseName);tile.append(icon('taken',mon.name),el('strong','',mon.name),el('span','muted',mon.points==null?'Unpriced':mon.points+' pts'));grid.append(tile);
   }
   detail.append(grid);for(const img of grid.querySelectorAll('img'))img.loading='eager';
   };
   if(!was||!detail.isConnected)update();else void transitions.swap(update,{valid:()=>detail.isConnected&&requested===t.franchiseName&&s.view==='rosters',target:()=>detail,kind:'roster'}).catch(e=>note(safeMsg(e),true));
 };
 const paint=()=>{uiState('rosters').query=search.value;picker.replaceChildren();
 const rows=teams.filter(t=>t.franchiseName.toLowerCase().includes(search.value.trim().toLowerCase()));
 for(const t of rows){
 const b=applyFranchiseColour(btn('',()=>choose(t),'team-roster-card'),t.colour);b.dataset.franchise=t.franchiseName;b.setAttribute('aria-pressed',String(t.franchiseName===s.selected));
 const label=el('div','franchise-copy');label.append(spiritUI.appendMark(el('strong','',t.franchiseName),t.spirit),el('small','',t.pokemonCount+' Pokémon'));label.prepend(franchiseCrest(t,t.franchiseName));
 const points=el('div','franchise-points');points.append(el('strong','',fmt(t.knownPoints)),el('small','','pts'));b.append(label,points,el('span','franchise-chevron','›'));picker.append(b);}
 if(!rows.length)picker.append(el('p','small muted','No matching franchises.'));
 };
 choose(teams.find(t=>t.franchiseName===s.selected)||teams.find(t=>t.franchise?.franchiseId===activeAssignment()?.franchiseId)||teams[0]);paint();search.addEventListener('input',paint);layout.append(left,detail);root.append(layout);
}
function renderDraftHistory(root,data){
 const picks=Array.isArray(data.picks)?data.picks:[],state=uiState('draft');
 root.append(heading('Draft',data.season?.name||'Original draft picks'),el('p','muted small','Official recorded picks, before later trades and Free Agency changes.'));
 if(data.partial)root.append(el('p','stat-coverage-inline','Some draft records could not be verified.'));
 if(!picks.length){childrenEmpty(root,'No recorded draft picks','Current rosters are not used as a substitute.');return;}
 const teams=[...new Set(picks.map(p=>p.franchise))].sort((a,b)=>a.localeCompare(b));
 root.append(metrics([['Recorded picks',fmt(picks.length),'Original draft'],['Franchises',fmt(teams.length),'With recorded picks']]));
 const controls=el('div','toolbar draft-history-controls'),team=el('select'),search=el('input'),mode=el('select'),body=el('div','draft-history-body');
 team.setAttribute('aria-label','Filter franchise');team.append(new Option('All franchises',''));for(const name of teams)team.append(new Option(name,name));team.value=state.team||'';if(team.selectedIndex<0)team.selectedIndex=0;
 search.type='search';search.placeholder='Find Pokémon';search.setAttribute('aria-label','Find drafted Pokémon');search.value=state.query||'';
 mode.setAttribute('aria-label','Draft history layout');mode.append(new Option('By franchise','teams'),new Option('Pick order','order'));mode.value=state.mode==='order'?'order':'teams';
 controls.append(team,search,mode);root.append(controls,body);
 const tile=p=>{const item=el('div','draft-history-pick');item.append(el('span','draft-history-number','#'+p.pickNumber),icon('taken',p.name));const copy=el('div','draft-history-name');copy.append(el('strong','',p.name));if(mode.value==='order')copy.append(el('small','muted',p.franchise));item.append(copy,el('span','draft-history-cost',p.points===null?'Unpriced':p.points+' pts'));return item;};
 function paint(){
  state.team=team.value;state.query=search.value;state.mode=mode.value;body.replaceChildren();
  const q=search.value.trim().toLowerCase(),rows=picks.filter(p=>(!team.value||p.franchise===team.value)&&(!q||p.name.toLowerCase().includes(q)));
  if(!rows.length){childrenEmpty(body,'No matching picks','');return;}
  if(mode.value==='order'){const panel=el('section','panel draft-history-panel');panel.append(el('h3','','Pick order'));const list=el('div','draft-history-list');for(const p of rows)list.append(tile(p));panel.append(list);body.append(panel);return;}
  const grid=el('div','draft-history-grid');
  for(const name of teams){const group=rows.filter(p=>p.franchise===name);if(!group.length)continue;const panel=el('section','panel draft-history-panel'),head=el('div','draft-history-head'),full=picks.filter(p=>p.franchise===name);
   head.append(el('h3','',name),el('p','muted small',full.length+' picks · '+(full.every(p=>p.points!==null)?fmt(full.reduce((n,p)=>n+p.points,0))+' pts':'Points incomplete')));panel.append(head);
   const list=el('div','draft-history-list');for(const p of group)list.append(tile(p));panel.append(list);grid.append(panel);
  }body.append(grid);
 }
 team.addEventListener('change',paint);search.addEventListener('input',paint);mode.addEventListener('change',paint);paint();
}
function renderTrades(root,data){
 root.append(heading('Trades','League movement history'));
 const state=uiState('trades'),controls=el('div','toolbar trade-controls'),kind=el('select'),team=el('select'),list=el('div','movement-list');
 kind.setAttribute('aria-label','Movement type');for(const [v,l] of [['all','All movements'],['manual_trade','Trades'],['free_agency','Free Agency']])kind.append(new Option(l,v));
 team.setAttribute('aria-label','Franchise');team.append(new Option('All franchises',''));
 for(const name of [...new Set((data.trades||[]).flatMap(t=>t.franchises.map(f=>f.franchise)))].sort())team.append(new Option(name,name));
 kind.value=state.kind||'all';team.value=state.team||'';if(team.selectedIndex<0)team.selectedIndex=0;
 controls.append(kind,team);root.append(controls,list);
 const date=value=>{const d=new Date(value);return value&&Number.isFinite(d.getTime())?d.toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}):'Date unavailable';};
 const group=(title,names,style='')=>{const g=el('div','movement-group '+style);g.append(el('h4','',title));const grid=el('div','movement-mons');for(const n of names){const tile=el('div','movement-mon');tile.append(icon('taken',n),el('span','',n));grid.append(tile);}if(!names.length)grid.append(el('span','muted small','None'));g.append(grid);return g;};
 const paint=()=>{state.kind=kind.value;state.team=team.value;list.replaceChildren();let lastDate=null;
 for(const t of (data.trades||[]).filter(t=>(kind.value==='all'||t.kind===kind.value)&&(!team.value||t.franchises.some(f=>f.franchise===team.value)))){
   const day=date(t.recordedAt);if(day!==lastDate){list.append(el('h3','movement-date',day));lastDate=day;}
   const box=el('article','panel movement-card'),head=el('div','movement-header');
   head.append(tag(t.kind==='free_agency'?'Free Agency':'Trade',t.kind==='free_agency'?'available':''),el('span','muted small',t.seasonName));if(t.status==='queued')head.append(tag('Queued',''),el('span','small muted','Effective Week '+t.effectiveWeek+' · '+date(t.effectiveAt)));else if(t.status==='effective'&&t.appliedManually)head.append(tag('Applied manually','available'),el('span','small muted',date(t.appliedAt)+(t.effectiveWeek?' · Week '+t.effectiveWeek:'')));else if(t.status==='effective'&&t.effectiveWeek)head.append(tag('Effective','available'),el('span','small muted','Week '+t.effectiveWeek));box.append(head);
   if(t.kind==='manual_trade'){
     const [a,b]=t.franchises,exchange=el('div','trade-exchange'),left=el('div','exchange-side'),right=el('div','exchange-side');
     left.append(el('h3','',a.franchise),group('Receives',a.received));right.append(el('h3','',b.franchise),group('Receives',b.received));
     const arrow=el('div','exchange-arrow','⇄');arrow.setAttribute('aria-label','Trades with');exchange.append(left,arrow,right);box.append(exchange);
   }else{
     const a=t.franchises[0];box.append(el('h3','',a.franchise));
     const exchange=el('div','trade-exchange fa-exchange');exchange.append(group('Dropped',a.sent,'movement-out'),el('div','exchange-arrow','→'),group('Acquired',a.received,'movement-in'));box.append(exchange);
   }list.append(box);
 }if(!list.children.length)childrenEmpty(list,'No recorded movements match','');};
 kind.addEventListener('change',paint);team.addEventListener('change',paint);paint();
 if(data.partial||data.invalidRecords)root.append(el('p','small muted','Some older transaction records could not be verified or classified.'));
}
function renderAgency(root,data){
 const mons=data.pokemon||[],state=uiState('free-agency'),filters=state.filters||(state.filters={query:'',availability:'all',mega:'all',type:'',min:'',max:'',move:'',ability:'',stat:'',statMin:'',statMax:'',sort:'points'});
 root.append(heading('Free Agency',mons.length+' Pokémon in the published pool'));appendDiscoveryMark(root,'free-agency');
 const rules=data.leagueRules;
 if(rules?.status==='configured'&&rules.rules)root.append(el('p','small muted','Salary cap: '+(rules.rules.salaryCap===null?'Cap-free':rules.rules.salaryCap+' points')+' · Roster size: '+rules.rules.minRosterSize+' to '+(rules.rules.maxRosterSize??'unlimited')));
 if(data.unknown)root.append(el('div','alert','Some ownership records are unverified. These Pokémon are not marked available.'));
 const controls=el('section','fa-controls panel'),basic=el('div','filter-grid'),advanced=el('details','advanced-filters'),more=el('div','filter-grid'),result=el('div','fa-results'),message=el('p','small muted');
 const fields={};
 function field(target,label,key,type,options){
   const wrap=el('label','filter-field',label),node=el(options?'select':'input');
   if(options)for(const [v,t] of options)node.append(new Option(t,v));
   else{node.type=type;node.placeholder=label;if(type==='number')node.min='0';}
   node.value=filters[key];fields[key]=node;wrap.append(node);target.append(wrap);
   node.addEventListener(options?'change':'input',()=>{filters[key]=node.value;if(['statMin','statMax','sort'].includes(key)&&(filters.statMin!==''||filters.statMax!==''||filters.sort==='stat')&&!filters.stat){filters.stat='spe';if(fields.stat)fields.stat.value='spe';}paint();});
 }
 field(basic,'Search Pokémon or owner','query','search');
 field(basic,'Availability','availability','',[['all','All ('+mons.length+')'],['available','Available ('+fmt(data.available)+')'],['taken','Rostered ('+fmt(data.taken)+')'],['unknown','Unverified ('+fmt(data.unknown)+')']]);
 field(basic,'Type','type','',[['','All types'],...['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'].map(x=>[x,x])]);
 field(basic,'Minimum points','min','number');field(basic,'Maximum points','max','number');
 field(basic,'Mega evolution','mega','',[['all','All forms'],['only','Megas only'],['exclude','Exclude Megas']]);
 field(basic,'Sort','sort','',[['points','Highest points'],['low','Lowest points'],['name','Name A–Z'],['stat','Selected stat (high)']]);
 field(more,'Move','move','search');field(more,'Ability','ability','search');
 field(more,'Base stat','stat','',[['','Any stat'],['bst','BST'],['hp','HP'],['atk','Attack'],['def','Defense'],['spa','Sp. Atk'],['spd','Sp. Def'],['spe','Speed']]);
 field(more,'Minimum stat','statMin','number');field(more,'Maximum stat','statMax','number');
 advanced.append(el('summary','','Advanced filters: moves, abilities and base stats'),more);
 const reset=btn('Clear filters',()=>{for(const [key,node] of Object.entries(fields)){filters[key]=['availability','mega'].includes(key)?'all':key==='sort'?'points':'';node.value=filters[key];}paint();});
 controls.append(basic,advanced,reset,message);root.append(controls,result);
 const dex=window.SBL.laminaFaFilters;
 let loaded=null,loading=false,movePending=null,moveTimer=null,limit=state.limit||120;
 advanced.open=!!state.advanced;advanced.addEventListener('toggle',()=>{state.advanced=advanced.open;});
 const requiresDex=()=>!!(filters.type||filters.move||filters.ability||filters.stat||filters.sort==='stat'||filters.statMin!==''||filters.statMax!=='');
 function paint(){
   if(filters.availability==='available'&&filters.type==='Psychic')controls.dataset.covenantAnchor='agency-psychic';else delete controls.dataset.covenantAnchor;
   if(requiresDex()&&!loaded&&!loading){loading=true;dex.load().then(value=>{loaded=value;}).catch(()=>{loaded={dex:null,learnsets:null};}).finally(()=>{loading=false;paint();});}
   if(loaded&&filters.move&&loaded.moveData?.term!==filters.move&&movePending!==filters.move){
     const term=filters.move;movePending=term;clearTimeout(moveTimer);
     moveTimer=setTimeout(async()=>{try{const result=await dex.searchMoves(term,loaded);if(filters.move===term)loaded={...loaded,moveData:result};}catch{if(filters.move===term)loaded={...loaded,moveData:{term,known:new Set(),matches:new Set()}};}finally{if(movePending===term)movePending=null;if(result.isConnected)paint();}},300);
   }
   let unknown=0;
   const rows=mons.filter(m=>{
     const q=filters.query.trim().toLowerCase();
     if(q&&!m.name.toLowerCase().includes(q)&&!(m.owner||'').toLowerCase().includes(q))return false;
     if(filters.availability!=='all'&&m.availability!==filters.availability)return false;
     if(filters.mega==='only'&&!m.isMega||filters.mega==='exclude'&&m.isMega)return false;
     if(filters.min!==''&&(m.points==null||m.points<Number(filters.min))||filters.max!==''&&(m.points==null||m.points>Number(filters.max)))return false;
     if(requiresDex()){const ok=dex.matches(m,filters,loaded);if(ok===null)unknown++;return ok===true;}
     return true;
   });
   rows.sort((a,b)=>filters.sort==='name'?a.name.localeCompare(b.name):filters.sort==='low'?(a.points??9999)-(b.points??9999)||a.name.localeCompare(b.name):filters.sort==='stat'?(dex.stat(b,filters.stat,loaded)??-1)-(dex.stat(a,filters.stat,loaded)??-1)||a.name.localeCompare(b.name):(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name));
   result.replaceChildren();
   message.textContent=loading||movePending?'Loading Pokémon reference data…':rows.length+' matching Pokémon'+(unknown?' · '+unknown+' entries lack the required reference data':'');
   if(!rows.length){childrenEmpty(result,loading?'Loading filters…':'No matching Pokémon',unknown?'Some reference data is unavailable; unknown entries are not guessed.':'Change your search or filters.');return;}
   const grid=el('div','fa-grid');
   for(const m of rows.slice(0,limit)){
     const tile=el('article','fa-tile'),head=el('div','fa-tile-head');const glyph=icon(m.availability,m.name);if(window.SBL.pokemon.animationAllowed()){const preview=btn('',()=>{},'fa-motion-preview');preview.setAttribute('aria-label','Preview animation for '+m.name);preview.setAttribute('aria-pressed','false');preview.append(glyph);head.append(preview);}else head.append(glyph);head.append(el('strong','',m.name));
     const details=el('div','fa-tile-meta');details.append(el('span','',m.points==null?'Unpriced':m.points+' pts'),tag(m.availability==='available'?'Available':m.availability==='taken'?'Rostered':'Unverified',m.availability));
     tile.append(head,details);
     if(m.owner)tile.append(el('p','muted small',m.owner));
     if(filters.stat){const value=dex.stat(m,filters.stat,loaded);if(value!==null)tile.append(el('p','small',filters.stat.toUpperCase()+': '+value));}
     const star=btn(watched().includes(m.name)?'★ Watching':'☆ Watch',()=>{toggleWatch(m.name);star.textContent=watched().includes(m.name)?'★ Watching':'☆ Watch';},'watch-button');tile.append(star);grid.append(tile);
   }
   result.append(grid);
   if(rows.length>limit)result.append(btn('Show more ('+(rows.length-limit)+' remaining)',()=>{limit+=120;state.limit=limit;paint();}));
 }
 paint();
}
function renderFixtureUploader(root,info,mapper){
 if(!canLeagueAdmin()||!info?.writeAvailable||info.league?.leagueId!==s.leagueId)return;
 const scope=currentScope(),league=info.league.leagueId,season=info.season.id,manual=window.SBL.fixtureManual,old=info.rounds||[];
 const editor=el('details','fixture-editor-disclosure fixture-admin-editor'),summary=el('summary','fixture-admin-summary'),title=el('div');
 title.append(el('strong','','Update fixtures'),el('span','small muted','Import or replace selected weeks'));summary.append(title,tag('Admin only'));editor.append(summary);
 const body=el('section','fixture-admin-body');
 body.append(el('h3','','Import a revised schedule'),el('p','muted small','Only uploaded weeks are replaced. Other weeks remain unchanged. Replay results and MVP voting records are protected.'));
 const steps=el('div','fixture-import-steps');for(const [n,t] of [['1','Import'],['2','Review'],['3','Publish']]){const step=el('span','fixture-import-step');step.append(el('b','',n),el('span','',t));steps.append(step);}body.append(steps);
 const activate=n=>[...steps.children].forEach((x,i)=>x.dataset.active=String(i+1===n));
 const valid=()=>canLeagueAdmin()&&currentScope()===scope&&s.view==='season'&&editor.isConnected;
 const file=el('input'),zone=el('label','fixture-upload-zone'),filename=el('span','small muted','Excel, CSV, TSV or TXT (up to 5 MB)');
 file.type='file';file.accept='.xlsx,.xls,.csv,.tsv,.txt';file.setAttribute('aria-label','Choose fixture file');zone.append(el('strong','','Choose fixture file'),filename,file);body.append(zone);
 const paste=el('details','fixture-paste'),area=el('textarea','fixture-textarea');area.rows=8;area.maxLength=200000;area.placeholder='Week,Home,Away\nWeek 2,Franchise A,Franchise B';area.setAttribute('aria-label','Fixture schedule text');paste.append(el('summary','','Paste or edit fixture text'),area);body.append(paste);
 const csv=rounds=>['Week,Home,Away',...rounds.flatMap(r=>r.matches.map(m=>[r.week,m.home,m.away].map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')))].join('\n');
 const status=el('p','fixture-import-status small muted');status.setAttribute('role','status');
 const preview=el('div','fixture-import-preview');preview.hidden=true;
 let plan=null,busy=false,reading=false,version=0;
 const message=(t,error=false)=>{status.textContent=t;status.dataset.error=String(error);};
 const edit=btn('Edit current fixture',()=>{if(!valid()||busy)return;version++;reading=false;file.value='';area.value=csv(old);paste.open=true;invalidate();});
 const reset=btn('Clear import',()=>{if(!valid()||busy)return;version++;reading=false;file.value='';area.value='';filename.textContent='Excel, CSV, TSV or TXT (up to 5 MB)';invalidate();});
 const review=btn('Review changes',()=>{if(!valid()||busy||reading)return;try{plan=manual.prepareImport(manual.parseText(area.value).rounds,old,info.participants||[],mapper);paint();}catch(e){invalidate();paste.open=true;message(safeMsg(e),true);}});
 const publish=btn('Publish changes',async()=>{
  if(!valid()||busy||!plan||!plan.added.length&&!plan.removed.length)return;
  busy=true;sync();activate(3);message('Publishing fixture...');
  try{const response=await fetch('/api/pilot/fixture-editor/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:season,rounds:plan.rounds,mode:'correct',previousRounds:old})});const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Publication not confirmed');s.data={};renderedViews.clear();readCache.clear();if(valid()){await refreshView(true);note('Fixture published: '+result.matchCount+' matches.');}}catch(e){if(valid()){activate(2);message(safeMsg(e),true);}}finally{busy=false;sync();}
 },'small-button primary-action');
 function sync(){review.disabled=busy||reading||!area.value.trim();publish.disabled=busy||reading||!plan||(!plan.added.length&&!plan.removed.length);file.disabled=busy;area.disabled=busy;edit.disabled=busy||!old.length;reset.disabled=busy;}
 function invalidate(){plan=null;preview.hidden=true;preview.replaceChildren();publish.hidden=true;activate(1);message(area.value.trim()?'Ready to review. Nothing has been published.':'Choose a file or paste a fixture.');sync();}
 function paint(){
  preview.replaceChildren();preview.hidden=false;activate(2);
  preview.append(el('h3','','Review schedule'),el('p','small muted',plan.rounds.length+' weeks · '+plan.rounds.reduce((n,r)=>n+r.matches.length,0)+' matches'));
  const stats=el('div','fixture-preview-counts');for(const [name,n] of [['Imported weeks',plan.imported.length],['Preserved weeks',plan.preserved.length],['Added matches',plan.added.length],['Removed matches',plan.removed.length]]){const item=el('div','fixture-preview-stat');item.append(el('strong','',String(n)),el('span','small muted',name));stats.append(item);}preview.append(stats);
  if(plan.preserved.length)preview.append(el('p','small','Preserved unchanged: '+plan.preserved.join(', ')));
  if(plan.mappings.length){const d=el('details','fixture-preview-week');d.append(el('summary','','Resolved '+plan.mappings.length+' coach names'));for(const [a,b] of plan.mappings)d.append(el('p','small',a+' → '+b));preview.append(d);}
  for(const w of plan.warnings)preview.append(el('p','fixture-import-warning small',w));
  for(const week of plan.imported){const round=plan.rounds.find(r=>r.week===week),added=plan.added.filter(m=>m.week===week),removed=plan.removed.filter(m=>m.week===week),d=el('details','fixture-preview-week'),head=el('summary');head.append(el('strong','',week),el('span','small muted',round.matches.length+' matches · '+added.length+' added · '+removed.length+' removed'));d.append(head);
   for(const m of round.matches){const row=el('div','fixture-preview-match');row.append(el('span','',m.home),el('span','muted','vs'),el('span','',m.away),tag(added.some(x=>x.home===m.home&&x.away===m.away)?'Added':'Kept'));d.append(row);}
   for(const m of removed){const row=el('div','fixture-preview-match removed');row.append(el('span','',m.home),el('span','muted','vs'),el('span','',m.away),tag('Removed'));d.append(row);}d.open=plan.imported.length===1;preview.append(d);
  }
  publish.hidden=!plan.added.length&&!plan.removed.length;message(publish.hidden?'No changes to publish.':'Review the matchups, then publish when ready.');sync();
 }
 area.addEventListener('input',()=>{version++;reading=false;file.value='';invalidate();});
 file.addEventListener('change',async()=>{if(!valid()||busy)return;const selected=file.files?.[0];if(!selected)return;const token=++version;reading=true;area.value='';invalidate();filename.textContent=selected.name;message('Reading file...');
  try{if(selected.size>5000000)throw Error('Fixture file exceeds 5 MB.');let text;if(/\.xlsx?$/i.test(selected.name)){if(!window.XLSX)throw Error('Excel reader unavailable. Export as CSV.');text=csv(manual.parseWorkbook(window.XLSX.read(await selected.arrayBuffer(),{type:'array'}),window.XLSX).rounds);}else text=await selected.text();if(token!==version||!valid())return;if(text.length>200000)throw Error('Fixture text exceeds import limit.');area.value=text;reading=false;invalidate();review.click();}catch(e){if(token===version&&valid()){reading=false;invalidate();message(safeMsg(e),true);}}
 });
 const actions=el('div','toolbar fixture-import-actions');actions.append(edit,reset,review,publish);body.append(el('p','small muted','Use Week,Home,Away columns or week headings and Team A vs Team B. Existing mapped coach names are accepted.'),status,preview,actions);editor.append(body);root.append(editor);invalidate();
}
function renderSeason(root,data){
 const rounds=data.rounds||[];
 root.append(heading('Fixtures & results'));
 
 if(canLeagueAdmin()&&data.editor?.writeAvailable&&data.editor.league?.leagueId===s.leagueId&&data.editor.season?.id===data.season?.id)renderFixtureUploader(root,data.editor,data.fixtureMapper);
 if(!rounds.length){childrenEmpty(root,'No published fixtures yet.','Once your commissioner publishes fixtures they will appear here.');root.dataset.covenantAnchor='fixture-next';return;}
 const state=uiState('season'),wrap=el('section','fixture-schedule'),weeks=el('div','fixture-weeks'),stage=el('div','fixture-stage');
 const teamMap=new Map((data.rosters?.teams||[]).map(t=>[t.franchiseName,t]));
 const active=activeAssignment()?.franchiseName;
 const conference=name=>{const group=data.ladder?.groups?.find(g=>['a','b'].includes(g.code)&&g.standings?.some(t=>t.team===name));return group?.code||teamMap.get(name)?.franchise?.conference||null;};
 const crossover=m=>window.SBL.laminaCatalogue.interconference(conference(m.home),conference(m.away));
 const resultFor=(r,m)=>data.results?.find(x=>x.week===r.week&&x.home===m.home&&x.away===m.away)||null;
 const firstPending=rounds.findIndex(r=>r.matches.some(m=>!resultFor(r,m)));
 let selected=firstPending<0?rounds.length-1:firstPending;
 const remembered=rounds.findIndex(r=>r.week===state.week);
 if(remembered>=0&&state.manualWeek)selected=remembered;
 const label=r=>/^week\b/i.test(r.week)?r.week:'Week '+r.week;
 const top=el('div','fixture-week-head'),title=el('div','fixture-week-title'),prev=btn('‹',()=>select(selected-1,true),'fixture-arrow'),next=btn('›',()=>select(selected+1,true),'fixture-arrow'),current=btn('Current week',()=>{state.manualWeek=false;select(firstPending<0?rounds.length-1:firstPending,false);},'small-button');
 prev.setAttribute('aria-label','Previous week');next.setAttribute('aria-label','Next week');top.append(title,append(el('div','fixture-week-arrows'),current,prev,next));
 const chooseTeam=(name,winner)=>{const node=el('div','fixture-team'+(winner?' fixture-winner':''));node.append(franchiseCrest(teamMap.get(name),name),spiritUI.appendMark(el('strong','',name),teamMap.get(name)?.spirit));return node;};
 const weekName=el('h3'),progress=el('p','small muted'),crossoverSummary=el('span','fixture-crossover-summary');
 title.append(weekName,progress,crossoverSummary);title.setAttribute('aria-live','polite');
 const exportButton=btn('Export PNG',()=>window.LaminaRosterTools.fixtureDialog({league:data.league?.leagueName||s.leagueName,season:data.season?.name||seasonText(),week:label(rounds[selected]),matches:rounds[selected].matches.map(m=>({...m,result:resultFor(rounds[selected],m),inter:crossover(m),homeColour:teamMap.get(m.home)?.colour,awayColour:teamMap.get(m.away)?.colour})),active,resultsKnown:Array.isArray(data.results)}));
 top.append(exportButton);
 const renderWeek=i=>{
   const round=rounds[i],matches=el('div','fixture-grid'),results=round.matches.map(m=>resultFor(round,m));
   for(const [idx,m] of round.matches.entries()){
     const result=results[idx],mine=[m.home,m.away].includes(active),inter=crossover(m),tile=btn('',()=>void openWorkspaceAnalysis(data,a=>a.fixture({home:m.home,away:m.away,week:round.week,result,inter,resultsKnown:Array.isArray(data.results)})),'fixture-card fixture-detail-trigger'+(mine?' fixture-own':'')+(inter?' fixture-interconference':''));if(inter)tile.append(el('span','fixture-crossover-label','Interconference'));
     const middle=el('div','fixture-score'+(result?' fixture-final':''));middle.append(el('strong','',result?result.homeScore+' : '+result.awayScore:'vs'));
     if(result)middle.append(el('small','','Final'));
     const body=el('div','fixture-teams');body.append(chooseTeam(m.home,result?.winner===m.home),middle,chooseTeam(m.away,result?.winner===m.away));tile.append(body);tile.setAttribute('aria-label','View matchup: '+m.home+' vs '+m.away+(inter?' · Interconference':''));tile.append(el('span','fixture-view-hint','Match details ›'));
     const opponent=mine?teamMap.get(m.home===active?m.away:m.home):null;
     if(mine&&opponent?.franchise?.franchiseId){
       const stack=el('div','fixture-prep-stack'),prepare=btn('Prepare matchup',()=>{const state=uiState('prep');state.fixtureTarget={seasonId:data.season?.id,opponentId:opponent.franchise.franchiseId,week:round.week};setView('prep');},'small-button fixture-prepare');
       stack.append(tile,prepare);matches.append(stack);
     }else matches.append(tile);
   }
   return matches;
 };
 const switcher=window.LaminaSeasonHub.createWeekSwitcher({stage,render:renderWeek,onCommit:i=>{
   const round=rounds[i],completed=round.matches.filter(m=>resultFor(round,m)).length,cross=round.matches.filter(crossover).length;
   if(i===(firstPending<0?rounds.length-1:Math.min(firstPending+1,rounds.length-1)))stage.dataset.covenantAnchor='fixture-next';else delete stage.dataset.covenantAnchor;
   weekName.textContent=label(round);progress.textContent=completed+' of '+round.matches.length+' verified results';
   crossoverSummary.textContent=cross?(cross===round.matches.length?'Interconference round':cross+' interconference '+(cross===1?'game':'games')):'';
 }});
 const select=(i,manual=false)=>{
   if(i<0||i>=rounds.length)return;selected=i;state.week=rounds[i].week;if(manual)state.manualWeek=true;
   prev.disabled=i===0;next.disabled=i===rounds.length-1;
   for(const [idx,b] of [...weeks.children].entries())b.setAttribute('aria-pressed',String(idx===i));
   switcher.show(i);
 };
 for(const [i,r] of rounds.entries())weeks.append(btn(label(r),()=>select(i,true),'fixture-week-button'));
 wrap.append(weeks,top,stage);root.append(wrap);select(selected);
}

function renderLadder(root,data){
 root.append(heading('Conference standings','Play-ins are determined by overall finalist seeds.'));
 const groups=data.groups||[],teams=new Map((data.signatureTeams||[]).map(t=>[t.franchiseName,t]));
 if(data.status==='no_active_season'||!groups.length){childrenEmpty(root,'No published ladder yet.','The active season requires published participating franchises and fixtures.');return;}
 if(data.unverifiedMatches||data.unreadableReplayCount||data.partialReplayIndex)root.append(el('div','alert','Some fixtures or replays cannot yet be verified. Missing results are not treated as losses or draws.'));
 if(data.manualCorrections)root.append(el('p','small muted',data.manualCorrections+' imported manual differential corrections applied.'));
 const diff=t=>(t.differential>0?'+':'')+fmt(t.differential),pct=t=>t.winPercent==null?'N/A':t.winPercent.toFixed(1)+'%';
 const identity=t=>{const wrap=el('div','ladder-identity'),copy=el('div','ladder-identity-copy');wrap.append(franchiseCrest(teams.get(t.team),t.team));copy.append(spiritUI.appendMark(el('strong','ladder-team-label',t.team),teams.get(t.team)?.spirit));if(t.finalsPlace){const status=el('div','ladder-status');status.append(tag(t.playIn?'Play-in':'Finals'),el('small','muted',t.finalsSeed?'Seed '+t.finalsSeed:''));copy.append(status);}wrap.append(copy);return wrap;};
 const form=t=>{const row=el('span','ladder-form');for(const x of t.recent||[]){const value=String(x);row.append(el('span','ladder-form-mark '+(value.toUpperCase()==='W'?'win':value.toUpperCase()==='L'?'loss':''),value));}if(!row.children.length)row.append(el('span','muted','N/A'));return row;};
 const columns=[['rank','#'],['team','Franchise'],['played','P'],['wins','W'],['losses','L'],['diff','Diff'],['damage','Damage'],['rate','Win %'],['form','Last 4']];
 for(const g of groups){
  const block=card(g.name,g.standings.length+' participating franchises');block.panel.classList.add('ladder-panel','ladder-readable');
  const table=el('table','ladder-table ladder-desktop'),colgroup=el('colgroup'),head=el('thead'),hdr=el('tr'),body=el('tbody');
  for(const [key,label] of columns){colgroup.append(el('col','ladder-col-'+key));const th=el('th','',label);th.scope='col';hdr.append(th);}head.append(hdr);table.append(colgroup,head);
  const phone=el('div','ladder-phone');
  for(const t of g.standings){
   const tr=el('tr',t.finalsPlace?'ladder-finals':''),team=el('td','ladder-team');team.append(identity(t));
   tr.append(el('td','ladder-rank',t.rank),team,el('td','',fmt(t.games)),el('td','',fmt(t.wins)),el('td','',fmt(t.losses)),el('td','ladder-diff',diff(t)),el('td','',fmt(t.damageDealt)),el('td','',pct(t)),append(el('td'),form(t)));body.append(tr);
   const row=el('article','ladder-phone-row'+(t.finalsPlace?' ladder-phone-qualified':'')),top=el('div','ladder-phone-top'),numbers=el('div','ladder-phone-numbers');
   top.append(el('span','ladder-rank',t.rank),identity(t),el('strong','ladder-phone-record',fmt(t.wins)+'–'+fmt(t.losses)));
   for(const [label,value] of [['Played',fmt(t.games)],['Diff',diff(t)],['Damage',fmt(t.damageDealt)],['Win %',pct(t)]]){const cell=el('div');cell.append(el('small','muted',label),el('strong','',value));numbers.append(cell);}
   const recent=el('div','ladder-phone-recent');recent.append(el('small','muted','Last 4'),form(t));row.append(top,numbers,recent);phone.append(row);
  }
  table.append(body);block.panel.append(append(el('div','ladder-scroll ladder-desktop-wrap'),table),phone);root.append(block.panel);
 }
 root.append(el('p','small muted',data.note||'Standings reflect only matched and verified fixture results.'));
}
function statsUtilities(){return {el,append,heading,btn,link,icon,childrenEmpty,pageTabs,animateIn,uiState,tag,card,fmt,canSiteAdmin};}
// Two independent routes, one navigation destination. Do not reset the
// existing stats or prep state on entry from the companion route.
function renderStats(root,data){window.LaminaStatsUI.render(root,data,statsUtilities());appendDiscoveryMark(root,'stats');}
let analysisRequest=0;
async function openWorkspaceAnalysis(data,open){
 const requestId=++analysisRequest,scope=currentScope(),view=s.view,renderId=s.renderId,seasonId=data.season?.id;
 const valid=()=>requestId===analysisRequest&&scope===currentScope()&&view===s.view&&renderId===s.renderId;
 note('Loading analysis…');
 let performance=null;
 try{const p=await detailedStats();if(p.season?.id===seasonId)performance=p;}catch{/* roster and fixture details remain available */}
 if(!valid())return;
 note('');
 const rosters=data.rosters||data;
 const analysis=window.LaminaStatsUI.createAnalysis({performance,rosters,ladder:data.ladder},statsUtilities());
 open(analysis);
}
function franchiseCrest(team,name){
 const names=window.LaminaStatsUI.crestNames(team);
 const node=el('span','franchise-crest');node.setAttribute('aria-hidden','true');node.dataset.crestSprites=JSON.stringify(names);node.dataset.crestLabel=name||'?';
 paintCrest(node,names,name);window.LaminaChampionships?.frame(node,team?.spirit?.championships);return node;
}
function paintCrest(node,names,name){
 const fallback=()=>{window.LaminaVisibleSprites?.unregister(node);node.replaceChildren(el('span','ladder-initial',String(name||'?').slice(0,1).toUpperCase()));};
 window.LaminaVisibleSprites?.unregister(node);
 const candidates=[...new Set(names.flatMap(mon=>window.SBL?.pokemon?.staticSpriteUrlCandidates?.(mon)||[]))];
 if(!candidates.length){fallback();return;}
 const img=el('img','franchise-crest-img');img.alt='';img.loading='lazy';img.decoding='async';let i=0;
 img.addEventListener('error',()=>{if(img.parentNode!==node)return;if(++i<candidates.length)img.src=candidates[i];else fallback();});node.replaceChildren(img);img.src=candidates[0];if(names[0])window.LaminaVisibleSprites?.register(node,names[0]);
}
function renderReplayReprocess(root,info){
 const scope=currentScope(),leagueId=info.league.leagueId,seasonId=info.season.id;
 const items=[...new Map(info.replayWeeks.map(x=>[x.replayId,x])).values()];
 const p=card('Reprocess season replays','Refresh derived statistics with active parser v'+info.parser.version+'. Fixture weeks, winner and MVP ballots are preserved. Failed replays retain their original records.');
 const report=el('div','replay-import-report'),status=el('p','small muted',items.length+' replay(s) in the active season'),start=btn('Reprocess all replays',run,'primary-action'),stop=btn('Stop after current batch',()=>{cancelled=true;stop.disabled=true;});
 let cancelled=false,running=false;stop.hidden=true;start.disabled=!items.length;report.setAttribute('aria-live','polite');
 const valid=()=>scope===currentScope()&&s.view==='admin'&&s.subview==='replays'&&p.panel.isConnected;
 async function run(){
  if(running||!valid()||!confirm('Reprocess all '+items.length+' current-season replays using parser v'+info.parser.version+'?'))return;
  running=true;cancelled=false;start.disabled=true;stop.hidden=false;stop.disabled=false;report.replaceChildren();let saved=0,failed=0,done=0,downloadMs=0,writeMs=0;const started=performance.now();
  try{for(let i=0;i<items.length;i+=3){if(cancelled||!valid())break;
   const chunk=items.slice(i,i+3);
   try{
    const r=await fetch('/api/pilot/replay-import/'+encodeURIComponent(leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'reprocess-batch',seasonId,parserSha:info.parser.sha,confirm:true,items:chunk.map(m=>({replayId:m.replayId,previousWeek:m.week??null,previousOverride:!!m.weekOverride}))})});
    const x=await r.json();if(!r.ok||x.batch!==true||!Array.isArray(x.results)||x.results.length!==chunk.length||x.results.some((y,j)=>y.replayId!==chunk[j].replayId))throw Error(x.error||'Batch outcome not confirmed; refresh before retrying');
    downloadMs+=Number(x.timing?.downloadMs)||0;writeMs+=Number(x.timing?.writeMs)||0;
    for(let j=0;j<chunk.length;j++){
     const m=chunk[j],y=x.results[j];
     if(y.skipped){cancelled=true;continue;}
     done++;
     if(y.status===200&&y.saved&&y.reprocessed)saved++;
     else{failed++;report.append(el('p','small muted',(m.p1||'Unknown player')+' vs '+(m.p2||'Unknown player')+': '+safeMsg(y.error||'Reprocessing not confirmed')));}
    }
    if(x.stopped)cancelled=true;
   }catch(e){cancelled=true;report.append(el('p','alert','Batch outcome needs verification: '+safeMsg(e)+'. Refresh before retrying.'));}
   status.textContent=done+' / '+items.length+' processed · '+saved+' saved · '+failed+' failed';
  }}finally{running=false;start.disabled=false;stop.hidden=true;if(saved||cancelled){readCache.clear();renderedViews.clear();}status.textContent=done+' / '+items.length+' confirmed · '+saved+' saved · '+failed+' failed · '+((performance.now()-started)/1000).toFixed(1)+'s elapsed · '+(downloadMs/1000).toFixed(1)+'s download · '+(writeMs/1000).toFixed(1)+'s validation/write';if(valid())note((cancelled?'Reprocessing stopped: ':'Reprocessing finished: ')+saved+' saved, '+failed+' failed. Refresh to check saved records before retrying.');}
 }
 p.panel.append(status,start,stop,report);root.append(p.panel);
}
function renderReplays(root,data){
 const replays=data.replays||[];
 root.append(heading('Replays',seasonText()));
 
 if(canLeagueAdmin()){
   const info=data.importInfo,p=card('Import Showdown replay','Paste replay links. Lamina identifies the franchises and fixture automatically.');
   if(info?.calendarWriteAvailable){
     const form=el('form','replay-calendar'),label=el('label'),date=el('input'),save=el('button','small-button','Save start date'),hint=el('p','small muted','Week 1 starts at midnight UTC on this date. Every seven days starts a new week. Existing results are unchanged.');
     const league=info.league.leagueId,season=info.season.id;let previous=info.startDate??null;
     date.type='date';date.required=true;date.min='2000-01-01';date.max='2100-12-31';date.value=previous||'';label.textContent='Season start date';label.append(date);save.type='submit';form.append(label,save,hint);p.panel.append(form);
     form.addEventListener('submit',async e=>{e.preventDefault();if(save.disabled||s.leagueId!==league||s.view!=='admin'||s.subview!=='replays')return;save.disabled=true;date.disabled=true;
       try{const response=await fetch('/api/pilot/replay-import/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'set-season-start',seasonId:season,startDate:date.value,previousStartDate:previous})});const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Save failed');previous=result.startDate;s.data={};renderedViews.clear();readCache.clear();hint.textContent='Saved: '+previous+' (UTC). Future imports use this date.';note('Season start date saved.');}catch(err){note(safeMsg(err),true);}finally{save.disabled=false;date.disabled=false;}
     });
   }
   if(!info?.writeAvailable)p.panel.append(el('p','muted small',!info?'Replay import service unavailable.':!info.writesEnabled?'Replay writes are disabled in the deployed Worker.':!info.season?'No active season.':'Active parser unavailable: '+info.parser.status));
   else{
     const scope={leagueId:info.league.leagueId,seasonId:info.season.id};
     const form=el('form','replay-link-form'),input=el('textarea'),report=el('div','replay-import-report'),submit=el('button','small-button','Import replays');
     input.value=uiState('admin').pendingReplayLinks||'';input.addEventListener('input',()=>{uiState('admin').pendingReplayLinks=input.value;});
     input.required=true;input.rows=4;input.maxLength=10000;input.placeholder='Paste Showdown replay links, one per line';input.setAttribute('aria-label','Showdown replay links');
     submit.type='submit';report.setAttribute('aria-live','polite');form.append(input,submit,report);p.panel.append(form);
     const owner=currentScope();
     const valid=()=>currentScope()===owner&&s.leagueId===scope.leagueId&&s.view==='admin'&&s.subview==='replays';
     window.LaminaDiscordCompanion?.inbox(root,{league:scope.leagueId,seasonId:scope.seasonId,kind:'replay',onReview:entry=>{
      if(!valid()||input.disabled)return;const url=entry.payload.url;const links=new Set(input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean));links.add(url);input.value=[...links].join('\n');input.dispatchEvent(new Event('input'));input.focus();input.scrollIntoView({block:'center',behavior:'smooth'});
     }});

     async function send(replay,week){
       const response=await fetch('/api/pilot/replay-import/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:scope.seasonId,replay,...(week?{week}:{})})});
       const result=await response.json();
       if(response.ok&&(result.saved===true||result.alreadyPresent===true)){s.data={};renderedViews.clear();readCache.clear();return result;}
       return {...result,saved:false};
     }
     const reportKey='replay-import-report:'+scope.seasonId,ui=uiState('admin');
     const addLine=(message,kind)=>{const row=el('div','import-report-line '+kind,message);report.append(row);return row;};
     for(const item of ui[reportKey]||[])addLine(item.message,item.kind);
     const record=(message,kind)=>{(ui[reportKey]||(ui[reportKey]=[])).push({message,kind});addLine(message,kind);};
     form.addEventListener('submit',async e=>{
       e.preventDefault();if(!valid()||submit.disabled)return;
       const links=[...new Set(input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
       if(!links.length||links.length>30){note('Enter between 1 and 30 replay links.',true);return;}
       submit.disabled=true;input.disabled=true;report.replaceChildren();ui[reportKey]=[];let saved=0,existing=0,failed=0,ambiguous=0;
       const remaining=[];
       try{
         for(const replay of links){
           if(!valid())break;
           try{
             const result=await send(replay);
             if(result.saved){saved++;record('Saved · '+result.home+' vs '+result.away+' · '+result.week,'success');}
             else if(result.alreadyPresent){existing++;record('Already imported · '+result.replayId,'success');}
             else if(result.candidates?.length){
               ambiguous++;remaining.push(replay);
               const row=addLine(replay+' · '+(result.error||'Choose week'),'pending'),select=el('select'),retry=el('button','small-button','Import this match');retry.type='button';
               for(const m of result.candidates)select.append(new Option(m.week+' · '+m.home+' vs '+m.away,m.week));
               select.setAttribute('aria-label','Choose fixture week');
               retry.addEventListener('click',async()=>{if(!valid()||retry.disabled||submit.disabled)return;retry.disabled=true;try{const r=await send(replay,select.value);if(!r.saved&&!r.alreadyPresent)throw Error(r.error||'Import not confirmed');row.replaceChildren(el('span','',r.alreadyPresent?'Already imported · '+r.replayId:'Saved · '+r.home+' vs '+r.away+' · '+r.week));(ui[reportKey]||(ui[reportKey]=[])).push({message:row.textContent,kind:'success'});input.value=input.value.split(/\r?\n/).filter(x=>x.trim()!==replay).join('\n');ui.pendingReplayLinks=input.value;ambiguous--;if(!ambiguous&&valid())await refreshView(true);note('Replay confirmed. Stats and ladder updated.');}catch(err){note(safeMsg(err),true);retry.disabled=false;}});
               row.append(select,retry);
             }else{failed++;remaining.push(replay);record(replay+' · '+(result.error||'Import failed'),'error');if(result.code==='MAPPING_REQUIRED'){const issues=ui.mappingIssues||{};for(const item of result.mappingIssues||[])issues[item.username.toLowerCase()]=item;ui.mappingIssues=issues;const jump=btn('Resolve Showdown accounts',()=>{s.data={};readCache.clear();renderedViews.clear();setView('users');void refreshView(true);});report.append(jump);}}
           }catch(err){failed++;remaining.push(replay);record(replay+' · '+safeMsg(err),'error');}
         }
         if(valid()){input.value=remaining.join('\n');ui.pendingReplayLinks=input.value;record(saved+' saved · '+(existing?existing+' already imported · ':'')+failed+' failed · '+ambiguous+' need a week','summary');if(!ambiguous&&(saved||existing)){await refreshView(true);note(saved+' replay(s) imported'+(existing?' · '+existing+' already present':'')+'.');}}
       }finally{submit.disabled=false;input.disabled=false;}
     });
   }
   root.append(p.panel);
   if(info?.writeAvailable&&info.replayAdminAvailable)renderReplayReprocess(root,info);
 }
 if(data.partial)root.append(el('div','alert','Only part of the replay index is shown. Full historical paging remains to be implemented.'));
 const list=el('div','directory replay-directory');
 for(const replay of replays){
   const p=el('div','item-row');p.style.cursor='default';
   const name=el('div','replay-identity');const date=new Date(replay.createdAt);append(name,el('span','name',replay.replayId),el('span','detail-text',replay.createdAt&&Number.isFinite(date.getTime())?date.toLocaleString('en-AU'):'Date unavailable'));
   const actions=el('div','row-right');
   const info=data.importInfo;
   const meta=info?.replayWeeks?.find(x=>x.replayId===replay.replayId);
   if(canLeagueAdmin()&&meta){
     const playerA=typeof meta.p1==='string'&&meta.p1.trim()?meta.p1:'Player unavailable',playerB=typeof meta.p2==='string'&&meta.p2.trim()?meta.p2:'Player unavailable';
     const matchup=el('strong','replay-player-matchup',playerA+' vs '+playerB);name.prepend(matchup);
   }
   if(canLeagueAdmin()&&info?.replayAdminAvailable&&meta){
     name.append(el('span','detail-text',(meta.week??'Unassigned')+' · '+(meta.weekOverride?'Manual':'Auto')));
     const scope=currentScope(),select=el('select'),weeks=[...new Set((info.matches||[]).map(m=>m.week))];
     select.setAttribute('aria-label','Replay fixture week');select.append(new Option('Select week',''));
     for(const w of weeks)select.append(new Option(w,w));select.value=String(meta.week??'');
     let pending=false;
     async function change(action,extra={}){
       if(pending||currentScope()!==scope||s.view!=='admin'||s.subview!=='replays')return;
       pending=true;for(const control of actions.querySelectorAll('button,select'))control.disabled=true;
       try{const response=await fetch('/api/pilot/replay-import/'+encodeURIComponent(info.league.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action,seasonId:info.season.id,replayId:replay.replayId,previousWeek:meta.week,previousOverride:meta.weekOverride,...extra})});const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Replay change not confirmed');s.data={};renderedViews.clear();readCache.clear();if(currentScope()===scope){await refreshView(true);note(result.deleted?'Replay deleted.':result.reprocessed?'Replay reprocessed using v'+result.parserVersion+'.':'Replay week updated.');}}catch(err){if(currentScope()===scope)note(safeMsg(err),true);}finally{pending=false;for(const control of actions.querySelectorAll('button,select'))control.disabled=false;}
     }
     actions.append(select,btn('Save week',()=>{if(select.value)void change('set-replay-week',{week:select.value});else note('Select a fixture week.',true);},'small-button'));
     if(meta.weekOverride)actions.append(btn('Auto',()=>void change('set-replay-week',{auto:true}),'small-button'));
     if(info.writeAvailable)actions.append(btn('Reprocess',()=>{if(confirm('Reprocess this replay with v'+info.parser.version+'? Existing fixture and MVP votes will remain.'))void change('reprocess-replay',{confirm:true,parserSha:info.parser.sha});},'small-button'));
     actions.append(btn('Delete replay',()=>{if(confirm('Delete this replay and its contribution to results and stats? Fixture and MVP votes remain.'))void change('delete-replay');},'small-button'));
   }
   if(/^[a-z0-9-]{5,180}$/i.test(replay.replayId)&&!replay.replayId.startsWith('__')){
     const a=link('Open replay ↗','https://replay.pokemonshowdown.com/'+replay.replayId);
     a.target='_blank';a.rel='noopener noreferrer';actions.append(a);
   }
   p.append(name,actions);list.append(p);
 }
 if(!replays.length)childrenEmpty(list,'No replay records yet.','There are no current season replay entries in the D1 snapshot.');
 root.append(list);
}
function renderPrep(root,data){
 const coach=()=>!!data.team?.activeFranchise?.franchiseId&&data.team?.league?.leagueId===s.leagueId&&data.team?.season?.id===data.rosters?.season?.id&&data.team?.season?.myParticipationStatus==='participating'&&(data.rosters?.teams||[]).some(t=>t.franchise?.franchiseId===data.team.activeFranchise.franchiseId&&t.franchise.participation==='participating');
 if(!coach()&&!canSiteAdmin()){root.append(el('p','muted','Match Prep is available to participating coaches.'));return;}
 const scope=currentScope();
 window.SBL.laminaPrep.render(root,data,{el,append,card,btn,icon,tag,link,openMonPicker,request,persistPreference,scope,canPrep:()=> (coach()||canSiteAdmin())&&scope===currentScope()&&s.view==='prep',canAudit:()=>canSiteAdmin()&&scope===currentScope()&&s.view==='prep',valid:()=>scope===currentScope()&&s.view==='prep',notes:()=>renderPrepNotes(data),state:uiState('prep'),openProfile:(mon,team)=>void openWorkspaceAnalysis({...data,season:data.rosters?.season},a=>a.profile(mon,team))});
}
function renderPrepNotes(data){
 const synced=data.note?.source==='cloudflare-d1'&&data.note.seasonId===data.team?.season?.id;
 const noteCard=card('Private planning notes',synced?'Private to your account, league and active season.':'D1 sync unavailable. An unsynced local fallback is available.');
 const textarea=el('textarea');textarea.rows=10;textarea.placeholder='Matchup ideas, potential threats, bring lists…';
 textarea.setAttribute('aria-label','Personal match preparation notes');
 textarea.maxLength=10000;
 textarea.style.cssText='width:100%;background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:13px;resize:vertical';
 const capturedScope=currentScope(),capturedLeague=s.leagueId,capturedSeason=data.team?.season?.id;
 const localKey=notesKey()+'|'+(capturedSeason||'none');
 const localNote=store.get(localKey,'');
 textarea.value=synced?data.note.content:localNote;
 const feedback=el('p','small muted',
   synced?(data.note.content?'Synced from D1.':localNote?'A local draft is available to restore.':'No saved notes yet.'):
   'D1 notes unavailable. Local draft only; do not mistake this for an account save.');
 const save=btn('Save private notes',async()=>{
   if(capturedScope!==currentScope()||!capturedSeason)return;
   const content=textarea.value;
   save.disabled=true;feedback.textContent='Saving private notes…';
   try{
     const response=await fetch('/api/pilot/personal/notes/'+encodeURIComponent(capturedLeague),{
       method:'PUT',credentials:'same-origin',cache:'no-store',
       headers:{'content-type':'application/json','accept':'application/json'},
       body:JSON.stringify({content,seasonId:capturedSeason})
     });
     const result=await response.json().catch(()=>({}));
     if(!response.ok||result.source!=='cloudflare-d1'||result.leagueId!==capturedLeague||result.seasonId!==capturedSeason)
       throw Error(result.error||'Note save was not confirmed');
     store.set(localKey,content);
     feedback.textContent='Saved securely to your D1 account for '+(result.seasonName||'this season')+'.';
   }catch(error){
     const localSaved=store.set(localKey,content);
     feedback.textContent='D1 save failed: '+(error.message||'unknown')+'. '+(localSaved?'A local unsynced copy is preserved.':'Your browser could not save a backup.');
   }finally{save.disabled=false;}
 });
 noteCard.panel.append(textarea);if(synced&&localNote&&localNote!==data.note.content)noteCard.panel.append(btn('Restore local draft',()=>{textarea.value=localNote;feedback.textContent='Local draft restored. Save to sync.';}));noteCard.panel.append(save,feedback);return noteCard.panel;
}
async function readMvpJson(response){
 const type=response.headers.get('content-type')||'';
 if(!/^application\/(?:json|[^;]+\+json)(?:\s*;|$)/i.test(type)){
   throw Error(response.status===401||response.status===403?'MVP session or access verification failed. Sign in again if needed.':'MVP service returned an unexpected response (HTTP '+response.status+'). Retry loading ballots. Your saved votes are unchanged.');
 }
 try{return await response.json();}catch{throw Error('MVP service returned incomplete data (HTTP '+response.status+'). Retry loading ballots.');}
}
async function readUpdatedMvp(scope,data){
 const owner=currentScope(),snapshot=s.data;
 readCache.clear();renderedViews.clear();
 const fresh=await request('/api/pilot/mvp/'+encodeURIComponent(scope.leagueId));
 if(owner!==currentScope()||snapshot!==s.data||fresh.league?.leagueId!==scope.leagueId||fresh.season?.id!==scope.seasonId||!Array.isArray(fresh.matches))throw Error('MVP scope changed');
 Object.assign(data,fresh);return fresh;
}
async function submitMvp(scope,operation,match,extra,control){
 if(s.leagueId!==scope.leagueId||!['my-team','admin'].includes(s.view)||s.userPreview&&operation!=='coach-ballot')return;
 control.disabled=true;
 try{
   const response=await fetch('/api/pilot/mvp/'+encodeURIComponent(scope.leagueId),{
     method:'POST',credentials:'same-origin',headers:{'content-type':'application/json',accept:'application/json'},
     body:JSON.stringify({operation,seasonId:scope.seasonId,week:match.week,home:match.home,away:match.away,...extra})
   });
   const body=await response.json().catch(()=>({}));
   if(!response.ok||body.saved!==true)throw Error(body.error||'MVP change was not confirmed');
   if(s.leagueId===scope.leagueId&&(s.view==='my-team'||s.view==='admin')){
    if(['coach-ballot','admin-ballot'].includes(operation)){readCache.clear();renderedViews.clear();note('Ballot saved.');}
    else{await refreshView(true);note('MVP change saved in D1.');}
   }return true;
 }catch(e){if(s.leagueId===scope.leagueId&&(s.view==='my-team'||s.view==='admin'))note('MVP change failed: '+safeMsg(e),true);return false;}
 finally{control.disabled=false;}
}
// Shared, keyboard-accessible sprite picker. Only names from the caller's
// server-provided candidates can be selected; large FA lists render in pages.
function openMonPicker({title,candidates,selected=[],multiple=false,blocked=[],onApply}){
 const opener=document.activeElement,owner=currentScope(),choices=new Map();
 for(const item of candidates||[]){const x=typeof item==='string'?{name:item}:item;if(x?.name&&!choices.has(x.name))choices.set(x.name,x);}
 const draft=new Set(selected.filter(n=>choices.has(n))),disabled=new Set(blocked);
 const d=el('dialog','lamina-mon-picker'),header=el('div','mon-picker-header'),h=el('h3','',title),search=el('input'),grid=el('div','mon-picker-grid'),status=el('p','small muted'),footer=el('div','mon-picker-footer');
 h.id='mon-picker-title';d.setAttribute('aria-labelledby',h.id);
 const cancel=btn('Close',()=>d.close());header.append(h,cancel);
 search.type='search';search.placeholder='Search Pokémon';search.setAttribute('aria-label','Search Pokémon');
 const pageSize=60;let limit=pageSize;
 const more=btn('Show more',()=>{limit+=pageSize;paint();});
 const clear=btn('Clear selection',()=>{draft.clear();if(!multiple){finish([]);return;}paint();});
 const apply=btn('Apply selection',()=>finish([...draft]),'primary-action');
 function finish(values){if(currentScope()===owner&&opener?.isConnected)onApply(values);d.close();}
 function paint(focusName=null){
  const scroll=grid.scrollTop;grid.replaceChildren();const q=search.value.trim().toLowerCase(),rows=[...choices.values()].filter(x=>x.name.toLowerCase().includes(q));
  status.textContent=(multiple?draft.size+' selected · ':'')+rows.length+' Pokémon';
  for(const x of rows.slice(0,limit)){
   const tile=btn('',()=>{if(!multiple){finish([x.name]);return;}if(draft.has(x.name))draft.delete(x.name);else if(draft.size<80)draft.add(x.name);paint(x.name);},'mon-picker-tile');
   tile.disabled=disabled.has(x.name);tile.setAttribute('aria-pressed',String(draft.has(x.name)));
   tile.setAttribute('aria-label',x.name+(tile.disabled?' already selected in another slot':''));
   tile.append(icon('taken',x.name),el('strong','',x.name));if(x.points!=null)tile.append(el('small','muted',x.points+' pts'));grid.append(tile);if(x.name===focusName)tile.focus({preventScroll:true});
  }
  if(!rows.length)grid.append(el('p','muted small','No matching Pokémon.'));
  grid.scrollTop=scroll;more.hidden=rows.length<=limit;apply.textContent='Apply '+draft.size+' selected';
 }
 search.addEventListener('input',()=>{limit=pageSize;grid.scrollTop=0;paint();});
 footer.append(clear,more);if(multiple)footer.append(apply);
 d.append(header,search,status,grid,footer);document.body.append(d);
 d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();},{once:true});
 paint();d.showModal();search.focus();
}
function selectedSprite(name,placeholder='Choose Pokémon'){
 const content=el('span','selected-sprite-content');
 if(name)content.append(icon('taken',name),el('strong','',name));else content.append(el('span','mon-picker-plus','+'),el('span','',placeholder));
 return content;
}
function mvpWeek(w){return /^week\b/i.test(String(w))?String(w):'Week '+w;}
function mvpDialog(title){const d=el('dialog','stat-dialog roster-tools-dialog mvp-focus-dialog'),head=el('div','stat-dialog-head'),body=el('div','stat-dialog-body');head.append(el('h2','',title),btn('Close',()=>d.close()));d.append(head,body);d.setAttribute('aria-label',title);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,body};}
function mvpMatchRow(m,status,action,onClick){
 const row=btn('',onClick,'mvp-inbox-row'),copy=el('span','mvp-inbox-copy'),right=el('span','mvp-inbox-action');
 copy.append(el('small','muted',mvpWeek(m.week)),el('strong','',m.home+' vs '+m.away));right.append(el('small','muted',status),el('span','mvp-inbox-cta',action+' ›'));row.append(copy,right);return row;
}
function renderMvp(root,data,{review=false}={}){
 const matches=data.matches||[],write=data.writeAvailable===true&&data.readOnly===false;
 const scope={leagueId:data.league.leagueId,seasonId:data.season?.id},role=review?'admin':'coach',owner=currentScope();
 const existing=m=>m.ownBallots?.find(b=>b.role===role),eligibleMatches=matches.filter(m=>review?m.canAdminVote:m.canCoachVote);
 const visible=eligibleMatches.filter(m=>!data.automaticVoting||m.completed||m.releasedAt||existing(m)).sort((a,b)=>Number(!!existing(a)||!a.votingOpen)-Number(!!existing(b)||!b.votingOpen));
 const pending=visible.filter(m=>m.votingOpen&&!existing(m)),history=visible.filter(m=>!pending.includes(m));
 const nav=el('div','mvp-private-tabs'),body=el('div','mvp-inbox'),state=uiState(s.view),stateKey=review?'mvpReviewFilter':'mvpCoachFilter';
 const modes=[['pending','To vote ('+pending.length+')'],['history','History ('+history.length+')'],...(!review?[['results','Released results']]:[])];
 let mode=modes.some(x=>x[0]===state[stateKey])?state[stateKey]:pending.length?'pending':history.length?'history':'pending';
 root.append(heading(review?'Your reviews':'Your MVP votes',pending.length?pending.length+' awaiting your vote':'You’re up to date'),nav,body);
 if(!write)root.append(el('p','small muted','Voting is currently read-only.'));
 for(const [id,label] of modes){const b=btn(label,()=>{mode=id;paint();});b.dataset.mode=id;nav.append(b);}
 function paint(){
  state[stateKey]=mode;for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));body.replaceChildren();
  if(mode==='results'){
   const list=el('div','mvp-tally');if(data.totalsStatus==='limit_exceeded')list.append(el('p','muted','Totals unavailable: result limit exceeded.'));
   else if(!data.totals?.length)list.append(el('p','muted','No results released yet.'));
   else for(const [i,r] of data.totals.entries()){const line=el('div','mvp-tally-row');line.append(el('span','muted',String(i+1)),icon('taken',r.name),el('strong','',r.name),el('small','muted',r.firsts+' firsts'),el('strong','',r.points+' pts'));list.append(line);}
   body.append(list);for(const m of matches.filter(x=>x.releasedAt))body.append(mvpMatchRow(m,'Released','Result',()=>showBallot(m,true)));return;
  }
  const rows=mode==='pending'?pending:history;
  if(!rows.length){childrenEmpty(body,mode==='pending'?'No votes due':'No past votes',mode==='pending'?'Verified completed games appear here.':'Submitted and closed ballots appear here.');return;}
  for(const m of rows)body.append(mvpMatchRow(m,m.releasedAt?'Released':existing(m)?'Submitted':m.votingOpen?'Awaiting vote':'Closed',m.votingOpen&&write?(existing(m)?'Edit':'Vote'):'View',()=>showBallot(m)));
 }
 function showBallot(m,resultOnly=false){
  if(owner!==currentScope()||!root.isConnected)return;
  const {d,body:detail}=mvpDialog(m.home+' vs '+m.away),saved=existing(m),candidates=review?m.adminCandidates:m.candidates;
  detail.append(el('p','small muted',mvpWeek(m.week)+' · '+(review?'Independent review':'Coach ballot')));
  if(!resultOnly){
   const picks=['firstPick','secondPick','thirdPick'].map(k=>saved?.[k]||'');
   const allowed=review?m.canAdminVote:m.canCoachVote;
   const editable=write&&allowed&&m.votingOpen&&!m.releasedAt&&Array.isArray(candidates)&&candidates.length>=3;
   if(m.candidateSource==='awaiting_verified_participants'&&!m.releasedAt)detail.append(el('p','small muted','Verified match participants unavailable. Ask a league admin to review the replay.'));
   const form=el('form','lamina-ballot-form'),slots=el('div','ballot-slots'),footer=el('div','ballot-footer'),hint=el('span','small muted'),submit=el('button','primary-action',saved?'Update ballot':'Save ballot');submit.type='submit';
   function paintSlots(){slots.replaceChildren();for(let i=0;i<3;i++){const slot=el('div','ballot-slot'),pick=btn('',()=>openMonPicker({title:'Choose '+(3-i)+' point Pokémon',candidates,selected:picks[i]?[picks[i]]:[],blocked:picks.filter((n,j)=>n&&j!==i),onApply:v=>{picks[i]=v[0]||'';paintSlots();}}),'ballot-pick-button');pick.disabled=!editable;pick.setAttribute('aria-label','Choose '+(3-i)+' point Pokémon');pick.append(selectedSprite(picks[i]));slot.append(el('span','ballot-rank',String(3-i)+' points'),pick);slots.append(slot);}
    const ready=new Set(picks).size===3&&picks.every(n=>candidates.includes(n));submit.disabled=!editable||!ready;hint.textContent=picks.filter(Boolean).length+' of 3 selected';}
   paintSlots();form.append(slots);if(editable){footer.append(hint,submit);form.append(footer);}
   form.addEventListener('submit',async e=>{e.preventDefault();if(!editable||submit.disabled||owner!==currentScope())return;const submitted=[...picks],ok=await submitMvp(scope,role+'-ballot',m,{picks:submitted},submit);
    if(!ok||owner!==currentScope()||!root.isConnected)return;
    // Confirmed write: update only this inbox, preserving tab and page position.
    m.ownBallots=[...(m.ownBallots||[]).filter(b=>b.role!==role),{role,firstPick:submitted[0],secondPick:submitted[1],thirdPick:submitted[2]}];
    if(d.open)d.close();
    const repaint=()=>{if(owner!==currentScope()||!root.isConnected)return;const scroll=window.scrollY;root.replaceChildren();renderMvp(root,data,{review});window.scrollTo({top:scroll,behavior:'instant'});};
    repaint();
    try{await readUpdatedMvp(scope,data);repaint();}catch{if(owner===currentScope())note('Ballot saved. Latest server counts unavailable; refresh if needed.');}});detail.append(form);
  }
  if(m.result?.length){detail.append(el('h3','','Released result'));for(const r of m.result)detail.append(smallLine(r.name,r.points+' pts'));}
  else if(resultOnly)detail.append(el('p','muted','No released result available.'));
 }
 paint();
}
function renderPrivateMvp(root,data){
 const scope={leagueId:data.league.leagueId,seasonId:data.season?.id},owner=currentScope(),write=data.writeAvailable===true&&!data.readOnly;
 const p=card('Private ballots','Admin only · Unreleased');
 const status=el('p','small muted'),body=el('div','mvp-private-body'),load=btn('Load private ballots',()=>void fetchView(load),'primary-action');
 let currentView=null,reopen=null;
 p.panel.append(status,load,body);root.append(p.panel);
 requestAnimationFrame(()=>{if(valid()&&!load.disabled&&!load.hidden)void fetchView(load);});
 const valid=()=>owner===currentScope()&&s.view==='admin'&&s.subview==='admin-mvp'&&canLeagueAdmin()&&p.panel.isConnected;
 async function fetchView(control){if(!valid())return;control.disabled=true;status.textContent='Loading saved ballots…';try{
   const response=await fetch('/api/pilot/mvp/'+encodeURIComponent(scope.leagueId)+'/private',{credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'},redirect:'error'});
   const view=await readMvpJson(response);
   if(!response.ok||view.private!==true||view.league?.leagueId!==scope.leagueId||view.season?.id!==scope.seasonId)throw Error(view.error||'Private view unavailable');
   if(!valid())return;currentView=view;load.hidden=true;status.textContent=view.ballotCount+' ballots · '+view.ballotCount*6+' points';paint(view);
 }catch(e){if(valid()){status.textContent=safeMsg(e);load.hidden=false;load.textContent='Retry loading ballots';}}finally{control.disabled=false;}}
 function paint(view){
  body.replaceChildren();
  if(view.orphanBallotCount)body.append(el('p','alert',view.orphanBallotCount+' ballots no longer match a published fixture. Excluded from the tally; investigate before release.'));
  const tabs=el('div','mvp-private-tabs'),content=el('div'),state=uiState('admin');let mode=state.mvpPrivateMode||'matches';
  for(const [id,label] of [['matches','Match ballots'],['totals','Season tally']]){const b=btn(label,()=>{mode=id;state.mvpPrivateMode=id;draw();},'small-button');b.dataset.mode=id;tabs.append(b);}
  body.append(tabs,content);
  function draw(){
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));content.replaceChildren();
   if(mode==='totals'){const list=el('div','mvp-tally');for(const [i,r] of view.totals.entries()){const line=el('div','mvp-tally-row');line.append(el('span','muted',String(i+1)),icon('taken',r.name),el('strong','',r.name),el('small','muted',r.firsts+' firsts · '+r.votes+' votes'),el('strong','',r.points+' pts'));list.append(line);}if(!list.children.length)list.append(el('p','muted','No ballots recorded.'));content.append(el('p','small muted','Provisional tally of all stored votes for published fixtures, including partial games. Each ballot contributes six points.'),list);return;}
   const controls=el('div','filter-grid'),week=el('select'),filter=el('select');week.setAttribute('aria-label','Filter week');filter.setAttribute('aria-label','Filter ballot status');
   week.append(new Option('All weeks',''));for(const n of [...new Set(view.matches.map(m=>m.week))])week.append(new Option(/^week\b/i.test(n)?n:'Week '+n,n));
   for(const [v,l] of [['recorded','Played / ballots recorded'],['missing','Missing ballots'],['complete','Complete ballots'],['all','All fixtures']])filter.append(new Option(l,v));
   week.value=state.mvpPrivateWeek||'';filter.value=state.mvpPrivateFilter||'recorded';if(week.selectedIndex<0)week.value='';if(filter.selectedIndex<0)filter.value='recorded';
   controls.append(week,filter);content.append(controls);const list=el('div','mvp-private-matches');content.append(list);
   const paintMatches=()=>{state.mvpPrivateWeek=week.value;state.mvpPrivateFilter=filter.value;list.replaceChildren();const rows=view.matches.filter(m=>(!week.value||m.week===week.value)&&(filter.value==='all'||filter.value==='complete'&&m.progress.complete||filter.value==='missing'&&!m.progress.complete&&(m.completed||m.votingOpen||m.votes.length)||filter.value==='recorded'&&(m.completed||m.votingOpen||m.votes.length)));
    for(const m of rows){
     const count=m.progress.coaches+m.progress.admins;
     const row=mvpMatchRow(m,count+'/3 ballots',m.progress.complete?'View':'Review',()=>openMatch(m));list.append(row);
    }if(!rows.length)list.append(el('p','muted','No matches for this filter.'));};
   function openMatch(m){
     if(!valid())return;const {d,body:detail}=mvpDialog(m.home+' vs '+m.away);detail.classList.add('mvp-focused-match');detail.append(el('p','small muted',mvpWeek(m.week)+' · '+(m.releasedAt?'Released':m.votingOpen?'Open':'Closed')));
     for(const slot of m.coachSlots){const vote=m.votes.find(v=>v.role==='coach'&&v.franchise===slot.franchise),entry=el('section','mvp-private-slot');entry.append(el('strong','',slot.label+' · '+slot.franchise),el('small','muted',vote?'Coach ballot · '+(vote.source==='discord'?'Discord, entered by '+vote.enteredBy:'Website / imported'):'Coach ballot missing'));
      if(vote)entry.append(voteStrip(vote));if(!slot.eligible)entry.append(el('p','small muted','Coach assignment unavailable or ambiguous.'));
      if(write&&m.votingOpen&&slot.eligible&&m.candidates.length>=3)entry.append(btn(vote?'Correct Discord ballot':'Enter Discord vote',()=>{d.close();manualForm(m,slot,vote);}));
      detail.append(entry);
     }
     const admin=m.votes.filter(v=>v.role==='admin');const reviewer=el('section','mvp-private-slot');reviewer.append(el('strong','','Independent reviewer'),el('small','muted',m.reviewerLabel||'Unassigned'));if(!admin.length)reviewer.append(el('p','small muted','Ballot missing.'));for(const vote of admin)reviewer.append(voteStrip(vote));detail.append(reviewer);
     const unresolved=m.votes.filter(v=>v.role==='coach'&&!m.coachSlots.some(x=>x.franchise===v.franchise));if(unresolved.length){const x=el('section','mvp-private-slot');x.append(el('strong','','Unresolved coach ballots'));for(const v of unresolved)x.append(voteStrip(v));detail.append(x);}
     const tally=el('div','mvp-match-tally');tally.append(el('strong','','Match tally'),el('small','muted',m.votes.length*6+' / 18 points'));for(const r of m.totals)tally.append(smallLine(r.name,r.points+' pts'));detail.append(tally);
   }
   week.addEventListener('change',paintMatches);filter.addEventListener('change',paintMatches);paintMatches();
   if(reopen){const m=view.matches.find(x=>x.week===reopen.week&&x.home===reopen.home&&x.away===reopen.away);reopen=null;if(m)openMatch(m);}
  }draw();
 }
 function voteStrip(vote){const box=el('div','mvp-vote-strip');for(const [i,n] of vote.picks.entries()){const item=el('div','mvp-vote-pick');item.append(el('small','muted',String(3-i)+' pts'),icon('taken',n),el('strong','',n));box.append(item);}if(!vote.validPicks||!vote.eligible)box.append(el('p','alert','Check eligibility or replay participants before release.'));const audit=el('details','mvp-vote-audit');audit.append(el('summary','small muted','Submission details'),el('small','muted',vote.submittedAt||''));if(vote.reference)audit.append(el('p','small muted','Reference: '+vote.reference));box.append(audit);return box;}
 function manualForm(m,slot,existing){
  if(!valid())return;const d=el('dialog','stat-dialog roster-tools-dialog'),head=el('div','stat-dialog-head'),form=el('form','stat-dialog-body lamina-ballot-form'),slots=el('div','ballot-slots'),hint=el('p','small muted'),save=el('button','primary-action',existing?'Replace recorded ballot':'Save coach ballot');
  head.append(el('h2','','Discord vote · '+slot.franchise),btn('Close',()=>d.close()));save.type='submit';
  const picks=existing?[...existing.picks]:['','',''];const check=el('label','filter-field'),confirmBox=el('input');confirmBox.type='checkbox';check.append(confirmBox,document.createTextNode(existing?'I confirm this correction replaces the saved coach vote.':'I confirm these are the coach’s submitted votes.'));
  function render(){slots.replaceChildren();for(let i=0;i<3;i++){const pick=btn('',()=>openMonPicker({title:'Choose '+(3-i)+' point Pokémon',candidates:m.candidates,selected:picks[i]?[picks[i]]:[],blocked:picks.filter((n,j)=>n&&j!==i),onApply:v=>{picks[i]=v[0]||'';render();}}),'ballot-pick-button'),wrap=el('div','ballot-slot');pick.append(selectedSprite(picks[i]));wrap.append(el('span','ballot-rank',String(3-i)+' points'),pick);slots.append(wrap);}save.disabled=!confirmBox.checked||new Set(picks).size!==3||!picks.every(n=>m.candidates.includes(n));}
  confirmBox.addEventListener('change',render);form.append(el('p','small muted',m.week+' · '+m.home+' vs '+m.away+' · recorded as the coach, not an extra admin ballot.'),slots,check,hint,save);d.append(head,form);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});
  form.addEventListener('submit',async e=>{e.preventDefault();if(!valid()||save.disabled)return;save.disabled=true;try{const response=await fetch('/api/pilot/mvp/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({operation:'discord-coach-ballot',seasonId:scope.seasonId,week:m.week,home:m.home,away:m.away,franchise:slot.franchise,picks,confirm:true,...(existing?{replace:true,expectedPicks:existing.picks,expectedSubmittedAt:existing.submittedAt}:{})})});const x=await readMvpJson(response);if(!response.ok||x.saved!==true)throw Error(x.error||'Vote not saved');d.close();if(valid()){const scroll=window.scrollY;reopen={week:m.week,home:m.home,away:m.away};body.replaceChildren();currentView=null;note('Discord coach ballot recorded.');await Promise.allSettled([readUpdatedMvp(scope,data),fetchView(load)]);if(valid())window.scrollTo({top:scroll,behavior:'instant'});}}catch(err){hint.textContent=safeMsg(err);render();}});
  render();d.showModal();
 }
}
function renderMvpManagement(root,data){
 if(!canLeagueAdmin()){childrenEmpty(root,'Administrative access unavailable.','');return;}
 if(!data||!Array.isArray(data.matches)){childrenEmpty(root,'MVP data unavailable','Refresh to retry.');return;}
 const state=uiState('admin'),nav=el('div','mvp-private-tabs'),content=el('div','mvp-admin-content'),quick=el('div','mvp-discord-quick-action');
 const modes=[...(data.matches.some(m=>m.canCoachVote)?[['coach','My coach ballots']]:[]),['review','Independent reviews'],['private','Ballots'],['discord','Discord review'],['overview','Match status'],['settings','Settings']];
 let mode=modes.some(x=>x[0]===state.mvpAdminMode)?state.mvpAdminMode:'review';
 const scan=btn('Scan MVP votes',()=>{mode='discord';paint(true);},'primary-action');quick.append(scan);
 const discordPane=el('div'),body=el('div');content.append(discordPane,body);let discordLoaded=false;
 function paint(autoScan=false){state.mvpAdminMode=mode;quick.hidden=mode==='discord';for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  discordPane.hidden=mode!=='discord';body.hidden=mode==='discord';
  if(mode==='discord'){if(!discordLoaded){discordLoaded=true;renderDiscordMvp(discordPane,{leagueAdmin:true,autoScan});}else if(autoScan)discordPane.dispatchEvent(new Event('lamina-discord-start'));return;}
  body.replaceChildren();if(mode==='coach')renderMvp(body,data);else if(mode==='review')renderMvp(body,data,{review:true});else if(mode==='private'){if(canLeagueAdmin())renderPrivateMvp(body,data);}else renderMvpOverview(body,data,{settings:mode==='settings'});
 }
 for(const [id,label] of modes){const b=btn(label,()=>{mode=id;paint();},'small-button');b.dataset.mode=id;nav.append(b);}root.append(quick,nav,content);paint();
}
function renderMvpOverview(root,data,{settings=false}={}){
 const p=card(settings?'Voting settings':'Match status');
 if(!data||!Array.isArray(data.matches)){p.panel.append(el('p','muted','MVP data unavailable.'));root.append(p.panel);return;}
 const write=data.writeAvailable===true&&data.readOnly===false,scope={leagueId:data.league.leagueId,seasonId:data.season?.id};
 const complete=data.matches.filter(m=>m.ballotProgress?.complete).length;
 if(!settings)p.panel.append(el('p','mvp-status-line',complete+' / '+data.matches.length+' games complete · '+data.matches.filter(m=>!m.reviewerAssigned).length+' unassigned'));
 if(settings&&data.reviewerWorkloads?.length){
   const form=el('form','mvp-reviewer-pool'),options=el('div','mvp-reviewer-options'),checks=[];
   form.append(el('h4','','Eligible MVP reviewers'),el('p','small muted','Select the league admins who can award independent MVP votes. Coach votes and submitted ballots are unchanged. After saving, balance reviews by round. Submitted ballots and published results remain assigned.'));
   for(const a of data.reviewerWorkloads){const row=el('label','mvp-reviewer-option'),check=el('input');check.type='checkbox';check.checked=a.selected!==false;check.disabled=!write;checks.push([a.adminId,check]);row.append(check,el('span','',a.label+(a.mine?' (you)':'')),el('small','muted',a.count+' assigned'));const rounds=el('details','mvp-vote-audit');rounds.append(el('summary','small muted','By week'),el('div','small muted',(a.byRound||[]).map(w=>mvpWeek(w.week)+': '+w.count).join(' · ')));row.append(rounds);options.append(row);}
   form.append(options);if(write){const save=el('button','small-button','Save reviewer selection');save.type='submit';form.append(save);form.addEventListener('submit',e=>{e.preventDefault();if(!save.disabled)void submitMvp(scope,'reviewers',{}, {reviewerIds:checks.filter(([,x])=>x.checked).map(([id])=>id),previousReviewerIds:data.reviewerSelection??null},save);});}p.panel.append(form);
 }
 if(!write){const a=data.activation;p.panel.append(el('p','muted',a&&!a.enabled?'MVP writes are disabled.':a&&(!a.auditInstalled||!a.publicationInstalled)?'MVP schema needs setup in Admin Hub.':'Voting is currently unavailable.'));}
 else if(settings)p.panel.append(btn('Balance independent reviews by round',e=>{if(confirm('Rebalance unsubmitted admin assignments separately in each round? Submitted ballots and published results remain unchanged.'))void submitMvp(scope,'assign',{}, {rebalance:true},e.currentTarget);}));
 if(settings&&data.automaticVoting){p.panel.append(el('p','small muted',data.seasonVotingClosed?'Regular-season voting has ended.':'Completed games stay open throughout the regular season.'));if(write&&!data.seasonVotingClosed){const close=btn('End regular-season voting',e=>{if(confirm('End voting for the whole regular season? Existing ballots are preserved and no further edits are allowed.'))void submitMvp(scope,'close-season',{}, {confirm:true},e.currentTarget);});close.disabled=!data.regularSeasonComplete||!data.allBallotsComplete;p.panel.append(close);if(!data.allBallotsComplete)p.panel.append(el('p','small muted','Every game needs two player ballots and one admin ballot before voting can close.'));}}
 if(settings){root.append(p.panel);return;}
 const controls=el('div','filter-grid'),week=el('select'),filter=el('select'),list=el('div','mvp-inbox');
 week.setAttribute('aria-label','Week');filter.setAttribute('aria-label','Match status');week.append(new Option('All weeks',''));for(const w of [...new Set(data.matches.map(m=>m.week))])week.append(new Option(mvpWeek(w),w));
 for(const [v,label] of [['played','Played matches'],['missing','Missing ballots'],['complete','Complete'],['all','All fixtures']])filter.append(new Option(label,v));
 const state=uiState('admin');week.value=state.mvpStatusWeek||'';filter.value=state.mvpStatusFilter||'played';if(week.selectedIndex<0)week.value='';if(filter.selectedIndex<0)filter.value='played';
 controls.append(week,filter);p.panel.append(controls,list);root.append(p.panel);
 function paint(){state.mvpStatusWeek=week.value;state.mvpStatusFilter=filter.value;list.replaceChildren();
 for(const m of data.matches.filter(m=>(!week.value||m.week===week.value)&&(filter.value==='all'||filter.value==='complete'&&m.ballotProgress?.complete||filter.value==='missing'&&!m.ballotProgress?.complete&&(m.completed||m.votingOpen||m.ballotProgress?.coaches||m.ballotProgress?.admins)||filter.value==='played'&&(m.completed||m.votingOpen||m.releasedAt||m.ballotProgress?.coaches||m.ballotProgress?.admins)))){
   const row=el('div','mvp-admin-row'),label=el('div');
   label.append(el('strong','',mvpWeek(m.week)+' · '+m.home+' vs '+m.away),el('p','small muted',m.releasedAt?'Released':(m.votingOpen?'Voting open':data.automaticVoting&&!m.completed?'Awaiting result':'Voting closed')+' · '+(m.reviewerAssigned?'Reviewer: '+(m.reviewerLabel||'Assigned'):'No independent reviewer')));
   const progress=m.ballotProgress||{coaches:0,admins:0};label.append(el('p','small muted',progress.coaches+'/2 player ballots · '+progress.admins+'/1 admin ballot'));
   row.append(label);
   if(write&&!m.releasedAt){
     const controls=el('div','toolbar');
     if(!data.automaticVoting)controls.append(btn(m.votingOpen?'Close':'Open',e=>submitMvp(scope,'window',m,{open:!m.votingOpen},e.currentTarget)));
     if(!m.votingOpen&&(!data.automaticVoting||data.seasonVotingClosed&&m.completed)){const release=btn('Release results',e=>{if(confirm('Release the completed result to league members? Released votes cannot change.'))submitMvp(scope,'release',m,{},e.currentTarget);});release.disabled=!m.ballotProgress?.complete;controls.append(release);}
     row.append(controls);
   }
   list.append(row);
 }
 if(!list.children.length)list.append(el('p','small muted','No matches for this filter.'));}
 week.addEventListener('change',paint);filter.addEventListener('change',paint);paint();
}
// Default-on, disclosed coarse presence. Never collect private contents or inputs.
 let presenceBusy=false,presencePending=false,lastPresence='',lastPulse=0,presenceTimer=null;
 const sharingPresence=()=>!!s.profile?.accountId&&store.get(accountKey('presence-sharing'),'on')!=='off';
 const sharingUsage=()=>sharingPresence();
 let lastUsageKey='',usageEpoch=0;
 const resetUsage=()=>{lastUsageKey='';usageEpoch++;};
 function syncPresenceControl(){
 const control=$('presenceSharing');if(!control)return;
 const enabled=sharingPresence(),description=$('presenceDescription');
 control.hidden=!s.profile?.accountId;control.textContent=enabled?'Turn off':'Turn on';control.setAttribute('aria-label',enabled?'Turn off online activity sharing':'Turn on online activity sharing');control.setAttribute('aria-pressed',String(enabled));
 if(description)description.textContent=enabled?'Your online status and current general section are visible to site admins. General page activity and estimated visible time are retained for 90 days. This preference applies to this browser.':'Activity sharing is off. No new usage samples are recorded from this browser.';
 }
 async function pulsePresence(force=false){
 if(!s.profile?.accountId||!s.leagueId||!sharingPresence()||document.visibilityState!=='visible')return;
 if(presenceBusy){presencePending=true;return;}
 const league=s.leagueId,section=['home','my-team','rosters','draft','free-agency','season','stats','trades','prep','admin','site-admin'].includes(s.view)?s.view:'private';
 const key=league+'|'+section;if(!force&&key===lastPresence&&Date.now()-lastPulse<45000)return;
 const usage=sharingUsage()&&!s.userPreview&&['home','my-team','rosters','draft','free-agency','season','stats','trades','prep'].includes(section),usageKey=s.profile.accountId+'|'+key,epoch=usageEpoch;
 const continuous=usage&&lastUsageKey===usageKey;
 presenceBusy=true;try{
 const r=await fetch('/api/pilot/presence/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'heartbeat',share:true,section,usage,continuous})});
 if(r.ok){lastPresence=key;lastPulse=Date.now();if(epoch===usageEpoch)lastUsageKey=usage&&sharingUsage()&&document.visibilityState==='visible'?usageKey:'';}
 }catch{}finally{presenceBusy=false;if(presencePending){presencePending=false;void pulsePresence();}}
 }
 async function togglePresence(){
 if(!s.profile?.accountId||!s.leagueId)return;
 const on=sharingPresence();
 store.set(accountKey('presence-sharing'),on?'off':'on');resetUsage();syncPresenceControl();
 if(!on){lastPresence='';lastPulse=0;void pulsePresence(true);return;}
 await stopPresence();
 }
 async function stopPresence(){
 if(!s.profile?.accountId||!s.leagueId)return;
 lastPresence='';lastPulse=0;
 while(presenceBusy)await new Promise(r=>setTimeout(r,50));
 if(sharingPresence())return;
 try{await fetch('/api/pilot/presence/'+encodeURIComponent(s.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'stop'})});}catch{}
 }
 function installPresence(){
 if(presenceTimer===null)presenceTimer=setInterval(()=>void pulsePresence(),45000);
 document.addEventListener('visibilitychange',()=>{resetUsage();if(document.visibilityState==='visible')void pulsePresence(true);});
 window.addEventListener('storage',e=>{if(!s.profile?.accountId)return;if(e.key===accountKey('presence-sharing')){resetUsage();syncPresenceControl();if(sharingPresence())void pulsePresence(true);else void stopPresence();}});
 }
 function renderActivitySharing(root){
 if(!s.profile?.accountId)return;
 const privacy=card('Activity sharing'),description=el('p','subtitle'),control=btn('Turn off',()=>void togglePresence());
 description.id='presenceDescription';description.setAttribute('aria-live','polite');
 control.id='presenceSharing';control.setAttribute('aria-describedby','presenceDescription');
 privacy.panel.append(description,control);root.append(privacy.panel);syncPresenceControl();
 }
 function renderSettings(root){
 root.replaceChildren();const scope=currentScope(),league=s.leagueId,state=uiState('settings'),categories=[['appearance','Appearance'],['themes','Themes'],['preferences','Preferences'],['privacy','Privacy']];
 const nav=el('nav','account-section-tabs'),pane=el('div','account-section-content');nav.setAttribute('aria-label','Account sections');root.append(heading('Account'),nav,pane);
 const current=()=>scope===currentScope()&&league===s.leagueId;
 function select(tab){
  if(!current())return;state.accountTab=tab;
  for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.accountTab===tab));
  pane.replaceChildren();const view=el('div','account-section-view');pane.append(view);
  if(tab==='appearance'){
   if(!discoveryAllowed()||!league){childrenEmpty(view,'Appearance unavailable','Open your own league account to manage cosmetics.');return;}
   if(!window.LaminaAccountWardrobe){childrenEmpty(view,'Appearance unavailable','Refresh Lamina to load the wardrobe.');return;}
   window.LaminaAccountWardrobe.render(view,{load:async()=>{const [prefs,group]=await Promise.all([fetchPreferences(league),preferenceService.loadOwnProfile(league)]);return {prefs,profile:group?.profiles?.find(p=>p.own)};},
    save:patch=>victorWait(persistPreference(patch,league),'Appearance save could not be confirmed. Try again.'),isCurrent:()=>current()&&discoveryAllowed(),
    onVerified:prefs=>{if(!current())return;if(prefs.theme&&prefs.theme!==s.theme)setTheme(prefs.theme,false);renderedViews.clear();readCache.clear();},
    spirit:spiritUI,victor:victorUI,legacyBanner:lakeCovenantBanner,initialTab:state.wardrobeTab,onTab:id=>{state.wardrobeTab=id;},onThemes:()=>select('themes')});
  }else if(tab==='themes')renderAccountThemes(view,{scope,league});
  else if(tab==='preferences')renderAccountPreferences(view);
  else renderAccountPrivacy(view,root);
 }
 for(const [key,label] of categories){const b=btn(label,()=>select(key),'section-tab');b.dataset.accountTab=key;nav.append(b);}
 select(categories.some(([k])=>k===state.accountTab)?state.accountTab:'appearance');
}
function renderAccountPreferences(root){
 const shell=el('div','account-layout'),identity=card('Your account'),sprite=card('Pokémon sprites','Choose the sprite style used throughout Lamina.');
 identity.panel.append(smallLine('League',s.leagueName),smallLine('Franchise',activeAssignment()?.franchiseName||'Unassigned'),smallLine('Membership',s.userPreview?'Coach preview':activeMembership()?.role||'Member'),link('Account & sign out','/auth-pilot.html'));
 const choices=el('div','sprite-choice-grid');
 for(const [style,title,description] of [['3d','HOME','Modern artwork'],['2d','Gen 5','Classic pixel sprites']]){
   const b=btn('',()=>{window.SBL.pokemon.setSpriteStyle(style,false);store.set(accountKey('sprite'),style);void persistPreference({spriteStyle:style}).catch(()=>{});refreshWorkspaceSprites();for(const item of choices.children)item.setAttribute('aria-pressed',String(item.dataset.spriteStyle===style));paintMotion();},'sprite-choice');
   b.dataset.spriteStyle=style;b.setAttribute('aria-pressed',String(window.SBL.pokemon.getSpriteStyle()===style));b.append(icon('taken','Pikachu',style),append(el('div'),el('strong','',title),el('small','muted',description)));choices.append(b);
 }
 const motionRow=el('div','account-sprite-motion'),motionHint=el('small','muted'),motionCopy=append(el('div'),el('strong','','Animated sprites'),motionHint);let motionSaving=false;
 const motionToggle=btn('',async()=>{if(!s.profile?.accountId||motionSaving||window.SBL.pokemon.getSpriteStyle()!=='3d')return;const account=s.profile.accountId,prior=window.SBL.pokemon.getAnimatedSprites(),next=!prior;motionSaving=true;
  window.SBL.pokemon.setAnimatedSprites(next);store.set(accountKey('animated-sprites'),next?'on':'off');refreshWorkspaceSprites();paintMotion();motionToggle.disabled=true;
  try{await persistPreference({animatedSprites:next});}catch{if(s.profile?.accountId===account){window.SBL.pokemon.setAnimatedSprites(prior);store.set(accountKey('animated-sprites'),prior?'on':'off');refreshWorkspaceSprites();paintMotion();}}
  finally{motionSaving=false;if(s.profile?.accountId===account)paintMotion();}
 },'small-button account-sprite-switch');
 motionToggle.setAttribute('role','switch');motionToggle.setAttribute('aria-label','Animated sprites');
 function paintMotion(){const home=window.SBL.pokemon.getSpriteStyle()==='3d',enabled=window.SBL.pokemon.getAnimatedSprites();motionToggle.textContent=home?(enabled?'On':'Off'):'Off';motionToggle.setAttribute('aria-checked',String(home&&enabled));motionToggle.disabled=!home||motionSaving;motionHint.textContent=home?'Animate rosters, profile portraits and leaderboard winners; preview Free Agency sprites on hover or tap. Reduced motion and data saver take priority.':'Animated sprites are available in HOME mode. Your HOME preference is preserved.';}
 paintMotion();motionRow.append(motionCopy,motionToggle);
 sprite.panel.append(choices,motionRow);shell.append(identity.panel,sprite.panel);root.append(shell);
}
function renderAccountPrivacy(root,accountRoot){
 renderActivitySharing(root);
 const privacy=card('Personal data');privacy.panel.append(smallLine('Watched Pokémon',String(watched().length)),btn('Clear watchlist and local note cache',()=>{if(!confirm('Clear watchlist and local note cache? D1 notes are unchanged.'))return;store.remove(watchKey());try{const prefix=notesKey()+'|';for(const k of Object.keys(localStorage))if(k.startsWith(prefix))store.remove(k);}catch{}void persistPreference({watchlist:[]}).catch(()=>{});renderedViews.clear();renderSettings(accountRoot);note('Local cache cleared. D1 notes are unchanged.');}));root.append(privacy.panel);
}
function renderAccountThemes(root,{scope,league}){
 const feedback=el('p','account-theme-status');feedback.setAttribute('role','status');root.append(feedback);
 const selection=el('div','account-theme-selection');root.append(selection);let busy=false;
 const valid=()=>scope===currentScope()&&league===s.leagueId;
 async function choose(patch){
  if(busy||!valid()||!root.isConnected)return;busy=true;feedback.textContent='Saving theme…';for(const b of selection.querySelectorAll('button,input'))b.disabled=true;
  try{await victorWait(persistPreference(patch,league),'Theme save could not be confirmed.');const p=await victorWait(fetchPreferences(league));if(!valid()||!p)throw Error('Theme could not be verified');setTheme(p.theme||'snowfall',false);const recent=[s.theme,...accountList('recent').filter(x=>x!==s.theme)].slice(0,12);saveAccountList('recent',recent);void persistPreference({themeRecent:recent},league).catch(()=>{});renderedViews.clear();feedback.textContent='Theme equipped.';}
  catch(e){if(valid())feedback.textContent=safeMsg(e);}
  finally{busy=false;if(valid()&&root.isConnected){render();}}
 }
 function render(){
  selection.replaceChildren();if(verifiedSpirit?.themeChoiceRequired&&spiritPreferenceScope===scope&&!s.userPreview){
   const p=card('Choose your Covenant theme','Preview the three editions before making your permanent choice.'),choices=el('div','spirit-theme-choices');
   for(const t of spiritUI.PALETTES){const tile=el('article','spirit-theme-choice');tile.append(spiritUI.themeSample(t),el('strong','',t.name),el('p','small muted',t.description),btn('Preview',()=>spiritUI.previewTheme(t,{onChoose:id=>void choose({spiritThemeChoice:id})}),'small-button'));choices.append(tile);}p.panel.append(choices);selection.append(p.panel);
  }
  renderPaletteLibrary(selection,{account:true,onSelect:id=>void choose({theme:id})});
 }
 render();
 if(discoveryAllowed()&&league)void fetchPreferences(league).then(()=>{if(valid()&&root.isConnected&&!busy)render();}).catch(()=>{});
}
function renderPaletteLibrary(root,{account=false,onSelect=id=>setTheme(id)}={}){
 const themes=themeList().slice();
 const p=card('Colour themes','Choose your colours and earned editions. The workspace layout stays the same.');
 const group=el('div','theme-groups'),grid=el('div','theme-swatch-grid'),state=uiState(account?'settings':'my-team'),search=el('input','account-cosmetic-search');search.type='search';search.placeholder='Search themes';search.setAttribute('aria-label','Search themes');if(account)search.value=state.themeSearch||'';
 const category=t=>{const id=t.id,g=String(t.group||'').toLowerCase();if(restrictedTheme(id))return 'Earned';
   if(['pikachu','charizard','blastoise','venusaur','gengar','umbreon','lucario'].includes(id)||g==='pokemon')return 'Pokémon';
   if(['cyberpunk-neon','synthwave','vaporwave','glitch','crt'].includes(id)||['cyber','crazy'].includes(g))return 'Experimental';
   if(['galaxy','nebula'].includes(id)||g==='cosmic')return 'Cosmic';
   if(['light','premium'].includes(g)||['paper','ivory','porcelain','snowfall','cloud','linen','sage-light','mint-light','sky-light','lavender-light','rose-light'].includes(id))return 'Light';
   if(['amber','ember','orange','gold','crimson','rose'].includes(id)||['red','orange','yellow'].includes(g))return 'Warm';
   if(['emerald','forest','jade','mint','teal','aqua','matcha'].includes(id)||g==='green')return 'Nature';
   if(['cyan','arctic','deepsea','sky','azure','cobalt','navy','ocean','sapphire','steelblue'].includes(id)||['cyan','blue'].includes(g))return 'Cool';
   if(['pretty','purple','pink'].includes(g)||['sakura','rosepaper','fuchsia','lavender','violet','dusk','indigo'].includes(id))return 'Expressive';return 'Neutral';};
 const groups=['Essentials','All','Favorites','Recent',...new Set(themes.map(category))];let selected=groups.includes(state.themeGroup)?state.themeGroup:account&&groups.includes('Earned')?'Earned':'Essentials';
 const paint=()=>{
   state.themeGroup=selected;for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.group===selected));grid.replaceChildren();
   const fav=accountList('favorites'),recent=accountList('recent');
   const filtered=selected==='Recent'?recent.map(id=>themes.find(t=>t.id===id)).filter(Boolean):themes.filter(t=>selected==='All'||selected==='Favorites'&&fav.includes(t.id)||selected==='Essentials'&&['amber','slate','ivory','emerald','cobalt','violet','paper','snowfall'].includes(t.id)||category(t)===selected);
   const visible=filtered.filter(t=>!search.value||t.name.toLowerCase().includes(search.value.trim().toLowerCase()));
   for(const t of visible){
     const wrap=el('div','theme-swatch-card'),b=btn('',()=>onSelect(t.id),'theme-swatch'),preview=el('span','palette-preview'),nav=el('span','palette-nav'),mock=el('span','palette-body'),a=el('span'),c=el('span');
     const color=(node,key,value)=>{if(/^#[0-9a-f]{6}$/i.test(value||''))node.style.setProperty(key,value);};
     if(isVictorTheme(t.id)&&victorUI?.PATHS.includes(t.edition))preview.dataset.victorSwatch=t.edition;color(preview,'background-color',t.bg);color(preview,'border-color',t.border);color(nav,'background-color',t.accent);color(a,'background-color',t.panel);color(c,'background-color',t.panelAlt);mock.append(a,c);preview.append(nav,mock);
     b.dataset.paletteId=t.id;b.setAttribute('aria-pressed',String(s.theme===t.id));b.setAttribute('aria-label','Use '+t.name+' theme');b.append(preview,el('span','palette-name',t.name));
     const star=btn(fav.includes(t.id)?'★':'☆',()=>{const current=accountList('favorites');const next=current.includes(t.id)?current.filter(id=>id!==t.id):[...current,t.id];const on=next.includes(t.id);saveAccountList('favorites',next);void persistPreference({themeFavorites:next}).catch(()=>{});if(selected==='Favorites')paint();else{star.textContent=on?'★':'☆';star.setAttribute('aria-pressed',String(on));}},'theme-favorite');
     star.setAttribute('aria-label','Favorite '+t.name);star.setAttribute('aria-pressed',String(fav.includes(t.id)));wrap.append(b,star);grid.append(wrap);
   }if(!visible.length)childrenEmpty(grid,'No matching themes','');
 };
 for(const name of groups){const b=btn(name,()=>{selected=name;paint();},'theme-group');b.dataset.group=name;group.append(b);}
 search.addEventListener('input',()=>{if(account)state.themeSearch=search.value;if(search.value.trim())selected='All';paint();});p.panel.append(search,group,grid);root.append(p.panel);paint();
}
async function submitClaimDecision(requestId,decision,control,kind='claim'){
 if(!requestId||!['approve','reject'].includes(decision))return;
 control.disabled=true;
 note((decision==='approve'?'Approving':'Rejecting')+' franchise claim…');
 try{
   const resp=await fetch('/api/pilot/admin/claim-decision/'+encodeURIComponent(s.leagueId),{
     method:'POST',credentials:'same-origin',
     headers:{'content-type':'application/json','accept':'application/json'},
     body:JSON.stringify({requestId,decision,kind})
   });
   const json=await resp.json().catch(()=>({}));
   if(!resp.ok||json.committed!==true||json.leagueId!==s.leagueId)
     throw Error(json.error||'The claim decision was not confirmed');
   note('Franchise request '+json.status+' and recorded in D1.');
   s.data={};await refreshView(true);
 }catch(e){
   note('Claim decision failed: '+(e?.message||'unknown'),true);
 }finally{control.disabled=false;}
}
function renderWeeklyEligibility(root,info){
 if(!info?.weeklyRosters?.length||!info.writesEnabled||info.league?.leagueId!==s.leagueId)return;
 const p=card('Weekly roster eligibility','Confirm the complete roster allowed for a fixture week. This affects replay attribution only, not current ownership or original draft picks.');
 const week=el('select'),team=el('select'),area=el('textarea'),status=el('p','small muted'),form=el('form','roster-txn-form');
 week.setAttribute('aria-label','Fixture week');team.setAttribute('aria-label','Franchise');area.setAttribute('aria-label','Eligible Pokémon, one per line');area.rows=12;area.required=true;area.maxLength=10000;
 for(const r of info.weeklyRosters)week.append(new Option('Week '+r.week,String(r.week)));
 const state=uiState('weekly-eligibility');week.value=state.week||week.options[0].value;
 const selected=()=>info.weeklyRosters.find(r=>String(r.week)===week.value)?.teams.find(t=>t.name===team.value);
 function fillTeams(){const old=team.value||state.team;team.replaceChildren();for(const t of info.weeklyRosters.find(r=>String(r.week)===week.value)?.teams||[])team.append(new Option(t.name,t.name));if([...team.options].some(o=>o.value===old))team.value=old;fill();}
 function fill(){const t=selected();state.week=week.value;state.team=team.value;area.value=(t?.pokemon||[]).join('\n');status.textContent=t?.confirmed?'Confirmed weekly roster':t?.uncertain?'Reconstructed roster needs review. Edit to the actual eligible list.':'Reconstructed from recorded movements. Confirm only if accurate.';save.disabled=!t;}
 const save=el('button','primary-action','Confirm weekly roster');save.type='submit';
 const copy=btn('Use current roster',()=>{const current=info.teams.find(t=>t.name===team.value);if(current){area.value=current.pokemon.join('\n');status.textContent='Current roster copied. Verify it was eligible in this week before confirming.';}});
 const controls=el('div','toolbar');controls.append(week,team,copy);form.append(controls,area,status,save);p.panel.append(form);root.append(p.panel);week.addEventListener('change',fillTeams);team.addEventListener('change',fill);fillTeams();
 form.addEventListener('submit',async e=>{e.preventDefault();const t=selected(),pokemon=area.value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean),scope=info.league.leagueId;if(!t||scope!==s.leagueId||!canLeagueAdmin()||s.view!=='admin'||!pokemon.length)return;
 if(!confirm('Confirm '+t.name+' eligible roster for Week '+week.value+'? This does not change current ownership.'))return;
 save.disabled=true;try{const r=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(scope),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'confirm-week-roster',seasonId:info.season.id,week:Number(week.value),franchise:t.name,pokemon,expectedRevision:t.revision,confirm:true})});const result=await r.json();if(!r.ok||!result.saved)throw Error(result.error||'Confirmation not saved');if(scope===s.leagueId&&s.view==='admin'){s.data={};readCache.clear();renderedViews.clear();await refreshView(true);note('Weekly roster confirmed. Statistics use the updated eligibility.');}}catch(err){status.textContent=safeMsg(err);}finally{save.disabled=false;}
 });
}
function renderRosterEditor(root,info){
 renderWeeklyEligibility(root,info);
 const p=card('Manual roster transactions','Record confirmed trades and Free Agency acquisitions now or for a future fixture week. Trade credits are not deducted automatically.');
 if(!info?.writeAvailable||info.league?.leagueId!==s.leagueId){
   p.panel.append(el('p','muted small',!info?'Roster editor unavailable.':!info.writesEnabled?'Roster writes disabled.':!info.rulesConfigured?'Season roster rules need configuration.':info.status!=='reconciled'?'Restore or reconcile season participation and roster ownership first.':'Published Free Agency pool required.'));root.append(p.panel);return;
 }
 const scope={leagueId:info.league.leagueId,seasonId:info.season.id};
 const form=el('form','roster-txn-form'),kind=el('select'),kindLabel=el('label','txn-label','Transaction type');
 kind.setAttribute('aria-label','Transaction type');
 for(const [value,label] of [['correction','Roster correction'],['free_agency','Free Agency acquisition'],['manual_trade','Confirmed manual trade']])kind.append(new Option(label,value));
 kindLabel.append(kind);form.append(kindLabel);
 const groups=el('div','txn-groups'),fields=[];let editingTrade=null,discordEntry=null,projection=null,projectionError='',projectionLoading=false,projectionRequest=0;
 const timing=el('select'),timingLabel=el('label','txn-label','Effective week');timing.setAttribute('aria-label','Effective week');timingLabel.append(timing);form.append(timingLabel);
 const timingDate=x=>new Date(x).toLocaleString('en-AU',{dateStyle:'medium',timeStyle:'short',timeZone:'Australia/Brisbane'})+' AEST';
 for(const c of info.timing?.choices||[])timing.append(new Option((c.weeksAhead===1?'Next week':'Week after next')+' (Week '+c.week+', '+timingDate(c.effectiveAt)+')',String(c.weeksAhead)));
 const nowOption=new Option('Apply now','now');timing.append(nowOption);
 const editingLabel=el('p','small muted');form.append(editingLabel);
 const discordReviewHint=el('p','small muted');form.append(discordReviewHint);
 const capWarning=q=>(q?.restoreWarnings||[]).map(w=>w.franchise+': restoring '+w.points+' points against a '+w.cap+' point cap ('+w.overBy+' over).').join('\n');
 const reason=el('textarea');reason.required=true;reason.maxLength=500;reason.rows=2;reason.placeholder='Reason or agreed trade reference';reason.setAttribute('aria-label','Transaction reason');
 const submit=el('button','primary-action','Record transaction');submit.type='submit';
 const summary=el('p','small muted'),footer=el('div','ballot-footer');const cancelEdit=btn('Cancel edit',()=>{editingTrade=null;discordEntry=null;kind.disabled=false;kind.value='correction';for(const f of fields){f.team.value='';f.remove=[];f.add=[];}reason.value='';void refreshChoices();});cancelEdit.type='button';footer.append(summary,cancelEdit,submit);
 const monKey=n=>String(n||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'');
 const reserved=new Set((info.pending||[]).flatMap(q=>q.operations.flatMap(o=>[...o.remove,...o.add])).map(monKey));
 const scheduledChoice=()=>kind.value!=='correction'&&timing.value!=='now';
 const pickerChoices=()=>scheduledChoice()?projection:{teams:info.teams.map(t=>({...t,pokemon:t.pokemon.filter(n=>!reserved.has(monKey(n)))})),available:(info.available||[]).filter(m=>!reserved.has(monKey(m.name)))};
 const acquisitionChoices=()=>(pickerChoices()?.available||[]).filter(m=>m.points!=null);
 const outgoingChoices=f=>pickerChoices()?.teams.find(t=>t.name===f.team.value)?.pokemon||[];
 async function refreshChoices(){
   const token=++projectionRequest;projection=null;projectionError='';projectionLoading=false;
   const choice=info.timing?.choices?.find(c=>c.weeksAhead===Number(timing.value));
   if(!scheduledChoice()||!choice){paint();return;}
   projectionLoading=true;paint();
   const query=new URLSearchParams({projection:'1',seasonId:scope.seasonId,weeksAhead:String(choice.weeksAhead),expectedEffectiveAt:choice.effectiveAt});
   if(editingTrade){query.set(editingTrade.status==='effective'?'requeueTradeId':'editTradeId',editingTrade.id);if(editingTrade.revision)query.set('expectedRevision',editingTrade.revision);}
   try{
     const response=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(scope.leagueId)+'?'+query,{credentials:'same-origin',cache:'no-store'});
     const data=await response.json();if(!response.ok)throw Error(data.error||'Projected ownership unavailable');
     if(data.leagueId!==scope.leagueId||data.seasonId!==scope.seasonId)throw Error('Season changed; refresh');
     if(token===projectionRequest)projection=data;
   }catch(e){if(token===projectionRequest)projectionError=safeMsg(e);}
   finally{if(token===projectionRequest){projectionLoading=false;paint();}}
 }
 function selectedList(container,names,placeholder){container.replaceChildren();if(!names.length){container.append(el('p','small muted',placeholder));return;}for(const name of names)container.append(selectedSprite(name));}
 function paint(){
   discordReviewHint.textContent=discordEntry?'Discord request by '+discordEntry.payload.author+' · Verify the sender'+(kind.value==='manual_trade'?' and counterparty agreement':'')+' before saving.':'';
   const trade=kind.value==='manual_trade';fields[1].group.hidden=!trade;groups.classList.toggle('two-franchises',trade);
   for(let i=0;i<2;i++){
     const f=fields[i],other=fields[1-i];
     f.team.querySelectorAll('option').forEach(o=>o.disabled=!!o.value&&trade&&o.value===other.team.value);
     f.removeButton.disabled=!f.team.value||!pickerChoices();f.addButton.hidden=trade;f.addButton.disabled=!f.team.value||!pickerChoices()||(!acquisitionChoices().length&&!f.add.length);
     f.addTitle.textContent=trade?'Receives automatically':'Add Pokémon';
     selectedList(f.removeList,f.remove,'Nothing selected');
     selectedList(f.addList,trade?other.remove:f.add,'Nothing selected');
     f.removeButton.textContent=f.remove.length?'Edit outgoing Pokémon':'Select outgoing Pokémon';
     f.addButton.textContent=f.add.length?'Edit acquisitions':'Select from Free Agency';
   }
   const active=fields.slice(0,trade?2:1),validTeams=active.every(f=>f.team.value)&&(!trade||fields[0].team.value!==fields[1].team.value);
   const validChanges=trade?active.every(f=>f.remove.length):!!(fields[0].remove.length||fields[0].add.length)&&(kind.value!=='free_agency'||!!fields[0].add.length);
   const availableKeys=new Set(acquisitionChoices().map(m=>monKey(m.name)));
   const invalidSelections=!!pickerChoices()&&active.some(f=>{const outgoing=new Set(outgoingChoices(f).map(monKey));return f.remove.some(n=>!outgoing.has(monKey(n)))||(!trade&&f.add.some(n=>!availableKeys.has(monKey(n))));});
   const scheduled=kind.value!=='correction';nowOption.disabled=!!editingTrade;if(nowOption.disabled&&timing.value==='now')timing.value='';const immediate=scheduled&&!editingTrade&&timing.value==='now';timingLabel.hidden=!scheduled;cancelEdit.hidden=!editingTrade&&!discordEntry;kind.disabled=!!editingTrade;editingLabel.textContent=editingTrade?(editingTrade.status==='effective'?'Editing applied movement: saving reverses the original movement now and queues the replacement.':'Editing queued transaction. Current ownership will not change.'):'';if(editingTrade?.restoreWarnings?.length)editingLabel.textContent+=' '+capWarning(editingTrade)+' Replacement must bring the affected roster within its cap.';submit.textContent=editingTrade?.status==='effective'?'Reverse and queue replacement':editingTrade?'Save trade changes':immediate?'Apply now':scheduled?'Queue transaction':'Record correction';submit.disabled=!validTeams||!validChanges||!reason.value.trim()||(scheduled&&!timing.value)||!pickerChoices()||invalidSelections;
   summary.textContent=projectionLoading?'Checking projected ownership…':projectionError|| (invalidSelections?'One or more selections are unavailable at this effective time. Edit the selections or change the week.':immediate?'Changes ownership immediately. Past replay results remain unchanged.':scheduled?(!timing.value?'No future fixture week available. Check the season calendar.':(trade?'Both outgoing selections are exchanged at the chosen week boundary.':'Uses the admin-only projected Free Agency pool for this week. Public ownership stays unchanged until activation.')):'Correction applies immediately.');
 }
 for(let i=0;i<2;i++){
   const group=el('section','txn-franchise'),team=el('select'),label=el('label','txn-label',i?'Second franchise':'Franchise');
   team.setAttribute('aria-label',i?'Second franchise':'Franchise');team.append(new Option('Choose franchise',''));
   for(const t of info.teams)team.append(new Option(t.name,t.name));
   label.append(team);
   const removeList=el('div','txn-selected'),addList=el('div','txn-selected'),addTitle=el('h4','','Add Pokémon');
   const f={group,team,remove:[],add:[],removeList,addList,addTitle};fields.push(f);
   f.removeButton=btn('Select outgoing Pokémon',()=>openMonPicker({title:'Remove from '+team.value,candidates:outgoingChoices(f),selected:f.remove,multiple:true,onApply:v=>{f.remove=v;paint();}}));
   f.addButton=btn('Select from Free Agency',()=>openMonPicker({title:scheduledChoice()?'Projected Free Agents · '+(timing.options[timing.selectedIndex]?.text||''):'Currently available Free Agents',candidates:acquisitionChoices(),selected:f.add,multiple:true,onApply:v=>{f.add=v;paint();}}));
   team.addEventListener('change',()=>{f.remove=[];f.add=[];paint();});
   const out=el('div','txn-side'),incoming=el('div','txn-side');out.append(el('h4','','Remove / send Pokémon'),removeList,f.removeButton);incoming.append(addTitle,addList,f.addButton);
   group.append(label,out,incoming);groups.append(group);
 }
 kind.addEventListener('change',()=>{discordEntry=null;for(const f of fields){f.remove=[];f.add=[];}void refreshChoices();});timing.addEventListener('change',()=>void refreshChoices());
 reason.addEventListener('input',paint);const reasonLabel=el('label','txn-label','Transaction reason');reasonLabel.append(reason);
 form.append(groups,reasonLabel,footer);p.panel.append(form);paint();
 window.LaminaDiscordCompanion?.inbox(root,{league:scope.leagueId,seasonId:scope.seasonId,kind:'trade',onReview:entry=>{
  if(s.leagueId!==scope.leagueId||s.view!=='admin'||reason.disabled)return;
  if(editingTrade&&!confirm('Replace the current transaction edit?'))return;
  editingTrade=null;discordEntry=entry;const proposal=entry.proposal;kind.value=entry.payload.trade.kind;kind.disabled=false;
  for(let i=0;i<fields.length;i++){const f=fields[i],o=proposal?.operations?.[i];f.team.value=o?.franchise||'';f.remove=proposal?.complete?[...(o?.remove||[])]:[];f.add=proposal?.complete&&kind.value==='free_agency'?[...(o?.add||[])]:[];}
  reason.value=proposal?.complete?'Discord request by '+entry.payload.author:'';
  timing.value='';void refreshChoices();form.scrollIntoView({block:'start',behavior:'smooth'});note(proposal?.complete?'Transaction prefilled. Verify the coaches, Pokémon and effective week before confirming.':'Choose exact Pokémon manually. The original Discord request needs review.');
 }});

 form.addEventListener('submit',async e=>{
   e.preventDefault();if(submit.disabled||s.leagueId!==scope.leagueId||s.view!=='admin')return;
   const trade=kind.value==='manual_trade';
   const operations=fields.slice(0,trade?2:1).map((f,i)=>({franchise:f.team.value,remove:[...f.remove],add:[...(trade?fields[1-i].remove:f.add)]}));
   const preview=operations.map(o=>o.franchise+': remove '+(o.remove.join(', ')||'none')+'; add '+(o.add.join(', ')||'none')).join('\n');
   if(!confirm((editingTrade?.status==='effective'?'Reverse the already-applied movement now and queue this replacement? Past replay results will not change.':editingTrade?'Save these changes to the queued transaction?':kind.value==='correction'?'Apply this roster correction now?':timing.value==='now'?'Apply this confirmed movement now? Current rosters and Free Agency will update immediately.':'Queue this movement for '+timing.options[timing.selectedIndex]?.text+'?')+'\n'+preview+(capWarning(editingTrade)?'\n\nHistorical restoration warning:\n'+capWarning(editingTrade)+'\nThe restored roster will temporarily exceed the cap. The queued replacement must comply. Confirm restoration?':'')))return;
   submit.disabled=true;for(const control of form.querySelectorAll('button,input,select,textarea'))control.disabled=true;
   try{
     const response=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:scope.seasonId,kind:kind.value,reason:discordEntry?(reason.value.slice(0,440)+' [Discord '+discordEntry.message+']'):reason.value,operations,...(kind.value==='correction'?{}:timing.value==='now'&&!editingTrade?{applyNow:true,confirm:true}:{weeksAhead:Number(timing.value),expectedEffectiveAt:info.timing?.choices?.find(c=>c.weeksAhead===Number(timing.value))?.effectiveAt}),...(editingTrade?.status==='effective'?{action:'requeue',transactionId:editingTrade.id,expectedRevision:editingTrade.revision,confirm:true,acknowledgedRestorationCaps:editingTrade.restoreWarnings||[]}:editingTrade?{editTradeId:editingTrade.id,expectedRevision:editingTrade.revision}:{})})});
     const result=await response.json();if(!response.ok||result.saved!==true)throw Error(result.error||'Transaction not confirmed');
     if(discordEntry){await window.LaminaDiscordCompanion?.handled(scope.leagueId,scope.seasonId,discordEntry).catch(()=>{});discordEntry=null;}
     if(s.leagueId===scope.leagueId&&s.view==='admin'){s.data={};await refreshView(true);note(result.status==='queued'?'Movement queued for Week '+result.effectiveWeek+(editingTrade?.status==='effective'?'. Original movement reversed.':'. Admin Free Agency updated; current rosters unchanged.'):kind.value==='correction'?'Roster correction recorded.':'Movement applied now.');}
   }catch(err){if(s.leagueId===scope.leagueId&&s.view==='admin')note('Roster transaction failed: '+safeMsg(err),true);}
   finally{for(const control of form.querySelectorAll('button,input,select,textarea'))control.disabled=false;paint();}
 });
 async function cancelMovement(q){
  const applied=q.status==='effective';if(!confirm((applied?'Reverse and cancel this completed movement? Current rosters will be restored where safe. Past replay results remain unchanged.':'Cancel this queued movement? It will not affect ownership.')+(applied&&capWarning(q)?'\n\nHistorical restoration warning:\n'+capWarning(q)+'\nThe restored roster will remain over the cap until corrected. Confirm restoration?':'')))return;
  try{const response=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'cancel',transactionId:q.id,expectedRevision:q.revision,seasonId:scope.seasonId,confirm:true,acknowledgedRestorationCaps:q.restoreWarnings||[]})});const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Cancellation not confirmed');if(s.leagueId===scope.leagueId&&s.view==='admin'){s.data={};await refreshView(true);note(applied?'Movement reversed and cancelled.':'Queued movement cancelled.');}}catch(err){if(s.leagueId===scope.leagueId&&s.view==='admin')note('Cancellation failed: '+safeMsg(err),true);}
 }
 async function applyMovementNow(q,control){
  if(!confirm('Apply this '+(q.kind==='manual_trade'?'trade':'Free Agency movement')+' now instead of Week '+q.week+'? Current rosters and Free Agency update immediately. Past replay results remain unchanged.'))return;
  control.disabled=true;
  try{const response=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'apply-now',transactionId:q.id,expectedRevision:q.revision,seasonId:scope.seasonId,confirm:true})});const result=await response.json();if(!response.ok||!result.saved||result.status!=='effective')throw Error(result.error||'Immediate application not confirmed');if(s.leagueId===scope.leagueId&&s.view==='admin'){s.data={};await refreshView(true);note('Movement applied now. Rosters and Free Agency updated.');}}catch(err){if(s.leagueId===scope.leagueId&&s.view==='admin')note('Could not apply movement: '+safeMsg(err),true);}finally{control.disabled=false;}
 }
 function beginEdit(q){
  editingTrade=q;discordEntry=null;kind.value=q.kind;for(let i=0;i<fields.length;i++){const f=fields[i],o=q.operations[i];f.team.value=o?.franchise||'';f.remove=[...(o?.remove||[])];f.add=q.kind==='manual_trade'?[]:[...(o?.add||[])];}
  reason.value=q.reason||'Confirmed trade';const choice=(info.timing?.choices||[]).find(c=>c.effectiveAt===q.effectiveAt);timing.value=choice?String(choice.weeksAhead):q.status==='effective'?String(info.timing?.choices?.[0]?.weeksAhead||''):'';void refreshChoices();form.scrollIntoView({block:'start',behavior:'smooth'});
 }
 const queued=card('Queued movements','Recorded now, effective at the selected fixture week. Apply immediately, edit or cancel before activation.');
 if(!info.pending?.length)queued.panel.append(el('p','small muted','No queued movements.'));
 for(const q of info.pending||[]){const row=el('div','txn-franchise');row.append(el('strong','',(q.kind==='manual_trade'?'Trade':'Free Agency')+' · Week '+q.week),el('p','small muted',timingDate(q.effectiveAt)+(q.overdue?' · Overdue, awaiting activation or review':'')));
  for(const o of q.operations)row.append(el('p','small',o.franchise+': sends '+(o.remove.join(', ')||'none')+'; receives '+(o.add.join(', ')||'none')));
  const apply=btn('Apply now',()=>applyMovementNow(q,apply),'primary-action');row.append(apply,btn(q.kind==='free_agency'?'Edit acquisition':'Edit trade',()=>beginEdit(q)),btn(q.kind==='free_agency'?'Delete queued acquisition':'Delete queued trade',()=>cancelMovement(q)));queued.panel.append(row);
 }
 const applied=card('Applied movements','Current-season trades and Free Agency acquisitions. Requeue restores original ownership now and schedules the replacement. Deleting reverses and cancels the movement; audit records are retained.');
 if(!info.applied?.length)applied.panel.append(el('p','small muted','No applied movements recorded in this season.'));
 for(const q of info.applied||[]){const row=el('div','txn-franchise');row.append(el('strong','',(q.kind==='free_agency'?'Free Agency':'Trade')+' · '+(q.week?'Week '+q.week:'Previously applied')),el('p','small muted',q.appliedManually?'Applied manually · '+timingDate(q.appliedAt)+(q.scheduledEffectiveWeek?' · Originally scheduled Week '+q.scheduledEffectiveWeek:''):q.createdAt||''));for(const o of q.operations)row.append(el('p','small',o.franchise+': sends '+o.remove.join(', ')+'; receives '+o.add.join(', ')));const edit=btn(q.kind==='free_agency'?'Edit / requeue acquisition':'Edit / requeue trade',()=>beginEdit(q)),remove=btn(q.kind==='free_agency'?'Delete / reverse acquisition':'Delete / reverse trade',()=>cancelMovement(q));edit.disabled=!q.canReverse||!info.timing?.choices?.length;remove.disabled=!q.canReverse;if(q.blockedReason)row.append(el('p','small muted',q.blockedReason));if(capWarning(q))row.append(el('p','small muted',capWarning(q)+' Historical restoration requires acknowledgement. New movements still obey the cap.'));row.append(edit,remove);applied.panel.append(row);}
 if(info.appliedPartial)applied.panel.append(el('p','small muted','Showing the most recent 100 applied movements.'));
 const compare=btn('Compare spreadsheet & rosters',()=>window.LaminaRosterTools.compareDialog({teams:info.teams,available:info.available,pending:info.pending,onReview:suggestion=>{
   if(s.leagueId!==scope.leagueId||s.view!=='admin'||!form.isConnected)return;
   editingTrade=null;discordEntry=null;kind.value=suggestion.kind;for(let i=0;i<fields.length;i++){const f=fields[i],o=suggestion.operations[i];f.team.value=o?.franchise||'';f.remove=[...(o?.remove||[])];f.add=suggestion.kind==='manual_trade'?[]:[...(o?.add||[])];}
   reason.value='Reviewed roster comparison';timing.value='now';void refreshChoices();form.scrollIntoView({block:'start',behavior:'smooth'});
 }}),'small-button');
 p.panel.insertBefore(compare,form);
 root.append(p.panel,queued.panel,applied.panel);
}
function renderParticipationRepair(root,info){
 if(!info||info.league?.leagueId!==s.leagueId||info.status==='complete')return;
 const p=card('Restore season participation','Migration repair: restores missing records only where the roster, fixture and active franchise assignment agree.');
 if(info.status!=='ready'){p.panel.append(el('p','muted',info.reason||'Repair plan unavailable'));root.append(p.panel);return;}
 p.panel.append(el('p','repair-summary',info.candidates.length+' franchises have missing participation records.'));
 const details=el('details','diagnostics');details.append(el('summary','','Review franchises'));
 details.append(el('p','',info.candidates.join(', ')));
 if(info.outsideFixture.length)details.append(el('p','muted','Not changed (outside the fixture): '+info.outsideFixture.join(', ')));
 p.panel.append(details);
 const scope={leagueId:info.league.leagueId,seasonId:info.season.id,revision:info.revision};
 const b=btn('Restore '+info.candidates.length+' participation records',async()=>{
   if(s.leagueId!==scope.leagueId||s.view!=='admin')return;
   if(!confirm('Restore participation for these '+info.candidates.length+' scheduled franchises? Existing statuses and the other franchises will not change.'))return;
   b.disabled=true;
   try{
     const response=await fetch('/api/pilot/admin/participation-repair/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:scope.seasonId,revision:scope.revision,confirm:true})});
     const result=await response.json();
     if(!response.ok||result.saved!==true)throw Error(result.error||'Repair not confirmed');
     if(s.leagueId===scope.leagueId&&s.view==='admin'){s.data={};await refreshView(true);note('Restored '+result.restored+' participation records. Check the updated Data health.');}
   }catch(e){if(s.leagueId===scope.leagueId&&s.view==='admin')note('Repair failed: '+safeMsg(e),true);}finally{b.disabled=false;}
 },'primary-action');p.panel.append(b);root.append(p.panel);
}
function renderMapper(root,data,repair){
 const p=card('Showdown mapper','Link Showdown names and alternate accounts to league members. Saved names are used in every future import, Stats and Ladder.');
 if(!data){p.panel.append(el('p','muted','Mapping service unavailable.'));root.append(p.panel);return;}
 const league=data.league.leagueId,season=data.season.id,owner=currentScope(),state=uiState('admin');
 const accounts=data.accounts||[],aliases=data.aliases||[],known=data.known||[];
 const active=accounts.filter(a=>a.participation==='participating');
 p.panel.append(el('p','small muted',active.length+' participating accounts · '+aliases.length+' saved aliases · '+known.length+' recognized names available to map'));
 if(active.length<accounts.length)p.panel.append(el('p','muted','Some assigned franchises have missing participation or are sitting out. Check the participation status before importing.'));
 const valid=()=>owner===currentScope()&&s.view==='admin'&&s.subview==='users';
 async function save(body,control){if(!valid()||control.disabled)return;control.disabled=true;try{
 const response=await fetch('/api/pilot/admin/showdown-mapper/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:season,...body})});
 const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Mapping not saved');
 s.data={};readCache.clear();renderedViews.clear();if(valid()){await refreshView(true);note(result.added!=null?result.added+' Showdown names saved.':'Mapping updated.');}
 }catch(e){if(valid())note(safeMsg(e),true);}finally{control.disabled=false;}}
 const accountSelect=()=>{const select=el('select');select.append(new Option('Select league account',''));for(const a of accounts)select.append(new Option((a.username||'Unnamed account')+' · '+a.franchiseName+(a.participation==='participating'?'':' ('+(a.participation||'missing participation')+')'),a.userId));return select;};
 if(data.writeAvailable){
 const form=el('form','mapper-form'),names=el('textarea'),select=accountSelect(),submit=el('button','small-button','Save aliases');names.placeholder='Showdown names, one per line or comma separated';names.rows=2;names.required=true;select.required=true;submit.type='submit';form.append(names,select,submit);
 form.addEventListener('submit',e=>{e.preventDefault();void save({operation:'add',userId:select.value,names:names.value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean)},submit);});p.panel.append(form);
 if(known.length){const details=el('details','diagnostics');details.append(el('summary','','Review '+known.length+' recognized names'));for(const k of known)details.append(smallLine(k.username,k.franchiseName+' · '+(k.source==='legacy'?'Imported team map':'Account name')));p.panel.append(details,btn('Auto-map recognized names',e=>save({operation:'auto'},e.currentTarget)));}
 }else p.panel.append(el('p','muted','Mapper writes disabled.'));
 const pending=card('Unmatched replay accounts','Names from recent import failures. Review suggestions and select the correct account.');
 const savedKeys=new Set(aliases.map(a=>a.username.toLowerCase().replace(/[^a-z0-9]/g,'')));
 let count=0;
 for(const issue of Object.values(state.mappingIssues||{})){
 if(savedKeys.has(issue.username.toLowerCase().replace(/[^a-z0-9]/g,''))&&issue.status==='unknown')continue;
 count++;const row=el('div','mapper-row'),label=el('div');label.append(el('strong','',issue.username),el('small','muted',issue.franchiseName?issue.franchiseName+' · '+issue.status:issue.status==='unknown'?'Unmatched account':issue.status));
 row.append(label);
 if(data.writeAvailable&&issue.status==='unknown'){
 const select=accountSelect(),best=issue.suggestions||[];if(best.length&&(!best[1]||best[0].overlap>best[1].overlap)){select.value=best[0].userId;label.append(el('small','muted','Roster suggestion: '+best[0].franchiseName+' ('+best[0].overlap+'/'+best[0].total+' Pokémon)'));}
 select.setAttribute('aria-label','Account for '+issue.username);const b=btn('Save alias',e=>{if(!select.value){note('Choose an account first.',true);return;}void save({operation:'add',userId:select.value,names:[issue.username]},e.currentTarget);});row.append(select,b);
 }pending.panel.append(row);}
 if(!count)pending.panel.append(el('p','muted','No unmatched names recorded in this session. Import replays or enter aliases manually.'));
 pending.panel.append(btn('Return to replay importer',()=>setView('replays')));
 const directory=card('Saved aliases'),search=el('input'),list=el('div','mapper-list');search.type='search';search.placeholder='Search Showdown names or franchises';directory.panel.append(search,list);
 const paint=()=>{list.replaceChildren();const q=search.value.trim().toLowerCase();for(const a of aliases){const account=accounts.find(x=>x.userId===a.userId),name=account?.franchiseName||'No active franchise',user=account?.username||'Unknown account';if(q&&!([a.username,name,user].join(' ').toLowerCase().includes(q)))continue;const row=el('div','mapper-row'),label=el('div');label.append(el('strong','',a.username),el('small','muted',user+' · '+name));row.append(label);if(data.writeAvailable)row.append(btn('Remove',e=>{if(confirm('Remove this saved alias? Imported replay attribution is protected.'))void save({operation:'remove',aliasId:a.id},e.currentTarget);}));list.append(row);}if(!list.children.length)list.append(el('p','muted','No matching saved aliases.'));};search.addEventListener('input',paint);paint();
 root.append(p.panel);if(repair?.status!=='complete')renderParticipationRepair(root,repair);root.append(pending.panel,directory.panel);
}
function renderFinals(root,info,admin){
 root.append(heading(admin?'Finals Setup':'Finals'));
 if(!info){childrenEmpty(root,'Finals unavailable','Refresh to retry.');return;}
 const c=info.config,b=info.bracket,editable=admin&&canLeagueAdmin()&&info.writeAvailable&&info.league.leagueId===s.leagueId,visibilityEditable=admin&&canLeagueAdmin()&&info.visibilityWriteAvailable===true&&info.league.leagueId===s.leagueId,scope=currentScope(),status=el('p','small muted');status.setAttribute('role','status');let busy=false;
 const save=async(p,control)=>{if(!(p.action==='visibility'?visibilityEditable:editable)||scope!==currentScope()||s.view!=='admin'||busy)return;busy=true;control.disabled=true;status.textContent='Saving...';try{const r=await fetch('/api/pilot/finals/'+encodeURIComponent(info.league.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({...p,seasonId:info.season.id,revision:info.revision})});const x=await r.json();if(!r.ok||!x.saved)throw Error(x.error||'Save not confirmed');if(scope===currentScope()){s.data={};readCache.clear();renderedViews.clear();await refreshView(true);note('Finals updated.');}}catch(e){status.textContent=safeMsg(e);}finally{busy=false;control.disabled=false;}};
 if(admin){const visibility=card('Finals visibility','Show or hide the Finals tab in Season for this league. Bracket setup and results are preserved.');const toggle=btn(info.visible===true?'Hide Finals tab':'Show Finals tab',()=>void save({action:'visibility',visible:info.visible!==true},toggle));toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(info.visible===true));toggle.setAttribute('aria-label','Show Finals in Season');toggle.disabled=!visibilityEditable;visibility.panel.append(el('p','small muted',info.visible===true?'Currently visible to league members.':'Currently hidden from Season navigation.'),toggle);if(!visibilityEditable)visibility.panel.append(el('p','small muted','Finals editing is unavailable.'));root.append(visibility.panel,status);}
 if(info.legacyProtected){childrenEmpty(root,'Existing finals protected','Imported finals require reconciliation before replacement.');return;}
 if(c){const p=card('Qualification format',c.mode==='overall'?'Overall ladder':'Conference cut');p.panel.append(metrics([['Qualifiers',String(c.mainDraw+c.playIns),''],['Main bracket',String(c.mainDraw),''],['Play-in matches',String(c.playIns),''],['Direct entry',String(c.mainDraw-c.playIns),'']]));if(c.mode==='conference')p.panel.append(el('p','small muted','Conference A: '+c.conferenceA+' · Conference B: '+c.conferenceB));root.append(p.panel);}
 if(editable&&!b){
  const p=card('Configure finals','Choose the qualifying cut, knockout bracket and play-ins.');const fields=el('div','finals-fields'),mode=el('select'),draw=el('select'),play=el('select'),a=el('input'),bb=el('input'),reseed=el('input'),description=el('p','small muted');
  mode.append(new Option('Overall ladder','overall'),new Option('Per conference','conference'));mode.value=c?.mode||'overall';for(const n of [2,4,8,16,32])draw.append(new Option(String(n),n));draw.value=String(c?.mainDraw||8);
  const field=(label,input)=>{const l=el('label','filter-field',label);l.append(input);fields.append(l);return l;};
  field('Qualification',mode);field('Main bracket size',draw);field('Play-in matches',play);for(const x of [a,bb]){x.type='number';x.min='0';x.max='32';x.step='1';}a.value=String(c?.conferenceA??6);bb.value=String(c?.conferenceB??6);const fa=field('Conference A places',a),fb=field('Conference B places',bb);reseed.type='checkbox';reseed.checked=c?.reseed??true;field('Reseed play-in winners',reseed);
  const describe=()=>{fa.hidden=fb.hidden=mode.value!=='conference';description.textContent=(Number(draw.value)+Number(play.value))+' qualifiers · '+(Number(draw.value)-Number(play.value))+' direct entries';};
  function sync(initial=false){const n=initial?(c?.playIns||0):Number(play.value);play.replaceChildren();for(let i=0;i<Number(draw.value);i++)play.append(new Option(String(i),i));play.value=String(Math.min(n,Number(draw.value)-1));describe();}
  draw.addEventListener('change',()=>sync());mode.addEventListener('change',describe);play.addEventListener('change',describe);sync(true);
  const button=btn('Save format',()=>save({action:'configure',config:{mode:mode.value,mainDraw:Number(draw.value),playIns:Number(play.value),conferenceA:Number(a.value),conferenceB:Number(bb.value),reseed:reseed.checked}},button));p.panel.append(fields,description,button);root.append(p.panel);
  if(c&&info.groups){const q=card('Review seeds','Qualifiers follow the saved format. Reorder seeds, then publish after all regular-season games are verified.');
   const rank=(a,b)=>b.wins-a.wins||b.differential-a.differential||b.damageDealt-a.damageDealt||a.team.localeCompare(b.team,undefined,{sensitivity:'base'});
   const seeds=(c.mode==='overall'?info.groups.flatMap(g=>g.standings).sort(rank).slice(0,c.mainDraw+c.playIns):[...(info.groups.find(g=>g.code==='a')?.standings||[]).slice(0,c.conferenceA),...(info.groups.find(g=>g.code==='b')?.standings||[]).slice(0,c.conferenceB)].sort(rank)).map(t=>t.team);
   const list=el('div','finals-seeds'),date=el('input');date.type='date';date.setAttribute('aria-label','Finals start date');
   const paint=()=>{list.replaceChildren();seeds.forEach((t,i)=>{const row=el('div','finals-seed-row'),up=btn('↑',()=>{[seeds[i-1],seeds[i]]=[seeds[i],seeds[i-1]];paint();}),down=btn('↓',()=>{[seeds[i+1],seeds[i]]=[seeds[i],seeds[i+1]];paint();});up.disabled=!i;down.disabled=i===seeds.length-1;up.setAttribute('aria-label','Move '+t+' up');down.setAttribute('aria-label','Move '+t+' down');row.append(el('strong','','#'+(i+1)),el('span','',t),up,down);list.append(row);});};paint();
   const publish=btn('Publish bracket',()=>{if(!date.value){status.textContent='Choose a start date.';return;}if(confirm('Publish and lock the finals format and seeds?'))void save({action:'publish',config:c,seeds,start:date.value},publish);});publish.disabled=!info.regularComplete||seeds.length!==c.mainDraw+c.playIns;q.panel.append(list,append(el('label','filter-field','Finals start date'),date),publish);if(!info.regularComplete)q.panel.append(el('p','small muted','Awaiting verified regular-season results.'));root.append(q.panel);
  }
 }
 if(b){if(b.champion)root.append(card('Champion',b.champion).panel);const board=el('div','finals-board');for(const r of b.rounds||[]){const p=card(r.name,r.start+' to '+r.end);for(const m of r.matches){const row=el('div','finals-match');row.append(el('strong','',m.teamA||'TBD'),el('span','muted',m.winner?m.scoreA+' : '+m.scoreB:'vs'),el('strong','',m.teamB||'TBD'));if(m.winner)row.append(el('small','muted','Winner: '+m.winner));if(editable&&m.teamA&&m.teamB){const a=el('input'),bb=el('input');for(const x of [a,bb]){x.type='number';x.min='0';x.max='999';x.step='1';x.placeholder='Score';}a.value=m.scoreA??'';bb.value=m.scoreB??'';a.setAttribute('aria-label',m.teamA+' score');bb.setAttribute('aria-label',m.teamB+' score');const submit=btn(m.winner?'Correct score':'Save result',()=>{if(a.value===''||bb.value===''){status.textContent='Enter both scores.';return;}if(confirm('Save this result?'))void save({action:'score',matchId:m.id,scoreA:Number(a.value),scoreB:Number(bb.value)},submit);});row.append(append(el('div','toolbar'),a,bb,submit));}p.panel.append(row);}board.append(p.panel);}root.append(board);}else if(!editable)childrenEmpty(root,'Bracket not published','The league admin will publish finals when qualification is complete.');
 if(editable&&!admin)root.append(status);
}
function renderFreeAgencyBoardEditor(root,info){
 const panel=card('Free Agency board','Admin planning pool. Queued claims are reserved immediately; released Pokémon appear for their scheduled week. Players retain the current pool and roster until activation.');
 root.append(panel.panel);
 if(!info?.writeAvailable||info.league?.leagueId!==s.leagueId){panel.panel.append(el('p','muted','Board editing unavailable. Reconcile ownership and enable roster writes first.'));return;}
 if(info.projectionError){panel.panel.append(el('p','small muted','Projected pool unavailable: '+info.projectionError+'. Review queued movements under Rosters and trades.'));return;}
 const board=info.projectedBoard;
 const available=board?.available||info.available||[];
 const scope=currentScope(),league=s.leagueId,valid=()=>scope===currentScope()&&s.view==='admin'&&root.isConnected;
 const edits=new Map(),key=n=>String(n).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'');
 const reserved=new Set((board?.reserved||[]).map(key));
 if(board?.throughWeek!=null)panel.panel.append(el('p','small muted','Showing the projected pool through Week '+board.throughWeek+'. The transaction editor checks availability for the specific week you choose. Queued Pokémon cannot have board prices edited until activation or cancellation.'));
 const search=el('input'),rows=el('div','lp-fa-list'),status=el('p','small muted'),addName=el('input'),price=el('input');
 search.type='search';search.placeholder='Filter board';search.setAttribute('aria-label','Filter board');
 addName.placeholder='Search Pokémon catalogue';addName.setAttribute('aria-label','Pokémon to add');
 const suggestions=el('datalist');suggestions.id='fa-board-catalogue';addName.setAttribute('list',suggestions.id);
 let catalogueNames=new Map();
 void request('/api/pilot/catalogue?all=1').then(data=>{
  if(!valid())return;
  const excluded=new Set([...available.map(m=>key(m.name)),...(info.available||[]).map(m=>key(m.name)),...reserved,...(info.teams||[]).flatMap(t=>t.pokemon||[]).map(key)]);
  for(const m of data.profiles||[]){if(excluded.has(key(m.name)))continue;catalogueNames.set(key(m.name),m.name);const option=el('option');option.value=m.name;suggestions.append(option);}
 }).catch(()=>{if(valid())status.textContent='Catalogue unavailable. Exact names can still be validated when publishing.';});
 price.type='number';price.min='0';price.max='1000';price.step='1';price.placeholder='Points';price.setAttribute('aria-label','New Pokémon points');
 const save=btn('Publish changes',async()=>{
  if(!valid()||!edits.size||!confirm('Publish '+edits.size+' Free Agency board changes?'))return;
  save.disabled=true;
  try{const response=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'edit-free-agency-board',seasonId:info.season.id,expectedRevision:info.freeAgencyRevision,edits:[...edits.values()],confirm:true})});const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Board update not confirmed');if(valid()){s.data={};readCache.clear();renderedViews.clear();await refreshView(true);note('Free Agency board updated.');}}
  catch(e){if(valid()){status.textContent=safeMsg(e);save.disabled=false;}}
 });
 function summary(){status.textContent=edits.size+' pending changes';save.disabled=!edits.size||edits.size>100;}
 function draw(){
  rows.replaceChildren();
  const all=[...available,...[...edits.values()].filter(e=>e.action==='add')];
  for(const m of all.filter(m=>m.name.toLowerCase().includes(search.value.toLowerCase())).slice(0,100)){
   const k=key(m.name),pending=edits.get(k),locked=reserved.has(k)||m.releaseWeek!=null,row=el('div','lp-fa-row'),input=el('input');input.type='number';input.min='0';input.max='1000';input.step='1';input.value=pending?.points??m.points??'';input.setAttribute('aria-label',m.name+' points');input.disabled=locked||pending?.action==='remove';
   input.addEventListener('change',()=>{if(input.value===''||!input.checkValidity()){status.textContent='Enter valid whole-number points';return;}edits.set(k,{action:pending?.action==='add'?'add':'price',name:m.name,points:Number(input.value),...(pending?.action==='add'?{}:{expectedPoints:m.points})});draw();});
   const remove=btn(pending?'Undo':'Remove',()=>{if(pending)edits.delete(k);else edits.set(k,{action:'remove',name:m.name,expectedPoints:m.points});draw();});remove.disabled=locked;row.append(el('strong','',m.name),input,remove);if(locked)row.append(tag(m.releaseWeek?'Released Week '+m.releaseWeek:'Queued movement'));
   if(pending)row.append(tag(pending.action==='remove'?'Pending removal':'Pending edit'));rows.append(row);
  }if(!rows.childElementCount)rows.append(el('p','small muted','No matching Pokémon.'));summary();
 }
 const add=btn('Add Pokémon',()=>{const typed=addName.value.trim(),k=key(typed),name=catalogueNames.get(k)||typed;if(!k||(catalogueNames.size&&!catalogueNames.has(k))||price.value===''||!price.checkValidity()||available.some(m=>key(m.name)===k)||reserved.has(k)||(info.available||[]).some(m=>key(m.name)===k)||edits.has(k)){status.textContent='Enter a unique Pokémon and valid points';return;}edits.set(k,{action:'add',name,points:Number(price.value)});addName.value='';price.value='';search.value=name;draw();});
 const controls=el('div','lp-fa-controls');controls.append(addName,suggestions,price,add);panel.panel.append(controls,search,el('p','small muted','Showing up to 100 matching entries. Search to find other Pokémon.'),rows,status,save);search.addEventListener('input',draw);draw();
}

function renderAdminPage(root,data){
 root.append(heading('League admin',s.leagueName));
 pageTabs(root,[['overview','League management'],['admin-mvp','MVP voting'],['admin-rosters','Rosters and trades'],['admin-fa','Free Agency board'],['career-history','Career history'],['users','Members'],...(leagueAdminRole()==='owner'?[['permissions','League permissions']]:[]),['replays','Replays'],['draft','Draft'],['finals','Finals']],s.subview,(body,tab)=>{
   if(tab==='overview')renderAdmin(body,data);
   else if(tab==='admin-mvp')renderMvpManagement(body,data.mvp);
   else if(tab==='admin-rosters')renderRosterEditor(body,data.rosterEditor);
   else if(tab==='admin-fa')renderFreeAgencyBoardEditor(body,data.rosterEditor);
   else if(tab==='career-history')renderCareerHistoryAdmin(body);
   else if(tab==='finals')renderFinals(body,data.finals,true);
   else if(tab==='draft')renderAdminDraft(body);
   else if(tab==='permissions')renderLeaguePermissions(body);
   else if(tab==='users'){renderMapper(body,data.mapper,data.repair);renderFranchiseColours(body,data.colours);renderAdminPeople(body,data.people);}
   else if(data.replayData||data.replayImport)renderReplays(body,{...(data.replayData||{}),importInfo:data.replayImport});
   else childrenEmpty(body,'Replay management unavailable','Refresh to retry the replay service.');
 });
}
function renderCareerHistoryAdmin(root){
 const league=s.leagueId,scope=currentScope(),endpoint='/api/pilot/admin/career-history/'+encodeURIComponent(league);
 const valid=()=>root.isConnected&&scope===currentScope()&&canLeagueAdmin();
 const call=async (body)=>{const response=await fetch(endpoint,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'content-type':'application/json',accept:'application/json'}:{accept:'application/json'},...(body?{body:JSON.stringify(body)}:{})});const x=await response.json();if(!response.ok)throw Error(x.error||'Historical import unavailable');return x;};
 window.LaminaCareerHistory.render(root,{valid,load:()=>call(),post:call,canArchive:canSiteAdmin(),onSaved:()=>{readCache.clear();renderedViews.clear();}});
}
function renderLeaguePermissions(root){
 const league=s.leagueId, generation=s.renderId;
 const valid=()=>s.leagueId===league&&s.renderId===generation&&leagueAdminRole()==='owner'&&root.isConnected;
 const endpoint='/api/pilot/admin/permissions/'+encodeURIComponent(league);
 const panel=card('League permissions','Only the league owner can appoint or revoke administrators.');
 root.append(panel.panel);
 const content=el('div');panel.panel.append(content);
 async function load(){
  content.replaceChildren(el('p','muted small','Loading permissions…'));
  try{
   const data=await request(endpoint);if(!valid())return;
   content.replaceChildren();
   const search=el('input');search.type='search';search.placeholder='Search members';search.setAttribute('aria-label','Search members');
   const rows=el('div','lp-permission-list');search.classList.add('lp-permission-search');content.append(search,rows);
   function draw(){
    rows.replaceChildren();
    for(const m of data.members||[]){
     if(!String(m.email||'').toLowerCase().includes(search.value.toLowerCase()))continue;
     const row=el('div','lp-permission-row');const identity=el('div','lp-permission-identity');identity.append(el('strong','',m.email||m.userId),el('span','small muted',m.linked?'Account linked':'Account not linked'));row.append(identity,tag(m.role==='player'?'Member':m.role==='owner'?'Owner':'Admin'));
     if(m.role==='admin'||(m.role==='player'&&m.linked)){
      const role=m.role==='admin'?'player':'admin';
      const button=btn(role==='admin'?'Grant admin':'Revoke admin',async()=>{
       if(!valid()||!window.confirm((role==='admin'?'Grant':'Revoke')+' administrator permissions for '+m.email+'?'))return;
       button.disabled=true;
       try{
        const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({userId:m.userId,role})});
        const result=await response.json();if(!response.ok||result.saved!==true)throw Error(result.error||'Permission change failed');
        if(valid())await load();
       }catch(error){if(valid()){row.append(el('p','alert',safeMsg(error)));button.disabled=false;}}
      });row.append(button);
     }
     rows.append(row);
    }
    if(!rows.childElementCount)rows.append(el('p','small muted','No matching members.'));
   }
   search.addEventListener('input',draw);draw();
   const history=card('Permission history');
   const names=new Map((data.members||[]).map(m=>[m.userId,m.email]));
   for(const h of data.history||[])history.panel.append(smallLine(names.get(h.targetId)||h.targetId,h.previousRole+' → '+h.newRole+' · '+h.createdAt));
   if(!data.history?.length)history.panel.append(el('p','muted small','No permission changes recorded.'));
   content.append(history.panel);
  }catch(error){if(valid())content.replaceChildren(el('p','alert',safeMsg(error)),btn('Retry',()=>void load()));}
 }
 void load();
}
function renderAdminDraft(root){
 const scope=currentScope(),generation=s.renderId;
 const valid=()=>scope===currentScope()&&s.renderId===generation&&canLeagueAdmin()&&s.view==='admin';
 async function load(){
   if(!valid())return;
   root.replaceChildren(el('p','small muted','Loading draft history…'));
   try{const data=await readSection('draft');if(valid()){root.replaceChildren();renderDraftHistory(root,data);}}
   catch(error){if(valid()){root.replaceChildren(el('p','small muted',safeMsg(error)),btn('Retry draft history',()=>void load()));}}
 }
 void load();
}
function renderFirstSeasonSetup(root,activeSeason=null){
 const league=s.leagueId,generation=s.renderId,scope=currentScope();
 const valid=()=>root.isConnected&&generation===s.renderId&&scope===currentScope()&&league===s.leagueId&&leagueAdminRole()==='owner';
 const endpoint='/api/pilot/admin/setup/'+encodeURIComponent(league);
 const panel=activeSeason?card('Close season','Archive the competition only when all results and outstanding league actions have been resolved.'):card('Season setup','Save your progress without starting a competition.');
 const body=el('div','setup-content'),status=el('p','muted small');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 panel.panel.append(body,status);root.append(panel.panel);
 let busy=false;
 async function load(){
  const response=await fetch(endpoint,{credentials:'same-origin',cache:'no-store'}),data=await response.json();
  if(!response.ok||data.league?.leagueId!==league)throw Error(data.error||'League setup unavailable');
  if(valid())paint(data);
 }
 async function save(payload){
  if(!valid()||busy)return;busy=true;const enabled=[...body.querySelectorAll('button')].filter(b=>!b.disabled);for(const b of enabled)b.disabled=true;
  status.textContent='Saving…';
  try{
   const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),result=await r.json();
   if(!r.ok||!result.saved)throw Error(result.error||'Save not confirmed');
   if(valid()){if(result.activated||result.archived){location.replace('/lamina-workspace.html?league='+encodeURIComponent(league)+'&view='+(result.archived?'admin':'season'));return;}await load();status.textContent='Saved.';}
  }catch(e){if(valid())status.textContent=safeMsg(e);}
  finally{busy=false;if(valid())for(const b of enabled)if(b.isConnected)b.disabled=false;}
 }
 function field(form,title,type,value,options={}){
  const wrap=el('label','filter-field'),input=el('input');input.type=type;input.value=value??'';
  for(const [key,v] of Object.entries(options))input[key]=v;
  wrap.append(el('span','',title),input);form.append(wrap);return input;
 }
 function paint(data){
  body.replaceChildren();
  if(!data.editable){body.append(el('p','muted','Season setup is unavailable until existing seasons have been archived and frozen.'));return;}
  const progress=el('div','setup-checklist');
  for(const [done,text] of [[true,'League created'],[!!data.joinCode,'Invitation available'],[data.franchises.length>0,'Franchises added'],[!!data.draft?.rules,'Season rules saved'],[data.draft?.fixture?.status==='ready','Fixtures prepared'],[data.draft?.board?.status==='saved'&&!data.draft.board.issues.length,'Rosters and board ready'],[data.readiness?.franchises>=2&&data.readiness.assigned===data.readiness.franchises,'Coaches assigned']])progress.append(smallLine(text,done?'Complete':'To do'));
  body.append(progress);
  if(data.joinCode){
   const invite=new URL('/auth-pilot.html',location.origin);invite.searchParams.set('mode','join');invite.searchParams.set('invite',data.joinCode);
   const invitePanel=card('Invite coaches','Requests still require commissioner approval.');
   const row=el('div','toolbar'),input=el('input');input.value=invite.href;input.readOnly=true;input.setAttribute('aria-label','Private league invitation link');
   row.append(input,btn('Copy invitation',async()=>{try{await navigator.clipboard.writeText(invite.href);status.textContent='Invitation copied.';}catch{input.select();status.textContent='Select and copy the link.';}}),btn('Member requests',()=>setView('users')));invitePanel.panel.append(row);body.append(invitePanel.panel);
  }
  const franchises=card('Franchises',data.franchises.length+' created. Coaches can request an available franchise.');
  const list=el('div','setup-list');for(const f of data.franchises){
   const row=el('div','toolbar'),description=[f.conference||'No conference',f.yours?'Your franchise':f.assigned?'Coach assigned':f.claimState==='available'?'Available':'Assignment needs review'].join(' · ');
   row.append(smallLine(f.name,description));
   if(!data.readiness?.ownerAssigned&&f.claimState==='available'&&!f.assigned){const claim=btn('Claim for myself',()=>{if(window.confirm('Claim '+f.name+' as your own franchise?'))void save({action:'claim-own-franchise',franchiseId:f.id,confirm:true});});row.append(claim);}
   list.append(row);
  }franchises.panel.append(list);
  if(data.readiness?.ownerAssigned)franchises.panel.append(el('p','muted small','You already have a franchise. Other coaches can claim available teams using your invitation.'));
  else franchises.panel.append(el('p','muted small','Playing in your own league? Claim an available franchise here, or remain a non-playing commissioner.'));
  const add=el('form','setup-form'),name=field(add,'Franchise name','text','',{required:true,minLength:2,maxLength:80}),conference=field(add,'Conference (optional)','text','',{maxLength:40});
  const addButton=btn('Add franchise',()=>{},'primary-action');addButton.type='submit';addButton.disabled=!!data.draft?.roomStatus;add.append(addButton);
  let requestId=null,lastName=null;add.addEventListener('submit',e=>{e.preventDefault();const key=JSON.stringify([name.value,conference.value]);if(key!==lastName){requestId=crypto.randomUUID();lastName=key;}void save({action:'add-franchise',requestId,name:name.value,conference:conference.value});});
  franchises.panel.append(add);body.append(franchises.panel);
  const rules=card('Season rules','Draft only. These rules will not affect existing competitions.');
  const f=el('form','setup-form'),d=data.draft,r=d?.rules||{},seasonId=d?.id||crypto.randomUUID();
  const seasonName=field(f,'Season name','text',d?.name||data.suggestedName||'Season 1',{required:true,minLength:2,maxLength:80});
  const cap=field(f,'Salary cap / draft budget','number',r.salaryCap??120,{required:true,min:1,max:100000,step:'any'});
  const min=field(f,'Minimum roster size','number',r.minRosterSize??8,{required:true,min:1,max:24});
  const max=field(f,'Maximum roster size','number',r.maxRosterSize??12,{required:true,min:1,max:24});
  const team=field(f,'Team trade limit','number',r.teamTradeLimit??0,{required:true,min:0,max:100000});
  const free=field(f,'Free Agency trade limit','number',r.freeAgencyTradeLimit??0,{required:true,min:0,max:100000});
  const submit=btn(d?'Save rules':'Save draft season',()=>{},'primary-action');submit.type='submit';submit.disabled=!!d?.roomStatus;f.append(submit);
  f.addEventListener('submit',e=>{e.preventDefault();void save({action:'save-draft',seasonId,revision:d?.revision??null,name:seasonName.value,salaryCap:Number(cap.value),minRosterSize:Number(min.value),maxRosterSize:Number(max.value),teamTradeLimit:Number(team.value),freeAgencyTradeLimit:Number(free.value)});});
  rules.panel.append(f,el('p','muted small','Save the rules before preparing your fixtures.'));body.append(rules.panel);
  const fixture=card('Draft fixtures','Choose a league-wide round robin, or conference play followed by inter-conference matches.');
  if(!d?.rules)fixture.panel.append(el('p','muted small','Save your draft season first.'));
  else{
   const schedule=d.fixture||{},ready=schedule.status==='ready',controls=el('div','toolbar'),cycles=el('select'),format=el('select');
   format.setAttribute('aria-label','Fixture format');format.append(new Option('League-wide','league'),new Option('Two conferences + inter-conference','conference'));format.value=schedule.format||'league';
   cycles.setAttribute('aria-label','Round robin format');cycles.append(new Option('Single round robin','1'),new Option('Double round robin','2'));cycles.value=String(schedule.cycles||1);
   const generate=btn(ready?'Regenerate fixtures':'Generate fixtures',()=>void save({action:'generate-fixtures',seasonId:d.id,revision:d.revision,cycles:Number(cycles.value),format:format.value}),'primary-action');
   generate.disabled=data.franchises.length<2;controls.append(format,cycles,generate);fixture.panel.append(controls,el('p','muted small','Conference mode requires two equal-sized conferences. Each cross-conference pair meets once.'));
   if(data.franchises.length<2)fixture.panel.append(el('p','muted small','Add at least two franchises.'));
   if(schedule.status==='stale')fixture.panel.append(el('p','alert','Franchises changed. Regenerate the schedule before activation.'));
   if(ready){
    fixture.panel.append(smallLine('Weeks',String(schedule.rounds.length)),smallLine('Matches',String(schedule.rounds.reduce((n,r)=>n+r.matches.length,0))));
    const preview=el('details');preview.append(el('summary','','Preview schedule'));
    for(const round of schedule.rounds){const week=el('section','setup-list');week.append(el('h4','','Week '+round.week));for(const match of round.matches)week.append(smallLine(match.home,match.away));preview.append(week);}
    fixture.panel.append(preview);
   }
  }
  fixture.panel.append(el('p','muted small','Fixtures remain private until the season is activated.'));body.append(fixture.panel);
  const board=card('Draftboard and initial rosters','Paste three spreadsheet columns: Pokémon, points, franchise. Leave the franchise cell blank for Free Agency. You can save an unfinished roster and resolve issues later.');
  if(!d?.rules)board.panel.append(el('p','muted small','Save your draft season first.'));
  else{
   const form=el('form','setup-board-form'),label=el('label','filter-field'),area=el('textarea');area.rows=10;area.maxLength=300000;area.required=true;area.value=d.board?.text||'';area.placeholder="Pokémon\tPoints\tFranchise\nPikachu\t5\tTeam A\nEevee\t3\t";
   area.setAttribute('aria-label','Draftboard and roster spreadsheet rows');label.append(el('span','','Board rows'),area);
   const saveBoard=btn('Validate and save board',()=>{},'primary-action');saveBoard.type='submit';saveBoard.disabled=!!d?.roomStatus;form.append(label,saveBoard);
   form.addEventListener('submit',e=>{e.preventDefault();void save({action:'save-board',seasonId:d.id,revision:d.revision,board:area.value});});
   board.panel.append(form);
   if(d.board?.status==='stale')board.panel.append(el('p','alert','Franchises or rules changed. Re-save the board.'));
   if(d.board?.status==='saved'){board.panel.append(smallLine('Board Pokémon',String(d.board.count)));for(const issue of d.board.issues)board.panel.append(el('p','alert',issue));}
  }
  body.append(board.panel);
  const liveDraft=card('Live draft',d?.roomStatus==='completed'?'The official draft has been completed. Review the initial rosters before activation.':'Optional: run the draft here instead of importing all completed rosters.');
  const openDraft=btn(d?.roomStatus==='completed'?'View completed draft':'Open draft room',()=>setView('draft-room'),'primary-action');openDraft.disabled=!d?.rules||d.board?.status!=='saved';liveDraft.panel.append(openDraft);body.append(liveDraft.panel);
  const activation=card('Start your season','Publish the reviewed fixtures, initial rosters and Free Agency board together.');
  const ready=data.readiness?.activationAvailable===true;
  activation.panel.append(smallLine('Assigned franchises',String(data.readiness?.assigned??0)+' / '+String(data.readiness?.franchises??0)),smallLine('Saved rules',data.readiness?.rulesReady?'Ready':'Required'),smallLine('Fixture draft',data.readiness?.fixturesReady?'Ready':'Required'),smallLine('Draft board and rosters',d?.board?.status==='saved'&&!d.board.issues.length?'Ready':'Required'));
  const activateForm=el('form','setup-form'),date=field(activateForm,'Week 1 start date','date','',{required:true});
  const start=btn('Activate season',()=>{},'primary-action');start.type='submit';start.disabled=!ready;activateForm.append(start);
  activateForm.addEventListener('submit',e=>{e.preventDefault();if(!ready||!d)return;if(window.confirm('Publish this season, including its rosters and fixtures?'))void save({action:'activate',seasonId:d.id,revision:d.revision,startDate:date.value,confirm:true});});
  activation.panel.append(activateForm,el('p','muted small',ready?'All setup checks are ready. The server will validate everything again.':'Complete the setup checks before activation.'));
  body.append(activation.panel);
 }
 if(activeSeason){
  body.append(smallLine('Active season',activeSeason.seasonName),el('p','muted small','All fixtures must be verified, configured finals completed, MVP voting closed and scheduled movements resolved. Archiving preserves the season and allows you to prepare another one.'));
  const close=btn('Archive season',()=>{
   if(window.confirm('Archive '+activeSeason.seasonName+'? This closes the active competition. The archived records will be retained.'))void save({action:'close-season',seasonId:activeSeason.seasonId,confirm:true});
  },'small-button');
  body.append(close);
 }else void load().catch(e=>{if(valid())status.textContent=safeMsg(e);});
}
function renderPublicDemoControl(root,season){
 const scope=currentScope(),league=s.leagueId,path='/api/pilot/admin/public-demo/'+encodeURIComponent(league);
 const panel=card('Public league demo','Publish an anonymous, read-only snapshot of the active season. Includes fixtures, verified results, standings and participating rosters. You can also choose to publish anonymous replay-derived Pokémon statistics and observed moves/items. No coach accounts, replay links, ballots, notes or queues.');
 const status=el('p','muted small','Loading publication status…'),actions=el('div','toolbar');status.setAttribute('role','status');panel.panel.append(status,actions);root.append(panel.panel);
 const valid=()=>panel.panel.isConnected&&scope===currentScope()&&canSiteAdmin()&&leagueAdminRole()==='owner';
 let busy=false;
 const call=async payload=>{const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...(payload?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})});const value=await response.json();if(!response.ok)throw Error(value.error||'Publication unavailable');return value;};
 const paint=value=>{
  if(!valid())return;
  const published=value.published;
  status.textContent=published?(published.invalid?'Stored snapshot needs withdrawal.':'Published: '+published.season+' · '+new Date(published.publishedAt).toLocaleString()+(published.analytics?' · battle analytics included':' · basic competition only')):value.otherPublished?'Another league is currently published. Withdraw it first.':'Not published.';
  actions.replaceChildren();
  if(published&&!published.invalid)actions.append(link('View public demo','/lamina-demo.html'));
  const publish=btn(published?'Refresh public demo':'Publish public demo',()=>{if(!season||!window.confirm('Make the active season fixtures, verified results, standings and participating rosters accessible to anyone?'))return;const includeAnalytics=window.confirm('Also publish anonymous Pokémon battle statistics and replay-observed moves and items for this season? OK includes analytics; Cancel publishes only the basic competition snapshot.');void update({action:'publish',seasonId:season.seasonId,confirm:true,includeAnalytics});},'primary-action');
  publish.disabled=!season?.seasonId||value.otherPublished;actions.append(publish);
  if(published)actions.append(btn('Withdraw demo',()=>{if(window.confirm('Remove this league from the public demo?'))void update({action:'unpublish',confirm:true});}));
 };
 const update=async payload=>{if(!valid()||busy)return;busy=true;for(const b of actions.querySelectorAll('button'))b.disabled=true;status.textContent='Saving publication…';try{paint(await call(payload));}catch(e){if(valid()){status.textContent=safeMsg(e);try{const value=await call();paint(value);status.textContent=safeMsg(e);}catch{}}}finally{busy=false;}};
 void call().then(paint).catch(e=>{if(valid())status.textContent=safeMsg(e);});
}
function renderAdmin(root,data){
 const t=data.totals||{};
 root.append(heading('League management',data.role));
 if(leagueAdminRole()==='owner'&&!data.season)renderFirstSeasonSetup(root);
 if(leagueAdminRole()==='owner'&&data.season)renderFirstSeasonSetup(root,data.season);
 if(leagueAdminRole()==='owner'&&canSiteAdmin())renderPublicDemoControl(root,data.season);
 renderParticipationRepair(root,data.repair);

 const panels=el('div','card-grid');
 const season=card('Current season','Recognised using your active league administration role.');
 season.panel.append(smallLine('Season',data.season?.seasonName||'No active season'));
 season.panel.append(smallLine('Franchises',fmt(t.activeFranchises)));
 season.panel.append(smallLine('Manual roster transactions',fmt(t.manualRosterTransactions)));
 panels.append(season.panel);
 const actions=card('League administration');
 actions.panel.append(smallLine('Franchise claims',data.people?.permissions?.canApproveRequests?'Available':'Read only'));
 actions.panel.append(smallLine('Roster and Free Agency editor',data.rosterEditor?.writeAvailable?'Available':'Gated or unreconciled'));
 actions.panel.append(btn('MVP administration',()=>setView('admin-mvp')),btn('Rosters and trades',()=>setView('admin-rosters')),btn('Free Agency board',()=>setView('admin-fa')));
 if(leagueAdminRole()==='owner')actions.panel.append(btn('League permissions',()=>setView('permissions')));
 if(data.mvp?.viewer?.participating)actions.panel.append(btn('My player ballots',()=>setView('mvp')));
 actions.panel.append(btn('Replays',()=>setView('replays')),btn('Members',()=>setView('users')));
 actions.panel.append(btn('Fixtures',()=>setView('season')),btn('Draft',()=>setView('draft')),btn('Career history',()=>setView('career-history')));
 panels.append(actions.panel);root.append(panels);
 // Dedicated admin tabs keep voting and roster tasks separate from diagnostics.
 const health=data.health;
 if(health){
   const h=card('Data health','Current D1 snapshot checks, not proof of live Supabase parity.');
   h.panel.append(smallLine('Active season',health.season?.seasonName||'None'));
   if(health.snapshot){
     const x=health.snapshot;
     h.panel.append(smallLine('Snapshot shape',x.status));
     h.panel.append(smallLine('Snapshot updated',x.updatedAt||'Unknown'));
     h.panel.append(smallLine('Raw roster keys',fmt(x.rosterKeys)));
     h.panel.append(smallLine('Raw FA entries',fmt(x.poolEntries)));
     h.panel.append(smallLine('Raw fixture rounds',fmt(x.fixtureRounds)));
   }
   for(const season of health.seasons||[])h.panel.append(smallLine(season.seasonName,season.seasonStatus+' · '+(season.updatedAt||'Unknown date')));
   for(const [name,result] of Object.entries(health.sections||{})){
     h.panel.append(smallLine(name.replaceAll('-',' '),result.status+(result.count==null?'':' · '+fmt(result.count)+' entries')));
     if(result.reconciliation)for(const [key,label] of [['snapshotFranchises','Published roster keys'],['snapshotPokemon','Published Pokémon'],['verifiedD1Franchises','Assigned franchises'],['unmatchedSnapshotTeams','Unmatched roster keys'],['participationUnrecorded','Missing participation'],['missingParticipatingRosters','Participating franchises without rosters']])
       h.panel.append(smallLine(label,fmt(result.reconciliation[key])));
   }
   const diagnostics=el('details','diagnostics');diagnostics.append(el('summary','','Data health details'),h.panel);root.append(diagnostics);
 }else root.append(el('div','alert','D1 data health is unavailable. An empty page does not prove the database is empty.'));

}
function renderFranchiseColours(root,info){
 const p=card('Franchise colours','Season-specific colours restored from the original site. Used for roster and statistics highlights.');
 root.append(p.panel);
 if(!info||info.league?.leagueId!==s.leagueId){p.panel.append(el('p','muted small','Franchise colours unavailable.'));return;}
 if(!info.writeAvailable){p.panel.append(el('p','muted small','Colour editing is disabled.'));return;}
 const teams=info.franchises||[],draft=new Map(teams.map(t=>[t.franchiseId,t.colour])),grid=el('div','franchise-colour-grid'),status=el('p','small muted');
 const owner=currentScope(),valid=()=>currentScope()===owner&&s.view==='admin'&&s.subview==='users';
 const paint=()=>{grid.replaceChildren();for(const t of teams){
  const row=applyFranchiseColour(el('div','franchise-colour-row'),draft.get(t.franchiseId)),label=el('label','',t.name),input=el('input');
  input.type='color';input.value=draft.get(t.franchiseId)||'#888888';input.setAttribute('aria-label','Colour for '+t.name);
  const none=btn('None',()=>{draft.set(t.franchiseId,null);paint();status.textContent='Unsaved changes.';});
  input.addEventListener('input',()=>{draft.set(t.franchiseId,input.value);applyFranchiseColour(row,input.value);status.textContent='Unsaved changes.';});
  label.append(input);row.append(label,none);grid.append(row);
 }};
 const auto=btn('Auto-assign missing colours',()=>{const palette=window.SBL.teamColors;const temp={teamColors:Object.fromEntries(teams.filter(t=>draft.get(t.franchiseId)).map(t=>[t.name,draft.get(t.franchiseId)]))};palette.autoAssign(temp,teams.map(t=>t.name));for(const t of teams)draft.set(t.franchiseId,palette.get(temp,t.name)||null);paint();status.textContent='Unsaved changes.';});
 const save=btn('Save colours',async()=>{if(!valid()||save.disabled)return;const changes=teams.filter(t=>draft.get(t.franchiseId)!==t.colour).map(t=>({franchiseId:t.franchiseId,previous:t.colour,colour:draft.get(t.franchiseId)}));if(!changes.length){status.textContent='No changes.';return;}save.disabled=true;auto.disabled=true;for(const x of grid.querySelectorAll('input,button'))x.disabled=true;
 try{const response=await fetch('/api/pilot/admin/colours/'+encodeURIComponent(info.league.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:info.season.id,changes})});const result=await response.json();if(!response.ok||!result.saved)throw Error(result.error||'Colour save not confirmed');s.data={};readCache.clear();renderedViews.clear();if(valid()){await refreshView(true);note('Franchise colours saved.');}}catch(e){status.textContent=safeMsg(e);}finally{save.disabled=false;auto.disabled=false;for(const x of grid.querySelectorAll('input,button'))x.disabled=false;}});
 if(!teams.length){p.panel.append(el('p','small muted','No active franchises.'));return;}
 paint();const toolbar=el('div','toolbar');toolbar.append(auto,save);p.panel.append(grid,toolbar,status);
}
async function removeLeagueMember(member,control,leagueId){
 if(s.leagueId!==leagueId||!member.canRemove)return;
 if(!window.confirm('Remove '+member.username+' from this league? Their Lamina account and other leagues will remain unchanged. They will not be able to rejoin using the join code.'))return;
 control.disabled=true;
 try{
   const r=await fetch('/api/pilot/admin/members/remove/'+encodeURIComponent(leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify({membershipId:member.membershipId,confirm:true})});
   const data=await r.json().catch(()=>({}));
   if(!r.ok||data.committed!==true||data.leagueId!==leagueId||data.membershipId!==member.membershipId)throw Error(data.error||'Removal not confirmed');
   note('Member removed from this league.');
   if(s.leagueId===leagueId){s.data={};await refreshView(true);}
 }catch(e){note('Removal failed: '+safeMsg(e),true);}finally{control.disabled=false;}
}
function renderLeagueMemberDirectory(root,people){
 const all=people.members||[],leagueId=people.league?.leagueId;
 const p=card('League members','Search every league membership, including pending and removed users. Account and other league access are not changed by removal.');
 const tools=el('div','member-directory-tools'),search=el('input'),filter=el('select'),count=el('span','muted small'),list=el('div','member-directory-list');
 search.type='search';search.placeholder='Search username or franchise';search.setAttribute('aria-label','Search league members');
 for(const [v,t] of [['all','All statuses'],['active','Active'],['pending','Pending'],['removed','Removed'],['rejected','Rejected'],['cancelled','Cancelled']])filter.append(new Option(t,v));
 filter.setAttribute('aria-label','Filter membership status');
 function paint(){
   list.replaceChildren();
   const term=search.value.trim().toLowerCase(),rows=all.filter(m=>(filter.value==='all'||m.status===filter.value)&&[m.username,m.franchiseName,m.role,m.memberType].some(v=>String(v||'').toLowerCase().includes(term)));
   count.textContent=rows.length+' of '+all.length+' memberships';
   if(!rows.length){list.append(el('p','muted small','No matching members.'));return;}
   for(const m of rows){
     const row=el('div','member-directory-row'),person=el('div','member-directory-person'),meta=el('div','member-directory-meta'),action=el('div','member-directory-action');
     person.append(el('strong','',m.username),el('span','muted small',m.franchiseName||'No franchise'));
     meta.append(tag(m.status),el('span','muted small',[m.role,m.memberType].filter(Boolean).join(' · ')));
     if(people.permissions?.canRemoveMembers&&m.canRemove&&leagueId)action.append(btn('Remove',e=>removeLeagueMember(m,e.currentTarget,leagueId),'small-button member-remove'));
     else if(m.removalBlocked&&['active','pending'].includes(m.status))action.append(el('span','muted small',m.removalBlocked));
     row.append(person,meta,action);list.append(row);
   }
 }
 search.addEventListener('input',paint);filter.addEventListener('change',paint);tools.append(search,filter,count);p.panel.append(tools,list);paint();root.append(p.panel);
}
function renderAdminPeople(root,people){
 if(people){
   if(people.partial)root.append(el('div','alert','This directory is a limited preview. The result set is truncated; review requests in the original Admin Hub before acting.'));
   renderLeagueMemberDirectory(root,people);
   const open=el('div','card-grid');
   const members=card('Pending league members','Requests awaiting an authorised administrator decision.');
   if(people.joinCode)members.panel.append(smallLine('League join code',people.joinCode));
   for(const m of people.pendingMembers||[]){members.panel.append(smallLine(m.username,m.requestedFranchise||'Membership only'));if(!m.requestedFranchise&&people.permissions?.canReviewMembership){const controls=el('div','toolbar');for(const [action,label] of [['approve','Approve membership'],['reject','Reject']]){const button=btn(label,()=>submitClaimDecision(m.requestId,action,button,'membership'));controls.append(button);}members.panel.append(controls);}}
   if(!(people.pendingMembers||[]).length)
     members.panel.append(el('p','muted small','No pending join requests.'));
   open.append(members.panel);
   const claims=card('Pending franchise claims','Pending owner requests, without private email addresses.');
   for(const c of people.pendingClaims||[]){
     claims.panel.append(smallLine(c.username,c.franchiseName||'Unspecified franchise'));
     if(people.permissions?.canApproveRequests===true&&c.requestId){
       const controls=el('div','toolbar');
       for(const [action,label] of [['approve','Approve'],['reject','Reject']]){
         const button=btn(label,()=>submitClaimDecision(c.requestId,action,button));
         controls.append(button);
       }
       claims.panel.append(controls);
     }
   }
   if(!(people.pendingClaims||[]).length)
     claims.panel.append(el('p','muted small','No outstanding franchise claims.'));
   open.append(claims.panel);root.append(open);
   const directory=card('Franchise assignments','D1 active owner assignments, separate from legacy season teamMap labels.');
   for(const franchise of people.franchises||[]){
     const display=franchise.assignmentStatus==='reconciliation_required'?
       'Ownership conflict, reconciliation required':
       franchise.owner?(franchise.owner+' · '+(franchise.participation||'Participation unrecorded')):'Unassigned';
     directory.panel.append(smallLine(franchise.franchiseName,display));
   }
   if(!(people.franchises||[]).length)
     directory.panel.append(el('p','muted small','No active franchises recorded.'));
   root.append(directory.panel);
 }else root.append(el('div','alert','People & Franchises directory could not be verified in D1. No approval or assignment controls are enabled.'));
 root.append(el('div','alert',people?.permissions?.canApproveRequests===true?
   'Claim approvals are enabled for this staging Worker. Each decision is checked and recorded transactionally. Roster edits remain restricted.':
   'Your manager/commissioner role is confirmed on the server. Claim approvals, roster mutations and account assignments remain disabled until we safely move write authority from Supabase to D1.'));
}
function renderParserTestingHub(root,data){
 const versions=(data.parsers?.versions||[]).filter(v=>!v.conflict);
 const p=card('Parser Testing Hub','Independent test corpus. No league, season, roster, fixture, MVP, live replay or active parser changes.');
 p.panel.classList.add('admin-testing-panel');root.append(p.panel);
 if(!versions.length){p.panel.append(el('p','alert','Reviewed parser versions unavailable.'));return;}
 const base=el('select'),candidate=el('select');
 for(const v of versions){base.append(new Option('v'+v.version,v.version));candidate.append(new Option('v'+v.version,v.version));}
 base.value=versions.find(v=>v.version==='2.32')?.version||versions[0].version;candidate.value=versions.at(-1).version;
 const label=(name,node)=>{const l=el('label','filter-field',name);node.setAttribute('aria-label',name);l.append(node);return l;};
 const input=el('textarea');input.rows=5;input.placeholder='One Showdown replay URL or ID per line';input.setAttribute('aria-label','Replay links or IDs');
 const files=el('input');files.type='file';files.multiple=true;files.accept='.json,.txt,.log,.html';
 const status=el('p','small muted'),report=el('div','replay-import-report admin-test-results'),queue=el('p','admin-queue-count');
 status.setAttribute('role','status');
 const jobs=new Map(),logCache=new Map();let cacheBytes=0,results=[],running=false,cancelled=false,serial=0,loadingFiles=false,loadingArchive=false,lastSelection='',localWorker=null;
 const cap=1500,redact=x=>String(x||'').replace(/-[a-z0-9]{31}pw$/i,'');
 const visible=()=>canSiteAdmin()&&s.view==='site-admin'&&s.subview==='parser-testing'&&p.panel.isConnected;
 const luckAudit=el('div','admin-test-step'),nonLuckAudit=el('div','admin-test-step');
 let nonLuckSerial=0;
 async function paintNonLuck(){const serial=++nonLuckSerial;nonLuckAudit.replaceChildren();if(!results.length)return;try{const {reviewNonLuck}=await import('/js/services/lamina-parser-review.mjs?v=CP4.383');if(serial!==nonLuckSerial||!visible())return;const r=reviewNonLuck(results,{expectedCount:jobs.size}),n=r.counts;nonLuckAudit.append(el('h3','','Core parser acceptance'),el('p',r.regressionPassed?'small muted':'alert',r.regressionPassed?'Regression gate passed. Independent correctness review still required.':r.blockers.join(' · ')),el('p','small muted',n.matched+' / '+jobs.size+' compared · '+n.unknownDamageGroups+' unknown damage groups · '+n.unknownRecoveryGroups+' unknown recovery groups · '+n.identityWarnings+' identity/form warnings'));}catch{if(serial===nonLuckSerial&&visible())nonLuckAudit.append(el('p','alert','Core acceptance report unavailable.'));}}
 let luckAuditSerial=0;
 async function paintLuckAudit(){const serial=++luckAuditSerial;luckAudit.replaceChildren();if(!results.length)return;try{const {auditLuckBatch}=await import('/js/services/lamina-luck-acceptance.mjs?v=CP4.306');if(serial!==luckAuditSerial||!visible())return;const a=auditLuckBatch(results,{expectedCount:jobs.size});luckAudit.append(el('h3','','Luck corpus acceptance'),el('p','small muted',a.totals.compared+' / '+jobs.size+' unique comparisons. '+a.accepted+' passed protected-stat and evidence checks. Observations are not verified random rolls.'),el('p',a.regressionPassed?'small muted':'alert',a.regressionPassed?'Regression gate passed; independent probability and coverage validation still required.':a.blockers.join(' · ')));for(const [k,n] of Object.entries(a.observations))luckAudit.append(el('p','small muted',k+': '+n+' observations'));}catch{if(serial===luckAuditSerial&&visible())luckAudit.append(el('p','alert','Luck corpus acceptance report unavailable.'));}}
 const download=btn('Export audit JSON',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(results,null,2)+'\n'],{type:'application/json'})),a=el('a');a.href=url;a.download='lamina-parser-test-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 const privateExport=btn('Export private review bundle',async()=>{if(running||loadingArchive||loadingFiles||!results.length||!visible())return;if(!window.confirm('Export the original battle logs and comparison results? This private file contains player names and battle details. Share it only with authorized reviewers.'))return;loadingArchive=true;cancelled=false;refresh();try{const {makePrivateReviewBundle}=await import('/js/services/lamina-parser-review.mjs?v=CP4.383');const bundle=await makePrivateReviewBundle(results,async r=>{if(!visible())throw Error('Review closed');const job=jobs.get(r.title)||[...jobs.values()].find(j=>j.title===r.title);if(!job)throw Error('Queue entry missing');return obtain(job);},{expectedCount:jobs.size,onProgress:(done,total)=>{if(visible())status.textContent='Verifying private logs: '+done+' / '+total;}});if(!visible())return;const url=URL.createObjectURL(new Blob([JSON.stringify(bundle)],{type:'application/json'})),a=el('a');a.href=url;a.download='lamina-private-parser-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent=bundle.logs.length+' verified raw logs exported; '+bundle.unavailable.length+' unavailable. No live records changed.';}catch(e){if(visible())status.textContent=safeMsg(e);}finally{loadingArchive=false;refresh();}});
 let batchAbort=null;
 const stop=btn('Stop testing',()=>{cancelled=true;batchAbort?.abort();stop.disabled=true;});
 const start=btn('Run queued tests',()=>run(false),'primary-action');
 const retry=btn('Retry failed / resume',()=>run(true));
 const add=btn('Add links',()=>{if(running)return;for(const x of input.value.split(/\s+/))addLink(x);input.value='';refresh();});
 const league=el('select');league.append(new Option('All active leagues',''));
 const endpoint='/api/pilot/admin/parser-testing';
 async function loadCorpus(scope){
  if(running||loadingFiles||loadingArchive)return;loadingArchive=true;refresh();
  try{
   const q=new URLSearchParams({scope});if(scope==='current'&&league.value)q.set('league',league.value);
   const r=await fetch(endpoint+'?'+q,{credentials:'same-origin',cache:'no-store'}),x=await r.json();
   if(!r.ok||!x.testOnly||!Array.isArray(x.ids))throw Error(x.error||'Test corpus unavailable');
   if(!visible())return;
   const before=jobs.size;for(const id of x.ids)addLink(id,scope);
   status.textContent=x.ids.length+' '+(scope==='current'?'current-season':'historical')+' IDs found; '+(jobs.size-before)+' new replay(s) added'+(x.limited?' (source limited)':'')+'. Duplicate links share one test; raw logs are fetched during testing.';
  }catch(e){if(visible())status.textContent=safeMsg(e);}finally{loadingArchive=false;refresh();}
 }
 const archive=btn('Load historical replay IDs',()=>loadCorpus('historical'));
 const historySeason=el('input');historySeason.placeholder='e.g. Season 10';historySeason.maxLength=100;
 const persistHistory=btn('Save to historical testing corpus',async()=>{
  if(running||loadingFiles||loadingArchive||!visible())return;
  const links=input.value.trim().split(/\s+/).filter(Boolean),season=historySeason.value.trim();
  if(!league.value||!season||!links.length){status.textContent='Select a league and season label, then paste the replay links.';return;}
  if(links.length>500){status.textContent='Import at most 500 replay links per batch.';return;}
  if(!window.confirm('Store '+links.length+' replay references in the private historical testing corpus for '+season+'? No live records will change.'))return;
  loadingArchive=true;refresh();
  try{
   const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'archive-add',league:league.value,season,replays:links})}),x=await response.json();
   if(!response.ok||!x.saved)throw Error(x.error||'Historical corpus import could not be verified.');
   if(!visible())return;
   for(const link of links)addLink(link,'historical');input.value='';status.textContent=x.count+' historical replay references saved for '+x.season+'. Available to future parser tests; no live records changed.';
  }catch(e){if(visible())status.textContent=safeMsg(e);}finally{loadingArchive=false;refresh();}
 },'small-button');

 const current=btn('Load current season replays',()=>loadCorpus('current'));
 async function loadSeasons(){
  try{
   const r=await fetch(endpoint+'?scope=seasons',{credentials:'same-origin',cache:'no-store'}),x=await r.json();
   if(!r.ok||!x.testOnly||!Array.isArray(x.seasons)||!visible())return;
   const names=new Map();for(const row of x.seasons){if(!names.has(row.leagueId))names.set(row.leagueId,row.leagueName);}
   for(const [id,name] of names)league.append(new Option(name,id));
  }catch{/* All active leagues remains usable if the optional list fails. */}
 }
 const clear=btn('Clear test queue',()=>{if(running)return;jobs.clear();logCache.clear();cacheBytes=0;results=[];lastSelection='';report.replaceChildren();luckAudit.replaceChildren();luckAuditSerial++;nonLuckAudit.replaceChildren();nonLuckSerial++;status.textContent='Test queue cleared. No live records changed.';refresh();});
 function refresh(){const counts={current:0,historical:0,custom:0};for(const job of jobs.values())for(const source of job.corpora||[])counts[source]++;queue.textContent=jobs.size+' unique replay(s) queued · '+counts.current+' current · '+counts.historical+' historical · '+counts.custom+' custom (overlap counted once in queue). Maximum '+cap+'. Page session only.';const busy=running||loadingFiles||loadingArchive;start.disabled=busy||!jobs.size;retry.disabled=busy||!results.length||(!results.some(x=>x.error)&&results.length>=jobs.size)||lastSelection!==base.value+'|'+candidate.value;current.disabled=league.disabled=archive.disabled=add.disabled=clear.disabled=files.disabled=input.disabled=base.disabled=candidate.disabled=historySeason.disabled=persistHistory.disabled=busy;stop.hidden=!running;download.hidden=running||!results.length;privateExport.hidden=running||!results.length;privateExport.disabled=busy;if(!busy){void paintLuckAudit();void paintNonLuck();}}
 function addLink(value,corpus='custom'){if(typeof value!=='string')return;let id=value.trim();if(!id)return;if(id.startsWith('https://')){try{const u=new URL(id);if(u.origin!=='https://replay.pokemonshowdown.com'||u.username||u.password||u.search||u.hash)return;id=u.pathname.slice(1);}catch{return;}}if(!/^[a-z0-9][a-z0-9-]{4,179}$/i.test(id))return;const key=redact(id.toLowerCase()),old=jobs.get(key);if(!old&&jobs.size>=cap)return;const corpora=[...new Set([...(old?.corpora||[]),corpus])];jobs.set(key,{replay:!old||id.length>(old.replay||'').length?id:old.replay,title:key,corpora});}
 function addRaw(raw){if(jobs.size>=cap||typeof raw?.log!=='string'||new TextEncoder().encode(raw.log).length>512*1024)return;jobs.set('file-'+(++serial),{raw:{log:raw.log,format:typeof raw.format==='string'?raw.format:'',formatid:typeof raw.formatid==='string'?raw.formatid:''},title:'Uploaded log '+serial,corpora:['custom']});}
 function ingest(x){if(typeof x==='string'){if(x.includes('|win|'))addRaw({log:x});else for(const id of x.split(/\s+/))addLink(id);}else if(Array.isArray(x)){for(const row of x){if(jobs.size>=cap)break;ingest(row);}}else if(x&&typeof x==='object'){if(typeof x.log==='string')addRaw(x);else if(typeof x.replayId==='string')addLink(x.replayId);else if(typeof x.id==='string')addLink(x.id);else if(Array.isArray(x.replays))ingest(x.replays);}}
 files.addEventListener('change',async()=>{if(running||loadingFiles||loadingArchive)return;loadingFiles=true;refresh();let failed=0;const before=jobs.size;try{for(const file of files.files||[]){if(!visible())break;if(file.size>8*1024*1024){failed++;continue;}try{const text=await file.text();if(/\.json$/i.test(file.name))ingest(JSON.parse(text));else if(/\.html$/i.test(file.name)){const match=text.match(/<script\b[^>]*class=["']battle-log-data["'][^>]*>([\s\S]*?)<\/script>/i);if(!match)throw Error('No battle log found');addRaw({log:match[1].replace(/\\\//g,'/')});}else ingest(text);}catch{failed++;}}}finally{files.value='';loadingFiles=false;status.textContent=(jobs.size-before)+' replay(s) added.'+(failed?' '+failed+' file(s) could not be read or exceeded the size limit.':'');refresh();}});
 base.addEventListener('change',refresh);candidate.addEventListener('change',refresh);
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function obtain(job,signal=null){
  if(job.raw)return {raw:job.raw,id:null};
  if(logCache.has(job.replay))return logCache.get(job.replay);
  for(let attempt=0;attempt<3;attempt++){
   if(cancelled||!visible()||signal?.aborted)throw Object.assign(Error('Test stopped'),{code:'STOPPED'});
   let r,x,err;
   try{
    r=await fetch('/api/pilot/admin/parser-testing',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'acquire-log',replay:job.replay}),signal:signal&&typeof AbortSignal.any==='function'?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});
    try{x=await r.json();}catch{throw Object.assign(Error('Replay retrieval HTTP '+r.status+' ('+(r.headers.get('content-type')||'unknown content type')+')'),{retryable:r.status===429||r.status>=500,code:'HTTP_'+r.status});}
    if(!r.ok||!x.testOnly||!x.raw)throw Object.assign(Error(x.error||'Replay retrieval failed'),{retryable:x.retryable===true||r.status===429||r.status>=500,code:x.code||'HTTP_'+r.status});
    if(signal?.aborted||cancelled||!visible())throw Object.assign(Error('Test stopped'),{code:'STOPPED'});
    const item={raw:x.raw,id:x.replayId,expectedSha:x.logSha},size=new TextEncoder().encode(x.raw.log).length;
    if(cacheBytes+size<=32*1024*1024){logCache.set(job.replay,item);cacheBytes+=size;}
    return item;
   }catch(e){err=e;if(e instanceof TypeError||e.name==='TimeoutError')err=Object.assign(Error('Replay network request failed'),{retryable:true,code:'NETWORK_ERROR'});}
   if(signal?.aborted||cancelled||!visible())throw Object.assign(Error('Test stopped'),{code:'STOPPED'});
   if(!err.retryable||attempt===2)throw err;
   if(!signal)status.textContent='Temporary retrieval failure; retry '+(attempt+1)+' of 2 after a short cooldown.';
   await pause(1500*Math.pow(2,attempt));
  }
 }
 function localCompare(a,b,raw){
  if(!localWorker){try{localWorker=new Worker('/js/services/lamina-parser-lab-worker.js?v=CP4.285',{type:'module'});}catch{throw Object.assign(Error('Local parser worker unavailable'),{code:'LOCAL_WORKER_ERROR'});}}
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{localWorker?.terminate();localWorker=null;reject(Object.assign(Error('Local parser timed out'),{code:'LOCAL_TIMEOUT'}));},60000);
   localWorker.onmessage=e=>{clearTimeout(timer);if(e.data?.error)reject(Object.assign(Error(e.data.error),{code:e.data.code}));else resolve(e.data);};
   localWorker.onerror=()=>{clearTimeout(timer);localWorker?.terminate();localWorker=null;reject(Object.assign(Error('Local parser worker unavailable'),{code:'LOCAL_WORKER_ERROR'}));};
   localWorker.postMessage({a:{version:a.version,sha:a.sha},b:{version:b.version,sha:b.sha},...raw});
  });
 }
 async function run(resume=false){
  if(running||loadingFiles||loadingArchive||!visible())return;
  const a=versions.find(v=>v.version===base.value),b=versions.find(v=>v.version===candidate.value);if(!a||!b)return;
  const selection=a.version+'|'+b.version;if(resume&&lastSelection!==selection)return;lastSelection=selection;
  running=true;cancelled=false;if(!resume){results=[];report.replaceChildren();}else{results=results.filter(x=>!x.error);for(const node of report.querySelectorAll('[data-test-error]'))node.remove();}stop.disabled=false;refresh();let failed=results.filter(x=>x.comparison?.candidate?.issues?.length).length,review=results.filter(x=>x.comparison?.reviewRequired&&!x.comparison?.candidate?.issues?.length).length,consecutive=0;
  const completed=new Set(results.map(x=>x.title)),pendingJobs=[...jobs.values()].filter(job=>!completed.has(job.title));
  const started=performance.now(),timing={waitMs:0,parseMs:0,parsed:0};let prefetch=null;
  batchAbort=new AbortController();const signal=batchAbort.signal;
  try{
   const {orderedPrefetch}=await import('/js/services/lamina-parser-prefetch.mjs?v=core-1');
   prefetch=orderedPrefetch(pendingJobs,job=>obtain(job,signal),{width:4,shouldStop:()=>cancelled||signal.aborted||!visible()});
   for(;;){
   if(cancelled||!visible())break;
   const waitStart=performance.now(),entry=await prefetch.take();timing.waitMs+=performance.now()-waitStart;if(!entry||cancelled||!visible())break;
   const {title,corpora}=entry.item;
   try{if(!entry.ok)throw entry.error;const parseStart=performance.now();const x=await localCompare(a,b,entry.value);timing.parseMs+=performance.now()-parseStart;timing.parsed++;if(!x.testOnly||!x.validated)throw Error('Test not confirmed');consecutive=0;
    if(!visible())break;
    results.push({title,corpora,...x});const c=x.comparison;const bad=c.candidate.issues.length>0;if(bad)failed++;else if(c.reviewRequired)review++;
    const detail=el('details','diagnostics');detail.append(el('summary','',title+' · '+corpora.join(' + ')+' · '+(bad?'Invariant failure':c.reviewRequired?'Review required':'No differences')));
    detail.append(el('p','small muted',c.changes.length+' numeric changes · '+c.sections.length+' evidence changes · raw log SHA '+x.logSha.slice(0,12)));
    for(const issue of c.candidate.issues)detail.append(el('p','alert',issue));
    for(const change of c.changes)detail.append(el('p','small',change.pokemon+' · '+change.metric+': '+(change.before??'unknown')+' → '+(change.after??'unknown')));
    const evidence=el('details','diagnostics');evidence.append(el('summary','','Attribution, warnings and event evidence'));evidence.addEventListener('toggle',()=>{if(evidence.open&&!evidence.querySelector('pre'))evidence.append(el('pre','small',JSON.stringify({attribution:c.candidate.attribution,warnings:c.candidate.warnings,evidence:c.evidence},null,2)));});detail.append(evidence);report.append(detail);
   }catch(e){if(cancelled||!visible())break;failed++;results.push({title,corpora,error:safeMsg(e),code:e.code||'TEST_ERROR',retryable:e.retryable===true});const row=el('p','alert',title+': '+safeMsg(e));row.dataset.testError='true';report.append(row);consecutive=e.retryable?consecutive+1:0;if(consecutive>=3||['HTTP_401','HTTP_403','LOCAL_WORKER_ERROR','LOCAL_TIMEOUT','LOCAL_PARSER_ERROR'].includes(e.code))break;}
   status.textContent=results.length+' / '+jobs.size+' checked · '+review+' need review · '+failed+' failed';
  }}catch(e){if(visible())report.append(el('p','alert',safeMsg(e)));}finally{prefetch?.close();batchAbort?.abort();batchAbort=null;localWorker?.terminate();localWorker=null;running=false;refresh();const elapsed=(performance.now()-started)/1000;status.textContent=results.length+' / '+jobs.size+' checked · '+review+' need review · '+failed+' failed. '+(results.length<jobs.size?'Batch paused; retry failed / resume continues without repeating successful tests. ':'')+'Elapsed '+elapsed.toFixed(1)+'s · download wait '+(timing.waitMs/1000).toFixed(1)+'s · local compare '+(timing.parseMs/1000).toFixed(1)+'s. No live records changed.';}
 }
 const imports=el('div','admin-test-step'),runStep=el('div','admin-test-step'),resultsStep=el('div','admin-test-step');
 imports.append(el('h3','','1. Add test replays'),el('p','muted small','Paste links, upload raw logs or combine current-season and historical replay IDs. Private replay passwords are excluded from audit exports.'),input,append(el('div','toolbar'),add,archive),label('Current season league',league),current,label('Historical season label',historySeason),persistHistory,el('p','small muted','Save pasted links for future testing without creating live battle records. Raw logs are fetched when tests run.'),label('Upload replay files or JSON manifest',files),append(el('div','admin-queue-bar'),queue,clear));
 runStep.append(el('h3','','2. Compare parsers'),append(el('div','admin-test-selects'),label('Baseline parser',base),label('Candidate parser',candidate)),append(el('div','toolbar'),start,retry,stop),status);
 resultsStep.append(el('h3','','3. Review and export'),el('p','muted small','Expand a replay to inspect its numeric changes and attribution evidence.'),download,privateExport,el('p','small muted','Private review bundle includes checksum-verified original battle logs, not replay access tokens. Keep it private.'),nonLuckAudit,luckAudit,report);
 p.panel.append(imports,runStep,resultsStep);refresh();void loadSeasons();
}
function renderAchievementTesting(root){
 if(!canSiteAdmin())return;
 const p=card('Achievement Testing Hub','Read-only previews. Provisional matches are not awards.');
 root.append(p.panel);
 const awardPanel=card('Record verified battle awards','Record live-earned awards for official current-season replays. Test historical replays privately without granting coach achievements. Uncheck dry run only to record current-season awards.');
 root.append(awardPanel.panel);
 const leagueSelect=el('select'),awardInput=el('input'),awardStatus=el('p','small muted');awardInput.placeholder='Official replay link or ID';awardInput.setAttribute('aria-label','Official replay');leagueSelect.setAttribute('aria-label','League');awardStatus.setAttribute('role','status');
 const dryRun=el('input');dryRun.type='checkbox';dryRun.checked=true;const dryRunLabel=append(el('label','small'),dryRun,document.createTextNode(' Dry run (no awards saved)'));
 const awardResults=el('div','admin-test-results');let awardStopped=false,awardBusy=false,diagnosticRun=null;
 const awardVisible=()=>canSiteAdmin()&&awardPanel.panel.isConnected&&s.view==='site-admin'&&s.subview==='achievement-testing';
 async function recordOne(league,replay,historical=false,validate=false){
  const res=await fetch('/api/pilot/achievements/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:(validate?'validate-':'record-')+(historical?'historical':'current'),confirm:true,replayId:replay}),signal:AbortSignal.timeout(30000)});
  const x=await res.json();
  const {achievementDiagnosticRow}=await import('/js/services/lamina-achievement-export.mjs');
  diagnosticRun.rows.push(achievementDiagnosticRow(replay,res.status,x));exportAwards.disabled=false;
  if(!res.ok||(validate?x.dryRun!==true||x.evaluated!==true:!x.saved))throw Error((x.replayId?x.replayId+' · ':'')+(x.error||'Award recording failed')+(x.reason?' ('+x.reason+')':'')+(Array.isArray(x.missingMappings)&&x.missingMappings.length?' · Needs mapping: '+x.missingMappings.join(', '):'')+(x.mappingConflict?' · Both players map to the same account':''));
  return x;
 }
 async function runAwards(bulk,historical=false){
  const league=leagueSelect.value,validate=historical||dryRun.checked;
  if(awardBusy||!league||(!bulk&&!awardInput.value.trim())||(!validate&&!confirm(bulk?'Record verified battle awards for all available official replays in this league’s current season?':'Record verified awards for this official current-season replay?')))return;
  awardBusy=true;awardStopped=false;diagnosticRun={startedAt:new Date().toISOString(),scope:historical?'historical':bulk?'current':'single',dryRun:validate,leagueId:league,requested:0,rows:[],finished:false,stopped:false};exportAwards.disabled=true;recordButton.disabled=bulkButton.disabled=historicalButton.disabled=leagueSelect.disabled=awardInput.disabled=dryRun.disabled=true;stopAwards.disabled=!bulk;awardResults.replaceChildren();
  let checked=0,failed=0,total=0;
  try{
   let ids=[awardInput.value.trim()];
   if(historical){
    const res=await fetch('/api/pilot/achievements/'+encodeURIComponent(league)+'?scope=historical-recording',{credentials:'same-origin',cache:'no-store'});if(!res.ok)throw Error('Historical replay list unavailable');const x=await res.json();if(x.limited||x.unavailable)throw Error('Archive unavailable or exceeds safe batch limit');ids=x.ids||[];
   }else if(bulk){
    const res=await fetch('/api/pilot/admin/parser-testing?scope=current&league='+encodeURIComponent(league),{credentials:'same-origin',cache:'no-store'});if(!res.ok)throw Error('Current replay list unavailable');const x=await res.json();if(x.limited)throw Error('Replay list exceeds safe batch limit');ids=x.ids||[];
   }
   diagnosticRun.requested=ids.length;if(!ids.length)throw Error('No official replays found');
   for(const replay of ids){
    if(awardStopped||!awardVisible())break;
    awardStatus.textContent='Verifying '+(checked+failed+1)+' / '+ids.length;
    const before=diagnosticRun.rows.length;
    try{const x=await recordOne(league,replay,historical,validate);checked++;total+=x.awardCount;if(awardVisible())awardResults.append(el('p','small muted',x.replayId+' · '+x.awardCount+(validate?' potential awards':' awards recorded')+' · '+x.batchStatus+' batch · '+x.combatStatus+' combat'));}
    catch(e){failed++;if(diagnosticRun.rows.length===before){const {achievementDiagnosticRow}=await import('/js/services/lamina-achievement-export.mjs');diagnosticRun.rows.push(achievementDiagnosticRow(replay,null,{error:'Request unavailable'}));exportAwards.disabled=false;}if(awardVisible())awardResults.append(el('p','small muted','Replay '+(checked+failed)+' · '+safeMsg(e)));}
   }
   if(awardVisible())awardStatus.textContent=checked+' evaluated · '+total+(validate?' potential awards · ':' awards saved · ')+failed+' unresolved or unavailable · '+(ids.length-checked-failed)+' not checked.';
  }catch(e){diagnosticRun.error=safeMsg(e);if(awardVisible())awardStatus.textContent=safeMsg(e);}
  finally{diagnosticRun.stopped=awardStopped;diagnosticRun.finished=true;exportAwards.disabled=false;awardBusy=false;recordButton.disabled=bulkButton.disabled=historicalButton.disabled=leagueSelect.disabled=awardInput.disabled=dryRun.disabled=false;stopAwards.disabled=true;}
 }
 const recordButton=btn('Record verified awards',()=>runAwards(false),'primary-action');
 const bulkButton=btn('Record all current replays',()=>runAwards(true));
 const historicalButton=btn('Test historical archive',()=>runAwards(true,true));
 const exportAwards=btn('Export diagnostic JSON',async()=>{if(!diagnosticRun||!canSiteAdmin())return;const {buildAchievementExport}=await import('/js/services/lamina-achievement-export.mjs');const data=buildAchievementExport(diagnosticRun),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'})),a=el('a');a.href=url;a.download='lamina-achievement-diagnostics-'+diagnosticRun.scope+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});exportAwards.disabled=true;
 const stopAwards=btn('Stop',()=>{awardStopped=true;stopAwards.disabled=true;});
 recordButton.disabled=bulkButton.disabled=historicalButton.disabled=stopAwards.disabled=true;
 void fetch('/api/pilot/admin/parser-testing?scope=seasons',{credentials:'same-origin',cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json();}).then(x=>{for(const item of x.seasons||[])leagueSelect.append(new Option(item.leagueName+' · '+item.seasonName,item.leagueId));if([...leagueSelect.options].some(o=>o.value===s.leagueId))leagueSelect.value=s.leagueId;recordButton.disabled=bulkButton.disabled=historicalButton.disabled=!leagueSelect.value;}).catch(()=>{awardStatus.textContent='Current leagues unavailable.';});
 awardPanel.panel.append(append(el('div','toolbar'),leagueSelect,awardInput,recordButton,bulkButton,historicalButton,stopAwards,exportAwards),dryRunLabel,el('p','small muted','Diagnostic exports include Showdown usernames and rule evidence, not private replay links. Share only with authorized reviewers.'),awardStatus,awardResults);
 const scope=el('select'),input=el('input'),status=el('p','small muted'),results=el('div','admin-test-results');
 for(const [value,name] of [['single','Single replay'],['historical','Historical archive'],['current','Current seasons']])scope.append(new Option(name,value));
 input.placeholder='Showdown replay link or ID';input.setAttribute('aria-label','Replay link');scope.setAttribute('aria-label','Replay source');status.setAttribute('role','status');
 let stopped=false;
 const visible=()=>canSiteAdmin()&&p.panel.isConnected&&s.view==='site-admin'&&s.subview==='achievement-testing';
 const stop=btn('Stop',()=>{stopped=true;stop.disabled=true;});stop.disabled=true;
 const run=btn('Calculate previews',async()=>{
  stopped=false;run.disabled=true;stop.disabled=false;results.replaceChildren();
  let done=0,failed=0;const counts={matched:0,'not-matched':0,unresolved:0};
  async function request(query='',payload){
   const res=await fetch('/api/pilot/admin/parser-testing'+query,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),...(payload?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})});
   if(!res.ok)throw Error('Request failed');return res.json();
  }
  try{
   const ids=scope.value==='single'?[input.value.trim()]:(await request('?scope='+scope.value)).ids;
   if(!ids?.length||!ids[0])throw Error('No replays selected');
   for(const replay of ids){
    if(stopped||!visible())break;
    status.textContent='Checking '+(done+failed+1)+' / '+ids.length;
    try{
     const r=await request('',{action:'achievement-preview',replay});if(!visible())break;
     const d=el('details');d.append(el('summary','',r.replayId+' | '+r.counts.matched+' matched'));
     for(const rule of r.results){const item=el('details');item.append(el('summary','',rule.id+' | '+rule.status+(rule.provisional?' (provisional)':'')),el('pre','',JSON.stringify({side:rule.side,turn:rule.turn,reason:rule.reason,evidence:rule.evidence,awardState:rule.awardState,confirmationStatus:rule.confirmationStatus,confirmationEvidence:rule.confirmationEvidence,confirmationReason:rule.confirmationReason},null,2)));d.append(item);}
     results.append(d);for(const k of Object.keys(counts))counts[k]+=r.counts[k];done++;
    }catch{failed++;}
   }
   if(visible())status.textContent=done+' checked, '+failed+' unavailable, '+(ids.length-done-failed)+' not checked. '+counts.matched+' matched, '+counts['not-matched']+' unmatched, '+counts.unresolved+' unresolved.';
  }catch{if(visible())status.textContent='Unable to load selected replays.';}
  finally{run.disabled=false;stop.disabled=true;}
 },'primary-action');
 p.panel.append(append(el('div','toolbar'),scope,input,run,stop),status,results);
}
const spotlightPath='/api/pilot/release-spotlight',spotlightAdminPath='/api/pilot/admin/release-spotlight';
async function spotlightRequest(path,payload){
 const response=await fetch(path,{method:payload?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(7000),headers:{accept:'application/json',...(payload?{'content-type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Spotlight unavailable');
 return result;
}
// The modal appears before the first workspace render. A successful action
// persists the account acknowledgement and selects My Team / Achievements.
function showReleaseSpotlight(data,{preview=false}={}){
 return new Promise(resolve=>{
  const d=el('dialog','release-spotlight-dialog'),status=el('p','release-spotlight-status small muted');
  d.setAttribute('aria-labelledby','releaseSpotlightTitle');status.setAttribute('role','status');
  const finish=choice=>{d.close();d.remove();resolve(choice);};
  const action=btn(preview?'Close preview':data.spotlight.actionLabel,async()=>{
   if(preview){finish(false);return;}
   action.disabled=true;status.textContent='Opening your achievement history…';
   try{const result=await spotlightRequest(spotlightPath,{action:'acknowledge',generation:data.generation});if(!result.saved)throw Error('Acknowledgement unavailable');finish(true);}
   catch{status.textContent='Could not save your acknowledgement. Retry, or explore achievements now and see this announcement again next visit.';action.disabled=false;retryLater.hidden=false;}
  },'primary-action');
  const retryLater=btn('Explore without saving',()=>finish(true));retryLater.hidden=true;
  d.addEventListener('cancel',e=>{e.preventDefault();if(preview)finish(false);});
  const content=window.LaminaAchievementGallery.spotlightContent(data.spotlight,{preview});
  d.append(content,append(el('div','release-spotlight-actions'),action,retryLater),status);
  document.body.append(d);try{d.showModal();action.focus();}catch{d.remove();resolve(false);}
 });
}
async function applyReleaseSpotlight(){
 try{
  const data=await spotlightRequest(spotlightPath);
  if(!data.pending||!data.spotlight)return;
  if(await showReleaseSpotlight(data)){
   uiState('my-team').layoutPreview='actual';uiState('my-team').tab='achievements';s.view='my-team';s.subview='achievements';updateLocation();
  }
 }catch{/* A temporary service outage must not prevent access to Lamina. */}
}
function renderReleaseSpotlightAdmin(root){
 if(!canSiteAdmin())return;
 const p=card('Release spotlight','Publish the fresh-start achievement gallery to all members and show the announcement once per account. Legacy archive results remain private tests. Stopping the spotlight does not hide the gallery.');
 const status=el('p','small muted','Checking launch status…');status.setAttribute('role','status');let data=null,busy=false;
 const valid=()=>canSiteAdmin()&&p.panel.isConnected&&s.view==='site-admin';
 const preview=btn('Preview announcement',()=>{if(data?.spotlight)void showReleaseSpotlight(data,{preview:true});});
 const publish=btn('Launch for everyone',()=>void change('publish'),'primary-action'),stop=btn('Stop spotlight',()=>void change('stop'));
 function paint(){
  preview.disabled=busy||!data?.spotlight;publish.disabled=busy||!data?.ready||!data?.launchReadiness?.canLaunch;stop.disabled=busy||!data?.active;
  publish.textContent=data?.active?'Relaunch for everyone':'Launch for everyone';
  if(!data?.ready){status.textContent='Spotlight migration is not installed yet.';return;}
  status.textContent=(data.active?'Active':'Inactive')+' · Launch '+data.generation+' · '+data.acknowledged+' accounts acknowledged'+(data.launchReadiness?.storageReady?' · '+data.launchReadiness.evaluated+' live-earned replays · '+data.launchReadiness.awards+' live-earned awards'+(data.launchReadiness.historicalStorageReady?' · '+data.launchReadiness.historicalEvaluated+' archive test replays / '+data.launchReadiness.historicalAwards+' private test results (excluded)':''):' · Live award storage missing')+(data.launchReadiness?.canLaunch?'':' · Launch blocked');
 }
 async function load(){try{const x=await spotlightRequest(spotlightAdminPath);if(valid()){data=x;paint();}}catch(e){if(valid())status.textContent=safeMsg(e);}}
 async function change(action){
  if(busy||!data?.ready||!valid()||(action==='publish'&&!data.launchReadiness?.canLaunch))return;
  if(!confirm(action==='publish'?'Publish the fresh-start achievement collection and show this spotlight to all users on their next workspace visit? Historical archive results will not be awarded.':'Stop showing this spotlight to users who have not seen it?'))return;
  busy=true;paint();let error='';
  try{const x=await spotlightRequest(spotlightAdminPath,{action,generation:data.generation,confirm:true});if(!x.saved)throw Error('Launch not saved');}
  catch(e){error=safeMsg(e);}
  finally{busy=false;if(valid()){await load();if(error)status.textContent=error;}}
 }
 preview.disabled=publish.disabled=stop.disabled=true;
 p.panel.append(append(el('div','toolbar'),preview,publish,stop),status);root.append(p.panel);queueMicrotask(()=>{if(valid())void load();});
}
function renderSiteAdmin(root,data){
 root.classList.add('site-admin-workspace');
 root.append(heading('Site Admin Hub','League support and platform operations'));
 const tabs=window.LaminaAdminHub.items();
 pageTabs(root,tabs,s.subview,(body,tab)=>{
   body.classList.add('site-admin-pane');
   if(tab==='leagues')window.LaminaAdminHub.leagueSupport(body,{valid:()=>canSiteAdmin()&&s.view==='site-admin'&&body.isConnected,onOpen:(league,role)=>location.assign('/lamina-workspace.html?league='+encodeURIComponent(league)+'&view='+(['owner','admin','commissioner','manager'].includes(role)?'admin':'my-team')),onChanged:(league,action)=>{if(action==='delete'&&(s.profile?.memberships||[]).some(m=>m.leagueId===league)){location.replace('/lamina-workspace.html?view=site-admin');return true;}return false;}});
   else if(tab==='parser-testing')renderParserTestingHub(body,data);
   else if(tab==='achievement-testing')renderAchievementTesting(body);
   else if(tab==='achievement-analytics')renderAchievementAnalytics(body);
   else if(tab==='release-spotlight'){renderReleaseSpotlightAdmin(body);renderDiscoveryEventAdmin(body);renderAchievementCelebrationPreview(body);if(window.LaminaSpiritUI?.renderAdmin){const scope=currentScope(),valid=()=>canSiteAdmin()&&currentScope()===scope&&s.view==='site-admin'&&s.subview==='release-spotlight';window.LaminaSpiritUI.renderAdmin(body,{call:p=>discoveryRequest(discoveryAdminPath,p),allowed:valid,onGrantChanged:async()=>{await fetchPreferences(s.leagueId);readCache.clear();renderedViews.clear();},onExplore:launchSpiritPractice});}}
   else if(tab==='parser-registry')renderSiteParserRegistry(body,data);
   else if(tab==='accounts')renderSiteAccounts(body,data);
   else if(tab==='infrastructure')renderSiteInfrastructure(body,data);
   else if(tab==='mvp-setup')renderSiteMvpSetup(body,data);
   else if(tab==='discord-bot')renderDiscordMvp(body);
   else if(tab==='elo')renderSiteElo(body,data);
   else if(tab==='live-activity')renderLiveActivity(body);
   else if(tab==='user-analytics')renderUserAnalytics(body);
   else if(tab==='victors-sorrow'&&canSiteAdmin()){const p=card('The Victor’s Sorrow','Private playtest · Four trials, three paths, reward design gallery. Six field moves, no battles. Playtest clears remain local; permanent cosmetic grants are separate from quest completion.');const a=link('Open private playtest','/private-preview/victors-sorrow?league='+encodeURIComponent(s.leagueId),'small-button');a.target='_blank';a.rel='noopener noreferrer';p.panel.append(append(el('div','toolbar'),a));body.append(p.panel);void renderVictorAdminWardrobe(body);}
   else if(tab==='design-preview'&&canSiteAdmin()){const scope=currentScope();window.LaminaCosmeticsPreview.render(body,{allowed:()=>canSiteAdmin()&&currentScope()===scope&&s.view==='site-admin',legacyBanner:lakeCovenantBanner,loadCosmeticCopy:async()=>{const prefs=await fetchPreferences(s.leagueId);if(!prefs)throw Error('League changed');return prefs.cosmeticCopy||{};},saveCosmeticCopy:async changes=>{const league=s.leagueId,result=await persistPreference({cosmeticCopy:changes},league);if(currentScope()===scope&&s.leagueId===league){window.LaminaCosmeticCopy?.set(result.cosmeticCopy||{});readCache.clear();renderedViews.clear();void fetchPreferences(league).catch(()=>{});}return result.cosmeticCopy;},loadTrophyNames:async()=>{const prefs=await fetchPreferences(s.leagueId);if(!prefs)throw Error('League changed');return prefs.trophyNames||{};},saveTrophyName:async(season,name)=>{const result=await persistPreference({championshipTrophyName:{season,name}},s.leagueId);readCache.clear();renderedViews.clear();void fetchPreferences(s.leagueId).catch(()=>{});return result.trophyNames;},previewAchievement:tier=>getCelebrationService().preview(tier),renderLayout:(host,options)=>window.SBL.laminaDesignPreview.render(host,options)});}
   else renderSiteAdminOverview(body,data);
 },{navigation:window.LaminaAdminHub.navigation});
}
function renderAchievementAnalytics(root){
 if(!canSiteAdmin())return;
 const scope=currentScope(),league=s.leagueId,id=s.renderId;
 const valid=()=>canSiteAdmin()&&currentScope()===scope&&s.renderId===id&&s.view==='site-admin'&&s.subview==='achievement-analytics'&&root.isConnected;
 window.LaminaAchievementAnalytics.render(root,{league,leagueName:s.leagueName,valid,load:leagueId=>request('/api/pilot/admin/achievement-analytics'+(leagueId?'?league='+encodeURIComponent(leagueId):''))});
}
function renderUserAnalytics(root){
 if(!canSiteAdmin())return;
 const scope=currentScope(),league=s.leagueId,id=s.renderId;
 const valid=()=>canSiteAdmin()&&currentScope()===scope&&s.renderId===id&&s.view==='site-admin'&&s.subview==='user-analytics'&&root.isConnected;
 window.LaminaUserAnalytics.render(root,{league,valid,load:days=>request('/api/pilot/admin/user-analytics/'+encodeURIComponent(league)+'?days='+days)});
}
function renderLiveActivity(root){
 if(!canSiteAdmin())return;
 const scope=currentScope(),league=s.leagueId,id=s.renderId;
 const valid=()=>canSiteAdmin()&&currentScope()===scope&&s.renderId===id&&s.view==='site-admin'&&root.isConnected&&!root.hidden;
 const panel=card('Live activity','Online members in this league. A visible tab checking in within two minutes counts as online; hidden tabs and members who turn sharing off may not appear.');
 const status=el('p','small muted','Loading…'),list=el('div','live-activity-list');
 let busy=false;
 async function refresh(){if(busy||!valid())return;busy=true;try{
 const data=await request('/api/pilot/admin/presence/'+encodeURIComponent(league));if(!valid())return;if(data.leagueId!==league||!Array.isArray(data.people))throw Error('Activity scope check failed');
 list.replaceChildren();status.textContent=data.people.length+' online now'+(data.partial?' (partial list)':'')+' · Refreshes every 15 seconds';
 for(const p of data.people){const row=el('div','live-activity-row'),identity=el('div');identity.append(el('strong','',p.name),el('small','muted',p.franchise||'Unassigned'));row.append(el('span','live-activity-dot'),identity,el('span','',p.section),el('small','muted',p.secondsAgo+'s ago'));list.append(row);}
 if(!data.people.length)list.append(el('p','muted','No members currently sharing online activity.'));
 }catch(e){if(valid()){list.replaceChildren();status.textContent=safeMsg(e);}}finally{busy=false;}}
 panel.head.append(btn('Refresh',()=>void refresh(),'small-button'));panel.panel.append(status,list);root.append(panel.panel);
 const timer=setInterval(()=>{if(!root.isConnected||!canSiteAdmin()||currentScope()!==scope||s.renderId!==id){clearInterval(timer);list.replaceChildren();return;}if(valid()&&document.visibilityState==='visible')void refresh();},15000);
 // The pane is attached just after the tab renderer returns.
 queueMicrotask(()=>void refresh());
 }
function renderSiteElo(root,data){
 if(!canSiteAdmin())return;
 const model=data.elo?.elo;
 root.append(heading('Private Elo ratings',s.leagueName+' · '+(data.elo?.season?.name||'Active season')));
 const history=card('Historical battle imports','Import completed Showdown battles for Elo only. Map each player to their coach identity, including departed players. Current-season standings and statistics are unchanged.');
 const status=el('p','small muted','Loading historical matches…'),controls=el('div','elo-import-controls'),list=el('div','stats-scroll elo-import-table');
 history.panel.classList.add('elo-history-panel');history.panel.append(controls,status);const saved=el('details','elo-saved');saved.append(el('summary','','Imported battle history'),list);history.panel.append(saved);root.append(history.panel);
 const league=s.leagueId,path='/api/pilot/admin/historical-elo?league='+encodeURIComponent(league);
 let historyData=null,preview=null,previewLink='';
 const link=el('input');link.type='text';link.placeholder='Showdown replay link';link.setAttribute('aria-label','Historical replay link');
 const inspect=el('button','table-action','Preview battle');inspect.type='button';
 const p1=el('select'),p2=el('select');p1.setAttribute('aria-label','Player one coach');p2.setAttribute('aria-label','Player two coach');
 const add=el('button','table-action','Import into Elo');add.type='button';add.disabled=true;
 const mapping=el('div','elo-mapping');mapping.hidden=true;mapping.append(p1,p2,add);
 const manual=el('details','elo-manual'),manualRow=el('div','elo-manual-row');manualRow.append(link,inspect);manual.append(el('summary','','Add a replay manually'),manualRow,mapping);controls.append(manual);
 async function call(payload){
  const r=await fetch(path,{method:payload?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:payload?{'content-type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Historical Elo unavailable');return data;
 }
 const archiveLoad=el('button','table-action','Load historical replays'),archiveCommit=el('button','primary-action','Import ready battles'),archiveStop=el('button','table-action','Stop after current battle');
 const archiveStatus=el('p','small muted'),archiveList=el('div','stats-scroll');const syncElo=el('button','primary-action','Sync processed career replays to Elo');syncElo.type='button';syncElo.disabled=true;
 archiveCommit.disabled=true;archiveStop.hidden=true;
 const toolbar=el('div','elo-toolbar'),archiveIntro=el('div','elo-intro');archiveIntro.append(el('h3','','Import from archive'),el('p','small muted','Load past battles, resolve each unique username once, then import all ready battles.'));toolbar.append(syncElo,archiveLoad,archiveCommit,archiveStop);archiveList.classList.add('elo-import-table');controls.prepend(archiveIntro,toolbar,archiveStatus,archiveList);
 archiveLoad.disabled=true;let archiveJobs=[],identityRows=new Map(),archiveBusy=false,archiveCancelled=false,archiveLimited=false;
 const visible=()=>history.panel.isConnected&&s.leagueId===league&&canSiteAdmin();
 const keyFor=name=>String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const ready=j=>j.outcome&&!j.imported&&j.p1?.value&&j.p2?.value&&j.p1.value!==j.p2.value;
 const setBusy=busy=>{archiveBusy=busy;syncElo.disabled=busy||!historyData||historyData.before===null;archiveLoad.disabled=busy||!historyData||historyData.before===null;archiveCommit.disabled=busy||!archiveJobs.some(ready);archiveStop.hidden=!busy;inspect.disabled=busy||!historyData||historyData.before===null||!link.value.trim();add.disabled=busy||!preview;link.disabled=busy;for(const row of identityRows.values())if(row.select)row.select.disabled=busy;};
 archiveStop.addEventListener('click',()=>{archiveCancelled=true;archiveStop.disabled=true;});
 syncElo.addEventListener('click',async()=>{
  if(archiveBusy||!historyData||historyData.before===null||!confirm('Sync parsed historical battles with verified dated outcomes and two matched coaches to private Elo? Existing imported matches are kept.'))return;
  archiveCancelled=false;archiveStop.disabled=false;setBusy(true);let cursor='',scanned=0,added=0,unmapped=0,unavailable=0,ineligible=0;
  try{
   archiveStatus.textContent='Checking processed historical career replays…';
   while(!archiveCancelled&&visible()){
    const x=await call({action:'career-archive-sync',cursor,confirm:true});
    scanned+=x.scanned;added+=x.added;unmapped+=x.unmapped;unavailable+=x.unavailable;ineligible+=x.ineligible;
    archiveStatus.textContent=scanned+' checked · '+added+' added to Elo · '+unmapped+' unresolved · '+(unavailable+ineligible)+' unavailable or ineligible';
    if(x.done)break;if(!x.cursor||x.cursor===cursor)throw Error('Sync made no progress. Retry safely.');cursor=x.cursor;
   }
   if(visible()){await refresh();archiveStatus.textContent=scanned===0?'No new processed career replays. Check Historical career import if the archive has not been processed; otherwise all eligible battles may already be synced.':(archiveCancelled?'Paused. ':'Finished. ')+added+' added to Elo; '+unmapped+' need two confirmed identities; '+(unavailable+ineligible)+' unavailable or ineligible. Resolve replay usernames in Historical career import, then sync again. Reload to see refreshed ratings.';}
  }catch(e){archiveStatus.textContent=added+' saved before stopping. '+e.message;}
  finally{setBusy(false);}
 });
 function archiveSelect(name,id){
  const select=el('select');select.setAttribute('aria-label',name+' coach');
  const empty=el('option','','Select coach');empty.value='';select.append(empty);
  for(const f of historyData.coaches){const o=el('option','',f.name);o.value=f.id;select.append(o);}
  const guest=el('option','','Historical guest: '+name);guest.value='guest:'+String(name).toLowerCase().replace(/[^a-z0-9]/g,'');select.append(guest);select.value=id||'';return select;
 }
 function paintArchive(){
  archiveList.replaceChildren();identityRows=new Map();
  if(!archiveJobs.length)return;
  for(const j of archiveJobs){if(!j.outcome)continue;for(const side of ['p1','p2']){
   const name=j.outcome[side],key=keyFor(name);let row=identityRows.get(key);
   if(!row){row={key,name,count:0,suggestions:new Set()};identityRows.set(key,row);}
   row.count++;row.suggestions.add(j.suggested?.[side+'Id']||'');
  }}
  const summary=el('p','small muted'),resolve=el('div','elo-toolbar'),guestAll=el('button','table-action','Mark remaining as historical guests');guestAll.type='button';resolve.append(guestAll);
  const table=el('table','stats-table elo-table'),head=el('thead'),h=el('tr'),body=el('tbody');
  for(const label of ['Showdown username','Battles','Coach identity','Status'])h.append(el('th','',label));head.append(h);
  for(const row of [...identityRows.values()].sort((a,b)=>a.name.localeCompare(b.name))){
   const unique=row.suggestions.size===1?[...row.suggestions][0]:'';
   const saved=historyData.aliases?.find(x=>x.key===row.key)?.coachId;
   // Do not silently assume an unknown username is a departed coach.
   const initial=saved|| (unique.startsWith('account:')?unique:'');
   row.select=archiveSelect(row.name,initial);row.status=el('td','');
   const tr=el('tr'),td=el('td');td.append(row.select);tr.append(el('td','',row.name),el('td','',row.count),td,row.status);body.append(tr);
   row.select.addEventListener('change',()=>update());
  }
  table.append(head,body);
  const detail=el('details','elo-saved'),detailTitle=el('summary','','Battle review'),battleTable=el('table','stats-table elo-table'),bh=el('thead'),br=el('tr'),bb=el('tbody');
  for(const label of ['Battle','Date','Winner','Status'])br.append(el('th','',label));bh.append(br);
  for(const j of archiveJobs){
   const out=j.outcome,tr=el('tr');j.note=el('td','',j.error||'');
   if(out){j.p1=identityRows.get(keyFor(out.p1)).select;j.p2=identityRows.get(keyFor(out.p2)).select;}
   tr.append(el('td','',out?out.p1+' vs '+out.p2:j.id.replace(/-[a-z0-9]{31}pw$/i,'')),el('td','',out?new Date(out.playedAt*1000).toISOString().slice(0,10):''),el('td','',out?out[out.winnerSide]:''),j.note);bb.append(tr);
  }
  battleTable.append(bh,bb);detail.append(detailTitle,battleTable);
  function update(){
   for(const row of identityRows.values())row.status.textContent=!row.select.value?'Needs mapping':row.select.value.startsWith('guest:')?'Historical guest':'Mapped';
   for(const j of archiveJobs)if(!j.imported&&!j.error)j.note.textContent=ready(j)?'Ready':'Needs distinct coach mappings';
   const count=archiveJobs.filter(ready).length,missing=[...identityRows.values()].filter(row=>!row.select.value).length;
   summary.textContent=identityRows.size+' unique usernames · '+missing+' unresolved · '+count+' battles ready to import';
   archiveCommit.textContent='Import '+count+' ready battles';guestAll.disabled=archiveBusy||!missing;setBusy(archiveBusy);
  }
  guestAll.addEventListener('click',()=>{if(archiveBusy||!window.confirm('Treat all remaining unmatched usernames as separate historical guests? Returning coaches should be mapped to their accounts first.'))return;for(const row of identityRows.values())if(!row.select.value)row.select.value='guest:'+row.key;update();});
  archiveList.append(summary,resolve,table,detail);update();
 }
 archiveLoad.addEventListener('click',async()=>{
  if(archiveBusy)return;archiveCancelled=false;archiveStop.disabled=false;setBusy(true);
  archiveJobs=[];identityRows=new Map();archiveList.replaceChildren();
  try{
   if(!historyData)historyData=await call();
   if(historyData.before===null)throw Error('Set the current-season start date first.');
   const response=await fetch(path+'&scope=archive',{credentials:'same-origin',cache:'no-store'}),inventory=await response.json();
   if(!response.ok||!Array.isArray(inventory.ids))throw Error(inventory.error||'Historical archive unavailable');
   archiveLimited=!!inventory.limited;
   for(const [i,id] of inventory.ids.entries()){
    if(archiveCancelled||!visible())break;
    archiveStatus.textContent='Checking historical battles: '+(i+1)+' / '+inventory.ids.length;
    try{const x=await call({action:'preview',replayId:id});archiveJobs.push({id,outcome:x.outcome,suggested:x.suggested});}catch(e){archiveJobs.push({id,error:e.message});}
   }
   if(!visible())return;paintArchive();
   archiveStatus.textContent=archiveJobs.filter(j=>j.outcome).length+' verified; '+archiveJobs.filter(j=>j.error).length+' unavailable or ineligible. Review the selected coach mappings before importing.'+(archiveLimited?' Archive source limit reached.':'')+(archiveCancelled?' Scan stopped.':'');
  }catch(e){archiveStatus.textContent=e.message;}finally{setBusy(false);}
 });
 archiveCommit.addEventListener('click',async()=>{
  if(archiveBusy)return;const jobs=archiveJobs.filter(ready).map(j=>({j,p1Id:j.p1.value,p2Id:j.p2.value}));
  if(!jobs.length||!window.confirm('Import '+jobs.length+' ready historical battles into Elo only?'))return;
  archiveCancelled=false;archiveStop.disabled=false;setBusy(true);let ok=0,failed=0;
  try{const mappings=[...identityRows.values()].filter(row=>row.select.value).map(row=>({key:row.key,coachId:row.select.value}));for(let i=0;i<mappings.length;i+=50)await call({action:'save-mappings',mappings:mappings.slice(i,i+50)});
  for(const [i,{j,p1Id,p2Id}] of jobs.entries()){
   if(archiveCancelled||!visible())break;archiveStatus.textContent='Importing '+(i+1)+' / '+jobs.length;
   try{await call({action:'import',replayId:j.id,p1Id,p2Id,expectedP1:j.outcome.p1,expectedP2:j.outcome.p2});j.imported=true;j.note.textContent='Imported';ok++;}
   catch(e){j.note.textContent=e.message;failed++;}
  }if(visible()){await refresh();archiveStatus.textContent=ok+' imported, '+failed+' failed.'+(archiveCancelled?' Stopped.':'')+' Reload this page to refresh ratings.';}}
  catch(e){archiveStatus.textContent=e.message;}finally{setBusy(false);}
 });
 function clearPreview(){preview=null;mapping.hidden=true;add.disabled=true;}
 link.addEventListener('input',()=>{clearPreview();setBusy(archiveBusy);});
 async function refresh(){
  historyData=await call();if(s.leagueId!==league)return;
  status.textContent=historyData.rows.length+' imported historical battles.'+(historyData.before===null?' Set your active-season start date in replay import settings first.':'');
  setBusy(archiveBusy);list.replaceChildren();
  const names=new Map(historyData.coaches.map(x=>[x.id,x.name]));
  const table=el('table','stats-table'),head=el('thead'),h=el('tr'),body=el('tbody');
  for(const label of ['Date','Players / coaches','Winner','Action'])h.append(el('th','',label));head.append(h);
  for(const x of historyData.rows){const row=el('tr');row.append(el('td','',new Date(x.playedAt*1000).toISOString().slice(0,10)),el('td','',x.p1+' ('+(names.get(x.p1Id)||(x.p1Id?.startsWith('guest:')?'Historical guest':'Unknown'))+') vs '+x.p2+' ('+(names.get(x.p2Id)||(x.p2Id?.startsWith('guest:')?'Historical guest':'Unknown'))+')'),el('td','',x.winnerSide==='p1'?x.p1:x.p2));const td=el('td'),remove=el('button','table-action','Remove');remove.type='button';remove.addEventListener('click',async()=>{if(!window.confirm('Remove this battle from historical Elo?'))return;remove.disabled=true;try{await call({action:'delete',replayId:x.replayId});await refresh();status.textContent+=' Reload this page to refresh ratings.';}catch(e){status.textContent=e.message;remove.disabled=false;}});td.append(remove);row.append(td);body.append(row);}
  table.append(head,body);list.append(table);
 }
 inspect.addEventListener('click',async()=>{if(!historyData||!link.value.trim()||archiveBusy)return;clearPreview();inspect.disabled=true;try{const input=link.value.trim(),x=await call({action:'preview',replayId:input});if(s.leagueId!==league||link.value.trim()!==input)return;preview=x.outcome;previewLink=input;for(const [select,name] of [[p1,preview.p1],[p2,preview.p2]]){select.replaceChildren();const blank=el('option','',name+' → select coach');blank.value='';select.append(blank);for(const f of historyData.coaches){const o=el('option','',f.name);o.value=f.id;select.append(o);}const guest=el('option','','Historical guest: '+name);guest.value='guest:'+String(name).toLowerCase().replace(/[^a-z0-9]/g,'');select.append(guest);select.value=(select===p1?x.suggested?.p1Id:x.suggested?.p2Id)||'';}mapping.hidden=false;add.disabled=false;status.textContent='Verified '+preview.p1+' vs '+preview.p2+'; winner: '+(preview.winnerSide==='p1'?preview.p1:preview.p2)+'. Select both coaches.';}catch(e){status.textContent=e.message;}finally{setBusy(false);}});
 add.addEventListener('click',async()=>{if(!preview||!p1.value||!p2.value||p1.value===p2.value){status.textContent='Select two distinct coaches.';return;}add.disabled=true;try{await call({action:'import',replayId:previewLink,p1Id:p1.value,p2Id:p2.value,expectedP1:preview.p1,expectedP2:preview.p2});clearPreview();link.value='';await refresh();status.textContent+=' Reload this page to refresh ratings.';}catch(e){status.textContent=e.message;add.disabled=false;}});
 inspect.disabled=true;refresh().catch(e=>{status.textContent=e.message;setBusy(false);});
 if(!model||data.elo?.league?.leagueId!==s.leagueId){childrenEmpty(root,'No Elo ratings available','Select a league with an active season and verified fixtures.');return;}
 root.append(metrics([['Starting rating',fmt(model.startRating),'Every coach'],['K-factor',fmt(model.kFactor),'Rating adjustment'],['Verified matches',fmt(model.matches),'Historical + current'],['Historical matches',fmt(model.historicalMatches||0),'Elo only'],['Departed coaches',fmt(model.departedCoaches||0),'Retained internally']]));
 const p=card('Active coach ratings','Ratings follow the coach. Fixture odds use the current franchise assignment. Historical guests remain in the calculation but not this table.');
 const wrap=el('div','stats-scroll'),table=el('table','stats-table lamina-stat-table'),head=el('thead'),h=el('tr'),body=el('tbody');
 for(const label of ['#','Coach','Franchise','Elo','Played','W–L','Last change','Last week'])h.append(el('th','',label));head.append(h);
 for(const [i,r] of model.ratings.entries()){const row=el('tr');for(const v of [i+1,r.coach||'Coach',r.team,r.rating.toFixed(1),r.games,r.wins+'–'+r.losses,r.lastChange===null?'N/A':(r.lastChange>0?'+':'')+r.lastChange.toFixed(1),r.lastWeek??'N/A'])row.append(el('td','',v));body.append(row);}
 table.append(head,body);wrap.append(table);p.panel.append(wrap,el('p','small muted','Starting rating: 1500. Historical matches apply in date order before the active season. Results in the same fixture week update simultaneously. Unverified matches do not affect ratings. Public fixture popups expose estimates only, not this table.'));
 root.append(p.panel);
}
function renderSiteAdminOverview(root,data){
 const t=data.totals||{},active=data.parsers?.active?.version,latest=data.parsers?.versions?.at(-1)?.version;
 root.append(metrics([
   ['Leagues',fmt(t.leagues),'Platform-wide'],
   ['Legacy accounts',fmt(t.legacyAccounts),'Identity mappings'],
   ['Active members',fmt(t.activeMemberships),'All leagues'],
   ['Active franchises',fmt(t.activeFranchises),'All leagues']
 ]));
 const statuses={'parser-registry':active?'v'+active:'No active parser','infrastructure':data.infrastructure?'Audit available':'Audit unavailable','mvp-setup':data.mvpSetup?.ready?'Enabled':'Setup required'};
 root.append(window.LaminaAdminHub.directory(key=>root.closest('.site-admin-workspace')?.querySelector('.section-tab[data-section="'+key+'"]')?.click(),statuses));
 if(latest&&active!==latest)root.append(el('p','small muted','Reviewed parser v'+latest+' is available. Testing and activation are separate actions.'));
}
function renderSiteParserRegistry(root,data){
 const registry=card('Replay parser','One authoritative parser for all new imports. Changing versions does not rewrite existing replay records.');
 const state=data.parsers;
 if(!state)registry.panel.append(el('p','muted','Parser registry unavailable.'));
 else{
 registry.panel.append(smallLine('Active parser',state.active?.version||'None'));
 const versions=state.versions.slice().reverse(),latest=versions[0];
 const summary=el('div','admin-parser-summary');
 summary.append(smallLine('Latest reviewed',latest?'v'+latest.version:'None'),smallLine('Available versions',String(versions.length)));
 registry.panel.append(summary);
 const history=el('details','diagnostics admin-parser-history');history.append(el('summary','','Previous versions and rollback'));
 for(const v of versions){
   const row=el('div','parser-version-row'),info=el('div');info.append(el('strong','','v'+v.version),el('p','small muted',v.conflict?'Version conflict':state.active?.sha===v.sha?'Active':v.registered?'Registered':'Reviewed build'));
   const b=btn('Activate',async e=>{if(!confirm('Activate parser v'+v.version+' for all future imports? Existing replay data will not change.'))return;const button=e.currentTarget;button.disabled=true;try{const r=await fetch('/api/pilot/admin/parsers',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({version:v.version,sha:v.sha,previousId:state.active?.id??null,confirm:true})});const result=await r.json();if(!r.ok||!result.saved)throw Error(result.error||'Activation not confirmed');s.data={};readCache.clear();renderedViews.clear();await refreshView(true);note('Parser v'+v.version+' activated.');}catch(err){note(safeMsg(err),true);}finally{button.disabled=false;}});
   b.disabled=v.conflict||state.active?.sha===v.sha;if(state.active?.sha===v.sha)b.textContent='Active';row.append(info,b);(v===latest||state.active?.sha===v.sha?registry.panel:history).append(row);
 }
 if(history.children.length>1)registry.panel.append(history);
 }
 root.append(registry.panel);
}
function renderSiteAccounts(root,data){
 const recovery=card('Account recovery diagnostics','Check an original account email. Read-only; does not send email, change access or reset a password.');
 const email=el('input'),out=el('div','small muted');email.type='email';email.autocomplete='off';email.placeholder='Original account email';email.setAttribute('aria-label','Original account email');out.setAttribute('role','status');
 const check=btn('Check account',async()=>{const value=email.value.trim();if(!value||!email.checkValidity()){out.textContent='Enter a valid email.';return;}check.disabled=true;out.textContent='Checking…';
 try{const r=await fetch('/api/pilot/admin/recovery-inspection',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({email:value})});const x=await r.json();if(!r.ok)throw Error(x.error||'Inspection unavailable');out.replaceChildren(el('strong','',String(x.reason).replaceAll('_',' ')));for(const [k,v] of Object.entries(x)){if(k==='reason')continue;out.append(smallLine(k.replace(/([A-Z])/g,' $1'),v===null?'Unknown':String(v)));}}catch(e){out.textContent=safeMsg(e);}finally{check.disabled=false;}});
 recovery.panel.append(email,check,out);root.append(recovery.panel);
 const p=card('Privileged access','Site-wide powers are distinct from league commissioner permissions.');
 p.panel.append(smallLine('Site admin',data.siteAdmin?.role||'Active'));
 p.panel.append(smallLine('Private draft queue inspector','Disabled, pending explicit site-admin-only port'));
 p.panel.append(smallLine('User management','Not yet migrated'));
 p.panel.append(smallLine('League management','Use Leagues in the Site Admin Hub for support access and recoverable deletion'));
 root.append(p.panel);
}
function renderSiteInfrastructure(root,data){
 const infra=card('Infrastructure readiness','Read-only live D1 checks. Passing these checks is not final cutover approval.');
 if(!data.infrastructure)infra.panel.append(el('p','muted','Audit unavailable.'));
 else for(const c of data.infrastructure.checks||[]){const row=el('div','parser-version-row');row.append(append(el('div'),el('strong','',c.label),el('p','small muted',c.detail)),tag(c.status));infra.panel.append(row);}
 const exceptions=data.infrastructure?.accountReview?.exceptions||[];
 if(exceptions.length){
  const review=card('Account exceptions','Read-only eligibility blockers. No grants or identity records are changed.');
  for(const x of exceptions){const row=el('div','parser-version-row');row.append(append(el('div'),el('strong','',x.username),el('p','small muted',x.reasons.join('; '))),tag('review'));review.panel.append(row);}
  infra.panel.append(review.panel);
 }
 const rr=data.infrastructure?.replayReview;
 if(rr?.copyable>0&&!rr.invalid&&!rr.scopeConflicts&&data.infrastructure.checks?.find(c=>c.id==='replays')?.status!=='blocked')infra.panel.append(btn('Copy legacy-only replays',async e=>{
   if(!confirm('Copy '+rr.copyable+' legacy-only replay records into the canonical store? Originals, fixture results and MVP votes will remain unchanged.'))return;
   const b=e.currentTarget;b.disabled=true;
   try{const r=await fetch('/api/pilot/admin/replay-reconciliation',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({confirm:true})});const x=await r.json();if(!r.ok||x.saved!==true)throw Error(x.error||'Reconciliation not confirmed');s.data={};readCache.clear();renderedViews.clear();await refreshView(true);note(x.copied+' legacy replay records copied. Originals retained.');}catch(err){note(safeMsg(err),true);}finally{b.disabled=false;}
 }));
 root.append(infra.panel);
 const backfillScope=currentScope();window.LaminaUtilityBackfill?.render(root,{preferredLeague:s.leagueId,allowed:()=>canSiteAdmin()&&currentScope()===backfillScope&&s.view==='site-admin',onSaved:()=>{readCache.clear();renderedViews.clear();}});
}
function renderSiteMvpSetup(root,data){
 const setup=card('MVP activation','Install the required privacy and audit schema on staging D1.');
 const info=data.mvpSetup;
 if(!info)setup.panel.append(el('p','muted','Setup status unavailable.'));
 else{setup.panel.append(smallLine('Audit schema',info.auditInstalled?'Installed':'Required'),smallLine('Publication schema',info.publicationInstalled?'Installed':'Required'),smallLine('MVP voting',info.ready?'Enabled':'Not ready'));
 if(!info.auditInstalled||!info.publicationInstalled)setup.panel.append(btn('Install MVP schema',async e=>{
   if(!confirm('Install the reviewed MVP schema in staging? Existing votes remain unchanged and private.'))return;
   const button=e.currentTarget;button.disabled=true;
   try{const r=await fetch('/api/pilot/admin/mvp-setup',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-lamina-confirm':'install-mvp-schema'},body:'{}'});const result=await r.json();if(!r.ok||!result.saved)throw Error(result.error||'Setup not confirmed');await refreshView(true);note('MVP schema installed.');}catch(err){note('MVP setup failed: '+safeMsg(err),true);}finally{button.disabled=false;}
 }));}
 root.append(setup.panel);
}
function renderDiscordMvp(root,{leagueAdmin=false,autoScan=false}={}){
 if(leagueAdmin?!canLeagueAdmin():!canSiteAdmin())return;
 const league=s.leagueId,scope=currentScope(),id=s.renderId,endpoint='/api/pilot/admin/discord-mvp/'+encodeURIComponent(league);
 const valid=()=>root.isConnected&&p.panel.isConnected&&currentScope()===scope&&s.renderId===id&&(leagueAdmin?canLeagueAdmin()&&s.view==='admin'&&s.subview==='admin-mvp':canSiteAdmin()&&s.view==='site-admin'&&s.subview==='discord-bot');
 const p=card(leagueAdmin?'Discord vote review':'Discord MVP connection','Only uploaded replays in the current season are included. Scan Discord for their votes, then verify and save ballots.');p.panel.classList.add('discord-mvp-connection');
 const token=el('p','small muted'),status=el('p','small muted'),proof=el('div','discord-mvp-proof'),threads=el('div','discord-mvp-threads'),evidence=el('div','discord-mvp-evidence'),coverageBox=el('div','discord-mvp-coverage'),progress=el('div','discord-mvp-progress');
 const form=el('div','discord-mvp-form'),summaryBox=el('div','discord-mvp-scan-summary'),reviewNav=el('nav','discord-mvp-review-nav'),readyPane=el('div','discord-mvp-evidence discord-mvp-ready'),attentionPane=el('div','discord-mvp-evidence'),reviewToolbar=el('div','discord-mvp-review-toolbar');
 reviewNav.setAttribute('aria-label','Discord scan results');
 const field=(label,placeholder)=>{const row=el('label','');const input=el('input');input.type='text';input.inputMode='numeric';input.autocomplete='off';input.placeholder=placeholder;input.setAttribute('aria-label',label);row.append(el('span','',label),input);if(!leagueAdmin)form.append(row);return input;};
 const guild=field('Discord server ID','Copy server ID'),channel=field('Results channel ID','Copy channel ID');
 let connected=null,busy=false,configured=false,canConfigure=false,stopRequested=false,archiveNext=null,scanLimited=false,coverage=null,scanned=false,reviewEntries=[],bulkButton=null,selectionStatus=null,queueEmpty=null,reviewMode='ready',navButtons=new Map();
 const catalog=new Map(),results=new Map(),savedSlots=new Set(),savedAuthors=new Set();
 const matched=row=>row?.scope==='matched'&&row.replays?.some(r=>['recorded','ambiguous'].includes(r.status));
 const scanCounts=()=>{const rows=[...results.values()];return {matched:rows.filter(matched).length,excluded:rows.filter(r=>r.scope==='excluded').length,unverified:rows.filter(r=>r.error||r.scope==='unverified').length};};
 const actions=el('div','discord-mvp-actions'),connect=btn('Connect',()=>void saveConnection(),'primary-action'),check=btn('Check connection',()=>void runCheck(),'small-button'),scan=btn('Scan MVP votes',()=>void scanAll(true),'primary-action'),missing=btn('Missing recorded votes',()=>void checkCoverage(),'small-button');
 if(!leagueAdmin)actions.append(connect);
 if(leagueAdmin)actions.append(scan,missing);else actions.append(check,scan,missing);
 if(leagueAdmin){const connection=el('details','discord-mvp-connection-details');connection.append(el('summary','','Connection details'),token,check,proof);form.append(actions,connection);}else{p.panel.append(token);form.append(actions,proof);}
 form.append(status,progress,summaryBox,reviewNav,coverageBox,readyPane,attentionPane,threads,evidence);p.panel.append(form);root.append(p.panel);
 const automationRoot=leagueAdmin?null:el('div','discord-companion-settings-root');
 if(automationRoot){root.append(automationRoot);window.LaminaDiscordCompanion?.setup(automationRoot,league);}
 const otherEvidence=el('details','discord-mvp-other');otherEvidence.append(el('summary','','Other evidence'));
 for(const [key,label] of [['ready','Ready to verify'],['missing','Follow up'],['attention','Needs review'],['threads','Linked threads']]){
  const b=btn(label,()=>{if(busy)return;if(reviewMode==='thread'){if(!discardReview())return;renderBulk();}showReview(key);},'small-button');b.dataset.review=key;navButtons.set(key,b);(['ready','missing'].includes(key)?reviewNav:otherEvidence).append(b);
 }
 reviewNav.append(otherEvidence);
 function showReview(next){reviewMode=next;const available=scanned||!!coverage;reviewNav.hidden=!available;summaryBox.hidden=!available||next==='ready';if(next==='ready')otherEvidence.open=false;coverageBox.hidden=!available||next!=='missing';readyPane.hidden=!available||next!=='ready';attentionPane.hidden=!available||next!=='attention';threads.hidden=!available||next!=='threads';evidence.hidden=next!=='thread';for(const [key,button] of navButtons)button.setAttribute('aria-pressed',String(key===next));if(bulkButton&&(next==='ready'||next==='attention'))(next==='ready'?readyPane:attentionPane).insertBefore(reviewToolbar,(next==='ready'?readyPane:attentionPane).querySelector('.discord-mvp-review-list'));else reviewToolbar.remove();syncReview();}
 showReview('ready');
 const groupKey=m=>JSON.stringify([m.seasonId,m.week,m.home,m.away]),slotKey=(m,f)=>JSON.stringify([groupKey(m),f]),authorKey=(m,a)=>JSON.stringify([groupKey(m),a]);
 const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const option=(select,label,value)=>{const o=el('option','',label);o.value=value;select.append(o);return o;};
 function setBusy(state){busy=state;connect.disabled=state||!configured||!canConfigure;check.disabled=state||!configured||!connected;scan.disabled=state||!configured||!connected;missing.disabled=state;guild.disabled=state;channel.disabled=state;for(const b of threads.querySelectorAll('button'))b.disabled=state;syncReview();}
 function setStatus(t,err=false){if(!valid())return;status.className=err?'alert':'small muted';status.textContent=t;}
 async function call(payload){
  const r=await fetch(endpoint,{method:payload?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:payload?{'content-type':'application/json'}:{accept:'application/json'},body:payload?JSON.stringify(payload):undefined});
  let x;try{x=await r.json();}catch{throw Error('Discord service returned an unexpected response');}
  if(!r.ok)throw Error((x.stage?x.stage+': ':'')+(x.error||'Discord service unavailable'));
  if(x.leagueId!==league)throw Error('Discord connection scope changed');
  return x;
 }
 function drawProof(x){proof.replaceChildren(smallLine('Bot',x.bot||'Connected'),smallLine('Results channel','#'+x.channel),smallLine('Active public threads',String(x.activeThreads)),smallLine('Archived threads (first page)',String(x.archivedThreads)),smallLine('Message content',x.content==='readable'?'Readable':x.content==='empty_or_intent_disabled'?'Empty; check Message Content Intent':x.content==='no_messages'?'No messages in sample':'Not yet verified'));}
 function showConnection(c){connected=c;guild.value=c?.guildId||'';channel.value=c?.channelId||'';connect.textContent=c?'Update connection':'Connect';}
 function clearReview(){reviewEntries=[];bulkButton=null;selectionStatus=null;queueEmpty=null;reviewToolbar.replaceChildren();evidence.replaceChildren();readyPane.replaceChildren();attentionPane.replaceChildren();}
 function resetScan(){catalog.clear();results.clear();savedSlots.clear();savedAuthors.clear();coverage=null;scanned=false;archiveNext=null;scanLimited=false;clearReview();coverageBox.replaceChildren();summaryBox.replaceChildren();threads.replaceChildren();showReview('ready');}
 const discardReview=()=>!reviewEntries.some(e=>!e.saved&&(e.dirty||e.check?.checked))||confirm('Discard the current unsaved ballot choices? Saved ballots remain unchanged.');
 async function saveConnection(){
  if(busy||!valid()||!canConfigure||!discardReview())return;
  const g=guild.value.trim(),c=channel.value.trim();
  if(!/^[1-9][0-9]{16,19}$/.test(g)||!/^[1-9][0-9]{16,19}$/.test(c)){setStatus('Enter the Discord server and channel IDs.',true);return;}
  if(!confirm('Connect this results channel to '+s.leagueName+'? The bot will only read its match threads. No votes will be imported.'))return;
  setBusy(true);setStatus('Checking Discord permissions…');
  try{const x=await call({action:'connect',guildId:g,channelId:c,confirm:true});if(!valid())return;showConnection(x.connection);drawProof(x.proof);resetScan();setStatus('Connection saved. Scan match threads to review the available votes.');if(automationRoot){automationRoot.replaceChildren();window.LaminaDiscordCompanion?.setup(automationRoot,league);}}
  catch(e){setStatus(e.message,true);}finally{if(valid())setBusy(false);}
 }
 async function runCheck(){
  if(busy||!valid())return;setBusy(true);setStatus('Checking Discord…');
  try{const x=await call({action:'check'});if(!valid())return;drawProof(x.proof);setStatus('Bot and channel access verified.');}catch(e){proof.replaceChildren();setStatus(e.message,true);}finally{if(valid())setBusy(false);}
 }
 async function refreshCoverage(){try{const x=await call({action:'coverage'});if(valid())coverage=x.coverage;}catch(e){if(valid())coverage={reason:e.message};}if(valid()){drawCoverage();syncReview();}}
 async function checkCoverage(){if(busy||!valid())return;if(reviewMode==='thread'){if(!discardReview())return;renderBulk();}setBusy(true);setStatus('Checking recorded season ballots…');try{await refreshCoverage();if(valid()){showReview('missing');setStatus(coverage?.reason||'Recorded ballot check complete.',!!coverage?.reason);}}finally{if(valid())setBusy(false);}}
 function drawCoverage(){
  coverageBox.replaceChildren();summaryBox.replaceChildren();if(!coverage)return;
  const d=el('section','discord-mvp-report');d.append(el('h3','','MVP follow-up list'));coverageBox.append(d);
  if(coverage.reason){d.append(el('p','alert',coverage.reason));summaryBox.append(el('p','alert',coverage.reason));return;}
  const present=c=>c.ballotPresent||savedSlots.has(slotKey(c.row,c.franchise));
  const rows=(coverage.rows||[]).map(row=>({...row,coaches:row.coaches.map(c=>({...c,row}))}));
  const needs=rows.filter(row=>row.coaches.some(c=>!present(c))||!row.adminPresent);
  const classify=(row,c)=>{
   if(present(c))return {kind:'recorded',label:'Already recorded'};
   if(!c.eligible)return {kind:'manual',label:'Coach assignment needs fixing'};
   if(!scanned)return {kind:'manual',label:'Not recorded in Lamina; Discord not scanned'};
   const related=[...results.values()].filter(r=>matched(r)&&r.evidence?.replayIds?.includes(row.replayId));
   if(!related.length)return {kind:'unlinked',label:'No linked Discord thread found; check manually'};
   if(related.some(r=>r.evidence.multipleReplayLinks||r.evidence.partial||r.evidence.starterUnavailable||!r.evidence.contentAvailable))return {kind:'manual',label:'Thread evidence incomplete; check manually'};
   if(related.some(r=>!r.fixture?.match&&!r.fixture?.attribution))return {kind:'manual',label:'Uploaded replay found; verify fixture and votes manually'};
   const votes=related.flatMap(r=>r.evidence.votes||[]),own=votes.filter(v=>v.proposal?.franchise===c.franchise);
   if(own.length){
    const distinct=new Set(own.map(v=>JSON.stringify((v.proposal?.picks||v.picks||[]).map(x=>norm(x)))));
    if(distinct.size>1)return {kind:'manual',label:'Conflicting Discord votes; verify the correct one'};
    if(!row.votingOpen)return {kind:'manual',label:'Discord vote found; voting is closed'};
    if(own.some(v=>v.proposal?.complete)&&related.some(r=>r.fixture?.match&&r.evidence.votes.some(v=>v.proposal?.franchise===c.franchise&&v.proposal?.complete)))return {kind:'found',label:'Vote found · ballot prepared for verification'};
    const blocked=related.find(r=>!r.fixture?.match&&r.fixture?.reason);if(blocked)return {kind:'manual',label:blocked.fixture.reason};
    return {kind:'manual',label:'Vote or agreement found; resolve Pokémon or agreement'};
   }
   if(votes.some(v=>!v.proposal?.franchise))return {kind:'manual',label:'Unmatched Discord voter; confirm identity before following up'};
   return {kind:'missing',label:'No MVP vote found from this coach'};
  };
  const byRow=new Map(needs.map(row=>[row,row.coaches.map(c=>({coach:c,...classify(row,c)}))]));
  const statuses=[...byRow.values()].flat(),n=kind=>statuses.filter(x=>x.kind===kind).length;
  const summary=el('div','discord-mvp-summary');
  for(const [label,value] of [['Missing recorded coach ballots',statuses.filter(x=>x.kind!=='recorded').length],['Prepared for verification',n('found')],['No vote detected',n('missing')],['Needs manual check',n('manual')+n('unlinked')]]){const c=el('div','discord-mvp-summary-item');c.append(el('strong','',String(value)),el('small','muted',label));summary.append(c);}
  summaryBox.append(summary,el('p','small muted',needs.length+' of '+rows.length+' verified replays have incomplete MVP voting.'));
  navButtons.get('missing').textContent='Follow up ('+needs.length+')';
  if(coverage.unverifiedCompleted)d.append(el('p','alert',coverage.unverifiedCompleted+' completed fixtures are outside this report because they lack one uniquely verified replay.'));
  if(scanned){const counts=scanCounts();summaryBox.append(el('p','small muted',counts.matched+' linked threads · '+counts.excluded+' unrelated threads excluded'+(counts.unverified?' · '+counts.unverified+' threads could not be verified':'')+' · '+results.size+'/'+catalog.size+' checked'+(archiveNext?' · More archives available':'')+(scanLimited?' · Listing limited':'')+'. Not found is not proof a vote does not exist.'));}
  else summaryBox.append(el('p','small muted','Discord has not been scanned yet. Recorded ballot status is shown first.'));
  const controls=el('div','discord-mvp-report-filters'),week=el('select'),filter=el('select'),list=el('div','discord-mvp-report-list');
  week.setAttribute('aria-label','Missing votes week');filter.setAttribute('aria-label','Missing vote filter');
  option(week,'All weeks','');for(const w of [...new Set(needs.map(m=>m.week))])option(week,mvpWeek(w),w);
  option(filter,'All incomplete ballots','all');option(filter,'Follow up: no vote found','missing');option(filter,'Prepared for verification','found');option(filter,'Check uncertain / unlinked votes','manual');option(filter,'No ballots recorded','zero');option(filter,'Missing independent review','admin');
  controls.append(week,filter);d.append(controls,list);
  function paint(){
   list.replaceChildren();
   const include=(row,entries)=>filter.value==='all'||filter.value==='missing'&&entries.some(x=>x.kind==='missing')||filter.value==='found'&&entries.some(x=>x.kind==='found')||filter.value==='manual'&&entries.some(x=>x.kind==='manual'||x.kind==='unlinked')||filter.value==='admin'&&!row.adminPresent||filter.value==='zero'&&!row.adminPresent&&!row.coaches.some(present);
   for(const row of needs.filter(row=>(!week.value||row.week===week.value)&&include(row,byRow.get(row)))){
    const entry=el('article','discord-mvp-missing-row'),count=row.coaches.filter(present).length+Number(row.adminPresent);
    entry.append(el('strong','',mvpWeek(row.week)+' · '+row.home+' vs '+row.away),el('small','muted',row.replayId+' · '+count+'/3 ballots recorded'+(row.released?' · Released':row.votingOpen?'':' · Voting closed')));
    for(const x of byRow.get(row).filter(x=>x.kind!=='recorded')){const line=el('div','discord-mvp-followup-row');line.dataset.status=x.kind;line.append(el('strong','',x.coach.label+' · '+x.coach.franchise),el('span','',x.label));entry.append(line);}
    if(!row.adminPresent)entry.append(smallLine(row.reviewerLabel||'Independent reviewer','Admin ballot missing'));
    list.append(entry);
   }
   if(!list.children.length)list.append(el('p','muted','No matching replays with missing votes.'));
  }
  week.addEventListener('change',paint);filter.addEventListener('change',paint);paint();
 }
 async function scanAll(fresh=false,retry=false){
  if(busy||!valid()||!connected||!discardReview())return;
  if(fresh)resetScan();clearReview();setBusy(true);stopRequested=false;
  const stop=btn('Stop after current batch',()=>{stopRequested=true;stop.disabled=true;stop.textContent='Stopping…';},'small-button');progress.replaceChildren(stop);
  let pageCursor=fresh?null:archiveNext,needList=fresh||(!retry&&!!archiveNext),pages=0,failed=false,scanError='';
  if(retry)for(const [key,r] of results)if(r.error||r.scope==='unverified')results.delete(key);
  try{
   if(fresh){setStatus('Checking recorded ballots…');await refreshCoverage();if(!valid())return;}
   scanned=true;showReview('ready');
   do{
    if(needList&&!stopRequested){
     setStatus('Finding Discord threads for uploaded replays…');const page=await call({action:'threads',before:pageCursor});if(!valid())return;
     for(const t of page.threads)catalog.set(t.id,t);
     scanLimited=scanLimited||!!page.limited;archiveNext=page.next||null;pageCursor=archiveNext;pages++;
    }
    const pending=[...catalog.keys()].filter(t=>!results.has(t));
    for(let i=0;i<pending.length&&!stopRequested;i+=5){
     const threadIds=pending.slice(i,i+5);
     setStatus('Matching replay links · '+results.size+'/'+catalog.size+' threads checked · '+scanCounts().matched+' linked…');
     const response=await call({action:'inspect-batch',threadIds});if(!valid())return;
     if(!Array.isArray(response.rows)||response.rows.length!==threadIds.length||new Set(response.rows.map(r=>r.threadId)).size!==threadIds.length||response.rows.some(r=>!threadIds.includes(r.threadId)))throw Error('Unexpected batch response; retry the remaining threads.');
     for(const row of response.rows)results.set(row.threadId,row);
     if(response.rows.some(r=>r.error&&/rate limit/i.test(r.error))){stopRequested=true;failed=true;break;}
    }
    needList=!retry&&!!archiveNext&&pages<4&&catalog.size<150;
   }while(needList&&!stopRequested);
  }catch(e){if(valid()){failed=true;scanError=e.message;setStatus(e.message,true);}}
  finally{
   if(valid()){
    progress.replaceChildren();renderThreadList();renderBulk();await refreshCoverage();showReview('ready');
    if(valid()){setBusy(false);const count=reviewEntries.filter(e=>e.mode==='ready'&&!e.card.hidden).length;setStatus('Scan '+(failed||stopRequested?'paused':'complete')+' · '+count+' new autofilled '+(count===1?'ballot':'ballots')+(scanError?' · '+scanError:'')+'. Nothing has been submitted.',failed);}
   }
  }
 }
 function renderThreadList(){
  threads.replaceChildren();if(!catalog.size){threads.append(el('p','small muted','No public Discord threads discovered.'));return;}
  const counts=scanCounts(),bar=el('div','discord-mvp-thread-actions');
  if(results.size<catalog.size||counts.unverified)bar.append(btn('Retry unverified threads',()=>void scanAll(false,true),'small-button'));
  if(archiveNext)bar.append(btn('Scan older archived threads',()=>void scanAll(false),'small-button'));
  if(counts.matched)bar.append(btn('Back to ballot review',()=>showReview('ready'),'small-button'));
  threads.append(bar,el('p','small muted',counts.matched+' linked threads · '+counts.excluded+' unrelated skipped'+(archiveNext?' · More archived threads available':'')+(scanLimited?' · Discord returned a limited listing':'')+(counts.unverified?' · '+counts.unverified+' could not be verified':'')+'.'));
  if(!counts.matched){threads.append(el('p','muted','No Discord threads linked to current-season uploaded replays were found.'));return;}
  const originals=el('details','discord-mvp-originals');originals.append(el('summary','','Browse linked threads ('+counts.matched+')'));
  for(const [id,row] of results){if(!matched(row))continue;const t=row.evidence.thread,b=btn('',()=>void inspect(id),'mvp-inbox-row');b.append(el('strong','',t.title),el('small','muted',t.archived?'Archived · Inspect':'Active · Inspect'));originals.append(b);}
  threads.append(originals);
 }
 function renderBulk(){
  clearReview();
  const candidates=[],blocked=[],already=new Set(),dedup=new Map();
  for(const row of results.values()){
   if(!matched(row))continue;
   const match=row.fixture?.match;
   if(!match){if(row.evidence?.votes?.length||row.evidence?.replayIds?.length)blocked.push(row);continue;}
   for(const v of row.evidence?.votes||[]){
    const coach=match.coachSlots.find(c=>c.franchise===v.proposal?.franchise);
    if(coach&&(coach.ballotPresent||savedSlots.has(slotKey(match,coach.franchise)))){already.add(slotKey(match,coach.franchise));continue;}
    if(!Array.isArray(v.picks)||v.picks.length!==3){blocked.push({...row,evidence:{...row.evidence,votes:[v]}});continue;}
    const identity=JSON.stringify([groupKey(match),v.authorId||v.author,v.proposal?.franchise||null,v.proposal?.picks?.every(Boolean)?v.proposal.picks:v.picks.map(norm)]);
    if(dedup.has(identity)){dedup.get(identity).duplicates++;continue;}
    const item={row,match,v,duplicates:0,conflict:false};dedup.set(identity,item);candidates.push(item);
   }
  }
  // Keep contradictory proposals in manual review rather than presenting
  // two apparently safe ballots for the same coach or Discord author.
  for(const item of candidates){item.conflict=candidates.some(o=>o!==item&&groupKey(o.match)===groupKey(item.match)&&((o.v.authorId&&o.v.authorId===item.v.authorId)||(o.v.proposal?.franchise&&o.v.proposal.franchise===item.v.proposal?.franchise)));}
  const sort=(a,b)=>String(b.match.week).localeCompare(String(a.match.week),undefined,{numeric:true})||a.match.home.localeCompare(b.match.home);
  candidates.sort(sort);
  selectionStatus=el('p','small muted');bulkButton=btn('Submit verified ballots',()=>void recordSelected(),'primary-action');reviewToolbar.append(selectionStatus,bulkButton);
  // Both tabs have the same persistent bulk controls, moved on tab change.
  readyPane.append(el('h3','','Autofilled ballots'),el('p','small muted','Check the coach and three picks. Save individually, or verify several and submit together.'));
  attentionPane.append(el('h3','','Needs review'),el('p','small muted','Resolve incomplete suggestions, conflicting votes or blocked fixtures. Nothing is guessed or submitted automatically.'));
  const readyList=el('div','discord-mvp-review-list'),attentionList=el('div','discord-mvp-review-list');readyPane.append(readyList);attentionPane.append(attentionList);
  for(const item of candidates){
   const v=item.v,coach=item.match.coachSlots.find(c=>c.eligible&&!c.ballotPresent&&c.franchise===v.proposal?.franchise);
   const exact=v.proposal?.picks;const complete=v.proposal?.complete&&Array.isArray(exact)&&exact.length===3&&new Set(exact).size===3&&exact.every(n=>item.match.candidates.includes(n));
   const mode=complete&&coach&&!item.conflict&&!slotBlocked({match:item.match},coach)?'ready':'attention';
   const parent=mode==='ready'?readyList:attentionList;
   renderThread({...item.row,evidence:{...item.row.evidence,votes:[v]}},parent,true,{mode,duplicates:item.duplicates,conflict:item.conflict});
  }
  queueEmpty=el('p','discord-mvp-empty muted','No new autofilled ballots awaiting verification. Check Follow up or Other evidence if votes are still missing.');readyPane.append(queueEmpty);
  if(blocked.length){
   const d=el('details','discord-mvp-originals discord-mvp-blocked');d.dataset.count=blocked.length;d.append(el('summary','','Linked evidence needing review ('+blocked.length+')'));
   for(const row of blocked){
    if(row.fixture?.match){const item=el('p','small muted',row.evidence.thread.title+' · Agreement does not identify a unique preceding ballot. Open the original thread to review.');d.append(item);continue;}
    renderThread(row,d,true);
   }
   attentionList.append(d);
  }
  if(!attentionList.children.length)attentionList.append(el('p','muted','No unresolved ballot evidence.'));
  showReview(reviewMode);syncReview();
 }
 async function inspect(threadId){
  if(busy||!valid()||!discardReview())return;setBusy(true);clearReview();showReview('thread');setStatus('Reading thread evidence…');
  try{const x=await call({action:'inspect',threadId});if(!valid())return;evidence.append(btn('Back to scan results',()=>{if(!busy&&discardReview()){renderBulk();showReview('ready');}},'small-button'));if(!matched(x)){results.set(threadId,{threadId,...x});renderThreadList();await refreshCoverage();evidence.append(el('p','muted','This thread is no longer linked to an uploaded replay in the active season.'));setStatus('Thread excluded from ballot review.');return;}renderThread({threadId,...x},evidence,false);setStatus(x.fixture?.match?'Verified fixture found. Confirm the coach and exact Pokémon before recording.':'Read-only preview complete. Existing votes remain unchanged.');evidence.scrollIntoView({block:'start'});}
  catch(e){setStatus(e.message,true);}finally{if(valid())setBusy(false);}
 }
 function renderThread(x,parent,bulk,{mode=null,duplicates=0,conflict=false}={}){
  if(x.error){const b=el('div','discord-mvp-error');b.append(el('strong','',catalog.get(x.threadId)?.title||'Thread unavailable'),el('p','alert',x.error));parent.append(b);return;}
  const e=x.evidence,match=x.fixture?.match,threadId=x.threadId||e.thread.id;
  const d=el('section','discord-mvp-thread-review'+(mode?' discord-mvp-candidate':''));
  if(mode){d.append(el('strong','discord-mvp-fixture-label',mvpWeek(match.week)+' · '+match.home+' vs '+match.away));if(conflict)d.append(el('p','alert','Conflicting or overlapping Discord votes. Check the original source before verifying.'));if(duplicates)d.append(el('p','small muted',duplicates+' duplicate thread vote'+(duplicates===1?'':'s')+' consolidated.'));}else{
  d.append(el('strong','',e.thread.title),el('p','small muted',e.visibleMessages+' messages reviewed'+(e.partial?' · Older messages were not scanned.':'')+(e.contentAvailable?'':' · No readable message content found.')));
  for(const r of x.replays||[])d.append(smallLine(r.id,r.status==='recorded'?'Current-season replay recorded':r.status==='ambiguous'?'Ambiguous stored replay':'Not recorded in active season'));
  if(!x.replays?.length)d.append(el('p','muted','No Showdown replay link found in the scanned evidence.'));
  if(!e.votes.length)d.append(el('p','muted','No explicit 3/2/1 votes or agreement messages found.'));
  if(match&&!bulk)d.append(el('p','',mvpWeek(match.week)+' · '+match.home+' vs '+match.away));
  if(!match)d.append(el('p','small muted',x.fixture?.reason||'Verified fixture unavailable; inspect manually.'));}
  for(const v of e.votes){
   const row=el('section','mvp-private-slot');row.append(el('strong','',v.author),el('small','muted',v.agreement?'Agreement with another vote':'Discord '+v.source));
   if(v.picks&&!mode)for(const [i,name] of v.picks.entries())row.append(smallLine(String(3-i)+(i===2?' point':' points'),name));
   else if(!v.picks)row.append(el('p','alert','Agreement has no unique preceding ballot.'));
   if(match&&Array.isArray(v.picks)&&v.picks.length===3){
    const fields=el('div','discord-mvp-ballot-fields'),slot=el('select');slot.setAttribute('aria-label','Confirm coach for '+v.author);option(slot,'Select the coach represented by '+v.author,'');
    for(const c of match.coachSlots)option(slot,c.label+' · '+c.franchise,c.franchise);
    const hinted=match.coachSlots.find(c=>c.franchise===v.proposal?.franchise&&c.eligible&&!c.ballotPresent);
    if(hinted)slot.value=hinted.franchise;
    const coachField=el('label','discord-mvp-coach-field');coachField.append(el('span','','Coach to record'),slot);fields.append(coachField);
    const pickGrid=el('div','discord-mvp-pick-grid');const picks=v.picks.map((raw,i)=>{const label=el('label',''),sel=el('select');sel.setAttribute('aria-label',String(3-i)+' points for '+v.author);label.append(el('span','',String(3-i)+' points · '+raw));option(sel,'Choose exact Pokémon','');for(const n of match.candidates)option(sel,n,n);const proposed=v.proposal?.picks?.[i];sel.value=match.candidates.includes(proposed)?proposed:'';label.append(sel);pickGrid.append(label);return sel;});fields.append(pickGrid);
    if(v.proposal?.complete&&hinted&&!conflict)fields.prepend(el('p','discord-mvp-prepared-note','Ballot pre-filled · verify before submitting'));
    else if(v.proposal?.franchise&&match.coachSlots.some(c=>c.franchise===v.proposal.franchise&&c.ballotPresent))fields.prepend(el('p','small muted','This coach appears to have a recorded vote already.'));
    else fields.prepend(el('p','small muted','Review unresolved coach or Pokémon fields.'));
    const feedback=el('p','discord-mvp-ballot-feedback'),reason=el('p','small muted discord-mvp-ballot-reason'),entry={match,v,threadId,slot,picks,feedback,reason,check:null,record:null,fill:null,saved:false,dirty:false,mode,card:d};
    feedback.setAttribute('role','status');
    const rowActions=el('div','discord-mvp-ballot-actions'),fill=btn('Fill ballot',()=>fillEntry(entry),'small-button');entry.fill=fill;
    const record=btn(bulk?'Verify & save ballot':'Record reviewed ballot',()=>void recordOne(entry),'primary-action');entry.record=record;rowActions.append(fill,record);fields.append(reason,rowActions);
    if(bulk){const label=el('label','discord-mvp-pick-check'),box=el('input');box.type='checkbox';box.setAttribute('aria-label','Select ballot from '+v.author);label.append(box,el('span','','I verify this ballot'));fields.append(label);entry.check=box;
     box.addEventListener('change',()=>{if(box.checked&&reviewEntries.some(other=>other!==entry&&other.check?.checked&&overlap(entry,other))){box.checked=false;feedback.textContent='Another selected ballot already represents this coach or Discord author in the match.';}syncReview();});
    }
    const change=()=>{entry.dirty=true;if(entry.check)entry.check.checked=false;feedback.textContent='';syncReview();};
    slot.addEventListener('change',change);picks.forEach(sel=>sel.addEventListener('change',change));
    fields.append(feedback);row.append(fields);reviewEntries.push(entry);
   }
   d.append(row);
  }
  const source=el('a','small-button','Open original Discord thread');source.href='https://discord.com/channels/'+connected.guildId+'/'+threadId;source.target='_blank';source.rel='noopener noreferrer';d.append(source);parent.append(d);
 }
 function overlap(a,b){return groupKey(a.match)===groupKey(b.match)&&(a.slot.value&&a.slot.value===b.slot.value||a.v.authorId&&a.v.authorId===b.v.authorId);}
 function latestRow(entry){return coverage?.rows?.find(r=>groupKey(r)===groupKey(entry.match));}
 function slotBlocked(entry,coach){const current=latestRow(entry),live=current?.coaches.find(c=>c.franchise===coach.franchise);return !coach.eligible||coach.ballotPresent||current&&(!current.votingOpen||current.released||!live?.eligible||live.ballotPresent)||savedSlots.has(slotKey(entry.match,coach.franchise));}
 function fillEntry(entry){
  if(busy||!valid()||entry.saved)return;
  const coach=entry.match.coachSlots.find(c=>c.franchise===entry.v.proposal?.franchise&&!slotBlocked(entry,c));
  if(coach)entry.slot.value=coach.franchise;
  for(const [i,sel] of entry.picks.entries()){const n=entry.v.proposal?.picks?.[i];if(n&&entry.match.candidates.includes(n))sel.value=n;}
  if(entry.check)entry.check.checked=false;entry.dirty=true;syncReview();
  const missing=[...(!entry.slot.value?['coach']:[]),...entry.picks.flatMap((sel,i)=>!sel.value?[String(3-i)+'-point Pokémon']:[])];
  entry.feedback.textContent=ready(entry)?'Ballot filled. Check the choices, then verify and save.':missing.length?'Fill incomplete: choose '+missing.join(', ')+'.':'The ballot cannot be saved yet. Check that the coach is eligible and the three Pokémon are distinct.';
  if(!ready(entry)){const field=!entry.slot.value?entry.slot:entry.picks.find(s=>!s.value);field?.focus();}
 }
 function ready(entry){const c=entry.match.coachSlots.find(c=>c.franchise===entry.slot.value),picks=entry.picks.map(x=>x.value);return !entry.saved&&!!c&&!slotBlocked(entry,c)&&!(entry.v.authorId&&savedAuthors.has(authorKey(entry.match,entry.v.authorId)))&&picks.every(n=>entry.match.candidates.includes(n))&&new Set(picks).size===3;}
 function syncReview(){
  for(const e of reviewEntries){
   for(const c of e.match.coachSlots){const o=[...e.slot.options].find(x=>x.value===c.franchise);if(o){o.disabled=slotBlocked(e,c);o.textContent=c.label+' · '+c.franchise+(c.ballotPresent||savedSlots.has(slotKey(e.match,c.franchise))?' (vote already saved)':!c.eligible?' (ineligible)':'');}}
   const ok=ready(e);if(!ok&&e.check)e.check.checked=false;
   const coach=e.match.coachSlots.find(c=>c.franchise===e.slot.value);e.reason.textContent=e.saved||ok?'':!coach?'Select the correct coach to enable saving.':slotBlocked(e,coach)?'This coach’s ballot is already recorded, ineligible or closed.':e.v.authorId&&savedAuthors.has(authorKey(e.match,e.v.authorId))?'A ballot from this Discord author is already recorded.':e.picks.some(p=>!p.value)?'Choose all three exact Pokémon to enable saving.':'The 3, 2 and 1 point picks must be different Pokémon.';
   e.slot.disabled=busy||e.saved;e.picks.forEach(p=>p.disabled=busy||e.saved);
   if(e.check)e.check.disabled=busy||!ok;
   if(e.record)e.record.disabled=busy||!ok;if(e.fill)e.fill.disabled=busy||e.saved||!e.match.coachSlots.some(c=>!slotBlocked(e,c));
   if(e.saved&&e.card)e.card.dataset.saved='true';
   if(e.mode==='ready'){e.card.hidden=e.saved||(!e.dirty&&!ok);if(e.fill)e.fill.hidden=!e.dirty;}else if(e.mode==='attention')e.card.hidden=e.saved;
  }
  const pending=reviewEntries.filter(e=>e.mode==='ready'&&!e.card.hidden);if(queueEmpty)queueEmpty.hidden=pending.length>0;
  const eligible=reviewEntries.filter(e=>e.mode===reviewMode&&ready(e));const chosen=eligible.filter(e=>e.check?.checked);
  if(selectionStatus)selectionStatus.textContent=chosen.length+' verified for bulk submission · '+eligible.length+' complete unsaved ballots';
  if(navButtons.size){navButtons.get('ready').textContent='Ready to verify ('+pending.length+')';navButtons.get('attention').textContent='Needs review ('+(reviewEntries.filter(e=>e.mode==='attention'&&!e.saved).length+(Number(attentionPane.querySelector('.discord-mvp-blocked')?.dataset.count)||0))+')';navButtons.get('threads').textContent='Linked threads ('+scanCounts().matched+')';}
  if(bulkButton)bulkButton.disabled=busy||!chosen.length;
 }
 async function writeEntry(entry){
  const {match,v,threadId,slot,picks,feedback}=entry,franchise=slot.value;
  feedback.textContent='Recording ballot…';
  try{
   const ref='https://discord.com/channels/'+connected.guildId+'/'+threadId+(v.messageId?'/'+v.messageId:'');
   const r=await fetch('/api/pilot/mvp/'+encodeURIComponent(league),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({operation:'discord-coach-ballot',seasonId:match.seasonId,week:match.week,home:match.home,away:match.away,franchise,picks:picks.map(y=>y.value),reference:ref,confirm:true})});
   const saved=await readMvpJson(r);if(!r.ok||saved.saved!==true)throw Error(saved.error||'Ballot was not confirmed');
   if(!valid())return false;
   savedSlots.add(slotKey(match,franchise));if(v.authorId)savedAuthors.add(authorKey(match,v.authorId));entry.saved=true;entry.dirty=false;if(entry.check)entry.check.checked=false;
   feedback.textContent='Ballot recorded.';syncReview();return true;
  }catch(err){if(valid())feedback.textContent=err.message;return false;}
 }
 async function recordOne(entry){
  if(busy||!valid()||!ready(entry))return;
  if(!confirm('Record '+entry.picks.map((n,i)=>(3-i)+' '+n.value).join(', ')+' for '+entry.slot.value+' in '+entry.match.home+' vs '+entry.match.away+'? Confirm the Discord author and exact Pokémon. This will not replace an existing vote.'))return;
  setBusy(true);try{const ok=await writeEntry(entry);if(valid()){await refreshCoverage();setStatus(ok?'Ballot saved. Remaining votes updated.':'Ballot not saved. '+entry.feedback.textContent,!ok);}}finally{if(valid())setBusy(false);}
 }
 async function recordSelected(){
  if(busy||!valid())return;
  const chosen=reviewEntries.filter(e=>e.mode===reviewMode&&e.check?.checked&&ready(e));
  if(!chosen.length)return;
  if(chosen.some((e,i)=>chosen.slice(0,i).some(o=>overlap(e,o)))){setStatus('Duplicate coach or author selections. Review the conflicts first.',true);return;}
  if(!confirm('Record '+chosen.length+' explicitly selected coach ballots across '+new Set(chosen.map(e=>groupKey(e.match))).size+' fixtures? Existing votes will not be replaced.'))return;
  let saved=0,failed=0;setBusy(true);
  try{for(const e of chosen){if(!valid())return;if(!ready(e)){failed++;continue;}setStatus('Recording selected ballots · '+(saved+failed)+'/'+chosen.length);if(await writeEntry(e))saved++;else failed++;}if(valid()){await refreshCoverage();setStatus(saved+' ballots recorded'+(failed?' · '+failed+' not confirmed; review individually':'')+'. Existing votes were not replaced.',!!failed);}}
  finally{if(valid())setBusy(false);}
 }
 root.addEventListener('lamina-discord-start',()=>{if(!busy&&connected&&configured)void scanAll(true);});
 setBusy(true);
 queueMicrotask(async()=>{let loaded=false;try{const x=await call();if(!valid())return;configured=x.tokenConfigured;canConfigure=x.canConfigure===true||!leagueAdmin&&x.canConfigure===undefined;token.textContent=configured?'Discord bot configured.':'Discord bot is not configured on the Worker.';showConnection(x.connection);loaded=true;setStatus(connected?'Results channel connected. Scan MVP votes to check submissions.':leagueAdmin?'No connected results channel. A site administrator can connect Discord; recorded vote checks are still available.':'Select the league, enter the Discord IDs and connect.');}catch(e){setStatus(e.message,true);token.textContent='Connection status unavailable.';}finally{if(valid()){setBusy(false);if(autoScan&&loaded){if(connected&&configured)void scanAll(true);else void checkCoverage();}}}});
}
async function initialise(){
 void fetch('/api/health',{cache:'no-store',credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(h=>{if(typeof h?.workspaceRelease==='string'&&/^CP4\.\d+$/.test(h.workspaceRelease))$('workspaceRelease').textContent=h.workspaceRelease+(h.backendCutoverComplete?'':' · Staging');}).catch(()=>{});
 const themeSelect=$('themeSelect');themeSelect.replaceChildren();
 for(const p of themeList())themeSelect.append(new Option(p.name,p.id));
 setTheme('snowfall',false);window.SBL.pokemon.setSpriteStyle('3d',false);window.SBL.pokemon.setAnimatedSprites(false);
 window.matchMedia?.('(prefers-reduced-motion: reduce)')?.addEventListener?.('change',()=>{window.SBL.pokemon.setAnimatedSprites(window.SBL.pokemon.getAnimatedSprites());refreshWorkspaceSprites();});
 document.querySelectorAll('button[data-view]').forEach(button=>{button.addEventListener('click',()=>setView(button.dataset.view));let intent;button.addEventListener('pointerenter',()=>{intent=setTimeout(()=>prefetch(button.dataset.view),100);});button.addEventListener('pointerleave',()=>clearTimeout(intent));button.addEventListener('focus',()=>prefetch(button.dataset.view));});
 installMobileNavigation();installWorkspaceSearch();installPresence();installAchievementCelebrations();
 $('themePickerButton').addEventListener('click',()=>{const d=$('themePickerDialog'),body=$('themePickerBody');body.replaceChildren();renderPaletteLibrary(body);d.showModal();});
 $('themePickerClose').addEventListener('click',()=>$('themePickerDialog').close());
 $('themeSelect').addEventListener('change',e=>{setTheme(e.target.value);renderShell();if(s.view==='settings')renderSettings($('viewRoot'));});
 $('quickRefresh').addEventListener('click',()=>{s.data={};refreshView(true);});
 $('myLeaguesNav').addEventListener('click',()=>location.assign(LEAGUE_DASHBOARD));
 $('workspaceSignOut').addEventListener('click',async()=>{const b=$('workspaceSignOut');if(b.disabled)return;b.disabled=true;try{const r=await fetch('/api/auth/sign-out',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:'{}'});if(!r.ok)throw Error('Sign out could not be confirmed');location.replace('/');}catch(e){note(safeMsg(e),true);b.disabled=false;}});
 $('userPreviewToggle').addEventListener('click',toggleUserPreview);$('exitUserPreview').addEventListener('click',toggleUserPreview);
 const params=new URLSearchParams(location.search);
 const preferredView=params.get('view');s.view=normalizeView(preferredView||'home');s.subview=preferredView==='ladder'?'standings':preferredView==='mvp'?'mvp':['replays','users','admin-mvp','admin-rosters','admin-fa','career-history','permissions','draft','finals'].includes(preferredView)?preferredView:null;
 renderShell();
 try{
   s.profile=await request('/api/pilot/me');
   if(!s.profile.identityMatchesLegacy)throw Error('Account identity not verified');
   if(!params.has('league')&&!preferredView){location.replace(LEAGUE_DASHBOARD);return;}
   const memberships=(s.profile.memberships||[]).filter(x=>x.membershipStatus==='active');
   if(!memberships.length){
     await refreshAdminAccess();
     if(!canSiteAdmin()||preferredView!=='site-admin'){location.replace(LEAGUE_DASHBOARD);return;}
     s.leagueId='';s.leagueName='Platform support';s.seasonName='';s.view='site-admin';s.subview='leagues';
     const select=$('leagueSelect');select.replaceChildren(new Option('No member league',''));select.disabled=true;
     renderShell();refreshView();return;
   }
   setTheme(store.get(accountKey('theme'),'snowfall'),false);window.SBL.pokemon.setSpriteStyle(store.get(accountKey('sprite'),'3d'),false);window.SBL.pokemon.setAnimatedSprites(store.get(accountKey('animated-sprites'),'on')==='on');
   const requested=params.get('league')||store.get(accountKey('last-league'),'');
   const selected=memberships.find(x=>x.leagueId===requested)||memberships[0];
   if(params.has('league')&&selected.leagueId!==requested)throw Error('Requested league is not available to this account');
   s.leagueId=selected.leagueId;s.leagueName=selected.leagueName;
   const select=$('leagueSelect');select.replaceChildren();
   for(const m of memberships){const o=el('option','',m.leagueName);o.value=m.leagueId;select.append(o);}
   const dashboardOption=el('option','','All my leagues…');dashboardOption.value='__dashboard__';select.append(dashboardOption);
   select.value=s.leagueId;
   select.addEventListener('change',()=>{if(select.value==='__dashboard__'){location.assign(LEAGUE_DASHBOARD);return;}const m=memberships.find(x=>x.leagueId===select.value);if(!m)return;location.assign('/lamina-workspace.html?league='+encodeURIComponent(m.leagueId)+'&view=home');});
   store.set(accountKey('last-league'),s.leagueId);
   await hydratePreferences();
   await refreshAdminAccess();
   updateAdminNav();
   if(s.view==='admin'&&!canLeagueAdmin()||s.view==='site-admin'&&!canSiteAdmin())s.view='my-team';
   if(s.view==='prep'&&!activeAssignment()&&!canSiteAdmin())s.view='stats';
   const overviewData=await overview().catch(()=>null);
   const current=overviewData?.seasons?.find(x=>x.seasonStatus==='active');
   s.seasonName=current?.seasonName||'No active season';
   await applyReleaseSpotlight();
   renderShell();refreshView();
 }catch(e){
   if(!s.profile){location.replace('/auth-pilot.html');return;}
   note('Sign in or check your league access: '+safeMsg(e),true);
   $('viewRoot').replaceChildren();
   const blank=childrenEmpty($('viewRoot'),'League unavailable','Return to your league dashboard to open another league.');
   blank.append(link('Back to my leagues',LEAGUE_DASHBOARD,'primary-action'));
 }
}
initialise();
})();
