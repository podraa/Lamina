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
// Opponent-first evidence model for the replacement sheet only. It never
// estimates damage or calls the legacy meaningful-coverage classifier.
const fixedDamage=new Set(['nightshade','seismictoss','sonicboom','dragonrage','endeavor','superfang','naturesmadness','ruination','finalgambit','metalburst','counter','mirrorcoat','comeuppance','bide','psywave','fissure','guillotine','horndrill','sheercold']);
const changingType=new Set(['terablast','terastarstorm','weatherball','terrainpulse','revelationdance','judgment','multiattack','technoblast','naturalgift','hiddenpower','ivycudgel','ragingbull','aeroblastdynamic','aurawheel']);
const variablePower=new Set(['foulplay','hex','electroball','gyroball','lowkick','grassknot','heavyslam','heatcrash','storedpower','powertrip','return','frustration','crushgrip','wringout','waterspout','eruption','dragonenergy','flail','reversal','facade','acrobatics','knockoff','assurance','brine','venoshock','avalanche','revenge','payback','trumpcard','punishment','present','magnitude','beatup','spitup']);
function matchupCoverage(attackers,opponents,I,M){
 const sources=attackers.map(mon=>{
  const observed=new Map((mon.observedMoves||[]).filter(n=>typeof n==='string'&&key(n)).map(n=>[key(n),n]));
  const catalogued=new Set(),unknown=[],moves=[],special=[];
  const custom=I.unverifiedCustomForm(mon);
  if(mon.moveEvidenceStatus!=='available')unknown.push(mon.moveEvidenceStatus==='request_failed'?'Move request failed':'Exact-form learnset unavailable');
  if(custom)unknown.push('Custom-form move legality unverified');
  for(const m of mon.candidateMoves||[]){
   const k=key(m.name);if(!k||catalogued.has(k))continue;catalogued.add(k);
   const seen=observed.has(k),category=String(m.category||'').toLowerCase();
   if(category==='status')continue;
   if(!['physical','special'].includes(category)){unknown.push('Move category unknown: '+m.name);continue;}
   if(custom&&!seen){unknown.push('Unverified custom-form move: '+m.name);continue;}
   const type=M.normalizeTypeName(m.type),knownType=M.types.includes(type);
   const basePower=Number(m.power)>0?Number(m.power):null;
   const conditions=[];
   if(I.isConditionalMove(m))conditions.push('Activation or turn condition');
   if(variablePower.has(k)||basePower===null)conditions.push('Damage varies or base power unavailable');
   const entry={name:m.name,type:knownType?type:null,category,basePower,evidence:seen?'seen':'possible',conditions};
   if(fixedDamage.has(k)){special.push({...entry,reason:'Fixed, reactive or nonstandard damage; not normal type coverage'});continue;}
   if(changingType.has(k)){special.push({...entry,reason:'Attack type can change; check battle conditions'});unknown.push('Conditional attack type: '+m.name);continue;}
   if(!knownType){unknown.push('Attack type unavailable: '+m.name);special.push(entry);continue;}
   moves.push(entry);
  }
  for(const [k,name] of observed)if(!catalogued.has(k))unknown.push('Observed move absent from catalogue: '+name);
  return {mon,moves,special,unknown:[...new Set(unknown)],catalogueStatus:mon.moveEvidenceStatus??'not_loaded',custom};
 });
 const targets=opponents.map(target=>{
  const valid=M.types&&Array.isArray(target.types)&&target.types.length>0&&target.types.every(t=>M.types.includes(M.normalizeTypeName(t)));
  const groups=[],unknown=valid?[]:['Opponent typing unavailable'];
  const exclusions={missingCatalogue:sources.some(s=>s.catalogueStatus==='unavailable'||(!s.mon.profile?.id&&s.catalogueStatus!=='available')),requestFailed:sources.some(s=>s.catalogueStatus==='request_failed'),pending:sources.some(s=>!['available','unavailable','request_failed'].includes(s.catalogueStatus)),unverifiedFormat:sources.some(s=>s.custom),notAssessed:!valid||sources.some(s=>s.special.length||s.unknown.some(x=>!['Exact-form learnset unavailable','Move request failed','Custom-form move legality unverified'].includes(x)&&!x.startsWith('Unverified custom-form move:')))};
  for(const source of sources){
   for(const reason of source.unknown)unknown.push(source.mon.name+': '+reason);
   if(!valid)continue;
   const moves=source.moves.map(m=>({...m,multiplier:M.defense(m.type,target.types)})).filter(m=>m.multiplier!==null&&m.multiplier>1).sort((a,b)=>Number(b.evidence==='seen')-Number(a.evidence==='seen')||a.name.localeCompare(b.name));
   if(moves.length)groups.push({pokemon:source.mon.name,formId:source.mon.formId??null,moves});
  }
  return {target,groups,exclusions,unknown:[...new Set(unknown)],status:groups.length?'options':unknown.length||exclusions.notAssessed?'unknown':'none_in_catalogued_moves'};
 });
 return {targets,sources,legality:'catalogue_possibilities_not_verified_format_legality'};
}
// The replacement worksheet is an explicit preview. A missing ownership
// projection is not equivalent to zero usage or an all-season current set.
function worksheetEvidence(performance,mons,scouting,cache=new Map()){
 return mons.map(mon=>{
   const cacheKey=JSON.stringify([mon.franchiseId,mon.formId]);
   if(!cache.has(cacheKey))cache.set(cacheKey,scouting.currentEpisode(performance,mon.franchiseId,mon.formId));
   const episode=cache.get(cacheKey);
   const confirmed=episode.status==='derived'&&episode.summary?.available===true;
   return {...mon,episode,scout:confirmed?episode.summary:{available:false,moves:[],items:[],abilities:[]},observations:confirmed?episode.summary.moves:[],observedMoves:confirmed?episode.summary.moves.map(x=>x.name):[]};
 });
}
// Pure type-only defensive options. Unknown typing never produces a safe switch.
function defensiveOptions(ours,target,M){
 return ours.map(mon=>{
   const incoming=M.bestStabMultiplier(target.types,mon.types),outgoing=M.bestStabMultiplier(mon.types,target.types);
   return {mon,incoming,outgoing,status:incoming===null?'unknown':incoming<1?'resists_all_stab':incoming>1?'weak_to_stab':'neutral_stab'};
 }).sort((a,b)=>(a.incoming??Infinity)-(b.incoming??Infinity)||a.mon.name.localeCompare(b.mon.name));
}
// Showdown Champions stat formula, including the optional Level Clause Mod.
// Source: smogon/pokemon-showdown data/mods/champions/scripts.ts (2026-12-11).
// These are explicit stat scenarios, not inferred battle sets or league rules.
function championsStat(base,{points=0,nature=1,level=50,levelClause=false,hp=false}={}){
 if(!Number.isInteger(base)||base<=0||!Number.isInteger(points)||points<0||points>32||![0.9,1,1.1].includes(nature)||!Number.isInteger(level)||level<1||level>100||(!levelClause&&level!==50))return null;
 if(hp&&base===1)return 1;
 const raw=levelClause?Math.floor((2*base+31+Math.max(2*points-1,0))*level/100)+(hp?level+10:5):base+points+(hp?75:20);
 if(hp)return raw;
 return Math.floor(raw*(nature===0.9?90:nature===1.1?110:100)/100);
}
function championsSpeed(base,options={}){return championsStat(base,{...options,hp:false});}
// Neutral, single-hit fixed-power scenario, not a move-specific simulator.
// Showdown Champions scripts.ts: base formula, crit, random roll, STAB,
// typing, then burn; no item, ability, field or move-event modifiers.
function championsDamage({attacker,defender,type,category,power,level=50,levelClause=false,attackPoints=32,defensePoints=0,hpPoints=0,attackNature=1,defenseNature=1,attackStage=0,defenseStage=0,critical=false,burn=false}={},M){
 if(!attacker||!defender||!M||!['physical','special'].includes(category)||!Number.isInteger(power)||power<1||power>250||!Number.isInteger(attackStage)||!Number.isInteger(defenseStage)||Math.abs(attackStage)>6||Math.abs(defenseStage)>6||defensePoints+hpPoints>66)return null;
 const attackType=M.normalizeTypeName(type);
 if(!M.types.includes(attackType)||!Array.isArray(attacker.types)||!attacker.types.length||!attacker.types.every(t=>M.types.includes(M.normalizeTypeName(t))))return null;
 const effectiveness=M.defense(attackType,defender.types);if(effectiveness===null)return null;
 const attackRaw=championsStat(attacker.stats?.[category==='physical'?'atk':'spa'],{points:attackPoints,nature:attackNature,level,levelClause});
 const defenseRaw=championsStat(defender.stats?.[category==='physical'?'def':'spd'],{points:defensePoints,nature:defenseNature,level,levelClause});
 const hp=championsStat(defender.stats?.hp,{points:hpPoints,level,levelClause,hp:true});
 if(attackRaw===null||defenseRaw===null||hp===null||attackRaw<=0||defenseRaw<=0||hp<=0)return null;
 const staged=(stat,n)=>Math.max(1,Math.floor(stat*(n>=0?(2+n)/2:2/(2-n))));
 const attack=staged(attackRaw,critical?Math.max(0,attackStage):attackStage),defense=staged(defenseRaw,critical?Math.min(0,defenseStage):defenseStage);
 const stab=M.normalizedTypes(attacker.types).includes(attackType);
 const modify=(value,numerator,denominator=1)=>Math.floor((value*Math.floor(numerator*4096/denominator)+2047)/4096);
 const base=Math.floor(Math.floor(Math.floor(2*level/5+2)*power*attack/defense)/50)+2;
 const preRandom=critical?Math.floor(base*1.5):base;
 const rolls=Array.from({length:16},(_,i)=>{
   if(effectiveness===0)return 0;
   let damage=Math.floor(preRandom*(85+i)/100);
   if(stab)damage=modify(damage,3,2);
   damage=Math.floor(damage*effectiveness);
   if(burn&&category==='physical')damage=modify(damage,1,2);
   return Math.max(1,damage);
 });
 return {attack,defense,hp,stab,effectiveness,rolls,min:rolls[0],max:rolls[15],minPercent:100*rolls[0]/hp,maxPercent:100*rolls[15]/hp,koRolls:rolls.filter(x=>x>=hp).length,model:'champions-neutral-fixed-power'};
}
// Limited explicit Speed scenario: stage (Webs as a stage change), Scarf,
// Tailwind and paralysis. Unsupported item/ability interactions stay unknown.
function scenarioSpeed(base,mon,mods={},M){
 if(!Number.isFinite(base)||base<=0)return null;
 const abilities=(mon.abilities||[]).map(key),types=M.normalizedTypes(mon.types);
 const ambiguous=(names)=>abilities.some(a=>names.includes(a));
 if(mods.webs&&!types.length)return null;
 if(mods.webs&&!types.includes('Flying')&&ambiguous(['levitate','clearbody','whitesmoke','fullmetalbody','mirrorarmor','contrary','simple']))return null;
 if(mods.paralysis&&ambiguous(['quickfeet']))return null;
 if(ambiguous(['swiftswim','chlorophyll','sandrush','slushrush','surgesurfer','unburden','protosynthesis','quarkdrive','slowstart']))return null;
 if(mods.stage&&ambiguous(['simple','contrary']))return null;
 if(mods.webs&&mods.assumeWebs!==true&&!mods.scarf&&!types.includes('Flying'))return null;
 let stage=Math.trunc(Number(mods.stage)||0);
 if(mods.webs&&!types.includes('Flying'))stage--;
 stage=Math.max(-6,Math.min(6,stage));
 let value=Math.floor(base*(stage>=0?(2+stage)/2:2/(2-stage)));
 // Choice Scarf and Tailwind are chained before final half-down rounding;
 // paralysis then floors half of that result.
 const factor=(mods.scarf?3:2)*(mods.tailwind?2:1)/2;
 value=Math.floor(value*factor);
 if(mods.paralysis)value=Math.floor(value/2);
 return Math.max(1,value);
}
function minimumInvestment(value,target,{max=252,step=4,trick=false}={}){
 if(!Number.isFinite(target)||!Number.isInteger(max)||max<0||!Number.isInteger(step)||step<1)return null;
 for(let amount=0;amount<=max;amount+=step){const speed=value(amount);if(Number.isFinite(speed)&&(trick?speed<target:speed>target))return {amount,speed};}
 return null;
}
SBL.laminaWorksheet={championsStat,championsDamage,championsSpeed,scenarioSpeed,minimumInvestment,worksheetEvidence,defensiveOptions,utilityRows,typeSummary,speedBenchmarks,offensiveCoverage,coverageAudit,matchupCoverage};
})();