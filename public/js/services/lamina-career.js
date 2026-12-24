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
function legacy(data,sprite,openDex,focusSeason){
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
  else if(s.partial)title.append(n('small','lc-muted','Partial record'));
  const seasonId=s.seasonId||s.name,collection=data.pokemon.filter(m=>{const r=seasonEvidence(m,seasonId);return r?owns(r):!m.bySeason&&m.seasons?.includes(s.name)&&owns(m);});
  const block=n('div','lc-season-block');block.append(row);
  if(collection.length){const roster=n('div','lc-season-roster');for(const m of collection){const cell=n('button','lc-season-mon');cell.type='button';cell.append(sprite(m.name),n('span','',m.name));cell.addEventListener('click',()=>openDex(seasonId,'all','career:'+m.formId));roster.append(cell);}block.append(roster);}
  const go=n('button','small-button','View season in Pokédex');go.type='button';go.addEventListener('click',()=>openDex(seasonId));block.append(go);if(focusSeason===seasonId){block.dataset.focus='true';queueMicrotask(()=>{if(block.isConnected)block.scrollIntoView?.({block:'nearest'});});}p.append(block);
 }
 root.append(p);return root;
}
// Catalogue metadata enriches exact known forms without merging different forms
// or granting career credit. Entries absent from the catalogue remain visible.
const catalogueKey=x=>String(x||'').trim().toLowerCase().replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/^primal[ -]+(kyogre|groudon)$/,'$1-primal').replace(/^mega[ -]+(.+?)[ -]+([xyz])$/,'$1-mega-$2').replace(/^mega[ -]+(.+)$/,'$1-mega').replace(/[^a-z0-9]/g,'');
const collectionFields=['drafted','rostered','used','defeated','kills','deaths','opponentFaints'];
const seasonEvidence=(m,id)=>id?(m.bySeason||[]).find(e=>e.seasonId===id):m;
const registered=m=>!!m.discovered;
const owns=m=>m.drafted>0||m.rostered>0||m.used>0;
const category=m=>m.used>0?'Used':m.drafted>0?'Drafted':m.rostered>0?'Rostered':m.defeated>0?'Defeated':'Unrecorded';
function catalogueRows(pokemon,profiles){
 const meta=new Map(),used=new Set();
 for(const c of profiles||[]){if(typeof c?.id==='string'&&typeof c.name==='string'&&!meta.has(c.id))meta.set(c.id,c);}
 const out=pokemon.map(m=>{
  const id=catalogueKey(m.formId),nameId=catalogueKey(m.name),c=meta.get(id)||meta.get(nameId);
  if(c)used.add(c.id);
  return {...c,...m,discovered:true,key:'career:'+m.formId};
 });
 for(const c of meta.values())if(!used.has(c.id))out.push({...c,formId:c.id,key:'catalogue:'+c.id,discovered:false,seasons:[],bySeason:[],...Object.fromEntries(collectionFields.map(k=>[k,0]))});
 return out;
}
function typeChips(m){
 const wrap=n('div','lc-types');
 for(const type of (Array.isArray(m.types)?m.types:[])){const chip=n('span','lc-type',type);chip.dataset.type=type.toLowerCase();wrap.append(chip);}
 return wrap;
}
function pokedex(data,sprite,state,catalogue,openLegacy){
 const root=n('div','lc-section lc-pokedex'),t=data.totals;
 const header=n('section','lc-dex-header'),heading=n('div','lc-dex-heading'),copy=n('div');
 copy.append(n('h3','','Career Pokédex'),n('p','lc-muted','Every recorded companion and opponent across your league career.'));
 const progress=n('div','lc-dex-progress'),progressText=n('strong'),progressCaption=n('small','lc-muted'),track=n('div','lc-progress'),fill=n('div');track.append(fill);progress.append(progressText,progressCaption,track);heading.append(copy,progress);
 const counters=metrics([['Recorded forms',fmt(t.discovered)],['Drafted',fmt(t.drafted)],['Rostered',fmt(t.rostered)],['Battle tested',fmt(t.used)],['Defeated',fmt(t.defeated)]]);counters.classList.add('lc-dex-metrics');header.append(heading,counters);root.append(header);
 const p=section('Collection'),controls=n('div','lc-controls'),search=n('input'),filter=n('select'),season=n('select'),type=n('select'),sort=n('select');
 search.type='search';search.placeholder='Search name or form';search.setAttribute('aria-label','Search Pokémon');search.value=state.query||'';
 for(const [label,value] of [['My collection','all'],['Drafted','drafted'],['Historical roster','rostered'],['Used in battle','used'],['Defeated','defeated'],['All catalogue forms','catalogue'],['Not yet recorded','missing']])option(filter,label,value);
 option(season,'All seasons','');for(const h of data.history)option(season,h.name,h.seasonId||h.name);
 option(type,'All types','');for(const label of ['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'])option(type,label,label);
 for(const [label,value] of [['Name A–Z','name'],['Most used','used'],['Most drafted','drafted'],['Most rostered','rostered'],['Most defeated','defeated']])option(sort,label,value);
 filter.value=state.filter||'all';season.value=state.season||'';type.value=state.type||'';sort.value=state.sort||'name';
 controls.append(control('Search',search),control('Collection',filter),control('Season',season),control('Type',type),control('Sort',sort));p.append(controls);
 const count=n('p','lc-dex-result lc-muted'),layout=n('div','lc-dex-layout'),collection=n('div','lc-dex-list'),grid=n('div','lc-dex-grid'),detail=n('aside','lc-dex-detail'),nav=n('div','lc-pager'),prev=n('button','small-button','Previous'),next=n('button','small-button','Next'),counter=n('span','lc-muted');
 prev.type=next.type='button';nav.append(prev,counter,next);collection.append(count,grid,nav);layout.append(collection,detail);p.append(layout);root.append(p);
 let page=state.page||0,rows=[],all=catalogueRows(data.pokemon,catalogue.profiles);
 const portrait=(m,large=false)=>{const pic=n('div','lc-portrait'+(large?' lc-portrait-large':''));pic.append(sprite(m.name));return pic;};
 const valueAt=m=>{
  if(!season.value)return m;
  const r=seasonEvidence(m,season.value);
  if(r)return r;
  return !m.bySeason&&m.seasons?.includes(data.history.find(h=>(h.seasonId||h.name)===season.value)?.name)?m:null;
 };
 function showDetail(m,target=detail){
  target.replaceChildren();
  if(!m){empty(target,'Select a Pokémon to inspect its career record.');return;}
  const current=valueAt(m)||m,status=category(current);
  const head=n('div','lc-detail-head');head.append(portrait(m,true),n('h3','',m.name),typeChips(m),n('span','lc-detail-status',registered(m)?status:'Not recorded'));target.append(head);
  if(!registered(m)){target.append(n('p','lc-muted','No verified career evidence for this form yet. Draft it, use it in battle, or face it in a recorded battle where it faints.'));return;}
  const mstats=metrics([['Draft picks',fmt(current.drafted)],['Roster seasons',fmt(current.rostered)],['Battles entered',fmt(current.used)],['Kills credited',fmt(current.kills)],['Own faints',fmt(current.deaths)],['Opponent battles fainted',fmt(current.defeated)]]);
  mstats.classList.add('lc-detail-metrics');target.append(mstats);
  const seasonList=n('div','lc-dex-seasons');seasonList.append(n('h4','','Season record'));
  if(m.bySeason?.length){for(const rec of m.bySeason){const row=n('div','lc-dex-season-line');const b=n('button','lc-season-link',rec.name);b.type='button';b.addEventListener('click',()=>{target.closest('dialog')?.close();openLegacy(rec.seasonId);});row.append(b,n('small','lc-muted',[rec.drafted?'Drafted':null,rec.rostered?'Rostered':null,rec.used?fmt(rec.used)+' battles':null,rec.defeated?fmt(rec.defeated)+' opponent faints':null].filter(Boolean).join(' · ')));seasonList.append(row);}}
  else for(const name of m.seasons||[])seasonList.append(n('div','lc-dex-season-line',name));
  target.append(seasonList);
  if(m.stats){const stats=n('div','lc-base-stats');stats.append(n('h4','','Base stats'));for(const [k,label] of [['hp','HP'],['atk','Attack'],['def','Defense'],['spa','Sp. Atk'],['spd','Sp. Def'],['spe','Speed']]){const v=Number(m.stats[k]);if(!Number.isFinite(v))continue;const line=n('div','lc-stat-line'),bar=n('span','lc-stat-bar'),f=n('i');f.style.width=Math.min(100,v/255*100)+'%';bar.append(f);line.append(n('small','lc-muted',label),bar,n('strong','',v));stats.append(line);}target.append(stats);}
  if(m.abilities?.length)target.append(n('p','lc-muted','Abilities: '+m.abilities.join(' · ')));
 }
 function openMobile(m){
  const previous=document.querySelector('.lc-dex-dialog');if(previous?.open)previous.close();previous?.remove();
  const dialog=n('dialog','lc-dex-dialog'),close=n('button','small-button','Close'),body=n('div','lc-dex-detail lc-dex-dialog-content');close.type='button';close.addEventListener('click',()=>dialog.close());dialog.setAttribute('aria-label',m.name+' career record');dialog.append(close,body);showDetail(m,body);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();close.focus();
 }
 function drawSelection(){
  for(const card of grid.children)if(card.dataset?.dexKey)card.setAttribute('aria-pressed',String(card.dataset.dexKey===state.selected));
  showDetail(rows.find(m=>m.key===state.selected));
 }
 function paint(){
  const available=catalogue.loaded&&catalogue.profiles.length>0,known=new Set(all.filter(m=>registered(m)&&m.id).map(m=>m.id)).size;
  progressText.textContent=fmt(t.discovered)+' recorded forms';
  progressCaption.textContent=available?fmt(known)+' of '+fmt(catalogue.profiles.length)+' catalogued forms':catalogue.loading?'Loading catalogue…':'Career evidence available; catalogue could not be loaded.';
  track.hidden=!available;fill.style.width=available?Math.min(100,known/catalogue.profiles.length*100)+'%':'0%';
  if(filter.value==='drafted')p.dataset.covenantAnchor='career-drafted';else delete p.dataset.covenantAnchor;
  const q=search.value.trim().toLowerCase(),f=filter.value,sortKey=sort.value;
  state.query=search.value;state.filter=f;state.season=season.value;state.type=type.value;state.sort=sortKey;
  rows=all.filter(m=>{
   const v=valueAt(m);
   if(season.value&&!v)return false;
   if(type.value&&!m.types?.includes(type.value))return false;
   if(q&&!m.name.toLowerCase().includes(q)&&!catalogueKey(m.formId).includes(catalogueKey(q)))return false;
   if(f==='catalogue')return true;if(f==='missing')return !registered(m);if(f==='all')return registered(m);
   return registered(m)&&v?.[f]>0;
  }).sort((a,b)=>sortKey==='name'?a.name.localeCompare(b.name):((valueAt(b)||{})[sortKey]||0)-((valueAt(a)||{})[sortKey]||0)||a.name.localeCompare(b.name));
  const size=36,max=Math.max(0,Math.ceil(rows.length/size)-1);const jump=state.jumpTo;state.jumpTo=null;if(jump){const index=rows.findIndex(m=>m.key===jump);if(index>=0)page=Math.floor(index/size);}page=Math.min(Math.max(0,page),max);state.page=page;grid.replaceChildren();
  const shown=rows.slice(page*size,(page+1)*size);
  if(!shown.some(m=>m.key===state.selected))state.selected=shown[0]?.key||null;
  for(const m of shown){
   const v=valueAt(m)||m,card=n('button','lc-mon lc-dex-entry'+(!registered(m)?' lc-unrecorded':''));card.type='button';card.dataset.dexKey=m.key;card.dataset.status=category(v).toLowerCase();
   card.setAttribute('aria-label',m.name+', '+(registered(m)?category(v):'not recorded'));card.append(portrait(m),n('strong','',m.name),typeChips(m),n('span','lc-entry-status',category(v)));
   card.addEventListener('click',()=>{state.selected=m.key;drawSelection();if(global.matchMedia?.('(max-width: 760px)').matches)openMobile(m);});grid.append(card);
  }
  if(!rows.length)empty(grid,(f==='catalogue'||f==='missing'||type.value)&&!available?'Catalogue metadata unavailable. Your recorded Pokémon remain accessible in My collection.':'No Pokémon match these filters.');
  count.textContent=fmt(rows.length)+(rows.length===1?' form':' forms')+(season.value?' · '+(data.history.find(h=>(h.seasonId||h.name)===season.value)?.name||'Selected season'):'');
  counter.textContent=rows.length?(page*size+1)+'–'+Math.min(rows.length,(page+1)*size)+' of '+rows.length:'0 forms';prev.disabled=page===0;next.disabled=page>=max;nav.hidden=rows.length<=size;
  drawSelection();
  if(jump&&state.selected===jump&&global.matchMedia?.('(max-width: 760px)').matches){
   const m=shown.find(m=>m.key===jump);if(m)queueMicrotask(()=>{if(root.isConnected)openMobile(m);});
  }
 }
 const reset=()=>{page=0;state.selected=null;paint();};
 for(const c of [filter,season,type,sort])c.addEventListener('change',reset);search.addEventListener('input',reset);prev.addEventListener('click',()=>{page--;paint();});next.addEventListener('click',()=>{page++;paint();});
 root.refreshCatalogue=()=>{all=catalogueRows(data.pokemon,catalogue.profiles);paint();};paint();return root;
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
function dashboard(data,{sprite=name=>n('span','',name),initial='pokedex',catalogueProfiles=[],catalogueLoading=false}={}){
 const root=n('div','lc-dashboard'),nav=n('nav','lc-tabs'),body=n('div','lc-content');
 const state={},catalogue={profiles:catalogueProfiles,loaded:catalogueProfiles.length>0,loading:catalogueLoading};let focusSeason=null;
 const openDex=(season='',filter='all',selected=null)=>{Object.assign(state,{season,filter,selected,jumpTo:selected,query:'',type:'',page:0});select('pokedex');};
 const openLegacy=id=>{focusSeason=id;select('legacy');};
 nav.setAttribute('aria-label','Career collection');const tabs=[['pokedex','Pokédex',()=>pokedex(data,sprite,state,catalogue,openLegacy)],['legacy','Season history',()=>legacy(data,sprite,openDex,focusSeason)],['trophies','Trophies',()=>trophyCabinet(data)],['quirks','Coach quirks',()=>quirks(data,sprite)]];
 const select=key=>{const item=tabs.find(t=>t[0]===key)||tabs[0];for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.careerSection===item[0]));body.replaceChildren(item[2]());};
 root.setCatalogue=profiles=>{catalogue.profiles=Array.isArray(profiles)?profiles:[];catalogue.loading=false;catalogue.loaded=catalogue.profiles.length>0;body.firstElementChild?.refreshCatalogue?.();};
 for(const [key,label] of tabs){const button=n('button','lc-tab',label);button.type='button';button.dataset.careerSection=key;button.addEventListener('click',()=>select(key));nav.append(button);}
 root.append(nav);
 if(data.partial)root.append(n('p','lc-coverage','Some career records are incomplete or ambiguous. Only verified records are counted. Historical replay games are archive-derived, not official fixture results.'+(data.legacyCount?' '+fmt(data.legacyCount)+' imported legacy season record(s) are not attributed to personal careers.':'')));
 root.append(body);select(initial);return root;
}
function render(root,{league,valid,load,sprite,loadCatalogue}){
 const head=n('div','lc-heading'),copy=n('div'),refresh=n('button','small-button','Refresh'),status=n('p','lc-muted'),body=n('div');refresh.type='button';status.setAttribute('role','status');
 copy.append(n('h3','','Your career'),n('p','lc-muted','Selected league · verified records across available seasons'));head.append(copy,refresh);root.append(head,status,body);
 let generation=0,initial='pokedex',metadata=null;
 async function paint(){
  if(!valid())return;const gen=++generation;initial=body.querySelector('.lc-tab[aria-pressed="true"]')?.dataset.careerSection||initial;
  body.replaceChildren();delete status.dataset.covenantAnchor;status.textContent='Loading career records…';
  try{const data=await load();if(!valid()||gen!==generation)return;if(data.league?.leagueId!==league||data.readOnly!==true)throw Error('Career scope mismatch');const view=dashboard(data,{sprite,initial,catalogueProfiles:metadata||[],catalogueLoading:!!loadCatalogue&&!metadata});body.append(view);status.textContent='';
   if(loadCatalogue&&!metadata)Promise.resolve().then(loadCatalogue).then(result=>{if(valid()&&gen===generation){metadata=Array.isArray(result?.profiles)&&result.profiles.length?result.profiles:null;view.setCatalogue(metadata||[]);}}).catch(()=>{if(valid()&&gen===generation)view.setCatalogue([]);});
  }
  catch{if(valid()&&gen===generation){status.textContent='Career records unavailable. Refresh to retry.';status.dataset.covenantAnchor='career-drafted';}}
 }
 refresh.addEventListener('click',()=>void paint());root.addEventListener('lamina-career-reopen',()=>void paint());queueMicrotask(()=>void paint());
}
global.LaminaCareer={render,dashboard};
})(globalThis);
