(function(global){
'use strict';
const n=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=String(value);return el;};
const fmt=x=>Number(x||0).toLocaleString();
const rate=x=>x===null?'—':Math.round(x*10)/10+'%';
const metric=(label,value)=>{const e=n('div','lc-metric');e.append(n('span','lc-muted',label),n('strong','',value));return e;};
function metrics(items){const e=n('div','lc-metrics');for(const [label,value] of items)e.append(metric(label,value));return e;}
function section(title,sub){const e=n('section','lc-panel');e.append(n('h3','',title));if(sub)e.append(n('p','lc-muted',sub));return e;}
function empty(root,copy){root.append(n('p','lc-empty',copy));}
function option(select,text,value){const o=n('option','',text);o.value=value;select.append(o);}
function control(label,input){const e=n('label','lc-control');e.append(n('span','lc-muted',label),input);return e;}
function legacy(data){
 const root=n('div','lc-section'),t=data.totals;
 root.append(metrics([['Recorded battles',fmt(t.games)],['Win–loss',fmt(t.wins)+'–'+fmt(t.losses)],['Win rate',rate(t.winRate)],['Championships',fmt(t.championships)],['Season MVPs',fmt(t.mvpAwards)]]));
 const awards=data.history.filter(s=>s.champion).map(s=>({season:s.name,franchise:typeof s.champion==='string'?s.champion:s.teams[0],trophyName:s.trophyName}));const trophyRow=global.LaminaChampionships?.rail(awards,{heading:true});if(trophyRow)root.append(trophyRow);
 const p=section('Season history','Your recorded seasons and franchise history in this league.');
 if(!data.history.length)empty(p,'No attributable seasons yet.');
 for(const s of data.history){
  const row=n('div','lc-season'),title=n('div','lc-season-title'),record=n('div','lc-season-record');
  title.append(n('strong','',s.name),n('small','lc-muted',s.teams.join(' · ')||'Franchise identity unavailable'));
  record.append(n('strong','',s.games?fmt(s.wins)+'–'+fmt(s.losses):'—'),n('small','lc-muted',s.games?fmt(s.games)+' recorded battles':s.partial?'Evidence unavailable':'No verified battles'));
  if(s.archivedBattleCount)record.append(n('small','lc-muted',fmt(s.archivedBattleCount)+' from archived replays'));
  row.append(title,record);if(s.champion){const badge=global.LaminaChampionships?.mark([{season:s.name,franchise:s.champion,trophyName:s.trophyName}]);if(badge)title.append(badge);title.append(n('span','lc-season-title-won','Champion'+(s.importedChampion?' · Admin-imported':'')));}
  if(s.mvpAwards?.length)title.append(n('small','lc-muted','Season MVP'+(s.mvpAwards.length>1?' ×'+s.mvpAwards.length:'')+' · Admin-imported'));
  if(s.importedHistory)title.append(n('small','lc-muted','Historical import'+(s.importedDraftPicks?' · '+s.importedDraftPicks+' draft picks':'')+(s.rosterEntries?' · '+s.rosterEntries+' roster entries':'')));
  else if(s.partial)title.append(n('small','lc-muted','Partial record'));p.append(row);
 }
 root.append(p);return root;
}
function pokedex(data,sprite){
 const root=n('div','lc-section'),t=data.totals;
 root.append(metrics([['Discovered forms',fmt(t.discovered)],['Drafted',fmt(t.drafted)],['Used',fmt(t.used)],['Defeated',fmt(t.defeated)]]));
 const p=section('Personal Pokédex','Historical roster records reveal forms without counting them as original draft picks or verified battle use. Defeated means an opposing Pokémon fainted in your verified battle, not necessarily a direct KO credited to yours.');
 const controls=n('div','lc-controls'),search=n('input'),filter=n('select'),sort=n('select');
 search.type='search';search.placeholder='Find a Pokémon';for(const [label,value] of [['All forms','all'],['Drafted','drafted'],['Historical roster','rostered'],['Used','used'],['Defeated','defeated']])option(filter,label,value);
 for(const [label,value] of [['Most used','used'],['Most drafted','drafted'],['Most rostered','rostered'],['Most defeated','defeated'],['Name A–Z','name']])option(sort,label,value);
 controls.append(control('Search',search),control('Collection',filter),control('Sort',sort));p.append(controls);
 const grid=n('div','lc-dex-grid'),nav=n('div','lc-pager'),prev=n('button','small-button','Previous'),next=n('button','small-button','Next'),counter=n('span','lc-muted');
 prev.type=next.type='button';nav.append(prev,counter,next);p.append(grid,nav);root.append(p);let page=0;
 function paint(){
  if(filter.value==='drafted')p.dataset.covenantAnchor='career-drafted';else delete p.dataset.covenantAnchor;
  const q=search.value.trim().toLowerCase(),rows=data.pokemon.filter(m=>(filter.value==='all'||m[filter.value]>0)&&(!q||m.name.toLowerCase().includes(q)||m.formId.includes(q))).sort((a,b)=>sort.value==='name'?a.name.localeCompare(b.name):(b[sort.value]||0)-(a[sort.value]||0)||a.name.localeCompare(b.name));
  const size=24,max=Math.max(0,Math.ceil(rows.length/size)-1);page=Math.min(page,max);grid.replaceChildren();
  for(const m of rows.slice(page*size,(page+1)*size)){
   const card=n('details','lc-mon'),summary=n('summary','lc-mon-summary'),portrait=n('div','lc-portrait');
   portrait.append(sprite(m.name));const title=n('strong','',m.name);summary.append(portrait,title);
   const stamps=n('div','lc-stamps');
   for(const [label,value] of [['Drafted',m.drafted],...(m.rostered?[['Rostered',m.rostered]]:[]),['Used',m.used],['Defeated',m.defeated]]){const stamp=n('span',value?'lc-stamp is-earned':'lc-stamp',label);if(value)stamp.title=String(value);stamps.append(stamp);}
   summary.append(stamps);const info=n('div','lc-mon-info');
   for(const [label,value] of [['Draft picks',m.drafted],['Historical roster seasons',m.rostered||0],['Battles entered',m.used],['Opponent battles fainted',m.defeated],['Kills credited',m.kills],['Own faints',m.deaths]]){const line=n('div','lc-info-row');line.append(n('span','lc-muted',label),n('strong','',fmt(value)));info.append(line);}
   info.append(n('p','lc-muted',m.seasons.join(' · ')));card.append(summary,info);grid.append(card);
  }
  if(!rows.length)empty(grid,'No Pokémon match this collection yet.');
  counter.textContent=rows.length?(page*size+1)+'–'+Math.min(rows.length,(page+1)*size)+' of '+rows.length:'0 forms';prev.disabled=page===0;next.disabled=page>=max;nav.hidden=rows.length<=size;
 }
 for(const c of [filter,sort])c.addEventListener('change',()=>{page=0;paint();});search.addEventListener('input',()=>{page=0;paint();});prev.addEventListener('click',()=>{page--;paint();});next.addEventListener('click',()=>{page++;paint();});paint();return root;
}
function quirks(data,sprite){
 const root=n('div','lc-section'),p=section('Coach quirks','A little personality, based on your battle habits. These descriptions change with your verified record.');
 if(!data.quirks.length)empty(p,data.totals.games<5?'Play five verified battles to start discovering your coach quirks.':'No clear patterns yet. Keep battling; new quirks appear as your playstyle develops.');
 for(const q of data.quirks){const row=n('div','lc-quirk'),copy=n('div');copy.append(n('strong','',q.name),n('p','lc-muted',q.description));if(q.pokemon)row.append(sprite(q.pokemon));row.append(copy);p.append(row);}
 root.append(p);return root;
}
function trophyCabinet(data){
 const root=n('div','lc-section'),p=section('Trophy cabinet','A record of verified competitive milestones. Separate from your achievement collection and archive museum.');
 const grid=n('div','lc-trophies');
 for(const trophy of data.trophies){
  const tile=n('article','lc-trophy'+(trophy.earned?' is-earned':''));
  tile.dataset.kind=trophy.kind;
  const plinth=n('div','lc-trophy-mark');plinth.setAttribute('aria-hidden','true');
  if(trophy.kind==='championship'&&global.LaminaChampionships){const [season,franchise]=String(trophy.description||'').split(' · ');const award=global.LaminaChampionships.trophy({season:trophy.season||season||'Championship',franchise:trophy.franchise||franchise,trophyName:trophy.trophyName},{compact:true});plinth.append(award.querySelector('.championship-art'));}else{const badge=n('span','lc-trophy-symbol',trophy.kind==='championship'?'★':trophy.kind==='mvp'?'✦':'◆');plinth.append(badge);}
  const text=n('div','lc-trophy-copy');text.append(n('strong','',trophy.name),n('small','lc-muted',trophy.description));
  if(trophy.kind==='milestone'){const track=n('div','lc-progress'),fill=n('div','');fill.style.width=Math.min(100,trophy.value/trophy.target*100)+'%';track.setAttribute('aria-hidden','true');track.append(fill);text.append(track,n('small','lc-muted',fmt(Math.min(trophy.value,trophy.target))+' / '+fmt(trophy.target)));}
  else text.append(n('small','lc-champion',trophy.imported?'Admin-imported historical award':'Confirmed title'));
  tile.append(plinth,text,n('span','lc-trophy-state',trophy.earned?'Earned':'Locked'));grid.append(tile);
 }
 p.append(grid);root.append(p);return root;
}
function dashboard(data,{sprite=name=>n('span','',name),initial='legacy'}={}){
 const root=n('div','lc-dashboard'),nav=n('nav','lc-tabs'),body=n('div','lc-content');
 nav.setAttribute('aria-label','Career collection');const tabs=[['legacy','Legacy',()=>legacy(data)],['pokedex','Pokédex',()=>pokedex(data,sprite)],['quirks','Coach quirks',()=>quirks(data,sprite)],['trophies','Trophies',()=>trophyCabinet(data)]];
 const select=key=>{const item=tabs.find(t=>t[0]===key)||tabs[0];for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.careerSection===item[0]));body.replaceChildren(item[2]());};
 for(const [key,label] of tabs){const button=n('button','lc-tab',label);button.type='button';button.dataset.careerSection=key;button.addEventListener('click',()=>select(key));nav.append(button);}
 root.append(nav);
 if(data.partial)root.append(n('p','lc-coverage','Some career records are incomplete or ambiguous. Only verified records are counted. Historical replay games are archive-derived, not official fixture results.'+(data.legacyCount?' '+fmt(data.legacyCount)+' imported legacy season record(s) are not attributed to personal careers.':'')));
 root.append(body);select(initial);return root;
}
function render(root,{league,valid,load,sprite}){
 const head=n('div','lc-heading'),copy=n('div'),refresh=n('button','small-button','Refresh'),status=n('p','lc-muted'),body=n('div');refresh.type='button';status.setAttribute('role','status');
 copy.append(n('h3','','Your career'),n('p','lc-muted','Selected league · verified records across available seasons'));head.append(copy,refresh);root.append(head,status,body);
 let generation=0,initial='legacy';
 async function paint(){
  if(!valid())return;const gen=++generation;initial=body.querySelector('.lc-tab[aria-pressed="true"]')?.dataset.careerSection||initial;
  body.replaceChildren();delete status.dataset.covenantAnchor;status.textContent='Loading career records…';
  try{const data=await load();if(!valid()||gen!==generation)return;if(data.league?.leagueId!==league||data.readOnly!==true)throw Error('Career scope mismatch');body.append(dashboard(data,{sprite,initial}));status.textContent='';}
  catch{if(valid()&&gen===generation){status.textContent='Career records unavailable. Refresh to retry.';status.dataset.covenantAnchor='career-drafted';}}
 }
 refresh.addEventListener('click',()=>void paint());root.addEventListener('lamina-career-reopen',()=>void paint());queueMicrotask(()=>void paint());
}
global.LaminaCareer={render,dashboard};
})(globalThis);
