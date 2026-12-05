// Generate only public reference data from the original private PostgreSQL archive.
// No D1 writes, no account data, no raw_data or unreviewed columns are emitted.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,mkdtempSync,rmSync,renameSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyStaticCatalogue} from './verify-static-catalogue.mjs';
const tables=['pokemon_catalog_meta','pokemon_catalog','pokemon_moves','pokemon_learnsets'];
const stats=['hp','atk','def','spa','spd','spe'];
const key=x=>typeof x==='string'&&/^[a-z0-9]+$/.test(x);
const hash=s=>createHash('sha256').update(s).digest('hex');
const fail=m=>{throw Error(m);};
function copyValue(v){
 if(v==='\\N')return null;
 return v.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g,(_,x)=>{const map={b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',v:'\v'};if(/^[0-7]+$/.test(x))return String.fromCharCode(parseInt(x,8));if(/^x[\da-f]+$/i.test(x))return String.fromCharCode(parseInt(x.slice(1),16));return map[x]??x;});
}
export function parseCopy(sql,table){
 if(!tables.includes(table))fail('Only catalogue tables permitted');
 let columns=null,ended=false;const rows=[];
 for(const line of sql.split(/\r?\n/)){
  if(!columns){const m=line.match(/^COPY (?:public\.|"public"\.)?"?([a-z_]+)"? \(([^)]+)\) FROM stdin;$/);if(m?.[1]===table)columns=m[2].split(',').map(x=>x.trim().replaceAll('"',''));continue;}
  if(line==='\\.'){ended=true;break;}
  const vals=line.split('\t').map(copyValue);if(vals.length!==columns.length)fail('Malformed COPY row in '+table);
  rows.push(Object.fromEntries(columns.map((k,i)=>[k,vals[i]])));
 }
 if(!ended||!rows.length)fail('Missing or empty COPY block: '+table);
 return rows;
}
const unique=(arr,k,label)=>{const map=new Map();for(const row of arr){if(!key(row[k])||map.has(row[k]))fail('Invalid or duplicate '+label+' key');map.set(row[k],row);}return map;};
const json=(v,label)=>{try{return JSON.parse(v);}catch{fail('Invalid JSON: '+label);}};

// PostgreSQL text[] is COPY-escaped first, then array-escaped. Parse the
// one-dimensional array without silently accepting nulls or malformed data.
export function textArray(v,label){
 if(typeof v!=='string')fail('Invalid array: '+label);
 if(v.startsWith('[')){
  const a=json(v,label);if(!Array.isArray(a)||a.some(x=>typeof x!=='string'))fail('Invalid array: '+label);return a;
 }
 if(!v.startsWith('{')||!v.endsWith('}'))fail('Invalid PostgreSQL array: '+label);
 if(v==='{}')return [];
 const a=[];let i=1,end=v.length-1;
 const invalid=()=>fail('Invalid PostgreSQL array: '+label);
 while(i<end){
  let s='',quoted=v[i]==='"',closed=!quoted;
  if(quoted)i++;
  while(i<end){
   const ch=v[i++];
   if(ch==='\\'){if(i>=end)invalid();s+=v[i++];continue;}
   if(quoted){if(ch==='"'){closed=true;break;}s+=ch;}
   else {if(ch===','){i--;break;}if(ch==='{'||ch==='}'||ch==='"')invalid();s+=ch;}
  }
  if(!closed||(!quoted&&(!s||s.toUpperCase()==='NULL')))invalid();
  a.push(s);
  if(i===end)return a;
  if(v[i++]!==','||i===end)invalid();
 }
 return invalid();
}
export function buildCatalogue(data){
 const metas=data.pokemon_catalog_meta.filter(x=>['1','t','true'].includes(String(x.singleton).toLowerCase()));
 if(metas.length!==1||!metas[0].active_version)fail('Missing active source manifest');
 const meta=metas[0],version=meta.active_version;
 const select=table=>data[table].filter(x=>x.source_version===version);
 const species=select('pokemon_catalog'),moves=select('pokemon_moves'),learnsets=select('pokemon_learnsets');
 for(const [rows,field] of [[species,'species_count'],[moves,'move_count'],[learnsets,'learnset_count']])if(!rows.length||rows.length!==Number(meta[field]))fail('Active source manifest mismatch: '+field+' expected '+meta[field]+', actual '+rows.length);
 const speciesMap=unique(species,'pokemon_id','species'),moveMap=unique(moves,'move_id','move');
 if(species.length>3500)fail('Species count exceeds API bound');
 const profiles=[...speciesMap.values()].map(r=>{
  const types=textArray(r.types,'types '+r.pokemon_id),s=json(r.base_stats,'base stats'),abilities=json(r.abilities,'abilities');
  if(typeof r.name!=='string'||!r.name||!Array.isArray(types)||!types.length||types.length>2||types.some(t=>typeof t!=='string'||!t)||!s||!stats.every(k=>Number.isFinite(s[k])&&s[k]>0)||!abilities||typeof abilities!=='object')fail('Invalid species '+r.pokemon_id);
  return {id:r.pokemon_id,name:r.name,types:types.map(t=>t[0].toUpperCase()+t.slice(1).toLowerCase()),stats:Object.fromEntries(stats.map(k=>[k,s[k]])),abilities:Object.values(abilities).filter(x=>typeof x==='string'),version};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const dictionary=Object.fromEntries([...moveMap.values()].sort((a,b)=>a.move_id.localeCompare(b.move_id)).map(r=>{
  const power=r.base_power===null?null:Number(r.base_power);
  if(!r.name||!r.type||!r.category||(power!==null&&(!Number.isFinite(power)||power<0)))fail('Invalid move '+r.move_id);
  return [r.move_id,{id:r.move_id,name:r.name,type:r.type,category:r.category,power}];
 }));
 const per=new Map(),reverse=new Map(),seen=new Set();
 for(const r of learnsets){
  if(!speciesMap.has(r.pokemon_id)||!moveMap.has(r.move_id))fail('Orphan learnset '+r.pokemon_id+'/'+r.move_id);
  const k=r.pokemon_id+'/'+r.move_id;if(seen.has(k))fail('Duplicate learnset '+k);seen.add(k);
  const sources=textArray(r.sources,'learnset sources '+k);if(!Array.isArray(sources)||sources.some(s=>typeof s!=='string'))fail('Invalid source evidence '+k);
  if(!per.has(r.pokemon_id))per.set(r.pokemon_id,[]);
  per.get(r.pokemon_id).push([r.move_id,sources]);
  if(!reverse.has(r.move_id))reverse.set(r.move_id,[]);
  reverse.get(r.move_id).push(r.pokemon_id);
 }
 const files=new Map(),put=(p,data)=>files.set(p,JSON.stringify(data)+'\n');
 put('profiles.json',profiles);put('moves.json',dictionary);
 const ids=[...per.keys()].sort();
 for(const id of ids){const rows=per.get(id);if(rows.length>1200)fail('Learnset exceeds API bound '+id);put('learnsets/'+id+'.json',rows.sort((a,b)=>a[0].localeCompare(b[0])));}
 put('move-index.json',Object.fromEntries([...reverse].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,list])=>[id,list.sort()])));
 const checksums=Object.fromEntries([...files].sort((a,b)=>a[0].localeCompare(b[0])).map(([p,s])=>[p,hash(s)]));
 const snapshot=hash(JSON.stringify([version,checksums])).slice(0,24);
 const manifest={schema:1,version,snapshot,counts:{species:species.length,moves:moves.length,learnsets:learnsets.length},learnsetIds:ids,checksums};
 return {manifest,files};
}
function exec(cmd,args,opts={}){const r=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:64*1024*1024,...opts});if(r.error||r.status!==0)fail(cmd+' failed: '+(r.error?.message||r.stderr||r.status));return r.stdout||'';}
export function main(args=process.argv.slice(2)){
 const arg=k=>{const i=args.indexOf(k);return i<0?null:args[i+1];};
 const publish=args.includes('--publish');
 if(publish){
  const git=(...a)=>exec('git',a).trim();
  if(git('branch','--show-current')!=='cloudflare-staging'||git('status','--porcelain'))fail('Use a clean cloudflare-staging checkout before publishing');
  if(!/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)podraa\/Lamina(?:\.git)?$/i.test(git('remote','get-url','origin')))fail('Origin must be podraa/Lamina');
  exec('git',['fetch','origin','cloudflare-staging']);
  if(git('rev-parse','HEAD')!==git('rev-parse','origin/cloudflare-staging'))fail('Checkout is not current. Run git pull --ff-only first.');
 }
 const dump=resolve(arg('--dump')||join(homedir(),'Downloads','battle-tower-backup.dump'));
 const pg=arg('--pg-restore')||(process.platform==='win32'?'C:\\Program Files\\PostgreSQL\\19\\bin\\pg_restore.exe':'pg_restore');
 if(!existsSync(dump))fail('Original archive not found: '+dump);
 const tmp=mkdtempSync(join(tmpdir(),'lamina-static-catalogue-'));
 try{
  const data={};
  for(const table of tables){const file=join(tmp,table+'.sql');exec(pg,['--data-only','--no-owner','--no-acl','--schema=public','--table='+table,'--file='+file,dump]);data[table]=parseCopy(readFileSync(file,'utf8'),table);}
  const {manifest,files}=buildCatalogue(data);
  const root=resolve('public/catalogue'),snapshotDir=join(root,manifest.snapshot);
  mkdirSync(root,{recursive:true});
  if(existsSync(snapshotDir)){for(const [p,s] of files)if(!existsSync(join(snapshotDir,p))||readFileSync(join(snapshotDir,p),'utf8')!==s)fail('Existing snapshot differs: '+p);}
  else{
   const stage=mkdtempSync(join(root,'.build-'));
   try{mkdirSync(join(stage,'learnsets'));for(const [p,s] of files){if(Buffer.byteLength(s)>20*1024*1024)fail('Asset exceeds size bound '+p);writeFileSync(join(stage,p),s);}renameSync(stage,snapshotDir);}finally{rmSync(stage,{recursive:true,force:true});}
  }
  const pointer=join(root,'manifest.json.tmp');writeFileSync(pointer,JSON.stringify(manifest)+'\n');renameSync(pointer,join(root,'manifest.json'));
  verifyStaticCatalogue(root,true);
  if(publish){
   exec('git',['add','--','public/catalogue/manifest.json','public/catalogue/'+manifest.snapshot]);
   const staged=exec('git',['diff','--cached','--name-only']).trim().split(/\r?\n/).filter(Boolean);
   if(staged.some(p=>p!=='public/catalogue/manifest.json'&&!p.startsWith('public/catalogue/'+manifest.snapshot+'/')))fail('Unexpected staged path; no commit made');
   if(staged.length){exec('git',['commit','-m','Publish verified static Pokemon catalogue '+manifest.snapshot]);exec('git',['push','origin','cloudflare-staging']);console.log('Published verified reference assets to deployment branch. Confirm Cloudflare build success.');}
   else console.log('Snapshot already committed; no changes to publish.');
  }
  console.log('Verified public catalogue '+manifest.snapshot+' / '+manifest.version+': '+JSON.stringify(manifest.counts));
  console.log('Generated '+files.size+' reference assets; no D1 writes. Commit public/catalogue to the deployment branch to publish.');
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
