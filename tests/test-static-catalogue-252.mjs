import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalogue,parseCopy,textArray} from '../tools/build-static-catalogue.mjs';
import {openStaticCatalogue} from '../worker/lamina-static-catalogue.mjs';
import {openCatalogue} from '../worker/lamina-catalogue.mjs';
const v='test-source',stats=JSON.stringify({hp:100,atk:100,def:100,spa:100,spd:100,spe:100});
function fixture(){
 return {pokemon_catalog_meta:[{singleton:'1',active_version:v,species_count:'3',move_count:'2',learnset_count:'3'}],
 pokemon_catalog:['garchomp','garchompmega','togekiss'].map(id=>({pokemon_id:id,source_version:v,name:id,types:'["Dragon"]',base_stats:stats,abilities:'{"0":"Rough Skin"}',raw_data:'private marker'})),
 pokemon_moves:['earthquake','solarbeam'].map(id=>({move_id:id,source_version:v,name:id,type:'Ground',category:'Physical',base_power:'100'})),
 pokemon_learnsets:[{pokemon_id:'garchomp',move_id:'earthquake',source_version:v,sources:'["9M","8M"]'},{pokemon_id:'garchompmega',move_id:'earthquake',source_version:v,sources:'["7M"]'},{pokemon_id:'togekiss',move_id:'solarbeam',source_version:v,sources:'["8M"]'}]};
}
function assets(b,mutate=()=>null){return {fetch:async req=>{
 const p=new URL(req.url).pathname.replace('/catalogue/','');
 if(p==='manifest.json')return Response.json(b.manifest);
 const key=p.replace(b.manifest.snapshot+'/',''),override=mutate(key);
 return override|| (b.files.has(key)?new Response(b.files.get(key)):new Response(null,{status:404}));
}};}
test('COPY extraction preserves source arrays and decodes PostgreSQL escapes',()=>{
 const sql='COPY public.pokemon_learnsets (pokemon_id, move_id, source_version, sources) FROM stdin;\n'+'garchomp\tearthquake\ttest-source\t["9M"]\n\\.\n';
 assert.equal(parseCopy(sql,'pokemon_learnsets')[0].sources,'["9M"]');
 assert.throws(()=>parseCopy(sql,'profiles'),/Only catalogue/);
 assert.throws(()=>parseCopy(sql.replace('\\.',''),'pokemon_learnsets'),/COPY|Malformed/);
});
test('generator validates counts, duplicates and exact parents and omits raw data',()=>{
 const a=fixture(),b=buildCatalogue(a);assert.equal(b.manifest.counts.learnsets,3);
 assert.ok(![...b.files.values()].join('').includes('private marker'));
 assert.equal(buildCatalogue(fixture()).manifest.snapshot,b.manifest.snapshot);
 const bad=fixture();bad.pokemon_learnsets.pop();assert.throws(()=>buildCatalogue(bad),/manifest mismatch/);
 const orphan=fixture();orphan.pokemon_learnsets[0].move_id='unknown';assert.throws(()=>buildCatalogue(orphan),/Orphan/);
 const duplicate=fixture();duplicate.pokemon_learnsets[1]={...duplicate.pokemon_learnsets[0]};assert.throws(()=>buildCatalogue(duplicate),/Duplicate/);
});
test('static snapshot supports existing API, exact forms, move substrings and audit without D1',async()=>{
 const b=buildCatalogue(fixture()),env={ASSETS:assets(b),AUTH_DB:{prepare(){throw Error('No catalogue D1 reads allowed')}}};
 const c=await openCatalogue(env,'https://laminaapp.org');
 assert.equal(c.source,'static');
 const p=await c.profiles(['Garchomp','Mega Garchomp','Missing']);assert.equal(p.profiles.length,2);assert.deepEqual(p.missing,['missing']);
 assert.deepEqual((await c.learnset('Garchomp')).moves[0].sources,['9M','8M']);
 assert.deepEqual((await c.learnset('Mega Garchomp')).moves[0].sources,['7M']);
 assert.equal((await c.learnset('Garchomp-Tera')).available,false);
 const r=await c.moveSearch('quake');assert.equal(r.complete,true);assert.deepEqual(r.matches,['garchomp','garchompmega']);assert.equal(r.known.length,3);
 const a=await c.audit();assert.equal(a.counts.learnsets,3);
});
test('missing manifest falls back, disabled static rolls back, corrupted file does not fall back',async()=>{
 assert.equal(await openStaticCatalogue({ASSETS:{fetch:async()=>new Response(null,{status:404})}},'https://laminaapp.org'),null);
 const b=buildCatalogue(fixture());assert.equal(await openStaticCatalogue({ASSETS:assets(b),LAMINA_STATIC_CATALOGUE_ENABLED:'false'},'https://laminaapp.org'),null);
 const c=await openStaticCatalogue({ASSETS:assets(b,key=>key==='profiles.json'?new Response('[]'):null)},'https://laminaapp.org');await assert.rejects(c.profiles(null),/checksum/);
 const d=await openStaticCatalogue({ASSETS:assets(b,key=>key==='learnsets/garchomp.json'?new Response(null,{status:404}):null)},'https://laminaapp.org');await assert.rejects(d.learnset('garchomp'),/unavailable/);
});

