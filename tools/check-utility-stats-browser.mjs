// Exercise the live Stats renderer and shared leaderboard component with a
// deterministic, scoped fixture; no network or production data.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
import {auditUtility} from '../worker/lamina-utility-audit.mjs';
import {projectUtility} from '../worker/lamina-utility-projection.mjs';
const keys=['completedPivots','hazardsSet','ownHazardTypesCleared','allyHealing','hazardDamage','statusDamage','otherDamage','selfHealing'];
const metrics=value=>Object.fromEntries(keys.map(key=>[key,{known:true,value,moves:value?{Example:value}:{}}]));
const pokemon=(team,species,formId,value)=>({species,formId,franchiseName:team,games:1,sentInGames:1,sentOut:2,kills:value,deaths:0,assists:value,damageDealt:60*value,damageTaken:30,directDamage:40*value,indirectDamage:20*value,damageSplitKnown:true,damageHealed:10,healingKnown:true,healingProvided:10,healingProvidedKnown:true,observedMoves:[{name:'U-turn',uses:2}],observedItems:[],observedAbilities:[],utility:metrics(value)});
const raw={formatid:'gen9ou',log:['|player|p1|A','|player|p2|B','|gen|9','|gametype|singles','|poke|p1|Mew','|poke|p1|Corviknight','|poke|p2|Slowbro','|switch|p1a: Mew|Mew|100/100','|switch|p2a: Slowbro|Slowbro|100/100','|turn|1','|move|p1a: Mew|Stealth Rock|p2a: Slowbro','|-sidestart|p2: B|move: Stealth Rock','|turn|2','|move|p1a: Mew|U-turn|p2a: Slowbro','|-damage|p2a: Slowbro|60/100','|switch|p1a: Corviknight|Corviknight|100/100|[from] U-turn','|win|A'].join('\n')};
const audited=auditUtility(raw);
if(!audited.ok||audited.counts.completedPivots!==1||audited.counts.hazardsSet!==1)throw Error('Audit fixture invalid');
const games=Array.from({length:3},(_,i)=>{
 const mons=[pokemon('Alpha','Mew','mew',2),pokemon('Alpha','Corviknight','corviknight',1),pokemon('Beta','Slowbro','slowbro',1)];
 const hp={unknownEvents:0,rows:[{direction:'damage',category:'Entry hazard',effect:'Stealth Rock',amount:12.5,sourceTeam:'Alpha',targetTeam:'Beta',sourceFormId:'mew',targetFormId:'slowbro'}]};
 const utility=projectUtility({utilityEvidence:audited.evidence,hpFlow:{unknownEvents:0,rows:[{...hp.rows[0],targetSide:'p2'}]}},mons,{p1:'Alpha',p2:'Beta'},(side,species)=>mons.find(m=>m.franchiseName===(side==='p1'?'Alpha':'Beta')&&m.species.toLowerCase()===species.toLowerCase()),hp);
 if(!mons[0].utility.completedPivots.known||mons[0].utility.completedPivots.value!==1||mons[0].utility.hazardDamage.value!==12.5)throw Error('Audited fixture projection invalid');
 // A two-appearance cumulative leader must rank above longer samples.
 if(i<2)mons.push(pokemon('Alpha','Mamoswine','mamoswine',4));
 return {id:'gen9-test-'+i,week:String(i+1),teams:['Alpha','Beta'],coaches:['A','B'],winner:'Alpha',uploadtime:i,pokemon:mons,utility,hpFlow:hp,luckTeams:[],luckPokemon:[],events:[],misc:null};
});
const data={performance:{detail:{games,excluded:0,limited:false},season:{name:'Test season'}},rosters:{teams:[{franchiseName:'Alpha',colour:'#226688',pokemon:[{name:'Mew',points:10}]},{franchiseName:'Beta',colour:'#663322',pokemon:[{name:'Slowbro',points:8}]}]}};
const script=`<script>
try {
 const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
 const append=(n,...xs)=>{n.append(...xs);return n;},btn=(label,action,cls='')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',action);return b;};
 const state={controls:{'compact-golden':{min:'10'}}},root=document.getElementById('viewRoot');
 const ui={el,append,btn,heading:(label,desc)=>append(el('header'),el('h2','',label),el('small','',desc)),icon:(_,name)=>el('span','mon-glyph',name.slice(0,1)),link:(label,href)=>{const n=el('a','',label);n.href=href;return n;},childrenEmpty:(p,title,desc)=>p.append(el('p','',title)),uiState:()=>state,card:()=>el('section'),pageTabs:(p,tabs,initial,paint)=>{const nav=el('nav','section-tabs'),body=el('div');const choose=k=>{state.tab=k;body.replaceChildren();paint(body,k);};for(const [id,label] of tabs){const b=btn(label,()=>choose(id),'section-tab');b.dataset.section=id;nav.append(b);}p.append(nav,body);choose(initial||tabs[0][0]);}};
 window.LaminaStatsUI.render(root,${JSON.stringify(data)},ui);
 const check=(x,label)=>{if(!x)throw Error(label);};
 const count=s=>root.querySelectorAll(s).length;
 check(count('.section-tabs button')===5,'five destinations');
 check(count('.analytics-leader-grid>section')===6,'six leader cards');
 const golden=[...root.querySelectorAll('.analytics-leader-grid>section')].find(n=>n.querySelector('h3')?.textContent==='Golden Fist');
 check(golden?.textContent.includes('Mamoswine')&&golden.textContent.includes('+8'),'Golden Fist overview includes the two-appearance +8 leader');
 root.querySelector('[data-section="leaderboards"]').click();
 check(count('.analytics-board-tabs button')===3,'three Pokemon boards');
 check(!root.querySelector('select[aria-label="Minimum appearances"]'),'Golden Fist has no minimum appearances control');
 check(root.querySelector('tbody tr')?.textContent.includes('Mamoswine')&&root.querySelector('tbody tr')?.textContent.includes('+8'),'Golden Fist full leaderboard ranks Mamoswine first despite stale minimum');
 const week=root.querySelector('select[aria-label="Week"]');week.value='3';week.dispatchEvent(new Event('change'));check(!root.querySelector('tbody').textContent.includes('Mamoswine'),'week scope remains effective');week.value='all';week.dispatchEvent(new Event('change'));
 root.querySelector('[data-stat-board="utility"]').click();
 check(root.textContent.includes('Completed pivots'),'utility metric selected');
 check(root.querySelector('select[aria-label="Minimum appearances"]')&&!root.querySelector('tbody').textContent.includes('Mamoswine'),'utility sample threshold retained');
 check(root.querySelector('tbody').textContent.includes('Mew'),'complete utility sample listed');
 const view=[...root.querySelectorAll('tbody button')].find(b=>b.textContent==='View');check(view,'evidence action');view.click();
 check(document.querySelector('dialog[open]').textContent.includes('U-turn'),'move-level evidence');
 document.querySelector('dialog[open]').close();
 root.querySelector('tbody .stat-mon').click();
 check(document.querySelectorAll('dialog[open] .analytics-contribution-lane').length===4,'four profile lanes');
 check(document.querySelectorAll('dialog[open] .stat-player-strip>div').length===5,'five headline metrics');
 const profile=document.querySelector('dialog[open]'),lanes=profile.querySelectorAll('.stat-profile-contribution');
 check(!profile.querySelector('.stat-mon-hero-record'),'no duplicated KDA');
 check(lanes.length===4&&[...lanes].every(n=>n.querySelector('.stat-profile-contribution-primary').getBoundingClientRect().height>0),'all four contribution headlines visible on phone and desktop');
 const util=profile.querySelector('[data-lane="utility"]');
 check(util.textContent.includes('Completed pivots')&&util.textContent.includes('Hazards set')&&util.textContent.includes('Hazards removed'),'utility card visible');
 check(util.querySelector('.stat-profile-contribution-primary strong').textContent==='3','populated utility total');
 check([...lanes].every(n=>n.scrollWidth<=n.clientWidth+2),'no card content horizontal overflow');
 util.querySelector('button').click();
 check(profile.querySelector('.stat-profile-utility-evidence details').open,'utility card opens detailed evidence');
 document.querySelector('dialog[open]').close();
 root.querySelector('[data-stat-board="damage"]').click();
 check(root.querySelector('select[aria-label="Minimum appearances"]')&&!root.querySelector('tbody').textContent.includes('Mamoswine'),'damage sample threshold retained');
 const source=root.querySelector('select[aria-label="Source"]');check(source,'damage source control');source.value='hazardDamage';source.dispatchEvent(new Event('change'));
 check(root.querySelector('tbody').textContent.includes('Mew'),'hazard source board');
 root.querySelector('[data-section="replays"]').click();
 const battle=[...root.querySelectorAll('button')].find(b=>b.textContent==='Analyse'||b.textContent==='Analyse battle');check(battle,'battle report action');battle.click();
 check(document.querySelectorAll('dialog[open] .stat-analysis-tab').length===3,'three primary battle views');
 check(document.querySelector('dialog[open]').textContent.includes('Observed luck'),'secondary luck access');
 document.querySelector('dialog[open]').close();
 root.querySelector('[data-section="hub"]').click();
 document.documentElement.dataset.utilityStatsSmoke='passed';
} catch(error){document.documentElement.dataset.analyticsError=error.message;}
</script>`;
const assets={'/stats.js':['public/js/services/lamina-stats-ui.js','text/javascript'],'/design.js':['public/js/services/lamina-design-preview.js','text/javascript'],'/workspace.css':['public/css/pages/lamina-workspace.css','text/css'],'/readable.css':['public/css/pages/lamina-stats-readable.css','text/css']};
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/workspace.css"><link rel="stylesheet" href="/readable.css"></head><body><main id="viewRoot"></main><script src="/design.js"></script><script src="/stats.js"></script>'+script+'</body></html>');}const a=assets[req.url];if(!a){res.writeHead(404);return res.end();}res.writeHead(200,{'content-type':a[1]});res.end(await readFile(a[0]));}catch{res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const size of ['390,844','1440,900'])await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,markers:['data-utility-stats-smoke="passed"']});console.log('Utility Stats mobile/desktop navigation and evidence smoke passed');}finally{await new Promise(r=>server.close(r));}
