import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {browserDOM} from './analytics-browser-runner.mjs';
const assets={'/account-wardrobe.js':['public/js/services/lamina-account-wardrobe.js','text/javascript'],'/images/victor/banner-atlas-v1.webp':['public/images/victor/banner-atlas-v1.webp','image/webp'],'/victors-sorrow-interludes.js':['public/private-preview/victors-sorrow-interludes.js','text/javascript'],'/victors-sorrow-environments.js':['public/private-preview/victors-sorrow-environments.js','text/javascript'],'/victors-sorrow-environments.css':['public/private-preview/victors-sorrow-environments.css','text/css'],'/victors-sorrow-prologue.js':['public/private-preview/victors-sorrow-prologue.js','text/javascript'],'/victor-editions.css':['public/css/pages/lamina-victor-editions.css','text/css'],'/js/services/lamina-victor-rewards.js':['public/js/services/lamina-victor-rewards.js','text/javascript'],'/spirit-ui.js':['public/js/services/lamina-spirit-ui.js','text/javascript'],'/victors-sorrow-rewards.js':['public/private-preview/victors-sorrow-rewards.js','text/javascript'],'/victors-sorrow-convergence.js':['public/private-preview/victors-sorrow-convergence.js','text/javascript'],'/victors-sorrow-sanctuary.js':['public/private-preview/victors-sorrow-sanctuary.js','text/javascript'],'/victors-sorrow.css':['public/private-preview/victors-sorrow.css','text/css'],'/victors-sorrow.js':['public/private-preview/victors-sorrow.js','text/javascript'],'/victors-sorrow-engine.js':['public/private-preview/victors-sorrow-engine.js','text/javascript'],'/achievement-analytics.js':['public/js/services/lamina-achievement-analytics.js','text/javascript'],'/achievement-analytics.css':['public/css/pages/lamina-achievement-analytics.css','text/css'],'/gallery.js':['public/js/services/lamina-achievement-gallery.js','text/javascript'],'/hub.js':['public/js/services/lamina-admin-hub.js','text/javascript'],'/workspace.css':['public/css/pages/lamina-workspace.css','text/css'],'/hub.css':['public/css/pages/lamina-admin-hub.css','text/css'],'/usage.js':['public/js/services/lamina-user-analytics.js','text/javascript'],'/usage.css':['public/css/pages/lamina-user-analytics.css','text/css']};
const workspaceSource=String(await readFile('public/js/pages/lamina-workspace.js'));
const wardrobeSource=workspaceSource.slice(workspaceSource.indexOf('function victorWait('),workspaceSource.indexOf('const spiritUI=window.LaminaSpiritUI;'))+'\n'+workspaceSource.slice(workspaceSource.indexOf('function renderVictorAppearance('),workspaceSource.indexOf('function renderSpiritAppearance('));
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/workspace.css"><link rel="stylesheet" href="/hub.css"><link rel="stylesheet" href="/usage.css"><link rel="stylesheet" href="/achievement-analytics.css"><link rel="stylesheet" href="/victor-editions.css"><style>body{margin:0}main{margin:12px}</style></head><body data-theme="trainer"><main></main><script src="/js/services/lamina-victor-rewards.js"></script><script src="/spirit-ui.js"></script><script src="/account-wardrobe.js"></script><script src="/hub.js"></script><script src="/usage.js"></script><script src="/gallery.js"></script><script src="/achievement-analytics.js"></script><script>
try{const root=document.querySelector('main'),shell=document.createElement('div');shell.className='sah-shell';const body=document.createElement('div');body.className='section-body';let key='overview';const n=LaminaAdminHub.navigation(k=>{key=k;n.sync(k)});const directory=LaminaAdminHub.directory(k=>{key=k;n.sync(k)});body.append(directory);shell.append(n.nav,body);root.append(shell);n.sync(key);
const check=(v,m)=>{if(!v)throw Error(m)};
check(n.nav.querySelectorAll('.section-tab').length===16,'missing tools');check(directory.querySelectorAll('button').length===15,'directory missing tools');check(!n.nav.querySelector('[data-section="broadcast-desk"]')&&!directory.querySelector('[data-admin-tool="broadcast-desk"]'),'retired broadcast desk still exposed');check(root.scrollWidth<=root.clientWidth+1,'admin hub horizontal overflow');
const mobile=getComputedStyle(n.nav.querySelector('.sah-mobile-nav')).display!=='none';
if(mobile){const p=n.nav.querySelector('select');p.value='achievement-testing';p.dispatchEvent(new Event('change'));check(key==='achievement-testing','mobile picker failed');n.nav.querySelector('.sah-home').click();check(key==='leagues','league directory shortcut failed');}else{n.nav.querySelector('[data-section="parser-registry"]').click();check(key==='parser-registry','desktop nav failed');}
check(n.nav.querySelector('[data-section="victors-sorrow"]')&&n.nav.querySelector('option[value="victors-sorrow"]'),'private playtest tab missing');directory.querySelector('[data-admin-tool="victors-sorrow"]').click();check(key==='victors-sorrow','private playtest directory navigation failed');check(n.nav.querySelector('[data-section="discord-bot"]').textContent==='Discord bot','Discord bot desktop tab missing');check(n.nav.querySelector('option[value="discord-bot"]'),'Discord bot mobile option missing');directory.querySelector('[data-admin-tool="discord-bot"]').click();check(key==='discord-bot'&&n.nav.querySelector('select').value==='discord-bot','Discord bot directory navigation failed');directory.querySelector('[data-admin-tool="live-activity"]').click();check(key==='live-activity','directory navigation failed');check(n.nav.querySelector('select').value==='live-activity','picker not synced');check(n.nav.querySelector('[data-section="live-activity"]').getAttribute('aria-pressed')==='true','sidebar not synced');const usage=LaminaUserAnalytics.dashboard({summary:{dau:2,mau:2,activeUsers:2,entries:4,seconds:520},trend:[{day:'2026-12-17',users:2}],start:'2026-12-17',today:'2026-12-17',pages:[],coaches:[{name:'Alpha',days:2,entries:3,seconds:360,sections:[{label:'Statistics',seconds:270,entries:2,days:2},{label:'Match Prep',seconds:90,entries:1,days:1}]},{name:'Beta',days:1,entries:1,seconds:0,sections:[{label:'Rosters',seconds:0,entries:1,days:1}]}]});root.replaceChildren(usage);const members=usage.querySelectorAll('.ua-member-entry');check(members.length===2&&!members[0].open&&!members[1].open,'member breakdown starts collapsed');members[0].querySelector('summary').click();check(members[0].open&&!members[1].open,'member detail opens individually');check(members[0].textContent.includes('Statistics')&&members[0].textContent.includes('75%')&&members[0].textContent.includes('Match Prep')&&!members[0].textContent.includes('Rosters'),'section time is isolated to selected member');members[1].querySelector('summary').click();check(members[1].open&&members[1].textContent.includes('Rosters')&&members[1].textContent.includes('not enough continuous visible time'),'zero-time visit still visible');check(root.scrollWidth<=root.clientWidth+1,'analytics breakdown horizontal overflow');directory.querySelector('[data-admin-tool="achievement-analytics"]').click();check(key==='achievement-analytics','achievement analytics navigation absent');
const aa=LaminaAchievementAnalytics.dashboard({eligibleUsers:2,usersWithUnlocks:1,uniqueUnlocks:2,achievements:[{id:'G04',name:'Speedrun Any%',source:'battle',description:'Win quickly',unlockedUsers:1,eligibleUsers:2,unlockRate:50},{id:'X01',name:'Curiosity Rewarded',source:'discovery',secret:true,description:'Find a secret',unlockedUsers:1,eligibleUsers:2,unlockRate:50},{id:'G05',name:'Overtime',source:'battle',description:'Long battle',unlockedUsers:0,eligibleUsers:2,unlockRate:0}],members:[{name:'Alpha',achievementIds:['G04','X01']},{name:'Beta',achievementIds:[]}]});
root.replaceChildren(aa);const rows=aa.querySelectorAll('.aa-entry');check(rows.length===3&&rows[0].textContent.includes('Overtime')&&rows[0].textContent.includes('0%'),'zero-unlock award absent or wrong ordering');rows[1].querySelector('summary').click();check(rows[1].open&&rows[1].textContent.includes('Alpha')&&rows[1].textContent.includes('50%')&&!rows[1].textContent.includes('Beta'),'unlock holders inaccurate');const mode=aa.querySelector('select');mode.value='member';mode.dispatchEvent(new Event('change'));const people=aa.querySelectorAll('.aa-entry');check(people.length===2&&people[1].textContent.includes('Beta')&&people[1].textContent.includes('0 unlocked'),'zero-award member missing');people[0].querySelector('summary').click();check(people[0].open&&people[0].textContent.includes('Curiosity Rewarded'),'member award details absent');const search=aa.querySelector('input');search.value='Beta';search.dispatchEvent(new Event('input'));check(aa.querySelectorAll('.aa-entry').length===1&&aa.querySelector('.aa-entry').textContent.includes('Beta'),'member search failed');check(root.scrollWidth<=root.clientWidth+1,'achievement analytics horizontal overflow');const victorProfile={name:'Coach',own:true,profile:{banner:'auto',accent:'slate'},victor:{crest:'truth',banner:'ideals',title:'mastery'},museumShared:true,museum:[{id:'victor-relic-truth',name:'The First Reflection',mark:'victor-truth'}]};
 const hero=LaminaSpiritUI.profileHero(victorProfile);root.replaceChildren(hero,LaminaSpiritUI.profileTrophies(victorProfile,{includeMuseum:true}));
 check(hero.querySelector('[data-banner="victor-banner-ideals"] canvas')&&hero.querySelector('.victor-cosmetic-crest')&&hero.textContent.includes('Victor Unbound'),'permanent profile cosmetics did not render');
 check(root.querySelector('.profile-artifact-grid .victor-cosmetic-crest-large'),'Victor museum relic missing');
 check(LaminaSpiritUI.profileBanner(victorProfile,{banner:'victor-banner-corruption',accent:'slate'}).dataset.banner==='victor-banner-corruption','explicit Victor banner selection failed');
 check(LaminaVictorRewards.themePalette('victor-theme-truth').name==='Whitefire','permanent theme adapter missing');
 check(root.scrollWidth<=root.clientWidth+1,'Victor profile cosmetics horizontal overflow');

 root.id='viewRoot';
 root.innerHTML='<header class="view-header"><div><h2>Season overview</h2><p>Fixtures and results</p></div><button class="primary-action">Open</button></header><section class="panel"><div class="panel-title"><h3>Results</h3></div><p>League information</p></section><div class="metric"><span class="label">Wins</span><strong class="number">8</strong></div><span class="palette-preview" data-victor-swatch="truth"><span class="palette-nav"></span><span class="palette-body"><span></span><span></span></span></span>';
 const styles=new Set(),metal=()=>getComputedStyle(document.body).getPropertyValue('--ve-metal').trim(),header=root.querySelector('.view-header'),panel=root.querySelector('.panel');
 for(const key of LaminaVictorRewards.PATHS){
   document.body.dataset.victorEdition=key;
   const h=getComputedStyle(header),p=getComputedStyle(panel);
   check(h.backgroundImage.includes('linear-gradient')&&p.backgroundImage.includes('linear-gradient'),'victor finish missing '+key);
   const art=getComputedStyle(header,'::before');
   check(art.backgroundImage.includes('banner-atlas-v1.webp')&&art.maskImage.includes('linear-gradient'),'abstract edition art missing '+key);
   check(Math.abs(parseFloat(art.backgroundPositionY)-({truth:0,ideals:33.3333,corruption:66.6667})[key])<.02,'wrong banner crop '+key);
   check(metal()===LaminaVictorRewards.workspaceRewardPalette(key).accent,'edition palette differs from earned theme '+key);
   check(root.scrollWidth<=root.clientWidth+1,'Victor edition overflow '+key);
   styles.add(h.backgroundImage);
   if(key==='ideals'){
     check(metal()==='#8ebfff','Black Voltage sapphire finish missing');
     check(h.borderLeftWidth==='1px'&&getComputedStyle(root.querySelector('.metric')).borderLeftWidth==='1px','heavy accent bars returned');
     check(art.clipPath==='none','geometric motif returned');
   }
 }
 check(styles.size===3,'Victor editions share the same finish');
 document.body.dataset.victorEdition='corruption';document.body.dataset.victorAdminPreview='truth';
 check(metal()==='#a11f37','preview does not override equipped edition');
 delete document.body.dataset.victorAdminPreview;check(metal()==='#e5ebf0','equipped edition did not restore');
 document.body.dataset.victorEdition='ideals';document.body.dataset.victorAdminPreview='truth';check(metal()==='#a11f37'&&getComputedStyle(header,'::before').backgroundPositionY==='0%','Black Voltage styling leaked into Whitefire preview');
 document.body.dataset.victorEdition='truth';document.body.dataset.victorAdminPreview='ideals';check(metal()==='#8ebfff'&&Math.abs(parseFloat(getComputedStyle(header,'::before').backgroundPositionY)-33.3333)<.02,'Black Voltage try-on did not apply');delete document.body.dataset.victorAdminPreview;
 delete document.body.dataset.victorEdition;check(metal()===''&&getComputedStyle(header).backgroundImage==='none','edition decoration leaked to ordinary theme');
 check(getComputedStyle(root.querySelector('.palette-preview')).backgroundImage.includes('linear-gradient'),'earned theme swatch missing edition finish');
 root.removeAttribute('id');
 document.documentElement.dataset.hubSmoke='passed';
}catch(e){document.documentElement.dataset.analyticsError=e.message;}

