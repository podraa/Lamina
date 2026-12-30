/* Authenticated league directory. All data comes from the verified account profile. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const roleName=r=>({owner:'League owner',admin:'League admin',commissioner:'League admin',manager:'League admin',player:'Player',spectator:'Spectator'}[r]||'Member');
const initials=name=>String(name||'League').trim().split(/\s+/).slice(0,2).map(x=>x.charAt(0).toUpperCase()).join('').slice(0,2);
const workspace=id=>'/lamina-workspace.html?league='+encodeURIComponent(id)+'&view=home';
const clearIntent=()=>{try{for(const k of ['invite','join','create'])sessionStorage.removeItem('lamina:entry:'+k);}catch{}};
let cards=[],generation=0;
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
 const title=node('div','league-card-name');title.append(node('h2','',member.leagueName),node('p','',member.role==='player'&&member.memberType==='spectator'?'Spectator':roleName(member.role)));
 top.append(symbol,title);
 const own=node('p','league-assignment',assignment?.franchiseName?assignment.franchiseName:member.memberType==='spectator'?'Non-playing membership':'No franchise assigned');
 const end=node('div','league-card-footer');end.append(node('span','','Open workspace'),node('span','','→'));
 a.append(top,own,end);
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
 $('leagueSubtitle').textContent=active.length?active.length+' active '+(active.length===1?'league':'leagues')+' · Select a workspace.':'Create or join a league to get started.';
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
  clearIntent();paint(profile);
  // This optional navigation item is only shown after independent permission verification.
  try{const access=await json('/api/pilot/admin/access');if(id===generation)$('siteAdminLink').hidden=access?.siteAdmin?.isSiteAdmin!==true;}catch{}
 }catch(e){
  if(id!==generation)return;
  if(e.status===401){location.replace('/auth-pilot.html');return;}
  feedback(e.message||'Could not load your leagues.');$('dashboardRetry').hidden=false;
 }
}
$('leagueSearch').addEventListener('input',filter);
$('dashboardRetry').addEventListener('click',()=>void start());
$('dashboardSignOut').addEventListener('click',async()=>{
 const b=$('dashboardSignOut');if(b.disabled)return;b.disabled=true;
 try{await json('/api/auth/sign-out',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});clearIntent();location.replace('/');}
 catch(e){feedback(e.message||'Unable to sign out.');b.disabled=false;}
});
void start();
})();
