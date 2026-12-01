/* Lamina Studio: read-only editorial workspace proof of concept.
   Real information comes only from the existing authenticated, league-scoped pilot APIs.
   Illustrative data is explicitly labelled and never sent to the server. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sectionNames = {'free-agency':'Free Agency',rosters:'Rosters',season:'Season',stats:'Statistics',replays:'Replays'};
  const subtitles = {
    'free-agency':['01 / DISCOVERY','Free agency.','Everything in play. Explore the published Pokémon pool, understand ownership, and discover your next move.','Pokémon index'],
    rosters:['02 / FRANCHISES','The rosters.','Every franchise has a story. Study the people and Pokémon shaping the competition.','Franchise directory'],
    season:['03 / COMPETITION','The season.','The fixtures. The rivalries. The road ahead.','Matchday calendar'],
    stats:['04 / INTELLIGENCE','By the numbers.','Explore the verified figures behind the current season.','League overview'],
    replays:['05 / ARCHIVES','The archive.','Every match leaves a record. Revisit the season in one place.','Replay index']
  };
  const sample={
    league:{leagueId:'demo',leagueName:'Sample League'},
    season:{id:'demo',name:'Illustrative Season'},
    'free-agency':{
      status:'published',available:6,taken:3,unknown:1,
      pokemon:[
        {name:'Volcarona',points:18,availability:'available',owner:null,isMega:false},
        {name:'Tinkaton',points:12,availability:'available',owner:null,isMega:false},
        {name:'Dragapult',points:19,availability:'taken',owner:'Sample Franchise A',isMega:false},
        {name:'Rotom-Wash',points:11,availability:'available',owner:null,isMega:false},
        {name:'Garchomp',points:17,availability:'taken',owner:'Sample Franchise B',isMega:false},
        {name:'Corviknight',points:12,availability:'available',owner:null,isMega:false},
        {name:'Mega Scizor',points:18,availability:'available',owner:null,isMega:true},
        {name:'Iron Valiant',points:17,availability:'taken',owner:'Sample Franchise C',isMega:false},
        {name:'Clodsire',points:7,availability:'available',owner:null,isMega:false},
        {name:'Terapagos',points:null,availability:'unknown',owner:null,isMega:false}
      ]},
    rosters:{status:'published',teams:[
      {franchiseName:'Sample Franchise A',pokemonCount:3,knownPoints:39,pokemon:[{name:'Dragapult',points:19},{name:'Talonflame',points:10},{name:'Gastrodon',points:10}]},
      {franchiseName:'Sample Franchise B',pokemonCount:2,knownPoints:27,pokemon:[{name:'Garchomp',points:17},{name:'Armarouge',points:10}]},
      {franchiseName:'Sample Franchise C',pokemonCount:2,knownPoints:29,pokemon:[{name:'Iron Valiant',points:17},{name:'Hatterene',points:12}]}
    ]},
    season:{fixtureStatus:'published',rounds:[{week:'1',matches:[{home:'Sample Franchise A',away:'Sample Franchise B'},{home:'Sample Franchise C',away:'Sample Franchise A'}]},{week:'2',matches:[{home:'Sample Franchise B',away:'Sample Franchise C'}]}],matchCount:3},
    stats:{metrics:{publishedRosters:3,rosteredPokemon:7,draftPicks:7,freeAgencyPool:10,availablePokemon:6,takenPokemon:3}},
    replays:{replays:[{replayId:'illustrative-replay-01',createdAt:'Illustrative record only'}],reportedCount:1}
  };
  const state={view:'free-agency',leagueId:null,leagueName:'',seasonName:'',payload:null,availability:'all',query:'',sort:'name',selected:null,theme:'light',demo:false,limit:60};
  const el=(name,cls,content)=>{
    const result=document.createElement(name);
    if(cls)result.className=cls;
    if(content!==undefined)result.textContent=String(content);
    return result;
  };
  const asText=(value,fallback='—')=>value===undefined||value===null||value===''?fallback:String(value);
  const fmtNum=value=>Number.isFinite(Number(value))?Number(value).toLocaleString('en-AU'):'—';
  const entry=(title,value)=>{const dl=el('dl','detail-line');dl.append(el('dt','',title),el('dd','',asText(value)));return dl;};
  const currentId=()=>{
    const p=new URLSearchParams(location.search);
    return p.get('league')||null;
  };
  const realUrl=view=>'/api/pilot/read/'+encodeURIComponent(view)+'/'+encodeURIComponent(state.leagueId);
  async function api(url){
    const resp=await fetch(url,{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'});
    const payload=await resp.json().catch(()=>({}));
    if(!resp.ok)throw new Error(payload.error||'Unable to load the requested league data');
    return payload;
  }
  function setStatus(msg){
    $('status').textContent=msg;
    $('signInLink').hidden=!state.demo;
  }
  function setTheme(value){
    state.theme=value;
    document.documentElement.dataset.theme=value;
    $('themeSwitch').title='Switch to '+(value==='light'?'dark':'light')+' mode';
    $('themeSwitch').setAttribute('aria-label',$('themeSwitch').title);
    try{localStorage.setItem('lamina_studio_theme',value);}catch{}
  }
  function buildMetric(label,value,sub){
    const wrap=el('div','metric');
    wrap.append(el('span','label',label),el('strong','number',asText(value)),el('span','sub',sub));
    return wrap;
  }
  function setMetrics(items){
    $('metrics').replaceChildren(...items.map(item=>buildMetric(...item)));
  }
  function setDetail(title,body,attrs=[],selected=null){
    $('detail').replaceChildren();
    const top=el('div','detail-top');top.append(el('span','caps',state.demo?'ILLUSTRATIVE DETAIL':'DETAILS'),el('span','',selected?'SELECTED':'CONTEXT'));
    const sprite=el('div','detail-sprite');
    sprite.append(el('span','fallback',title.charAt(0).toUpperCase()));
    $('detail').append(top,sprite,el('h3','',title),el('p','quiet',body));
    if(attrs.length){
      $('detail').append(el('hr','detail-divider'));
      for(const [key,value] of attrs)$('detail').append(entry(key,value));
    }
    $('detail').append(el('p','detail-hint',state.demo?'Sample information is illustrative. No actual franchise, price, or ownership data is represented.':'Data reflects the published D1 staging snapshot. Verify ownership and prices before acting.'));
  }
  function mountEmpty(title,text){
    const blank=el('div','empty');blank.append(el('h3','',title),el('p','',text));$('content').replaceChildren(blank);
    $('tableCount').textContent='';
  }
  function route(view,push=true){
    if(!sectionNames[view])view='free-agency';
    state.view=view;
    state.selected=null;
    state.limit=60;
    const [kicker,title,description,tableHeading]=subtitles[view];
    $('sectionKicker').textContent=kicker;
    $('pageHeading').textContent=title;
    $('sectionDescription').textContent=description;
    $('crumbSection').textContent=sectionNames[view];
    $('tableHeading').textContent=tableHeading;
    $('agencyControls').hidden=view!=='free-agency';
    $('advancedFilters').hidden=view!=='free-agency';
    $('focusSearch').hidden=view!=='free-agency';
    for(const b of document.querySelectorAll('[data-view]')){
      if(b.dataset.view===view)b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    if(push){
      const u=new URL(location.href);
      u.searchParams.set('view',view);
      history.replaceState(null,'',u);
    }
    refresh();
  }
  async function refresh(){
    const view=state.view;
    if(state.demo){
      state.payload=sample[view];
      render();
      return;
    }
    if(!state.leagueId){setStatus('Choose a league to begin.');return;}
    setStatus('Reading the published league snapshot…');
    try{
      const data=await api(realUrl(view));
      if(view!==state.view)return;
      if(data?.league?.leagueId!==state.leagueId||data.readOnly!==true||data.section!==view)throw new Error('League scope verification failed');
      state.payload=data;
      state.seasonName=data.season?.name||'No active season';
      $('railSeason').textContent=state.seasonName;
      $('seasonLabel').textContent=state.seasonName;
      setStatus('Read-only · '+state.leagueName+' · Cloudflare D1');
      render();
    }catch(err){
      mountEmpty('Unable to display '+sectionNames[view],err.message);
      setMetrics([['Status','—','Data unavailable']]);
      setDetail('Nothing selected.','This view could not be loaded. No writes were attempted.');
      setStatus('Unable to load this section: '+err.message);
    }
  }
  function filtered(){
    const all=state.payload?.pokemon||[];
    let rows=all.filter(mon=>{
      const q=state.query.toLowerCase().trim();
      const hasQ=!q||mon.name.toLowerCase().includes(q)||(mon.owner||'').toLowerCase().includes(q);
      const min=$('minPoints').value,max=$('maxPoints').value;
      return hasQ&&(state.availability==='all'||mon.availability===state.availability)&&
        (!min||mon.points!==null&&Number(mon.points)>=Number(min))&&
        (!max||mon.points!==null&&Number(mon.points)<=Number(max))&&
        (!$('hideMegas').checked||!mon.isMega);
    });
    rows=[...rows];
    rows.sort((a,b)=>state.sort==='high'?(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name):state.sort==='low'?(a.points??9999)-(b.points??9999)||a.name.localeCompare(b.name):a.name.localeCompare(b.name));
    return rows;
  }
  function showMon(mon){
    state.selected=mon.name;
    renderRows();
    setDetail(mon.name,mon.availability==='available'?'Not found on a published roster. Check the current league rules before arranging a transaction.':mon.availability==='taken'?'Currently recorded on a franchise roster. Contact the owner outside Lamina to discuss a trade.':'Ownership is not verified by the published staging snapshot.',[
      ['Status',mon.availability==='taken'?'Rostered':mon.availability==='available'?'Available':'Unverified'],
      ['Point value',mon.points===null?'Not recorded':mon.points+' points'],
      ['Published owner',mon.owner||'None recorded'],
      ['Mega',mon.isMega?'Yes':'No']
    ],true);
  }
  function renderRows(){
    const rows=filtered();
    const board=$('content');board.replaceChildren();
    $('tableCount').textContent=rows.length+' of '+(state.payload?.pokemon?.length||0);
    if(!rows.length){mountEmpty('Nothing matched.','Try adjusting the search or clearing the filters.');return;}
    const header=el('div','board-head');
    for(const x of ['','Pokémon','Ownership','Points']){
      header.append(el('span',x==='Ownership'?'owner-head':'',x));
    }
    board.append(header);
    for(const mon of rows.slice(0,state.limit)){
      const b=el('button','board-row');
      b.type='button';
      b.setAttribute('aria-selected',state.selected===mon.name?'true':'false');
      b.setAttribute('aria-label',mon.name+', '+(mon.points??'unpriced')+' points, '+mon.availability);
      const ico=el('span','mon-icon');ico.append(el('span','fallback',mon.name.slice(0,1)));
      const name=el('span');name.append(el('span','mon-name',mon.name),el('small','mon-sub',mon.isMega?'Mega Evolution':'National Dex'));
      const owner=el('span','cell-owner');const dot=el('span','status-dot '+mon.availability);
      owner.append(dot,document.createTextNode(mon.owner||({available:'Available',unknown:'Unverified'}[mon.availability]||'Rostered')));
      const points=el('span','points',mon.points??'—');points.append(el('span','small','pts'));
      b.append(ico,name,owner,points);
      b.addEventListener('click',()=>showMon(mon));
      board.append(b);
    }
    if(state.limit<rows.length){
      const more=el('button','load-more','Show more');more.type='button';
      more.addEventListener('click',()=>{state.limit+=60;renderRows();});
      board.append(more);
    }
  }
  function renderAgency(){
    const p=state.payload||{pokemon:[]};
    const rows=p.pokemon||[];
    setMetrics([
      ['Pokémon pool',fmtNum(rows.length),'Published entries'],
      ['Available',fmtNum(p.available),'Unrostered'],
      ['Rostered',fmtNum(p.taken),'In other teams'],
      ['Unverified',fmtNum(p.unknown??rows.filter(x=>x.availability==='unknown').length),'Require confirmation']
    ]);
    renderRows();
    const chosen=rows.find(m=>m.name===state.selected);
    if(chosen)setDetail(chosen.name,'Review the published ownership and point value.',[['Points',chosen.points==null?'Not recorded':chosen.points+' pts'],['Owner',chosen.owner||'None recorded'],['Availability',chosen.availability]],true);
    else setDetail('Explore the index.','Select any Pokémon to view its published price and ownership, without leaving the table.');
  }
  function renderRosters(){
    const teams=state.payload?.teams||[];
    setMetrics([['Franchises',teams.length,'Participating'],['Pokémon',teams.reduce((v,t)=>v+(t.pokemonCount||0),0),'Rostered'],['Point total',teams.reduce((v,t)=>v+(t.knownPoints||0),0),'Known values'],['Section','02','League directory']]);
    const board=el('div','feature-list');$('content').replaceChildren(board);$('tableCount').textContent=teams.length+' franchises';
    if(!teams.length){mountEmpty('No participating franchises.','No current season roster records were available.');}
    for(const team of teams){
      const b=el('button','feature-row');b.type='button';
      const left=el('div');left.append(el('span','primary',team.franchiseName),el('span','secondary',(team.pokemonCount||0)+' Pokémon on the published roster'));
      b.append(left,el('span','right',(team.knownPoints||0)+' pts'));
      b.addEventListener('click',()=>{
        for(const n of board.children)n.classList.remove('active');b.classList.add('active');
        const desc=(team.pokemon||[]).map(mon=>mon.name+(mon.points==null?'':' · '+mon.points)).join(', ');
        setDetail(team.franchiseName,desc||'No published Pokémon recorded.',[['Roster size',team.pokemonCount],['Known points',team.knownPoints]],true);
      });
      board.append(b);
    }
    setDetail('The franchises.','Select a franchise to inspect its published Pokémon and roster points.');
  }
  function renderSeason(){
    const p=state.payload||{},rounds=p.rounds||[];
    setMetrics([['Rounds',fmtNum(rounds.length),'Published'],['Fixtures',fmtNum(p.matchCount||0),'Scheduled'],['Season',state.demo?'Demo':'Live','Published snapshot'],['Read mode','01','No edits']]);
    $('content').replaceChildren();$('tableCount').textContent=rounds.length+' rounds';
    if(!rounds.length)mountEmpty('No published fixtures.','There are no current season fixtures in the staging snapshot.');
    for(const round of rounds){
      const d=el('details','round-block');d.open=round===rounds[0];
      const sum=el('summary','',/week/i.test(String(round.week))?round.week:'Round '+round.week);
      d.append(sum);
      for(const m of round.matches||[]){
        const line=el('div','match-line');line.append(el('span','',m.home),el('span','vs','vs'),el('span','',m.away));d.append(line);
      }
      $('content').append(d);
    }
    setDetail('The season.','Select a round to explore the published match schedule. Results are not yet migrated.');
  }
  function renderStats(){
    const m=state.payload?.metrics||{};
    setMetrics([['Franchises',fmtNum(m.publishedRosters),'Published'],['Pokémon',fmtNum(m.rosteredPokemon),'On rosters'],['Draft picks',fmtNum(m.draftPicks),'Recorded'],['Free Agency',fmtNum(m.freeAgencyPool),'Pool entries']]);
    const card=el('div','empty');card.append(el('h3','','More analysis to come.'),el('p','','This design currently presents verified overview totals. Replay-derived K/D, usage, and MVP leaderboards require separate migration.'));
    $('content').replaceChildren(card);$('tableCount').textContent='Overview only';
    setDetail('Numbers in context.','Only metrics backed by the current read-only D1 API are shown. No invented match statistics.');
  }
  function renderReplays(){
    const rows=state.payload?.replays||[];
    setMetrics([['Replay IDs',fmtNum(state.payload?.reportedCount||0),'Indexed in D1'],['Showing',fmtNum(rows.length),'Latest entries'],['Season','01','Current'],['Parser','—','Not migrated']]);
    const board=el('div','feature-list');$('content').replaceChildren(board);$('tableCount').textContent=rows.length+' entries';
    if(!rows.length)mountEmpty('No replay records.','No current-season replay metadata was found.');
    for(const replay of rows){
      const b=el('button','feature-row');b.type='button';const left=el('div');left.append(el('span','primary',replay.replayId),el('span','secondary',replay.createdAt||'Date unavailable'));b.append(left,el('span','right','Inspect'));
      b.addEventListener('click',()=>setDetail(replay.replayId,'This is metadata only. Replay content and advanced match analysis have not been migrated.',[['Recorded',replay.createdAt||'Unknown']],true));board.append(b);
    }
    setDetail('The record.','Select a replay to inspect its current metadata. Full replay analysis will arrive separately.');
  }
  const renders={'free-agency':renderAgency,rosters:renderRosters,season:renderSeason,stats:renderStats,replays:renderReplays};
  function render(){renders[state.view]();}
  function initControls(){
    document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>route(button.dataset.view)));
    document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
      state.availability=button.dataset.filter;state.selected=null;
      document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));renderRows();setDetail('Explore the index.','Select a Pokémon to inspect its published ownership and point values.');
    }));
    $('pokemonSearch').addEventListener('input',e=>{state.query=e.target.value;state.selected=null;renderRows();});
    $('sortBy').addEventListener('change',e=>{state.sort=e.target.value;renderRows();});
    for(const name of ['minPoints','maxPoints','hideMegas'])$(name).addEventListener('input',()=>renderRows());
    $('clearFilters').addEventListener('click',()=>{
      $('pokemonSearch').value='';$('sortBy').value='name';$('minPoints').value='';$('maxPoints').value='';$('hideMegas').checked=false;
      state.query='';state.sort='name';state.availability='all';state.selected=null;
      document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));renderAgency();
    });
    $('focusSearch').addEventListener('click',()=>$('pokemonSearch').focus());
    document.addEventListener('keydown',e=>{
      if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&state.view==='free-agency'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){
        e.preventDefault();$('pokemonSearch').focus();
      }
      if(e.key==='Escape'&&document.activeElement===$('pokemonSearch'))$('pokemonSearch').blur();
    });
    $('themeSwitch').addEventListener('click',()=>setTheme(state.theme==='light'?'dark':'light'));
    try{setTheme(localStorage.getItem('lamina_studio_theme')==='dark'?'dark':'light');}catch{setTheme('light');}
  }
  async function start(){
    initControls();
    const view=new URLSearchParams(location.search).get('view');
    const demoRequested=new URLSearchParams(location.search).get('demo')==='1';
    const pilot=await api('/api/pilot/me').catch(()=>null);
    const memberships=(pilot?.memberships||[]).filter(m=>m.membershipStatus==='active');
    const requested=currentId();
    const selected=memberships.find(m=>m.leagueId===requested)||memberships[0];
    if(!selected||demoRequested){
      state.demo=true;state.leagueId='demo';state.leagueName='Sample League';state.seasonName='Illustrative Season';
      $('railLeague').textContent='Sample League';$('railSeason').textContent='Illustrative Season';
      $('crumbLeague').textContent='Sample League';$('seasonLabel').textContent='Illustrative data';
      setStatus('DESIGN DEMO · Illustrative data only · Sign in to inspect real league information');
      $('signInLink').hidden=false;
    }else{
      state.leagueId=selected.leagueId;state.leagueName=selected.leagueName;
      $('railLeague').textContent=selected.leagueName;$('crumbLeague').textContent=selected.leagueName;
      setStatus('Signed in · Protected league data');
      const a=$('backToCurrent');a.href='/free-agency.html?league='+encodeURIComponent(selected.leagueId)+'&lamina_d1_preview=1';
      if(memberships.length>1){
        const choose=$('leagueSwitch');
        choose.replaceChildren();
        for(const entry of memberships){const opt=el('option','',entry.leagueName);opt.value=entry.leagueId;choose.append(opt);}
        choose.value=selected.leagueId;choose.hidden=false;$('leagueSwitchLabel').hidden=false;
        choose.addEventListener('change',()=>{
          const active=memberships.find(x=>x.leagueId===choose.value);
          if(!active)return;
          state.leagueId=active.leagueId;state.leagueName=active.leagueName;
          $('railLeague').textContent=active.leagueName;$('crumbLeague').textContent=active.leagueName;
          $('backToCurrent').href='/free-agency.html?league='+encodeURIComponent(active.leagueId)+'&lamina_d1_preview=1';
          const u=new URL(location.href);u.searchParams.set('league',active.leagueId);history.replaceState(null,'',u);
          refresh();
        });
      }
    }
    route(view&&sectionNames[view]?view:'free-agency',false);
  }
  start();
})();
