import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
const data={league:'Sample Battle League',season:'Season 2',publishedAt:'2026-12-17T12:00:00Z',matchCount:2,verifiedMatches:1,
 groups:[{name:'Conference A',teams:[{team:'A long franchise name for responsive layouts',rank:1,games:1,wins:1,losses:0,differential:3},{team:'Beta',rank:2,games:1,wins:0,losses:1,differential:-3}]},{name:'Conference B',teams:[{team:'Gamma',rank:1,games:0,wins:0,losses:0,differential:0}]}],
 rounds:[{week:'1',matches:[{home:'A long franchise name for responsive layouts',away:'Beta',result:{winner:'A long franchise name for responsive layouts',homeScore:3,awayScore:0}}]},{week:'2',matches:[{home:'Beta',away:'Gamma',result:null}]}],
 rosters:[{team:'A long franchise name for responsive layouts',pokemon:[{name:'Mega Charizard X',points:11},{name:'Eevee',points:null}]},{team:'Beta',pokemon:[{name:'Pikachu',points:4}]}]};
const assets={
 '/css/pages/lamina-entry.css':'text/css','/css/pages/lamina-demo.css':'text/css','/css/lamina-typography.css':'text/css',
 '/js/sbl-themes.js':'text/javascript','/js/pages/lamina-entry-theme.js':'text/javascript','/js/pages/lamina-demo.js':'text/javascript','/js/pages/lamina-demo-entry.js':'text/javascript','/assets/lamina-mark.svg':'image/svg+xml'
};
let published=true;
const checkScript=(landing,enabled)=>`<script>
(async()=>{try{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async predicate=>{for(let n=0;n<100;n++){if(predicate())return;await pause(50);}throw Error('Public demo did not load');};
 if(${landing}){
  if(${enabled})await wait(()=>!document.querySelector('#publicDemoLink').hidden);
  else {await pause(500);check(document.querySelector('#publicDemoLink').hidden,'Withdrawn CTA visible');}
 }else if(${enabled}){
  await wait(()=>!document.querySelector('#demoContent').hidden);
  check(document.querySelector('#leagueName').textContent==='Sample Battle League','League heading');
  check(document.querySelectorAll('.demo-table').length===2,'Standings groups');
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
 const path=new URL(req.url,'http://local').pathname;
 if(path==='/api/public/demo'){res.writeHead(published?200:404,{'content-type':'application/json','cache-control':'no-store'});res.end(req.method==='HEAD'?undefined:JSON.stringify(published?data:{error:'No public demo is published'}));return;}
 if(path==='/'||path==='/lamina-demo.html'){
  const landing=path==='/';const html=await readFile(landing?'public/lamina-landing.html':'public/lamina-demo.html','utf8');
  res.writeHead(200,{'content-type':'text/html'});res.end(html.replace('</body>',checkScript(landing,published)+'</body>'));return;
 }
 if(assets[path]){res.writeHead(200,{'content-type':assets[path]});res.end(await readFile('public'+path));return;}
 res.writeHead(404);res.end();
}catch{res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const base='http://127.0.0.1:'+server.address().port,chrome=process.env.CHROME_BIN||'google-chrome';
 for(const size of ['390,844','1440,900'])await browserDOM({chrome,url:base+'/lamina-demo.html',size,markers:['data-public-demo-smoke="passed"']});
 await browserDOM({chrome,url:base+'/',size:'390,844',markers:['data-public-demo-smoke="passed"']});
 published=false;
 for(const path of ['/lamina-demo.html','/'])await browserDOM({chrome,url:base+path,size:'390,844',markers:['data-public-demo-smoke="passed"']});
 console.log('Public demo mobile/desktop, fixtures, and publish/withdraw browser smoke passed');
}finally{await new Promise(r=>server.close(r));}
