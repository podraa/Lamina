// Season design acceptance against the real workspace and isolated synthetic data.
// No production credentials, routes, writes or user records are used.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {browserDOM} from './analytics-browser-runner.mjs';
import preview from '../preview/analytics-worker.mjs';

const leagueId='11111111-1111-4111-8111-111111111111';
const publicRoot=resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.json':'application/json'};
const seasonId='22222222-2222-4222-8222-222222222222';
const league={leagueId,leagueName:'Demo Draft League'},season={id:seasonId,name:'Season 16: Champions National Dex'},base={readOnly:true,league,season};
const names=['Azure Owls','Crimson Comets','Golden Lynx','Mosswood Moths','Silver Stags','Violet Vipers'];
const species=['Garchomp','Corviknight','Zapdos','Volcarona','Kingambit','Dragapult'];
const colours=['#729cba','#bb776f','#dbbe67','#66a584','#8e949f','#957ac4'];
const teams=names.map((franchiseName,i)=>({franchiseName,colour:colours[i],franchiseId:(i+3).toString().repeat(8)+'-'+(i+3).toString().repeat(4)+'-4333-8333-'+(i+3).toString().repeat(12),franchise:{franchiseName,participation:'participating',franchiseId:i===0?'33333333-3333-4333-8333-333333333333':i===1?'44444444-4444-4444-8444-444444444444':'55555555-5555-4555-8555-55555555555'+i,conference:i<3?'a':'b'},pokemon:[{name:species[i],points:15}]}));
const rounds=[
 {week:'1',matches:[[0,1],[2,3],[4,5]].map(([h,a])=>({home:names[h],away:names[a]}))},
 {week:'2',matches:[[0,2],[1,4],[3,5]].map(([h,a])=>({home:names[h],away:names[a]}))},
 {week:'3',matches:[[0,3],[1,5],[2,4]].map(([h,a])=>({home:names[h],away:names[a]}))}
];
const results=[...rounds[0].matches.map((m,i)=>({...m,week:'1',homeScore:2+i,awayScore:0,winner:m.home})),{...rounds[1].matches[1],week:'2',homeScore:0,awayScore:3,winner:names[4]}];
const standings=names.map((team,i)=>{const games=results.filter(r=>r.home===team||r.away===team),wins=games.filter(r=>r.winner===team).length;return {team,rank:i%3+1,games:games.length,wins,losses:games.length-wins,differential:games.reduce((n,r)=>n+(r.home===team?r.homeScore-r.awayScore:r.awayScore-r.homeScore),0),damageDealt:400+i*32,winPercent:wins/games.length*100,recent:games.map(r=>r.winner===team?'W':'L')};});
const ranked=rows=>rows.slice().sort((a,b)=>b.wins-a.wins||b.differential-a.differential).map((row,i)=>({...row,rank:i+1}));
const groups=[{name:'Conference A',code:'a',standings:ranked(standings.slice(0,3))},{name:'Conference B',code:'b',standings:ranked(standings.slice(3))}];
let fixture={page:'home',partial:false,theme:'snowfall'};
const json=(res,body)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const checkScript=({page,partial})=>`<script>
(async()=>{
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const wait=async predicate=>{for(let n=0;n<160;n++){if(predicate())return;await new Promise(r=>setTimeout(r,50));}throw Error('Season design readiness timeout');};
 const visible=n=>!!n&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0;
 const root=document.querySelector('#viewRoot');
 try{
  await wait(()=>root.querySelector(${JSON.stringify(page==='home'?'.league-overview-v2':page==='season'?'.fixture-stage .fixture-card':'.ladder-readable')}));
  await document.fonts.ready;
  if(${JSON.stringify(page)}==='home'){
   const metrics=root.querySelector('.overview-metrics');
   check(metrics.querySelectorAll('.overview-metric').length===4,'Missing overview summary');
   if(${partial}){check(metrics.textContent.includes('Unavailable')&&root.textContent.includes('Verified results are unavailable.'),'Unverified results presented as complete');}
   else{
    check(metrics.textContent.includes('Week 2')&&metrics.textContent.includes('44%'),'Current round or progress incorrect');
    check(root.querySelectorAll('.overview-match-list .overview-match').length===3,'Current round missing fixtures');
    check(root.querySelector('.overview-personal').textContent.includes('Azure Owls')&&root.querySelector('.overview-personal').textContent.includes('Prepare matchup'),'Personal fixture or preparation lost');
    check(root.querySelectorAll('.overview-section:nth-child(2) .overview-match').length===4,'Recent results missing or unverified result included');
    check(root.querySelectorAll('.overview-standings').length===2,'Conference grouping lost');
   }
  }else if(${JSON.stringify(page)}==='season'){
   const chosen=()=>root.querySelector('.fixture-week-button[aria-pressed="true"]')?.textContent;
   check(chosen()==='Week 2','Incorrect default current round');
   check(root.textContent.includes('1 of 3 verified results')&&root.textContent.includes('Export PNG')&&root.textContent.includes('Prepare matchup'),'Fixture progress or actions missing');
   check(root.querySelectorAll('.fixture-card').length===3,'Fixture grid missing matches');
   root.querySelector('[aria-label="Previous week"]').click();
   await wait(()=>chosen()==='Week 1'&&root.querySelector('.fixture-week-title')?.textContent.includes('3 of 3 verified results')&&!root.querySelector('.fixture-grid-outgoing'));
   check(root.querySelectorAll('.fixture-final').length===3,'Previous week lost final scores');
   [...root.querySelectorAll('.fixture-week-arrows button')].find(b=>b.textContent==='Current week').click();
   await wait(()=>chosen()==='Week 2'&&!root.querySelector('.fixture-grid-outgoing'));
  }else{
   check(root.querySelectorAll('.ladder-readable').length===2,'Conference groups missing');
   check(root.querySelectorAll('.ladder-table tbody tr').length===6,'Standings rows missing');
   check(visible(root.querySelector(innerWidth>850?'.ladder-table':'.ladder-phone-row')),'Responsive standings missing');
   check(root.textContent.includes('Damage')&&root.textContent.includes('Win %')&&root.textContent.includes('Last 4'),'Standing statistics lost');
  }
  check(document.documentElement.scrollWidth<=innerWidth+2,'Season page overflow');
  document.documentElement.dataset.designSeasonSmoke='passed';
 }catch(error){document.documentElement.dataset.analyticsError=error.message;}
})();
</script>`;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
  if(url.pathname==='/api/pilot/admin/access')return json(res,{readOnly:true,siteAdmin:{isSiteAdmin:false},leagueAdministration:[]});
  if(url.pathname==='/api/pilot/read/season/'+leagueId)return json(res,{...base,section:'season',rounds});
  if(url.pathname==='/api/pilot/read/rosters/'+leagueId)return json(res,{...base,section:'rosters',teams});
  if(url.pathname==='/api/pilot/ladder/'+leagueId)return json(res,{...base,groups,matchResults:results,partialReplayIndex:fixture.partial});
  if(url.pathname==='/api/pilot/trade-history/'+leagueId)return json(res,{...base,trades:[{kind:'free_agency',franchises:[{franchise:names[0],received:['Weavile','Mew']}]},{kind:'trade',franchises:[{franchise:names[2],received:['Rotom-Wash']},{franchise:names[4],received:['Gengar']}]}]});
  if(url.pathname==='/api/pilot/personal/preferences/'+leagueId)return json(res,{leagueId,seasonId:'22222222-2222-4222-8222-222222222222',theme:fixture.theme,spriteStyle:'3d',signatures:[]});
  const response=await preview.fetch(new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:await readRequest(req)}:{})}),{ASSETS:{async fetch(r){
   const path=resolve(publicRoot,'.'+new URL(r.url).pathname);
   if(!path.startsWith(publicRoot+sep))return new Response('Not found',{status:404});
   try{return new Response(await readFile(path),{headers:{'content-type':mime[extname(path)]||'application/octet-stream'}});}
   catch{return new Response('Not found',{status:404});}
  }}});
  res.writeHead(response.status,Object.fromEntries(response.headers));
  if(url.pathname==='/lamina-workspace.html')res.end((await response.text()).replace('</body>',checkScript(fixture)+'</body>'));
  else res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){console.error(error.message);if(!res.headersSent)res.writeHead(500);res.end();}
});
async function readRequest(req){const chunks=[];for await(const chunk of req)chunks.push(chunk);return Buffer.concat(chunks);}
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const cases=[['1440,900','home','snowfall','overview-desktop'],['390,844','home','amber','overview-mobile'],['1440,900','season','snowfall','fixtures-desktop'],['390,844','season','amber','fixtures-mobile'],['1440,900','ladder','snowfall','standings-desktop'],['390,844','ladder','amber','standings-mobile'],['320,780','home','snowfall','overview-partial',true]];
 for(const [size,page,theme,name,partial=false] of cases){
  fixture={page,theme,partial};
  const url='http://127.0.0.1:'+server.address().port+'/lamina-workspace.html?view='+page;
  await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url,size,markers:['data-design-season-smoke="passed"'],screenshotPath:'artifacts/design-season/'+name+'.png'});
  console.log('Season design passed',name,size);
 }
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
