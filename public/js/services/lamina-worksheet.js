/* Curated move functions, not inferred roles, set predictions or legality. */
(()=>{
'use strict';
const SBL=window.SBL=window.SBL||{};
const key=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const categories=[
 ['Entry hazards','Stealth Rock|Spikes|Toxic Spikes|Sticky Web|Ceaseless Edge|Stone Axe'],
 ['Hazard removal','Rapid Spin|Mortal Spin|Defog|Tidy Up|Court Change'],
 ['Recovery','Recover|Roost|Slack Off|Soft-Boiled|Milk Drink|Synthesis|Moonlight|Morning Sun|Wish|Rest|Shore Up|Strength Sap|Heal Order|Life Dew|Healing Wish|Lunar Dance|Jungle Healing|Recover'],
 ['Pivoting','U-turn|Volt Switch|Flip Turn|Parting Shot|Chilly Reception|Teleport|Baton Pass|Shed Tail'],
 ['Item removal / exchange','Knock Off|Trick|Switcheroo|Corrosive Gas|Thief|Covet|Incinerate|Bug Bite|Pluck'],
 ['Status','Toxic|Will-O-Wisp|Thunder Wave|Glare|Stun Spore|Spore|Sleep Powder|Hypnosis|Sing|Yawn|Poison Powder|Nuzzle|Lovely Kiss|Dark Void|Thunder Cage|Toxic Thread'],
 ['Priority attacks','Aqua Jet|Bullet Punch|Ice Shard|Mach Punch|Vacuum Wave|Quick Attack|Extreme Speed|Sucker Punch|Shadow Sneak|First Impression|Accelerock|Jet Punch|Grassy Glide|Thunderclap|Upper Hand|Fake Out|Water Shuriken|Feint'],
 ['Speed control','Tailwind|Trick Room|Icy Wind|Electroweb|Bulldoze|Rock Tomb|Low Sweep|Scary Face|String Shot|Thunder Wave|Glare|Sticky Web|Cotton Spore|Mud Shot'],
 ['Setup','Swords Dance|Nasty Plot|Calm Mind|Dragon Dance|Quiver Dance|Bulk Up|Iron Defense|Agility|Rock Polish|Shell Smash|Shift Gear|Belly Drum|Coil|Hone Claws|Clangorous Soul|Victory Dance|Curse|Growth|Work Up|Amnesia|Acid Armor|Tail Glow|Geomancy|No Retreat|Fillet Away|Take Heart|Tidy Up|Power-Up Punch'],
 ['Screens','Reflect|Light Screen|Aurora Veil'],
 ['Disruption','Taunt|Encore|Disable|Torment|Haze|Clear Smog|Whirlwind|Roar|Dragon Tail|Circle Throw|Perish Song|Trick|Switcheroo|Imprison|Heal Block|Psychic Noise|Spite|Destiny Bond']
].map(([title,moves])=>({title,moves:new Set(moves.split('|').map(key))}));
function utilityRows(mons,{possible=false}={}){
 return categories.map(c=>({title:c.title,rows:mons.flatMap(mon=>{
  const observed=new Map((mon.scout?.available?mon.scout.moves:(mon.observations||[])).map(x=>[key(x.name),x]));
  const entries=new Map();
  for(const [id,m] of observed)if(c.moves.has(id))entries.set(id,{name:m.name,games:m.games??null,observed:true});
  if(possible)for(const m of mon.candidateMoves||[]){const id=key(m.name);if(c.moves.has(id)&&!entries.has(id))entries.set(id,{name:m.name,games:null,observed:false});}
  return [...entries.values()].map(row=>({...row,pokemon:mon.name}));
 }).sort((a,b)=>Number(b.observed)-Number(a.observed)||a.pokemon.localeCompare(b.pokemon)||a.name.localeCompare(b.name))}));
}
function typeSummary(mons,M){return M.types.map(type=>{
 const row={type,weak:0,resists:0,immune:0,neutral:0,unknown:0,stab:[]};
 for(const mon of mons){const n=M.defense(type,mon.types);row[n===null?'unknown':n===0?'immune':n>1?'weak':n<1?'resists':'neutral']++;if(M.normalizedTypes(mon.types).includes(type))row.stab.push(mon.name);}
 return row;
});}
function speedBenchmarks(base,level,C){const a=C.speed(base,{level,ev:0,nature:1}),b=C.speed(base,{level,ev:252,nature:1}),c=C.speed(base,{level,ev:252,nature:1.1});return [a,b,c,b===null?null:Math.floor(b*1.5),c===null?null:Math.floor(c*1.5)];}
// Restored offensive scouting baseline, not an optimal moveset or league-verified calc.
// The diagnostic and existing coverage UI use the exact same exclusion order.
function coverageExclusion(m,seen,custom,I,M,{category='all',seenOnly=false}={}){
 const kind=String(m.category).toLowerCase();
 if(!(Number(m.power)>0))return ['physical','special'].includes(kind)?'nonpositive_or_variable_power':'non_damaging_or_unknown_category';
 if(!['physical','special'].includes(kind))return 'non_damaging_or_unknown_category';
 if(!M.normalizeTypeName(m.type))return 'unknown_type';
 if(I.isConditionalMove(m))return 'conditional_move';
 if(!seen.has(key(m.name))){
   if(custom)return 'custom_form_unverified';
   if(seenOnly)return 'observed_only_filter';
 }
 if(category!=='all'&&kind!==category)return 'category_filter';
 return null;
}
function coverageAudit(attacker,I,M,{category='all',seenOnly=false,catalogueVersion=null}={}){
 const candidates=Array.isArray(attacker.candidateMoves)?attacker.candidateMoves:[],custom=I.unverifiedCustomForm(attacker);
 const observations=[...new Map((attacker.observedMoves||[]).filter(n=>typeof n==='string'&&key(n)).map(n=>[key(n),n])).values()];
 const seen=new Set(observations.map(key)),catalogued=new Set(candidates.map(m=>key(m.name)));
 const included=[],excluded={};
 for(const m of candidates){
   const reason=coverageExclusion(m,seen,custom,I,M,{category,seenOnly});
   const entry={name:m.name,type:m.type??null,category:m.category??null,power:m.power??null,seen:seen.has(key(m.name))};
   if(reason)(excluded[reason]??=[]).push(entry);else included.push(entry);
 }
 return {name:attacker.name??attacker.species??null,franchiseId:attacker.franchiseId??null,replayFormId:attacker.formId??null,catalogueFormId:attacker.profile?.id??null,catalogueVersion,
   source:attacker.moveEvidenceStatus==='request_failed'?'request_failed':!attacker.profile?.id?'exact_profile_missing':!catalogueVersion?'version_missing':attacker.moveEvidenceStatus==='unavailable'?'exact_learnset_unavailable':attacker.moveEvidenceStatus==='available'?'available':'not_loaded',
   customFormRestricted:custom,filters:{category,seenOnly},candidateCount:candidates.length,observedCount:observations.length,observedMoves:observations,
   observedMissingFromCatalogue:observations.filter(n=>!catalogued.has(key(n))),includedCount:included.length,excludedCounts:Object.fromEntries(Object.entries(excluded).map(([k,v])=>[k,v.length])),
   included,excluded,unrecognizedTypeCandidates:candidates.filter(m=>!M.types.includes(M.normalizeTypeName(m.type))).map(m=>({name:m.name,type:m.type??null})),displayedTypeCandidateCount:included.filter(m=>M.types.includes(M.normalizeTypeName(m.type))).length,scouting:{available:attacker.scout?.available===true,partial:attacker.scout?.partial??null,entered:attacker.scout?.available?attacker.scout.entered:null,moveCovered:attacker.scout?.available?attacker.scout.moveCovered:null}};
}
function offensiveCoverage(attacker,opponents,I,M,{category='all',seenOnly=false}={}){
 const seen=new Set((attacker.observedMoves||[]).map(key)),custom=I.unverifiedCustomForm(attacker);
 const moves=(attacker.candidateMoves||[]).filter(m=>coverageExclusion(m,seen,custom,I,M,{category,seenOnly})===null);
 const pairs=opponents.map(mon=>({mon,attacks:(I.pair({...attacker,candidateMoves:moves},mon,moves).attacks||[]).filter(a=>!['conditional','ruleset-unverified','observed-untyped','typing-only'].includes(a.evidence))}));
 const types=M.types.map(type=>{
   const candidates=moves.filter(m=>M.normalizeTypeName(m.type)===type),targets=pairs.flatMap(({mon,attacks})=>{const options=attacks.filter(a=>a.type===type&&a.multiplier>=2).sort((a,b)=>(b.estimatedPercent??-1)-(a.estimatedPercent??-1));return options.length?[{mon,attack:options[0]}]:[];});
   return {type,moves:candidates,targets,meaningful:targets.filter(x=>x.attack.estimatedPercent!==null&&x.attack.estimatedPercent>=20).length};
 });
 return {custom,types,pairs,moves};
}
SBL.laminaWorksheet={utilityRows,typeSummary,speedBenchmarks,offensiveCoverage,coverageAudit};
})();