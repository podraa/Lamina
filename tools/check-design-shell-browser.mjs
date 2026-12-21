// Design shell acceptance against the real workspace and isolated synthetic data.
// No production credentials, routes, writes or user records are used.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {browserDOM} from './analytics-browser-runner.mjs';
import preview from '../preview/analytics-worker.mjs';

const leagueId='11111111-1111-4111-8111-111111111111';
const publicRoot=resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.json':'application/json'};
let fixture={admin:false,theme:'snowfall'};
const json=(res,body)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const checkScript=({admin})=>`<script>
(async()=>{
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const wait=async predicate=>{for(let n=0;n<160;n++){if(predicate())return;await new Promise(r=>setTimeout(r,50));}throw Error('Shell readiness timeout');};
 const visible=n=>!!n&&getComputedStyle(n).display!=='none'&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0;
 const box=n=>n.getBoundingClientRect();
 try{
  await wait(()=>document.querySelector('#viewRoot')?.dataset.view==='rosters'&&document.querySelector('#viewRoot')?.textContent.includes('Azure Owls'));
  await document.fonts.ready;
  const header=document.querySelector('.header-inner'),nav=document.querySelector('.page-navigation'),inner=document.querySelector('.nav-inner'),dock=document.querySelector('.mobile-dock'),adminButton=document.querySelector('#leagueAdminNav'),adminDock=document.querySelector('[data-mobile-view="admin"]'),home=document.querySelector('.nav-inner [data-view="home"]');
  check(document.querySelectorAll('[data-view="home"]').length===1&&home,'League overview is not a unique primary destination');
  check(adminButton.hidden===!${admin}&&adminDock.hidden===!${admin},'Permission-gated Admin destinations changed');
  check(document.querySelector('#leagueSelect').value==='11111111-1111-4111-8111-111111111111','League selection lost');
  check(document.querySelector('.brand svg path'),'Layered mark missing');
  check(document.querySelector('.nav-inner [data-view="rosters"]').getAttribute('aria-current')==='page','Selected primary tab lost');
  check(document.documentElement.scrollWidth<=innerWidth+2,'Page overflow');
  for(const el of [document.querySelector('.brand'),document.querySelector('#leagueSelect'),document.querySelector('#workspaceSearch'),document.querySelector('#mobileMore')]){
   const b=box(el);check(visible(el)&&b.left>=-1&&b.right<=innerWidth+1,'Header control clipped: '+(el.id||el.className));
  }
  if(innerWidth>=1024){
   check(box(header).height<=58,'Desktop header is not single-row');
   check(visible(nav)&&!visible(dock),'Desktop navigation visibility');
   check(inner.scrollWidth<=nav.clientWidth+2,'Desktop primary tabs overflow');
  }else if(innerWidth<=780){
   check(!visible(nav)&&visible(dock),'Mobile navigation visibility');
   for(const el of [document.querySelector('#leagueSelect'),document.querySelector('#workspaceSearch'),document.querySelector('#mobileMore'),...dock.querySelectorAll('button:not([hidden])')])check(box(el).height>=43,'Small mobile target');
   check(dock.scrollWidth<=innerWidth+2,'Mobile navigation overflow');
  }
  document.querySelector('#mobileMore').click();
  const menu=document.querySelector('#mobileWorkspaceMenu');
  check(menu.open&&menu.textContent.includes('Account')&&menu.textContent.includes('League overview'),'Account and league menu unavailable');
  document.querySelector('#mobileMenuClose').click();check(!menu.open,'Menu did not close');
  document.querySelector('#workspaceSearch').click();
  await wait(()=>document.querySelector('#workspaceSearchDialog').open);
  document.querySelector('#workspaceSearchClose').click();
  check(!document.querySelector('#workspaceSearchDialog').open,'Search did not close');
  document.documentElement.dataset.designShellSmoke='passed';
 }catch(error){document.documentElement.dataset.analyticsError=error.message;}
})();
</script>`;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
  if(url.pathname==='/api/pilot/admin/access')return json(res,{readOnly:true,siteAdmin:{isSiteAdmin:false},leagueAdministration:fixture.admin?[{leagueId,role:'admin'}]:[]});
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
 const url='http://127.0.0.1:'+server.address().port+'/lamina-workspace.html?view=rosters';
 const cases=[['1440,900',true,'amber','desktop-admin'],['1024,768',true,'snowfall','compact-admin'],['390,844',true,'amber','mobile-admin'],['320,780',false,'snowfall','small-phone-player'],['1440,900',false,'snowfall','desktop-player']];
 for(const [size,admin,theme,name] of cases){
  fixture={admin,theme};
  await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url,size,markers:['data-design-shell-smoke="passed"'],screenshotPath:'artifacts/design-shell/'+name+'.png'});
  console.log('Design shell passed',name,size);
 }
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
