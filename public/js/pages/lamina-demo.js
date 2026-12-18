(()=>{
 const byId=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const panel=title=>{const n=node('article',undefined,'demo-panel');n.append(node('h3',title));return n;};
 function render(data){
  byId('leagueName').textContent=data.league;
  byId('seasonName').textContent=data.season;
  document.title=data.league+' | Lamina public demo';
  const metrics=byId('demoMetrics');
  for(const [label,value] of [['Franchises',data.groups.reduce((n,g)=>n+g.teams.length,0)],['Verified results',data.verifiedMatches],['Scheduled matches',data.matchCount]]){
   const n=node('div',undefined,'demo-metric');n.append(node('span',label),node('strong',String(value)));metrics.append(n);
  }
  const standings=byId('demoStandings');
  for(const group of data.groups){
   const p=panel(group.name),table=node('table',undefined,'demo-table'),head=node('thead'),body=node('tbody'),row=node('tr');
   for(const h of ['#','Franchise','P','W','L','Diff']){const th=node('th',h);th.scope='col';row.append(th);}
   head.append(row);
   for(const t of group.teams){const tr=node('tr');for(const v of [t.rank,t.team,t.games,t.wins,t.losses,t.differential>0?'+'+t.differential:t.differential])tr.append(node('td',String(v)));body.append(tr);}
   table.append(head,body);p.append(table);standings.append(p);
  }
  const week=byId('demoWeek'),fixtures=byId('demoFixtures');
  const renderWeek=()=>{fixtures.replaceChildren();const round=data.rounds[Number(week.value)];if(!round)return;
   for(const m of round.matches){
    const row=node('article',undefined,'demo-fixture');
    const score=m.result?m.result.homeScore+' : '+m.result.awayScore:'vs';
    const home=node('span',m.home),away=node('span',m.away);
    if(m.result?.winner===m.home)home.style.fontWeight='700';if(m.result?.winner===m.away)away.style.fontWeight='700';
    const center=node('span',score,'demo-score');center.setAttribute('aria-label',m.result?'Verified score '+score:'No verified result');
    row.append(home,center,away);fixtures.append(row);
   }
   if(!round.matches.length)fixtures.append(node('p','No scheduled matches.'));
  };
  data.rounds.forEach((r,i)=>week.append(new Option(r.week,i)));
  const current=data.rounds.findIndex(r=>r.matches.some(m=>!m.result));week.value=String(current<0?data.rounds.length-1:current);
  week.addEventListener('change',renderWeek);renderWeek();
  const rosters=byId('demoRosters');
  for(const r of data.rosters){const p=panel(r.team),grid=node('div',undefined,'demo-roster');for(const mon of r.pokemon){const cell=node('div',undefined,'demo-mon');cell.append(node('span',mon.name));if(mon.points!==null)cell.append(node('small',mon.points+' pts'));grid.append(cell);}p.append(grid);rosters.append(p);}
  if(!data.rosters.length)rosters.append(node('p','No participating rosters were published.'));
  byId('demoPublished').textContent='Published '+new Date(data.publishedAt).toLocaleString()+'. This is a snapshot, not a live feed.';
  byId('demoStatus').hidden=true;byId('demoContent').hidden=false;
 }
 async function load(){
  try{const response=await fetch('/api/public/demo',{credentials:'omit',cache:'no-store'});if(response.status===404){byId('demoStatus').textContent='No league demo is currently published.';return;}if(!response.ok)throw Error('Unavailable');render(await response.json());}
  catch{byId('demoStatus').textContent='The public demo is temporarily unavailable. Please try again later.';}
 }
 void load();
})();
