// Unwritten Covenant. All answer keys, instance construction and validation
// remain in the Worker; only current evidence and board definitions are projected.
const titles=['The Palimpsest','The Blind Impression','The Companions Without Names','The Seal of Acuity','The Other Shore','The Four Seats','The Letter Seen Twice','The Seal of Verity','The Unchosen Passage','The Five Signals','The Three Deliveries','The Seal of Valor','The Unwritten Ledger'];
const places=['history','stats-records','career','museum','social','home','social','museum','free-agency','stats-battles','career','museum','home'];
const symbols=['Circle ○','Triangle △','Square □','Diamond ◇','Star ★'];
const opts=xs=>xs.map(x=>typeof x==='string'?{value:x,label:x}:x);
const select=(id,label,choices)=>({id,label,type:'select',options:opts(choices)});
const sequence=(id,label,choices,max=choices.length)=>({id,label,type:'sequence',options:opts(choices),max});
const multi=(id,label,choices)=>({id,label,type:'multi',options:opts(choices)});
const grid=(id,label,rows,cols)=>({id,label,type:'grid',rows,cols});
const recs=s=>s.anchors.map((a,i)=>({...a,id:'r'+i})).sort((a,b)=>a.number-b.number||a.id.localeCompare(b.id));
const source=s=>s.anchors[0].source==='draft'?'Frozen published draft: '+s.anchors[0].league+' / '+s.anchors[0].season+' / '+s.anchors[0].franchise+'.':'Preserved catalogue entries (not draft picks).';
const recordOpts=s=>recs(s).map(a=>({value:a.id,label:'#'+a.number+' · '+a.name}));
const materials=['Bronze','Silk','Stone'],signs=['Needle','Quill','Lantern'];
const receipt=s=>materials[recs(s).findIndex(a=>a.id==='r0')];
const ink='0010001110110110101000100';
const stamp=['Coin','Lamp','Quill','Seal','Door'];
const docket=['Coin','Lamp','Quill','Seal','Door'];
const restorations=['Dawn','Dusk','Ember','Frost','Rain','Stone','Tide','Vale'];
function restorationRows(s){
 const other=materials.find(x=>x!==receipt(s));
 return Array.from({length:8},(_,i)=>{const n=(i+(s.offset||1))%8;return {id:restorations[i],first:n&1?'Door':'Coin',row:n&2?'11011'.replace('011','101'):'11011',material:n&4?other:receipt(s),correct:n===0};});
}
const restoration=s=>restorationRows(s).find(r=>r.correct).id;
const stripSets=[[0,1,2,3,4],[0,3,2,1,4],[4,1,2,3,0]];
function strips(s){let decoy=1;return recs(s).map(a=>({...a,strip:stripSets[a.id==='r1'?0:decoy++].map(x=>symbols[(x+(s.offset||1))%5])}));}
const actualStrip=s=>strips(s).find(r=>r.id==='r1').strip;
const wrongStrip=s=>strips(s).find(r=>r.id!=='r1').strip;
const stripText=strip=>strip.join(' / ');
const plateNames=['Ink','Glass','Key',null,'Bell','Mirror','Reed',null,'Gate','Thread','Lantern',null];
const annotations=[
 'Ink: I sit immediately above Bell. The first copy bore no amendment.',
 'Glass: I share a column with Gate. The unaltered impression survived beneath the copy.',
 'Key: Thread stands before Glass in the same witness’s row. The original key was entered without a replacement.',
 'Three knowledge records retained.',
 'Bell: I belong to the same witness as Mirror, but earlier. I heard a warning; I did not see its cause.',
 'Mirror: I stand immediately above Lantern. I watched the same case from the other side.',
 'Reed: I am immediately after Mirror in that witness’s row. My return letter was never replaced.',
 'Two independent letters retained.',
 'Gate: I immediately follow Lantern in its witness row. The door opened only after the case arrived intact.',
 'Thread: My column is Lantern’s column. The mechanism could impose one impression, but was not necessary for passage.',
 'Lantern: Key immediately precedes me in the same witness’s row. The third parcel preserved the other two.',
 'Three sealed deliveries retained.'
];
const lessons=[
 'The apparently authoritative report was the counterfeit. Uxie’s gift of intelligence is not certainty: it is the ability to reconstruct what memory loses.',
 'An impression survived beneath the altered copy. Evidence can survive even when no witness remembers the original.',
 'The first companion is bound by a preserved promise, not its current roster.',
 'The archivist’s correction was never supported by the original ledger. Whose perspective was omitted?',
 'Two impressions were made of the same case. Mesprit’s myths distinguish a resting body from its travelling spirit: one perspective is not the whole.',
 'The witnesses saw the same case from different seats. Neither had access to the whole event.',
 'Two letters refer to the same companion. Neither face alone establishes the identity.',
 'Both accounts were authentic. The archivist treated difference as a fault.',
 'The witnesses protected the passage by choosing a route that preserved the case. Azelf’s gift is resolve, not repetition.',
 'The old mechanism imposed a single impression. The witnesses could coordinate without it.',
 'The third parcel was sent by choice, with the safety of the other two in mind.',
 'The records were separated deliberately so their original accounts could survive.',
 'You restored three accounts without silencing one. Knowledge recovered what was lost. Emotion gave the record its voices. Will carried it safely beyond the reach of its maker. The covenant is whole.'
];
const routeNodes=['Start','Arch','Ferry','Gallery','Well','Vault','Bridge','Exit'];
const levers=['Oak','Reed','Stone','Glass','Iron'];
const actions=['Lift lamp','Read latch','Enter code','Set lamp down','Wrap case','Fasten cord','Deliver case','Force latch','Open case'];
const witnesses=['Scribe','Listener','Keeper','Courier'];
const restoreGrid=['Ink','Thread','Glass','Bell','Mirror','Reed','Key','Lantern','Gate'];
const coord=Array.from({length:16},(_,i)=>'Row '+(Math.floor(i/4)+1)+' column '+(i%4+1));
const clue=s=>CLUES[s];
const board=(rules,fields,answer,extra={})=>({rules,fields,answer,...extra});
export function spiritPuzzle(s,stage){
 let q;
 const ro=recordOpts(s),r=recs(s);
 switch(stage){
 case 0:q=board('The first mark is ordinary (Coin, Lamp or Quill). Exactly one of six strips is counterfeit. Arrange all five stamps and identify the counterfeit.',[
 sequence('stamps','Register order',stamp),select('counterfeit','Counterfeit strip',['A','B','C','D','E','F'])],{stamps:docket,counterfeit:'F'},{lines:['A · Coin was recorded earlier than Lamp.','B · Door immediately followed Seal.','C · Quill immediately followed Lamp.','D · Exactly one stamp separated Coin and Quill.','E · Seal came after Quill.','F · Door came earlier than Lamp.']});break;
 case 1:q=board('Fill the 5 × 5 impression. The numbers are lengths of continuous filled runs, separated by at least one blank cell. Reconstruct the original, not an approximation.',[grid('impression','Ink impression',[['1'],['3'],['2','2'],['1','1'],['1']],[['1'],['3'],['2','1'],['3'],['1']])],{impression:ink});break;
 case 2:q=board(source(s)+' Each of the three records carried one witness sign and one receipt material without repetition. Earlier means smaller recorded number. The Scribe’s inventory note names '+receipt(s)+'. Reconstruct all assignments and select the Scribe’s companion.',[...r.flatMap(a=>[select(a.id+'sign','#'+a.number+' · '+a.name+' — Sign',signs),select(a.id+'material','#'+a.number+' · '+a.name+' — Material',materials)]),select('partner','Scribe’s companion',ro)],{...Object.fromEntries(r.flatMap((a,i)=>[[a.id+'sign',signs[i]],[a.id+'material',materials[i]]])),partner:'r0'},{lines:['Bronze predates Stone.','Silk is not the earliest receipt.','Quill’s receipt is not Stone.','Needle predates Quill.','Lantern immediately follows Silk in this set.']});break;
 case 3:q=board('Eight restorations were proposed. Compare the genuine first stamp, the third row of the recovered impression and the Scribe’s receipt material. Attach the supporting records and select the restoration that survives all three.',[select('restoration','Restoration',restorations),multi('evidence','Supporting recovered plates',['Ink','Glass','Key','Bell','Gate'])],{restoration:restoration(s),evidence:['Ink','Glass','Key']},{tables:[{headers:['Restoration','First stamp','Third row (1 = filled)','Receipt'],rows:restorationRows(s).map(x=>[x.id,x.first,x.row,x.material])}]});break;
 case 4:q=board('Align Reed (R), Post (P) and Stone (S) on the two rubbings. Find the only witness mark that coincides in both position and symbol. Identify the transformation of the opposite face and the original coordinates on both rubbings.',[select('orientation','Opposite face transformation',['No change','Rotate 90°','Rotate 180°','Rotate 270°','Flip left/right','Flip top/bottom','Reflect main diagonal','Reflect other diagonal']),select('front','Witness cell on original face',coord),select('back','Witness cell on opposite face',coord)],{orientation:'Flip left/right',front:coord[4],back:coord[7]},{tables:[{caption:'Original face',headers:['','1','2','3','4'],rows:[['1','R','·','·','P'],['2','○','○','◇','·'],['3','·','□','·','·'],['4','·','S','·','△']]},{caption:'Opposite face',headers:['','1','2','3','4'],rows:[['1','P','·','·','R'],['2','·','□','·','○'],['3','○','·','◇','·'],['4','★','·','S','·']]}]});break;
 case 5:q=board('Each witness faces inward. The physical seat register places the Scribe beneath the north bell. Reconstruct the seats and determine who held the case.',[...['North','East','South','West'].map(x=>select(x,x+' seat',witnesses)),select('holder','Case holder',witnesses)],{North:'Scribe',East:'Listener',South:'Keeper',West:'Courier',holder:'Listener'},{lines:['Scribe: The case was held at the seat to my left.','Keeper: I sat opposite the Scribe; the case was at the seat to my right.','Courier: The Keeper was immediately to my right.','Listener: I did not sit opposite the Keeper.']});break;
 case 6:{const t=actualStrip(s);q=board(source(s)+' The top notch stays uppermost. The back rubbing was taken from the reverse face. Reconstruct all five positions and select the matching record.',[sequence('strip','Complete strip',symbols),select('partner','Companion',ro)],{strip:t,partner:'r1'},{lines:['Front: '+stripText([t[0],'·',t[2],'·',t[4]]),'Back: '+stripText(['·',t[3],'·',t[1],'·'])],tables:[{headers:['Frozen record','Strip'],rows:strips(s).map(a=>['#'+a.number+' · '+a.name,stripText(a.strip)])}]});break;}
 case 7:q=board('Reconstruct two whole three-strip letters. Joins alone do not settle the identity of the verified correspondent. Consult the other-shore impression, the seat and the companion strip. Set aside two incompatible fragments.',[sequence('verified','Verified letter',['A','B','C','D','E','F','G','H'],3),sequence('other','Independent letter',['A','B','C','D','E','F','G','H'],3),multi('discard','Set aside',['A','B','C','D','E','F','G','H'])],{verified:['A','C','E'],other:['B','D','F'],discard:['G','H']},{tables:[{headers:['Strip','Join','Text'],rows:[['A','Start → reed','My rubbing carries the circle.'],['B','Start → reed','My rubbing carries the square.'],['C','reed → knot','I occupied the seat to the Scribe’s left.'],['D','reed → knot','I occupied the seat to the Scribe’s right.'],['E','knot → end','My letter bears '+stripText(actualStrip(s))],['F','knot → end','My letter bears '+stripText(wrongStrip(s))],['G','reed → flame','Margin from another correspondence.'],['H','wave → end','End of an unrelated page.']]}]});break;
 case 8:q=board('Start empty. Follow only the directed arrows, without repeating locations. Reach Exit with the rubbing, key and thread. Every location has the effects and requirements listed.',[sequence('route','Transit route',routeNodes)],{route:['Start','Ferry','Gallery','Well','Vault','Bridge','Exit']},{tables:[{headers:['Place','Rule','Arrows to'],rows:[['Start','Empty','Arch / Ferry'],['Arch','Acquire thread','Well / Gallery'],['Ferry','Acquire lit lamp','Well / Gallery'],['Gallery','Requires lit lamp; obtain rubbing','Well / Bridge'],['Well','Obtain key; extinguish lamp','Gallery / Vault'],['Vault','Requires key; obtain thread','Bridge'],['Bridge','Requires thread, rubbing and key','Exit'],['Exit','Finish','—']]}]});break;
 case 9:q=board('Channels A–E start unlit. Each chosen lever flips its marked channels. Each lever may be used once or not at all. Restore the preserved pattern 0 1 0 1 1 (1 = lit). Commit the whole set.',[multi('levers','Levers',levers)],{levers:['Oak','Stone','Iron']},{tables:[{headers:['Lever','A','B','C','D','E'],rows:[['Oak',1,1,0,0,1],['Reed',0,0,1,1,1],['Stone',0,0,1,1,0],['Glass',0,1,1,1,0],['Iron',1,0,1,0,0]]}],switchBoard:true});break;
 case 10:{const sleeves=r.map(a=>({...a,sleeve:a.id==='r2'?'Stamped':a.id==='r0'?'Fragile':'Water'}));const route=['Arch road','Ferry road','Lantern road'];q=board(source(s)+' Each sleeve must go by a distinct route. Assign all three deliveries. Identify the record delivered by Lantern road.',[...sleeves.map(a=>select(a.id,'#'+a.number+' · '+a.name+' — '+a.sleeve,route)),select('partner','Lantern road companion',ro)],{r0:'Arch road',r1:'Ferry road',r2:'Lantern road',partner:'r2'},{lines:['Fragile requires dry road.','Stamped requires Well stamp.','Water requires rain and no bell.'],tables:[{headers:['Route','Weather','Well stamp','Bell'],rows:[['Arch road','Dry','No','Yes'],['Ferry road','Rain','Yes','No'],['Lantern road','Dry','Yes','No']]}]});break;}
 case 11:q=board('Initial state: lamp off, hands free, code unread, original case unwrapped and unopened, cord unattached, gate closed. Deliver the unopened case wrapped and fastened, gate open and undamaged, lamp off. Each action may occur at most once. All equivalent valid operation sequences are accepted.',[sequence('operations','Operation plan',actions)],{operations:['Lift lamp','Read latch','Enter code','Set lamp down','Wrap case','Fasten cord','Deliver case']},{tables:[{headers:['Action','Requirement / effect'],rows:[['Lift lamp','Hands free; lamp on and hands occupied'],['Read latch','Lamp on; acquire code'],['Enter code','Code recorded; open gate'],['Set lamp down','Lamp on; lamp off and hands free'],['Wrap case','Hands free, case unopened; sleeve on'],['Fasten cord','Sleeve on, hands free; cord attached'],['Deliver case','Hands free, sleeved, cord attached, gate open, case unopened; deliver'],['Force latch','Opens gate but damages latch'],['Open case','Hands free; breaks original seal']]}]});break;
 case 12:q=board('Restore the nine recovered plates. Rows are the witnesses: Scribe, Listener, Keeper. Columns are the phases: Before, Silence, Return. Each plate fits once. Re-read the inscriptions already preserved in your casebook; commit the entire ledger.',[...witnesses.slice(0,3).flatMap((w,i)=>['Before','Silence','Return'].map((phase,j)=>select('cell'+(i*3+j),w+' · '+phase,restoreGrid.slice().sort())))],Object.fromEntries(restoreGrid.map((v,i)=>['cell'+i,v])),{ledger:true});break;
 default:throw Error('Invalid stage');
 }
 return {...q,kind:'board',title:titles[stage],story:STORIES[stage],lesson:lessons[stage],place:places[stage],locationHint:clue(stage),stage};
}
export function validAnswer(s,stage,answer){
 if(!answer||typeof answer!=='object'||Array.isArray(answer))return false;
 const q=spiritPuzzle(s,stage);
 if(Object.keys(answer).length!==q.fields.length||q.fields.some(f=>!Object.hasOwn(answer,f.id)))return false;
 if(stage===11){
  const a=answer.operations;if(!Array.isArray(a)||a.length!==7||new Set(a).size!==7)return false;
  let lamp=false,read=false,gate=false,wrap=false,cord=false,delivered=false;
  for(const x of a){if(delivered)return false;
   if(x==='Lift lamp'&&!lamp)lamp=true;
   else if(x==='Read latch'&&lamp)read=true;
   else if(x==='Enter code'&&read)gate=true;
   else if(x==='Set lamp down'&&lamp)lamp=false;
   else if(x==='Wrap case'&&!lamp)wrap=true;
   else if(x==='Fasten cord'&&wrap&&!lamp)cord=true;
   else if(x==='Deliver case'&&!lamp&&wrap&&cord&&gate)delivered=true;
   else return false;
  }
  return delivered&&!lamp&&gate&&wrap&&cord;
 }
 for(const f of q.fields){
  const a=answer[f.id],b=q.answer[f.id];
  if(f.type==='multi'){if(!Array.isArray(a)||a.length!==b.length||new Set(a).size!==a.length||!a.every(x=>b.includes(x)))return false;}
  else if(f.type==='sequence'){if(!Array.isArray(a)||a.length!==b.length||!a.every((x,i)=>x===b[i]))return false;}
  else if(a!==b)return false;
 }
 return true;
}
export const SPIRIT_PLACES=Object.freeze(['home','history','stats-records','stats-battles','career','museum','social','fixtures','free-agency','rosters','team','stats']);
const receiptEvidence=(s,stage)=>{
 const id='case-'+stage;let text=annotations[stage]||'';
 const q=spiritPuzzle(s,stage);
 if(stage===0)text+=' Docket: '+docket.join(' → ')+'; counterfeit F.';
 if(stage===1)text+=' Impression rows: '+ink.match(/.{5}/g).join(' / ')+'.';
 if(stage===2)text+=' Receipt: '+receipt(s)+' · '+s.anchors[0].name+'.';
 if(stage===3)text+=' Restoration accession: '+restoration(s)+'.';
 if(stage===4)text+=' Circle: original row 2 column 1, opposed row 2 column 4.';
 if(stage===5)text+=' North Scribe, East Listener, South Keeper, West Courier. Case: Listener.';
 if(stage===6)text+=' Strip: '+stripText(actualStrip(s))+' · '+s.anchors[1].name+'.';
 if(stage===7)text+=' Verified letter: A-C-E (Listener), independent B-D-F. Joins reed/knot.';
 if(stage===8)text+=' Passage: '+q.answer.route.join(' → ')+'.';
 if(stage===9)text+=' Contact pattern 01011.';
 if(stage===10)text+=' Lantern delivery: '+s.anchors[2].name+'.';
 if(stage===11)text+=' Case reached the gate intact.';
 return {id,title:plateNames[stage]||titles[stage],text};
};
export function casebook(s,stage){
 return [{id:'opening',title:'Torn binding',text:'Left edge: Coin. Right edge: Door. Two boundary impressions.'},...Array.from({length:Math.min(stage,12)},(_,i)=>receiptEvidence(s,i))];
}
// A record-link requires the current object and the matching already-earned case proof.
// Decoys use the same neutral presentation; all route catalogs are returned together,
// without correct flags, target place, or future clues. Dual scenes require both links.
const targets=(s,i)=>{
 switch(i){
 case 0:return [['history','Closing register','Two boundaries · Coin—Door','opening']];
 case 1:return [['stats-records','Blind impression','Two count folios · Coin—Door','case-0']];
 case 2:return [['career','Frozen receipt portfolio','Complete impression · '+ink.match(/.{5}/g).join('/'),'case-1']];
 case 3:return [['museum','Restoration desk','Ink · Glass · Key','case-2']];
 case 4:return [['social','Owned display face','Two faces · '+restoration(s),'case-3'],['social','Shared archive reverse','Two faces · '+restoration(s),'case-3']];
 case 5:return [['home','Community meeting','Circle · r2 c1','case-4'],['fixtures','Seat register','Circle · r2 c1','case-4']];
 case 6:return [['social','Witness drawer','Listener · front','case-5'],['home','Return receipt','Listener · reverse','case-5']];
 case 7:return [['museum','Witness drawer','Bell · Mirror · Reed','case-6']];
 case 8:return [['free-agency','Transit case','Reed · knot · Listener','case-7']];
 case 9:return [['stats-battles','Five-aperture plate','Gallery before Well · Bridge','case-8']];
 case 10:return [['career','Dispatch register','Frozen source · 01011','case-9']];
 case 11:return [['museum','Passage desk','Gate · Thread · Lantern','case-10']];
 case 12:return [['home','Foundation register','Two axes · three seal openings','case-11']];
 default:return [];
 }
};
const neutralTitles={
 home:['Community meeting','Return receipt','Foundation register','Independent account'],history:['Opening register','Closing register','Match receipt','Closing copy'],
 'stats-records':['Count folio','Blind impression','Chronology sheet','Longitudinal copy'],'stats-battles':['Five-aperture plate','Turn receipt','Witness exchange','Control rubbing'],
 career:['Frozen receipt portfolio','Roster copy','Dispatch register','Incomplete portfolio'],museum:['Restoration desk','Witness drawer','Passage desk','Independent account'],
 social:['Owned display face','Shared archive reverse','Witness drawer','Display receipt'],fixtures:['Seat register','Appointment copy','Witness schedule','Seat copy'],
 'free-agency':['Transit case','Unclaimed parcel','Transfer copy','Dispatch receipt'],rosters:['Franchise inventory','Roster copy','Transfer receipt','Team register'],team:['Team account','Personal record','Roster receipt','Register'],stats:['Count folio','Summary record','Score impression','Chronology sheet']
};
const decoys=(s,i)=>[
 ['Two boundaries · Coin—Seal','Single boundary · Coin—Door','Two boundaries · Lamp—Door'],
 ['Two count folios · Coin—Seal','Chronology only · Coin—Door','Two count folios · Lamp—Door'],
 ['Partial impression · 00100/01110/11101/01010/00100','Current roster index','Partial impression · 00100/01110/11011/00101/00100'],
 ['Ink · Glass · Bell','Key · Glass · Reed','Ink · Thread · Glass'],
 ['Single face · '+restoration(s),'Two faces · '+restorations.find(x=>x!==restoration(s)),'Empty display case'],
 ['Circle · r2 c2','Square · r2 c1','Circle · r3 c1'],
 ['Courier · front','Keeper · reverse','Scribe · intact'],
 ['Bell · Mirror · Gate','Bell · Thread · Reed','Mirror · Reed · Ink'],
 ['Reed · knot · Courier','Reed only · Listener','Knot only · Listener'],
 ['Well before Gallery · Bridge','Gallery before Well · Vault','Score receipt'],
 ['Frozen source · 01010','Current roster · 01011','Incomplete portfolio · 01011'],
 ['Gate · Thread · Reed','Ink · Thread · Lantern','Gate · Glass · Lantern'],
 ['One witness · single axis','Two-column tally','Two axes · one seal opening']
][i];
function catalogue(s,stage){
 const links=targets(s,stage);const byPlace={};
 for(const place of SPIRIT_PLACES){
  const names=neutralTitles[place],marks=decoys(s,stage),records=names.map((title,i)=>({id:place+'-'+stage+'-'+i,title,mark:marks[i%3]}));
  for(const [idx,t] of links.entries()){
   if(t[0]!==place)continue;
   const pos=(s.offset+stage+idx)%4;
   records[pos]={id:place+'-'+stage+'-'+pos,title:t[1],mark:t[2],target:idx,proof:t[3]};
  }
  byPlace[place]=records;
 }
 return byPlace;
}
export function linkTargets(s,stage){
 const cat=catalogue(s,stage);return Object.entries(cat).flatMap(([place,rs])=>rs.filter(r=>Object.hasOwn(r,'target')).map(r=>({place,record:r.id,proof:r.proof,part:r.target})));
}
export function archiveState(s,stage){
 if(stage>=13)return null;
 const found=s.storyVersion===3&&s.foundStage===stage;
 if(found)return null;
 return {stage,records:Object.fromEntries(Object.entries(catalogue(s,stage)).map(([p,rs])=>[p,rs.map(({id,title,mark})=>({id,title,mark}))])),proofs:casebook(s,stage).map(({id,title})=>({id,title})),casebook:casebook(s,stage)};
}
export function linkRecord(s,stage,p){
 const target=linkTargets(s,stage).find(x=>x.place===p.place&&x.record===p.record&&x.proof===p.proof);
 if(!target)return null;
 const parts=s.storyVersion===3&&s.linkStage===stage&&Array.isArray(s.linkParts)?s.linkParts.filter(x=>Number.isInteger(x)&&x>=0&&x<targets(s,stage).length):[];
 const next={...s,storyVersion:3,linkStage:stage,linkParts:[...new Set([...parts,target.part])]};
 delete next.foundStage;if(next.linkParts.length===targets(s,stage).length)next.foundStage=stage;
 return next;
}
export function publicBoard(q){
 return {title:q.title,story:q.story,kind:q.kind,rules:q.rules,fields:q.fields,...(q.lines?{lines:q.lines}:{}),...(q.tables?{tables:q.tables}:{}),...(q.ledger?{ledger:true}:{}),...(q.switchBoard?{switchBoard:true}:{})};
}