</script><script type="module">
try{
 const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
 const append=(n,...children)=>(n.append(...children),n),btn=(text,click,cls='small-button')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',click);return b;};
 const card=(title,description)=>{const panel=el('section','panel');panel.append(el('h3','',title),el('p','',description));return {panel};};
 const check=(v,m)=>{if(!v)throw Error(m);},s={renderId:1,view:'site-admin',theme:'snowfall'},canSiteAdmin=()=>true,currentScope=()=> 'admin|league',victorUI=window.LaminaVictorRewards;
 let verifiedVictor=null,victorAdminPreview=null,pending=[],writes=[];
 const victorAllowed=()=>!!verifiedVictor?.owned?.length,victorPreviewActive=()=>false,clearVictorAdminPreview=()=>{},applyVictorAdminPreview=()=>false,victorAdminProfile=()=>el('div'),setView=()=>{},setTheme=()=>{},safeMsg=e=>e.message,renderedViews={clear(){}},readCache={clear(){}};
 const fetchPreferences=()=>new Promise((resolve,reject)=>pending.push({resolve:p=>{verifiedVictor=p?.victorRewards||null;resolve(p);},reject})),persistPreference=async patch=>writes.push(patch);
 ${wardrobeSource}
 const step=()=>new Promise(r=>setTimeout(r,0));
 const bannerArt=new Image();bannerArt.src='/images/victor/banner-atlas-v1.webp';await bannerArt.decode();
 check(bannerArt.naturalWidth>0&&bannerArt.naturalHeight>0,'approved banner atlas failed to decode');
 const host=el('div');renderVictorAdminWardrobe(host);
 check(!host.isConnected&&host.querySelectorAll('[data-victor-set]').length===4,'detached first render lacks reward choices');
 const button=text=>Array.from(host.querySelectorAll('button')).find(x=>x.textContent===text);
 check(!!button('Unlock all rewards permanently')&&button('Unlock all rewards permanently').disabled,'grant should wait for verification');
 pending.shift().reject(Error('Network unavailable'));await step();
 document.querySelector('main').replaceChildren(host);
 check(!button('Retry verification').hidden&&host.textContent.includes('Network unavailable'),'verification failure has no retry');
 button('Retry verification').click();pending.shift().resolve({});await step();
 check(!button('Unlock all rewards permanently').disabled,'verification retry failed');
 button('Unlock all rewards permanently').click();await step();
 check(writes[0]?.victorAdminUnlock===true,'grant request missing');
 const owned={adminGrant:true,owned:['truth','ideals','corruption','mastery'],allowedThemes:['victor-theme-truth','victor-theme-ideals','victor-theme-corruption'],equipped:{crest:null,banner:null,title:null}};
 pending.shift().resolve({victorRewards:owned});await step();
 check(button('All rewards permanently unlocked').disabled&&host.querySelectorAll('.victor-permanent-set').length===4,'grant succeeded but real wardrobe missing');
 check(host.scrollWidth<=host.clientWidth+1,'wardrobe horizontal overflow');
 const detached=el('div');renderVictorAdminWardrobe(detached);pending.shift().resolve({victorRewards:owned});await step();
 check(!detached.isConnected&&detached.querySelectorAll('.victor-permanent-set').length===4,'owned sets lost before asynchronous mounting');
 // Exercise the actual unified wardrobe with a server-shaped preference fixture.
 {
  const wardrobe=document.createElement('div'),writes=[];
  let prefs={theme:'snowfall',victorRewards:{owned:['truth','ideals'],equipped:{crest:null,banner:null,title:null}}},own={own:true,name:'Coach',profile:{headline:'Keep this',bio:'',accent:'slate',banner:'arena',frame:'standard'},museumShared:false,championships:[]};
  document.querySelector('main').replaceChildren(wardrobe);
  window.LaminaAccountWardrobe.render(wardrobe,{load:async()=>({prefs:structuredClone(prefs),profile:structuredClone(own)}),save:async patch=>{writes.push(patch);if(patch.publicProfile)own.profile=patch.publicProfile;if(patch.victorAppearance){prefs.victorRewards.equipped=patch.victorAppearance;own.victor=patch.victorAppearance;}if(patch.victorEquipSet){const k=patch.victorEquipSet;prefs.victorRewards.equipped={crest:k,banner:k,title:k};own.victor=prefs.victorRewards.equipped;prefs.theme='victor-theme-'+k;}},isCurrent:()=>true,onVerified:()=>{},spirit:window.LaminaSpiritUI,victor:window.LaminaVictorRewards,onThemes:()=>{}});
  await step();
  check(wardrobe.querySelector('[data-choice="victor-banner-truth"]'),'earned banner not offered in Account');
  wardrobe.querySelector('[data-choice="victor-banner-truth"]').click();await step();
  check(writes[0]?.publicProfile?.banner==='victor-banner-truth'&&writes[0].publicProfile.headline==='Keep this','banner must save directly without losing profile text');
  check(wardrobe.querySelector('[data-choice="victor-banner-truth"]').getAttribute('aria-pressed')==='true'&&wardrobe.querySelector('.account-wardrobe-preview [data-banner="victor-banner-truth"]'),'saved banner did not update preview');
  const open=label=>Array.from(wardrobe.querySelectorAll('.account-wardrobe-tabs button')).find(b=>b.textContent===label).click();
  open('Titles');wardrobe.querySelector('[data-choice="victor:truth"]').click();await step();
  check(own.victor.title==='truth'&&wardrobe.querySelector('.account-wardrobe-preview .social-profile-title')?.textContent==='Witness of Truth','title did not equip and preview');
  open('Crests');wardrobe.querySelector('[data-choice="victor:ideals"]').click();await step();
  check(own.victor.crest==='ideals'&&own.victor.title==='truth','crest selection overwrote title');
  open('Sets');wardrobe.querySelector('[data-choice="ideals"]').click();await step();
  check(own.profile.banner==='auto'&&own.victor.title==='ideals'&&prefs.theme==='victor-theme-ideals','full set did not replace explicit banner or equip theme');
  check(wardrobe.scrollWidth<=wardrobe.clientWidth+1,'Account wardrobe horizontal overflow');
 }
 // Exercise the actual league support panel with an isolated server-shaped fixture.
 {
  const host=el('div');document.querySelector('main').replaceChildren(host);
  const oldFetch=window.fetch,oldConfirm=window.confirm,requests=[],opened=[];
  const league={leagueId:'test-league',leagueName:'Example League',status:'active',updatedAt:'now',members:4,pending:1,seasons:1,activeSeason:'Season 1',owner:'Owner',isMember:false,myRole:null};
  window.confirm=()=>true;
  window.fetch=async(url,opts={})=>{requests.push({url,p:opts.body?JSON.parse(opts.body):null});const value=opts.method==='POST'?{joined:true,myRole:'admin'}:url.includes('?')?{leagues:[league],total:1,page:0,pageSize:100}:{league,seasons:[{name:'Season 1',status:'active',replayCount:8}],members:[{username:'Owner',role:'owner',membershipStatus:'active'}],totals:{franchises:4,replays:8,pendingClaims:1},sections:{rosters:{status:'published',teams:[]},season:{status:'published',rounds:[]}}};return {ok:true,json:async()=>value};};
  LaminaAdminHub.leagueSupport(host,{valid:()=>true,onOpen:(id,role)=>opened.push({id,role})});
  await step();check(host.querySelector('.sah-league-row')?.textContent.includes('Example League'),'League directory missing');
  host.querySelector('.sah-league-row').click();await step();check(host.querySelector('.sah-league-detail').textContent.includes('Competition health'),'League support missing');
  const button=text=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===text);
  button('Delete league…').click();const input=host.querySelector('.sah-confirm-form input'),submit=button('Delete league');check(submit.disabled,'Delete confirmation must start disabled');input.value='wrong';input.dispatchEvent(new Event('input'));check(submit.disabled,'Wrong name enables deletion');input.value='Example League';input.dispatchEvent(new Event('input'));check(!submit.disabled,'Exact name should enable delete');
  button('Cancel').click();button('Join as support admin').click();await step();check(opened[0]?.role==='admin'&&requests.at(-1).p.action==='join','Support membership not joined');check(host.scrollWidth<=host.clientWidth+1,'League support horizontal overflow');
  window.fetch=oldFetch;window.confirm=oldConfirm;
 }
 document.documentElement.dataset.wardrobeSmoke='passed';
}catch(e){document.documentElement.dataset.analyticsError='Victor wardrobe: '+e.message;}
</script></body></html>`;
const preview=String(await readFile('public/private-preview/victors-sorrow.html')).replace('</body>',`<script type="module">
import './victors-sorrow.js';
import {createPrologue,prologueTransition,prologuePath,PORTALS,LORE} from './victors-sorrow-prologue.js';
import {createRun,transition,findPath,DIRECTIONS,W,H,mirrorDistance,mirrorLinks,vaultSolution,tile} from './victors-sorrow-engine.js';
import {LEDGER_KEY,normalizeLedger} from './victors-sorrow-rewards.js';
import {createFractalRun,createFusionRun,convergenceTransition,convergenceTile,convergenceSurvey,convergenceFindPath,fractalPlan,fusionPlan,CONVERGENCE_ENDING} from './victors-sorrow-convergence.js';
import {createSanctuaryRun,sanctuaryTransition,sanctuaryTile,sanctuaryFindPath,sanctuaryPlan,sanctuaryStationInfo,sanctuaryReserves} from './victors-sorrow-sanctuary.js';
try{
 const q=s=>document.querySelector(s),check=(v,m)=>{if(!v)throw Error(m)},mirrors=[[4,5],[4,2],[8,2],[8,7],[10,7],[10,9]];
 let shadow,hallShadow;
 function hallMove(dx,dy){const dir=DIRECTIONS.findIndex(d=>d[0]===dx&&d[1]===dy);q('[data-hall-dir="'+dir+'"]').click();hallShadow=prologueTransition(hallShadow,{type:'move',dx,dy});}
 function hallTravel(x,y){const plan=prologuePath(hallShadow,x,y);check(plan,'hall target unreachable');for(const [dx,dy] of plan.path)hallMove(dx,dy);if(plan.face)hallMove(...plan.face);}
 function hallUse(){q('#vs-hall-use').click();hallShadow=prologueTransition(hallShadow,{type:'interact'});}
 async function choosePath(route,stage){
  if(q('#vs-prologue').hidden){q('#vs-revisit').click();hallShadow=createPrologue(true);}
  if(!q('#vs-cover-story').hidden){q('#vs-story-next').click();hallShadow=createPrologue();}
  if(!hallShadow||hallShadow.chosen)hallShadow=createPrologue(true);
  if(hallShadow.memories!==3){hallTravel(6,7);hallUse();hallTravel(6,4);hallUse();}
  const door=PORTALS.find(p=>p.key===route);hallTravel(door.x,door.y);
  check(q('#vs-hall-target-title').textContent===LORE[route].legend&&q('#vs-hall-target-body').textContent===LORE[route].rules,'door rules absent');
  check(q('#vs-hall-use').textContent==='Enter Path of '+LORE[route].name&&q('#vs-layout').hidden,'path committed before explicit entry');
  hallUse();check(hallShadow.chosen===route,'hall choice not recorded');
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){check(q('#vs-hall-map').classList.contains('is-entering')&&q('#vs-hall-use').disabled,'door entry transition missing');check(q('#vs-layout').hidden,'trial opened before walking through door');}
  for(let i=0;i<100&&!q('#vs-prologue').hidden;i++)await new Promise(r=>setTimeout(r,20));
  q('[data-stage="'+stage+'"]').click();check(q('#vs-prologue').hidden&&!q('#vs-lobby').hidden&&q('#vs-world-title').textContent==='Path of '+LORE[route].name,'path confirmation failed');
 }
 async function start(route,party){await choosePath(route,1);if(route!=='corruption')for(const i of party)q('[data-slot="'+i+'"]').click();check(!q('#vs-enter').disabled,'party selection');q('#vs-enter').click();shadow=createRun(route,party);check(!q('#vs-world-controls').hidden&&q('#vs-lobby').hidden,'enter trial');}
 function move(dx,dy){const dir=DIRECTIONS.findIndex(d=>d[0]===dx&&d[1]===dy);q('[data-dir="'+dir+'"]').click();shadow=transition(shadow,{type:'move',dx,dy});}
 function select(i){q('[data-slot="'+i+'"]').click();shadow=transition(shadow,{type:'select',index:i});}
 function travel(x,y){const p=findPath(shadow,x,y);check(p,'target inaccessible '+x+','+y);for(const [dx,dy] of p.path)move(dx,dy);if(p.face)move(...p.face);}
 function use(x,y,i){if(i!==undefined)select(i);travel(x,y);q('#vs-use').click();shadow=transition(shadow,{type:'use',dx:shadow.facing[0],dy:shadow.facing[1]});}
 function solveLight(){use(2,5,2);check(q('#vs-message').textContent.includes('hidden mirrors'),'Flash reveal missing');while(shadow.mirrorPhase<2){const old=shadow.mirrorPhase,current=mirrorDistance(shadow);const i=Array.from({length:old===0?3:6},(_,i)=>i).find(i=>{const mask=[i,...mirrorLinks(shadow,i)].reduce((m,n)=>m^(1<<n),shadow.mirrors);return mirrorDistance(shadow,mask)===current-1;});check(i!==undefined,'mirror solution');use(...mirrors[i]);if(old===0&&shadow.mirrorPhase===1){check(q('#vs-counter').textContent.includes('1 / 3')&&q('#vs-message').textContent.includes('hidden chamber'),'second circuit was not revealed');}}check(q('#vs-counter').textContent.includes('2 / 3'),'light circuit completion');travel(11,9);check(q('#vs-world-label').textContent.includes('counterweight')&&q('#vs-root').dataset.environment==='vault','new room or vault environment did not load');}
 check(document.title.includes("The Victor's Sorrow"),'title');check(document.querySelectorAll('.vs-reward-card').length===4,'separate reward previews missing');const priorLedger=normalizeLedger(JSON.parse(localStorage.getItem(LEDGER_KEY)||'null'));
 check(!q('#vs-prologue').hidden&&q('#vs-layout').hidden,'prologue not shown on initial load');check(q('#vs-prologue-art').dataset.scene==='cover'&&q('#vs-story-next').textContent==='Begin journey'&&!q('#vs-title-overlay').hidden,'entry screen missing');
 check(getComputedStyle(q('#vs-prologue-art')).backgroundImage.includes('data:image/webp'),'illustrated cover not present');
 q('#vs-story-next').click();hallShadow=createPrologue();check(!q('#vs-hall').hidden&&q('#vs-cover-story').hidden&&q('#vs-layout').hidden,'walkable prologue did not load');
 // Keyboard movement reaches the first object; explicit interaction reveals lore.
 q('#vs-hall-map').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));hallShadow=prologueTransition(hallShadow,{type:'move',dx:0,dy:-1});
 check(q('#vs-hall-use').textContent==='Inspect trophy','keyboard movement did not approach trophy');hallUse();check(q('#vs-hall-progress').textContent.includes('1 / 2')&&q('#vs-hall-text').textContent.includes('Victini'),'trophy lore missing');
 hallTravel(2,1);check(q('#vs-hall-use').textContent==='Inspect sealed door','gate unlocked prematurely');hallUse();check(q('#vs-layout').hidden&&q('#vs-hall-title').textContent.includes('sealed'),'sealed gate entered prematurely');
 hallTravel(6,4);hallUse();check(q('#vs-hall-progress').textContent.includes('2 / 2')&&q('#vs-hall-text').textContent.includes('Kyurem'),'relic lore missing');
 check(document.documentElement.scrollWidth<=innerWidth+1,'intro horizontal overflow');
 const hallBoard=q('.vs-hall-map').getBoundingClientRect(),hallHud=q('.vs-hall-hud').getBoundingClientRect();
 check(innerWidth>=820?hallHud.left>=hallBoard.right-1:hallHud.top>=hallBoard.bottom-1,'hall controls are not in the responsive dock');
 await start('truth',[1,2,4]);check(q('[data-slot="0"]').disabled,'Truth reserve locked');q('#vs-survey-toggle').click();check(q('#vs-world-label').textContent==='Read-only survey'&&q('#vs-world-controls').hidden,'Truth survey must be noninteractive');q('#vs-survey-room').value='2';q('#vs-survey-room').dispatchEvent(new Event('change'));check(q('#vs-counter').textContent.includes('0 / 3'),'survey advanced live memories');q('#vs-survey-toggle').click();check(!q('#vs-world-controls').hidden,'survey did not return to live play');travel(2,5);q('#vs-use').click();check(!q('#vs-lobby').hidden&&q('#vs-message').textContent.includes('requires Flash'),'wrong action failed to reset Truth');
 q('#vs-enter').click();shadow=createRun('truth',[1,2,4]);
 const board=q('#vs-map-frame').getBoundingClientRect(),dock=q('.vs-world-hud').getBoundingClientRect();
 check(innerWidth>=1100?dock.left>=board.right-1:dock.top>=board.bottom-1,'trial controls are not in the responsive dock');
 check(document.documentElement.scrollWidth<=innerWidth+1,'trial dock horizontal overflow');solveLight();use(3,7,4);check(tile(shadow,9,6)==='b'&&q('#vs-message').textContent.includes('Woven vault discovered'),'concealed vault state');
 select(1);const steps=vaultSolution(shadow);check(steps?.length>=9,'substantial weight puzzle');
 for(const {box:[x,y],dir} of steps){const [dx,dy]=DIRECTIONS[dir];travel(x-dx,y-dy);move(dx,dy);q('#vs-use').click();shadow=transition(shadow,{type:'use',dx,dy});check(!shadow.failed&&q('#vs-lobby').hidden,'correct weight push failed at '+x+','+y+': '+q('#vs-message').textContent);}
 check(q('#vs-counter').textContent.includes('3 / 3')&&q('#vs-message').textContent.includes('hidden exit'),'hidden exit did not emerge');travel(11,9);check(!q('#vs-complete').hidden,'trial did not complete');
 check(!q('#vs-next').hidden,'next trial missing');q('#vs-next').click();check(!q('#vs-interlude').hidden,'chapter cutscene missing');q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();check(q('#vs-stage-title').textContent.includes('Water Under the Bridge')&&q('#vs-world-title').textContent==='Path of Truth'&&q('#vs-root').dataset.environment==='water','next trial did not retain path');
 let san;const channels=[[2,5],[6,5],[10,5],[4,2],[4,8],[8,2],[8,8]];
 async function sanStart(route,party,continueRun=false){if(!continueRun)await choosePath(route,2);if(route!=='corruption')for(const i of party)q('[data-slot="'+i+'"]').click();check(!q('#vs-enter').disabled,'Sanctuary party selection');q('#vs-enter').click();san=createSanctuaryRun(route,party);}
 function sanSelect(i){q('[data-quick-slot="'+i+'"]').click();san=sanctuaryTransition(san,{type:'select',index:i});}
 function sanMove(dx,dy){const dir=DIRECTIONS.findIndex(d=>d[0]===dx&&d[1]===dy);q('[data-dir="'+dir+'"]').click();san=sanctuaryTransition(san,{type:'move',dx,dy});}
 function sanFollow(p){for(const [dx,dy] of p.path)sanMove(dx,dy);if(p.face)sanMove(...p.face);}
 function sanTravel(x,y){if(san.party.includes(3))sanSelect(3);for(let n=0;n<7;n++){const p=sanctuaryFindPath(san,x,y);if(p){sanFollow(p);return;}let discovered=false;for(const [gx,gy] of channels){const t=sanctuaryTile(san,gx,gy);if(t!=='g'&&t!=='~')continue;const path=sanctuaryFindPath(san,gx,gy);if(!path)continue;const old=san.seen;sanFollow(path);if(san.seen!==old){discovered=true;break;}}if(!discovered)break;}throw Error('Sanctuary target unreachable '+x+','+y);}
 function sanUse(x,y,skill){sanTravel(x,y);if(skill!==undefined)sanSelect(skill);q('#vs-use').click();san=sanctuaryTransition(san,{type:'use',dx:san.facing[0],dy:san.facing[1]});}
 function sanSolve(route,first=0){sanUse(2,8,2);check(!q('#vs-tides').hidden&&!q('#vs-chart').hidden,'hydraulic chart was not revealed');const plan=sanctuaryPlan(san,{firstAnchor:first});check(plan?.length>=9,'Sanctuary plan missing');for(const a of plan){if(a.type==='turn')sanUse(...a.at,route==='ideals'?undefined:1);else if(a.type==='claim')sanUse(...a.at);else{const st=sanctuaryStationInfo({...san,seen:63},...a.at);sanUse(...a.at,st.skill);check(!q('#vs-anchor-panel').hidden,'station exchange panel missing');const i=sanctuaryReserves(san)[0];q('#vs-anchor-in').value=String(i);q('#vs-anchor-confirm').click();san=sanctuaryTransition(san,{type:'anchor-confirm',incoming:i});check(q('[data-slot="'+st.skill+'"]').disabled&&q('[data-slot="'+st.skill+'"]').textContent.includes('Stationed')&&q('#vs-ability').textContent.includes(' · '),'stationed companion not retained in world');check(q('#vs-anchor-panel').hidden,'station panel did not close');}check(!san.failed&&q('#vs-lobby').hidden,'Sanctuary action failed: '+q('#vs-message').textContent);}check(q('#vs-counter').textContent.includes('3 / 3'),'Sanctuary memories not complete');sanTravel(11,9);check(!q('#vs-complete').hidden&&q('#vs-completion-title').textContent.includes('Water Under the Bridge'),'Sanctuary trial not complete');check(!q('#vs-next').hidden&&q('#vs-next').textContent.includes('Fractal Matters'),'third trial missing');}
 
 let con;
 async function conStart(route,stage,party,continueRun=false){if(!continueRun)await choosePath(route,stage);if(route!=='corruption')for(const i of party)q('[data-slot="'+i+'"]').click();check(!q('#vs-enter').disabled,'convergence companion selection');q('#vs-enter').click();con=(stage===3?createFractalRun:createFusionRun)(route,party);}
 function conSelect(i){q('[data-quick-slot="'+i+'"]').click();con=convergenceTransition(con,{type:'select',index:i});}
 function conMove(dx,dy){const d=DIRECTIONS.findIndex(v=>v[0]===dx&&v[1]===dy);q('[data-dir="'+d+'"]').click();con=convergenceTransition(con,{type:'move',dx,dy});}
 function conUse(){q('#vs-use').click();con=convergenceTransition(con,{type:'use',dx:con.facing[0],dy:con.facing[1]});check(!con.failed&&!q('#vs-world-controls').hidden,'convergence action failed: '+q('#vs-message').textContent);}
 function conPath(tx,ty){
  const view=convergenceSurvey(con.stage,con.route,con,con.phase),direct=['.','g','Y','E'].includes(convergenceTile(view,tx,ty)),queue=[{x:con.x,y:con.y,p:[]}],seen=new Set();
  for(const {x,y,p} of queue){const key=x+','+y;if(seen.has(key))continue;seen.add(key);
   if(direct&&x===tx&&y===ty)return p;
   if(!direct&&Math.abs(tx-x)+Math.abs(ty-y)===1&&convergenceFindPath({...view,x,y},tx,ty)?.path.length===0)return [...p,{type:'face',dx:tx-x,dy:ty-y}];
   for(const [dx,dy] of DIRECTIONS){const t=convergenceTile(view,x+dx,y+dy);if(['.','g','Y','E'].includes(t))queue.push({x:x+dx,y:y+dy,p:[...p,{type:'move',dx,dy}]});else if(t==='f'&&con.party.includes(5))queue.push({x:x+2*dx,y:y+2*dy,p:[...p,{type:'fly',dx,dy}]});}
  }throw Error('Convergence target unreachable '+tx+','+ty+' '+con.route+' '+con.stage);
 }
 function conTravel(x,y){for(const a of conPath(x,y)){if(a.type==='fly'){conSelect(5);conMove(a.dx,a.dy);conUse();}else conMove(a.dx,a.dy);} }
 function conAt(x,y,skill){conTravel(x,y);if(skill!==undefined)conSelect(skill);conUse();}
 function conFind(t){for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(convergenceTile(con,x,y)===t)return [x,y];throw Error('missing '+t);}
 function conFractal(route){conAt(1,8,2);check(q('#vs-chart').querySelector('summary').textContent==='Fold chart','fold chart missing');if(route==='ideals'){q('#vs-swap-out').value='2';q('#vs-swap-in').value='4';q('#vs-swap').click();con=convergenceTransition(con,{type:'swap',out:2,in:4});}
  for(let phase=0;phase<2;phase++){const plan=fractalPlan(con);check(plan?.length>=4,'fold plan missing');for(const a of plan)conAt(...a.at,a.skill);}
  check(q('#vs-counter').textContent.includes('3 / 3'),'fractal memories missing');conTravel(5,6);check(!q('#vs-complete').hidden&&q('#vs-completion-title').textContent.includes('Fractal Matters')&&!q('#vs-next').hidden,'fractal finish');q('#vs-next').click();check(!q('#vs-interlude').hidden,'chapter cutscene missing');q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();check(q('#vs-stage-title').textContent.includes('Trial by Fusion and Flames')&&q('#vs-world-title').textContent==='Path of '+LORE[route].name&&q('#vs-root').dataset.environment==='fusion','finale did not retain path');
 }
 function conFusion(route,all){conAt(1,8,2);check(q('#vs-chart').querySelector('summary').textContent==='Thermal chart','thermal chart missing');for(let core=0;core<3;core++){conAt(...conFind('k'));check(q('#vs-tides').textContent.includes('Heat'),'heat HUD missing');const plan=fusionPlan(con);check(plan?.length>=4,'thermal plan missing');for(const a of plan)conAt(...a.at,a.skill);check(q('#vs-counter').textContent.includes((core+1)+' / 3'),'delivery did not advance memory');}
  conTravel(5,6);check(!q('#vs-complete').hidden&&q('#vs-next').hidden,'finale completion missing');check(q('#vs-ending').textContent.includes(CONVERGENCE_ENDING),'shared convergence ending missing');check(q('#vs-completion-title').textContent===(all?'The Victor’s Sorrow complete':'Trial by Fusion and Flames complete'),'full quest completion incorrect');const rewards=normalizeLedger(JSON.parse(localStorage.getItem(LEDGER_KEY)||'null'));check(rewards[route]===priorLedger[route]+(all?1:0),'full consecutive clear was not recorded correctly or practice granted a reward');check(q('#vs-reward-result').textContent.includes(all?'Path set earned':'Finale practice clear')||all&&q('#vs-reward-result').textContent.includes('Path cleared again'),'reward completion feedback missing');if(all){q('#vs-view-rewards').click();check(q('#vs-reward-gallery').open&&q('[data-reward="truth"] .vs-reward-state').textContent.includes('Collected'),'reward gallery did not retain clear');}check(document.documentElement.scrollWidth<=innerWidth+1,'finale overflow');
 }
 await sanStart('truth',[1,2,3],true);sanSolve('truth');q('#vs-next').click();check(!q('#vs-interlude').hidden,'chapter cutscene missing');q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();check(q('#vs-root').dataset.environment==='fractal','Fractal environment missing');await conStart('truth',3,[1,2,5],true);conFractal('truth');await conStart('truth',4,[1,2,3],true);conFusion('truth',true);
 q('#vs-exit').click();await sanStart('ideals',[1,2,3]);sanSolve('ideals',2);check(q('#vs-party-rule').textContent.includes('0 exchanges'),'station replacements not charged to exchanges');q('#vs-next').click();check(!q('#vs-interlude').hidden,'chapter cutscene missing');q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();q('#vs-interlude-continue').click();await conStart('ideals',3,[1,2,5],true);conFractal('ideals');await conStart('ideals',4,[2,3,4],true);conFusion('ideals',false);
 q('#vs-exit').click();await start('ideals',[1,2,4]);move(0,-1);check(!q('#vs-swap-panel').hidden&&!q('[data-slot="0"]').disabled,'Ideals exchange missing');q('[data-slot="0"]').click();check(q('#vs-swap-in').value==='0','reserve card selection');q('#vs-swap-out').value='4';q('#vs-swap').click();check(q('#vs-party-rule').textContent.includes('1 exchange')&&q('#vs-ability').textContent.includes('Rock Smash'),'mid-room exchange failed');q('#vs-room-reset').click();check(q('#vs-party-rule').textContent.includes('1 exchange'),'room reset incorrectly refunded exchange');
 q('#vs-exit').click();await start('corruption',[0,1,2,3,4,5]);check(Array.from(document.querySelectorAll('[data-slot]')).every(b=>!b.disabled),'all six active');check(q('#vs-swap-panel').hidden,'corruption exchange panel');q('#vs-exit').click();await conStart('corruption',3,[0,1,2,3,4,5]);conFractal('corruption');await conStart('corruption',4,[0,1,2,3,4,5],true);conFusion('corruption',false);
 check(q('#vs-world-controls').closest('.vs-world'),'movement controls are not next to the map');check(document.documentElement.scrollWidth<=innerWidth+1,'preview horizontal overflow');
 document.documentElement.dataset.victorSmoke='passed';
}catch(e){document.documentElement.dataset.analyticsError=e.message;}
</script></body>`);
const server=createServer(async(req,res)=>{try{if(req.url==='/victor-preview'){res.writeHead(200,{'content-type':'text/html'});res.end(preview);return;}if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});res.end(html);return;}const item=assets[new URL(req.url,'http://localhost').pathname];if(!item){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':item[1]});res.end(await readFile(item[0]));}catch{res.writeHead(500);res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{for(const size of ['390,844','1440,900']){await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,markers:['data-hub-smoke="passed"','data-wardrobe-smoke="passed"']});console.log('Site admin hub browser smoke passed',size);await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/victor-preview',size,markers:['data-victor-smoke="passed"']});console.log('Victor’s Sorrow browser smoke passed',size)}}finally{await new Promise(r=>server.close(r))}
