(()=>{
 'use strict';
 const byId=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
 const ui=window.LaminaWorkspaceUI;
 const panel=title=>{const {panel}=ui.card(title);panel.classList.add('demo-panel');return panel;};
 const title=label=>ui.card(label).head;
 const key=x=>String(x).trim().toLowerCase();
 const equal=(a,b)=>key(a)===key(b);
 const diff=n=>n>0?'+'+n:String(n);
 const score=m=>m.result?m.result.homeScore+' : '+m.result.awayScore:'vs';
 const weekLabel=w=>/^\d+$/.test(String(w))?'Week '+w:String(w);
 const params=new URLSearchParams(location.search),embedded=params.get('embed')==='1';let sampleMode=params.get('sample')==='1';
 if(embedded)document.body.classList.add('demo-embedded');
 // Fictional competition only. Never cache or substitute withdrawn real league data.
 const sample=()=>{
  const teams=['Aurora','Solstice','Northstar','Ember'];
  const facts=(home,away,homeScore,awayScore)=>({home,away,result:homeScore==null?null:{homeScore,awayScore,winner:homeScore>awayScore?home:away}});
  const rounds=[{week:'1',matches:[facts(teams[0],teams[1],3,0),facts(teams[2],teams[3],2,0)]},{week:'2',matches:[facts(teams[0],teams[2],0,2),facts(teams[1],teams[3],2,0)]},{week:'3',matches:[facts(teams[0],teams[3]),facts(teams[1],teams[2])]}];
  const standings=teams.map(team=>({team,games:0,wins:0,losses:0,differential:0}));
  for(const r of rounds)for(const m of r.matches){if(!m.result)continue;for(const t of standings){if(t.team!==m.home&&t.team!==m.away)continue;t.games++;const win=t.team===m.result.winner;t.wins+=Number(win);t.losses+=Number(!win);t.differential+=(t.team===m.home?1:-1)*(m.result.homeScore-m.result.awayScore);}}
  standings.sort((a,b)=>b.wins-a.wins||b.differential-a.differential).forEach((t,i)=>t.rank=i+1);
  const rosterNames=[['Dragonite','Rotom-Wash','Corviknight','Mamoswine','Sylveon','Mienshao','Umbreon','Breloom'],['Hydreigon','Tinkaton','Gastrodon','Talonflame','Roserade','Weavile','Haxorus','Vaporeon'],['Garchomp','Scizor','Milotic','Chandelure','Mandibuzz','Dhelmise','Mimikyu','Raichu'],['Volcarona','Skarmory','Azumarill','Krookodile','Bronzong','Toxtricity','Crobat','Porygon2']];
  // Deliberately authored fictional battle observations. They are never associated
  // with a real franchise, replay ID, or a published league's results.
  const examples=[
   [['Dragon Dance','Extreme Speed','Earthquake','Heavy-Duty Boots'],['Volt Switch','Hydro Pump','Will-O-Wisp','Leftovers'],['Roost','Defog','U-turn','Rocky Helmet'],['Earthquake','Ice Shard','Icicle Crash','Life Orb'],['Hyper Voice','Wish','Protect','Leftovers'],['Close Combat','U-turn','Knock Off','Choice Scarf'],['Foul Play','Wish','Protect','Leftovers'],['Spore','Mach Punch','Bullet Seed','Focus Sash']],
   [['Dark Pulse','Draco Meteor','U-turn','Choice Specs'],['Gigaton Hammer','Knock Off','Stealth Rock','Leftovers'],['Earth Power','Recover','Ice Beam','Leftovers'],['Brave Bird','Roost','U-turn','Heavy-Duty Boots'],['Giga Drain','Sludge Bomb','Spikes','Black Sludge'],['Knock Off','Ice Shard','Triple Axel','Life Orb'],['Dragon Dance','Earthquake','Outrage','Lum Berry'],['Wish','Protect','Surf','Leftovers']],
   [['Earthquake','Scale Shot','Swords Dance','Loaded Dice'],['Bullet Punch','U-turn','Swords Dance','Life Orb'],['Scald','Recover','Ice Beam','Leftovers'],['Shadow Ball','Flamethrower','Energy Ball','Choice Specs'],['Foul Play','Roost','Defog','Heavy-Duty Boots'],['Power Whip','Anchor Shot','Rapid Spin','Leftovers'],['Play Rough','Shadow Sneak','Swords Dance','Life Orb'],['Thunderbolt','Volt Switch','Focus Blast','Focus Sash']],
   [['Quiver Dance','Fiery Dance','Bug Buzz','Heavy-Duty Boots'],['Spikes','Roost','Body Press','Rocky Helmet'],['Aqua Jet','Play Rough','Liquidation','Choice Band'],['Earthquake','Knock Off','Stone Edge','Choice Scarf'],['Gyro Ball','Stealth Rock','Psychic','Leftovers'],['Overdrive','Boomburst','Volt Switch','Choice Specs'],['Brave Bird','U-turn','Roost','Heavy-Duty Boots'],['Recover','Ice Beam','Thunderbolt','Eviolite']]
  ];
  const ko=[[3,2,0,2,1,1,0,1],[3,1,1,1,1,1,1,0],[4,3,1,2,0,1,1,0],[3,0,2,1,0,1,1,0]];
  const deaths=[[2,1,1,1,1,1,1,1],[2,2,1,1,1,1,1,1],[1,1,1,1,1,1,1,1],[2,2,2,2,1,1,1,1]];
  const pokemon=rosterNames.flatMap((names,i)=>names.map((name,j)=>{
   const brought=j<4?2:1,entered=brought,[m1,m2,m3,item]=examples[i][j];
   return {team:teams[i],name,brought,entered,kills:ko[i][j],deaths:deaths[i][j],damageDealt:90+ko[i][j]*77+(7-j)*17,damageTaken:deaths[i][j]*100+(j%3)*18,moves:[{name:m1,games:brought,uses:brought*2+1},{name:m2,games:1,uses:2},{name:m3,games:1,uses:1}],items:[{name:item,games:1}]};
  }));
  return {league:'Lamina Sample League',season:'Example season',groups:[{name:'League standings',teams:standings}],rounds,rosters:teams.map((team,i)=>({team,pokemon:rosterNames[i].map((name,j)=>({name,points:[18,13,12,10,8,6,5,4][j]}))})),matchCount:6,verifiedMatches:4,analytics:{replayCount:4,partial:false,pokemon}};
 };
 function render(data){
  const all=data.groups.flatMap(g=>g.teams.map(t=>({...t,group:g.name})));
  const byTeam=new Map(all.map(t=>[key(t.team),t]));
  const matches=data.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})));
  const rosterFor=team=>data.rosters.find(r=>equal(r.team,team));
  const teamSelect=byId('demoTeam'),week=byId('demoWeek'),opponentSelect=byId('demoOpponent'),statsSort=byId('demoStatSort'),search=byId('demoRosterSearch');
  let selected=all.find(t=>matches.some(m=>!m.result&&(equal(t.team,m.home)||equal(t.team,m.away))))?.team||all[0]?.team||'';
  const analysisData=data.analytics?.replayCount>0&&data.analytics.pokemon.length?data:sample();
  const fallback=analysisData!==data,analytics=analysisData.analytics,analysisTeams=analysisData.groups.flatMap(g=>g.teams),analysisByTeam=new Map(analysisTeams.map(t=>[key(t.team),t]));
  const analysisMatches=analysisData.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})));
  const statTeam=byId('demoStatTeam'),statSearch=byId('demoStatSearch'),prepOwn=byId('demoPrepOwn');
  let opponent='',view='my-team',statMon=null,prepMon=null,statsLimit=20;
  const prepSelected=()=>fallback?prepOwn.value:selected;
  const analysisRoster=team=>analysisData.rosters.find(r=>equal(r.team,team));
  const analysisOpponentOf=(m,team)=>equal(m.home,team)?m.away:m.home;
  const detailSource=fallback?'Fictional sample analytics — this league has not published battle statistics. These examples are not its results.':sampleMode?'Fictional example battle evidence.':'Published battle evidence · '+analytics.replayCount+' verified replay'+(analytics.replayCount===1?'':'s')+(analytics.partial?' · partial coverage':'');
  byId('demoStatsSource').textContent=detailSource;
  byId('demoPrepSource').textContent=detailSource;
  byId('demoPrepSampleTeamField').hidden=!fallback;
  statTeam.append(new Option('All franchises',''),...analysisTeams.map(t=>new Option(t.team,t.team)));
  prepOwn.replaceChildren(...analysisTeams.map(t=>new Option(t.team,t.team)));prepOwn.value=analysisTeams.find(t=>t.team==='Aurora')?.team||analysisTeams[0]?.team||'';
  const opponentOf=m=>equal(m.home,selected)?m.away:m.home;
  const teamMatches=()=>matches.filter(m=>equal(m.home,selected)||equal(m.away,selected));
  const nextMatch=()=>teamMatches().find(m=>!m.result);
  const results=()=>teamMatches().filter(m=>m.result).slice().reverse();
  const metric=(label,value)=>{const n=ui.metric(label,value);n.classList.add('demo-metric');return n;};
  const action=(label,fn,cls='demo-text-button')=>{const b=node('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;};
  function setView(name){
   view=name;for(const b of document.querySelectorAll('.demo-nav button')){const current=b.dataset.view===name;b.setAttribute('aria-pressed',String(current));if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
   for(const section of document.querySelectorAll('.demo-view'))section.hidden=section.id!==name;
  }
  function setTeam(team,goToTeam=false){
   const found=byTeam.get(key(team));if(!found)return;
   selected=found.team;teamSelect.value=selected;syncOpponent();renderTeam();renderStandings();renderWeek();renderPrep();
   if(goToTeam)setView('my-team');
  }
  function syncOpponent(){
   const own=prepSelected(),options=analysisTeams.filter(t=>!equal(t.team,own));opponentSelect.replaceChildren(...options.map(t=>new Option(t.team,t.team)));
   const next=analysisMatches.find(m=>!m.result&&(equal(m.home,own)||equal(m.away,own))),nextOpponent=next?analysisOpponentOf(next,own):'';
   opponent=options.find(t=>equal(t.team,nextOpponent))?.team||options[0]?.team||'';prepMon=null;
   opponentSelect.disabled=!opponent;opponentSelect.value=opponent;
  }
  function rosterContent(container,team,heading){
   const roster=rosterFor(team);container.replaceChildren(title(heading||team));
   if(!roster||!roster.pokemon.length){container.append(node('p','No roster was published for this franchise.','demo-empty'));return;}
   const meta=node('p',roster.pokemon.length+' Pokémon','demo-roster-count');
   if(roster.pokemon.every(mon=>mon.points!==null))meta.textContent+=' · '+Math.round(roster.pokemon.reduce((sum,mon)=>sum+mon.points,0)*100)/100+' points';
   const grid=ui.rosterGrid(roster.pokemon,ui.publicSprite);
   container.append(meta,grid);
  }
  function matchLine(m){
   const row=node('div',undefined,'demo-match-line');
   row.append(node('span',m.home),node('strong',score(m)),node('span',m.away));return row;
  }
  function renderTeam(){
   const t=byTeam.get(key(selected)),next=nextMatch();
   byId('demoTeamHeading').textContent=selected||'My Team';
   byId('demoMetrics').replaceChildren(metric('Record',t?t.wins+'–'+t.losses:'—'),metric('Standing',t?'#'+t.rank:'—'),metric('Differential',t?diff(t.differential):'—'));
   const nextBox=byId('demoNextMatch');nextBox.replaceChildren(title('Next matchup'));
   if(next){nextBox.append(node('p',weekLabel(next.week),'demo-muted'),matchLine(next));const target=byTeam.get(key(opponentOf(next)));if(target)nextBox.append(action(fallback?'Try scouting →':'Scout opponent →',()=>{if(!fallback){opponent=target.team;opponentSelect.value=opponent;prepMon=null;}renderPrep();setView('prep');}));}
   else nextBox.append(node('p','No upcoming unverified matchup in this snapshot.','demo-empty'));
   const latest=byId('demoRecentResults');latest.replaceChildren(title('Recent results'));
   const recent=results().slice(0,3);
   if(!recent.length)latest.append(node('p','No verified matches yet.','demo-empty'));
   for(const m of recent){const row=node('div',undefined,'demo-recent');const won=equal(m.result.winner,selected);row.append(node('span',won?'W':'L',won?'result-win':'result-loss'),node('span',opponentOf(m)),node('strong',equal(m.home,selected)?score(m):m.result.awayScore+' : '+m.result.homeScore));latest.append(row);}
   rosterContent(byId('demoOwnRoster'),selected,'My roster');
   byId('demoGoPrep').disabled=!opponent;if(fallback)byId('demoGoPrep').textContent='Try example prep →';
  }
  function renderStandings(){
   const standings=byId('demoStandings');standings.replaceChildren();
   for(const group of data.groups){
    const p=panel(group.name),table=node('table',undefined,'demo-table'),head=node('thead'),body=node('tbody'),row=node('tr');
    for(const h of ['#','Franchise','P','W','L','Diff']){const th=node('th',h);th.scope='col';row.append(th);}head.append(row);
    for(const t of group.teams){const tr=node('tr');if(equal(t.team,selected))tr.className='demo-selected-row';tr.append(node('td',t.rank));const name=node('td');name.append(action(t.team,()=>setTeam(t.team,true)));tr.append(name);for(const v of [t.games,t.wins,t.losses,diff(t.differential)])tr.append(node('td',v));body.append(tr);}
    table.append(head,body);p.append(table);standings.append(p);
   }
  }
  function renderWeek(){
   const fixtures=byId('demoFixtures');fixtures.replaceChildren();const round=data.rounds[Number(week.value)];if(!round)return;
   for(const m of round.matches){
    const row=node('article',undefined,'demo-fixture');if(equal(m.home,selected)||equal(m.away,selected))row.classList.add('demo-selected-fixture');
    const home=byTeam.has(key(m.home))?action(m.home,()=>setTeam(m.home,true)):node('span',m.home);
    const away=byTeam.has(key(m.away))?action(m.away,()=>setTeam(m.away,true)):node('span',m.away);
    if(m.result&&equal(m.result.winner,m.home))home.style.fontWeight='700';if(m.result&&equal(m.result.winner,m.away))away.style.fontWeight='700';
    const center=node('span',score(m),'demo-score');center.setAttribute('aria-label',m.result?'Verified score '+score(m):'No verified result');
    row.append(home,center,away);fixtures.append(row);
   }
   if(!round.matches.length)fixtures.append(node('p','No scheduled matches.'));
  }
  function renderRosters(){
   const rosters=byId('demoRosters'),q=key(search.value);rosters.replaceChildren();
   const relevant=data.rosters.filter(r=>!q||key(r.team).includes(q)||r.pokemon.some(p=>key(p.name).includes(q)));
   for(const r of relevant){const p=panel(r.team);rosterContent(p,r.team);p.append(action('View team →',()=>setTeam(r.team,true)));rosters.append(p);}
   if(!relevant.length)rosters.append(node('p',q?'No matching teams or Pokémon.':'No participating rosters were published.','demo-empty'));
  }
  const value=n=>n==null?'—':String(Math.round(n*10)/10);
  const monKey=p=>key(p.team)+'|'+key(p.name);
  function monCell(p,onClick){
   const cell=node('td'),inner=node('div',undefined,'demo-analytics-mon'),label=node('div');
   inner.append(ui.publicSprite(p),label);label.append(action(p.name,onClick),node('small',p.team,'demo-muted'));cell.append(inner);return cell;
  }
  function analyticsTable(columns,rows,selectedKey,onClick){
   const table=node('table',undefined,'demo-table demo-pokemon-table'),head=node('thead'),body=node('tbody'),header=node('tr');
   for(const h of ['Pokémon',...columns.map(c=>c[0])]){const th=node('th',h);th.scope='col';header.append(th);}head.append(header);
   for(const p of rows){const row=node('tr');if(monKey(p)===selectedKey)row.className='demo-selected-row';
    row.append(monCell(p,()=>onClick(monKey(p))));
    for(const [,field] of columns)row.append(node('td',typeof field==='function'?field(p):value(p[field])));body.append(row);
   }
   table.append(head,body);const wrap=node('div',undefined,'demo-table-scroll');wrap.append(table);return wrap;
  }
  function detail(container,p,scouting=false){
   container.replaceChildren();
   if(!p){container.append(title('Battle evidence'),node('p','Select a Pokémon to inspect what has been observed.','demo-empty'));return;}
   const top=node('div',undefined,'demo-profile-title'),label=node('div');top.append(ui.publicSprite(p),label);label.append(node('h3',p.name),node('p',p.team,'demo-muted'));container.append(top);
   const roster=analysisRoster(p.team),current=roster?.pokemon.some(mon=>equal(mon.name,p.name));
   if(scouting)container.append(node('p',current?'On the published roster':'Observed earlier this season · not on the published roster','demo-muted'));
   if(p.brought==null){container.append(node('p','No published battle observations for this Pokémon.','demo-empty'));return;}
   const summary=node('div',undefined,'demo-profile-metrics');
   for(const [label,n] of [['Brought',p.brought],['Entered',p.entered],['KOs',p.kills],['Deaths',p.deaths]])summary.append(metric(label,value(n)));
   container.append(summary);
   const moves=node('section',undefined,'demo-evidence-section');moves.append(node('h4','Observed moves'));
   if(!p.moves.length)moves.append(node('p','No moves revealed in the available evidence.','demo-empty'));
   for(const m of p.moves){const line=node('div',undefined,'demo-evidence-line'),bar=node('span',undefined,'demo-evidence-bar'),fill=node('span');fill.style.width=Math.min(100,100*m.games/Math.max(1,p.entered))+'%';bar.append(fill);
    line.append(node('strong',m.name),node('small',m.games+' game'+(m.games===1?'':'s')+' · '+m.uses+' uses'),bar);moves.append(line);}
   const items=node('section',undefined,'demo-evidence-section');items.append(node('h4','Revealed items'));
   if(!p.items.length)items.append(node('p','No item confirmed in the available evidence.','demo-empty'));
   for(const i of p.items){const row=node('div',undefined,'demo-evidence-item');row.append(node('span',i.name),node('strong',i.games+' game'+(i.games===1?'':'s')));items.append(row);}
   container.append(moves,items);
  }
  function revealDetail(id){if(window.matchMedia?.('(max-width:820px)')?.matches)byId(id).scrollIntoView?.({block:'nearest',behavior:'auto'});}
  function renderStats(){
   const container=byId('demoStats'),search=key(statSearch.value),sort=statsSort.value;
   const rows=analytics.pokemon.filter(p=>(!statTeam.value||equal(p.team,statTeam.value))&&(!search||key(p.name).includes(search))).sort((a,b)=>(b[sort]??0)-(a[sort]??0)||b.kills-a.kills||a.name.localeCompare(b.name));
   if(!rows.some(p=>monKey(p)===statMon))statMon=rows[0]?monKey(rows[0]):null;
   byId('demoStatsMetrics').replaceChildren(metric(fallback||sampleMode?'Example replays':'Verified replays',analytics.replayCount),metric('Pokémon records',rows.length),metric('Total KOs',rows.reduce((sum,p)=>sum+p.kills,0)));
   container.replaceChildren(title('Performance leaderboard'));
   if(rows.length)container.append(analyticsTable([['Brought','brought'],['KOs','kills'],['Deaths','deaths'],['Damage','damageDealt']],rows.slice(0,statsLimit),statMon,k=>{statMon=k;renderStats();revealDetail('demoStatDetail');}));
   else container.append(node('p','No matching Pokémon.','demo-empty'));
   if(rows.length>statsLimit)container.append(action('Show more Pokémon ('+statsLimit+' of '+rows.length+')',()=>{statsLimit+=20;renderStats();}));
   detail(byId('demoStatDetail'),rows.find(p=>monKey(p)===statMon));
  }
  function renderPrep(){
   const box=byId('demoPrepMatch'),rosters=byId('demoPrepRosters'),own=prepSelected();box.replaceChildren(title('Matchup overview'));rosters.replaceChildren(title('Opponent usage'));
   if(!opponent){box.append(node('p','No other participating franchise is available.','demo-empty'));detail(byId('demoPrepDetail'),null,true);return;}
   const t=analysisByTeam.get(key(own)),o=analysisByTeam.get(key(opponent));if(!t||!o)return;
   const scheduled=analysisMatches.find(m=>!m.result&&[m.home,m.away].some(n=>equal(n,own))&&[m.home,m.away].some(n=>equal(n,opponent)));
   const prior=analysisMatches.filter(m=>m.result&&[m.home,m.away].some(n=>equal(n,own))&&[m.home,m.away].some(n=>equal(n,opponent))).slice().reverse();
   box.append(node('p',scheduled?'Upcoming · '+weekLabel(scheduled.week):prior.length?'Previous verified matchup · '+weekLabel(prior[0].week):'Season scouting','demo-muted'));
   const duel=node('div',undefined,'demo-prep-duel');
   for(const team of [t,o]){const side=node('div',undefined,'demo-prep-team');side.append(node('strong',team.team),node('span',team.wins+'–'+team.losses));duel.append(side);}box.append(duel);
   if(!scheduled&&prior.length)box.append(matchLine(prior[0]));
   const observed=analytics.pokemon.filter(p=>equal(p.team,opponent)),roster=analysisRoster(opponent);
   const rows=[...observed,...(roster?.pokemon||[]).filter(m=>!observed.some(p=>equal(p.name,m.name))).map(m=>({team:opponent,name:m.name,brought:null,entered:null,moves:[],items:[]}))].sort((a,b)=>(b.brought??-1)-(a.brought??-1)||(b.entered??-1)-(a.entered??-1));
   if(!rows.some(p=>monKey(p)===prepMon))prepMon=rows[0]?monKey(rows[0]):null;
   rosters.append(node('p','Select a Pokémon to inspect recorded moves and revealed items.','demo-muted'));
   if(rows.length)rosters.append(analyticsTable([['Brought','brought'],['Entered','entered'],['Most observed move',p=>p.moves[0]?.name||'—']],rows,prepMon,k=>{prepMon=k;renderPrep();revealDetail('demoPrepDetail');}));
   else rosters.append(node('p','No available roster or battle evidence.','demo-empty'));
   detail(byId('demoPrepDetail'),rows.find(p=>monKey(p)===prepMon),true);
  }
  byId('leagueName').textContent=data.league;
  byId('seasonName').textContent=data.season;
  document.title=data.league+' | Lamina demo';
  if(sampleMode){byId('demoKind').textContent='Sample league';byId('demoNotice').textContent='Illustrative teams and results. Explore as a coach without an account; this sample does not contain actual league data.';}
  for(const t of all)teamSelect.append(new Option(t.team,t.team));
  teamSelect.value=selected;teamSelect.addEventListener('change',()=>setTeam(teamSelect.value));
  document.querySelectorAll('.demo-nav button').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
  byId('demoGoPrep').addEventListener('click',()=>setView('prep'));
  data.rounds.forEach((r,i)=>week.append(new Option(r.week,i)));
  const current=data.rounds.findIndex(r=>r.matches.some(m=>!m.result));week.value=String(current<0?data.rounds.length-1:current);
  week.addEventListener('change',renderWeek);search.addEventListener('input',renderRosters);statsSort.addEventListener('change',()=>{statsLimit=20;statMon=null;renderStats();});
  statTeam.addEventListener('change',()=>{statsLimit=20;statMon=null;renderStats();});statSearch.addEventListener('input',()=>{statsLimit=20;statMon=null;renderStats();});prepOwn.addEventListener('change',()=>{syncOpponent();renderPrep();});
  opponentSelect.addEventListener('change',()=>{opponent=opponentSelect.value;prepMon=null;renderPrep();});
  syncOpponent();renderTeam();renderStandings();renderWeek();renderRosters();renderStats();renderPrep();
  byId('demoPublished').textContent=sampleMode?'Fictional sample league · read-only demonstration.':'Published '+new Date(data.publishedAt).toLocaleString()+'. This is a snapshot, not a live feed.';
  byId('demoStatus').hidden=true;byId('demoContent').hidden=false;setView(view);
 }
 async function load(){
  try{if(sampleMode){render(sample());return;}const response=await fetch('/api/public/demo',{credentials:'omit',cache:'no-store'});if(response.status===404){if(embedded){sampleMode=true;render(sample());return;}byId('demoStatus').textContent='No league demo is currently published.';byId('demoSampleFallback').hidden=false;return;}if(!response.ok)throw Error('Unavailable');render(await response.json());}
  catch{if(embedded&&!sampleMode){sampleMode=true;try{render(sample());return;}catch{}}byId('demoStatus').textContent='The public demo is temporarily unavailable. Please try again later.';byId('demoSampleFallback').hidden=sampleMode;}
 }
 void load();
})();
