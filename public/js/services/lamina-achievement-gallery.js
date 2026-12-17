/* Collection presentation only. Verified awards remain authoritative. */
(function(global){
'use strict';
const tiers={poke:'Poké Ball',great:'Great Ball',ultra:'Ultra Ball',master:'Master Ball',cherish:'Cherish Ball',unrated:'Rarity pending'};
const known={A01:'master',A02:'ultra',A03:'ultra',G04:'ultra',G05:'great',G06:'ultra'};
const categories={A:'Offence',B:'Survival',C:'Status',D:'Switching & tempo',E:'Battle interactions',F:'Field & utility',G:'Battle milestones',S:'Secret'};
const rarity=r=>r.secret?'cherish':known[r.id]||'unrated';
const category=r=>r.secret?'Secret':categories[r.id?.[0]]||'Other';
function collection(data,scope='all'){
 const all=Array.isArray(data?.awards)&&!data?.preview?data.awards:[];
 const definitions=(data?.definitions||[]).filter(r=>r&&typeof r.id==='string'&&(!r.secret||all.some(a=>a.achievementId===r.id)));
 const grouped=new Map();for(const a of all){if(!grouped.has(a.achievementId))grouped.set(a.achievementId,[]);grouped.get(a.achievementId).push(a);}
 return definitions.map(r=>{const awards=grouped.get(r.id)||[];return {...r,tier:rarity(r),category:category(r),lifetime:awards,awards:scope==='all'?awards:awards.filter(a=>a.seasonId===scope)};});
}
function filter(items,{query='',category='',tier='',status='all'}={}){
 const q=query.trim().toLowerCase();
 return items.filter(r=>(!q||(r.name+' '+r.description).toLowerCase().includes(q))&&(!category||r.category===category)&&(!tier||r.tier===tier)&&(status==='all'||status==='earned'&&r.awards.length||status==='locked'&&!r.secret&&!r.awards.length||status==='secret'&&r.secret&&r.awards.length));
}
const node=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=String(txt);return x;};
function ball(tier){const b=node('span','lag-ball lag-ball-'+tier);b.setAttribute('aria-hidden','true');b.append(node('span','lag-ball-band'),node('span','lag-ball-centre'));if(tier==='master')b.append(node('span','lag-ball-mark','M'));return b;}
function control(tag,label){const n=node(tag);n.setAttribute('aria-label',label);return n;}
function option(select,label,value){const o=node('option','',label);o.value=value;select.append(o);}
function render(root,data){
 const panel=node('section','panel lag-collection');root.append(panel);
 const head=node('div','lag-heading');head.append(node('span','lag-eyebrow','Coach collection'),node('h2','','Achievements'),node('p','','Your battle legacy, across seasons.'));panel.append(head);
 if(data?.preview)panel.append(node('p','lag-note','Layout preview only. No private coach awards are loaded.'));
 else if(!data?.ready){panel.append(node('p','lag-note','Award records are unavailable. Try refreshing your league data.'));return;}
 const lifetime=collection(data),seasons=new Map();for(const r of lifetime)for(const a of r.lifetime)if(a.seasonId)seasons.set(a.seasonId,a.seasonName||'Season');
 const scope=control('select','Achievement season');option(scope,'Lifetime collection','all');for(const [id,name] of seasons)option(scope,name,id);
 const stats=node('div','lag-summary'),progress=node('div','lag-progress'),summaryText=node('div','lag-progress-copy'),bar=node('progress','lag-progress-bar');bar.setAttribute('aria-label','Standard collection progress');progress.append(summaryText,bar);
 const count=node('div','lag-metrics'),tierStrip=node('div','lag-tier-strip');stats.append(progress,count,tierStrip);panel.append(scope,stats);
 const showcase=node('section','lag-showcase');panel.append(showcase);
 const filters=node('div','lag-filters'),search=control('input','Search achievements');search.type='search';search.placeholder='Search achievements';
 const cat=control('select','Achievement category');option(cat,'All categories','');for(const c of [...new Set(lifetime.map(r=>r.category))])option(cat,c,c);
 const tier=control('select','Achievement rarity');option(tier,'All rarities','');for(const [k,v] of Object.entries(tiers))if(k!=='cherish'||lifetime.some(r=>r.secret))option(tier,v,k);
 filters.append(search,cat,tier);panel.append(filters);
 let status='all';const tabs=node('div','lag-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Achievement state');
 for(const [k,label] of [['all','All'],['earned','Unlocked'],['locked','Locked'],['secret','Secrets']]){if(k==='secret'&&!lifetime.some(r=>r.secret))continue;const b=node('button','',label);b.type='button';b.dataset.status=k;b.addEventListener('click',()=>{status=k;paintCards();});tabs.append(b);}panel.append(tabs);
 const result=node('p','lag-result'),grid=node('div','lag-grid');result.setAttribute('role','status');panel.append(result,grid);
 if(!data?.preview&&!data?.complete)panel.append(node('p','lag-note','Only verified, recorded battles are included. Some achievement calculations may not yet be covered.'));
 if(data?.limited)panel.append(node('p','lag-note','Showing the most recent 1,000 recorded awards; totals may be incomplete.'));
 function openRule(r,trigger){
  const d=node('dialog','lag-dialog');const title=node('h2','',r.name);d.setAttribute('aria-label',r.name);
  const top=node('div','lag-dialog-head'),close=node('button','small-button','Close');close.type='button';close.addEventListener('click',()=>d.close());top.append(ball(r.tier),title,close);
  d.append(top,node('p','lag-note',tiers[r.tier]+' · '+r.category),node('p','',r.description),node('h3','',r.awards.length?'Battle history ('+r.awards.length+')':'Not yet unlocked in this collection'));
  const history=node('div','lag-history');
  for(const a of r.awards){const item=node('div','lag-history-row'),details=[a.seasonName||'Season'];if(a.turn!=null)details.push((a.evidenceKind?'Turn ':'Turns: ')+a.turn);if(a.evidenceSource)details.push(a.evidenceSource);if(a.evidenceValue!=null)details.push(String(a.evidenceValue));item.append(node('strong','',details.join(' · ')),node('small','',a.replayId||'Replay unavailable'));history.append(item);}
  if(!r.awards.length)history.append(node('p','lag-note',data?.preview?'Layout preview.':'No verified award has been recorded for this selection.'));
  d.append(history);document.body.append(d);d.addEventListener('close',()=>{d.remove();if(trigger?.isConnected)trigger.focus();},{once:true});d.showModal();close.focus();
 }
 function makeCard(r,featured=false){
  const b=node('button','lag-card'+(r.awards.length?' is-earned':' is-locked')+(featured?' lag-featured':''));b.type='button';b.dataset.tier=r.tier;b.setAttribute('aria-label',r.name+', '+(r.awards.length?'unlocked '+r.awards.length+' times':'not yet unlocked'));
  const art=node('div','lag-card-art');art.append(ball(r.tier),node('span','lag-card-state',r.awards.length?'×'+r.awards.length:'Locked'));
  b.append(art,node('small','lag-rarity',tiers[r.tier]),node('strong','lag-name',r.name),node('span','lag-description',r.description));b.addEventListener('click',()=>openRule(r,b));return b;
 }
 function paintCards(){
  const items=collection(data,scope.value);
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.status===status));
  const matches=filter(items,{query:search.value,category:cat.value,tier:tier.value,status});matches.sort((a,b)=>Number(!!b.awards.length)-Number(!!a.awards.length)||Object.keys(tiers).indexOf(a.tier)-Object.keys(tiers).indexOf(b.tier)||a.name.localeCompare(b.name));
  result.textContent=matches.length+' achievements';grid.replaceChildren(...matches.map(r=>makeCard(r)));if(!matches.length)grid.append(node('p','lag-note','No achievements match these filters.'));
 }
 function paint(){
  const items=collection(data,scope.value),standard=items.filter(r=>!r.secret),earned=standard.filter(r=>r.awards.length).length,secrets=items.filter(r=>r.secret&&r.awards.length).length;
  summaryText.replaceChildren(node('strong','',earned+' / '+standard.length),node('span','',standard.length?Math.floor(100*earned/standard.length)+'% standard collection':'No standard achievements'));
  bar.max=Math.max(1,standard.length);bar.value=earned;
  count.replaceChildren();for(const [label,value] of [['Awards earned',items.reduce((n,r)=>n+r.awards.length,0)],['Secrets discovered',secrets]]){const x=node('div','lag-stat');x.append(node('strong','',value),node('small','',label));count.append(x);}
  tierStrip.replaceChildren();for(const [k,label] of Object.entries(tiers)){const list=items.filter(r=>r.tier===k);if(!list.length)continue;const x=node('button','lag-tier');x.type='button';x.append(ball(k),node('span','',label),node('strong','',list.filter(r=>r.awards.length).length+' / '+list.length));x.addEventListener('click',()=>{tier.value=k;status='all';paintCards();});tierStrip.append(x);}
  const featured=items.filter(r=>r.awards.length).sort((a,b)=>({cherish:5,master:4,ultra:3,great:2,poke:1,unrated:0}[b.tier]-{cherish:5,master:4,ultra:3,great:2,poke:1,unrated:0}[a.tier])||b.awards.length-a.awards.length||a.name.localeCompare(b.name)).slice(0,5);
  showcase.replaceChildren(node('h3','','Collection highlights'),node('p','lag-note','Up to five unlocked achievements from this collection.'));
  const f=node('div','lag-feature-grid');for(const r of featured)f.append(makeCard(r,true));for(let i=featured.length;i<5;i++)f.append(node('div','lag-empty-slot','Not yet unlocked'));showcase.append(f);paintCards();
 }
 for(const n of [search,cat,tier])n.addEventListener(n===search?'input':'change',paintCards);scope.addEventListener('change',paint);paint();
}
const api={tiers,rarity,category,collection,filter,render};
global.LaminaAchievementGallery=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
