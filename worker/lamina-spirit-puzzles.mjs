// Covenant: Pokémon lore dossier. All answer keys and archive links remain
// Worker-only. In-world Lamina investigations are original; factual lore
// is distinguished from the league's invented narrative.
export const SPIRIT_STORY_VERSION=4;
const titles=['The Three Lakes','The Stolen Memory','The Acuity Connection','Wisdom of the Lakes','Spirits Without Bodies','The Language of Feeling','The Lunar Reflection','Truth of Verity','The Hisuian Relics','Trial of the Battle Mind','The Valor Connection','The Chain and the Choice','The Covenant of Spirit'];
const places=['history','stats-records','career','museum','social','home','social','museum','free-agency','stats-battles','career','museum','home'];
const guardians=['Uxie','Mesprit','Azelf'];
const mons=['Azelf','Cresselia','Darkrai','Giratina','Manaphy','Mesprit','Uxie'];
const relics=['Claw','Fang','Plume','Feather','Scale','Horn'];
const opts=xs=>xs.map(x=>typeof x==='string'?{value:x,label:x}:x).sort((a,b)=>a.label.localeCompare(b.label));
const select=(id,label,choices)=>({id,label,type:'select',options:opts(choices)});
const sequence=(id,label,choices,max=choices.length)=>({id,label,type:'sequence',options:opts(choices),max});
const multi=(id,label,choices)=>({id,label,type:'multi',options:opts(choices)});
const recs=s=>s.anchors.map((a,i)=>({...a,id:'r'+i})).sort((a,b)=>a.number-b.number||a.id.localeCompare(b.id));
const recordOpts=s=>recs(s).map(a=>({value:a.id,label:'#'+a.number+' · '+a.name}));
const rank=(s,i)=>['earliest','middle','latest'][recs(s).findIndex(a=>a.id==='r'+i)];
const source=s=>s.anchors[0].source==='draft'?'Preserved draft of '+s.anchors[0].franchise+' · '+s.anchors[0].league+' / '+s.anchors[0].season+'. Numbers are original overall picks, not roster dates.':'Three preserved National Pokédex entries. Their numbers are Pokédex numbers, not draft picks.';
const orderLabel=s=>s.anchors[0].source==='draft'?'original overall pick order':'National Pokédex number order';
const rankText=(s,i)=>'In Lamina’s fictional case file, the bond of '+['knowledge','emotion','willpower'][i]+' '+({earliest:'precedes both of the other records',middle:'follows one record and precedes the other',latest:'follows both of the other records'}[rank(s,i)])+' in '+orderLabel(s)+'.';
const linkRecordNames=['Lake survey','Memory dossier','Acuity bond','Acuity seal','Spirit account','Emotion study','Lunar bond','Verity seal','Hisuian relics','Battle study','Valor bond','Valor seal'];
const WIKI='https://bulbapedia.bulbagarden.net/wiki/';
const DEX='https://www.pokemon.com/us/pokedex/';
const canon=[
 [['Sinnoh legends', 'https://diamondpearl.pokemon.com/en-us/story/'],['Lake guardians',WIKI+'Lake_guardians']],
 [['Uxie',DEX+'uxie'],['Beheeyem',WIKI+'Beheeyem'],['Musharna',WIKI+'Musharna'],['Yamask',WIKI+'Yamask']],
 [['The Red Chain',WIKI+'Red_Chain']],
 [['Lake guardian stats and abilities',WIKI+'Lake_guardians']],
 [['Mesprit',DEX+'mesprit'],['Shedinja',WIKI+'Shedinja'],['Spiritomb',WIKI+'Spiritomb'],['Yamask',WIKI+'Yamask']],
 [['Riolu',DEX+'riolu'],['Hatenna',DEX+'hatenna'],['Sylveon',DEX+'sylveon'],['Hatterene',DEX+'hatterene']],
 [['Sinnoh lunar legends',WIKI+'The_Lunar_duo']],
 [['Sinnoh story', 'https://diamondpearl.pokemon.com/en-us/story/'],['Hisuian Zorua', 'https://press.pokemon.com/en-CA/NEW-DETAILS-REVEALED-FOR-POKEMON-BRILLIANT-DIAMOND-POKEMON-SHINING-PEA']],
 [['Red Chain',WIKI+'Red_Chain']],
 [['Lake guardians',WIKI+'Lake_guardians'],['Shedinja',WIKI+'Shedinja']],
 [['Red Chain',WIKI+'Red_Chain'],['Nincada',WIKI+'Nincada'],['Shedinja',WIKI+'Shedinja']],
 [['History of the Red Chain',WIKI+'Red_Chain'],['Lake guardians',WIKI+'Lake_guardians']],
 [['Dialga',DEX+'dialga'],['Palkia',DEX+'palkia'],['Arceus','https://legends.arceus.pokemon.com/en-us/pokemon/arceus/'],['Sinnoh myth','https://diamondpearl.pokemon.com/en-us/story/']]
];
const stories=[
 'A disputed Sinnoh survey has appeared in Lamina. Its author claims that the three lakes can be understood without their guardians. Reconstruct the original survey before accepting anyone’s account.',
 'A witness’s recollection has changed. Several Pokémon can influence memory, dreams or the feelings attached to them. Identify which account belongs to which species before blaming the wrong guardian.',
 'The Acuity account now points to one of your own Pokémon. This bond is a fictional Lamina record, independent of later trades. Recover it alongside a piece of genuine Hisuian mythology.',
 'A trainer can memorise a Pokédex entry and still misunderstand a Pokémon. The researchers compared the three guardians in battle; one account incorrectly treats them as identical.',
 'The Verity survey points beyond the lakes. Some Pokémon preserve a human past, inhabit an abandoned shell or contain many spirits. Distinguish these different stories rather than treating all Ghost types as alike.',
 'The investigators noticed that fear, anger and joy change how Pokémon relate to trainers. Separate those who read emotions from those who change them.',
 'A report from Sinnoh’s islands describes nightmares and their relief. Two lunar legends provide the missing context for the second companion in your Lamina records.',
 'A researcher has mistaken the power to recognise emotions for the right to abolish them. Compare the underlying lore with the project described in Sinnoh and decide which accounts are reliable.',
 'The name of the Red Chain appears in two different periods. Its Hisuian materials tell a story of cooperation between the guardians, not a generic spell or numbered cipher.',
 'Willpower is not a licence to overpower everything. The lake guardians’ abilities and the peculiar protection of a hollow Pokémon create a tactical problem: distinguish genuine threats from attacks that cannot do damage.',
 'The guardians have preserved one final companion in Lamina. The original bond and its Hisuian counterpart matter, not the Pokémon’s present owner or a retyped name.',
 'The same legendary object can be used to dominate or to repair. Reconstruct what happened in Hisui and compare that purpose with the ambitions of Team Galactic.',
 'The survey, memory dossier, witnesses, companions and chain now form a single case. Restore the mythological relationships and Lamina bonds without mistaking knowledge, emotion or willpower for a reason to control the other two.'
];
const clues=[
 'Cynthia followed legends older than any champion. The victors of past seasons may change, but the record of their contests remains. Find the account of a gaze that threatens to erase the past itself.',
 'The keeper of knowledge can take away memory, but other Pokémon can tamper with what a witness remembers. An eyewitness is not enough. The true record survives where completed battles are compared across seasons and the facts endure.',
 'Nothing in a present-day roster can prove an original bond. The memory dossier belongs alongside the record of choices you made over time. It bears the mark of the guardian who preserves knowledge.',
 'The research on three equal totals and unequal strengths belongs with the two accounts you have already recovered. Find where your own permanent discoveries are kept and join the Acuity bond to that collection.',
 'The resting body and the wandering spirit are not always the same thing. Look where people reveal themselves to others. Two archived views tell different stories of identity; the recovered Acuity account connects them.',
 'People who share a league do not always share a feeling. One place introduces the whole community; another holds the meetings they have yet to face. Seek two complementary observations, not one account of a mind.',
 'Two islands mirror each other in Sinnoh’s seas. Their legend is preserved in two places: among the faces of other trainers and where their league first meets. The emotion study is the evidence connecting both.',
 'The dream and the nightmare are not an excuse to discard either. The lunar account belongs beside your own recovered treasures. Attach the lunar bond to the record of the Verity guardian.',
 'Before a trainer chooses a Pokémon, it has a future still unwritten. The Hisuian relic report waits among those who have not yet been claimed. Its origin is the verified Verity record.',
 'Knowledge of a type is not enough to know how a move will behave. Go where a trainer can study what happened inside an individual battle. Find the account of floating guardians and the hollow Pokémon.',
 'The last bond was fixed by your original decisions. Find the preserved record of those choices, carrying the results of your tactical investigation instead of an altered roster.',
 'The chain is complete only when each individual contribution has been preserved. Return to the place where permanent discoveries are held. Link the final companion’s record to the comparison of the two eras.',
 'Time and space make a world possible; what gives it meaning? Bring your recovered account of the chain to the place from which a league first becomes one community.'
];
const lessons=[
 'Uxie is linked to knowledge and Acuity, Mesprit to emotion and Verity, and Azelf to willpower and Valor. The danger of Uxie’s gaze makes reliable records especially meaningful.',
 'Uxie’s memory-erasing legend differs from Beheeyem’s manipulation of memories, Musharna’s dream mist and Unovan Yamask’s memories of a former human life. Distinct Pokédex claims are not interchangeable.',
 'In Legends: Arceus, Uxie contributes a claw to the Red Chain. The Acuity companion in this quest is an original Lamina connection, not a claim about that Pokémon’s canonical lore.',
 'All three lake guardians have the same base-stat total, but Uxie is more defensive, Azelf has the highest attack and special attack of the three, and Mesprit has a more even distribution. All share Psychic typing and Levitate.',
 'Mesprit’s spirit can leave its sleeping body. Shedinja is a hollow shell associated with Nincada’s evolution; Spiritomb comprises 108 spirits; Unovan Yamask carries a former human likeness. These are different relationships between identity and body.',
 'Riolu perceives feelings as waves; Hatenna can become exhausted by strong feelings; Sylveon can calm hostility; Hatterene may react aggressively to it. Feeling and responding to emotion are distinct.',
 'Cresselia is associated with Fullmoon Island and the Lunar Feather, while Darkrai is linked with Newmoon Island and nightmares. The lunar pair is not part of the lake trio.',
 'Cyrus rejects emotions and the human spirit; the Sinnoh guardians represent the very qualities his project threatens. Hisuian Zorua’s lore associates its ghostly rebirth with resentment after hardship, not an absence of emotion.',
 'In Legends: Arceus, Uxie offers its claw, Mesprit its plume and Azelf its fang; the guardians make the Red Chain at the Shrouded Ruins. The materials come from three distinct trials.',
 'In normal battle conditions, Psychic-type lake guardians with Levitate are weak to Bug, Ghost and Dark attacks but immune to Ground. Shedinja’s Bug/Ghost typing and Wonder Guard yield a different set of vulnerabilities.',
 'Azelf’s fang represents the third Hisuian contribution. Nincada evolves into Ninjask, and under certain conditions its discarded shell becomes Shedinja. Lamina’s Valor companion is a personal fictional record, not a new fact about the species.',
 'The Red Chain in Legends: Arceus is intended to resolve the space-time crisis; when it breaks, its fragments and Origin Ore are used to construct the Origin Ball. In the Sinnoh games Cyrus instead seeks to control a deity to create his intended world.',
 'Sinnoh’s legends connect Dialga to time, Palkia to space, Giratina to the reverse world, and Arceus to creation. The lake guardians stand for the qualities of spirit. Your Covenant preserves all three rather than letting any single one dominate.'
];
const board=(rules,fields,answer,extra={})=>({rules,fields,answer,...extra});
const statProfiles=['A','B','C'];
const spiritChoices=['Mesprit','Shedinja','Spiritomb','Unovan Yamask','Giratina','Hisuian Zorua','Mimikyu'];
const feelingChoices=['Riolu','Hatenna','Sylveon','Hatterene','Mesprit','Espurr'];
const memoryChoices=['Uxie','Beheeyem','Musharna','Unovan Yamask','Mesprit','Hypno','Drowzee'];
const attackTypes=['Bug','Ghost','Dark','Ground','Fighting','Psychic','Normal','Fire','Flying','Rock','Fairy','Water','Poison'];
const chainEvents=['Guardians contribute relics','Red Chain made at Shrouded Ruins','Chain breaks at the temple','Fragments and Origin Ore are used','Origin Ball completed'];
export function spiritPuzzle(s,stage){
 const ro=recordOpts(s);
 let q;
 switch(stage){
 case 0:q=board('Use the Sinnoh game lore to complete the three lake survey entries. The final entry concerns the guardian’s memory-related power, not its battle ability.',
 [select('acuity','Lake Acuity',mons),select('verity','Lake Verity',mons),select('valor','Lake Valor',mons),select('gaze','Guardian whose gaze can erase memory',mons)],{acuity:'Uxie',verity:'Mesprit',valor:'Azelf',gaze:'Uxie'});break;
 case 1:q=board('Four descriptions come from separate Pokédex traditions. Match each to the species it actually describes. A witness could be affected by several of these powers, but they are not the same phenomenon.',
 [select('gaze','Memory loss after seeing its eyes',memoryChoices),select('rewrite','Rewrites remembered events; communicates with coloured fingers',memoryChoices),select('dream','Mist reveals forms from consumed dreams',memoryChoices),select('past','Remembers its former human existence',memoryChoices)],{gaze:'Uxie',rewrite:'Beheeyem',dream:'Musharna',past:'Unovan Yamask'});break;
 case 2:q=board(source(s)+' '+rankText(s,0)+' Match the original record, the correct guardian and its contribution in Pokémon Legends: Arceus. Your companion’s current roster is not part of this reconstruction.',
 [select('partner','Acuity companion',ro),select('guardian','Guardian of this bond',guardians),select('relic','Hisuian contribution',relics)],{partner:'r0',guardian:'Uxie',relic:'Claw'});break;
 case 3:q=board('Three anonymous base-stat profiles survived. Restore their species names, identify the common type and ability, and select the claims that are supported by these profiles. No EVs, items or altered forms are involved.',
 [...statProfiles.map(x=>select(x,'Profile '+x,guardians)),select('type','Shared type',['Psychic','Ghost','Fairy','Dragon','Dark']),select('ability','Shared ability',['Levitate','Pressure','Synchronize','Inner Focus','Magic Guard']),multi('supported','Supported conclusions',['A is fastest','B has the highest Defence and Sp. Def','C has 105 in all four non-HP non-Speed battle stats','All three have the same total','A and B have the same defensive stats'])],
 {A:'Azelf',B:'Uxie',C:'Mesprit',type:'Psychic',ability:'Levitate',supported:['A is fastest','B has the highest Defence and Sp. Def','C has 105 in all four non-HP non-Speed battle stats','All three have the same total']},
 {tables:[{headers:['Profile','HP','Atk','Def','SpA','SpD','Spe'],rows:[['A',75,125,70,125,70,115],['B',75,75,130,75,130,95],['C',80,105,105,105,105,80]]}]});break;
 case 4:q=board('Identify the Pokémon described by each account. The names must be distinct; use the original Pokémon forms specified by the accounts rather than a similar-looking species.',
 [select('wandering','Sleeps underwater while its spirit travels',spiritChoices),select('shell','Appears from a cast-off shell during another Pokémon’s evolution',spiritChoices),select('stone','Many individual spirits confined to one stone',spiritChoices),select('mask','A mask recalls a past human face',spiritChoices),select('fox','A Hisuian species reborn through resentment',spiritChoices)],
 {wandering:'Mesprit',shell:'Shedinja',stone:'Spiritomb',mask:'Unovan Yamask',fox:'Hisuian Zorua'});break;
 case 5:q=board('Complete the emotional behaviour study using canonical Pokédex accounts. Two subjects are from the same evolutionary family but react to feelings differently. Then decide which observed behaviour would best de-escalate a hostile encounter.',
 [select('waves','Sees joy and rage as waves',feelingChoices),select('exhausted','Strong feelings can cause exhaustion',feelingChoices),select('ribbons','Uses its feelers to reduce hostility',feelingChoices),select('hostility','Attacks upon sensing hostility',feelingChoices),select('deescalate','Species whose described power calms hostility',feelingChoices)],
 {waves:'Riolu',exhausted:'Hatenna',ribbons:'Sylveon',hostility:'Hatterene',deescalate:'Sylveon'});break;
 case 6:q=board(source(s)+' '+rankText(s,1)+' Restore the moon-island report from the Sinnoh games and recover your Verity companion. Use the Sinnoh locations, not Hisui’s later location names.',
 [select('full','Fullmoon Island',mons),select('new','Newmoon Island',mons),select('gift','Remedy associated with the lunar Pokémon',['Lunar Feather','Red Chain','Griseous Orb','Azure Flute','Dawn Stone']),select('partner','Verity companion',ro),select('guardian','Guardian of this bond',guardians)],
 {full:'Cresselia',new:'Darkrai',gift:'Lunar Feather',partner:'r1',guardian:'Mesprit'});break;
 case 7:q=board('Three statements in this disputed report are supported by Sinnoh or Hisuian lore. Select exactly those three. Then identify which guardian embodies the quality rejected by Cyrus.',
 [multi('true','Supported claims',['Cyrus regards human emotions as defective','Mesprit embodies emotion','Hisuian Zorua’s rebirth is linked to resentment','Darkrai is a fourth lake guardian','Cresselia is associated with Newmoon Island','Hatenna becomes stronger when surrounded by hostility']),select('guardian','Guardian whose quality Cyrus rejects',guardians)],
 {true:['Cyrus regards human emotions as defective','Mesprit embodies emotion','Hisuian Zorua’s rebirth is linked to resentment'],guardian:'Mesprit'});break;
 case 8:q=board('The preserved Hisuian report identifies a different material from each lake guardian. Reconstruct the real set and location where the combined relic was created in Pokémon Legends: Arceus. Do not use objects from other legendary encounters.',
 [select('knowledge','Uxie’s material',relics),select('emotion','Mesprit’s material',relics),select('will','Azelf’s material',relics),select('location','Place the guardians created the chain',['Shrouded Ruins','Spear Pillar','Turnback Cave','Snowpoint Temple','Moonview Arena']),select('object','Combined relic',['Red Chain','Origin Ball','Griseous Core','Lustrous Globe','Odd Keystone'])],
 {knowledge:'Claw',emotion:'Plume',will:'Fang',location:'Shrouded Ruins',object:'Red Chain'});break;
 case 9:q=board('Assume standard type effectiveness, unmodified abilities, no held items, no Terastallization, no field effects and ordinary direct-damage moves. Find the attack types that cause super-effective damage to each subject, the additional immunity of the guardians, and the fastest guardian by base Speed.',
 [multi('lake','Types that hit the Psychic lake guardians super effectively',attackTypes),select('immune','Type nullified by their shared ability',attackTypes),multi('shell','Types that deal super-effective direct damage to Bug/Ghost Shedinja through Wonder Guard',attackTypes),select('fastest','Fastest lake guardian by base Speed',guardians)],
 {lake:['Bug','Ghost','Dark'],immune:'Ground',shell:['Fire','Flying','Rock','Ghost','Dark'],fastest:'Azelf'});break;
 case 10:q=board(source(s)+' '+rankText(s,2)+' Reconstruct your final companion’s record and the true Valor contribution, then identify why the hollow Pokémon from the battle study was an unusual subject.',
 [select('partner','Valor companion',ro),select('guardian','Guardian of this bond',guardians),select('relic','Hisuian contribution',relics),select('ability','Ability of Shedinja',['Wonder Guard','Levitate','Sturdy','Disguise','Pressure']),select('origin','Pokémon whose evolution can produce Shedinja',['Nincada','Wurmple','Paras','Caterpie','Dwebble','Silcoon']),select('evolution','Other Pokémon produced by that evolution',['Ninjask','Scizor','Beautifly','Dustox','Heracross','Crustle'])],
 {partner:'r2',guardian:'Azelf',relic:'Fang',ability:'Wonder Guard',origin:'Nincada',evolution:'Ninjask'});break;
 case 11:q=board('Place these five events in their historical order in Pokémon Legends: Arceus. Then compare the purpose of that Red Chain with the purpose of Cyrus’s Red Chain in the Sinnoh games. The question concerns each story’s motive, not the exact same outcome.',
 [sequence('history','Hisui timeline',chainEvents),select('hisui','Intended purpose in Hisui',['Stop the space-time crisis','Remove human emotions','Create an army of Ghost Pokémon','Catch all three guardians']),select('sinnoh','Cyrus’s intended use',['Control a creation deity','Return memories to humanity','Calm Darkrai’s nightmares','Reunite the two clans'])],
 {history:chainEvents,hisui:'Stop the space-time crisis',sinnoh:'Control a creation deity'});break;
 case 12:{
 const creator=['Arceus','Dialga','Palkia','Giratina','Regigigas','Uxie','Cresselia'];
 q=board('Reconstruct the Sinnoh myth and the three original Lamina bonds. The mythological roles refer to established Pokémon lore; the companion connections refer only to the recovered personal casebook. Finally, decide which interpretation is consistent with the guardians’ three gifts.',
 [select('creation','Creator associated with shaping the world',creator),select('time','Deity associated with time',creator),select('space','Deity associated with space',creator),select('reverse','Pokémon associated with the world on the reverse side',creator),select('knowledge','Your Acuity companion',ro),select('emotion','Your Verity companion',ro),select('willpower','Your Valor companion',ro),select('meaning','Covenant conclusion',['Preserve knowledge, emotion and willpower together','Remove emotion to make knowledge perfect','Use willpower to dominate other minds','Replace all three gifts with one deity’s power'])],
 {creation:'Arceus',time:'Dialga',space:'Palkia',reverse:'Giratina',knowledge:'r0',emotion:'r1',willpower:'r2',meaning:'Preserve knowledge, emotion and willpower together'});break;
 }
 default:throw new RangeError('Invalid Covenant stage');
 }
 return {...q,kind:'board',title:titles[stage],story:stories[stage],lesson:lessons[stage],place:places[stage],locationHint:clues[stage],stage};
}
export function validAnswer(s,stage,answer){
 if(!answer||typeof answer!=='object'||Array.isArray(answer))return false;
 const q=spiritPuzzle(s,stage);
 if(Object.keys(answer).length!==q.fields.length||q.fields.some(f=>!Object.hasOwn(answer,f.id)))return false;
 for(const f of q.fields){const a=answer[f.id],b=q.answer[f.id];
  if(f.type==='multi'){if(!Array.isArray(a)||a.length!==b.length||new Set(a).size!==a.length||!a.every(x=>b.includes(x)))return false;}
  else if(f.type==='sequence'){if(!Array.isArray(a)||a.length!==b.length||!a.every((x,i)=>x===b[i]))return false;}
  else if(a!==b)return false;
 }
 return true;
}
export const SPIRIT_PLACES=Object.freeze(['home','history','stats-records','stats-battles','career','museum','social','fixtures','free-agency','rosters','team','stats']);
function earnedText(s,i){
 let t=lessons[i];
 if([2,6,10].includes(i))t+=' Recovered companion: '+s.anchors[[2,6,10].indexOf(i)].name+'.';
 return t;
}
export function casebook(s,stage){
 return [{id:'opening',title:'Disputed Sinnoh survey',text:'A tradition concerning a guardian whose gaze takes memory; preserved alongside completed generations of the league.'},...Array.from({length:Math.min(stage,12)},(_,i)=>({id:'case-'+i,title:linkRecordNames[i],text:earnedText(s,i),sources:canon[i].map(([label,url])=>({label,url}))}))];
}
// Every location receives plausible records from the current era of the story.
// Only a correct record AND already-recovered evidence unlock the investigation.
// No route or correct flag is projected; separate views may need separate links.
const targets=(s,i)=>{
 switch(i){
 case 0:return [['history','A disputed Sinnoh survey','Acuity cavern · #480','opening']];
 case 1:return [['stats-records','Comparative memory research','Acuity · conflicting eyewitness recollection','case-0']];
 case 2:return [['career','Original companion register','Acuity · preserved original choices','case-1']];
 case 3:return [['museum','Comparative guardian records','Knowledge · original companion verified','case-2']];
 case 4:return [['social','Soul report: first perspective','Acuity research · lake spirit apart from the body','case-3'],['social','Soul report: second perspective','Acuity research · an abandoned shell','case-3']];
 case 5:return [['home','League observations','Verity · distant emotional waves','case-4'],['fixtures','Meeting observations','Verity · hostility and calming','case-4']];
 case 6:return [['social','Western Sinnoh report','Emotion study · crescent moon','case-5'],['home','Island counterpart report','Emotion study · moonless night','case-5']];
 case 7:return [['museum','The rejected account','Verity · lunar feather and nightmare','case-6']];
 case 8:return [['free-agency','Relics of an earlier Sinnoh','Verity · the three voluntary offerings','case-7']];
 case 9:return [['stats-battles','Tactical study: the hollow shell','Hisuian research · floating guardians and empty shell','case-8']];
 case 10:return [['career','Original Valor register','Battle study · Willpower · Levitate','case-9']];
 case 11:return [['museum','Two accounts of the Red Chain','Valor · final companion verified','case-10']];
 case 12:return [['home','Foundations of the Covenant','Time, space and spirit · chain preserved','case-11']];
 default:return [];
 }
};
const decoys=[
 [['Canalave myth','Fullmoon Island · #488'],['Southern lake report','Valor cavern · #482'],['Reverse world manuscript','Turnback Cave · #487']],
 [['Research notes','Dream imagery only'],['Missing roster','Present-day list'],['Island record','Newmoon · nightmare report']],
 [['Current team record','Current roster only'],['Lunar prospectus','Cresselia · Fullmoon'],['Battle notes','Azelf · Victory tally']],
 [['False survey','One companion only'],['Stat report','Acuity · present roster'],['Moon record','Verity · dream study']],
 [['Shell account','No prior Acuity research'],['False guardian portrait','Acuity research · deity of time'],['Missing identity','Verity · unnamed spirit']],
 [['Incomplete survey','Verity · one unnamed witness'],['Acuity hearing','Memory loss only'],['Match observation','Valor · simple score tally']],
 [['Mystery island','Moonless night · unverified emotion record'],['Cave report','Valor lake · no island'],['Unsigned study','Crescent moon · guardian of time']],
 [['Nightmare record','Newmoon only'],['Crystal report','Acuity · original choice'],['Unrelated relics','Valor · Fang']],
 [['False chain report','Two forced offerings'],['Modern roster','Verity · present roster'],['Wrong era','Galactic · one artificial chain']],
 [['Battle study','Ground-only damage report'],['Type-only report','No ability data'],['Record fragment','Hisuian research · no battle record']],
 [['Current team','Valor · latest roster'],['Inaccurate battle account','Lake trio · Pressure'],['Seal record','Acuity · first companion']],
 [['Incomplete chain','Valor · missing companion'],['Galactic claim','Chain at Shrouded Ruins'],['Lake report','Acuity · knowledge only']],
 [['Incomplete creation survey','Time and space only'],['Contested account','Willpower alone'],['Recollection','One lake · one companion']]
];
function catalogue(s,stage){
 const links=targets(s,stage),byPlace={};
 for(const place of SPIRIT_PLACES){
  const d=decoys[stage],notes=[...d,['Unattributed testimony','No verified account of the guardian']],shift=SPIRIT_PLACES.indexOf(place)%4;
  const records=Array.from({length:4},(_,i)=>({id:place+'-'+stage+'-'+i,title:notes[(i+shift)%4][0],mark:notes[(i+shift)%4][1]}));
  for(const [idx,t] of links.entries()){if(t[0]!==place)continue;const pos=(s.offset+stage+idx)%4;records[pos]={id:place+'-'+stage+'-'+pos,title:t[1],mark:t[2],target:idx,proof:t[3]};}
  byPlace[place]=records;
 }
 return byPlace;
}
export function linkTargets(s,stage){
 return Object.entries(catalogue(s,stage)).flatMap(([place,rs])=>rs.filter(r=>Object.hasOwn(r,'target')).map(r=>({place,record:r.id,proof:r.proof,part:r.target})));
}
export function archiveState(s,stage){
 if(stage>=13||s.storyVersion===SPIRIT_STORY_VERSION&&s.foundStage===stage)return null;
 return {stage,records:Object.fromEntries(Object.entries(catalogue(s,stage)).map(([p,rs])=>[p,rs.map(({id,title,mark})=>({id,title,mark}))])),proofs:casebook(s,stage).map(({id,title})=>({id,title})),casebook:casebook(s,stage)};
}
export function linkRecord(s,stage,p){
 const target=linkTargets(s,stage).find(x=>x.place===p.place&&x.record===p.record&&x.proof===p.proof);if(!target)return null;
 const parts=s.storyVersion===SPIRIT_STORY_VERSION&&s.linkStage===stage&&Array.isArray(s.linkParts)?s.linkParts.filter(x=>Number.isInteger(x)&&x>=0&&x<targets(s,stage).length):[];
 const next={...s,storyVersion:SPIRIT_STORY_VERSION,linkStage:stage,linkParts:[...new Set([...parts,target.part])]};
 delete next.foundStage;if(next.linkParts.length===targets(s,stage).length)next.foundStage=stage;
 return next;
}
export function publicBoard(q){
 return {title:q.title,story:q.story,kind:q.kind,rules:q.rules,fields:q.fields,...(q.lines?{lines:q.lines}:{}),...(q.tables?{tables:q.tables}:{}),...(q.ledger?{ledger:true}:{}),...(q.switchBoard?{switchBoard:true}:{})};
}
