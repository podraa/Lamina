// Exercise the real branch UI against the isolated synthetic worker.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import preview from '../preview/analytics-worker.mjs';
const root=resolve('public'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
  const request=new Request(url,{method:req.method});
  const response=await preview.fetch(request,{ASSETS:{async fetch(r){
   const path=resolve(root,'.'+new URL(r.url).pathname);
   if(!path.startsWith(root+sep))return new Response('Not found',{status:404});
   try{return new Response(await readFile(path),{headers:{'content-type':types[extname(path)]||'application/octet-stream'}});}
   catch{return new Response('Not found',{status:404});}
  }}});
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='report'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;
     const find=(root,label)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
     const timer=setInterval(()=>{try{
       const dialog=document.querySelector('dialog.stat-analysis-drawer[open]');
       if(stage===0){const b=document.querySelector('.stat-hub-lower .stat-text-action');if(b){b.click();stage++;}}
       else if(stage===1&&dialog?.querySelector('.analytics-match-mon-metrics')){const b=find(dialog,'Damage & recovery');if(b){b.click();stage++;}}
       else if(stage===2&&dialog){const b=find(dialog,'By verified source');if(b){b.click();find(dialog,'Recovery')?.click();stage++;}}
       else if(stage===3&&dialog&&dialog.textContent.includes('Unassigned sources')){const b=dialog.querySelector('.analytics-match-sprite');if(b){b.click();stage++;}}
       else if(stage===4&&dialog?.querySelector('.analytics-contribution-lanes')){document.body.dataset.analyticsSmoke='passed';clearInterval(timer);}
     }catch(e){document.body.dataset.analyticsSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);
   })();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='layout'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const editor=document.querySelector('.analytics-layout-editor'),grid=document.querySelector('.analytics-worksheet');
    if(stage===0&&editor&&grid?.querySelector('[data-widget="utility"]')){
      editor.open=true;
      editor.querySelector('[aria-label="Show Utility moves"]').click();
      if(grid.querySelector('[data-widget="utility"]'))throw Error('Hidden utility section still rendered');
      editor.querySelector('[aria-label="Move Speed up"]').click();
      if(grid.children[1]?.dataset.widget!=='speed')throw Error('Section order not updated');
      if(!grid.querySelector('[data-widget="overview"]')||!grid.querySelector('[data-widget="notebook"]'))throw Error('Required section lost');
      editor.querySelector('[aria-label="Show Utility moves"]').click();
      if(!grid.querySelector('[data-widget="utility"]'))throw Error('Section failed to restore');
      document.body.dataset.analyticsLayoutSmoke='passed';clearInterval(timer);stage++;
    }
   }catch(e){document.body.dataset.analyticsLayoutSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const host='http://127.0.0.1:'+server.address().port;
const chrome=process.env.CHROME_BIN||'google-chrome';
async function run(view,size,markers,smoke=''){
 const output=await new Promise((resolve,reject)=>{
   const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--window-size='+size,'--virtual-time-budget=18000','--dump-dom',host+'/lamina-workspace.html?view='+view+(smoke?'&smoke='+smoke:'')]);
   let out='',err='';const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Browser timed out'));},45000);
   child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
   child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',code=>{clearTimeout(timer);code===0?resolve(out):reject(Error('Chrome exit '+code+' '+err.slice(-1000)));});
 });
 for(const marker of markers)if(!output.includes(marker))throw Error(view+' '+size+' missing '+marker+'\n'+output.match(/<div id="viewRoot"[\s\S]{0,2000}/)?.[0]);
 if(view==='prep'&&/Assess all threats|High threat|Matchup pressure/.test(output))throw Error('Retired threat UI rendered');
 console.log('Analytics browser preview passed',view,size);
}
try{
 for(const size of ['1440,900','390,844'])await run('stats',size,['DEVELOPMENT PREVIEW','data-view="stats"','Analytics sections','Azure Owls','analytics-overview-metrics','analytics-leader-grid','Season leaders','Credited KOs','Full season leaderboard']);
 for(const size of ['1440,900','390,844'])await run('stats',size,['data-analytics-smoke="passed"','analytics-contribution-lanes'],'report');
 for(const size of ['1440,900','390,844'])await run('prep',size,['DEVELOPMENT PREVIEW','data-widget="overview"','data-widget="typechart"','data-widget="utility"','data-widget="speed"','Scarf 252+','Utility moves','Crimson Comets']);
 for(const size of ['1440,900','390,844'])await run('prep',size,['data-analytics-layout-smoke="passed"'],'layout');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
