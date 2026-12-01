/* CP4.200, unified read-first staging client. Text-only DOM building, no Supabase. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const routes={'/rosters.html':'rosters','/free-agency.html':'free-agency','/season.html':'season','/stats.html':'stats','/replays.html':'replays'};
const names={'rosters':'Rosters','free-agency':'Free Agency',season:'Season',stats:'Statistics',replays:'Replays'};
const section=routes[location.pathname]||'rosters';
const params=new URLSearchParams(location.search);
const requestedLeague=params.get('league')||'';
let leagues=[],state=null;
const checks=['rosters','free-agency','season','stats','replays'];
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(cls)el.className=cls;return el;};
const message=text=>{$('feedback').textContent=text;};
const originPage=section==='replays'?'/season.html':'/'+(section==='free-agency'?'free-agency':section)+'.html';
$('pageTitle').textContent=names[section];
$('description').textContent={rosters:'Explore published franchise rosters, without changing league ownership.',
  'free-agency':'Discover available Pokémon, league point costs, and published roster ownership.',
  season:'Follow the current season and published matchups.',stats:'Explore verified league totals. Replay-derived performance analytics are still being migrated.',
  replays:'Browse the current season replay index. Parser-derived statistics and replay details are not yet ported.'}[section];
const clean=()=>{$('results').replaceChildren();$('summary').replaceChildren();$('summary').hidden=true;$('filters').hidden=true;state=null;};
async function api(path){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}});let data={};try{data=await r.json();}catch{}if(!r.ok){const err=new Error(data.error||`Request failed (${r.status})`);err.status=r.status;throw err;}return data;}
function sectionLink(which,id){const path=which==='free-agency'?'/free-agency.html':'/'+which+'.html';return path+'?league='+encodeURIComponent(id)+'&lamina_d1_preview=1';}
function makeTabs(id){$('sectionNav').replaceChildren();for(const [which,label] of Object.entries(names)){const a=node('a',label,which===section?'current':'');a.href=sectionLink(which,id);$('sectionNav').append(a);}const mine=node('a','My Team');mine.href='/league.html?league='+encodeURIComponent(id)+'&lamina_d1_preview=1';$('sectionNav').append(mine);}
function metrics(list){$('summary').replaceChildren();for(const [label,value] of list){const item=node('div',undefined,'metric');item.append(node('strong',value),node('span',label));$('summary').append(item);}$('summary').hidden=false;}
function panel(title,description){const wrap=node('section',undefined,'panel');wrap.append(node('h2',title));if(description)wrap.append(node('p',description,'hint'));$('results').append(wrap);return wrap;}
function monCard(mon,owner=false){const item=node('div',undefined,'mon');const left=node('div');left.append(node('strong',mon.name));if(owner && mon.owner)left.append(node('div','Rostered by '+mon.owner,'hint'));const right=node('div');const points=node('div',mon.points==null?'Points not set':mon.points+' pts');points.style.textAlign='right';right.append(points);if(owner){right.append(node('span',mon.availability,`pill ${mon.availability}`));}item.append(left,right);return item;}
function renderRosters(data){if(data.status!=='published'){panel('Rosters unavailable','No published rosters are stored in this staging snapshot.');return;}
  const teams=data.teams||[];metrics([['Published rosters',teams.length],['Rostered Pokémon',teams.reduce((a,t)=>a+t.pokemonCount,0)]]);
  if(!teams.length){panel('No participating rosters','No published rosters are linked to participating coaches in the current season. Sitting-out and unassigned franchises remain hidden.');return;}
  for(const t of teams){const details=node('details',undefined,'panel roster-card');details.append(node('summary',t.franchiseName));const p=t.franchise?.participation;
    details.append(node('p',`${t.pokemonCount} Pokémon · ${t.knownPoints} known points${p==='sitting_out'?' · Coach sitting out':p==='participating'?' · Participating':''}`,'hint'));
    const grid=node('div',undefined,'grid');for(const mon of t.pokemon)grid.append(monCard(mon));if(!t.pokemon.length)grid.append(node('p','No Pokémon recorded.','hint'));details.append(grid);$('results').append(details);}
  if(data.excludedCount)panel('Season participation',`${data.excludedCount} published roster entries are excluded because the franchise is sitting out or its active participation could not be verified.`);
}
function renderAgency(data){metrics([['Total pool',data.pokemon?.length||0],['Available',data.available||0],['Taken',data.taken||0],['Unverified',data.unknown||0]]);
  if(data.status!=='published')panel('Availability not verified','The published roster source is missing. Pokémon will not be labelled as available until ownership can be confirmed.');
  $('filters').hidden=false;renderAgencyResults();}
function renderAgencyResults(){if(section!=='free-agency'||!state)return;const q=$('search').value.trim().toLowerCase(),availability=$('availability').value,sort=$('sort').value,min=$('minPoints').value,max=$('maxPoints').value,hideMegas=$('hideMegas').checked;
  let list=(state.pokemon||[]).filter(mon=>(!q||mon.name.toLowerCase().includes(q)||String(mon.owner||'').toLowerCase().includes(q)) && (availability==='all'||mon.availability===availability) && (!hideMegas||!mon.isMega) && (min===''||mon.points!==null&&mon.points>=Number(min)) && (max===''||mon.points!==null&&mon.points<=Number(max)));
  list.sort((a,b)=>sort==='points-high'?(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name):sort==='points-low'?(a.points??9999)-(b.points??9999)||a.name.localeCompare(b.name):a.name.localeCompare(b.name));
  $('results').replaceChildren();const container=panel(`${list.length} Pokémon shown`,'Search and filters operate locally. Availability comes from the published roster snapshot.');const grid=node('div',undefined,'grid');for(const mon of list)grid.append(monCard(mon,true));if(!list.length)grid.append(node('p','No Pokémon match these filters.','hint'));container.append(grid);
}
function renderSeason(data){if(data.fixtureStatus==='no_active_season'){panel('No active season','This league has no active season in staging.');return;}
  if(data.fixtureStatus!=='published'){panel(data.season?.name||'Season','No published fixtures in this snapshot.');return;}
  metrics([['Rounds',data.rounds.length],['Matches',data.matchCount]]);
  for(const round of data.rounds){const card=panel(/^week\b/i.test(round.week)?round.week:'Week '+round.week);for(const match of round.matches){const line=node('div',undefined,'row match');line.append(node('span',match.home),node('span','vs'),node('span',match.away));card.append(line);}}
}
function renderStats(data){const m=data.metrics||{};metrics([['Published rosters',m.publishedRosters??0],['Rostered Pokémon',m.rosteredPokemon??0],['Recorded draft picks',m.draftPicks??0],['Free Agency pool',m.freeAgencyPool??0],['Available Pokémon',m.availablePokemon??0]]);
  panel('Performance statistics not yet migrated','This is a verified league overview, not the full Stats page. Damage, K/D, MVP, usage, win rates and replay-derived leaderboards still require the parser and statistics migration.');}
function renderReplays(data){metrics([['Indexed replay IDs (up to 402)',data.reportedCount||0],['Displayed entries',(data.replays||[]).length]]);
  const card=panel('Current season replay index','Metadata only. Replay content and parser-derived performance analytics are not exposed by this staging API.');
  for(const replay of data.replays||[]){const line=node('div',undefined,'row');line.append(node('span',replay.replayId),node('small',replay.createdAt||'Date unavailable'));card.append(line);}
  if(!data.replays?.length)card.append(node('p','No current-season replays are indexed in this staging database.','hint'));
  if(data.partial)card.append(node('p','This is a capped preview, not a complete replay index.','hint'));
}
const render={rosters:renderRosters,'free-agency':renderAgency,season:renderSeason,stats:renderStats,replays:renderReplays};
async function load(){clean();const id=$('leagueSelector').value;if(!leagues.some(x=>x.leagueId===id)){message('Select an authorised league.');return;}
  $('refresh').disabled=true;message('Loading from Cloudflare D1...');
  try{const data=await api('/api/pilot/read/'+section+'/'+encodeURIComponent(id));if(!data.readOnly||data.league?.leagueId!==id||data.section!==section)throw new Error('Unexpected league response');state=data;makeTabs(id);$('originalLink').href=originPage+'?league='+encodeURIComponent(id);render[section](data);message(`Loaded ${names[section]} from Cloudflare D1. No data was changed.`);}
  catch(e){clean();message(e.status===401?'Your session has ended. Sign in again.':e.message||'Could not load league data.');}
  finally{$('refresh').disabled=false;}
}
async function runSmoke(){
  const leagueId=$('leagueSelector').value;
  if(!leagues.some(l=>l.leagueId===leagueId))return;
  const target=$('smokeFeedback');target.hidden=false;target.textContent='Checking all five protected league reads...';$('smoke').disabled=true;
  let passed=0;const failures=[];
  // One click runs the entire read suite against the live staging account.
  try{
    const checksResult=await Promise.allSettled(checks.map(async name=>{
      const value=await api('/api/pilot/read/'+name+'/'+encodeURIComponent(leagueId));
      if(value.readOnly!==true||value.league?.leagueId!==leagueId||value.section!==name)
        throw new Error('Unexpected scope or permissions result');
      return name;
    }));
    for(let i=0;i<checksResult.length;i++){
      if(checksResult[i].status==='fulfilled')passed++;
      else failures.push(names[checks[i]]+': '+String(checksResult[i].reason?.message||'Failed'));
    }
    target.textContent=passed+'/5 read endpoints passed'+(failures.length?'. '+failures.join(' | '):'. All five are returning scoped, read-only data.');
  } finally{$('smoke').disabled=false;}
}
async function start(){clean();try{const profile=await api('/api/pilot/me');leagues=(profile.memberships||[]).filter(x=>x.membershipStatus==='active');$('leagueSelector').replaceChildren();for(const l of leagues){const o=node('option',l.leagueName);o.value=l.leagueId;$('leagueSelector').append(o);}if(!leagues.length){message('No active league memberships.');return;}
  $('leagueSelector').value=leagues.some(l=>l.leagueId===requestedLeague)?requestedLeague:leagues[0].leagueId;
  $('leagueSelector').addEventListener('change',()=>{const p=new URLSearchParams(location.search);p.set('league',$('leagueSelector').value);history.replaceState(null,'',location.pathname+'?'+p.toString());load();});
  $('refresh').addEventListener('click',load);
  $('smoke').addEventListener('click',runSmoke);
  for(const id of ['search','availability','sort','minPoints','maxPoints','hideMegas']) $(id).addEventListener('input',renderAgencyResults);
  await load();
}catch(e){clean();message(e.status===401?'Sign in to the Lamina pilot first.':e.message||'Could not retrieve memberships.');}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden && leagues.length) load();});
start();
})();
