/** One-time, idempotent addition of CP4.200 staging Worker-first routes. */
import {readFileSync,writeFileSync} from 'node:fs';
const file=new URL('../wrangler.jsonc',import.meta.url);
const raw=readFileSync(file,'utf8');
const cfg=JSON.parse(raw.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm,''));
const existing=cfg.assets?.run_worker_first;
if(!Array.isArray(existing)) throw new Error('Expected assets.run_worker_first to be an array');
const required=['/rosters.html','/free-agency.html','/season.html','/stats.html','/replays.html'];
let changed=false;
for(const route of required)if(!existing.includes(route)){existing.push(route);changed=true;}
if(changed){const replacement='"run_worker_first": '+JSON.stringify(existing);const next=raw.replace(/"run_worker_first"\s*:\s*\[[^\]]*\]/,replacement);
 if(next===raw)throw new Error('Could not safely update Worker route list');
 writeFileSync(file,next);console.log('Added read preview routes. Existing database and secrets preserved.');
}else console.log('Read preview routes already configured. No changes.');
