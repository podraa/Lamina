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
 const rate=t=>t.games?t.wins/t.games:0;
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
  const rosterNames=[['Dragonite','Rotom-Wash','Corviknight','Mamoswine','Sylveon','Mienshao'],['Hydreigon','Tinkaton','Gastrodon','Talonflame','Roserade','Weavile'],['Garchomp','Scizor','Milotic','Chandelure','Mandibuzz','Dhelmise'],['Volcarona','Skarmory','Azumarill','Krookodile','Bronzong','Toxtricity']];
  return {league:'Lamina Sample League',season:'Example season',groups:[{name:'League standings',teams:standings}],rounds,rosters:teams.map((team,i)=>({team,pokemon:rosterNames[i].map((name,j)=>({name,points:[18,13,12,10,8,6][j]}))})),matchCount:6,verifiedMatches:4};
 };
 function render(data){
  const all=data.groups.flatMap(g=>g.teams.map(t=>({...t,group:g.name})));
  const byTeam=new Map(all.map(t=>[key(t.team),t]));
  const matches=data.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})));
  const rosterFor=team=>data.rosters.find(r=>equal(r.team,team));
  const teamSelect=byId('demoTeam'),week=byId('demoWeek'),opponentSelect=byId('demoOpponent'),statsSort=byId('demoStatSort'),search=byId('demoRosterSearch');
  let selected=all.find(t=>matches.some(m=>!m.result&&(equal(t.team,m.home)||equal(t.team,m.away))))?.team||all[0]?.team||'';
  let opponent='',view='my-team';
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
   const options=all.filter(t=>!equal(t.team,selected));opponentSelect.replaceChildren(...options.map(t=>new Option(t.team,t.team)));
   const next=nextMatch(),nextOpponent=next?opponentOf(next):'';
   opponent=options.find(t=>equal(t.team,nextOpponent))?.team||options[0]?.team||'';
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
   if(next){nextBox.append(node('p',weekLabel(next.week),'demo-muted'),matchLine(next));const target=byTeam.get(key(opponentOf(next)));if(target)nextBox.append(action('Scout opponent →',()=>{opponent=target.team;opponentSelect.value=opponent;renderPrep();setView('prep');}));}
   else nextBox.append(node('p','No upcoming unverified matchup in this snapshot.','demo-empty'));
   const latest=byId('demoRecentResults');latest.replaceChildren(title('Recent results'));
   const recent=results().slice(0,3);
   if(!recent.length)latest.append(node('p','No verified matches yet.','demo-empty'));
   for(const m of recent){const row=node('div',undefined,'demo-recent');const won=equal(m.result.winner,selected);row.append(node('span',won?'W':'L',won?'result-win':'result-loss'),node('span',opponentOf(m)),node('strong',equal(m.home,selected)?score(m):m.result.awayScore+' : '+m.result.homeScore));latest.append(row);}
   rosterContent(byId('demoOwnRoster'),selected,'My roster');
   byId('demoGoPrep').disabled=!opponent;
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
  function renderStats(){
   const container=byId('demoStats');container.replaceChildren();
   const sort=statsSort.value,field=t=>sort==='rate'?rate(t):sort==='differential'?t.differential:t.wins;
   const sorted=all.slice().sort((a,b)=>field(b)-field(a)||b.wins-a.wins||a.team.localeCompare(b.team));
   const table=node('table',undefined,'demo-table stats-table'),head=node('thead'),body=node('tbody'),tr=node('tr');
   for(const h of ['Franchise','Record','Win rate','Diff']){const th=node('th',h);th.scope='col';tr.append(th);}head.append(tr);
   for(const t of sorted){const row=node('tr');const name=node('td');name.append(action(t.team,()=>setTeam(t.team,true)));row.append(name,node('td',t.wins+'–'+t.losses),node('td',t.games?Math.round(rate(t)*100)+'%':'—'),node('td',diff(t.differential)));body.append(row);}
   table.append(head,body);container.append(table);
  }
  function renderPrep(){
   const box=byId('demoPrepMatch'),rosters=byId('demoPrepRosters');box.replaceChildren(title('Matchup overview'));rosters.replaceChildren();
   if(!opponent){box.append(node('p','No other participating franchise is available.','demo-empty'));return;}
   const t=byTeam.get(key(selected)),o=byTeam.get(key(opponent)),scheduled=teamMatches().find(m=>!m.result&&equal(opponentOf(m),opponent)),prior=teamMatches().filter(m=>m.result&&equal(opponentOf(m),opponent)).slice().reverse();
   box.append(node('p',scheduled?'Upcoming · '+weekLabel(scheduled.week):prior.length?'Previous verified matchup · '+weekLabel(prior[0].week):'Roster comparison','demo-muted'));
   const duel=node('div',undefined,'demo-prep-duel');
   for(const team of [t,o]){const side=node('div',undefined,'demo-prep-team');side.append(node('strong',team.team),node('span',team.wins+'–'+team.losses+' · '+team.group));duel.append(side);}box.append(duel);
   if(!scheduled&&prior.length)box.append(matchLine(prior[0]));
   const ours=panel(selected),theirs=panel(opponent);rosterContent(ours,selected,selected+' · your team');rosterContent(theirs,opponent,opponent+' · opponent');rosters.append(ours,theirs);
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
  week.addEventListener('change',renderWeek);search.addEventListener('input',renderRosters);statsSort.addEventListener('change',renderStats);
  opponentSelect.addEventListener('change',()=>{opponent=opponentSelect.value;renderPrep();});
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
