import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,unlinkSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
const chrome=process.env.CHROME_BIN||'google-chrome',page=new URL('../tests/browser/broadcast-motion.html',import.meta.url);
const fixture=fileURLToPath(new URL('../tests/browser/artwork-fixture.js',import.meta.url)),output=fileURLToPath(new URL('../artifacts/broadcast-grid/',import.meta.url));
mkdirSync(output,{recursive:true});
const ids={'Mega Garchomp Z':10309,'Slowking':199,'Clefable':36,'Mega Crabominable':10315,'Corviknight':823,'Dugtrio':51,'Mega Lopunny':10088,'Slowbro':80,'Tornadus-Therian':10019,'Genesect':649,'Glimmora':970,'Sylveon':700};
const artwork={};
await Promise.all(Object.entries(ids).map(async([name,id])=>{for(const url of ['https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/'+id+'.png','https://assets.pokestats.gg/pokeapi/orig/pokemon/other/home/'+id+'.png']){try{const r=await fetch(url,{signal:AbortSignal.timeout(5000)});if(!r.ok)continue;const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length<1000||bytes.length>3000000||bytes[0]!==137||bytes[1]!==80)continue;artwork[name]='data:image/png;base64,'+bytes.toString('base64');break;}catch{}}}));
console.log('Real HOME fixtures available:',Object.keys(artwork).length,'of',Object.keys(ids).length);
// Check an actual upstream idle sprite as well as the deterministic local GIF.
let idle=null;for(const name of ['lopunny-mega','slowking','clefable']){try{const response=await fetch('https://play.pokemonshowdown.com/sprites/ani/'+name+'.gif',{headers:{Origin:'https://laminaapp.org'},signal:AbortSignal.timeout(3500)});if(!response.ok)continue;const bytes=Buffer.from(await response.arrayBuffer());if(bytes.subarray(0,3).toString()!=='GIF'||bytes.length>4000000)continue;idle='data:image/gif;base64,'+bytes.toString('base64');console.log('Real animated source:',name,'CORS:',response.headers.get('access-control-allow-origin'));break;}catch{}}
writeFileSync(fixture,'window.__gridSmokeArtwork='+JSON.stringify(artwork)+';window.__gridSmokeIdle='+JSON.stringify(idle)+';');
// WebCodecs decoding runs on real asynchronous media tasks. A virtual-time
// dump-dom can terminate before those tasks complete. Poll the actual result.
async function browserSmoke(url,size){
 const dir=mkdtempSync(join(tmpdir(),'lamina-grid-'));
 const proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--allow-file-access-from-files','--remote-debugging-port=0','--user-data-dir='+dir,'--window-size='+size,'about:blank'],{stdio:'ignore'});
 let ws;
 try{
  let port;for(let i=0;i<100&&!port;i++){try{port=readFileSync(join(dir,'DevToolsActivePort'),'utf8').split('\n')[0];}catch{await sleep(100);}}
  if(!port)throw Error('Chrome debugger unavailable');
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json(),page=pages.find(p=>p.type==='page');
  ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let seq=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},8000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  await send('Page.enable');await send('Runtime.enable');const [width,height]=size.split(',').map(Number);await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:url.href});
  const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result?.value;
  const deadline=Date.now()+40000;let status;
  while(Date.now()<deadline){status=await evaluate("document.querySelector('#result')?.dataset.smoke");if(status==='pass'||status==='fail')break;await sleep(150);}
  const html=await evaluate('document.documentElement.outerHTML');
  if(status!=='pass')throw Error('Browser smoke failed '+size+' '+(html?.match(/<output[^>]*id="result"[^>]*>[\s\S]*?<\/output>/)?.[0]||status));
  return html;
 }finally{ws?.close();proc.kill();await new Promise(resolve=>{if(proc.exitCode!==null||proc.signalCode!==null)resolve();else{proc.once('exit',resolve);setTimeout(resolve,2000).unref();}});try{rmSync(dir,{recursive:true,force:true});}catch{}}
}
try{
 for(const [i,size] of ['1600,900','1280,720'].entries()){
  const url=new URL(page);url.searchParams.set('gridtest','1');if(i===0)url.searchParams.set('capture','1');
  const html=await browserSmoke(url,size);
  for(const m of html.matchAll(/<pre data-grid-frame="([^"]+)">([A-Za-z0-9+/=]+)<\/pre>/g)){writeFileSync(output+'frame-'+m[1]+'.jpg',Buffer.from(m[2],'base64'));if(['1.8','5','10.5'].includes(m[1]))console.log('GRID_PREVIEW_'+m[1]+' '+m[2]);}
  console.log('Broadcast browser smoke passed',size);
 }
}finally{unlinkSync(fixture);}
