/* Site admin navigation only. Existing privileged endpoints remain authoritative. */
(function(global){
'use strict';
const groups=[
 {label:'League support',items:[['leagues','Leagues','Find, inspect, join and manage leagues'],['overview','Overview','Platform totals and tool directory'],['live-activity','Live activity','Online members and general activity'],['user-analytics','User analytics','Usage trends and general page activity']]},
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
 const home=node('button','sah-home','Leagues');home.type='button';home.addEventListener('click',()=>select('leagues'));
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
 return {nav,sync(key){picker.value=key;home.setAttribute('aria-pressed',String(key==='leagues'));for(const b of nav.querySelectorAll('button[data-section]'))b.setAttribute('aria-pressed',String(b.dataset.section===key));}};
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
function leagueSupport(root,{valid=()=>root.isConnected,onOpen,onChanged=()=>false}={}){
 const endpoint='/api/pilot/admin/league-directory',shell=node('div','sah-league-workspace'),listPanel=node('section','panel sah-league-list'),detailPanel=node('section','panel sah-league-detail');
 const filters=node('div','sah-league-filters'),search=node('input');search.type='search';search.placeholder='Search leagues';search.setAttribute('aria-label','Search leagues');
 const filter=node('select');filter.setAttribute('aria-label','Filter leagues');for(const [value,label] of [['all','All leagues'],['active','Active'],['removed','Removed / inactive']]){const o=node('option','',label);o.value=value;filter.append(o);}
 filters.append(search,filter);
 const status=node('p','small muted','Loading leagues…');status.setAttribute('role','status');
 const list=node('div','sah-league-rows'),pager=node('div','toolbar sah-league-pager');
 listPanel.append(node('h3','','League directory'),filters,status,list,pager);detailPanel.append(node('h3','','League support'),node('p','muted small','Select a league to inspect its setup, membership and competition data.'));
 shell.append(listPanel,detailPanel);root.append(shell);
 let page=0,selected='',listId=0,detailId=0,timer,busy=false,current=null;
 const active=()=>valid()&&root.isConnected;
 const button=(label,action,cls='small-button')=>{const b=node('button',cls,label);b.type='button';b.addEventListener('click',action);return b;};
 const call=async(path,p)=>{const r=await fetch(endpoint+path,{credentials:'same-origin',cache:'no-store',...(p?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p)}:{})});const x=await r.json();if(!r.ok)throw Error(x.error||'League support unavailable');return x;};
 const fact=(label,value)=>{const item=node('div','sah-league-fact');item.append(node('span','muted small',label),node('strong','',String(value??'—')));return item;};
 const words=v=>String(v||'Unknown').replaceAll('_',' ').replace('lamina removed ','Removed · ');
 function selectRows(){for(const b of list.querySelectorAll('button[data-league]'))b.setAttribute('aria-pressed',String(b.dataset.league===selected));}
 async function loadList(){
  const gen=++listId;status.textContent='Loading leagues…';
  try{
   const q=new URLSearchParams({q:search.value,status:filter.value,page:String(page)}),x=await call('?'+q);
   if(!active()||gen!==listId)return;
   list.replaceChildren();pager.replaceChildren();status.textContent=x.total+' league'+(x.total===1?'':'s');
   for(const l of x.leagues||[]){const b=button('',()=>void open(l.leagueId),'sah-league-row');b.dataset.league=l.leagueId;
    const copy=node('div');copy.append(node('strong','',l.leagueName),node('small','muted',l.status==='active'?(l.activeSeason||'No active season')+' · '+l.members+' members':words(l.status)));
    const state=node('span','sah-league-state',l.isMember?'Joined':l.restorable?'Removed':l.status==='active'?'Active':words(l.status));b.append(copy,state);list.append(b);}
   if(!(x.leagues||[]).length)list.append(node('p','muted small','No matching leagues.'));
   selectRows();
   if(page>0)pager.append(button('Previous',()=>{page--;void loadList();}));if((page+1)*x.pageSize<x.total)pager.append(button('Next',()=>{page++;void loadList();}));
  }catch(e){if(active()&&gen===listId)status.textContent=e.message;}
 }
 function expandable(title,items,render){const d=node('details','sah-support-section');d.append(node('summary','',title));if(!items.length)d.append(node('p','muted small','No records.'));else for(const item of items)d.append(render(item));return d;}
 async function mutate(action,l,confirmation,output,control){
  if(busy||!active()||selected!==l.leagueId)return;
  busy=true;control.disabled=true;output.textContent='Saving…';
  try{
   const x=await call('/'+encodeURIComponent(l.leagueId),{action,confirm:true,confirmation,expectedUpdatedAt:l.updatedAt});
   if(!active())return;
   if(action==='join'){if(!x.joined)throw Error('Membership not confirmed');onOpen?.(l.leagueId,x.myRole||l.myRole||'admin');return;}
   if(!x.saved)throw Error('Change not confirmed');
   if(onChanged(l.leagueId,action)===true)return;
   await loadList();await open(l.leagueId);
  }catch(e){if(active()&&selected===l.leagueId)output.textContent=e.message;}
  finally{busy=false;if(control.isConnected)control.disabled=false;}
 }
 function paint(data){
  const l=data.league;current=l;
  detailPanel.replaceChildren();
  const head=node('div','sah-league-heading');const name=node('div');name.append(node('h2','',l.leagueName),node('p','muted small',words(l.status)+' · Owner: '+(l.owner||'Not assigned')));head.append(name);
  const actions=node('div','toolbar');
  const output=node('p','small muted');output.setAttribute('role','status');
  if(l.status==='active'){
   if(l.isMember)actions.append(button('Open league',()=>onOpen?.(l.leagueId,l.myRole),'primary-action'));
   else actions.append(button('Join as support admin',e=>{if(window.confirm('Join '+l.leagueName+' as a non-playing league administrator? This creates a real admin membership, not a coach assignment.'))void mutate('join',l,'',output,e.currentTarget);},'primary-action'));
  }
  head.append(actions);detailPanel.append(head,output);
  const summary=node('div','sah-league-summary');
  for(const [label,value] of [['Active members',l.members],['Pending requests',l.pending],['Franchises',data.totals.franchises],['Replays',data.totals.replays],['Seasons',l.seasons],['Active season',l.activeSeason||'None']])summary.append(fact(label,value));
  detailPanel.append(summary);
  const health=node('div','sah-support-health');const rosters=data.sections?.rosters,fixtures=data.sections?.season;
  if(l.status==='active'){health.append(node('h3','','Competition health'));health.append(fact('Rosters',rosters?words(rosters.status):'No active season'),fact('Fixtures',fixtures?words(fixtures.status):'No active season'),fact('Pending franchise claims',data.totals.pendingClaims));detailPanel.append(health);}
  detailPanel.append(expandable('Seasons · '+data.seasons.length,data.seasons,s=>{const row=node('div','sah-support-row');const copy=node('div');copy.append(node('strong','',s.name),node('small','muted',words(s.status)));row.append(copy,node('span','muted small',s.replayCount+' replays'));return row;}));
  detailPanel.append(expandable('Members · '+data.members.length+(data.membersLimited?'+':''),data.members,m=>{const row=node('div','sah-support-row'),copy=node('div');copy.append(node('strong','',m.username),node('small','muted',words(m.role)+' · '+words(m.membershipStatus)+(m.franchise?' · '+m.franchise:'')));row.append(copy);return row;}));
  if(rosters?.teams)detailPanel.append(expandable('Published rosters · '+rosters.teams.length,rosters.teams,t=>{const row=node('div','sah-support-row sah-support-roster'),copy=node('div');copy.append(node('strong','',t.team),node('small','muted',t.pokemon.map(m=>m.name+(m.points==null?'':' ('+m.points+')')).join(' · ')||'No Pokémon'));row.append(copy);return row;}));
  if(fixtures?.rounds)detailPanel.append(expandable('Fixtures · '+fixtures.rounds.length+' rounds',fixtures.rounds,r=>{const row=node('div','sah-support-row sah-support-roster'),copy=node('div');copy.append(node('strong','',/^\d+$/.test(String(r.week))?'Week '+r.week:r.week));for(const m of r.matches)copy.append(node('small','muted',m.home+' vs '+m.away));row.append(copy);return row;}));
  if(l.status==='active'||l.restorable){
   const danger=node('section','sah-league-danger'),action=l.restorable?'restore':'delete';danger.append(node('h3','',l.restorable?'Restore league':'Remove league'),node('p','muted small',l.restorable?'Restore the original active/pending memberships and seasons. A withdrawn public demo stays unpublished.':'Remove this league from normal access and stop active seasons. All records are retained for recovery; the public demo is withdrawn.'));
   const form=node('form','sah-confirm-form');form.hidden=true;
   const label=node('label','','Type the exact league name to confirm');const input=node('input');input.autocomplete='off';input.placeholder=l.leagueName;input.setAttribute('aria-label','Confirm league name');label.append(input);
   const submit=node('button',l.restorable?'primary-action':'small-button sah-danger-action',l.restorable?'Restore league':'Delete league');submit.type='submit';submit.disabled=true;
   input.addEventListener('input',()=>{submit.disabled=input.value!==l.leagueName;});form.addEventListener('submit',e=>{e.preventDefault();if(input.value===l.leagueName)void mutate(action,l,input.value,output,submit);});
   form.append(label,submit,button('Cancel',()=>{form.hidden=true;input.value='';submit.disabled=true;}));
   danger.append(button(l.restorable?'Restore…':'Delete league…',()=>{form.hidden=false;input.focus();},l.restorable?'small-button':'small-button sah-danger-action'),form);detailPanel.append(danger);
  }
 }
 async function open(id){
  selected=id;selectRows();const gen=++detailId;detailPanel.replaceChildren(node('p','muted small','Loading league…'));
  try{const data=await call('/'+encodeURIComponent(id));if(active()&&gen===detailId&&data.league?.leagueId===id)paint(data);}catch(e){if(active()&&gen===detailId)detailPanel.replaceChildren(node('p','muted small',e.message));}
 }
 search.addEventListener('input',()=>{clearTimeout(timer);page=0;timer=setTimeout(()=>void loadList(),250);});
 filter.addEventListener('change',()=>{page=0;void loadList();});
 let mountAttempts=0;
 function start(){if(root.isConnected){if(valid())void loadList();}else if(mountAttempts++<100)setTimeout(start,50);}
 start();
}
global.LaminaAdminHub={groups,items,navigation,directory,leagueSupport};
})(globalThis);
