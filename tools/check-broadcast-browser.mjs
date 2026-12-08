import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const chrome=process.env.CHROME_BIN||'google-chrome';
const page=new URL('../tests/browser/broadcast-motion.html',import.meta.url).href;
for(const size of ['1600,900','1280,720']){
 const r=spawnSync(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--window-size='+size,'--virtual-time-budget=5000','--dump-dom',page],{encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024});
 if(r.status!==0||!r.stdout?.includes('data-smoke="pass"')){const result=r.stdout?.match(/<output[^>]*id="result"[^>]*>[\s\S]*?<\/output>/)?.[0];console.error('Browser smoke failed',size,result||r.error||r.stderr?.slice(-1500));process.exit(1);}
 console.log('Broadcast browser smoke passed',size);
}