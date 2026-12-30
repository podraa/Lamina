import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
const data={league:'Sample Battle League',season:'Season 2',publishedAt:'2026-12-17T12:00:00Z',matchCount:2,verifiedMatches:1,
 groups:[{name:'Conference A',teams:[{team:'A long franchise name for responsive layouts',rank:1,games:1,wins:1,losses:0,differential:3},{team:'Beta',rank:2,games:1,wins:0,losses:1,differential:-3}]},{name:'Conference B',teams:[{team:'Gamma',rank:1,games:0,wins:0,losses:0,differential:0}]}],
 rounds:[{week:'1',matches:[{home:'A long franchise name for responsive layouts',away:'Beta',result:{winner:'A long franchise name for responsive layouts',homeScore:3,awayScore:0}}]},{week:'2',matches:[{home:'Beta',away:'Gamma',result:null}]}],
 rosters:[{team:'A long franchise name for responsive layouts',pokemon:[{name:'Mega Charizard X',points:11},{name:'Eevee',points:null}]},{team:'Beta',pokemon:[{name:'Pikachu',points:4}]}],analytics:{replayCount:1,partial:false,pokemon:[{team:'A long franchise name for responsive layouts',name:'Mega Charizard X',brought:1,entered:1,kills:3,deaths:0,damageDealt:244,damageTaken:65,moves:[{name:'Flare Blitz',games:1,uses:3}],items:[{name:'Charizardite X',games:1}]},{team:'Beta',name:'Pikachu',brought:1,entered:1,kills:1,deaths:1,damageDealt:105,damageTaken:100,moves:[{name:'Thunderbolt',games:1,uses:2}],items:[{name:'Light Ball',games:1}]}]}};
const assets={
 '/css/pages/lamina-workspace.css':'text/css','/css/pages/lamina-layout.css':'text/css','/js/services/lamina-workspace-ui.js':'text/javascript','/js/services/pokemon.js':'text/javascript','/js/pokemon-dex-ids.js':'text/javascript',
 '/js/services/lamina-victor-rewards.js':'text/javascript','/js/services/lamina-spirit-ui.js':'text/javascript','/css/pages/lamina-leagues.css':'text/css','/js/pages/lamina-leagues.js':'text/javascript','/css/pages/lamina-entry.css':'text/css','/css/pages/lamina-public-entry.css':'text/css','/css/pages/lamina-demo.css':'text/css','/css/lamina-typography.css':'text/css',
 '/js/sbl-themes.js':'text/javascript','/js/pages/lamina-entry-theme.js':'text/javascript','/js/pages/lamina-demo.js':'text/javascript','/js/pages/lamina-demo-entry.js':'text/javascript','/js/pages/auth-pilot.js':'text/javascript','/assets/lamina-mark.svg':'image/svg+xml'
};
let published=true;
const dashboardProfile={identityMatchesLegacy:true,accountId:'sample-coach',memberships:[
 {leagueId:'league-one',leagueName:'Sample Battle League',role:'player',membershipStatus:'active',memberType:'player'},
 {leagueId:'league-two',leagueName:'A long league name for responsive membership cards',role:'owner',membershipStatus:'active',memberType:'player'},
 {leagueId:'league-three',leagueName:'Pending League',role:'player',membershipStatus:'pending',memberType:'player'}],
 franchiseAssignments:[{leagueId:'league-one',franchiseName:'Sample Franchise',assignmentStatus:'active'}]};
