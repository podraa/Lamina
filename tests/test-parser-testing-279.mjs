import test from 'node:test';
import assert from 'node:assert/strict';
import {compareTest,acquireTestLog,testLog,redactId,archiveIds,activeTestSeasons,currentSeasonIds,handleParserTesting} from '../worker/lamina-parser-testing.mjs';
import {reviewedParsers} from '../worker/generated-parsers/index.mjs';
const log=['|player|p1|A','|player|p2|B','|poke|p1|Pikachu','|poke|p2|Raichu','|switch|p1a: Pikachu|Pikachu|100/100','|switch|p2a: Raichu|Raichu|100/100','|turn|1','|move|p1a: Pikachu|Tackle|p2a: Raichu','|-damage|p2a: Raichu|0 fnt','|faint|p2a: Raichu','|win|A'].join('\n');
const a=reviewedParsers.find(x=>x.version==='2.17'),b=reviewedParsers.find(x=>x.version==='2.18'),selection={baselineVersion:a.version,baselineSha:a.sha,candidateVersion:b.version,candidateSha:b.sha};
test('uploaded raw replay compares reviewed versions without a database or a network request',async()=>{const x=await compareTest({...selection,raw:{log}},{fetcher:()=>{throw Error('network not allowed')}});assert.equal(x.status,200);assert.equal(x.body.testOnly,true);assert.equal(x.body.readOnly,true);assert.equal(x.body.logSha.length,64);assert.equal(x.body.comparison.candidate.totals.kills,1);assert.equal(x.body.comparison.candidate.issues.length,0);assert.ok(!JSON.stringify(x).includes(log));});
test('reject invalid checksum, multiple inputs, unsafe hosts and incomplete/oversize logs',async()=>{assert.equal((await compareTest({...selection,candidateSha:'wrong',raw:{log}})).status,400);assert.equal((await compareTest({...selection,replay:'gen9ou-1234',raw:{log}})).status,400);assert.equal((await compareTest({...selection,replay:'https://evil.example/gen9ou-1234'})).status,400);assert.equal((await compareTest({...selection,raw:{log:'bad'}})).status,422);assert.equal(testLog({log:log+'x'.repeat(600000)}),null);});
test('public/private links use the fixed Showdown JSON fetch path and redact passwords in reports',async()=>{const id='gen9ou-1234',secret='a'.repeat(31)+'pw',full=id+'-'+secret;const x=await compareTest({...selection,replay:'https://replay.pokemonshowdown.com/'+full},{fetcher:async url=>{assert.equal(url,'https://replay.pokemonshowdown.com/'+full+'.json');return new Response(JSON.stringify({id,log,password:'a'.repeat(31)}));}});assert.equal(x.status,200);assert.equal(x.body.replayId,id);assert.ok(!JSON.stringify(x).includes(secret));assert.equal(redactId(full),id);});
test('historical archive uses SELECT only and prefers the usable private link',async()=>{const id='gen9ou-1234',full=id+'-'+'a'.repeat(31)+'pw';const db={prepare(sql){assert.match(sql,/^SELECT /);if(sql.includes('sqlite_master'))return {bind(){return {first:async()=>({name:'exists'})}}};return {all:async()=>({results:sql.includes('sbl_legacy_replays')?[{replayId:id,replayUrl:'https://replay.pokemonshowdown.com/'+full}]:[{replayId:id}]})};}};const r=await archiveIds(db);assert.deepEqual(r.ids,[full]);assert.equal(r.readOnly,true);});
test('unauthenticated and cross-origin requests cannot reach corpus or parser execution',async()=>{const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{prepare(){throw Error('unexpected db')}}};const getSession=async()=>null;const url='https://lamina.example/api/pilot/admin/parser-testing';assert.equal((await handleParserTesting(new Request(url),env,{},getSession)).status,401);assert.equal((await handleParserTesting(new Request(url,{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:'{}'}),env,{},getSession)).status,403);});

test('authenticated non-site-admin cannot run tests or load archive IDs',async()=>{const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'test@example.test',AUTH_DB:{prepare(sql){assert.match(sql,/SELECT role, status FROM site_admins/);return {bind(){return {first:async()=>null}}};}}};const getSession=async()=>({session:{id:'session'},user:{id:'ordinary-user',email:'test@example.test'}});const url='https://lamina.example/api/pilot/admin/parser-testing';assert.equal((await handleParserTesting(new Request(url),env,{},getSession)).status,403);assert.equal((await handleParserTesting(new Request(url,{method:'POST',headers:{origin:'https://lamina.example','content-type':'application/json'},body:JSON.stringify({...selection,raw:{log}})}),env,{},getSession)).status,403);});

