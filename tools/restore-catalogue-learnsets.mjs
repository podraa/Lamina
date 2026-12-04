// Restore only the omitted catalogue learnsets from the original local PostgreSQL archive.
// No credentials or private account data are extracted. Default: prepare/validate, no remote writes.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const DATABASE='battle-tower-migration-test';
const quote=x=>x===null?'NULL':"'"+String(x).replaceAll("'","''")+"'";
function copyValue(v){
 if(v==='\\N')return null;
 return v.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g,(_,x)=>{const map={b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',v:'\v'};if(/^[0-7]+$/.test(x))return String.fromCharCode(parseInt(x,8));if(/^x[\da-f]+$/i.test(x))return String.fromCharCode(parseInt(x.slice(1),16));return map[x]??x;});
}
export function parseLearnsetsCopy(sql){
 const lines=sql.split(/\r?\n/),rows=[],seen=new Set();let columns=null;
 for(const line of lines){
  if(!columns){const m=line.match(/^COPY (?:public\.|"public"\.)?"?pokemon_learnsets"? \(([^)]+)\) FROM stdin;$/);if(m)columns=m[1].split(',').map(x=>x.trim().replaceAll('"',''));continue;}
  if(line==='\\.')break;
  const values=line.split('\t').map(copyValue);if(values.length!==columns.length)throw Error('Malformed COPY row');
  const r=Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
  for(const k of ['pokemon_id','move_id','source_version','sources'])if(!r[k])throw Error('Missing '+k);
  if(!/^[a-z0-9]+$/.test(r.pokemon_id)||!/^[a-z0-9]+$/.test(r.move_id)||r.source_version.length>200)throw Error('Invalid source key');
  const sources=JSON.parse(r.sources),raw=JSON.parse(r.raw_data||'{}');if(!Array.isArray(sources)||!sources.every(s=>typeof s==='string'))throw Error('Invalid learnset evidence');
  const key=JSON.stringify([r.pokemon_id,r.move_id,r.source_version]);if(seen.has(key))throw Error('Duplicate source key');seen.add(key);
  rows.push({pokemon_id:r.pokemon_id,move_id:r.move_id,source_version:r.source_version,sources:JSON.stringify(sources),raw_data:JSON.stringify(raw)});
 }
 if(!columns||!rows.length)throw Error('No learnsets COPY data in archive');return rows;
}
export function buildFiles(rows){
 const files=[];let chunk=[],bytes=0;
 for(const r of rows){const tuple='('+[r.pokemon_id,r.move_id,r.source_version,r.sources,r.raw_data].map(quote).join(',')+')';if(tuple.length>60000)throw Error('Individual row too large');if(chunk.length&&(chunk.length>=100||bytes+tuple.length>60000)){files.push(chunk);chunk=[];bytes=0;}chunk.push(tuple);bytes+=tuple.length+1;}
 if(chunk.length)files.push(chunk);
 const statements=files.map(x=>'INSERT INTO pokemon_learnsets(pokemon_id,move_id,source_version,sources,raw_data) VALUES\n'+x.join(',\n')+'\nON CONFLICT(pokemon_id,move_id,source_version) DO NOTHING;\n');
 const batches=[];let s='';for(const stmt of statements){if(s.length+stmt.length>750000){batches.push(s);s='';}s+=stmt;}if(s)batches.push(s);return batches;
}
function exec(cmd,args,options={}){
 const r=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:32*1024*1024,...options});if(r.error||r.status!==0)throw Error(cmd+' failed: '+(r.error?.message||r.stderr||r.stdout||r.status));return r.stdout||'';
}
function wrangler(args){return exec(process.execPath,[resolve('node_modules/wrangler/bin/wrangler.js'),'d1','execute',DATABASE,'--remote',...args]);}
function query(sql){const result=JSON.parse(wrangler(['--json','--command',sql]));const list=Array.isArray(result)?result:[result];if(list.some(x=>x.success===false))throw Error('D1 query failed');return list.flatMap(x=>x.results||[]);}
export function verifyActiveManifest(meta,counts,actual){
 if(!meta?.version||!Number.isSafeInteger(Number(meta.expected))||Number(meta.expected)<=0)throw Error('Active catalogue manifest unavailable');
 if(!Object.hasOwn(counts,meta.version)||counts[meta.version]!==Number(meta.expected))throw Error('Archive does not match active catalogue learnset manifest; no automatic reconciliation');
 if(arguments.length===3&&(actual==null||Number(actual)!==Number(meta.expected)))throw Error('Live active catalogue learnset count does not match manifest');
 return {version:meta.version,expected:Number(meta.expected)};
}
export function main(args=process.argv.slice(2)){
 const arg=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const dump=resolve(arg('--dump')||join(homedir(),'Downloads','battle-tower-backup.dump'));
 const defaultPg=process.platform==='win32'?'C:\\Program Files\\PostgreSQL\\19\\bin\\pg_restore.exe':'pg_restore';
 const pg=arg('--pg-restore')||defaultPg;
 if(!existsSync(dump))throw Error('Original archive not found: '+dump);
 const tmp=mkdtempSync(join(tmpdir(),'lamina-learnsets-'));try{
 const copy=join(tmp,'learnsets.sql');exec(pg,['--data-only','--no-owner','--no-acl','--schema=public','--table=pokemon_learnsets','--file='+copy,dump]);
 const rows=parseLearnsetsCopy(readFileSync(copy,'utf8')),counts=Object.create(null);for(const r of rows)counts[r.source_version]=(counts[r.source_version]||0)+1;
 const batches=buildFiles(rows),dir=join(homedir(),'Downloads','BattleTowerPrivateMigration','catalogue-learnsets-'+Date.now());mkdirSync(dir,{recursive:true,mode:0o700});
 const paths=batches.map((s,i)=>{const path=join(dir,'learnsets-'+String(i+1).padStart(3,'0')+'.sql');writeFileSync(path,s,{flag:'wx',mode:0o600});return path;});
 writeFileSync(join(dir,'manifest.json'),JSON.stringify({counts,total:rows.length,files:paths.length,sha256:createHash('sha256').update(JSON.stringify(rows)).digest('hex')},null,2),{flag:'wx',mode:0o600});
 console.log('Prepared '+rows.length+' learnset rows in '+paths.length+' files: '+dir);
 const apply=args.includes('--apply'),remoteCheck=apply||args.includes('--verify-remote');
 if(!remoteCheck){console.log('No remote writes. Use --verify-remote for read-only D1 preflight.');return;}
 const manifestSql='SELECT active_version AS version,learnset_count AS expected FROM pokemon_catalog_meta WHERE singleton=1';
 const expected=verifyActiveManifest(query(manifestSql)[0],counts);
 // Check every source key against existing D1 parent rows before first mutation.
 const versions=Object.keys(counts),parents=new Map();
 for(const v of versions){
  const species=query('SELECT pokemon_id AS id FROM pokemon_catalog WHERE source_version='+quote(v)),moves=query('SELECT move_id AS id FROM pokemon_moves WHERE source_version='+quote(v));
  parents.set(v,{species:new Set(species.map(x=>x.id)),moves:new Set(moves.map(x=>x.id))});
 }
 const missing=rows.filter(r=>!parents.get(r.source_version).species.has(r.pokemon_id)||!parents.get(r.source_version).moves.has(r.move_id));
 if(missing.length)throw Error(missing.length+' source rows lack exact existing species/move parents. No data imported.');
 const existing=query('SELECT COUNT(*) AS n FROM pokemon_learnsets WHERE source_version='+quote(expected.version))[0]?.n;
 if(existing==null||!Number.isSafeInteger(Number(existing))||Number(existing)<0||Number(existing)>expected.expected)throw Error('Live catalogue exceeds active manifest; review before import');
 console.log('Active version '+expected.version+': '+existing+' of '+expected.expected+' learnsets present. Parent checks passed.');
 if(!apply){console.log('Read-only remote preflight passed; no data imported.');return;}
 // Keep old rows intact. Re-runs insert only missing keys. Never switch active version.
 for(const path of paths){wrangler(['--yes','--file',path]);console.log('Imported '+path.split(/[\\/]/).at(-1));}
 const meta=query(manifestSql)[0];
 if(meta?.version!==expected.version||Number(meta.expected)!==expected.expected)throw Error('Active catalogue manifest changed during import; review results');
 for(const [v,n] of Object.entries(counts)){const actual=query('SELECT COUNT(*) AS n FROM pokemon_learnsets WHERE source_version='+quote(v))[0]?.n;console.log(v+': backup='+n+', live='+actual);if(Number(actual)<n)throw Error('Learnset counts incomplete');}
 const actual=query('SELECT COUNT(*) AS n FROM pokemon_learnsets WHERE source_version='+quote(expected.version))[0]?.n;
 verifyActiveManifest(meta,counts,actual);
 console.log('Active manifest count verified for '+expected.version+'. Review content integrity and roster coverage in Site Admin; count parity is not full data parity.');
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
