// Synthetic layout fixtures. Render actual collection components, not production account data.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
const workspace=await readFile('public/js/pages/lamina-workspace.js','utf8');
const workspaceHtml=await readFile('public/lamina-workspace.html','utf8');
const chromeMarkup=workspaceHtml.match(/<header class="site-header"[\s\S]*?<\/header>/)?.[0]+'\n'+workspaceHtml.match(/<nav class="mobile-dock"[\s\S]*?<\/nav>/)?.[0];
const start=workspace.indexOf('let discoveryMarkRevision=0,'),end=workspace.indexOf('function renderHome(',start);
if(start<0||end<=start)throw Error('archive rendering missing');
const socialStart=workspace.indexOf('function renderSocialHub('),socialEnd=workspace.indexOf('function renderRosters(',socialStart);
if(socialStart<0||socialEnd<=socialStart)throw Error('social rendering missing');
const css=['lamina-workspace','lamina-achievement-gallery','lamina-career','lamina-achievement-analytics','lamina-user-analytics','lamina-achievement-celebrations','lamina-collection-polish','lamina-career-history','lamina-spirit'];
const js=['lamina-achievement-gallery','lamina-career','lamina-achievement-analytics','lamina-user-analytics','lamina-achievement-celebrations','lamina-career-history','lamina-spirit-ui'];
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+css.map(x=>'<link rel="stylesheet" href="/css/pages/'+x+'.css">').join('')+'<style>#root{width:min(calc(100% - 24px),1060px);margin:12px auto 40px;display:grid;gap:16px;min-width:0}#root>section{min-width:0}#root>section>h2{margin:0 0 12px;font-size:1.2rem}</style></head><body data-theme="trainer"><main id="root"></main>'+js.map(x=>'<script src="/js/services/'+x+'.js"></script>').join('')+'<script src="/archive.js"></script><script src="/fixture.js"></script></body></html>';
const fixture=String.raw`
const el=(tag,cls,copy)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(copy!==undefined)n.textContent=copy;return n;};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const btn=(copy,fn,cls='small-button')=>{const b=el('button',cls,copy);b.type='button';b.addEventListener('click',fn);return b;};
const card=(title,body)=>{const panel=el('section','panel');panel.append(append(el('div','panel-title'),el('h3','',title)));if(body!==undefined)panel.append(el('p','subtitle',body));return {panel};};
const heading=(title,subtitle)=>append(el('header','view-header'),el('h2','',title),el('p','',subtitle));
let socialRefresh=0;const refreshView=()=>socialRefresh++;
const currentScope=()=> 'test',discoveryAllowed=()=>true,canSiteAdmin=()=>true,s={view:'site-admin',leagueId:'test'},safeMsg=e=>e.message,discoveryPath='/archive',discoveryAdminPath='/admin',renderedViews=new Map(),readCache=new Map(),checkAchievementCelebrations=()=>{};
let lakeEquipped=false,fixtureSpirit=null;const spiritUI=window.LaminaSpiritUI,spiritThemeId='threefold-spirit',activeAssignment=()=>({franchiseName:'Example franchise'}),setTheme=value=>{s.theme=value;document.body.dataset.spiritTheme=String(value===spiritThemeId);};
const fetchPreferences=async()=>({lakeGuardianUnlocked:true,lakeGuardian:lakeEquipped,spirit:fixtureSpirit,theme:s.theme}),persistPreference=async p=>{if(Object.hasOwn(p,'lakeGuardian'))lakeEquipped=p.lakeGuardian;if(fixtureSpirit){if(Object.hasOwn(p,'spiritCrest'))fixtureSpirit.crest=p.spiritCrest;if(Object.hasOwn(p,'spiritBanner'))fixtureSpirit.banner=p.spiritBanner;if(Object.hasOwn(p,'spiritTitle'))fixtureSpirit.title=p.spiritTitle;if(Object.hasOwn(p,'spiritShareAnchors'))fixtureSpirit.shareAnchors=p.spiritShareAnchors;if(p.theme)s.theme=p.theme;}return {saved:true};};
let archive={ready:true,collection:[{mark:'layers',kind:'artifact',name:'Sample layered artifact',description:'An example recovered from an archive trail.',claimedAt:'2026-12-15T00:00:00Z'},{mark:'page',kind:'artifact',name:'Sample restored page',description:'A second example for longer text and responsive spacing.',claimedAt:'2026-12-16T00:00:00Z'},{mark:'visitor',kind:'event artifact',name:'Sample visitor artifact',description:'A recovered artifact from a limited discovery window.',claimedAt:'2026-12-17T00:00:00Z'}],trail:{stage:1,hint:'A sample clue; this fixture contains no actual answers.'},event:{hint:'A sample time-limited puzzle.',endsAt:'2026-12-24T12:00:00Z'}};
const childrenEmpty=()=>{};
let markFails=true,opened=false,nextPlaces=['home'];const uiState=()=>({}),setView=v=>{opened=v==='my-team'},$=id=>document.getElementById(id==='viewRoot'?'root':id);
const discoveryRequest=async (path,payload)=>{if(path==='/archive?view=marks')return {ready:true,places:nextPlaces};if(payload?.action==='inspect'){if(markFails)throw Error('Archive request unavailable');nextPlaces=['stats'];return {message:'A sample fragment was recovered.'};}return path==='/archive'?archive:{ready:true,extendedReady:true,otherAccountProgress:{layer:{started:6,ready:4,claimed:3},lostPage:{started:2,ready:1,claimed:1},anomaly:{attempted:3,claimed:2},visitor:{started:2,ready:1,claimed:1}},events:[{title:'Example event',hours:72,active:true,endsAt:'2026-12-24T12:00:00Z'},{title:'Another example',hours:48,active:false}]};};
const check=(v,msg)=>{if(!v)throw Error(msg)};
(async()=>{
 const root=document.getElementById('root'),params=new URLSearchParams(location.search),screen=params.get('screen');
 if(params.get('theme')==='clubhouse')document.body.dataset.theme='clubhouse';
 const group=title=>{const p=el('section','panel');p.append(el('h2','',title));root.append(p);return p;};
 const wait=()=>new Promise(r=>setTimeout(r,100));
 const career={totals:{games:17,wins:11,losses:6,winRate:64.7,championships:1,discovered:8,drafted:3,used:2,defeated:5},history:[{name:'Season 1',teams:['A longer franchise name'],games:17,wins:11,losses:6,champion:true}],partial:true,legacyCount:1,quirks:[{name:'Creature of habit',description:'Your most-used Pokémon has entered many of your verified battles.'}],trophies:[{name:'League champion',description:'Season 1 · Example franchise',earned:true,kind:'championship'},{name:'Veteran',description:'Win 25 verified battles',value:11,target:25,earned:false,kind:'milestone'}],pokemon:['Pikachu','Iron Jugulis','Charizard-Mega-Y','Samurott-Hisui','Garchomp','Gastrodon','Corviknight','Mamoswine'].map((name,i)=>({formId:name.toLowerCase(),name,drafted:i<3?1:0,used:i<2?5:0,defeated:i>=3?1:0,kills:2,deaths:1,seasons:['Season 1']}))};
 if(screen==='archive'){
  const marks=el('div');root.append(marks);
  for(const place of ['home','stats','history'])appendDiscoveryMark(marks,place);
  const row=place=>marks.querySelector('[data-discovery-place="'+place+'"]'),mark=row('home').querySelector('.archive-inspect-mark');
  const shown=place=>row(place).getBoundingClientRect().height>0&&!row(place).querySelector('.archive-inspect-mark').hidden;
  check(!shown('home')&&!shown('stats')&&!shown('history')&&mark.disabled,'unverified marks must not be clickable');
  await refreshDiscoveryMarks();check(shown('home')&&!shown('stats')&&!shown('history'),'only the current mark is visible');
  mark.click();await wait();check(row('home').textContent.includes('Could not inspect this mark')&&row('home').textContent.includes('Archive request unavailable')&&!mark.disabled,'mark failure is visible and retryable');
  markFails=false;mark.click();await wait();check(row('home').textContent.includes('A sample fragment was recovered')&&mark.hidden&&mark.disabled&&shown('stats')&&!shown('history'),'success removes consumed mark and unlocks only next mark');
  row('home').querySelector('.archive-open-collection').click();check(opened,'discovery shortcut opens own collection');
  await refreshDiscoveryMarks();check(!shown('home')&&row('home').hidden&&shown('stats')&&!shown('history'),'cached panel must hide consumed marks');
  nextPlaces=[];await refreshDiscoveryMarks();check(!shown('home')&&!shown('stats')&&!shown('history'),'answer-ready stage must not show unrelated marks');marks.remove();
  const slot=el('section');root.append(slot);
  showCovenantFieldwork({stage:1,trial:'Knowledge',total:13,locationHint:'A synthetic field clue.',notes:[{place:'stats-records',slot:'record-longest',record:'sample-record',proof:'case-0',title:'Sample margin',text:'A synthetic field account.'}],casebook:[]},{scope:'test',revision:discoveryMarkRevision,practice:null});
  check(!root.querySelector('[data-covenant-embedded]'),'field note appeared before the right content was opened');
  slot.dataset.covenantAnchor='record-longest';await wait();check(slot.querySelector('[data-covenant-embedded]')&&!root.querySelector('.spirit-record-register'),'field note not embedded in matching site content');
  delete slot.dataset.covenantAnchor;await wait();check(!slot.querySelector('[data-covenant-embedded]'),'field note remained after leaving its content');
  clearCovenantFieldwork();slot.remove();
  const p=el('div');root.append(p);renderDiscoveries(p);await wait();
  check(p.querySelectorAll('.archive-artifact').length===3,'archive artifacts missing');check(p.querySelectorAll('.archive-trail').length===2,'active clues missing');check(p.textContent.includes('Current trace')&&p.textContent.includes('Time-limited traces'),'permanent and timed clues should be separated');
  check(p.querySelector('.archive-answer input').getBoundingClientRect().height>=44,'answer field too small');check(!p.textContent.includes('unearned'),'unearned content exposed');
  const empty=el('div');root.append(empty);archive={ready:true,collection:[]};renderDiscoveries(empty);await wait();check(empty.querySelector('.archive-empty'),'empty archive missing');check(!empty.textContent.includes('spectrum of honours')&&!empty.textContent.includes('Trial of the Lake Guardians')&&!empty.textContent.includes('Begin the covenant'),'locked puzzle must be hidden until eligible');empty.remove();
  const cipher=el('div');root.append(cipher);archive={ready:true,collection:[],originCipher:{stage:1,total:4,title:'Sample reflection',hint:'A sample cipher clue.'}};renderDiscoveries(cipher);await wait();check(cipher.textContent.includes('Trial of the Lake Guardians · 2 / 4')&&cipher.querySelector('.archive-answer input'),'eligible cipher clue missing');cipher.remove();
  const ordered=el('div');root.append(ordered);archive={ready:true,collection:[],originCipher:{stage:1,total:4,title:'Example legacy clue',hint:'Resume the current trial.'},spirit:{available:true,started:false}};renderDiscoveries(ordered);await wait();check(ordered.querySelectorAll('.archive-answer input').length===1&&!ordered.textContent.includes('Begin the covenant'),'finish current permanent quest before showing another');ordered.remove();
  const reward=el('div');root.append(reward);archive={ready:true,collection:[{id:'origin-cipher',name:'Covenant of the Lakes',mark:'origin',kind:'artifact',description:'The three lake seals, united.',claimedAt:'2026-12-21T00:00:00Z'}]};renderDiscoveries(reward);await wait();
  check(reward.querySelectorAll('.lake-covenant-seal').length===3&&reward.textContent.includes('Keeper of the Three Lakes'),'prestige reward missing');
  const equip=[...reward.querySelectorAll('button')].find(x=>x.textContent==='Equip title and banner');check(equip&&!equip.disabled,'equip unavailable');equip.click();await wait();check(lakeEquipped&&equip.textContent==='Unequip title and banner','equip failed');equip.click();await wait();check(!lakeEquipped&&equip.textContent==='Equip title and banner','unequip failed');
  const events=el('div');root.append(events);renderDiscoveryEventAdmin(events);await wait();check(events.querySelectorAll('.archive-event').length===2,'missing event states');check(events.textContent.includes('Excludes your own account')&&events.textContent.includes('6 started · 4 reached answer · 3 collected'),'other-account progress missing');
 }else if(screen==='spirit'){
  document.body.dataset.spiritTheme='true';s.theme=spiritThemeId;
  const themed=el('div','view-content'),mast=heading('Season overview','Example season');themed.append(mast);root.append(themed);check(getComputedStyle(mast).backgroundImage.includes('lake.webp'),'earned theme scenic masthead missing');check(getComputedStyle(mast).borderLeftWidth==='3px','earned theme gold inlay missing');document.body.removeAttribute('data-spirit-theme');check(!getComputedStyle(mast).backgroundImage.includes('lake.webp'),'theme skin leaked into ordinary palettes');document.body.dataset.spiritTheme='true';
  const palettes=spiritUI.PALETTES;check(palettes.map(x=>x.name).join('|')==='Onyx Black|Ivory White|Crimson Verity','prestige choices must be black, white and crimson');
  const variants=el('div','view-content');root.append(variants);const colors=new Set();
  for(const t of palettes){document.body.dataset.spiritVariant=t.variant;const sample=spiritUI.themeSample(t);variants.append(sample);const styles=getComputedStyle(sample);colors.add(styles.backgroundColor);const art='/assets/cosmetics/covenant/v3/'+(t.variant==='crimson'?'gold':t.variant)+'-lake.webp';check(getComputedStyle(mast).backgroundImage.includes(art)&&getComputedStyle(sample.querySelector('.spirit-theme-sample-mast')).backgroundImage.includes(art),'variant must use its own original artwork');const artwork=new Image();artwork.src=art;await artwork.decode();check(artwork.naturalWidth>=1200,'variant artwork unavailable');check(sample.querySelectorAll('.spirit-theme-sample-metric').length===3,'prestige preview needs realistic workspace metrics');check(getComputedStyle(mast.querySelector('h2')).color=== (t.variant==='ivory'?'rgb(32, 38, 44)':t.variant==='onyx'?'rgb(241, 242, 244)':'rgb(248, 239, 244)'),'prestige masthead text must match its palette');}
  check(colors.size===3&&colors.has('rgb(243, 242, 239)'),'distinct light and dark surfaces missing');delete document.body.dataset.spiritVariant;variants.remove();
  const p=group('Covenant collection');fixtureSpirit={unlocked:true,titles:['acuity-title','verity-title','valor-title','guardian-title'],title:'guardian-title',crest:true,banner:true,shareAnchors:false,anchors:['Milotic','Alakazam','Lucario']};
  archive={ready:true,collection:[{id:'spirit-acuity',name:'Seal of Acuity',mark:'acuity',kind:'spirit seal',description:'Knowledge recognised.',claimedAt:'2026-12-21T00:00:00Z'},{id:'covenant-of-spirit-v2',name:'Covenant of Spirit',mark:'spirit',kind:'artifact',description:'The seals united.',claimedAt:'2026-12-21T00:00:00Z'}],spirit:{completed:true,anchors:fixtureSpirit.anchors}};
  renderDiscoveries(p);await wait();check(p.querySelector('.spirit-banner')&&p.querySelector('.spirit-crest')&&p.textContent.includes('Guardian of the Three Lakes'),'covenant display missing');
  fixtureSpirit.themeChoiceRequired=true;const chooser=el('section');root.append(chooser);renderSpiritAppearance(chooser);await wait();check(chooser.querySelectorAll('.spirit-theme-choice').length===3&&[...chooser.querySelectorAll('button')].filter(x=>x.textContent==='Preview').length===3&&![...chooser.querySelectorAll('button')].some(x=>x.textContent==='Choose permanently'),'one-time selection must show all three previews');const beforeTheme=document.body.dataset.spiritVariant;[...chooser.querySelectorAll('button')].find(x=>x.textContent==='Preview').click();await wait();const preview=document.querySelector('.spirit-theme-preview-dialog[open]');check(preview&&preview.dataset.spiritVariant==='onyx'&&document.body.dataset.spiritVariant===beforeTheme,'preview must not apply the theme');check(preview.querySelectorAll('[data-theme-preview]').length===3&&preview.querySelector('.spirit-theme-preview-footer .primary-action'),'preview comparison and choice missing');check(preview.querySelector('.spirit-theme-sample-mast.view-header')&&preview.querySelector('.spirit-theme-sample-metric.metric')&&preview.querySelector('.spirit-theme-sample-panel.panel')&&preview.querySelector('.selected-mon'),'preview must use workspace component styles');preview.querySelector('[data-theme-preview="threefold-spirit-jade"]').click();check(preview.dataset.spiritVariant==='crimson'&&document.body.dataset.spiritVariant===beforeTheme,'switching comparison must not equip the theme');preview.querySelector('button').click();await wait();check(!document.querySelector('.spirit-theme-preview-dialog'),'preview did not close');fixtureSpirit.themeChoiceRequired=false;chooser.remove();let selectedChoice=null;spiritUI.previewTheme(palettes[0],{onChoose:id=>{selectedChoice=id;}});const comparison=document.querySelector('.spirit-theme-preview-dialog[open]');comparison.querySelector('[data-theme-preview="threefold-spirit-jade"]').click();const confirmBefore=window.confirm;window.confirm=()=>false;comparison.querySelector('.spirit-theme-preview-footer .primary-action').click();check(selectedChoice===null&&comparison.open,'cancel must not claim a reward');window.confirm=()=>true;comparison.querySelector('.spirit-theme-preview-footer .primary-action').click();check(selectedChoice==='threefold-spirit-jade','explicit selection must keep the existing entitlement ID');window.confirm=confirmBefore;await wait();
  const crestRow=[...p.querySelectorAll('.spirit-reward-row')].find(r=>r.textContent.includes('Spirit Crest'));check(crestRow,'crest control missing');crestRow.querySelector('button').click();await wait();check(!fixtureSpirit.crest&&fixtureSpirit.banner,'independent crest toggle failed');
  p.querySelector('select[aria-label="Equipped covenant title"]').value='acuity-title';p.querySelector('select[aria-label="Equipped covenant title"]').dispatchEvent(new Event('change'));await wait();check(fixtureSpirit.title==='acuity-title','title select failed');
  const pub=group('Another coach’s public profile');pub.append(spiritUI.banner('A longer franchise name', {banner:true,crest:true,title:'guardian-title'}));check(pub.textContent.includes('Guardian of the Three Lakes'),'public banner missing');check(!pub.textContent.includes('Milotic'),'private anchors leaked');
  spiritUI.reveal();await wait();check(document.querySelector('dialog.spirit-reveal[open]'),'unlock reveal missing');document.querySelector('dialog.spirit-reveal button').click();await wait();check(!document.querySelector('dialog.spirit-reveal'),'reveal did not close');
  const img=pub.querySelector('.spirit-crest');check(img.complete&&img.naturalWidth>0,'crest image missing');
 }else if(screen.startsWith('regalia-')){
  const variant=screen.slice(8),t=spiritUI.PALETTES.find(p=>p.variant===variant);check(t,'unknown regalia variant');
  // Use the real workspace header and dock markup and their production CSS.
  for(const path of ['/css/pages/lamina-layout.css','/css/pages/lamina-header.css']){
   const style=el('link');style.rel='stylesheet';style.href=path;const loaded=new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=reject;});document.head.insertBefore(style,document.querySelector('link[href*="lamina-spirit.css"]'));await loaded;
  }
  const script=el('script');script.src='/js/sbl-themes.js';script.dataset.paletteOnly='true';const jsLoaded=new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;});document.head.append(script);await jsLoaded;
  const chrome=el('div');chrome.innerHTML=await (await fetch('/chrome.html')).text();const header=chrome.querySelector('.site-header'),dock=chrome.querySelector('.mobile-dock');
  check(header&&dock,'production chrome missing');
  const app=el('div','app-shell'),shell=el('div','main-shell');root.before(app);app.append(header,shell);shell.append(root);document.body.append(dock);root.className='content-wrap';root.style.cssText='display:block';
  const league=header.querySelector('#leagueSelect');league.replaceChildren(new Option('SBL','SBL'));header.querySelector('#sideSeason').textContent='Season 16: Champions National Dex';header.querySelector('[data-view="stats"]').setAttribute('aria-current','page');dock.querySelector('[data-mobile-view="stats"]').setAttribute('aria-current','page');header.querySelector('.workspace-menu-sources').hidden=true;
  if(innerWidth<=780)header.querySelector('.page-navigation').hidden=true;
  document.body.dataset.theme='palette';document.body.dataset.spiritTheme='true';document.body.dataset.spiritVariant=variant;
  const {roles,dark}=window.SBLTheme.workspacePalette(t);const {roles:design}=window.SBLTheme.designPalette(t);for(const [key,value] of Object.entries(roles))document.body.style.setProperty('--'+key,value);for(const [key,value] of Object.entries(design))document.body.style.setProperty('--dv-'+key,value);document.body.dataset.paletteMode=dark?'dark':'light';document.documentElement.style.colorScheme=dark?'dark':'light';
  spiritUI.syncEditionHeader(t);check(header.querySelector('.spirit-edition-mark')?.textContent.includes(t.lake)&&header.querySelector('.spirit-edition-sigil'),'verified edition identity missing');spiritUI.syncEditionHeader(null);check(!header.querySelector('.spirit-edition-mark')&&!header.querySelector('.spirit-edition-sigil'),'edition identity leaked after reset');spiritUI.syncEditionHeader(t);
  const view=el('div','view-content'),mast=el('header','view-header'),copy=el('div');copy.append(el('h2','','Season overview'),el('p','','Season 16: Champions National Dex'));mast.append(copy);view.append(mast);
  const tabBar=el('div','section-tabs');for(const label of ['Overview','Pokémon','Teams','Battles','Records']){const b=btn(label,()=>{},'section-tab');b.setAttribute('aria-pressed',String(label==='Overview'));tabBar.append(b);}view.append(tabBar);
  const metrics=el('div','metrics');for(const [label,value] of [['Played','36'],['Win rate','72%'],['Differential','+24']]){const m=el('div','metric');m.append(el('span','label',label),el('strong','number',value));metrics.append(m);}view.append(metrics);
  const p=card('Season standings'),table=el('table','stat-table'),thead=el('thead'),tr=el('tr');for(const v of ['Franchise','W','L','Diff'])tr.append(el('th','',v));thead.append(tr);table.append(thead);
  const tbody=el('tbody');for(const row of [['Northstar','8','2','+24'],['Emberfall','6','4','+11'],['Silverwood','5','5','+3'],['Aurelia','4','6','−9']]){const tr=el('tr');for(const v of row)tr.append(el('td','',v));tbody.append(tr);}table.append(tbody);p.panel.append(table);view.append(p.panel);const roster=card('Roster');const monList=el('div','selected-roster-grid');for(const [mon,type] of [['Garchomp','Dragon / Ground'],['Milotic','Water'],['Corviknight','Flying / Steel']]){const item=el('button','selected-mon');item.append(el('strong','',mon),el('span','',type));monList.append(item);}roster.panel.append(monList,btn('View roster',()=>{},'primary-action'));view.append(roster.panel);root.append(view);
  await wait();check(getComputedStyle(mast).backgroundImage.includes((variant==='crimson'?'gold':variant)+'-lake.webp'),'regalia masthead artwork missing');check(mast.getBoundingClientRect().height<160,'edition header must stay compact');check(header.querySelector('.spirit-edition-mark')?.textContent.includes(t.lake),'lake identity missing in actual header');
  check(getComputedStyle(header).backgroundImage.includes('linear-gradient'),'edition chrome missing');check(header.scrollWidth<=header.clientWidth+2,'regalia header overflows');check(document.documentElement.scrollWidth<=innerWidth+2,'regalia page overflows');
  if(innerWidth>780){const a=header.getBoundingClientRect(),b=shell.getBoundingClientRect();check(getComputedStyle(app).display==='block'&&b.top>=a.bottom-1,'edition must preserve the normal workspace navigation');}check(getComputedStyle(roster.panel.querySelector('.primary-action')).backgroundImage.includes('linear-gradient'),'premium action finish missing');check(getComputedStyle(monList.firstElementChild).borderRadius!=='0px','roster component treatment missing');
  if(variant==='crimson')check(getComputedStyle(header.querySelector('.brand')).color==='rgb(248, 239, 244)','Crimson header needs readable light ink');
 }else if(screen==='prestige'){
  const p=group('Covenant prestige themes');const choices=el('div','spirit-theme-choices');p.append(choices);
  for(const t of spiritUI.PALETTES){const tile=el('article','spirit-theme-choice');tile.append(spiritUI.themeSample(t),el('h3','',t.name),el('p','muted',t.description));choices.append(tile);const frame=el('div','spirit-preview-theme');frame.dataset.spiritVariant=t.variant;const mast=heading('Season overview','Champions National Dex');frame.append(mast);p.append(frame);check(getComputedStyle(mast).backgroundImage.includes((t.variant==='crimson'?'gold':t.variant)+'-lake.webp'),'prestige art missing');}
 }else if(screen==='spirit-admin'){
  const p=group('Covenant administration');let granted=false,changes=0,answers=0;window.confirm=()=>true;
  const state=(stage,found=false)=>({started:true,stage,total:13,trial:'Knowledge',locationHint:'Look where old seasons are kept.',found,...(found?{title:'Example inscription',story:'A memory was preserved.',rules:'Restore the example record.',kind:'board',fields:[{id:'answer',label:'Restored record',type:'select',options:[{value:'wrong',label:'Wrong'},{value:'correct',label:'Correct'}]}]}:{})});
  const reg={stage:0,proofs:[{id:'opening',title:'Opening'}],casebook:[{id:'opening',title:'Opening',text:'Example evidence'}],records:Object.fromEntries(['home','rosters','history'].map(place=>[place,[{id:place+'-1',title:'Example record',mark:'Example marks'}]]))};
  spiritUI.renderAdmin(p,{allowed:()=>true,onGrantChanged:async()=>{changes++},call:async x=>{
   if(x.action==='spirit-preview-status')return {migrationReady:true,eligible:false,earned:false,canGrant:true,adminGrant:granted};
   if(x.action==='spirit-preview-start')return {simulation:true,snapshot:{test:true},state:state(0),archive:reg};
   if(x.action==='spirit-preview-locate'){if(x.place!=='history'||x.record!=='history-1'||x.proof!=='opening')throw Error('These impressions cannot be linked.');return {simulation:true,snapshot:{test:true,found:true},state:state(x.stage,true),archive:null};}
   if(x.action==='spirit-preview-answer'){answers++;if(x.answer.answer!=='correct')throw Error('The inscription does not align.');return {state:state(x.stage+1),archive:reg};}
   if(x.action==='spirit-preview-skip')return {state:state(x.stage+1),archive:reg};
   if(x.action==='spirit-admin-grant'){granted=x.enabled;return {saved:true,adminGrant:granted};}
  }});
  const byText=t=>[...p.querySelectorAll('button')].find(b=>b.textContent===t);
  await wait();check(p.textContent.includes('Covenant migration detected')&&p.textContent.includes('not yet eligible'),'migration and eligibility checks missing');
  p.querySelector('select').value='draft';byText('Start / reset simulation').click();await wait();check(p.textContent.includes('1 / 13')&&p.querySelector('.spirit-record-register')&&!p.querySelector('.spirit-story-puzzle'),'puzzle revealed before linking');
  const attach=()=>{p.querySelector('.spirit-record-item input').click();const proof=p.querySelector('select[aria-label="Recovered evidence"]');proof.value='opening';proof.dispatchEvent(new Event('change',{bubbles:true}));p.querySelector('.spirit-record-register form').requestSubmit();};
  byText('Rosters').click();await wait();attach();await wait();check(p.textContent.includes('cannot be linked')&&!p.querySelector('.spirit-story-puzzle'),'wrong record revealed puzzle');
  byText('Season history').click();await wait();attach();await wait();
  let input=p.querySelector('select[aria-label="Restored record"]');check(input,'puzzle not revealed after linking');input.value='wrong';input.dispatchEvent(new Event('change'));p.querySelector('.spirit-story-puzzle form').requestSubmit();await wait();check(p.textContent.includes('inscription does not align')&&p.textContent.includes('1 / 13'),'wrong answer advanced');
  input.value='correct';input.dispatchEvent(new Event('change'));p.querySelector('.spirit-story-puzzle form').requestSubmit();await wait();check(answers===2&&p.textContent.includes('2 / 13')&&!p.querySelector('.spirit-story-puzzle'),'correct answer did not return to exploration');
  byText('Skip this stage (test only)').click();await wait();check(p.textContent.includes('3 / 13'),'skip failed');
  const typed=el('section');root.append(typed);let typedAnswer=null;
  typed.append(spiritUI.puzzlePanel({found:true,stage:3,total:13,trial:'Knowledge',title:'Written answer',story:'An account.',rules:'Identify the species.',kind:'board',fields:[{id:'species',label:'Species',type:'text',format:'Type your answer'}]},{valid:()=>true,submit:async a=>{typedAnswer=a;return {};},onSolved:()=>{}}));
  check(!typed.querySelector('select')&&typed.querySelector('button[type=submit]').disabled,'typed board must not present answer options');const textInput=typed.querySelector('input');textInput.value='Shedinja';textInput.dispatchEvent(new Event('input'));typed.querySelector('form').requestSubmit();await wait();check(typedAnswer?.species==='Shedinja','written response not submitted');typed.remove();
  const notePane=el('section');root.append(notePane);let noteLink=null;
  notePane.append(spiritUI.fieldNote({record:'synthetic',place:'history',proof:'opening',title:'Field note',text:'A historical inscription.'},{valid:()=>true,submit:async link=>{noteLink=link;return {};},onLinked:()=>{}}));notePane.querySelector('summary').click();notePane.querySelector('button').click();await wait();check(noteLink?.record==='synthetic'&&!notePane.querySelector('select'),'field note still requires artificial linking');notePane.remove();
  const orderPane=el('section');root.append(orderPane);let orderedAnswer='';
  orderPane.append(spiritUI.puzzlePanel({found:true,stage:3,total:13,trial:'Knowledge',title:'Order example',story:'Restore the memory.',hint:'Choose second then first.',kind:'order',options:['First','Second']},{valid:()=>true,submit:async a=>{orderedAnswer=a;return {};},onSolved:()=>{}}));
  const tablets=orderPane.querySelectorAll('.spirit-story-choice');check(orderPane.querySelector('button[type=submit]').disabled,'incomplete order can submit');tablets[1].click();tablets[0].click();orderPane.querySelector('form').requestSubmit();await wait();check(orderedAnswer==='Second|First','ordered puzzle submission failed');orderPane.remove();
  byText('Grant myself cosmetics').click();await wait();check(granted&&changes===1&&byText('Revoke my cosmetic grant'),'grant flow failed');
  byText('Revoke my cosmetic grant').click();await wait();check(!granted&&changes===2,'revoke flow failed');
  byText('Preview final reward').click();await wait();check(document.querySelector('dialog.spirit-reveal[open]')&&p.querySelector('.spirit-preview-theme')&&p.querySelector('.spirit-preview-metrics')&&getComputedStyle(p.querySelector('.spirit-preview-theme .view-header')).backgroundImage.includes('lake.webp'),'admin preview failed');document.querySelector('dialog.spirit-reveal button').click();await wait();
  check(!document.body.hasAttribute('data-spirit-theme'),'simulation changed actual theme');
 }else if(screen==='social'){
  s.view='social';
  const p=group('League social profiles');
  renderSocialHub(p,{profiles:[{name:'Example coach',franchise:'A longer team name',own:true,profile:{headline:'League explorer',bio:'The lakes await.',accent:'violet'},championships:[{season:'Season 5',franchise:'Historic team',imported:true}],spirit:{crest:true,banner:true,title:'guardian-title'},museumShared:true,museum:[{id:'layer',name:'The Hidden Layer',mark:'layers',kind:'artifact'},{id:'spirit-acuity',name:'Seal of Acuity',mark:'acuity',kind:'spirit seal'}],showcase:[{id:'X01',name:'Curiosity Rewarded',secret:true}]},{name:'Other coach',franchise:'Other franchise',own:false,museumShared:false,museum:[],showcase:[]}]});
  check(p.querySelectorAll('.social-profile-card').length===2&&p.querySelector('.spirit-banner')&&p.querySelector('.social-pin')&&p.querySelectorAll('.social-artifact').length===2,'social profile collection missing');
  const search=p.querySelector('input[type=search]');search.value='Other';search.dispatchEvent(new Event('input'));check(p.querySelectorAll('.social-profile-card').length===1&&!p.querySelector('.social-artifact'),'coach search or private museum failed');
  search.value='';search.dispatchEvent(new Event('input'));check(p.querySelectorAll('.social-profile-card').length===2,'coach search reset failed');
  p.querySelector('.social-profile-open').click();await wait();const profile=document.querySelector('.social-profile-dialog[open]');check(profile&&profile.textContent.includes('Season 5')&&profile.textContent.includes('League explorer')&&profile.textContent.includes('Achievement showcase'),'full profile missing');
  [...profile.querySelectorAll('button')].find(x=>x.textContent==='Edit profile').click();const h=profile.querySelector('input');h.value='Lore researcher';profile.querySelector('form').requestSubmit();await wait();check(profile.textContent.includes('Lore researcher'),'profile customization not rendered');profile.close();await wait();
  [...p.querySelectorAll('button')].find(x=>x.textContent==='Hide my museum').click();await wait();check(socialRefresh===1,'museum visibility save failed');
 }else if(screen==='career'){
  const p=group('Career');p.append(LaminaCareer.dashboard(career,{initial:'legacy'}));
  const dex=group('Personal Pokédex');dex.append(LaminaCareer.dashboard(career,{initial:'pokedex',sprite:name=>el('span','mon-glyph',name.slice(0,1))}));dex.querySelector('summary').click();
  group('Coach quirks').append(LaminaCareer.dashboard(career,{initial:'quirks'}));
  group('Personal trophies').append(LaminaCareer.dashboard(career,{initial:'trophies'}));
  check(root.querySelectorAll('.lc-mon').length===8,'dex layout fixture missing');
 }else if(screen==='analytics'){
  const a=[{id:'a',name:'Example achievement with a deliberately long name',description:'Verification evidence.',unlockedUsers:2,eligibleUsers:37,unlockRate:200/37},{id:'b',name:'An unclaimed award',description:'No recorded unlocks.',unlockedUsers:0,eligibleUsers:37,unlockRate:0}];
  const p=group('Achievement analytics');p.append(LaminaAchievementAnalytics.dashboard({eligibleUsers:37,usersWithUnlocks:2,uniqueUnlocks:2,achievements:a,members:[{name:'Example member with a long coach name',achievementIds:['a']},{name:'Another coach',achievementIds:['a']}]}));
  p.querySelector('.aa-row').click();const mode=p.querySelector('select');mode.value='member';mode.dispatchEvent(new Event('change'));check(p.querySelector('.aa-field[hidden]'),'irrelevant sort remains visible');mode.value='achievement';mode.dispatchEvent(new Event('change'));p.querySelectorAll('.aa-row')[1].click();
  const u=group('User analytics');u.append(LaminaUserAnalytics.dashboard({summary:{dau:13,mau:37,activeUsers:35,entries:615,seconds:98331},start:'2026-12-01',today:'2026-12-20',trend:Array.from({length:20},(_,i)=>({day:'2026-12-'+String(i+1).padStart(2,'0'),users:(i*7)%15})),pages:[{label:'Match prep',entries:314,users:29,seconds:50000},{label:'Stats',entries:150,users:20,seconds:30000}],coaches:[{name:'Example member with a long coach name',days:10,entries:35,seconds:4200,sections:[{label:'Match prep',seconds:3000,entries:20,days:8},{label:'Stats',seconds:1200,entries:15,days:4}]}]}));u.querySelector('summary').click();
 }else if(screen==='history'){
  const p=el('div');root.append(p);let saves=0,submitted;
  const data={ready:true,seasons:[{ref:'legacy:old',name:'Season 1',source:'Legacy season'}],members:[{id:'coach-a',name:'Example coach',aliases:['Old nickname'],status:'active'}]};
  window.confirm=()=>true;
  LaminaCareerHistory.render(p,{valid:()=>true,load:async()=>data,post:async x=>{
   if(x.action==='load')return {records:[],revision:0,official:{}};
   if(x.action==='preview')return {valid:true,season:{name:'Season 0',revision:0},token:'test-token',records:[{type:'draft',coach:'Example coach',team:'Old Team',pokemon:{name:'Charizard-Mega-Y'}},{type:'champion',coach:'Example coach',team:'Old Team',pokemon:null}]};
   if(x.action==='save'){saves++;submitted=x;return {saved:true,ref:'manual:season0'};}
  },onSaved:()=>{}});
  await wait();const csv=p.querySelector('textarea'),name=p.querySelector('input[placeholder="e.g. Season 2"]');name.value='Season 0';
  csv.value='type,coach,team,pokemon\ndraft,coach-a,Old Team,Charizard-Mega-Y\nchampion,coach-a,Old Team,';
  const byText=copy=>[...p.querySelectorAll('button')].find(b=>b.textContent===copy);
  byText('Preview import').click();await wait();check(p.querySelectorAll('.ch-record').length===2,'historical preview missing');check(saves===0,'preview wrote records');check(!byText('Save verified history').disabled,'verified save unavailable');
  csv.dispatchEvent(new Event('input'));check(byText('Save verified history').disabled,'editing did not invalidate preview');byText('Preview import').click();await wait();
  byText('Save verified history').click();await wait();check(saves===1&&submitted.confirm&&submitted.token==='test-token','explicit verified save failed');
  name.value='Season 0';csv.value='type,coach,team,pokemon\ndraft,coach-a,Old Team,Charizard-Mega-Y\nchampion,coach-a,Old Team,';byText('Preview import').click();await wait();p.querySelector('summary').click();
 }else if(screen==='reveal'){
  const p=group('Achievement animation');p.append(el('p','muted','Preview of a rare unlock using the selected workspace palette.'));
  const service=LaminaAchievementCelebrations.create({rarity:LaminaAchievementGallery.rarity,tiers:LaminaAchievementGallery.tiers});service.preview('master');await new Promise(r=>setTimeout(r,1500));const toast=document.querySelector('.lamina-unlock');check(toast&&toast.dataset.tier==='master','reveal missing');check(toast.querySelector('button').getBoundingClientRect().height>=44,'reveal tap target too small');check(toast.getBoundingClientRect().bottom<=innerHeight,'reveal offscreen');
 }
 await wait();check(root.scrollWidth<=root.clientWidth+1,'collection horizontal overflow: '+screen);
 for(const sel of ['.archive-artifact','.archive-trail','.archive-event','.lake-covenant-banner','.spirit-banner','.spirit-reward-row','.spirit-admin-test','.social-profile-card','.social-artifact','.spirit-preview-theme','.lc-panel','.lc-mon','.lc-trophy','.aa-entry','.ua-panel','.lamina-unlock','.ch-panel','.ch-record','.ch-person'])for(const node of document.querySelectorAll(sel))check(node.scrollWidth<=node.clientWidth+2,'overflow in '+sel+' on '+screen);
 document.documentElement.dataset.collectionDesign='passed';
})().catch(e=>document.documentElement.dataset.analyticsError=e.message);
`;
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(html);}
 if(url.pathname==='/chrome.html'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(chromeMarkup);}
 if(url.pathname==='/archive.js'){res.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});return res.end(workspace.slice(start,end)+'\n'+workspace.slice(socialStart,socialEnd));}
 if(url.pathname==='/fixture.js'){res.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});return res.end(fixture);}
 const permitted=css.some(x=>url.pathname==='/css/pages/'+x+'.css')||js.some(x=>url.pathname==='/js/services/'+x+'.js')||['/css/pages/lamina-layout.css','/css/pages/lamina-header.css','/js/sbl-themes.js'].includes(url.pathname);
 if(/^\/assets\/cosmetics\/covenant\/v[23]\/[a-z-]+\.webp$/.test(url.pathname)){res.writeHead(200,{'content-type':'image/webp'});return res.end(await readFile('public'+url.pathname));}
 if(!permitted){res.writeHead(404);return res.end();}
 res.writeHead(200,{'content-type':url.pathname.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});res.end(await readFile('public'+url.pathname));
}catch{res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const [size,theme] of [['390,844','trainer'],['1440,900','clubhouse']]){
  for(const screen of ['archive','spirit','prestige','regalia-onyx','regalia-ivory','regalia-crimson','spirit-admin','social','career','analytics','reveal','history']){
   await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/?screen='+screen+'&theme='+theme,size,markers:['data-collection-design="passed"'],screenshotPath:'artifacts/broadcast-grid/collection-review/'+screen+'-'+size.split(',')[0]+'.png'});
   console.log('Collection design fixture passed:',screen,size,theme);
  }
 }
}finally{await new Promise(r=>server.close(r));}

