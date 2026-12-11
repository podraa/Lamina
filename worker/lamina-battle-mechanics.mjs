/* Version-pinned standard Gen 9 calculator. The shared catalogue remains the species/move
 authority; the bundled engine supplies mechanics, not a second roster dex.
 No substitution of unsupported or divergent custom forms. */
import {calculate,Pokemon,Move,Field,Generations} from '@smogon/calc';
import {catalogueProfiles,catalogueLearnset,openCatalogue} from './lamina-catalogue.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {ownershipKey} from './lamina-ownership.mjs';
const gen=Generations.get(9),stats=['hp','atk','def','spa','spd','spe'];
const mechanicsVersion='smogon-calc@0.11.0/gen9';
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const lookup=(collection,x)=>collection.get(ownershipKey(x));
const integer=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const validName=x=>typeof x==='string'&&x.length>0&&x.length<=120;
const sameTypes=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((t,i)=>t===b[i]);
const enumValue=(x,choices)=>typeof x==='string'&&choices.includes(x);
function exactSpecies(p){
 if(!p)return null;
 const s=lookup(gen.species,p.canonicalId||p.id);
 return s&&sameTypes(s.types,p.types)&&stats.every(k=>s.baseStats[k]===p.stats[k])?s:null;
}
function exactMove(m){
 if(!m)return null;
 const d=lookup(gen.moves,m.id);
 return d&&d.type===m.type&&String(d.category).toLowerCase()===String(m.category).toLowerCase()&&Number(d.basePower)===Number(m.power)&&['physical','special'].includes(String(d.category).toLowerCase())?d:null;
}
function validateSet(raw,profile){
 if(!raw||!validName(raw.name)||!exactSpecies(profile))throw Error('Exact form is unavailable or differs from the standard Gen 9 calculator');
 const evs=raw.evs??{},ivs=raw.ivs??{},boosts=raw.boosts??{};
 for(const table of [evs,ivs,boosts])if(!table||typeof table!=='object'||Array.isArray(table)||Object.keys(table).some(k=>!stats.includes(k)))throw Error('Invalid stat table');
 if(!stats.every(k=>integer(evs[k]??0,0,252)&&integer(ivs[k]??31,0,31)&&integer(boosts[k]??0,-6,6))||(boosts.hp??0)!==0||stats.reduce((n,k)=>n+(evs[k]??0),0)>510)throw Error('Invalid EVs, IVs or stat stages');
 const level=raw.level??100;if(!integer(level,1,100))throw Error('Invalid level');
 const nature=lookup(gen.natures,raw.nature||'Serious');if(!nature)throw Error('Unknown nature');
 const ability=profile.abilities.find(a=>ownershipKey(a)===ownershipKey(raw.ability));
 if(!ability||!lookup(gen.abilities,ability))throw Error('Choose a catalogued ability supported by the calculator');
 const item=raw.item?lookup(gen.items,raw.item):null;if(raw.item&&!item)throw Error('Unknown held item');
 const status=raw.status??'';if(!enumValue(status,['','brn','psn','tox','par','slp','frz']))throw Error('Invalid status');
 const hpPercent=raw.hpPercent??100;if(!integer(hpPercent,1,100))throw Error('Invalid current HP percentage');
 if(raw.teraType&&!lookup(gen.types,raw.teraType))throw Error('Unknown Tera type');
 const options={level,nature:nature.name,ability,item:item?.name,abilityOn:raw.abilityOn===true,status,evs,ivs,boosts,teraType:raw.teraType?lookup(gen.types,raw.teraType).name:undefined};
 const mon=new Pokemon(gen,exactSpecies(profile).name,options);
 if(hpPercent!==100)return new Pokemon(gen,exactSpecies(profile).name,{...options,curHP:Math.max(1,Math.floor(mon.maxHP()*hpPercent/100))});
 return mon;
}
function fieldOptions(raw={}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid field');
 const weather=raw.weather||'',terrain=raw.terrain||'';
 if(!enumValue(weather,['','Sun','Rain','Sand','Hail','Snow','Harsh Sunshine','Heavy Rain','Strong Winds'])||!enumValue(terrain,['','Electric','Grassy','Psychic','Misty']))throw Error('Unsupported weather or terrain');
 const side=raw.defenderSide||{};
 if(!integer(side.spikes??0,0,3))throw Error('Invalid Spikes layers');
 return {gameType:'Singles',weather:weather||undefined,terrain:terrain||undefined,isGravity:raw.gravity===true,
 defenderSide:{isReflect:side.reflect===true,isLightScreen:side.lightScreen===true,isAuroraVeil:side.auroraVeil===true,isSR:side.stealthRock===true,spikes:side.spikes??0},attackerSide:{isHelpingHand:false}};
}
export function calculateScenario(attacker,defender,move,profiles,moveMeta,field={}){
 const moveData=exactMove(moveMeta);if(!moveData)throw Error('Move data differs from the standard Gen 9 calculator or is unsupported');
 const a=validateSet(attacker,profiles.get(ownershipKey(attacker.name))),d=validateSet(defender,profiles.get(ownershipKey(defender.name)));
 const opts={ability:a.ability,item:a.item,isCrit:move.critical===true};
 if(move.hits!==undefined){
  if(!integer(move.hits,1,10))throw Error('Invalid hit count');
  const multihit=moveData.multihit;
  if(!multihit&&move.hits!==1||typeof multihit==='number'&&move.hits!==multihit||Array.isArray(multihit)&&(move.hits<multihit[0]||move.hits>multihit[1]))throw Error('Hit count is not supported by this move');
  opts.hits=move.hits;
 }
 const result=calculate(gen,a,d,new Move(gen,moveData.name,opts),new Field(fieldOptions(field)));
 const [min,max]=result.range(),hp=d.maxHP();
 if(!Number.isFinite(min)||!Number.isFinite(max)||min<0||max<min||!Number.isFinite(hp)||hp<=0)throw Error('Damage result unavailable');
 return {min,max,hp,minPercent:100*min/hp,maxPercent:100*max/hp,hits:result.move.hits,attacker:attacker.name,defender:defender.name,move:moveData.name};
}
export async function calculateMatchup(db,p,catalogue={profiles:names=>catalogueProfiles(db,names),learnset:name=>catalogueLearnset(db,name)}){
 if(!p||p.generation!==9||!validName(p.attacker?.name)||!validName(p.move?.id)||!Array.isArray(p.defenders)||!p.defenders.length||p.defenders.length>12||p.defenders.some(d=>!validName(d?.name)))return res(400,{error:'Select a Gen 9 attacker, move and up to 12 defenders'});
 const profiles=await catalogue.profiles([p.attacker.name,...p.defenders.map(d=>d.name)]);
 if(!profiles.version||p.catalogueVersion!==profiles.version)return res(409,{error:'Catalogue changed; refresh the matchup'});
 const learned=await catalogue.learnset(p.attacker.name);
 if(learned.version!==profiles.version)return res(409,{error:'Catalogue changed; refresh'});
 const move=learned.moves.find(m=>m.id===ownershipKey(p.move.id));
 if(!move)return res(422,{error:'Exact-form move evidence is unavailable'});
 const map=new Map(profiles.profiles.map(p=>[p.id,p]));
 if(!exactSpecies(map.get(ownershipKey(p.attacker.name)))||!exactMove(move))return res(422,{error:'Attacker or move is unsupported or diverges from standard Gen 9 data'});
 try{validateSet(p.attacker,map.get(ownershipKey(p.attacker.name)));fieldOptions(p.field);}catch(e){return res(400,{error:e.message});}
 const rows=p.defenders.map(d=>{try{return {...calculateScenario(p.attacker,d,p.move,map,move,p.field),available:true};}catch(e){return {defender:d.name,available:false,error:e.message};}});
 return res(200,{mechanicsVersion,catalogueVersion:profiles.version,generation:9,rows,assumptions:'Standard Gen 9 singles scenario only. Catalogue moves are cross-generation candidates, not verified format legality. No hidden sets inferred.'});
}
export async function handleBattleMechanics(req,env,ctx,getSession){
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(req.headers.get('origin')!==new URL(req.url).origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(403,{error:'Invalid origin or content type'});
 try{const session=await getSession(req,env,ctx),u=session?.user;if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 const raw=await req.text();if(raw.length>16000)return reply(413,{error:'Scenario too large'});let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
 // No authoritative league mechanics registry exists yet. Only an explicit
 // standard Gen 9 sandbox is supported; never treat an observed replay
 // format or catalogue match as proof of the league rules.
 if(!p||p.ruleset!=='standard-gen9-singles-sandbox'||typeof p.leagueId!=='string'||typeof p.seasonId!=='string')return reply(422,{error:'League mechanics are unverified. Choose the standard Gen 9 sandbox explicitly.'});
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(p.leagueId)||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(p.seasonId))return reply(400,{error:'Invalid league or season'});
 const access=await loadPilotLeague(env.AUTH_DB,u.id,u.email,p.leagueId);
 if(access.status!==200)return reply(access.status,access.body);
 if(!access.body.seasons.some(s=>s.seasonId===p.seasonId&&s.seasonStatus==='active'))return reply(409,{error:'Season changed; refresh the matchup'});
 const r=await calculateMatchup(env.AUTH_DB,p,await openCatalogue(env,new URL(req.url).origin));
 return reply(r.status,r.status===200?{...r.body,ruleset:p.ruleset,leagueMechanicsVerified:false}:r.body);
 }catch{return reply(503,{error:'Battle calculator unavailable'});}
}
