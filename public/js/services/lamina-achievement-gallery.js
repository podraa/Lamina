/* Collection presentation only. Verified awards remain authoritative. */
(function(global){
'use strict';
const tiers={poke:'Poké Ball',great:'Great Ball',ultra:'Ultra Ball',master:'Master Ball',cherish:'Cherish Ball',unrated:'Rarity pending'};
const categories={A:'Offence',B:'Survival',C:'Status',D:'Switching & tempo',E:'Battle interactions',F:'Field & utility',G:'Battle milestones',S:'Secret'};
// Curated release tiers: distinguish routine/accessible actions, meaningful
// milestones, demanding combinations, and exceptional battle outcomes.
// Observed frequency informs review but is not the sole measure of difficulty.
const rarityGroups=Object.freeze({
 "poke": [
  "A04",
  "A07",
  "A09",
  "B01",
  "B10",
  "C12",
  "D06",
  "D07",
  "D08",
  "E01",
  "E02",
  "E03",
  "E05",
  "E08",
  "E09",
  "E12",
  "E16",
  "E18",
  "E10",
  "F07",
  "F09",
  "F10",
  "G07",
  "G09"
 ],
 "great": [
  "A02",
  "A03",
  "A06",
  "A08",
  "B02",
  "B05",
  "B06",
  "B08",
  "B09",
  "C01",
  "C05",
  "C08",
  "C10",
  "D01",
  "D02",
  "D03",
  "D09",
  "D10",
  "E04",
  "E11",
  "E17",
  "E20",
  "F01",
  "G04",
  "G05",
  "G11"
 ],
 "ultra": [
  "F02",
  "F06",
  "C06",
  "C07",
  "G01",
  "B03",
  "B04",
  "B07",
  "A05",
  "A10",
  "G12",
  "C09",
  "D04",
  "D05",
  "E07",
  "E19",
  "F11",
  "F03",
  "F04",
  "F05"
 ],
 "master": [
  "A01",
  "A12",
  "G02",
  "G03",
  "G06",
  "F08",
  "G10"
 ]
});
const assigned=new Map(Object.entries(rarityGroups).flatMap(([tier,ids])=>ids.map(id=>[id,tier])));
const rarity=r=>r.secret?'cherish':assigned.get(r.id)||'unrated';
 function showcaseSelection(items,ids){
  const available=new Map(items.filter(r=>r.lifetime.length).map(r=>[r.id,r]));
  return Array.isArray(ids)?[...new Set(ids)].filter(id=>available.has(id)).slice(0,5):null;
 }
const category=r=>r.source==='discovery'?'Discoveries':r.secret?'Secret':categories[r.id?.[0]]||'Other';
function collection(data,scope='all'){
 const all=Array.isArray(data?.awards)&&!data?.preview?data.awards:[];
 const definitions=(data?.definitions||[]).filter(r=>r&&typeof r.id==='string'&&(!r.secret||all.some(a=>a.achievementId===r.id))&&(scope==='all'||r.source!=='discovery'));
 const grouped=new Map();for(const a of all){if(!grouped.has(a.achievementId))grouped.set(a.achievementId,[]);grouped.get(a.achievementId).push(a);}
 return definitions.map(r=>{const awards=grouped.get(r.id)||[];return {...r,tier:rarity(r),category:category(r),lifetime:awards,awards:scope==='all'?awards:awards.filter(a=>a.seasonId===scope)};});
}
function filter(items,{query='',category='',tier='',status='all'}={}){
 const q=query.trim().toLowerCase();
 return items.filter(r=>(!q||(r.name+' '+r.description).toLowerCase().includes(q))&&(!category||r.category===category)&&(!tier||r.tier===tier)&&(status==='all'||status==='earned'&&r.awards.length||status==='locked'&&!r.secret&&!r.awards.length||status==='secret'&&r.secret&&r.awards.length));
}
const node=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=String(txt);return x;};
function ball(tier){const b=node('span','lag-ball lag-ball-'+tier);b.setAttribute('aria-hidden','true');b.append(node('span','lag-ball-band'),node('span','lag-ball-centre'));if(tier==='master')b.append(node('span','lag-ball-mark','M'));return b;}
// Launch examples are public standard rules only; rarity is shared with
// the collection rather than duplicated in the announcement.
function spotlightContent(spotlight,{preview=false}={}){
 const content=node('div','release-spotlight-content');
 const heading=node('header','release-spotlight-heading'),kicker=node('p','release-spotlight-kicker',preview?'Admin preview · New feature':'New collection');
 const h=node('h2','',spotlight.title);h.id='releaseSpotlightTitle';
 heading.append(kicker,h,node('p','release-spotlight-copy',spotlight.description));content.append(heading);
 const summary=node('div','release-spotlight-summary'),count=node('div','release-spotlight-count');
 count.append(node('strong','',assigned.size),node('span','','standard achievements'));
 const discovery=node('div','release-spotlight-discovery');discovery.append(node('span','release-spotlight-mystery','?'),node('span','','Hidden challenges to discover'));summary.append(count,discovery);content.append(summary);
 const examples=node('div','release-spotlight-examples');examples.setAttribute('aria-label','Example achievements');
 for(const [id,name,detail] of [['A09','Turn-one KO','Score a KO on turn one'],['G04','Speedrun Any%','Win in under 10 turns'],['G01','Perfect victory','Win 6–0'],['A01','Six-KO sweep','One Pokémon earns six KOs']]){
  const tier=rarity({id}),tile=node('div','release-spotlight-example');tile.dataset.tier=tier;
  const top=node('div','release-spotlight-example-top');top.append(ball(tier),node('small','release-spotlight-tier',tiers[tier]));
  tile.append(top,node('strong','',name),node('small','release-spotlight-rule',detail));examples.append(tile);
 }
 content.append(node('p','release-spotlight-section-label','A few challenges to collect'),examples,node('p','release-spotlight-footer','Starts with this season. Your collection carries forward.'));
 return content;
}
function control(tag,label){const n=node(tag);n.setAttribute('aria-label',label);return n;}
function option(select,label,value){const o=node('option','',label);o.value=value;select.append(o);}
// Recent battle ordering uses the numeric Showdown replay identifier, not
// the backfill timestamp (which is not the date an achievement was earned).
function recentDiscoveries(items){
 return items.filter(r=>r.source==='discovery'&&r.awards.length).sort((a,b)=>(b.awards[0].earnedAt||0)-(a.awards[0].earnedAt||0)||a.id.localeCompare(b.id));
}
function recentBattles(items){
 const groups=new Map();
 for(const r of items)for(const award of r.awards){
  if(typeof award.replayId!=='string')continue;
  if(!groups.has(award.replayId))groups.set(award.replayId,{replayId:award.replayId,season:award.seasonName||'Season',entries:[]});
  groups.get(award.replayId).entries.push({...r,awards:[award]});
 }
 const number=id=>Number(id.match(/-(\d+)$/)?.[1]||0);
 return [...groups.values()].sort((a,b)=>number(b.replayId)-number(a.replayId)||a.replayId.localeCompare(b.replayId));
}
const pageSize=16;
function collectionPage(items,page=0){const pages=Math.max(1,Math.ceil(items.length/pageSize));const index=Math.max(0,Math.min(pages-1,Math.trunc(Number(page)||0)));return {page:index,pages,items:items.slice(index*pageSize,(index+1)*pageSize)};}
function render(root,data,{loadShowcase,saveShowcase}={}){
 const panel=node('section','panel lag-collection lag-game');root.append(panel);
 const head=node('div','lag-heading');const title=node('div','lag-title');title.append(node('span','lag-eyebrow','Coach collection'),node('h2','','Achievements'));head.append(title);
 if(data?.preview)panel.append(node('p','lag-note','Layout preview only. No private coach awards are loaded.'));
 else if(!data?.ready){panel.append(head,node('p','lag-note','Award records are unavailable. Try refreshing your league data.'));return;}
 const lifetime=collection(data),seasons=new Map();for(const r of lifetime)for(const a of r.lifetime)if(a.seasonId)seasons.set(a.seasonId,a.seasonName||'Season');
 const scope=control('select','Achievement season');option(scope,'Lifetime','all');for(const [id,name] of seasons)option(scope,name,id);head.append(scope);panel.append(head);
 const stats=node('div','lag-summary'),summaryText=node('div','lag-progress-copy'),bar=node('progress','lag-progress-bar');bar.setAttribute('aria-label','Standard collection progress');
 const count=node('div','lag-metrics');stats.append(summaryText,bar,count);panel.append(stats);
 const nav=node('div','lag-screen-nav');nav.setAttribute('role','group');nav.setAttribute('aria-label','Achievement views');panel.append(nav);
 const collectionView=node('section','lag-screen'),recentView=node('section','lag-screen'),showcase=node('section','lag-screen');panel.append(collectionView,recentView,showcase);
 let view='collection',status='all',page=0,pinned=null,pinsReady=false,loadingPins=false;
 const filters=node('div','lag-filters'),search=control('input','Search achievements');search.type='search';search.placeholder='Find an achievement';
 const filterDetails=node('details','lag-filter-details');filterDetails.append(node('summary','','Filters'));
 const cat=control('select','Achievement category');option(cat,'All categories','');for(const c of [...new Set(lifetime.map(r=>r.category))])option(cat,c,c);
 const tier=control('select','Achievement rarity');option(tier,'All rarities','');for(const [k,v] of Object.entries(tiers))if(k!=='cherish'||lifetime.some(r=>r.secret))option(tier,k==='unrated'?'Unranked':v,k);
 const filterBody=node('div','lag-filter-body');filterBody.append(cat,tier);filterDetails.append(filterBody);
 filters.append(search,filterDetails);collectionView.append(filters);
 const tabs=node('div','lag-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Achievement state');
 for(const [k,label] of [['all','All'],['earned','Unlocked'],['locked','Locked'],['secret','Secrets']]){if(k==='secret'&&!lifetime.some(r=>r.secret))continue;const b=node('button','',label);b.type='button';b.dataset.status=k;b.addEventListener('click',()=>{status=k;page=0;paintCards();});tabs.append(b);}collectionView.append(tabs);
 const tools=node('div','lag-list-tools'),result=node('p','lag-result');result.setAttribute('role','status');const pager=node('div','lag-pager');tools.append(result,pager);collectionView.append(tools);
 const grid=node('div','lag-grid');collectionView.append(grid);const bottomPager=node('div','lag-pager lag-pager-bottom');collectionView.append(bottomPager);
 const notice=node('details','lag-disclosure');notice.append(node('summary','','About this collection'),node('p','lag-note','Your collection begins with the season achievements were introduced. Verified live-earned awards carry forward into future seasons; earlier archive tests do not count. Secret achievements appear only after discovery and are excluded from standard completion. Archive discoveries belong to your account and appear in Lifetime, not individual seasons. Rarity reflects difficulty.'));
 if(!data?.preview&&!data?.complete)notice.append(node('p','lag-note','Only verified, recorded battles are included. Some achievement calculations may not yet be covered.'));
 if(data?.limited)notice.append(node('p','lag-note','Showing the most recent 1,000 recorded awards; totals may be incomplete.'));panel.append(notice);
 function openRule(r,trigger){
  const d=node('dialog','lag-dialog');const title=node('h2','',r.name);d.setAttribute('aria-label',r.name);
  const top=node('div','lag-dialog-head'),close=node('button','small-button','Close');close.type='button';close.addEventListener('click',()=>d.close());top.append(ball(r.tier),title,close);
  d.append(top,node('p','lag-note',tiers[r.tier]+' · '+r.category),node('p','',r.description),node('h3','',r.awards.length?(r.source==='discovery'?'Discovery recorded':'Battle history ('+r.awards.length+')'):'Not yet unlocked in this collection'));
  const history=node('div','lag-history');
  for(const a of r.awards){
   const item=node('div','lag-history-row');
   if(a.source==='discovery'){item.append(node('strong','','Archive discovery'),node('small','',Number.isFinite(a.earnedAt)?'Discovered '+new Date(a.earnedAt).toLocaleDateString():'Discovery date unavailable'));history.append(item);continue;}
   const details=[a.seasonName||'Season'];
   if(a.turn!=null)details.push((a.evidenceKind?'Turn ':'Turns: ')+a.turn);if(a.evidenceSource)details.push(a.evidenceSource);if(a.evidenceValue!=null)details.push(String(a.evidenceValue));
   item.append(node('strong','',details.join(' · ')),node('small','',a.replayId||'Replay unavailable'));
   if(/^[a-z0-9][a-z0-9-]*-\d+$/i.test(a.replayId||'')){const link=node('a','lag-replay-link','Open replay');link.href='https://replay.pokemonshowdown.com/'+encodeURIComponent(a.replayId);link.target='_blank';link.rel='noopener noreferrer';item.append(link);}
   history.append(item);
  }
  if(!r.awards.length)history.append(node('p','lag-note',data?.preview?'Layout preview.':'No verified award has been recorded for this selection.'));
  d.append(history);document.body.append(d);d.addEventListener('close',()=>{d.remove();if(trigger?.isConnected)trigger.focus();},{once:true});d.showModal();close.focus();
 }
 function makeCard(r){
  const b=node('button','lag-card'+(r.awards.length?' is-earned':' is-locked'));b.type='button';b.dataset.tier=r.tier;b.setAttribute('aria-label',r.name+', '+(r.awards.length?'unlocked '+r.awards.length+' times':'not yet unlocked'));
  const copy=node('div','lag-card-copy');copy.append(node('strong','lag-name',r.name),node('span','lag-description',r.description));b.title=tiers[r.tier];
  const state=node('div','lag-card-meta');state.append(node('span','lag-card-state',r.awards.length?(r.source==='discovery'?'Unlocked':'×'+r.awards.length):'Locked'),node('span','lag-chevron','›'));
  b.append(ball(r.tier),copy,state);b.addEventListener('click',()=>openRule(r,b));return b;
 }
 function pagination(target,p,scroll=false){
  target.replaceChildren();if(p.pages<=1)return;
  const prev=node('button','','‹'),next=node('button','','›');prev.type=next.type='button';prev.disabled=p.page===0;next.disabled=p.page===p.pages-1;prev.setAttribute('aria-label','Previous achievements page');next.setAttribute('aria-label','Next achievements page');
  function turn(delta){page=p.page+delta;paintCards();if(scroll)tools.scrollIntoView({block:'start',behavior:'instant'});}
  prev.addEventListener('click',()=>turn(-1));next.addEventListener('click',()=>turn(1));target.append(prev,node('span','',p.page+1+' / '+p.pages),next);
 }
 function paintCards(){
  const items=collection(data,scope.value);
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.status===status));
  const matches=filter(items,{query:search.value,category:cat.value,tier:tier.value,status});
  matches.sort((a,b)=>Number(!!b.awards.length)-Number(!!a.awards.length)||a.name.localeCompare(b.name));
  const p=collectionPage(matches,page);page=p.page;
  result.textContent=matches.length+' achievements';grid.replaceChildren(...p.items.map(makeCard));if(!matches.length)grid.append(node('p','lag-note','No achievements match these filters.'));
  pagination(pager,p);pagination(bottomPager,p,true);
 }
 function paintRecent(items){
  const groups=recentBattles(items).slice(0,8),discoveries=recentDiscoveries(items);recentView.replaceChildren();
  if(discoveries.length){recentView.append(node('h3','','Recent discoveries'));for(const r of discoveries.slice(0,8))recentView.append(makeCard(r));}
  recentView.append(node('h3','','Recent battles'),node('p','lag-note','Unlocks from your latest replay IDs.'));
  for(const g of groups){const section=node('section','lag-recent-group'),head=node('div','lag-recent-head');head.append(node('strong','',g.season),node('small','',g.replayId));section.append(head,...g.entries.map(makeCard));recentView.append(section);}
  if(!groups.length)recentView.append(node('p','lag-note','No verified battle awards in this collection.'));
 }
 function editShowcase(trigger){
  if(!pinsReady||!saveShowcase||data?.preview)return;
  const eligible=lifetime.filter(r=>r.lifetime.length).sort((a,b)=>a.name.localeCompare(b.name));
  const draft=[...(pinned??automatic(lifetime).map(r=>r.id))];
  const d=node('dialog','lag-dialog lag-pin-dialog');d.setAttribute('aria-label','Edit showcase');
  const head=node('div','lag-dialog-head'),cancel=node('button','small-button','Cancel');cancel.type='button';cancel.addEventListener('click',()=>d.close());head.append(node('h2','','Choose your favourites'),cancel);
  const counter=node('p','lag-note'),choices=node('div','lag-pin-choices'),message=node('p','lag-note');message.setAttribute('role','status');
  const save=node('button','primary-action','Save showcase');save.type='button';
  function draw(){counter.textContent=draft.length+' / 5 selected';choices.replaceChildren();for(const r of eligible){const x=node('button','lag-pin-choice');x.type='button';const index=draft.indexOf(r.id);x.setAttribute('aria-pressed',String(index>=0));x.disabled=index<0&&draft.length>=5;x.append(ball(r.tier),node('span','',r.name),node('strong','',index>=0?String(index+1):'+'));x.addEventListener('click',()=>{const n=draft.indexOf(r.id);if(n>=0)draft.splice(n,1);else if(draft.length<5)draft.push(r.id);draw();});choices.append(x);}}
  let saving=false;
  save.addEventListener('click',async()=>{if(saving)return;saving=true;save.disabled=cancel.disabled=true;choices.inert=true;message.textContent='Saving…';try{await saveShowcase([...draft]);pinned=[...draft];d.close();if(panel.isConnected)paintShowcase();}catch{message.textContent='Could not save. Your previous showcase is unchanged.';saving=false;save.disabled=cancel.disabled=false;choices.inert=false;}});
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});d.append(head,counter,choices,message,save);document.body.append(d);d.addEventListener('close',()=>{d.remove();if(trigger.isConnected)trigger.focus();},{once:true});draw();d.showModal();
 }
 function automatic(items){return items.filter(r=>r.awards.length).sort((a,b)=>({cherish:5,master:4,ultra:3,great:2,poke:1,unrated:0}[b.tier]-{cherish:5,master:4,ultra:3,great:2,poke:1,unrated:0}[a.tier])||b.awards.length-a.awards.length||a.name.localeCompare(b.name)).slice(0,5);}
 function paintShowcase(){
  // Favourites are lifetime achievements, even while browsing a season.
  const byId=new Map(lifetime.map(r=>[r.id,r]));
  const featured=pinned===null?automatic(lifetime):pinned.map(id=>byId.get(id)).filter(r=>r?.lifetime.length);
  const head=node('div','lag-showcase-head');head.append(node('h3','','Your showcase'));
  if(saveShowcase&&!data?.preview){const edit=node('button','small-button',pinsReady?'Edit showcase':'Load preferences');edit.type='button';edit.disabled=loadingPins;edit.addEventListener('click',()=>pinsReady?editShowcase(edit):void hydratePins());head.append(edit);}
  showcase.replaceChildren(head,node('p','lag-note',pinned===null?'Lifetime highlights. Choose up to five unlocked favourites.':'Your selected lifetime favourites.'));
  if(loadingPins)showcase.append(node('p','lag-note','Loading saved showcase…'));
  const f=node('div','lag-feature-grid');for(const r of featured)f.append(makeCard(r));if(!featured.length)f.append(node('p','lag-note',pinned!==null?'No favourites selected. Edit your showcase to add them.':'Unlock achievements to fill your showcase.'));showcase.append(f);
 }
 async function hydratePins(){if(!loadShowcase||loadingPins||data?.preview)return;loadingPins=true;paintShowcase();try{const ids=await loadShowcase();if(!panel.isConnected)return;pinned=showcaseSelection(lifetime,ids);pinsReady=true;}catch{pinsReady=false;}finally{loadingPins=false;if(panel.isConnected)paintShowcase();}}
 function setView(next){
  view=next;collectionView.hidden=view!=='collection';recentView.hidden=view!=='recent';showcase.hidden=view!=='showcase';
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.view===view));
 }
 for(const [k,label] of [['collection','Collection'],['recent','Recent'],['showcase','Showcase']]){const b=node('button','',label);b.type='button';b.dataset.view=k;b.addEventListener('click',()=>setView(k));nav.append(b);}
 function paint(){
  const items=collection(data,scope.value),standard=items.filter(r=>!r.secret),earned=standard.filter(r=>r.awards.length).length,secrets=items.filter(r=>r.secret&&r.awards.length).length;
  summaryText.replaceChildren(node('strong','',earned+' / '+standard.length+' unlocked'),node('span','',standard.length?Math.floor(100*earned/standard.length)+'%':'0%'));
  bar.max=Math.max(1,standard.length);bar.value=earned;
  count.replaceChildren(node('span','',items.reduce((n,r)=>n+r.awards.length,0)+' total awards'),node('span','',secrets+' secrets discovered'));
  paintCards();paintRecent(items);paintShowcase();setView(view);
 }
 for(const n of [search,cat,tier])n.addEventListener(n===search?'input':'change',()=>{page=0;paintCards();});scope.addEventListener('change',()=>{page=0;paint();});paint();if(loadShowcase&&!data?.preview)void hydratePins();
}
const api={tiers,rarity,category,collection,filter,collectionPage,recentBattles,recentDiscoveries,showcaseSelection,spotlightContent,render};
global.LaminaAchievementGallery=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