test('deployment verifier checks every exact learnset file, not only aggregate counts',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {verifyStaticCatalogue}=await import('../tools/verify-static-catalogue.mjs');
 const root=mkdtempSync(join(tmpdir(),'catalogue-verify-test-'));
 try{
  const b=buildCatalogue(fixture()),base=join(root,b.manifest.snapshot);
  mkdirSync(join(base,'learnsets'),{recursive:true});
  writeFileSync(join(root,'manifest.json'),JSON.stringify(b.manifest));
  for(const [p,s] of b.files)writeFileSync(join(base,p),s);
  assert.equal(verifyStaticCatalogue(root,true).counts.learnsets,3);
  writeFileSync(join(base,'learnsets','garchomp.json'),'[]');
  assert.throws(()=>verifyStaticCatalogue(root,true),/checksum/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('PostgreSQL boolean singleton COPY value selects the active manifest',()=>{
 const f=fixture();f.pokemon_catalog_meta[0].singleton='t';assert.equal(buildCatalogue(f).manifest.version,v);
 f.pokemon_catalog_meta[0].singleton='f';assert.throws(()=>buildCatalogue(f),/Missing active source manifest/);
});

test('PostgreSQL text array fields from original archive round-trip without losing source entries',()=>{
 const f=fixture();
 f.pokemon_catalog[0].types='{Grass,Poison}';
 f.pokemon_learnsets[0].sources='{3L1,9M,"7S0"}';
 const b=buildCatalogue(f);
 assert.deepEqual(JSON.parse(b.files.get('profiles.json'))[0].types,['Grass','Poison']);
 assert.deepEqual(JSON.parse(b.files.get('learnsets/garchomp.json'))[0][1],['3L1','9M','7S0']);
 assert.deepEqual(textArray('{"a,b","a\\"b","a\\\\b"}','test'),['a,b','a"b','a\\b']);
 assert.deepEqual(textArray('{}','test'),[]);
 for(const bad of ['{NULL}','{a,}','{,a}','{{a}}','{"a}','{a}x','[null]'])assert.throws(()=>textArray(bad,'test'),/Invalid/);
});

test('incomplete profiles preserve exact source counts and only inherit explicitly declared cosmetic data',async()=>{
 const f=fixture();
 f.pokemon_catalog[0].raw_data=JSON.stringify({cosmeticFormes:['Garchomp-Cosmetic','Garchomp-Conflicting']});
 const add=(pokemon_id,base_stats='{}')=>f.pokemon_catalog.push({pokemon_id,source_version:v,name:pokemon_id,base_species:'Garchomp',types:'{}',base_stats,abilities:'{}'});
 add('garchompcosmetic');add('garchompconflicting','{"hp":70}');add('garchompregional');
 f.pokemon_catalog_meta[0].species_count='6';
 const b=buildCatalogue(f),all=JSON.parse(b.files.get('profiles.json'));
 assert.equal(b.manifest.counts.species,6);
 assert.equal(all.find(x=>x.id==='garchompcosmetic').profileSource,'garchomp');
 assert.equal(all.find(x=>x.id==='garchompconflicting').profileStatus,'unavailable');
 assert.equal(all.find(x=>x.id==='garchompregional').profileStatus,'unavailable');
 assert.equal(b.profileReport.length,3);
 const c=await openStaticCatalogue({ASSETS:assets(b)},'https://laminaapp.org');
 const p=await c.profiles(['garchompcosmetic','garchompregional','garchompconflicting']);
 assert.equal(p.profiles.length,1);assert.deepEqual(p.missing,['garchompregional','garchompconflicting']);
 assert.equal((await c.learnset('garchompcosmetic')).available,false);
 const audit=await c.audit();assert.equal(audit.counts.species,6);assert.equal(audit.ids.size,4);assert.equal(audit.unavailable.length,2);
});
test('invalid cosmetic parent never supplies fabricated attributes',()=>{
 const f=fixture();
 f.pokemon_catalog[0].raw_data=JSON.stringify({cosmeticFormes:['Togekiss']});
 f.pokemon_catalog[0].abilities='null';
 f.pokemon_catalog[2].base_stats='{}';
 const b=buildCatalogue(f);
 assert.equal(b.profileReport.filter(x=>x.status==='unavailable').length,2);
});

test('browser publication round-trips one gzip archive and rejects corrupted or extra paths',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync}=await import('node:fs');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path'),{gunzipSync,gzipSync}=await import('node:zlib');
 const {packCatalogue,unpackCatalogue}=await import('../tools/unpack-static-catalogue.mjs');
 const root=mkdtempSync(join(tmpdir(),'catalogue-archive-test-'));
 try{
  const b=buildCatalogue(fixture()),source=join(root,'source'),base=join(source,b.manifest.snapshot),dest=join(root,'dest'),archive=join(root,'catalogue-snapshot.json.gz');
  mkdirSync(join(base,'learnsets'),{recursive:true});
  writeFileSync(join(source,'manifest.json'),JSON.stringify(b.manifest));
  for(const [p,s] of b.files)writeFileSync(join(base,p),s);
  assert.equal(unpackCatalogue(archive,dest),null);
  packCatalogue(source,archive);
  assert.equal(unpackCatalogue(archive,dest).snapshot,b.manifest.snapshot);
  assert.equal(unpackCatalogue(archive,dest).counts.learnsets,3);
  assert.equal(readFileSync(join(dest,b.manifest.snapshot,'profiles.json'),'utf8'),b.files.get('profiles.json'));
  const body=JSON.parse(gunzipSync(readFileSync(archive)).toString('utf8'));
  const bad=join(root,'bad');
  body.files['profiles.json']='[]';writeFileSync(archive,gzipSync(JSON.stringify(body)));
  assert.throws(()=>unpackCatalogue(archive,bad),/checksum/);assert.equal(existsSync(join(bad,'manifest.json')),false);
  body.files['../private.txt']='x';writeFileSync(archive,gzipSync(JSON.stringify(body)));
  assert.throws(()=>unpackCatalogue(archive,bad),/file list/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
