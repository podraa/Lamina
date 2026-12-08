import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,unlinkSync} from 'node:fs';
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
try{
 for(const [i,size] of ['1600,900','1280,720'].entries()){
  const url=new URL(page);url.searchParams.set('gridtest','1');if(i===0)url.searchParams.set('capture','1');
  const r=spawnSync(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--allow-file-access-from-files','--window-size='+size,'--virtual-time-budget=12000','--dump-dom',url.href],{encoding:'utf8',timeout:60000,maxBuffer:24*1024*1024});
  if(r.status!==0||!r.stdout?.includes('data-smoke="pass"')){const result=r.stdout?.match(/<output[^>]*id="result"[^>]*>[\s\S]*?<\/output>/)?.[0];console.error('Browser smoke failed',size,result||r.error||r.stderr?.slice(-1500));process.exitCode=1;break;}
  for(const m of r.stdout.matchAll(/<pre data-grid-frame="([^"]+)">([A-Za-z0-9+/=]+)<\/pre>/g)){writeFileSync(output+'frame-'+m[1]+'.jpg',Buffer.from(m[2],'base64'));if(['1.8','5','10.5'].includes(m[1]))console.log('GRID_PREVIEW_'+m[1]+' '+m[2]);}
  console.log('Broadcast browser smoke passed',size);
 }
}finally{unlinkSync(fixture);}