test('current-season loader reads both stores with active season and league scoping, deduplicating private IDs',async()=>{
 const id='gen9ou-1234',full=id+'-'+'a'.repeat(31)+'pw',seen=[];
 const db={prepare(sql){assert.match(sql,/^SELECT /);assert.match(sql,/s.id=r.season_id AND s.league_id=r.league_id/);assert.match(sql,/s.status='active' AND l.status='active'/);assert.match(sql,/AND l.id=\?/);seen.push(sql);return {bind(league){assert.equal(league,'league-a');return {all:async()=>({results:sql.includes('FROM league_replays')?[{replayId:full}]:[{replayId:id},{replayId:'gen9ou-5678'}]})}}}}};
 const r=await currentSeasonIds(db,'league-a');assert.deepEqual(r.ids,[full,'gen9ou-5678']);assert.equal(seen.length,2);assert.equal(r.readOnly,true);assert.equal(r.testOnly,true);
});
test('all-active-leagues loader needs no league binding and is bounded',async()=>{
 const db={prepare(sql){assert.match(sql,/^SELECT /);assert.doesNotMatch(sql,/AND l.id=\?/);assert.match(sql,/LIMIT 1501$/);return {all:async()=>({results:[]})}}};
 assert.deepEqual((await currentSeasonIds(db)).ids,[]);
});
test('league selector only reads active league and season names',async()=>{
 const db={prepare(sql){assert.match(sql,/^SELECT l.id AS leagueId/);assert.match(sql,/s.status='active' AND l.status='active'/);return {all:async()=>({results:[{leagueId:'a',leagueName:'League A',seasonId:'b',seasonName:'Season B'}]})}}};
 assert.equal((await activeTestSeasons(db)).seasons[0].leagueId,'a');
});
test('all new corpus routes retain site-admin authorization',async()=>{
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'test@example.test',AUTH_DB:{prepare(sql){assert.match(sql,/SELECT role, status FROM site_admins/);return {bind(){return {first:async()=>null}}};}}};
 const session=async()=>({session:{id:'session'},user:{id:'ordinary',email:'test@example.test'}});
 for(const scope of ['current','seasons'])assert.equal((await handleParserTesting(new Request('https://lamina.example/api/pilot/admin/parser-testing?scope='+scope),env,{},session)).status,403);
});

test('raw acquisition is read-only and redacts private link password',async()=>{const id='gen9ou-1234',secret='a'.repeat(31),full=id+'-'+secret+'pw';const x=await acquireTestLog({replay:full},{fetcher:async()=>new Response(JSON.stringify({id,log,password:secret}))});assert.equal(x.status,200);assert.equal(x.body.replayId,id);assert.equal(x.body.raw.log,log);assert.equal(x.body.logSha.length,64);assert.ok(!JSON.stringify(x).includes(secret));});
test('raw acquisition distinguishes unavailable from transient errors',async()=>{for(const status of [404,429,503]){const x=await acquireTestLog({replay:'gen9ou-1234'},{fetcher:async()=>new Response('unavailable',{status})});assert.equal(x.body.retryable,status!==404);assert.equal(x.status,status===404?422:503);}});

test('local browser comparison uses identical reviewed source bytes and produces server-equivalent audit',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {loadReviewed,compareLocal}=await import('../public/js/services/lamina-parser-lab-worker.js');
 const a=reviewedParsers.find(x=>x.version==='2.9'),b=reviewedParsers.find(x=>x.version==='2.20');
 const fetcher=async path=>new Response(await readFile(new URL('../public'+path,import.meta.url)));
 // Node cannot import blob URLs; use a data URL for the same isolated module wrapper.
 const importer=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const loader=v=>loadReviewed(v,fetcher,importer);
 const result=await compareLocal({a,b,raw:{log},id:'gen9ou-1234'},loader);
 const server=await compareTest({baselineVersion:a.version,baselineSha:a.sha,candidateVersion:b.version,candidateSha:b.sha,replay:'gen9ou-1234'},{fetcher:async()=>new Response(JSON.stringify({id:'gen9ou-1234',log}))});
 assert.equal(server.status,200);assert.deepEqual(result.comparison,server.body.comparison);assert.equal(result.logSha,server.body.logSha);
 await assert.rejects(loadReviewed({...a,sha:'0'.repeat(64)},fetcher,()=>{throw Error('unverified code executed')}),/checksum mismatch/);
 await assert.rejects(compareLocal({a,b,raw:{log},expectedSha:'0'.repeat(64)},loader),/log checksum mismatch/);
});