const CLUES=["If looking upon the first guardian can erase a memory, a living recollection is a poor anchor. The first lie outlived the book that bore it. No victor signed the page; its lower edge marks where another book begins. One torn binding was stamped Coin at the left edge and Door at the right. Recover the matching fragment, where an ending belongs to more than a duel.", "The first and the last genuine stamps survived on the binding, even after the counterfeit was copied. One clerk counted continuous marks along a line; another counted the same impressions across it. Their copy is blind, yet both measures refer to one impression. Find the binding that carries both.", "A later exchange changes where a companion lives, not the promise that once bound it to you. The scribe hid the three receipts beneath the impression you have restored. Find that complete watermark, not its imitation, on the record of your own choices.", "The register is older than the copy, the impression older than either explanation. The three objects now rest together, but a replacement could satisfy one account and disagree with the others. Restore one version that survives all three.", "Verity's guardian rests in one place while its spirit travels beyond it. Two faces may belong to the same case. One is kept where others can look upon your likeness, the other is filed among things displayed to witnesses. The accession receipt from Acuity identifies the pair; the reeds share an original notch.", "A warning travelled before its cause was understood. Both an unresolved appointment and a completed one can be remembered at the same gathering. Find the table bearing the confirmed witness impression, then its matching seat register in the book of appointments; neither copy is enough.", "The case holder left two letters, addressed from opposite shores but endorsed from a single seat. One was displayed beside the holder's likeness; the other returned to the gathering. Follow the endorsement established by the four witnesses. The companion belongs to neither face alone.", "Two letters were cut along the same fold, and the archivist retained only one of them. An impression and a seat and a companion now identify the missing correspondent. Stitch the letters without joining a record to the wrong voice.", "Sinnoh remembers a chain used to bind great powers, and a chain used to mend what had fractured. The archivist tried the former. The witnesses chose the latter. Among promises not yet accepted lies a transit case, bearing both joins of your restored letter and its sender's mark. Carry what was entrusted, not what could be seized.", "The case passed, but the mechanism remembers order. Its plate bears the passage's two central impressions in the order they were visited, and the mark of the exit crossed with the intact case. A tally cannot tell you which came first; a record of an exchange can. Find the one whose five apertures preserve the passage.", "The control plate opened a dispatch register, its contact footprint identical to the five signals you restored. Three promises were written before three roads opened. No present roster can tell you which parcel was sent. Find the surviving register beside the two choices you have recovered; reconcile every burden.", "A mechanism can hold a record, but it cannot choose to keep a promise. You have recovered a passage, its signals and the third delivery. Carry the sealed case through the open door without breaking it or abandoning its witnesses.", "The first two powers gave the night its place and its passing. The three that followed gave the night meaning. What is measured is not all that is remembered. What is remembered is not all that was chosen. Bring the nine witness records to the foundation where those measures first meet. Neither the first voice nor the last may rule alone."];
const STORIES=["Nine records, three witnesses and one altered archive. The lost docket survived the night the archivist tried to impose a single account.", "An independent impression remained beneath the altered page. Uxie’s lore links intelligence and the fragility of memory.", "Three receipts are preserved exactly as recorded. Later ownership cannot alter an original promise.", "The original records disagree with the archivist’s account. Test the restoration against all three independent sources.", "Mesprit’s legend describes a spirit that travels apart from its resting body. Two observers saw the same case from opposite sides.", "Four witnesses heard and saw different things. A seat register survived the interruption.", "Two letters carry partial impressions of one companion. Neither face establishes the whole record.", "Two preserved accounts were cut apart. The archivist retained only one.", "The guardians’ myths contrast compulsion and restoration. The witnesses travelled to protect the case, not seize it.", "The five-channel control plate records how the archivist changed a single impression.", "The three promises must each reach their destination without sacrificing another.", "A case was kept intact by the witnesses’ own decisions, not the mechanism that controlled them.", "The creation traditions associate time and space with two great powers and spirit with three guardians. The foundation ledger holds the nine recovered witnesses to that night."];
