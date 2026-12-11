import test from 'node:test';import assert from 'node:assert/strict';import {Generations,calculate,Pokemon,Move,Field} from '@smogon/calc';
import {calculateScenario,calculateMatchup,handleBattleMechanics} from '../worker/lamina-battle-mechanics.mjs';
const gen=Generations.get(9),p=(name,ability)=>{const s=gen.species.get(name.toLowerCase().replace(/[^a-z0-9]/g,''));return {id:s.id,name:s.name,types:s.types,stats:s.baseStats,abilities:[ability]};};
const m=name=>{const d=gen.moves.get(name.toLowerCase().replace(/[^a-z0-9]/g,''));return {id:d.id,name:d.name,type:d.type,category:d.category,power:d.basePower};};
const a=p('Charizard','Blaze'),b=p('Ferrothorn','Iron Barbs'),c=p('Rotom-Wash','Levitate'),profiles=new Map([a,b,c].map(x=>[x.id,x]));
const atk={name:'Charizard',ability:'Blaze',nature:'Modest',evs:{spa:252}},def={name:'Ferrothorn',ability:'Iron Barbs',nature:'Calm',evs:{hp:252,spd:252}},move=m('Flamethrower');
test('shared full calculator matches pinned engine and honors items, weather, screens and type immunity',()=>{
 const expected=calculate(gen,new Pokemon(gen,'Charizard',{ability:'Blaze',nature:'Modest',evs:{spa:252}}),new Pokemon(gen,'Ferrothorn',{ability:'Iron Barbs',nature:'Calm',evs:{hp:252,spd:252}}),new Move(gen,'Flamethrower'),new Field()).range();
 const result=calculateScenario(atk,def,{id:move.id},profiles,move);assert.deepEqual([result.min,result.max],expected);
 assert.ok(calculateScenario({...atk,item:'Choice Specs'},def,{id:move.id},profiles,move,{weather:'Sun'}).min>result.min);
 assert.ok(calculateScenario(atk,def,{id:move.id},profiles,move,{defenderSide:{lightScreen:true}}).max<result.max);
 const eq=m('Earthquake');assert.equal(calculateScenario(atk,{name:'Rotom-Wash',ability:'Levitate'},{id:eq.id},profiles,eq).max,0);
 assert.throws(()=>calculateScenario({...atk,ability:'Levitate'},def,{id:move.id},profiles,move),/ability/);
 assert.throws(()=>calculateScenario({...atk,evs:{spa:252,atk:252,hp:252}},def,{id:move.id},profiles,move),/EVs/);
 const invalid=new Map(profiles);invalid.set(a.id,{...a,stats:{...a.stats,spa:999}});
 assert.throws(()=>calculateScenario(atk,def,{id:move.id},invalid,move),/Exact form/);
 assert.throws(()=>calculateScenario(atk,def,{id:move.id},profiles,{...move,power:999}),/Move data/);
});
test('calculator rejects out-of-bounds input and cross-origin requests before data access',async()=>{
 assert.equal((await calculateMatchup(null,{generation:9,attacker:atk,move:{id:move.id},defenders:Array(13).fill(def)})).status,400);
 const req=new Request('https://example.test/api/pilot/battle-mechanics',{method:'POST',headers:{origin:'https://other.test','content-type':'application/json'},body:'{}'});
 assert.equal((await handleBattleMechanics(req,{AUTH_PILOT_ENABLED:'true'},null,async()=>null)).status,403);
});

import vm from 'node:vm';import {readFileSync} from 'node:fs';
test('shared type chart agrees with bundled standard Gen 9 engine for all 324 matchups',()=>{
 const ctx={window:{}};vm.runInNewContext(readFileSync(new URL('../public/js/services/matchups.js',import.meta.url),'utf8'),ctx);
 const m=ctx.window.SBL.matchups;for(const a of m.types)for(const b of m.types)assert.equal(m.multiplier(a,b),gen.types.get(a.toLowerCase()).effectiveness[b]??1,a+' vs '+b);
 assert.equal(m.bestStabMultiplier(['Fire'],['Grass','Unknown']),null);
});

test('authenticated calculator rejects unverified league rules and checks the requested league',async()=>{
 const request=body=>new Request('https://example.test/api/pilot/battle-mechanics',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json'},body:JSON.stringify(body)});
 const session=async()=>({session:{id:'session'},user:{id:'u',email:'pilot@example.test'}});
 let dbCalls=0;
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'pilot@example.test',AUTH_DB:{prepare(sql){dbCalls++;return{bind(){return{async first(){return sql.includes('legacy_auth_users')?{id:'u'}:null}}}}}}};
 const base={leagueId:'11111111-1111-4111-8111-111111111111',seasonId:'22222222-2222-4222-8222-222222222222'};
 assert.equal((await handleBattleMechanics(request({...base,ruleset:'champions'}),env,{},session)).status,422);
 assert.equal(dbCalls,0);
 assert.equal((await handleBattleMechanics(request({...base,ruleset:'standard-gen9-singles-sandbox'}),env,{},session)).status,404);
 assert.ok(dbCalls>0);
});
