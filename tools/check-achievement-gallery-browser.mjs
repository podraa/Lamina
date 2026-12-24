import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
const paths={
 '/polish.css':['public/css/pages/lamina-collection-polish.css','text/css'],
 '/career.js':['public/js/services/lamina-career.js','text/javascript'],
 '/career.css':['public/css/pages/lamina-career.css','text/css'],
 '/gallery.js':['public/js/services/lamina-achievement-gallery.js','text/javascript'],
 '/workspace.css':['public/css/pages/lamina-workspace.css','text/css'],
 '/gallery.css':['public/css/pages/lamina-achievement-gallery.css','text/css'],
 '/spotlight.css':['public/css/pages/lamina-release-spotlight.css','text/css']
};
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/workspace.css"><link rel="stylesheet" href="/gallery.css"><link rel="stylesheet" href="/spotlight.css"><link rel="stylesheet" href="/career.css"><link rel="stylesheet" href="/polish.css"><style>body{margin:0}#root{width:min(calc(100vw - 16px),1100px);margin:8px auto}</style></head><body data-theme="trainer"><main id="root"></main><script src="/gallery.js"></script><script src="/career.js"></script><script>
(async()=>{try{
 const root=document.querySelector('#root');
 const definitions=Array.from({length:40},(_,i)=>({id:'A'+i,name:'Achievement '+String(i).padStart(2,'0'),description:'Win a verified battle under this condition.'})).concat({id:'S40',name:'Hidden mystery',description:'Do not expose',secret:true});
 const awards=[{achievementId:'A1',replayId:'gen9-20',seasonId:'new',seasonName:'Current',turn:5},{achievementId:'A2',replayId:'gen9-10',seasonId:'old',seasonName:'Historical',turn:12}];
 let saved=null;LaminaAchievementGallery.render(root,{ready:true,definitions,awards},{loadShowcase:async()=>null,saveShowcase:async ids=>{saved=ids;}});await new Promise(r=>setTimeout(r,0));
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const grid=root.querySelector('.lag-grid'),summary=root.querySelector('.lag-summary');
 check(grid.children.length===16,'page limit');
 check(grid.getBoundingClientRect().top<420,'collection starts too far down');
 check(root.scrollWidth<=root.clientWidth+1,'horizontal overflow');
 check(summary.getBoundingClientRect().height<150,'oversized collection summary');
 check(!root.textContent.includes('Hidden mystery'),'secret leaked');
 root.querySelector('.lag-pager button[aria-label="Next achievements page"]').click();
 check(grid.children.length===16&&root.querySelector('.lag-pager span').textContent==='2 / 3','next page');
 root.querySelector('.lag-tabs button[data-status="earned"]').click();
 check(grid.children.length===2,'unlocked filter');
 grid.querySelector('button').click();
 check(document.querySelector('.lag-dialog[open]')?.textContent.includes('Battle history'),'detail dialog');
 check(document.querySelector('.lag-dialog a')?.href==='https://replay.pokemonshowdown.com/gen9-20','canonical replay link');
 document.querySelector('.lag-dialog button').click();
 root.querySelector('.lag-screen-nav button[data-view="recent"]').click();
 check(root.querySelector('.lag-grid').closest('.lag-screen').hidden,'collection hidden in recent');
 check(root.querySelectorAll('.lag-recent-group').length===2,'recent groups');
 root.querySelector('.lag-screen-nav button[data-view="showcase"]').click();
 check(!root.querySelector('.lag-feature-grid').closest('.lag-screen').hidden,'showcase visible');
 check(root.scrollWidth<=root.clientWidth+1,'showcase overflow');
 root.querySelector('.lag-showcase-head button').click();
 const pin=document.querySelector('.lag-pin-dialog[open]');check(!!pin,'showcase editor');
 pin.querySelector('.lag-pin-choice[aria-pressed=true]').click();pin.querySelector('.primary-action').click();await new Promise(r=>setTimeout(r,0));
 check(saved?.length===1,'showcase saved');check(root.querySelector('.lag-feature-grid').children.length===1,'saved selection displayed');
 const launch=document.createElement('dialog');launch.className='release-spotlight-dialog';launch.setAttribute('aria-labelledby','releaseSpotlightTitle');
 launch.append(LaminaAchievementGallery.spotlightContent({title:'Achievements have arrived',description:'Unlock achievements in official battles, discover secrets and build your personal showcase in My Team.'},{preview:true}));
 const actions=document.createElement('div');actions.className='release-spotlight-actions';const cta=document.createElement('button');cta.className='primary-action';cta.textContent='Close preview';actions.append(cta);launch.append(actions);document.body.append(launch);launch.showModal();
 check(launch.querySelector('.release-spotlight-count strong').textContent==='77','standard challenge count');
 check([...launch.querySelectorAll('.release-spotlight-example')].map(x=>x.dataset.tier).join(',')==='poke,great,ultra,master','examples match real rarity');
 check(launch.querySelectorAll('.lag-ball').length===4,'real collectible icons');
 check(launch.scrollWidth<=launch.clientWidth+1,'announcement horizontal overflow');
 check(launch.scrollHeight<=launch.clientHeight+2,'announcement should fit phone viewport');
 check(cta.getBoundingClientRect().bottom<=window.innerHeight,'announcement action below viewport');
 launch.close();launch.remove();
 const career={totals:{games:5,wins:4,losses:1,winRate:80,championships:1,discovered:40,drafted:2,used:1,defeated:37},history:[{seasonId:'s1',name:'Season 1',teams:['Old Team'],games:5,wins:4,losses:1,champion:'Old Team'}],partial:true,legacyCount:1,quirks:[{name:'Creature of habit',description:'Pikachu entered all five battles.',pokemon:'Pikachu'}],trophies:[{name:'League champion',description:'Season 1 · Old Team',earned:true,kind:'championship'},{name:'Veteran',description:'Win 25 verified battles',value:4,target:25,earned:false,kind:'milestone'}],pokemon:Array.from({length:40},(_,i)=>({formId:i===0?'pikachu':'pokemon-'+i,name:i===0?'Pikachu':'Pokémon '+i,drafted:i<2?1:0,used:i===0?5:0,defeated:i>2?1:0,kills:0,deaths:0,seasons:['Season 1'],bySeason:[{seasonId:'s1',name:'Season 1',drafted:i<2?1:0,rostered:0,used:i===0?5:0,defeated:i>2?1:0,kills:0,deaths:0}]}))};
 root.replaceChildren(LaminaCareer.dashboard(career,{catalogueProfiles:[{id:'pikachu',name:'Pikachu',types:['Electric']},{id:'bulbasaur',name:'Bulbasaur',types:['Grass','Poison']}]}));
 check(root.querySelector('.lc-tab[aria-pressed=true]')?.dataset.careerSection==='pokedex','Pokédex should be the default');
 const tab=key=>root.querySelector('.lc-tab[data-career-section="'+key+'"]').click();tab('legacy');
 check(root.textContent.includes('Old Team')&&root.textContent.includes('80%')&&root.textContent.includes('legacy season record'),'career overview failed');
 root.querySelector('.lc-season-block .small-button').click();check(root.querySelectorAll('.lc-controls select')[1].value==='s1','season link should open filtered Pokédex');
 const seasonFilter=root.querySelectorAll('.lc-controls select')[1];seasonFilter.value='';seasonFilter.dispatchEvent(new Event('change'));
 check(root.querySelectorAll('.lc-mon').length===36,'Pokédex pagination');
 root.querySelector('.lc-pager button:last-child').click();check(root.querySelectorAll('.lc-mon').length===4,'Pokédex next page');
 const dexFilter=root.querySelector('.lc-controls select');dexFilter.value='used';dexFilter.dispatchEvent(new Event('change'));check(root.querySelectorAll('.lc-mon').length===1&&root.querySelector('.lc-mon').textContent.includes('Pikachu'),'Pokédex used filter');
 root.querySelector('.lc-mon').click();const dossier=window.matchMedia('(max-width: 760px)').matches?document.querySelector('.lc-dex-dialog[open]'):root.querySelector('.lc-dex-detail');check(dossier?.textContent.includes('Battles entered')&&dossier?.textContent.includes('Pikachu'),'Pokédex details');document.querySelector('.lc-dex-dialog[open]')?.close();
 dexFilter.value='missing';dexFilter.dispatchEvent(new Event('change'));check(root.querySelectorAll('.lc-mon').length===1&&root.querySelector('.lc-mon').textContent.includes('Bulbasaur'),'unrecorded catalogue filter');
 dexFilter.value='all';dexFilter.dispatchEvent(new Event('change'));const typeFilter=root.querySelectorAll('.lc-controls select')[2];typeFilter.value='Electric';typeFilter.dispatchEvent(new Event('change'));check(root.querySelectorAll('.lc-mon').length===1&&root.querySelector('.lc-mon').textContent.includes('Pikachu'),'exact type filter');
 check(root.scrollWidth<=root.clientWidth+1,'Pokédex horizontal overflow');tab('quirks');check(root.textContent.includes('Creature of habit'),'coach quirk missing');tab('trophies');check(root.querySelectorAll('.lc-trophy').length===2&&root.querySelectorAll('.lc-trophy.is-earned').length===1,'trophy progress inaccurate');check(root.scrollWidth<=root.clientWidth+1,'trophy horizontal overflow');
 document.documentElement.dataset.gallerySmoke='passed';
}catch(e){document.documentElement.dataset.analyticsError=e.message;}})();
</script></body></html>`;
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});res.end(html);return;}const item=paths[req.url];if(!item){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':item[1]});res.end(await readFile(item[0]));}catch{res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const size of ['390,844','1440,900']){await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,markers:['data-gallery-smoke="passed"']});console.log('Achievement gallery browser smoke passed',size);}}
finally{await new Promise(r=>server.close(r));}

await import('./check-collection-design-browser.mjs');
