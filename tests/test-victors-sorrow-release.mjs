import test from 'node:test';
import assert from 'node:assert/strict';
import {issueVictorTicket,validVictorTicket,questEligibility,handleVictorsSorrowRelease,chooseVictorParty} from '../worker/lamina-victors-sorrow-release.mjs';
import {handleVictorsSorrowPreview} from '../worker/lamina-victors-sorrow-preview.mjs';
import {interlude} from '../public/private-preview/victors-sorrow-interludes.js';
const secret='test-only-key-that-is-longer-than-thirty-two-characters';
const session={session:{id:'s'},user:{id:'coach',email:'coach@example.invalid'}};
function database(initial=[]){
 const claims=new Set(initial);
 return {claims,prepare(sql){return {bind(...args){return {async first(){return sql.includes('covenant-of-spirit-v2')&&claims.has('covenant-of-spirit-v2')?{owned:1}:null;},async all(){return {results:sql.includes('league_members')?[{id:'league'}]:[...claims].filter(c=>args.includes(c)).map(id=>({id}))};},async run(){if(sql.startsWith('INSERT OR IGNORE'))claims.add(args[1]);}};}};}};
}
test('The three cutscenes bridge each chapter and converge on the furnace',()=>{
 for(const route of ['truth','ideals','corruption']){assert.equal(interlude(1,route).next,'Water Under the Bridge');assert.equal(interlude(2,route).next,'Fractal Matters');assert.equal(interlude(3,route).next,'Trial by Fusion and Flames');assert.ok(interlude(3,route).lines[2].includes('one furnace'));}
 assert.notEqual(interlude(1,'truth').lines[1],interlude(1,'ideals').lines[1]);
});
test('Eligibility requires a real title or genuine Covenant claim, not admin cosmetic grants',async()=>{
 const deps={publicChampionships:async()=>new Map()};
 assert.equal((await questEligibility(database(['victor-admin-cosmetics','covenant-admin-cosmetics']),'coach',deps)).eligible,false);
 assert.equal((await questEligibility(database(['covenant-of-spirit-v2']),'coach',deps)).eligible,true);
 assert.equal((await questEligibility(database(),'coach',{publicChampionships:async()=>new Map([['coach',[{season:'one'}]]])})).eligible,true);
});
test('Tickets cannot be forged, reused across accounts or paths, or saved after expiry',async()=>{
 const now=Date.now(),t=await issueVictorTicket(secret,'coach','truth',now);
 assert.equal(await validVictorTicket(secret,t,'coach','truth',now),true);
 assert.equal(await validVictorTicket(secret,t,'another','truth',now),false);
 assert.equal(await validVictorTicket(secret,t,'coach','ideals',now),false);
 assert.equal(await validVictorTicket(secret,t+'x','coach','truth',now),false);
 assert.equal(await validVictorTicket(secret,t,'coach','truth',now+86400001),false);
});
test('Party is chosen from a championship season by verified usage, not invented names',()=>{
 const career={readOnly:true,history:[{seasonId:'champ',name:'Season 8',champion:'Team'}],pokemon:Array.from({length:7},(_,i)=>({formId:'m'+i,name:'Mon '+i,bySeason:[{seasonId:'champ',used:i+1}]}))};
 assert.deepEqual(chooseVictorParty(career).names,['Mon 6','Mon 5','Mon 4','Mon 3','Mon 2','Mon 1']);
 assert.equal(chooseVictorParty({...career,pokemon:career.pokemon.slice(0,5)}),null);
});
test('Asset gate keeps admin preview separate and hides player quest from unqualified accounts',async()=>{
 const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{},ASSETS:{fetch:async()=>new Response('asset')}};
 const deps={getSession:async()=>session,authorizedAccount:async()=>true,siteAdminFor:async()=>({isSiteAdmin:false}),eligibilityFor:async()=>({eligible:true})};
 assert.equal((await handleVictorsSorrowPreview(new Request('https://example.invalid/quest/victors-sorrow.js'),env,null,deps)).status,200);
 assert.equal((await handleVictorsSorrowPreview(new Request('https://example.invalid/private-preview/victors-sorrow.js'),env,null,deps)).status,403);
 assert.equal((await handleVictorsSorrowPreview(new Request('https://example.invalid/quest/victors-sorrow.js'),env,null,{...deps,eligibilityFor:async()=>({eligible:false})})).status,404);
});
test('Claims require authenticated eligibility, origin, issued route ticket and complete replay',async()=>{
 const db=database(['covenant-of-spirit-v2']),env={AUTH_PILOT_ENABLED:'true',AUTH_DB:db,BETTER_AUTH_SECRET:secret};
 const deps={getSession:async()=>session,authorizedAccount:async()=>true,eligibilityFor:(db,u)=>questEligibility(db,u,{publicChampionships:async()=>new Map()}),partyLoader:async()=>({names:['a','b','c','d','e','f'],source:'Archive'})};
 const url='https://example.invalid/api/pilot/victors-sorrow',status=await handleVictorsSorrowRelease(new Request(url),env,null,deps),p=await status.json();
 assert.equal(status.status,200);assert.ok(p.tickets.truth);assert.deepEqual(p.earned,[]);
 const req=(origin='https://example.invalid',ticket=p.tickets.truth)=>new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({ticket,proof:{route:'truth',eligible:true,trials:[]}})});
 assert.equal((await handleVictorsSorrowRelease(req(),env,null,deps)).status,400);
 assert.equal((await handleVictorsSorrowRelease(req('https://other.invalid'),env,null,deps)).status,403);
 assert.equal((await handleVictorsSorrowRelease(req(undefined,p.tickets.ideals),env,null,deps)).status,400);
 assert.equal(db.claims.has('victor-clear-truth'),false);
 const verified={...deps,verify:()=>({ok:true,route:'truth'})};
 assert.equal((await handleVictorsSorrowRelease(req(),env,null,verified)).status,200);
 const again=await handleVictorsSorrowRelease(req(),env,null,verified);assert.equal((await again.json()).first,false);
 assert.equal(db.claims.has('victor-clear-truth'),true);
});
