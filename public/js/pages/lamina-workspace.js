/* Lamina dual-theme staging workspace.
   One UI, two skins. Session-scoped D1 reads. No Supabase calls.
   No invented league records; missing metrics and votes are explicitly marked. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const LEAGUE_DEFAULT='4c8706ad-7046-4b6e-8261-b51101766e42';
const sectionTitles={home:'Home','my-team':'My Team',rosters:'Rosters','free-agency':'Free Agency',season:'Season',ladder:'Ladder',stats:'Statistics',replays:'Replays',prep:'Match Prep',mvp:'MVP Voting',admin:'League Admin','site-admin':'Site Admin Hub',settings:'Appearance'};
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
  const panel=el('section','panel');const head=el('div','panel-title');
  append(head,el('h3','',title));panel.append(head);
  if(body!==null)panel.append(el('p','subtitle',body));return {panel,head};
}
function metric(label,value,hint=''){
  const box=el('div','metric');append(box,el('span','label',label),el('strong','number',value),el('span','hint',hint));return box;
}
function metrics(items){const m=el('div','metrics');for(const [label,val,sub] of items)m.append(metric(label,val,sub));return m;}
function heading(title,sub=null,action=null){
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
function icon(availability='unknown',name='?'){
 const k=el('span','mon-glyph '+availability);
 k.setAttribute('aria-hidden','true');
 const urls=window.SBL?.pokemon?.spriteUrlCandidates?.(name)||[];
 if(!urls.length){k.textContent=name.slice(0,1).toUpperCase();return k;}
 const img=el('img','workspace-sprite');img.alt='';img.loading='lazy';img.decoding='async';
 let i=0;
 img.addEventListener('error',()=>{if(++i<urls.length)img.src=urls[i];else{k.replaceChildren();k.textContent=name.slice(0,1).toUpperCase();}});
 k.append(img);img.src=urls[0];return k;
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
function canSiteAdmin(){return s.adminAccess?.siteAdmin?.isSiteAdmin===true;}
function canLeagueAdmin(){return leagueAdminRole()==='commissioner'||leagueAdminRole()==='manager';}
function updateAdminNav(){
 const league=canLeagueAdmin(),site=canSiteAdmin();
 $('leagueAdminNav').hidden=!league;$('siteAdminNav').hidden=!site;
 $('adminNavGroup').hidden=!(league||site);
}

function stamp(){return 'Staging snapshot · '+seasonText();}
function currentScope(){return s.profile?.accountId+'|'+s.leagueId;}
function watchKey(){return 'lamina:watch:'+currentScope();}
function notesKey(){return 'lamina:notes:'+currentScope();}
function watched(){try{const v=JSON.parse(store.get(watchKey(),'[]'));return Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,200):[];}catch{return [];}}
function toggleWatch(name){
 const set=new Set(watched());if(set.has(name))set.delete(name);else set.add(name);
 store.set(watchKey(),JSON.stringify([...set].slice(0,200)));
}
function setTheme(value){
 if(!['trainer','clubhouse'].includes(value))return;
 s.theme=value;document.body.dataset.theme=value;$('themeSelect').value=value;
 store.set('lamina:theme',value);
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',value==='trainer'?'#102a38':'#fff7f5');
}
async function request(path){
 const r=await fetch(path,{method:'GET',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}});
 let value={};try{value=await r.json();}catch{}
 if(!r.ok){const e=new Error(value.error||'Request failed with status '+r.status);e.status=r.status;throw e;}return value;
}
async function readSection(section,force=false){
 if(!force&&s.data[section])return s.data[section];
 const response=await request('/api/pilot/read/'+encodeURIComponent(section)+'/'+encodeURIComponent(s.leagueId));
 if(response.readOnly!==true||response.section!==section||response.league?.leagueId!==s.leagueId)throw Error('League response scope check failed');
 s.data[section]=response;
 if(response.season?.name)s.seasonName=response.season.name;
 return response;
}
async function myTeam(force=false){
 if(!force&&s.data['my-team'])return s.data['my-team'];
 const response=await request('/api/pilot/my-team/'+encodeURIComponent(s.leagueId));
 if(response.readOnly!==true||response.league?.leagueId!==s.leagueId)throw Error('My Team response scope check failed');
 s.data['my-team']=response;
 if(response.season?.name)s.seasonName=response.season.name;
 return response;
}
async function leagueRules(force=false){
 if(!force&&s.data.leagueRules)return s.data.leagueRules;
 const result=await request('/api/pilot/rules/'+encodeURIComponent(s.leagueId));
 if(result.readOnly!==true||result.league?.leagueId!==s.leagueId)
   throw Error('League rules response scope check failed');
 s.data.leagueRules=result;
 return result;
}
async function replayPerformance(force=false){
 if(!force&&s.data.replayPerformance)return s.data.replayPerformance;
 const result=await request('/api/pilot/replay-facts/'+encodeURIComponent(s.leagueId));
 if(result.readOnly!==true||result.league?.leagueId!==s.leagueId)
   throw Error('Replay performance scope verification failed');
 s.data.replayPerformance=result;
 return result;
}
async function overview(force=false){
 if(!force&&s.data.overview)return s.data.overview;
 const response=await request('/api/pilot/leagues/'+encodeURIComponent(s.leagueId));
 if(response.readOnly!==true||response.league?.leagueId!==s.leagueId)throw Error('League overview scope check failed');
 s.data.overview=response;
 return response;
}
function renderShell(){
 $('sideSeason').textContent=seasonText();
 document.querySelectorAll('button[data-view]').forEach(b=>{
   if(b.dataset.view===s.view)b.setAttribute('aria-current','page');
   else b.removeAttribute('aria-current');
 });
}
function normalizeView(view){return view==='ladder'?'season':view==='mvp'||view==='prep'?'my-team':sectionTitles[view]?view:'home';}
function setView(which,updateURL=true){
 const tab=which==='ladder'?'standings':which==='mvp'?'mvp':which==='prep'?'prep':null;
 which=normalizeView(which);
 s.subview=tab||(which==='my-team'?'overview':which==='season'?'fixtures':null);
 if(which==='admin'&&!canLeagueAdmin())which='home';
 if(which==='site-admin'&&!canSiteAdmin())which='home';
 s.view=which;s.selected=null;s.renderId++;
 if(updateURL){
   const u=new URL(location.href);u.searchParams.set('view',tab==='mvp'?'mvp':tab==='prep'?'prep':tab==='standings'?'ladder':which);u.searchParams.set('league',s.leagueId);history.replaceState(null,'',u);
 }
 renderShell();refreshView();
 document.querySelector('#main')?.focus({preventScroll:true});
 if(window.scrollY>260)window.scrollTo({top:0,behavior:'instant'});
 document.querySelector('.account-menu')?.removeAttribute('open');
}
function loading(root){
 const p=card('Loading current league data…');for(let i=0;i<4;i++)p.panel.append(el('div','loading-placeholder'));root.append(p.panel);
}
async function refreshView(force=false){
 const id=++s.renderId,view=s.view,root=$('viewRoot');root.replaceChildren();
 if(!s.leagueId){childrenEmpty(root,'Sign in to see your league.','Your pilot account is required to access protected league data.').append(link('Open pilot sign-in','/auth-pilot.html','primary-action'));return;}
 if(view==='settings'){renderSettings(root);note('');return;}
 if(view==='admin'&&!canLeagueAdmin()||view==='site-admin'&&!canSiteAdmin()){
   childrenEmpty(root,'Administrative access unavailable.','Your account does not have the required active role in this league.');return;
 }
 loading(root);note('Reading '+sectionTitles[view]+' from your league snapshot…');
 try{
   let data;
   if(view==='home'){
     const settled=await Promise.allSettled([readSection('season',force),readSection('stats',force),readSection('free-agency',force),myTeam(force),readSection('rosters',force)]);
     if(settled.every(x=>x.status==='rejected'))throw settled[0].reason;
     data={};
     ['season','stats','free-agency','my-team','rosters'].forEach((key,i)=>{data[key]=settled[i].status==='fulfilled'?settled[i].value:null;});
     data.unavailable=['season','stats','free-agency','my-team','rosters'].filter((_,i)=>settled[i].status==='rejected');
   }else if(view==='ladder'){
     data=await request('/api/pilot/ladder/'+encodeURIComponent(s.leagueId));
     if(data.readOnly!==true||data.league?.leagueId!==s.leagueId)throw Error('Ladder response scope check failed');
   }else if(view==='my-team'){
     data=await myTeam(force);
     data.performance=await replayPerformance(force).catch(()=>null);
     data.leagueRules=await leagueRules(force).catch(()=>null);
     const league=s.leagueId;
     const [mvp,rosters,noteData]=await Promise.all([
       request('/api/pilot/mvp/'+encodeURIComponent(league)).catch(()=>null),
       readSection('rosters',force).catch(()=>null),
       request('/api/pilot/personal/notes/'+encodeURIComponent(league)).catch(()=>null)
     ]);
     data.mvp=mvp?.league?.leagueId===league?mvp:null;
     data.prep={rosters,team:{activeFranchise:data.activeFranchise,season:data.season},note:noteData};
   }
   else if(view==='stats'){
     const [overview,performance]=await Promise.allSettled([readSection('stats',force),replayPerformance(force)]);
     if(overview.status==='rejected'&&performance.status==='rejected')throw overview.reason;
     data={...(overview.status==='fulfilled'?overview.value:{metrics:{},projectionWarnings:['overview_unavailable']}),performance:performance.status==='fulfilled'?performance.value:null};
   }
   else if(view==='season'){
     data=await readSection('season',force);
     const ladder=await request('/api/pilot/ladder/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     data.ladder=ladder?.league?.leagueId===s.leagueId&&ladder.season?.id===data.season?.id?ladder:null;
     data.results=data.ladder&&!ladder.partialReplayIndex?ladder.matchResults||[]:null;
     if(canLeagueAdmin())data.editor=await request('/api/pilot/fixture-editor/'+encodeURIComponent(s.leagueId)).catch(()=>null);
   }
   else if(view==='rosters'){
     data=await readSection('rosters',force);
     data.tradeHistory=await request('/api/pilot/trade-history/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     if(data.tradeHistory?.league?.leagueId!==s.leagueId)data.tradeHistory=null;
   }
   else if(view==='free-agency'){
     data=await readSection('free-agency',force);
     data.leagueRules=await leagueRules(force).catch(()=>null);
   }
   else if(view==='prep')data={
     rosters:await readSection('rosters',force),
     team:await myTeam(force),
     note:await request('/api/pilot/personal/notes/'+encodeURIComponent(s.leagueId))
       .catch(()=>({source:'unavailable',content:null}))
   };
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
     data.people=await request('/api/pilot/admin/people/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     if(data.people&&(data.people.readOnly!==true||data.people.league?.leagueId!==s.leagueId))
       data.people=null;
     data.mvp=await request('/api/pilot/mvp/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     if(data.mvp?.league?.leagueId!==s.leagueId)data.mvp=null;
     data.rosterEditor=await request('/api/pilot/roster-editor/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     data.repair=await request('/api/pilot/admin/participation-repair/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     data.health=await request('/api/pilot/admin/data-health/'+encodeURIComponent(s.leagueId)).catch(()=>null);
     if(data.health&&(data.health.readOnly!==true||data.health.league?.leagueId!==s.leagueId))data.health=null;
   }
   else if(view==='site-admin'){
     data=await request('/api/pilot/admin/site');
     if(data.readOnly!==true||data.siteAdmin?.isSiteAdmin!==true)throw Error('Site admin scope check failed');
   }
   else data=await readSection(view,force);
   if(id!==s.renderId||view!==s.view)return;
   root.replaceChildren();
   ({home:renderHome,'my-team':renderTeamPage,rosters:renderRosters,'free-agency':renderAgency,season:renderSeasonPage,ladder:renderLadder,stats:renderStats,replays:renderReplays,prep:renderPrep,mvp:renderMvp,admin:renderAdmin,'site-admin':renderSiteAdmin})[view](root,data);
   $('sideSeason').textContent=seasonText();
   note('');
 }catch(e){
   if(id!==s.renderId)return;
   root.replaceChildren();childrenEmpty(root,'This view is unavailable.',safeMsg(e));
   note('Could not load '+sectionTitles[view]+': '+safeMsg(e),true);
 }
}
function renderHome(root,data){
 const stats=data.stats?.metrics||{},pool=data['free-agency']||{},my=data['my-team'];
 const active=activeAssignment();
 root.append(heading(s.leagueName||'Home',seasonText()));
 if(data.unavailable?.length)root.append(el('div','alert','Some data could not load: '+data.unavailable.join(', ')+'. Refresh or check League Admin data health.'));
 root.append(metrics([
   ['Published rosters',fmt(stats.publishedRosters),'Current season'],
   ['Pokémon rostered',fmt(stats.rosteredPokemon),'On published rosters'],
   ['Available picks',fmt(pool.available),'Current D1 snapshot'],
   ['Fixture matches',fmt(data.season?.matchCount),'Published schedule']
 ]));
 const actions=el('div','hero-actions');
 const shortcuts=[['','My Team','my-team'],['','Season','season'],['','Free Agency','free-agency'],['','Replays','replays']];
 for(const [sym,label,view] of shortcuts){const b=btn('',()=>setView(view));b.textContent=label;actions.append(b);}
 root.append(actions);
 const grid=el('div','home-grid');
 const teamCard=card(active?'Your franchise':'Your league identity');
 teamCard.panel.append(el('p','eyebrow',active?'CURRENT FRANCHISE':'LEAGUE MEMBER'));
 teamCard.panel.append(el('h3','',active?.franchiseName||s.leagueName));
 teamCard.panel.append(el('p','muted small',my?.season?.myParticipationStatus==='sitting_out'?'You are sitting out this season. Your franchise remains reserved.':(active?'Your active franchise assignment in this league.':'Browse your league and its current season.')));
 const chips=el('div','toolbar');chips.style.marginTop='13px';chips.append(tag(activeMembership()?.role||'Member'),tag(seasonText()));teamCard.panel.append(chips);
 teamCard.panel.append(btn('Open My Team  →',()=>setView('my-team')));
 grid.append(teamCard.panel);
 const fixture=card('From the published fixture list');
 const rounds=data.season?.rounds||[];
 const first=rounds.find(r=>(r.matches||[]).length);
 if(first){
   const game=(first.matches||[]).find(m=>active&&(m.home===active.franchiseName||m.away===active.franchiseName))||first.matches[0];
   fixture.panel.append(matchup(game,'Round '+first.week));
   fixture.panel.append(btn('Browse every week  →',()=>setView('season')));
 }else fixture.panel.append(el('p','muted small','No published fixtures are available yet.'));
 grid.append(fixture.panel);root.append(grid);
 const lower=el('div','card-grid');const fa=card('Free Agency');
 fa.panel.append(el('p','subtitle','A quick look at published availability.'));
 const mons=(pool.pokemon||[]).filter(x=>x.availability==='available').slice(0,4);
 if(mons.length){for(const mon of mons)fa.panel.append(smallLine(mon.name,mon.points==null?'Unpriced':mon.points+' pts'));}
 else fa.panel.append(el('p','muted small','No verified available picks in this snapshot.'));
 fa.panel.append(btn('Explore the full pool  →',()=>setView('free-agency')));
 lower.append(fa.panel);
 const league=card('League activity');
 league.panel.append(el('p','subtitle','Published season data and the tools available today.'));
 league.panel.append(smallLine('Current season',seasonText()));
 league.panel.append(smallLine('Draft picks recorded',fmt(stats.draftPicks)));
 league.panel.append(smallLine('Replay records',data.replays?.reportedCount==null?'View archive':'View archive'));
 league.panel.append(btn('View season  →',()=>setView('season')));
 lower.append(league.panel);root.append(lower);
 root.append(el('p','small muted','Fixture ordering does not imply a match is upcoming. The imported schedule does not yet contain verified results or live match timestamps.'));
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
function pageTabs(root,items,initial,paint){
 const tabs=el('div','section-tabs'),body=el('div','section-body');
 const select=key=>{s.subview=key;for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.section===key));body.replaceChildren();paint(body,key);};
 for(const [key,label] of items){const b=btn(label,()=>select(key),'section-tab');b.dataset.section=key;tabs.append(b);}
 root.append(tabs,body);select(items.some(x=>x[0]===initial)?initial:items[0][0]);
}
function renderTeamPage(root,data){
 root.append(heading('My Team',data.activeFranchise?.franchiseName||seasonText()));
 pageTabs(root,[['overview','Roster'],['mvp','MVP voting'],['prep','Match Prep']],s.subview,(body,tab)=>{
   if(tab==='overview')renderTeam(body,data);
   else if(tab==='mvp'){if(data.mvp)renderMvp(body,data.mvp);else childrenEmpty(body,'MVP unavailable','Voting data could not be loaded.');}
   else renderPrep(body,data.prep||{});
 });
}
function renderSeasonPage(root,data){
 root.append(heading('Season',seasonText()));
 pageTabs(root,[['fixtures','Fixtures & results'],['standings','Ladder']],s.subview,(body,tab)=>{
   if(tab==='fixtures')renderSeason(body,data);
   else if(data.ladder)renderLadder(body,data.ladder);
   else childrenEmpty(body,'Ladder unavailable','Current standings could not be verified.');
 });
}
function renderTeam(root,data){
 const a=data.activeFranchise,season=data.season;
 root.append(heading(a?.franchiseName||'Roster'));
 root.append(metrics([
   ['Franchise',a?'Assigned':'None','Active ownership'],
   ['Participation',season?.myParticipationStatus==='sitting_out'?'Sitting out':season?.myParticipationStatus||'Not recorded','Season status'],
   ['Rostered Pokémon',data.rosterStatus==='available'||data.rosterStatus==='empty'?fmt(data.roster.length):'—','Published to your franchise'],
   ['Known points',data.rosterStatus==='available'?fmt(data.rosterPoints):'—','Published roster costs']
 ]));
 if(data.rosterStatus==='sitting_out'){
   root.append(el('div','alert','Your franchise assignment is preserved, but you are sitting out this season. The private roster is intentionally hidden.'));
   root.append(btn('View other participating franchises  →',()=>setView('rosters'),'primary-action'));
   return;
 }
 if(data.rosterStatus!=='available'&&data.rosterStatus!=='empty'){
   root.append(el('div','alert','Current roster not available: '+(data.rosterStatus||'unknown')+'.'));
 }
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
 const list=el('div','selected-roster-grid');
 for(const mon of data.roster||[]){const m=el('div','selected-mon');append(m,icon('taken',mon.name),el('strong','',mon.name),el('span','muted',mon.points==null?'Unpriced':mon.points+' pts'));list.append(m);}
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
function franchiseCard(t,onClick){
 const b=el('button','roster-card');b.type='button';
 b.append(el('span','franchise-symbol',t.franchiseName.slice(0,1).toUpperCase()));
 b.append(el('strong','',t.franchiseName));
 b.append(el('small','',(t.pokemonCount||0)+' Pokémon · '+fmt(t.knownPoints)+' known pts'+(t.franchise?.participation==='not_recorded'?' · Participation unconfirmed':'')));
 b.addEventListener('click',onClick);return b;
}
function renderRosters(root,data){
 const teams=data.teams||[];
 root.append(heading('Rosters',teams.length+' franchises · '+teams.reduce((n,t)=>n+(t.pokemonCount||0),0)+' Pokémon'));
 if(data.reconciliationStatus==='reconciliation_required')root.append(el('div','alert','Some season participation records are unconfirmed. League Admin can review the migration repair.'));
 if(!teams.length){childrenEmpty(root,'No published rosters','Check the current season and League Admin data health.');return;}
 const toolbar=el('div','roster-toolbar'),label=el('label','','Franchise'),select=el('select'),detail=el('section','roster-selected panel');
 select.setAttribute('aria-label','Select franchise');
 for(const t of teams)select.append(new Option(t.franchiseName,t.franchiseName));
 label.append(select);toolbar.append(label);
 const choose=t=>{
   s.selected=t.franchiseName;select.value=t.franchiseName;detail.replaceChildren();
   const header=el('div','selected-roster-header');
   header.append(el('h3','',t.franchiseName),el('p','muted',t.pokemonCount+' Pokémon · '+fmt(t.knownPoints)+' points'+(t.franchise?.participation==='not_recorded'?' · Participation unconfirmed':'')));
   detail.append(header);
   const grid=el('div','selected-roster-grid');
   for(const mon of [...(t.pokemon||[])].sort((a,b)=>(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name))){
     const tile=el('div','selected-mon');tile.append(icon('taken',mon.name),el('strong','',mon.name),el('span','muted',mon.points==null?'Unpriced':mon.points+' pts'));grid.append(tile);
   }
   if(!grid.children.length)grid.append(el('p','muted','No recorded Pokémon.'));
   detail.append(grid);
 };
 select.addEventListener('change',()=>choose(teams.find(t=>t.franchiseName===select.value)));
 choose(teams.find(t=>t.franchiseName===s.selected)||teams.find(t=>t.franchise?.franchiseId===activeAssignment()?.franchiseId)||teams[0]);
 root.append(toolbar,detail);
 const history=card('Confirmed trade history','Commissioner-recorded trades across this league. Free Agency moves and corrections are excluded.');
 if(!data.tradeHistory)history.panel.append(el('p','muted small','Trade history unavailable.'));
 else{
   for(const trade of data.tradeHistory.trades||[]){
     const entry=el('div','team-line'),left=el('div');
     left.append(el('strong','',trade.franchises.map(x=>x.franchise).join(' / ')));
     for(const team of trade.franchises)left.append(el('p','small',team.franchise+' received '+team.received.join(', ')));
     entry.append(left,el('span','muted small',trade.seasonName+' · '+(trade.recordedAt||'Date unavailable')));history.panel.append(entry);
   }
   if(!data.tradeHistory.trades?.length)history.panel.append(el('p','muted small','No verified confirmed trades recorded.'));
   if(data.tradeHistory.partial||data.tradeHistory.invalidRecords)history.panel.append(el('p','muted small','History is partial; unsupported records are excluded.'));
 }
 const historyWrap=el('details','diagnostics');historyWrap.append(el('summary','','Confirmed trade history'),history.panel);root.append(historyWrap);
}
function renderAgency(root,data){
 const mons=data.pokemon||[],filters={query:'',availability:'all',mega:'all',type:'',min:'',max:'',move:'',ability:'',stat:'',statMin:'',statMax:'',sort:'points'};
 root.append(heading('Free Agency',mons.length+' Pokémon in the published pool'));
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
 let loaded=null,loading=false,limit=120;
 const requiresDex=()=>!!(filters.type||filters.move||filters.ability||filters.stat||filters.sort==='stat'||filters.statMin!==''||filters.statMax!=='');
 function paint(){
   if(requiresDex()&&!loaded&&!loading){loading=true;dex.load().then(value=>{loaded=value;}).catch(()=>{loaded={dex:null,learnsets:null};}).finally(()=>{loading=false;paint();});}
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
   message.textContent=loading?'Loading Pokémon reference data…':rows.length+' matching Pokémon'+(unknown?' · '+unknown+' entries lack the required reference data':'');
   if(!rows.length){childrenEmpty(result,loading?'Loading filters…':'No matching Pokémon',unknown?'Some reference data is unavailable; unknown entries are not guessed.':'Change your search or filters.');return;}
   const grid=el('div','fa-grid');
   for(const m of rows.slice(0,limit)){
     const tile=el('article','fa-tile'),head=el('div','fa-tile-head');head.append(icon(m.availability,m.name),el('strong','',m.name));
     const details=el('div','fa-tile-meta');details.append(el('span','',m.points==null?'Unpriced':m.points+' pts'),tag(m.availability==='available'?'Available':m.availability==='taken'?'Rostered':'Unverified',m.availability));
     tile.append(head,details);
     if(m.owner)tile.append(el('p','muted small',m.owner));
     if(filters.stat){const value=dex.stat(m,filters.stat,loaded);if(value!==null)tile.append(el('p','small',filters.stat.toUpperCase()+': '+value));}
     const star=btn(watched().includes(m.name)?'★ Watching':'☆ Watch',()=>{toggleWatch(m.name);star.textContent=watched().includes(m.name)?'★ Watching':'☆ Watch';},'watch-button');tile.append(star);grid.append(tile);
   }
   result.append(grid);
   if(rows.length>limit)result.append(btn('Show more ('+(rows.length-limit)+' remaining)',()=>{limit+=120;paint();}));
 }
 paint();
}
function renderSeason(root,data){
 const rounds=data.rounds||[];
 root.append(heading('Fixtures & results'));
 root.append(metrics([
   ['Rounds',fmt(rounds.length),'Published'],
   ['Matches',fmt(data.matchCount),'Fixture pairings'],
   ['Season',seasonText(),'Current league'],
   ['Verified results',data.results?fmt(data.results.length):'Unavailable','Replay evidence']
 ]));
 if(canLeagueAdmin()){
   const info=data.editor,p=card('Publish manual fixture','Paste Week,Home,Away CSV or tab-separated rows. Existing match identities are preserved.');
   if(!info?.writeAvailable||info.league?.leagueId!==s.leagueId)p.panel.append(el('p','muted small','Fixture publication unavailable until D1 writes are enabled.'));
   else{
     const scope={leagueId:info.league.leagueId,seasonId:info.season.id};
     const form=el('form','mvp-form'),area=el('textarea');area.rows=7;area.maxLength=200000;area.setAttribute('aria-label','Manual fixture text');
     const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
     area.value=(info.rounds||[]).flatMap(r=>r.matches.map(m=>[r.week,m.home,m.away].map(quote).join(','))).join('\n');
     const file=el('input');file.type='file';file.accept='.csv,.tsv,.txt';file.setAttribute('aria-label','Import fixture text file');
     file.addEventListener('change',async()=>{const selected=file.files?.[0];if(!selected)return;if(selected.size>200000){note('Fixture file too large.',true);return;}area.value=await selected.text();});
     const submit=el('button','small-button','Publish fixture');submit.type='submit';form.append(area,file,submit);p.panel.append(form);
     form.addEventListener('submit',async e=>{
       e.preventDefault();if(s.leagueId!==scope.leagueId||s.view!=='season')return;
       let parsed;try{parsed=window.SBL.fixtureManual.parseText(area.value);}catch(err){note(safeMsg(err),true);return;}
       for(const r of parsed.rounds){
         const number=x=>String(x).match(/^(?:week\s*)?(\d+)$/i)?.[1];
         const existing=(info.rounds||[]).filter(x=>number(x.week)&&number(x.week)===number(r.week));
         if(existing.length===1)r.week=existing[0].week;
       }
       if(!confirm('Publish '+parsed.rounds.reduce((n,r)=>n+r.matches.length,0)+' fixture matches?'))return;
       submit.disabled=true;
       try{
         const response=await fetch('/api/pilot/fixture-editor/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:scope.seasonId,rounds:parsed.rounds})});
         const result=await response.json();if(!response.ok||result.saved!==true)throw Error(result.error||'Publication not confirmed');
         if(s.leagueId===scope.leagueId&&s.view==='season'){s.data={};await refreshView(true);note('Fixture published.');}
       }catch(err){if(s.leagueId===scope.leagueId&&s.view==='season')note('Fixture publication failed: '+safeMsg(err),true);}
       finally{submit.disabled=false;}
     });
   }
   root.append(p.panel);
 }
 if(!rounds.length){childrenEmpty(root,'No published fixtures yet.','Once your commissioner publishes fixtures they will appear here.');return;}
 const wrap=el('div');
 for(const [i,round] of rounds.entries()){
   const details=el('details','fixture-week');details.open=i===0;
   const summary=el('summary','',/^week\b/i.test(round.week)?round.week:'Week '+round.week);
   summary.append(el('span','muted small',(round.matches||[]).length+' matches'));details.append(summary);
   for(const m of round.matches||[]){
     const result=data.results?.find(x=>x.week===round.week&&x.home===m.home&&x.away===m.away);
     const row=el('div','fixture-match');append(row,el('span','',m.home),el('span','',result?result.homeScore+' - '+result.awayScore:'VS'),el('span','',m.away));details.append(row);
   }
   wrap.append(details);
 }
 root.append(wrap);
}
function renderLadder(root,data){
 root.append(heading('Conference standings'));
 const groups=data.groups||[];
 const rows=groups.flatMap(g=>g.standings||[]);
 root.append(metrics([
   ['Franchises',fmt(rows.length),'Active participants'],
   ['Verified matches',fmt(data.playedMatches),'Fixture-linked results'],
   ['Unverified fixtures',fmt(data.unverifiedMatches),'Not counted as played'],
   ['Replay records',fmt(data.replayRowsInspected),'Inspected in D1']
 ]));
 if(data.status==='no_active_season'||!groups.length){
   childrenEmpty(root,'No published ladder yet.','The active season requires published participating franchises and fixtures.');
   return;
 }
 if(data.unverifiedMatches||data.unreadableReplayCount||data.partialReplayIndex){
   root.append(el('div','alert','Some fixtures or replays cannot yet be verified. These are excluded from played-game totals. Missing results are not treated as losses or draws. Historical imported data may need reconciliation.'));
 }
 if(data.manualCorrections)root.append(el('p','small muted',data.manualCorrections+' imported manual differential corrections applied.'));
 for(const g of groups){
   const block=card(g.name,g.standings.length+' participating franchises');
   block.panel.classList.add('ladder-panel');
   const outer=el('div','ladder-scroll');
   const table=el('table','ladder-table');
   const head=el('thead'),hdr=el('tr');
   for(const n of ['#','Franchise','P','W','L','Win %','Diff','Damage','Last 4'])hdr.append(el('th','',n));
   head.append(hdr);table.append(head);
   const body=el('tbody');
   for(const item of g.standings){
     const tr=el('tr',item.finalsPlace?'ladder-finals':'');
     const rank=el('td','ladder-rank',item.rank);
     const team=el('td','ladder-team',item.team);
     if(item.finalsPlace)team.append(tag('Finals'));
     tr.append(rank,team,
       el('td','',fmt(item.games)),el('td','',fmt(item.wins)),
       el('td','',fmt(item.losses)),el('td','',item.winPercent===null?'—':item.winPercent.toFixed(1)+'%'),
       el('td','',item.differential>0?'+'+fmt(item.differential):fmt(item.differential)),
       el('td','',fmt(item.damageDealt)),
       el('td','',item.recent?.join(' ')||'—'));
     body.append(tr);
   }
   table.append(body);outer.append(table);block.panel.append(outer);root.append(block.panel);
 }
 root.append(el('p','small muted',data.note||'Standings reflect only matched and verified fixture results.'));
}
function renderStats(root,data){
 const m=data.metrics||{};
 root.append(heading('Statistics',seasonText()));
 if(data.projectionWarnings?.length)root.append(el('div','alert','Some overview metrics are unavailable. Replay performance is loaded independently.'));
 root.append(metrics([
   ['Franchises',fmt(m.publishedRosters),'Published roster records'],
   ['Rostered',fmt(m.rosteredPokemon),'Pokémon'],
   ['Draft picks',fmt(m.draftPicks),'Non-reverted'],
   ['FA pool',fmt(m.freeAgencyPool),'Published catalogue']
 ]));
 const p=card('Roster ownership');
 const counts=el('div','toolbar');counts.append(tag(fmt(m.availablePokemon)+' available','available'),tag(fmt(m.takenPokemon)+' rostered','taken'));p.panel.append(counts);root.append(p.panel);
 const performance=data.performance;
 if(performance?.pokemon?.length){
   const p=card('Pokémon performance','Verified imported replay facts. K/D is unavailable when deaths are zero.');
   p.panel.append(el('p','subtitle',fmt(performance.replaysAttributed)+' replay records mapped to participating franchises.'));
   const controls=el('div','toolbar'),search=el('input'),sort=el('select'),team=el('select');
   search.type='search';search.placeholder='Search Pokémon';search.setAttribute('aria-label','Search Pokémon statistics');
   team.setAttribute('aria-label','Filter franchise');team.append(new Option('All franchises',''));
   for(const name of [...new Set(performance.pokemon.map(x=>x.franchiseName))].sort())team.append(new Option(name,name));
   sort.setAttribute('aria-label','Sort statistics');
   for(const [key,label] of [['games','Games'],['kills','Kills'],['deaths','Deaths'],['damageDealt','Damage dealt'],['damageTaken','Damage taken'],['assists','Assists']])sort.append(new Option(label,key));
   controls.append(search,team,sort);p.panel.append(controls);
   const wrap=el('div','stats-scroll'),table=el('table','stats-table'),head=el('thead'),header=el('tr');
   for(const name of ['Pokémon','Franchise','Games','K','D','K/D','Damage dealt','Damage taken','Assists'])header.append(el('th','',name));
   head.append(header);table.append(head);const body=el('tbody');table.append(body);wrap.append(table);p.panel.append(wrap);
   const count=el('p','small muted');p.panel.append(count);
   const paint=()=>{
     const query=search.value.trim().toLowerCase(),key=sort.value;
     const rows=performance.pokemon.filter(x=>(!team.value||x.franchiseName===team.value)&&x.species.toLowerCase().includes(query)).sort((a,b)=>b[key]-a[key]||a.species.localeCompare(b.species));
     body.replaceChildren();for(const mon of rows){
       const row=el('tr'),name=el('td');name.append(append(el('span','mon-name'),icon('taken',mon.species),el('span','',mon.species)));row.append(name);
       for(const value of [mon.franchiseName,mon.games,mon.kills,mon.deaths,mon.kdRatio??'N/A',Math.round(mon.damageDealt*10)/10,Math.round(mon.damageTaken*10)/10,mon.assists])row.append(el('td','',String(value)));
       body.append(row);
     }
     count.textContent=rows.length+' Pokémon entries'+(performance.truncated?' (source limited)':'');
   };
   search.addEventListener('input',paint);team.addEventListener('change',paint);sort.addEventListener('change',paint);paint();root.append(p.panel);
   if(performance.unattributedReplays||performance.partialSideRosters||performance.partialImport)
     root.append(el('div','alert','Replay import is incomplete: '+fmt(performance.unattributedReplays)+' unmapped replay records and '+fmt(performance.partialSideRosters)+' sides with missing submitted rosters. These are not silently counted as verified appearances.'));
 }else{
   root.append(el('div','alert','Detailed replay performance is not yet available from the imported D1 data. No placeholder usage, damage or K/D figures are displayed.'));
 }
 root.append(btn('View MVP leaderboard',()=>setView('mvp')));
}
function renderReplays(root,data){
 const replays=data.replays||[];
 root.append(heading('Replays',seasonText()));
 root.append(metrics([
   ['Replays',fmt(data.reportedCount),'Deduplicated records'],
   ['Displayed',fmt(replays.length),'Maximum 100'],
   ['Scope',seasonText(),'Current season'],
   ['Parser',data.importInfo?.parser?.version||'Imported','Canonical parser registry']
 ]));
 if(canLeagueAdmin()){
   const info=data.importInfo,p=card('Import Showdown replay','Select the published fixture, then enter its replay URL or ID.');
   if(!info?.writeAvailable)p.panel.append(el('p','muted small',info?'Import unavailable: '+info.parser.status+'. D1 writes must also be enabled.':'Replay import service unavailable.'));
   else{
     const scope={leagueId:info.league.leagueId,seasonId:info.season.id};
     const form=el('form','mvp-form'),select=el('select'),input=el('input');
     select.required=true;select.setAttribute('aria-label','Published fixture');select.append(new Option('Select fixture',''));
     (info.matches||[]).forEach((m,i)=>select.append(new Option('Week '+m.week+': '+m.home+' vs '+m.away,String(i))));
     input.required=true;input.maxLength=300;input.placeholder='Showdown replay URL or ID';input.setAttribute('aria-label','Replay URL or ID');
     const submit=el('button','small-button','Import replay');submit.type='submit';
     form.append(select,input,submit);p.panel.append(form);
     form.addEventListener('submit',async e=>{
       e.preventDefault();if(s.leagueId!==scope.leagueId||s.view!=='replays'||select.value==='')return;
       const m=info.matches[Number(select.value)];if(!m)return;
       submit.disabled=true;note('Fetching and validating replay…');
       try{
         const response=await fetch('/api/pilot/replay-import/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({...m,seasonId:scope.seasonId,replay:input.value})});
         const result=await response.json();
         if(!response.ok||result.saved!==true)throw Error(result.error||'Import not confirmed');
         if(s.leagueId===scope.leagueId&&s.view==='replays'){s.data={};await refreshView(true);note('Replay imported. Stats and ladder use the saved replay.');}
       }catch(err){if(s.leagueId===scope.leagueId&&s.view==='replays')note('Import failed: '+safeMsg(err),true);}
       finally{submit.disabled=false;}
     });
   }
   root.append(p.panel);
 }
 if(data.partial)root.append(el('div','alert','Only part of the replay index is shown. Full historical paging remains to be implemented.'));
 const list=el('div','directory');
 for(const replay of replays){
   const p=el('div','item-row');p.style.cursor='default';
   const name=el('div');append(name,el('span','name',replay.replayId),el('span','detail-text',replay.createdAt||'Date unavailable'));
   const actions=el('div','row-right');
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
 root.append(heading('Match Prep'));
 const teams=data.rosters?.teams||[];
 const grid=el('div','home-grid');
 const scout=card('Opponent scouting','Choose a participating franchise to explore its published roster.');
 const sel=el('select');sel.setAttribute('aria-label','Select opponent franchise');sel.style.cssText='width:100%;padding:11px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink);margin-bottom:12px';
 sel.append(new Option('Choose a franchise',''));
 for(const t of teams)sel.append(new Option(t.franchiseName,t.franchiseName));
 const names=el('div','roster-list');
 sel.addEventListener('change',()=>{
   names.replaceChildren();
   const team=teams.find(x=>x.franchiseName===sel.value);
   for(const m of team?.pokemon||[]){const row=el('div','roster-mon');append(row,el('span','',m.name),el('span','',m.points==null?'—':m.points+' pts'));names.append(row);}
   if(!team)names.append(el('p','muted small','Select a participating franchise to inspect its team.'));
 });
 scout.panel.append(sel,names);grid.append(scout.panel);
 const synced=data.note?.source==='cloudflare-d1';
 const noteCard=card('Private planning notes',synced?'Private to your account, league and active season.':'D1 sync unavailable. An unsynced local fallback is available.');
 const textarea=el('textarea');textarea.rows=10;textarea.placeholder='Matchup ideas, potential threats, bring lists…';
 textarea.setAttribute('aria-label','Personal match preparation notes');
 textarea.maxLength=10000;
 textarea.style.cssText='width:100%;background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:13px;resize:vertical';
 const localNote=store.get(notesKey(),'');
 textarea.value=synced?(data.note.content||localNote):localNote;
 const feedback=el('p','small muted',
   synced?(data.note.content?'Synced from D1.':localNote?'Local draft recovered. Save to sync it to D1.':'No saved notes yet.'):
   'D1 notes unavailable. Local draft only; do not mistake this for an account save.');
 const capturedLeague=s.leagueId;
 const save=btn('Save private notes',async()=>{
   const content=textarea.value;
   save.disabled=true;feedback.textContent='Saving private notes…';
   try{
     const response=await fetch('/api/pilot/personal/notes/'+encodeURIComponent(capturedLeague),{
       method:'PUT',credentials:'same-origin',cache:'no-store',
       headers:{'content-type':'application/json','accept':'application/json'},
       body:JSON.stringify({content})
     });
     const result=await response.json().catch(()=>({}));
     if(!response.ok||result.source!=='cloudflare-d1'||result.leagueId!==capturedLeague)
       throw Error(result.error||'Note save was not confirmed');
     store.set(notesKey(),content);
     feedback.textContent='Saved securely to your D1 account for '+(result.seasonName||'this season')+'.';
   }catch(error){
     const localSaved=store.set(notesKey(),content);
     feedback.textContent='D1 save failed: '+(error.message||'unknown')+'. '+(localSaved?'A local unsynced copy is preserved.':'Your browser could not save a backup.');
   }finally{save.disabled=false;}
 });
 noteCard.panel.append(textarea,save,feedback);grid.append(noteCard.panel);root.append(grid);
 root.append(el('p','small muted','Opponent scouting and private notes are available. Damage calculation is not yet available.'));
}
async function submitMvp(scope,operation,match,extra,control){
 if(s.leagueId!==scope.leagueId||!['my-team','admin'].includes(s.view))return;
 control.disabled=true;
 try{
   const response=await fetch('/api/pilot/mvp/'+encodeURIComponent(scope.leagueId),{
     method:'POST',credentials:'same-origin',headers:{'content-type':'application/json',accept:'application/json'},
     body:JSON.stringify({operation,seasonId:scope.seasonId,week:match.week,home:match.home,away:match.away,...extra})
   });
   const body=await response.json().catch(()=>({}));
   if(!response.ok||body.saved!==true)throw Error(body.error||'MVP change was not confirmed');
   if(s.leagueId===scope.leagueId&&(s.view==='my-team'||s.view==='admin')){await refreshView(true);note('MVP change saved in D1.');}
 }catch(e){if(s.leagueId===scope.leagueId&&(s.view==='my-team'||s.view==='admin'))note('MVP change failed: '+safeMsg(e),true);}
 finally{control.disabled=false;}
}
function renderMvp(root,data){
 const matches=data.matches||[],write=data.writeAvailable===true&&data.readOnly===false;
 const scope={leagueId:data.league.leagueId,seasonId:data.season?.id};
 root.append(heading('MVP voting','Your ballots are private. Results appear only after admin release.'));
 const eligibleMatches=matches.filter(m=>m.canCoachVote||m.canAdminVote||m.ownBallots?.length);
 root.append(metrics([['My matches',fmt(eligibleMatches.filter(m=>m.canCoachVote).length),''],['Admin assignments',fmt(eligibleMatches.filter(m=>m.canAdminVote).length),''],['Open ballots',fmt(eligibleMatches.filter(m=>m.votingOpen&&!m.ownBallots?.length).length),''],['My ballots',fmt(matches.reduce((n,m)=>n+(m.ownBallots||[]).length,0)),'']]));
 if(!write)root.append(el('div','alert','Vote submission still being migrated. Existing votes and windows are shown; D1 writes remain disabled until the cutover and audit migration are verified.'));
 const standings=card('Season MVP leaderboard','Released results only.');
 if(data.totalsStatus==='limit_exceeded')standings.panel.append(el('p','muted small','Totals unavailable: result limit exceeded.'));
 else if(!data.totals?.length)standings.panel.append(el('p','muted small','No results released yet.'));
 else for(const row of data.totals)standings.panel.append(smallLine(row.name,row.points+' pts · '+row.firsts+' first-place votes'));
 root.append(standings.panel);
 if(!matches.length){childrenEmpty(root,'No published fixtures.','Publish the current-season fixture before opening MVP voting.');return;}
 const visible=eligibleMatches;
 if(!visible.length)childrenEmpty(root,'No eligible match votes.','Your current franchise has no eligible published matches.');
 for(const m of visible){
   const p=card((/^week\b/i.test(m.week)?m.week:'Week '+m.week)+': '+m.home+' vs '+m.away,m.releasedAt?'Released':m.votingOpen?'Voting open':'Voting closed');
   if(m.result?.length)for(const row of m.result)p.panel.append(smallLine(row.name,row.points+' pts'));
   if(m.canAdminVote)p.panel.append(tag('Independent admin review'));
   if(m.canCoachVote)p.panel.append(tag('Coach vote'));
   for(const [role,allowed,candidates] of [['coach',m.canCoachVote,m.candidates],['admin',m.canAdminVote,m.adminCandidates]]){
     const existing=m.ownBallots?.find(b=>b.role===role);
     if(existing)p.panel.append(smallLine(role==='admin'?'Your admin ballot':'Your coach ballot',[existing.firstPick,existing.secondPick,existing.thirdPick].join(' / ')));
     if(!write||!allowed||!m.votingOpen||!Array.isArray(candidates)||candidates.length<3)continue;
     const form=el('form','mvp-form');
     const fields=['firstPick','secondPick','thirdPick'].map((key,i)=>{
       const label=el('label','mvp-pick',String(3-i)+' points');
       const select=el('select');select.required=true;select.append(new Option('Select Pokémon',''));
       for(const name of candidates)select.append(new Option(name,name));
       select.value=existing?.[key]||'';label.append(select);form.append(label);return select;
     });
     const submit=el('button','small-button',existing?'Replace '+role+' ballot':'Save '+role+' ballot');submit.type='submit';form.append(submit);
     form.addEventListener('submit',e=>{
       e.preventDefault();const picks=fields.map(x=>x.value);
       if(picks.some(x=>!x)||new Set(picks).size!==3){note('Choose three distinct Pokémon.',true);return;}
       void submitMvp(scope,role+'-ballot',m,{picks},submit);
     });
     p.panel.append(form);
   }
   root.append(p.panel);
 }
 const published=matches.filter(m=>m.releasedAt&&!visible.includes(m));
 if(published.length){
   const archive=el('details','diagnostics');archive.append(el('summary','','Other released match results'));
   for(const m of published){
     const p=card(m.week+' · '+m.home+' vs '+m.away);
     for(const row of m.result||[])p.panel.append(smallLine(row.name,row.points+' pts'));
     archive.append(p.panel);
   }
   root.append(archive);
 }
}
function renderMvpManagement(root,data){
 const p=card('MVP administration','Assign independent reviewers, open or close voting, then release completed results.');
 if(!data||!Array.isArray(data.matches)){p.panel.append(el('p','muted','MVP data unavailable.'));root.append(p.panel);return;}
 const write=data.writeAvailable===true&&data.readOnly===false,scope={leagueId:data.league.leagueId,seasonId:data.season?.id};
 p.panel.append(smallLine('Assigned games',fmt(data.assignedMatches)+' / '+data.matches.length));
 for(const a of data.reviewerWorkloads||[])p.panel.append(smallLine(a.label+(a.mine?' (you)':''),a.count+' games'));
 if(!write)p.panel.append(el('p','muted','Voting remains locked until the MVP publication and audit migrations and write access are enabled.'));
 else p.panel.append(btn('Auto-assign independent admins',e=>submitMvp(scope,'assign',{}, {},e.currentTarget)));
 const list=el('details','diagnostics');list.append(el('summary','','Manage voting windows & release results'));
 for(const m of data.matches||[]){
   const row=el('div','mvp-admin-row'),label=el('div');
   label.append(el('strong','',m.week+' · '+m.home+' vs '+m.away),el('p','small muted',m.releasedAt?'Released':(m.votingOpen?'Voting open':'Voting closed')+' · '+(m.reviewerAssigned?'Reviewer assigned':'No reviewer')));
   row.append(label);
   if(write&&!m.releasedAt){
     const controls=el('div','toolbar');
     controls.append(btn(m.votingOpen?'Close':'Open',e=>submitMvp(scope,'window',m,{open:!m.votingOpen},e.currentTarget)));
     if(!m.votingOpen)controls.append(btn('Release results',e=>{if(confirm('Release the completed result to league members? Released votes cannot change.'))submitMvp(scope,'release',m,{},e.currentTarget);}));
     row.append(controls);
   }
   list.append(row);
 }
 p.panel.append(list);root.append(p.panel);
}
function renderSettings(root){
 root.replaceChildren();root.append(heading('Choose your Lamina','Same features and data, two distinct looks. Your choice is saved locally.'));
 const grid=el('div','settings-grid');
 for(const [type,title,description] of [['trainer','Trainer HQ','Focused, immersive and cool. Built for competitive coaches and spectators.'],['clubhouse','Clubhouse','Bright, expressive and social. A comfortable home for every league.']]){
   const b=el('button','theme-card '+(type==='clubhouse'?'clubhouse':''));b.type='button';b.setAttribute('aria-pressed',String(s.theme===type));
   const preview=el('div','theme-preview');
   preview.append(el('span','theme-mark',type==='trainer'?'◈ LAMINA':'✧ LAMINA'));
   const shapes=el('span','box-shapes');for(let i=0;i<4;i++)shapes.append(el('i'));preview.append(shapes);
   b.append(preview,el('strong','',title),el('small','',description));
   b.addEventListener('click',()=>{setTheme(type);renderSettings(root);renderShell();note('Theme saved in this browser.');});
   grid.append(b);
 }
 root.append(grid);root.append(el('p','theme-tip','Both themes use the same protected league data, tools and member permissions. Account-synced appearance preferences are planned; this setting currently stays on your device.'));
 const privacy=card('Saved personal data','Watchlists and theme are device-local. Match Prep general notes are stored in D1 when saved successfully.');
 privacy.panel.append(smallLine('Watched Free Agency Pokémon',String(watched().length)));
 privacy.panel.append(smallLine('Match preparation notes',store.get(notesKey(),'')?'Local cache exists; view Match Prep for D1 status':'Check Match Prep for current D1 status'));
 privacy.panel.append(btn('Clear local watchlist and note cache',()=>{
   store.remove(watchKey());store.remove(notesKey());renderSettings(root);note('Local watchlist and cached notes cleared. This does not delete D1 notes.');
 }));
 root.append(privacy.panel);
}
async function submitClaimDecision(requestId,decision,control){
 if(!requestId||!['approve','reject'].includes(decision))return;
 control.disabled=true;
 note((decision==='approve'?'Approving':'Rejecting')+' franchise claim…');
 try{
   const resp=await fetch('/api/pilot/admin/claim-decision/'+encodeURIComponent(s.leagueId),{
     method:'POST',credentials:'same-origin',
     headers:{'content-type':'application/json','accept':'application/json'},
     body:JSON.stringify({requestId,decision})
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
function renderRosterEditor(root,info){
 const p=card('Manual roster transactions','Record agreed trades or Free Agency changes. No automated trade negotiation or trade-credit deduction.');
 if(!info?.writeAvailable||info.league?.leagueId!==s.leagueId){
   p.panel.append(el('p','muted small','Roster writes require verified ownership, a published FA pool, configured rules and the D1 write flag.'));root.append(p.panel);return;
 }
 const scope={leagueId:info.league.leagueId,seasonId:info.season.id};
 const form=el('form','mvp-form'),kind=el('select');
 kind.setAttribute('aria-label','Transaction type');
 for(const [value,label] of [['correction','Roster correction'],['free_agency','Free Agency acquisition'],['manual_trade','Confirmed manual trade']])kind.append(new Option(label,value));
 form.append(kind);
 const fields=[];
 for(let i=0;i<2;i++){
   const group=el('div','mvp-form'),team=el('select'),remove=el('input'),add=el('input'),hint=el('p','small muted');
   team.setAttribute('aria-label','Franchise '+(i+1));team.append(new Option('Choose franchise',''));
   for(const t of info.teams)team.append(new Option(t.name,t.name));
   remove.placeholder='Remove Pokémon, comma separated';remove.setAttribute('aria-label','Remove Pokémon from franchise '+(i+1));
   add.placeholder='Add Pokémon, comma separated';add.setAttribute('aria-label','Add Pokémon to franchise '+(i+1));
   team.addEventListener('change',()=>{hint.textContent=(info.teams.find(t=>t.name===team.value)?.pokemon||[]).join(', ');});
   group.append(team,hint,remove,add);form.append(group);fields.push({group,team,remove,add});
 }
 fields[1].group.hidden=true;
 kind.addEventListener('change',()=>{fields[1].group.hidden=kind.value!=='manual_trade';});
 const reason=el('input');reason.required=true;reason.maxLength=500;reason.placeholder='Reason / agreed trade reference';reason.setAttribute('aria-label','Transaction reason');
 const submit=el('button','small-button','Record transaction');submit.type='submit';form.append(reason,submit);p.panel.append(form);
 form.addEventListener('submit',async e=>{
   e.preventDefault();if(s.leagueId!==scope.leagueId||s.view!=='admin')return;
   const split=x=>x.split(',').map(x=>x.trim()).filter(Boolean);
   const operations=fields.slice(0,kind.value==='manual_trade'?2:1).map(f=>({franchise:f.team.value,remove:split(f.remove.value),add:split(f.add.value)}));
   if(operations.some(o=>!o.franchise)){note('Choose participating franchises.',true);return;}
   if(!confirm('Record this roster transaction?'))return;
   submit.disabled=true;
   try{
     const response=await fetch('/api/pilot/roster-editor/'+encodeURIComponent(scope.leagueId),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({seasonId:scope.seasonId,kind:kind.value,reason:reason.value,operations})});
     const result=await response.json();if(!response.ok||result.saved!==true)throw Error(result.error||'Transaction not confirmed');
     if(s.leagueId===scope.leagueId&&s.view==='admin'){s.data={};await refreshView(true);note('Roster transaction recorded.');}
   }catch(err){if(s.leagueId===scope.leagueId&&s.view==='admin')note('Roster transaction failed: '+safeMsg(err),true);}
   finally{submit.disabled=false;}
 });
 root.append(p.panel);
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
function renderAdmin(root,data){
 const t=data.totals||{};
 root.append(heading('League Admin',data.league?.leagueName+' · '+data.role));
 renderParticipationRepair(root,data.repair);
 root.append(metrics([
   ['Active members',fmt(t.activeMembers),'Joined league'],
   ['Pending members',fmt(t.pendingMembers),'Join requests'],
   ['Pending claims',fmt(t.pendingFranchiseClaims),'Franchise requests'],
   ['Open MVP windows',fmt(t.openMvpWindows),'Current season']
 ]));
 const panels=el('div','card-grid');
 const season=card('Current season','Recognised using your active league administration role.');
 season.panel.append(smallLine('Season',data.season?.seasonName||'No active season'));
 season.panel.append(smallLine('Franchises',fmt(t.activeFranchises)));
 season.panel.append(smallLine('Manual roster transactions',fmt(t.manualRosterTransactions)));
 panels.append(season.panel);
 const actions=card('Commissioner tools');
 actions.panel.append(smallLine('Franchise claims',data.people?.permissions?.canApproveRequests?'Available':'Read only'));
 actions.panel.append(smallLine('Roster and Free Agency editor',data.rosterEditor?.writeAvailable?'Available':'Gated or unreconciled'));
 actions.panel.append(btn('My MVP ballots',()=>setView('mvp')));
 actions.panel.append(btn('Replays',()=>setView('replays')));
 actions.panel.append(btn('Fixtures',()=>setView('season')));
 panels.append(actions.panel);root.append(panels);
 renderMvpManagement(root,data.mvp);
 renderRosterEditor(root,data.rosterEditor);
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
     if(result.reconciliation)for(const [key,label] of [['snapshotFranchises','Published roster keys'],['snapshotPokemon','Published Pokémon'],['verifiedD1Franchises','Assigned franchises'],['unmatchedSnapshotTeams','Unmatched roster keys'],['participationUnrecorded','Missing participation']])
       h.panel.append(smallLine(label,fmt(result.reconciliation[key])));
   }
   const diagnostics=el('details','diagnostics');diagnostics.append(el('summary','','Data health details'),h.panel);root.append(diagnostics);
 }else root.append(el('div','alert','D1 data health is unavailable. An empty page does not prove the database is empty.'));
 const people=data.people;
 if(people){
   if(people.partial)root.append(el('div','alert','This directory is a limited preview. The result set is truncated; review requests in the original Admin Hub before acting.'));
   const open=el('div','card-grid');
   const members=card('Pending league members','Requests awaiting an authorised commissioner decision.');
   for(const m of people.pendingMembers||[])
     members.panel.append(smallLine(m.username,m.requestedFranchise||'No franchise requested'));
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
function renderSiteAdmin(root,data){
 const t=data.totals||{};
 root.append(heading('Site Admin Hub','Server-verified platform administration · Read-only migration dashboard'));
 root.append(metrics([
   ['Leagues',fmt(t.leagues),'Imported D1 rows'],
   ['Legacy accounts',fmt(t.legacyAccounts),'Identity mappings'],
   ['Active members',fmt(t.activeMemberships),'All leagues'],
   ['Active franchises',fmt(t.activeFranchises),'All leagues']
 ]));
 const p=card('Privileged access','Site-wide powers are distinct from league commissioner permissions.');
 p.panel.append(smallLine('Site admin',data.siteAdmin?.role||'Active'));
 p.panel.append(smallLine('Private draft queue inspector','Disabled, pending explicit site-admin-only port'));
 p.panel.append(smallLine('User management','Not yet migrated'));
 p.panel.append(smallLine('League deletion','Disabled until audited and backed up'));
 root.append(p.panel);
 root.append(el('div','alert','This is not the old Supabase Admin Hub. Admin mutations, queue inspection, and account management remain intentionally unavailable in Cloudflare staging until their permission boundaries are tested.'));
}
async function initialise(){
 setTheme(store.get('lamina:theme','trainer'));
 document.querySelectorAll('button[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
 $('themeSelect').addEventListener('change',e=>{setTheme(e.target.value);renderShell();if(s.view==='settings')renderSettings($('viewRoot'));});
 $('quickRefresh').addEventListener('click',()=>{s.data={};refreshView(true);});
 const params=new URLSearchParams(location.search);
 const preferredView=params.get('view');s.view=normalizeView(preferredView);s.subview=preferredView==='ladder'?'standings':preferredView==='mvp'?'mvp':preferredView==='prep'?'prep':null;
 renderShell();
 try{
   s.profile=await request('/api/pilot/me');
   if(!s.profile.identityMatchesLegacy)throw Error('Account identity not verified');
   const memberships=(s.profile.memberships||[]).filter(x=>x.membershipStatus==='active');
   if(!memberships.length)throw Error('No active league memberships are linked to this account');
   const requested=params.get('league')||store.get('lamina:last-league',LEAGUE_DEFAULT);
   const selected=memberships.find(x=>x.leagueId===requested)||memberships[0];
   if(params.has('league')&&selected.leagueId!==requested)throw Error('Requested league is not available to this account');
   s.leagueId=selected.leagueId;s.leagueName=selected.leagueName;
   const select=$('leagueSelect');select.replaceChildren();
   for(const m of memberships){const o=el('option','',m.leagueName);o.value=m.leagueId;select.append(o);}
   select.value=s.leagueId;
   select.addEventListener('change',()=>{const m=memberships.find(x=>x.leagueId===select.value);if(!m)return;s.leagueId=m.leagueId;s.leagueName=m.leagueName;s.seasonName='';s.data={};store.set('lamina:last-league',s.leagueId);updateAdminNav();const u=new URL(location.href);u.searchParams.set('league',s.leagueId);history.replaceState(null,'',u);setView('home');});
   store.set('lamina:last-league',s.leagueId);
   s.adminAccess=await request('/api/pilot/admin/access').catch(()=>null);
   if(s.adminAccess?.readOnly!==true)s.adminAccess=null;
   updateAdminNav();
   if(s.view==='admin'&&!canLeagueAdmin()||s.view==='site-admin'&&!canSiteAdmin())s.view='home';
   const overviewData=await overview().catch(()=>null);
   const current=overviewData?.seasons?.find(x=>x.seasonStatus==='active');
   s.seasonName=current?.seasonName||'No active season';
   renderShell();refreshView();
 }catch(e){
   note('Sign in to the pilot or check your league access: '+safeMsg(e),true);
   $('viewRoot').replaceChildren();
   const blank=childrenEmpty($('viewRoot'),'Sign in to open Lamina.','This real-data staging workspace requires a verified pilot login. No demo data is substituted.');
   blank.append(link('Open pilot sign-in','/auth-pilot.html','primary-action'));
 }
}
initialise();
})();
