// Deployment gate for generated public catalogue assets. Missing assets are
// allowed only during transition; a present snapshot must verify completely.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {validateManifest} from '../worker/lamina-static-catalogue.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
export function verifyStaticCatalogue(root=resolve('public/catalogue'),required=false){
 const pointer=join(root,'manifest.json');
 if(!existsSync(pointer)){if(required)throw Error('Generated catalogue manifest missing');return null;}
 const m=validateManifest(JSON.parse(readFileSync(pointer,'utf8')));
 const ordered=Object.fromEntries(Object.entries(m.checksums).sort(([a],[b])=>a.localeCompare(b)));
 if(hash(JSON.stringify([m.version,ordered])).slice(0,24)!==m.snapshot)throw Error('Manifest snapshot checksum mismatch');
 const base=join(root,m.snapshot);
 const paths=readdirSync(base,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>join(x.parentPath??x.path,x.name).slice(base.length+1).replaceAll('\\','/')).sort();
 if(JSON.stringify(paths)!==JSON.stringify(Object.keys(m.checksums).sort()))throw Error('Unexpected or missing snapshot files');
 const read=p=>{const bytes=readFileSync(join(base,p));if(hash(bytes)!==m.checksums[p])throw Error('Asset checksum mismatch '+p);return JSON.parse(bytes);};
 const profiles=read('profiles.json'),moves=read('moves.json'),index=read('move-index.json'),ids=new Set(profiles.map(x=>x.id)),expected=new Map();let count=0;
 if(ids.size!==m.counts.species||profiles.length!==ids.size||Object.keys(moves).length!==m.counts.moves||profiles.some(x=>x.version!==m.version))throw Error('Species or move count mismatch');
 const byId=new Map(profiles.map(p=>[p.id,p]));
 const statKeys=['hp','atk','def','spa','spd','spe'];
 const valid=p=>Array.isArray(p.types)&&p.types.length>=1&&p.types.length<=2&&p.types.every(t=>typeof t==='string'&&t.trim())&&p.stats&&statKeys.every(k=>Number.isFinite(p.stats[k])&&p.stats[k]>0)&&Array.isArray(p.abilities)&&p.abilities.length>0&&p.abilities.every(a=>typeof a==='string'&&a.trim());
 for(const p of profiles){
  if(p.profileStatus==='unavailable'){
   if(!Array.isArray(p.profileIssues)||!p.profileIssues.length||p.types?.length!==0||Object.keys(p.stats||{}).length||p.abilities?.length!==0)throw Error('Invalid unavailable profile '+p.id);
  }else{
   if(!valid(p))throw Error('Invalid analysis profile '+p.id);
   if(p.profileStatus==='cosmetic_inherited'){
    const parent=byId.get(p.profileSource);
    if(!parent||parent.id===p.id||parent.profileStatus||!valid(parent)||JSON.stringify([parent.types,parent.stats,parent.abilities])!==JSON.stringify([p.types,p.stats,p.abilities]))throw Error('Invalid cosmetic parent '+p.id);
   }else if(p.profileStatus!==undefined)throw Error('Unknown profile status '+p.id);
  }
 }
 for(const mon of m.learnsetIds){
  if(!ids.has(mon))throw Error('Unknown species '+mon);
  const rows=read('learnsets/'+mon+'.json'),seen=new Set();
  if(!Array.isArray(rows)||!rows.length||rows.length>1200)throw Error('Invalid exact-form learnset '+mon);
  for(const row of rows){if(!Array.isArray(row)||row.length!==2)throw Error('Malformed learnset row');const [move,sources]=row;if(!Object.hasOwn(moves,move)||seen.has(move)||!Array.isArray(sources)||sources.some(x=>typeof x!=='string'))throw Error('Invalid source evidence '+mon+'/'+move);seen.add(move);if(!expected.has(move))expected.set(move,[]);expected.get(move).push(mon);count++;}
 }
 const normalized=Object.fromEntries([...expected].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,v.sort()]));
 if(count!==m.counts.learnsets||JSON.stringify(normalized)!==JSON.stringify(index))throw Error('Reverse index or learnset count mismatch');
 console.log('Static catalogue verified: '+m.snapshot+' / '+count+' learnset rows');
 return m;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{verifyStaticCatalogue(undefined,process.argv.includes('--required'));}catch(e){console.error(e.message);process.exitCode=1;}}