const dashboardCheck=`<script>
(async()=>{try{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 for(let i=0;i<100&&document.querySelector('#leagueDirectory').hidden;i++)await new Promise(r=>setTimeout(r,50));
 const cards=[...document.querySelectorAll('.league-card')];
 check(cards.length===2,'Dashboard active memberships');
 check(cards[0].getAttribute('href')==='/lamina-workspace.html?league=league-one&view=home','Dashboard selected workspace');
 check(cards[0].textContent.includes('Sample Franchise')&&cards[1].textContent.includes('League owner'),'Dashboard assignment and role');
 check(document.querySelector('#leagueRequestList').textContent.includes('Awaiting commissioner approval'),'Dashboard pending membership');
 check(!document.querySelector('#leagueActions').hidden,'Dashboard join/create actions');
 check(document.querySelector('#siteAdminLink').hidden,'Ordinary user cannot see platform admin navigation');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Dashboard horizontal overflow');
 check(cards.every(c=>c.getBoundingClientRect().width>200&&c.scrollWidth<=c.clientWidth+1),'Dashboard rows fit viewport');
 check(getComputedStyle(cards[0]).borderTopWidth==='0px'&&getComputedStyle(cards[0]).borderRadius==='0px','Directory avoids individual card containers');
 for(let i=0;i<100&&document.body.dataset.dashboardPalette!=='victor-theme-ideals';i++)await new Promise(r=>setTimeout(r,50));
 check(document.body.dataset.dashboardPalette==='victor-theme-ideals'&&document.body.dataset.paletteMode==='dark','Owned account theme applied');
 document.querySelector('#appearanceOpen').click();
 check(document.querySelector('#appearanceDialog').open,'Account appearance opens before league selection');
 const picker=document.querySelector('#dashboardTheme');
 check(picker.value==='victor-theme-ideals'&&!Array.from(picker.options).some(o=>o.value==='victor-theme-truth'),'Only owned earned palettes offered');
 picker.value='snowfall';picker.dispatchEvent(new Event('change'));
 for(let i=0;i<100&&document.body.dataset.dashboardPalette!=='snowfall';i++)await new Promise(r=>setTimeout(r,50));
 check(document.body.dataset.dashboardPalette==='snowfall','Saved appearance updates dashboard');
 document.querySelector('#appearanceClose').click();
 document.documentElement.dataset.publicDemoSmoke='passed';
}catch(e){document.documentElement.dataset.analyticsError=e.message;}})();
</script>`;
const checkScript=(landing,enabled,sample,account,embedded)=>`<script>
(async()=>{try{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async predicate=>{for(let n=0;n<100;n++){if(predicate())return;await pause(50);}throw Error('Public demo did not load');};
 if(${embedded}){
  await wait(()=>!document.querySelector('#demoContent').hidden);
  check(document.body.classList.contains('demo-embedded'),'Embedded layout');
  check(document.querySelector('#leagueName').textContent===(${enabled}?'Sample Battle League':'Lamina Sample League'),'Embedded dataset');
  check(document.querySelector('#demoOwnRoster .selected-roster-grid')!==null||document.querySelector('#demoOwnRoster').classList.contains('selected-roster-grid'),'Shared roster component');
 }else if(${account}){
  await wait(()=>!document.querySelector('#registerSection').hidden);
  check(document.querySelector('#registerTab').getAttribute('aria-current')==='page','Registration tab selected');
  check(document.querySelector('#signInSection').hidden,'Only registration form visible');
  check(document.querySelector('#registerPassword').minLength===12,'Password requirement preserved');
  check(document.documentElement.scrollWidth<=window.innerWidth+1,'Account page horizontal overflow');
 }else if(${landing}){
  if(${enabled}){await wait(()=>!document.querySelector('#publicDemoLink').hidden);check(document.querySelector('#sampleDemoLink').hidden,'Sample CTA should yield to published demo');}
  else {await pause(500);check(document.querySelector('#publicDemoLink').hidden,'Withdrawn CTA visible');check(!document.querySelector('#sampleDemoLink').hidden,'Fictional sample CTA missing');}
  check(document.querySelectorAll('h1').length===1,'Single landing headline');
  check(document.querySelector('.public-benefits').textContent.includes('For commissioners')&&document.querySelector('.public-benefits').textContent.includes('For coaches'),'Distinct audience benefits');
  const frame=document.querySelector('iframe[src*="embed=1"]');check(frame,'Interactive workspace frame');frame.loading='eager';frame.scrollIntoView();
  await wait(()=>frame.contentDocument?.documentElement.dataset.publicDemoSmoke==='passed');
  check(document.documentElement.scrollWidth<=window.innerWidth+1,'Landing horizontal overflow');
 }else if(${sample}){
  await wait(()=>!document.querySelector('#demoContent').hidden);
  check(document.querySelector('#leagueName').textContent==='Lamina Sample League','Fictional sample league');
  check(document.querySelector('#demoNotice').textContent.includes('does not contain actual league data'),'Sample data label');
  check(document.querySelector('#demoOwnRoster').textContent.includes('Dragonite')||document.querySelector('#demoOwnRoster').textContent.includes('Garchomp'),'Sample team roster');
  check(document.querySelectorAll('.demo-nav button').length===5,'Sample navigation');
 }else if(${enabled}){
  await wait(()=>!document.querySelector('#demoContent').hidden);
  check(document.querySelector('#leagueName').textContent==='Sample Battle League','League heading');
  check(document.querySelectorAll('#demoStandings .demo-table').length===2,'Standings groups');
  check(!document.querySelector('#my-team').hidden,'Starts in My Team');
  const team=document.querySelector('#demoTeam');team.value='A long franchise name for responsive layouts';team.dispatchEvent(new Event('change'));
  check(document.querySelector('#demoOwnRoster').textContent.includes('Mega Charizard X'),'Selected franchise roster');
  document.querySelector('[data-view="prep"]').click();
  check(!document.querySelector('#prep').hidden&&document.querySelector('#demoOpponent').value==='Beta','Prep opponent');
  check(document.querySelector('#demoPrepRosters').textContent.includes('Pikachu'),'Opponent usage');
  check(document.querySelector('#demoPrepDetail').textContent.includes('Thunderbolt')&&document.querySelector('#demoPrepDetail').textContent.includes('Light Ball'),'Opponent observation data');
  document.querySelector('[data-view="teams"]').click();
  const search=document.querySelector('#demoRosterSearch');search.value='Charizard';search.dispatchEvent(new Event('input'));
  check(document.querySelector('#demoRosters').textContent.includes('Mega Charizard X')&&!document.querySelector('#demoRosters').textContent.includes('Pikachu'),'Roster search');
  document.querySelector('[data-view="stats"]').click();check(document.querySelector('#demoStats').textContent.includes('Mega Charizard X'),'Pokémon leaderboard');
  check(document.querySelector('#demoStatDetail').textContent.includes('Flare Blitz'),'Pokémon battle observations');
  const statSearch=document.querySelector('#demoStatSearch');statSearch.value='Pikachu';statSearch.dispatchEvent(new Event('input'));
  check(document.querySelector('#demoStats').textContent.includes('Pikachu')&&!document.querySelector('#demoStats').textContent.includes('Mega Charizard X'),'Stats search');
  check(document.querySelector('#demoStatDetail').textContent.includes('Light Ball'),'Selected Pokémon item evidence');
  document.querySelector('[data-view="season"]').click();
  check(document.querySelector('#demoWeek').value==='1','Default unresolved week');
  const select=document.querySelector('#demoWeek');select.value='0';select.dispatchEvent(new Event('change'));
  check(document.querySelector('.demo-score').textContent==='3 : 0','Verified result');
  check(document.querySelector('#demoRosters').textContent.includes('Mega Charizard X'),'Published roster');
  check(document.documentElement.scrollWidth<=window.innerWidth+1,'Page horizontal overflow');
  for(const n of document.querySelectorAll('.demo-panel,.demo-fixture'))check(n.scrollWidth<=n.clientWidth+1,'Panel horizontal overflow');
 }else{
  await wait(()=>document.querySelector('#demoStatus').textContent.includes('No league demo'));
  check(document.querySelector('#demoContent').hidden,'Withdrawn data visible');
 }
 document.documentElement.dataset.publicDemoSmoke='passed';
}catch(e){document.documentElement.dataset.analyticsError=e.message;}})();
</script>`;
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://local'),path=url.pathname;
 if(path==='/api/pilot/personal/preferences/account'){res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(req.method==='PUT'?{saved:true}:{accountId:'sample-coach',theme:'victor-theme-ideals',spriteStyle:'2d',animatedSprites:false,themeFavorites:[],themeRecent:[],spirit:{allowedThemes:[]},victorRewards:{allowedThemes:['victor-theme-ideals']}}));return;}
 if(path==='/api/pilot/me'||path==='/api/pilot/admin/access'){res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(path.endsWith('/me')?dashboardProfile:{siteAdmin:{isSiteAdmin:false}}));return;}
 if(path==='/lamina-leagues.html'){const html=await readFile('public/lamina-leagues.html','utf8');res.writeHead(200,{'content-type':'text/html'});res.end(html.replace('</body>',dashboardCheck+'</body>'));return;}
 if(path==='/api/public/demo'){res.writeHead(published?200:404,{'content-type':'application/json','cache-control':'no-store'});res.end(req.method==='HEAD'?undefined:JSON.stringify(published?data:{error:'No public demo is published'}));return;}
 if(path==='/'||path==='/lamina-demo.html'||path==='/auth-pilot.html'){
  const landing=path==='/',account=path==='/auth-pilot.html';const html=await readFile(landing?'public/lamina-landing.html':account?'public/auth-pilot.html':'public/lamina-demo.html','utf8');
  res.writeHead(200,{'content-type':'text/html'});res.end(html.replace('</body>',checkScript(landing,published,url.searchParams.get('sample')==='1',account,url.searchParams.get('embed')==='1')+'</body>'));return;
 }
 if(assets[path]){res.writeHead(200,{'content-type':assets[path]});res.end(await readFile('public'+path));return;}
 res.writeHead(404);res.end();
}catch{res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const base='http://127.0.0.1:'+server.address().port,chrome=process.env.CHROME_BIN||'google-chrome';
 for(const size of ['390,844','1440,900'])await browserDOM({chrome,url:base+'/lamina-demo.html',size,markers:['data-public-demo-smoke="passed"']});
 for(const size of ['390,844','1440,900'])await browserDOM({chrome,url:base+'/',size,markers:['data-public-demo-smoke="passed"']});
 for(const size of ['390,844','1440,900'])await browserDOM({chrome,url:base+'/auth-pilot.html?mode=register',size,markers:['data-public-demo-smoke="passed"']});
 for(const size of ['390,844','1440,900'])await browserDOM({chrome,url:base+'/lamina-leagues.html',size,markers:['data-public-demo-smoke="passed"']});
 published=false;
 for(const path of ['/lamina-demo.html','/lamina-demo.html?sample=1','/'])await browserDOM({chrome,url:base+path,size:'390,844',markers:['data-public-demo-smoke="passed"']});
 console.log('Public demo mobile/desktop, team selection, prep, stats, search, and publish/withdraw/sample browser smoke passed');
}finally{await new Promise(r=>server.close(r));}
