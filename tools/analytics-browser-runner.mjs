// Real-time browser acceptance runner. Wait for actual DOM state rather
// than advancing virtual time while local API requests are still in flight.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function browserDOM({chrome,url,size,markers,timeout=30000,screenshotPath=null}){
 const dir=await mkdtemp(join(tmpdir(),'lamina-browser-'));
 let child,ws,err='',last='',next=0,closed=false;
 const pending=new Map();
 const deadline=Date.now()+timeout;
 const send=(method,params={})=>new Promise((resolve,reject)=>{
   const id=++next;
   const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},5000);
   pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
 });
 try{
   child=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--window-size='+size,'--remote-debugging-port=0','--user-data-dir='+dir,'about:blank']);
   child.stderr.on('data',b=>{err=(err+b).slice(-2000);});
   child.on('error',e=>{err=e.message;closed=true;});child.on('exit',()=>{closed=true;});
   let port;
   while(!port&&Date.now()<deadline&&!closed){try{port=Number((await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]);}catch{await sleep(50);}}
   if(!port)throw Error('Chrome debugging port unavailable: '+err);
   const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
   const page=targets.find(x=>x.type==='page');if(!page)throw Error('Chrome page unavailable');
   ws=new WebSocket(page.webSocketDebuggerUrl);
   await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('CDP connection timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(t);resolve();},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);reject(Error('CDP connection failed'));},{once:true});});
   ws.addEventListener('message',e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);});
   if(screenshotPath){const [width,height]=size.split(',').map(Number);await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});}
   await send('Page.navigate',{url});
   while(Date.now()<deadline&&!closed){
     const r=await send('Runtime.evaluate',{expression:"document.documentElement?.outerHTML || ''",returnByValue:true});
     last=r.result?.value||'';
     const failure=last.match(/data-analytics-error="([^"]*)"/);
     if(failure)throw Error('Browser interaction failed: '+failure[1]);
     if(markers.every(m=>last.includes(m))){
       if(screenshotPath){
        const {cssContentSize}=await send('Page.getLayoutMetrics');const [width,height]=size.split(',').map(Number);
        const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height:Math.min(4000,Math.max(height,Math.ceil(cssContentSize.height))),scale:1}});
        await mkdir(dirname(screenshotPath),{recursive:true});await writeFile(screenshotPath,Buffer.from(data,'base64'));
       }
       return last;
     }
     await sleep(100);
   }
   throw Error('Browser readiness timeout; missing '+markers.filter(m=>!last.includes(m)).join(', ')+'\n'+(last.match(/<div id="viewRoot"[\s\S]{0,1800}/)?.[0]||'No workspace rendered')+'\n'+err);
 }finally{
   for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Browser closed'));}pending.clear();
   if(ws)ws.close();
   if(child&&!closed){const exit=new Promise(r=>child.once('exit',r));child.kill('SIGKILL');await Promise.race([exit,sleep(1500)]);}
   await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});
 }
}
