import {interlude,paintInterlude} from './victors-sorrow-interludes.js';
import {createPrologue,prologuePrompt,prologueTransition,prologuePath,paintPrologue} from './victors-sorrow-prologue.js';
import {environmentName,paintTerrain,paintGate,paintPedestal} from './victors-sorrow-environments.js';
import {PATHS,REWARDS,LEDGER_KEY,normalizeLedger,recordPreviewClear,masteryEarned,newJourney,visitStage,appendTrial,verifyVictorClear,paintRewardBanner,paintRewardCrest} from './victors-sorrow-rewards.js';
import {createFractalRun,createFusionRun,convergenceScouting,convergenceTile,convergenceTransition,convergenceActionLabel,convergenceObjective,convergenceFindPath,convergenceChart,convergenceGateInfo,fractalDialInfo,fusionStatus,convergenceSurvey,CONVERGENCE_ENDING} from './victors-sorrow-convergence.js';
import {MOVES,SAMPLE_PARTY,ROUTES,W,H,DIRECTIONS,scouting as archiveScouting,createRun as archiveRun,validParty,tile as archiveTile,transition as archiveTransition,exitOpen,actionLabel as archiveActionLabel,objective as archiveObjective,mirrorIndex,mirrorBackslash,mirrorLinks,beamState,findPath as archiveFindPath,championParties,normalParty,archiveSurvey} from './victors-sorrow-engine.js';
import {BASINS,createSanctuaryRun,sanctuaryScouting,sanctuaryTile,sanctuaryTransition,sanctuaryActionLabel,sanctuaryObjective,sanctuaryFindPath,sanctuaryChart,sanctuaryGateInfo,sanctuaryValveInfo,sanctuaryStationInfo,sanctuaryReserves,sanctuarySurvey} from './victors-sorrow-sanctuary.js';
const $=id=>document.getElementById('vs-'+id);
const canvas=$('map'),ctx=canvas.getContext('2d'),T=32;
canvas.width=W*T;canvas.height=H*T;
const colors=['#c18c71','#e7ad76','#eedb8e','#74a8c1','#92b696','#a9a0d4'];
const endings={truth:'The Keeper’s first memory returns: victory could never make loss impossible. You accepted the burden of choosing before you knew the outcome.',ideals:'The Keeper’s first memory returns: victory was not owed, but earned together. You changed course without abandoning your purpose.',corruption:'The Keeper’s first memory returns, distorted: every obstacle can be overcome, but every alteration leaves a consequence.'};
const sanctuaryEndings={truth:'The keeper tried to preserve a perfect victory, but the tides refused to remain still. You accepted the sanctuary’s changing nature.',ideals:'The keeper once tried to hold every gate alone. Your companions held the sanctuary together, showing him a different kind of victory.',corruption:'The keeper bent the tides to his will. You understand why he sought control, and how each intervention changed the sanctuary.'};
const TRIAL_NAMES={1:'Echoed Glass',2:'Water Under the Bridge',3:'Fractal Matters',4:'Trial by Fusion and Flames'};
const BRIEFINGS={
 1:'A reflection of the Keeper’s greatest victory returns in pieces. Follow the light and restore the memory buried beneath the glass.',
 2:'The Keeper tried to keep the moment of victory from passing. The flooded sanctuary holds what the tides carried away.',
 3:'The restored memories do not fit together. The Keeper folded the past into repeating patterns; align the chambers and discover what the reflection is hiding.',
 4:'All three approaches lead to the same furnace. Carry the memories of the past, the possible and the empty to their sockets; their heat must agree before the Keeper can let go.'
};
const FINAL_REFLECTION={truth:'You allowed the past to remain true, rather than perfect.',ideals:'You chose to carry what mattered into a different future.',corruption:'You learned that control alone could not preserve what mattered.'};
const FRACTAL_ENDINGS={truth:'The fractured pattern was never one perfect reflection. You saw how its pieces could fit without pretending the cracks were gone.',ideals:'You unfolded the Keeper’s memory by trying a different arrangement. A different future need not abandon the past.',corruption:'You saw how each rearrangement changed another piece. No memory existed alone.'};
const released=location.pathname.startsWith('/quest/');
let releaseAccess=null,claiming=false,releaseError='';
let journey=null,currentTrace=null,ledger=normalizeLedger(null);
try{if(!released)ledger=normalizeLedger(JSON.parse(localStorage.getItem(LEDGER_KEY)||'null'));}catch{/* The game remains playable without browser storage. */}
let hall=null,hallWalk=0,hallEntry=0,enteringPath=false,surveyActive=false,surveyRoom=0;
let stage=1,route='truth',names=[...SAMPLE_PARTY],selection=[],s=null,attempts=0,walkToken=0,seasons=[];
const isSanctuary=s=>s?.stage===2;
const isConvergence=s=>s?.stage>=3;
const createRun=(r,p)=>stage===4?createFusionRun(r,p):stage===3?createFractalRun(r,p):stage===2?createSanctuaryRun(r,p):archiveRun(r,p);
const tile=(s,x,y)=>isConvergence(s)?convergenceTile(s,x,y):isSanctuary(s)?sanctuaryTile(s,x,y):archiveTile(s,x,y);
const transition=(s,a)=>isConvergence(s)?convergenceTransition(s,a):isSanctuary(s)?sanctuaryTransition(s,a):archiveTransition(s,a);
const actionLabel=s=>isConvergence(s)?convergenceActionLabel(s):isSanctuary(s)?sanctuaryActionLabel(s):archiveActionLabel(s);
const objective=s=>isConvergence(s)?convergenceObjective(s):isSanctuary(s)?sanctuaryObjective(s):archiveObjective(s);
const scouting=r=>stage>=3?convergenceScouting(stage,r):stage===2?sanctuaryScouting(r):archiveScouting(r);
const findPath=(s,x,y)=>isConvergence(s)?convergenceFindPath(s,x,y):isSanctuary(s)?sanctuaryFindPath(s,x,y):archiveFindPath(s,x,y);
const reserves=s=>isSanctuary(s)?sanctuaryReserves(s):[0,1,2,3,4,5].filter(i=>!s.party.includes(i));
const elem=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
function options(select,items){const current=select.value;select.replaceChildren(...items.map(([value,label])=>{const o=elem('option','',label);o.value=value;return o;}));if(items.some(([v])=>String(v)===current))select.value=current;}
function cancelWalk(){walkToken++;}
let cutscene=null,cutsceneFrame=0;
function stopInterlude(){cancelAnimationFrame(cutsceneFrame);cutscene=null;$('interlude').hidden=true;}
function showStory(revisit=false){
 stopInterlude();
 cancelWalk();clearMotion();hallWalk++;hallEntry++;enteringPath=false;s=null;journey=null;currentTrace=null;surveyActive=false;hall=revisit?createPrologue(true):null;
 $('root').classList.add('is-prologue');$('prologue').hidden=false;$('lobby').hidden=true;$('layout').hidden=true;$('stage-title').textContent='The Chamber of Division';renderStory();if(revisit)$('prologue').scrollIntoView({block:'start'});
}
function renderStory(){
 const playing=!!hall;
 $('prologue').dataset.page=playing?'hall':'0';$('prologue-art').hidden=playing;$('cover-story').hidden=playing;$('hall').hidden=!playing;
 if(!playing)return;
 paintPrologue($('hall-map'),hall);const prompt=prologuePrompt(hall);
 $('hall-progress').textContent=((hall.memories&1?1:0)+(hall.memories&2?1:0))+' / 2 memories';
 // Do not reannounce narrative text on every movement.
 if($('hall-title').textContent!==hall.title)$('hall-title').textContent=hall.title;
 if($('hall-text').textContent!==hall.message)$('hall-text').textContent=hall.message;
 $('hall-target').hidden=!prompt.title||enteringPath;
 $('hall-target-title').textContent=prompt.title;$('hall-target-body').textContent=prompt.body;
 $('hall-use').textContent=enteringPath?'Entering…':prompt.label;
 $('hall-use').disabled=enteringPath||!prompt.title;
 document.querySelectorAll('[data-hall-dir]').forEach(b=>b.disabled=enteringPath);
 $('hall-map').classList.toggle('is-entering',enteringPath);
}
function hallStep(action){
 if(released&&!releaseAccess)return;
 if(!hall||enteringPath||$('prologue').hidden)return;
 hall=prologueTransition(hall,action);
 if(hall.chosen){
  hallWalk++;const chosen=hall.chosen,token=++hallEntry;enteringPath=true;renderStory();
  const advance=()=>{if(token!==hallEntry)return;enteringPath=false;journey=newJourney(chosen);stage=1;setup(chosen);$('stage-title').scrollIntoView({block:'start'});$('enter').focus({preventScroll:true});};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)advance();else setTimeout(advance,520);
 }else renderStory();
}
async function hallWalkTo(x,y){
 if(!hall||enteringPath)return;
 const plan=prologuePath(hall,x,y);if(!plan)return;
 const token=++hallWalk;
 for(const [dx,dy] of plan.path){if(token!==hallWalk||!hall||enteringPath||$('prologue').hidden)return;hallStep({type:'move',dx,dy});if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(r=>setTimeout(r,75));}
 if(plan.face&&token===hallWalk)hallStep({type:'face',dx:plan.face[0],dy:plan.face[1]});
}
function setup(next=route,message='Choose your companions before entering the trial.',keep=false){
 stopInterlude();
 cancelWalk();clearMotion();route=next;s=null;currentTrace=null;surveyActive=route==='truth';surveyRoom=0;$('root').classList.remove('is-prologue');$('prologue').hidden=true;$('layout').hidden=false;if(!keep){selection=route==='corruption'?[0,1,2,3,4,5]:[];attempts=0;}
 $('lobby').hidden=false;$('selection').hidden=false;$('play-controls').hidden=true;$('world-controls').hidden=true;$('complete').hidden=true;$('reward-result').hidden=true;$('view-rewards').hidden=true;$('complete').classList.remove('is-finale');$('map-frame').classList.remove('is-finale');$('briefing').textContent=BRIEFINGS[stage];$('message').textContent=message;render();
}
function begin(){
 if(!validParty(route,selection)||released&&!releaseAccess)return;
 cancelWalk();clearMotion();surveyActive=false;s=createRun(route,selection);s.attempts=attempts;currentTrace={stage,party:[...selection],actions:[]};
 $('lobby').hidden=true;$('selection').hidden=true;$('play-controls').hidden=false;$('world-controls').hidden=false;$('complete').hidden=true;$('message').textContent=s.message;render();
}
function step(action){
 if(!s||s.finished||surveyActive)return;
 const prev=s,room=s.chamber;if(currentTrace)currentTrace.actions.push({...action});s=transition(s,action);if(s.chamber!==room)cancelWalk();captureMotion(prev,s,action);
 if(s.failed){attempts=s.attempts;const message=s.message;setup(route,message,true);return;}
 if(s.message)$('message').textContent=s.message;
 if(s.finished){
  if(currentTrace)appendTrial(journey,currentTrace);
  const final=stage===4,all=final&&verifyVictorClear(journey).ok;
  if(final){
   const result=$('reward-result');result.replaceChildren();
   if(all&&released){
    claimRelease(result,journey);
   }else if(all){
    const first=!ledger[route],mastered=masteryEarned(ledger);ledger=recordPreviewClear(ledger,route);try{localStorage.setItem(LEDGER_KEY,JSON.stringify(ledger));}catch{/* In-memory preview still works. */}
    const reward=REWARDS[route];result.append(elem('strong','',first?'Path set earned · '+reward.name:'Path cleared again · reward already collected'),elem('span','',reward.crest+' · '+reward.banner+' · '+reward.theme+' · '+reward.title+' · '+reward.relic));
    if(!mastered&&masteryEarned(ledger))result.append(elem('strong','vs-mastery-note','All three paths complete · '+REWARDS.mastery.title+' and the '+REWARDS.mastery.crest+' earned.'));
    result.append(elem('small','vs-small','Private browser playtest collection; no account cosmetics have been awarded.'));
   }else result.append(elem('strong','','Finale practice clear'),elem('small','vs-small','Complete all four trials in sequence on one path to earn its preview set. Skipping via the admin stage picker does not qualify.'));
   result.hidden=false;$('view-rewards').hidden=false;renderRewards();
  }
  $('completion-title').textContent=final&&all?'The Victor’s Sorrow complete':TRIAL_NAMES[stage]+' complete';
  $('ending').textContent=final?FINAL_REFLECTION[route]+'\n\n'+CONVERGENCE_ENDING+'\n\n'+names.join(' · ')+(all?'':'\n\nPrivate finale preview — not all preceding trials completed.'):stage===3?FRACTAL_ENDINGS[route]+' The fragments now point to the same furnace.':stage===2?sanctuaryEndings[route]+(route==='ideals'?(s.anchorsMask&1?' You chose to hold the west bridge.':' You chose to keep the channel beacon lit.'):''):endings[route];
  $('next').hidden=final;if(!final)$('next').textContent='Continue to '+TRIAL_NAMES[stage+1];$('complete').classList.toggle('is-finale',final);$('map-frame').classList.toggle('is-finale',final);$('complete').hidden=false;
 }
 render();
}
function direction(type,dir){cancelWalk();const [dx,dy]=DIRECTIONS[dir];step({type,dx,dy});}
function selectSlot(i){cancelWalk();if(s){if(s.party.includes(i))step({type:'select',index:i});else if(route==='ideals'&&s.swapsLeft>0&&reserves(s).includes(i)){$('swap-in').value=String(i);$('message').textContent='Choose the active companion to replace, then confirm the exchange.';$('swap-out').focus();}}else if(route!=='corruption'){if(selection.includes(i))selection=selection.filter(n=>n!==i);else if(selection.length<ROUTES[route].partySize)selection.push(i);render();}}
$('story-next').addEventListener('click',()=>{if(released&&!releaseAccess){void loadRelease();return;}hall=createPrologue();renderStory();$('hall-map').focus({preventScroll:true});$('prologue').scrollIntoView({block:'start'});});
$('hall-map').addEventListener('click',e=>{const r=$('hall-map').getBoundingClientRect();hallWalkTo(Math.floor((e.clientX-r.left)*W/r.width),Math.floor((e.clientY-r.top)*H/r.height));});
$('hall-use').addEventListener('click',()=>{hallWalk++;hallStep({type:'interact'});});
document.querySelectorAll('[data-hall-dir]').forEach(b=>b.addEventListener('click',()=>{hallWalk++;const [dx,dy]=DIRECTIONS[Number(b.dataset.hallDir)];hallStep({type:'move',dx,dy});}));
window.addEventListener('keydown',e=>{
 if(!hall||$('prologue').hidden||enteringPath||e.target.closest('input,select,textarea'))return;
 const k=e.key.toLowerCase(),dir={arrowup:0,w:0,arrowright:1,d:1,arrowdown:2,s:2,arrowleft:3,a:3}[k];
 if(dir!==undefined){e.preventDefault();hallWalk++;const [dx,dy]=DIRECTIONS[dir];hallStep({type:'move',dx,dy});}
 else if(k===' '&&!e.target.closest('button')){e.preventDefault();hallWalk++;hallStep({type:'interact'});}
});
$('revisit').addEventListener('click',()=>showStory(true));
$('survey-toggle').addEventListener('click',()=>{cancelWalk();clearMotion();surveyActive=!surveyActive;if(s)surveyRoom=isConvergence(s)?s.phase||0:s.chamber===1?2:s.mirrorPhase>0?1:0;render();});
$('survey-room').addEventListener('change',()=>{surveyRoom=Number($('survey-room').value);render();});
const inputs=names.map((n,i)=>{const label=elem('label','vs-field',MOVES[i]);const input=elem('input');input.value=n;input.maxLength=80;input.required=true;label.append(input);return {label,input};});
$('label-inputs').replaceChildren(...inputs.map(o=>o.label));
$('label-form').addEventListener('submit',e=>{e.preventDefault();const next=normalParty(inputs.map(o=>o.input.value));if(!next){$('career-status').textContent='Enter six distinct companion names (1–80 characters).';return;}names=next;$('career').value='';$('career-status').textContent='Manual test labels; no account data changed.';render();});
$('career').addEventListener('change',()=>{const chosen=seasons.find(v=>v.id===$('career').value);if(chosen?.names.length===6){names=chosen.names; $('career-status').textContent='Six most-used exact forms recorded in '+chosen.name+'. Field moves assigned by slot for this preview.';}else{names=[...SAMPLE_PARTY];$('career-status').textContent=chosen?'Insufficient battle-use records: '+chosen.verified+' distinct forms found. Sample companions retained.':'Sample championship party. No account state is changed.';}inputs.forEach((o,i)=>o.input.value=names[i]);render();});
async function loadCareer(){
 if(released){await loadRelease();return;}
 const league=new URLSearchParams(location.search).get('league');if(!league)return;
 $('career-status').textContent='Checking your recorded championship seasons…';
 try{const r=await fetch('/api/pilot/career/'+encodeURIComponent(league),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('unavailable');seasons=championParties(await r.json());if(!seasons.length){$('career-status').textContent='No recorded championship season available for this account. Use sample or manual labels.';return;}options($('career'),[['','Sample party'],...seasons.map(v=>[v.id,v.name+(v.names.length===6?'':' · incomplete use records')])]);$('career-wrap').hidden=false;$('career-status').textContent='Select a championship season or use sample test labels.';}catch{$('career-status').textContent='Career records unavailable. Use sample or manual labels.';}
}
function render(){
 const actual=s||createRun(route,route==='corruption'?[0,1,2,3,4,5]:[0,1,2]);
 const survey=route==='truth'&&surveyActive;
 const view=survey?(stage>=3?convergenceSurvey(stage,route,s,surveyRoom):stage===2?sanctuarySurvey(route,s):archiveSurvey(surveyRoom,route,s)):actual;
 $('root').dataset.environment=environmentName(stage,view.chamber);
 $('survey-controls').hidden=route!=='truth'||!!s?.finished;
 options($('survey-room'),stage===4?[[0,'Furnace chart']]:stage===3?[[0,'First fold'],[1,'Second fold']]:stage===2?[[0,'Tidal maze']]:[[0,'First reflection'],[1,'Second reflection'],[2,'Counterweight vault']]);$('survey-room').value=String(stage===2||stage===4?0:surveyRoom);$('survey-room').disabled=!survey;
 canvas.dataset.survey=String(survey);canvas.setAttribute('aria-label',TRIAL_NAMES[stage]+(survey?' · Read-only trial survey; no movements or interactions are possible.':' · Top-down tile map. Tap a tile to walk, or use movement controls.'));
 $('survey-toggle').textContent=survey?'Return to live map':'View survey';$('survey-toggle').setAttribute('aria-pressed',String(survey));
 $('survey-note').textContent=survey?'Read-only plan. Preview the geometry and field moves; locks and discoveries remain in the live trial.':'Inspect the layout safely at any time. The survey never commits an action.';
 $('world-controls').hidden=!s||survey;$('play-controls').hidden=!s||survey;
 $('stage-title').textContent=TRIAL_NAMES[stage];document.querySelectorAll('[data-stage]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.stage)===stage)));
 $('world-label').textContent=survey?'Read-only survey':s?(stage===4?'The convergence furnace':stage===3?(s.phase===0?'The first fold':'The second fold'):stage===2?'The tidal chambers':s.chamber===0?'The reflection chamber':'The counterweight vault'):'Scouting view';
 $('world-title').textContent='Path of '+ROUTES[route].name;
 $('counter').textContent=(s?.echoes||0)+' / 3 memories'+(route==='truth'&&attempts?' · '+attempts+' reset'+(attempts===1?'':'s'):'');
 $('party-rule').textContent=s?(route==='ideals'?s.swapsLeft+(s.swapsLeft===1?' exchange':' exchanges')+' remaining · available anywhere':route==='truth'?'Party locked. Every wrong committed action resets the whole trial.':'All six companions available.'):(route==='corruption'?'All six companions accompany you.':'Choose exactly three companions.');
 const picked=s?s.party:selection;const stationed=s?.anchored||[];
 $('party').replaceChildren(...names.map((n,i)=>{
  const b=elem('button','vs-mon');b.type='button';b.dataset.slot=String(i);b.setAttribute('aria-pressed',String(s?s.active===i:picked.includes(i)));const held=stationed.find(a=>a.index===i);b.disabled=!!held||!!s&&survey||!!s&&!picked.includes(i)&&(route!=='ideals'||s.swapsLeft===0)||!s&&route==='corruption';
  const emblem=elem('span','vs-gem g'+i);emblem.setAttribute('aria-hidden','true');
  const info=elem('span','vs-companion-info');info.append(elem('strong','',n),elem('small','',MOVES[i]+(held?' · Stationed':'')));b.append(emblem,info);if(s){b.title=held?'Stationed at a gate':s.active===i?'Ready':picked.includes(i)?'Active':route==='ideals'&&s.swapsLeft>0?'Select reserve for exchange':'Reserve';if(!picked.includes(i))b.classList.add('reserve');if(held)b.classList.add('stationed');}
  if(picked.includes(i))b.classList.add('is-picked');if(s?.active===i)b.classList.add('is-active');b.addEventListener('click',()=>selectSlot(i));return b;
 }));
 $('scout').textContent=scouting(route)+' '+selection.length+' / '+ROUTES[route].partySize+' selected.';
 $('enter').disabled=!validParty(route,selection)||(released&&!releaseAccess);
 if(s){$('quick').replaceChildren(...s.party.map(i=>{const b=elem('button','vs-button vs-quick-move',MOVES[i]);b.type='button';b.dataset.quickSlot=String(i);b.title=names[i];b.setAttribute('aria-pressed',String(s.active===i));b.addEventListener('click',()=>selectSlot(i));return b;}));$('ability').textContent=names[s.active]+' · '+MOVES[s.active];$('use').textContent=actionLabel(s);$('use').disabled=s.finished;$('room-reset').hidden=route==='truth';$('room-reset').textContent=stage===4?'Restart delivery':stage===3?'Restart fold':'Restart room';$('swap-panel').hidden=route!=='ideals';$('swap').disabled=s.swapsLeft===0;$('swap-out').disabled=s.swapsLeft===0;$('swap-in').disabled=s.swapsLeft===0;if(!$('swap-panel').hidden){options($('swap-out'),s.party.map(i=>[i,names[i]+' · '+MOVES[i]]));options($('swap-in'),reserves(s).map(i=>[i,names[i]+' · '+MOVES[i]]));}}
 const sanctuary=stage===2&&view.lit,convergence=stage>=3&&view.lit;
 $('tides').hidden=!sanctuary&&!convergence;$('chart').hidden=!sanctuary&&!convergence;if(!sanctuary&&!convergence)$('chart').open=false;
 $('chart').querySelector('summary').textContent=stage===4?'Thermal chart':stage===3?'Fold chart':'Hydraulic chart';
 if(sanctuary){
  $('tides').replaceChildren(...BASINS.map((n,i)=>{const b=elem('span','vs-tide '+((view.tide&(1<<i))?'high':'low'));b.append(elem('strong','',n),elem('span','',view.tide&(1<<i)?'↑ High':'↓ Low'));return b;}));
  $('chart-list').replaceChildren(...sanctuaryChart(view).map(t=>elem('li','',t)));
 }else if(convergence){
  const f=stage===4?fusionStatus(view):null;
  const chips=stage===3?[['Pattern',view.phase===0?'First fold':'Second fold'],['Memories',view.echoes+' / 3'],['Dials',route==='corruption'?'Linked':route==='ideals'?'Both directions':'Clockwise']]:[['Core',f.core],['Heat',f.carrying?String(f.heat):f.initial===null?'Restored':String(f.initial)],['Target',f.target===null?'Complete':String(f.target)]];
  $('tides').replaceChildren(...chips.map(([k,v],i)=>{const b=elem('span','vs-tide '+(stage===4&&i===1?'high':'low'));b.append(elem('strong','',k),elem('span','',v));return b;}));
  $('chart-list').replaceChildren(...convergenceChart(view).map(t=>elem('li','',t)));
 }
 $('anchor-panel').hidden=!(isSanctuary(s)&&s.anchorPending);
 if(!$('anchor-panel').hidden){
  $('anchor-note').textContent=names[s.active]+' will stay behind to hold the gate. Bring a reserve using one exchange, or continue with fewer active companions.';
  options($('anchor-in'),[['','No replacement'],...(s.swapsLeft>0?reserves(s).map(i=>[i,names[i]+' · '+MOVES[i]]):[])]);
 }
 $('control-help').textContent=stage===4?'Tap a duct to approach and inspect it. With a core, select the field move shown in the chart and cross using Interact. Used ducts seal until delivery.':stage===3?'Turn dials to align doorway arms. Fly across marked fissures; explore open passages to reveal chambers. Tap to approach or inspect.':stage===2?'Tap a channel or wheel to inspect. Use the chart to plan tide changes. WASD/arrows to move; Space to act; 1–6 selects a companion.':'Tap a visible tile to approach or inspect. Commit only when ready. Turn mirrors to redirect light; push weights from the correct side. WASD/arrows to move; Space to act; 1–6 selects a companion.';
 $('mural').hidden=!s||survey;$('mural').textContent=s?objective(s):'';
 $('legend').replaceChildren(...(stage===4?[['seal','Core / socket'],['flame','Heating duct'],['water','Cooling duct'],['stone','Neutral duct'],['relay','Sealed duct']]:stage===3?[['lens','Fold dial'],['sanctuary','Aligned passage'],['stone','Closed doorway'],['relay','Fly fissure'],['seal','Memory']]:stage===2?[['water','Open channel'],['stone','Tide wheel'],['seal','Memory'],['sanctuary','Station']]:view.chamber===0?[['lens','Light / mirrors'],['seal','Receiver']]:[['stone','Movable weight'],['sanctuary','Socket'],['relay','Linked shutter']]).map(([c,label])=>{const n=elem('span'),dot=elem('i','vs-legend-dot '+c);n.append(dot,document.createTextNode(' '+label));return n;}));
 paint(view,!s||survey);
}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let frame=0,renderView=null,renderScout=true,ambient=false,movement=null,sliding=null,changed=[],turns=new Map(),lastFrame=0;
const ease=t=>1-Math.pow(1-Math.max(0,Math.min(1,t)),3);
const sample=(a,n)=>{const f=ease((n-a.start)/a.duration);return [a.x+(a.toX-a.x)*f,a.y+(a.toY-a.y)*f];};
function clearMotion(){if(frame)cancelAnimationFrame(frame);frame=0;movement=null;sliding=null;changed=[];turns.clear();renderView=null;}
function captureMotion(before,after,action){
 if(reduceMotion.matches||after.failed||action.type==='restart-room'){clearMotion();return;}
 if(before.chamber!==after.chamber||before.branch!==after.branch){clearMotion();const start=performance.now();for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(tile(after,x,y)!=='?')changed.push({x,y,k:y*W+x,start,duration:180+(x+y)%4*15,reveal:true});return;}
 const n=performance.now();
 if(before.x!==after.x||before.y!==after.y){const [x,y]=movement?sample(movement,n):[before.x,before.y];movement={x,y,toX:after.x,toY:after.y,start:n,duration:action.walking?35:100};}
 if(before.boxes&&after.boxes){const from=before.boxes.find(i=>!after.boxes.includes(i)),to=after.boxes.find(i=>!before.boxes.includes(i));if(from!==undefined&&to!==undefined){sliding={x:from%W,y:Math.floor(from/W),toX:to%W,toY:Math.floor(to/W),start:n,duration:140,to};}}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const a=tile(before,x,y),b=tile(after,x,y),k=y*W+x;if(a!==b&&(a==='?'||['G','T','~','u','O','#','j','c','z','k','a','f','g'].includes(a))){changed=changed.filter(v=>v.k!==k);changed.push({x,y,k,start:n,duration:210+(a==='?'?(x+y)%4*18:0),reveal:a==='?'});}if(a==='d'&&b==='d'&&fractalDialInfo(before,x,y)?.mask!==fractalDialInfo(after,x,y)?.mask){changed=changed.filter(v=>v.k!==k);changed.push({x,y,k,start:n,duration:170,reveal:false});}if(a==='M'&&b==='M'&&mirrorBackslash(before,mirrorIndex(x,y))!==mirrorBackslash(after,mirrorIndex(x,y))){const prior=turns.get(k),old=prior?prior.angle+(prior.to-prior.angle)*ease((n-prior.start)/120):mirrorBackslash(before,mirrorIndex(x,y))?Math.PI/4:-Math.PI/4;turns.set(k,{angle:old,to:mirrorBackslash(after,mirrorIndex(x,y))?Math.PI/4:-Math.PI/4,start:n});}}
}
const needsFrame=()=>ambient||movement||sliding||changed.length||turns.size;
function paint(view,scout){renderView=view;renderScout=scout;ambient=!scout&&view.lit&&(isSanctuary(view)||isConvergence(view)||view.chamber===0);draw(view,scout,performance.now());if(!frame&&!scout&&!view.finished&&!reduceMotion.matches&&!document.hidden&&needsFrame())frame=requestAnimationFrame(tick);}
function tick(n){frame=0;if(!renderView||renderScout||renderView.finished||reduceMotion.matches||document.hidden)return;if(n-lastFrame>=30){draw(renderView,false,n);lastFrame=n;}if(needsFrame())frame=requestAnimationFrame(tick);}
reduceMotion.addEventListener('change',()=>{if(!$('layout').hidden){clearMotion();render();}});document.addEventListener('visibilitychange',()=>{if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}else if(!$('layout').hidden)render();});
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
function glyph(text,x,y,color,size=21){ctx.fillStyle=color;ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);}
function drawTile(s,x,y,scout,now){
 const raw=tile(s,x,y),t=!scout&&sliding&&sliding.to===y*W+x&&now<sliding.start+sliding.duration?(raw==='B'?'P':'.'):raw,ox=x*T,oy=y*T;
 const name=environmentName(stage,s.chamber),animate=!scout&&!reduceMotion.matches;
 if(paintTerrain(ctx,name,t,x,y,{lit:s.lit,animate,now}))return;
 if(isConvergence(s)){
  const g=convergenceGateInfo(s,x,y);
  if(g&&['g','j','f','c','z'].includes(t)){
   const isHeat=s.stage===4;
   paintGate(ctx,name,t,x,y,{delta:g.delta,now,animate});
   // Dark inset behind the readable mechanism label, over the environmental art.
   rect(ox+6,oy+9,20,14,'#161323d9');
   glyph(t==='z'?'×':g.label,ox+16,oy+15,isHeat?(g.delta>0?'#ffcd91':g.delta<0?'#bcecff':'#f7eddf'):'#f5e8ff',t==='f'?10:15);
   if(isHeat&&g.pair!==null)glyph(String.fromCharCode(65+Math.min(g.id,g.pair)),ox+7,oy+25,'#f1d1e8',8);
   return;
  }
  if(t==='d'){const d=fractalDialInfo(s,x,y);paintPedestal(ctx,name,x,y,false);ctx.strokeStyle='#f4e3ba';ctx.lineWidth=3;for(let i=0;i<4;i++)if(d.mask&(1<<i)){const [dx,dy]=DIRECTIONS[i];ctx.beginPath();ctx.moveTo(ox+16,oy+16);ctx.lineTo(ox+16+dx*11,oy+16+dy*11);ctx.stroke();}rect(ox+13,oy+13,6,6,'#d8b978');glyph(d.label,ox+7,oy+7,'#f5e8c7',9);if(d.linked)glyph(d.linked,ox+25,oy+25,'#c7aad8',8);return;}
  if(t==='k'||t==='a'){paintPedestal(ctx,name,x,y,t==='k');glyph(t==='k'?'✦':'◎',ox+16,oy+14,t==='k'?'#ffd7a0':'#a7d4de',22);if(t==='a')glyph(String(fusionStatus(s).target),ox+16,oy+25,'#f4e7c1',10);return;}
 }
 if(isSanctuary(s)){
  const g=sanctuaryGateInfo(s,x,y);
  if(g&&['g','T','~'].includes(t)){paintGate(ctx,name,t,x,y,{now,animate});rect(ox+3,oy+10,26,13,'#142d36e8');glyph(g.label,ox+16,oy+17,'#f5f0d5',g.label.length>3?8:12);return;}
  if(t==='V'){const info=sanctuaryValveInfo(s,x,y);paintPedestal(ctx,name,x,y,false);glyph('◎',ox+16,oy+13,'#82c1dd',20);glyph(info.label,ox+16,oy+25,'#f4e2af',10);return;}
  if(t==='H'||t==='h'){const st=sanctuaryStationInfo(s,x,y);rect(ox+3,oy+3,26,26,t==='h'?'#487863':'#424e68');glyph(t==='h'?'◆':st.skill===1?'↔':'✦',ox+16,oy+14,t==='h'?colors[st.companion]:'#efe2ba',19);glyph(t==='h'?String(st.companion+1):st.skill===1?'Hold':'Light',ox+16,oy+25,'#e7ece2',9);return;}
  if(t==='u'){rect(ox+2,oy+2,28,28,'#16485b');for(let i=5;i<29;i+=8)rect(ox+4+(!scout&&!reduceMotion.matches?Math.sin(now/420+x+y+i)*2:0),oy+i,22,2,'#558aa5');if(t==='u')glyph('◇',ox+16,oy+16,'#8996aa',18);return;}
 }
 switch(t){
 case 'G':case 'g':rect(ox+2,oy+2,28,28,t==='g'?'#31574f':'#453244');if(t==='G')for(let i=3;i<30;i+=7)rect(ox+i,oy+2,3,T-4,'#b38199');else{rect(ox+3,oy+3,3,26,'#8cb79e');rect(ox+26,oy+3,3,26,'#8cb79e');}break;
 case 'r':rect(ox+4,oy+6,24,22,'#817f7e');rect(ox+7,oy+3,18,5,'#aaa8a2');rect(ox+15,oy+8,3,10,'#42464f');rect(ox+9,oy+17,9,3,'#42464f');break;
 case 'v':for(let i=4;i<32;i+=8){rect(ox+i,oy+2,4,28,'#56856c');rect(ox+i-2,oy+7+(i%8),8,6,'#94b295');}break;
 case '~':rect(ox,oy,T,T,'#244f69');for(let i=0;i<3;i++)rect(ox+3+(i*8)%12+(!scout&&!reduceMotion.matches?Math.sin(now/420+x+i)*2:0),oy+6+i*8,13,2,'#78aeba');break;
 case '^':rect(ox,oy,T,T,'#101c29');rect(ox,oy,T,4,'#516b73');rect(ox,oy+28,T,4,'#516b73');break;
 case 'L':paintPedestal(ctx,name,x,y,s.lit);glyph('✦',ox+16,oy+16,s.lit?'#fff3a7':'#89928f',23);break;
 case 'M':{const i=mirrorIndex(x,y),linked=mirrorLinks(s,i).length;rect(ox+3,oy+3,26,26,linked?'#514a68':'#405a69');ctx.strokeStyle='#d5eced';ctx.lineWidth=4;ctx.beginPath();const turn=!scout&&turns.get(y*W+x),a=turn?turn.angle+(turn.to-turn.angle)*ease((now-turn.start)/120):mirrorBackslash(s,i)?Math.PI/4:-Math.PI/4;ctx.moveTo(ox+16-Math.cos(a)*12,oy+16-Math.sin(a)*12);ctx.lineTo(ox+16+Math.cos(a)*12,oy+16+Math.sin(a)*12);ctx.stroke();glyph(String.fromCharCode(65+i),ox+6,oy+6,'#e2d4aa',9);break;}
 case 'O':case 'Y':paintPedestal(ctx,name,x,y,t==='Y');glyph('◇',ox+16,oy+16,t==='Y'?'#fff2b5':'#ccb4da',23);break;
 case 'b':case 'B':rect(ox+3,oy+3,26,26,t==='B'?'#577a6b':'#78624e');rect(ox+6,oy+6,20,20,t==='B'?'#a6ccae':'#b29571');glyph('◆',ox+16,oy+16,t==='B'?'#36594f':'#725641',15);break;
 case 'P':case 'q':rect(ox+4,oy+4,24,24,t==='q'?'#577177':'#567d70');rect(ox+8,oy+8,16,16,'#283e43');glyph(t==='q'?'◎':'◇',ox+16,oy+16,t==='q'?'#eac28b':'#bce4c4',19);break;
 case 'D':case 'E':paintPedestal(ctx,name,x,y,true);rect(ox+9,oy+8,14,22,'#14232d');glyph('↑',ox+16,oy+18,'#c6e2c6',17);break;
 }
}
function draw(view,scout,now){
 if(!scout){if(movement&&now>=movement.start+movement.duration)movement=null;if(sliding&&now>=sliding.start+sliding.duration)sliding=null;changed=changed.filter(v=>now<v.start+v.duration);for(const [k,v] of turns)if(now>=v.start+120)turns.delete(k);}
 ctx.clearRect(0,0,canvas.width,canvas.height);for(let y=0;y<H;y++)for(let x=0;x<W;x++)drawTile(view,x,y,scout,now);
 if(!isSanctuary(view)&&!isConvergence(view)&&view.chamber===0&&view.lit){
  const points=beamState(view).path;if(points.length>1){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';for(const [width,color] of [[8,'rgba(238,194,96,.25)'],[3,'#fff1a5']]){ctx.beginPath();points.forEach((v,i)=>{const x=(v%W)*T+16,y=Math.floor(v/W)*T+16;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}if(!scout&&!reduceMotion.matches){const pos=(now/130)%(points.length-1),a=points[Math.floor(pos)],b=points[Math.floor(pos)+1],f=pos%1;ctx.fillStyle='#fff9cf';ctx.beginPath();ctx.arc(((a%W)*(1-f)+(b%W)*f)*T+16,(Math.floor(a/W)*(1-f)+Math.floor(b/W)*f)*T+16,2.3,0,Math.PI*2);ctx.fill();}ctx.restore();}
 }
 if(!scout){for(const v of changed){const f=1-ease((now-v.start)/v.duration);rect(v.x*T,v.y*T,T,T,v.reveal?'rgba(16,25,31,'+f*.85+')':'rgba(203,218,189,'+f*.22+')');}
 if(sliding){const [x,y]=sample(sliding,now);rect(x*T+3,y*T+3,26,26,'#78624e');rect(x*T+6,y*T+6,20,20,'#b29571');glyph('◆',x*T+16,y*T+16,'#725641',15);}
 const [px,py]=movement?sample(movement,now):[view.x,view.y],x=px*T,y=py*T;rect(x+8,y+26,20,4,'rgba(0,0,0,.35)');rect(x+10,y+5,13,9,'#dfcdb4');rect(x+8,y+4,17,5,'#e9e3cf');rect(x+8,y+13,17,12,'#9b7293');rect(x+10,y+25,5,4,'#e5ded4');rect(x+19,y+25,5,4,'#e5ded4');rect(x+24,y+8,6,6,colors[view.active]);if(view.stage===4&&view.carrying){ctx.fillStyle=view.heat>=4?'#ffb774':view.heat<=1?'#a7dcf6':'#f0dba2';ctx.beginPath();ctx.arc(x+16,y+1,3.5,0,Math.PI*2);ctx.fill();}const [dx,dy]=view.facing;rect(x+15+dx*13,y+15+dy*13,4,4,'#fff4bd');ctx.strokeStyle='rgba(227,197,139,.65)';ctx.lineWidth=1;ctx.strokeRect(x+dx*T+2,y+dy*T+2,T-4,T-4);}
}
async function walkTo(x,y){
 if(!s||s.finished||surveyActive)return;const path=findPath(s,x,y);if(!path){$('message').textContent=tile(s,x,y)==='?'?'That area is still concealed. Explore the visible mechanisms.':'No accessible route from here with the selected companion.';return;}
 const token=++walkToken;for(const [dx,dy] of path.path){if(token!==walkToken||!s||s.finished)return;step({type:'move',dx,dy,walking:true});await new Promise(r=>setTimeout(r,35));}
 if(path.face&&token===walkToken&&s&&!s.finished)step({type:'face',dx:path.face[0],dy:path.face[1]});
}
canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect();walkTo(Math.floor((e.clientX-r.left)*W/r.width),Math.floor((e.clientY-r.top)*H/r.height));});
document.querySelectorAll('[data-stage]').forEach(b=>b.addEventListener('click',()=>{if(enteringPath||!$('prologue').hidden)return;const nextStage=Number(b.dataset.stage);visitStage(journey,nextStage,stage);stage=nextStage;setup(route,'Choose companions for '+TRIAL_NAMES[stage]+'.');}));
function enterNextTrial(){if(!cutscene)return;stage++;setup(route,TRIAL_NAMES[stage]+' lies ahead. Prepare your companions.');$('stage-title').scrollIntoView({block:'start'});}
function showInterlude(){
 if(!s?.finished||stage>=4)return;const scene=interlude(stage,route);if(!scene)return;
 cancelWalk();clearMotion();$('layout').hidden=true;$('lobby').hidden=true;$('interlude').hidden=false;cutscene={scene,beat:0};$('interlude-title').textContent=scene.title;
 function beat(){if(!cutscene)return;const i=cutscene.beat;$('interlude-speaker').textContent=i===2?'The passage opens':scene.speaker;$('interlude-text').textContent=scene.lines[i];$('interlude-continue').textContent=i===2?'Enter '+scene.next:'Continue';}
 beat();const start=performance.now(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function draw(now){if(!cutscene)return;paintInterlude($('interlude-map'),stage,now-start,reduced);if(!reduced)cutsceneFrame=requestAnimationFrame(draw);}
 draw(start);$('interlude').scrollIntoView({block:'start'});$('interlude-title').focus({preventScroll:true});
 $('interlude-continue').onclick=()=>{if(!cutscene)return;if(cutscene.beat===2)enterNextTrial();else{cutscene.beat++;beat();}};
}
$('interlude-skip').addEventListener('click',enterNextTrial);
$('next').addEventListener('click',showInterlude);
$('anchor-confirm').addEventListener('click',()=>{cancelWalk();const v=$('anchor-in').value;step({type:'anchor-confirm',incoming:v===''?null:Number(v)});});
$('anchor-cancel').addEventListener('click',()=>step({type:'anchor-cancel'}));
$('room-reset').addEventListener('click',()=>{cancelWalk();step({type:'restart-room'});});
$('enter').addEventListener('click',begin);$('again').addEventListener('click',()=>showStory(true));$('exit').addEventListener('click',()=>showStory(true));$('reset').addEventListener('click',()=>setup(route,'Trial restarted. Choose your companions again.',true));
$('use').addEventListener('click',()=>{if(s){cancelWalk();step({type:'use',dx:s.facing[0],dy:s.facing[1]});}});
$('swap').addEventListener('click',()=>{cancelWalk();step({type:'swap',out:Number($('swap-out').value),in:Number($('swap-in').value)});});
document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>direction('move',Number(b.dataset.dir))));
window.addEventListener('keydown',e=>{if(!s||s.finished||surveyActive||e.target.closest('input,select,textarea'))return;const k=e.key.toLowerCase(),dir={arrowup:0,w:0,arrowright:1,d:1,arrowdown:2,s:2,arrowleft:3,a:3}[k];if(dir!==undefined){e.preventDefault();direction('move',dir);}else if(k===' '&&!e.target.closest('button')){e.preventDefault();$('use').click();}else if(/^[1-6]$/.test(k)){e.preventDefault();selectSlot(Number(k)-1);}});
async function loadRelease(){
 const button=$('story-next'),status=$('career-status');button.disabled=true;button.textContent='Preparing your companions…';
 try{const r=await fetch('/api/pilot/victors-sorrow',{credentials:'same-origin',cache:'no-store'});const p=await r.json();if(!r.ok||!p.eligible||!normalParty(p.party?.names))throw Error(p.error||'Quest access unavailable');releaseAccess=p;names=p.party.names;ledger=normalizeLedger(Object.fromEntries(PATHS.map(k=>[k,p.earned.includes(k)?1:0])));status.textContent=p.party.source;button.textContent='Begin journey';renderRewards();}
 catch(e){releaseAccess=null;releaseError=e.message||'Quest unavailable';button.textContent='Retry quest access';$('cover-story').querySelector('p:not(.vs-eyebrow)').textContent=releaseError;status.textContent=releaseError;}
 finally{button.disabled=false;}
}
async function claimRelease(result,proof){
 if(claiming)return;claiming=true;const completedRoute=proof.route,oldMastery=masteryEarned(ledger);
 result.replaceChildren(elem('strong','','Verifying your journey…'));$('again').disabled=true;
 try{
  const r=await fetch('/api/pilot/victors-sorrow',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({proof,ticket:releaseAccess?.tickets?.[completedRoute]})});
  const data=await r.json();if(!r.ok||!data.saved||!data.earned?.includes(completedRoute))throw Error(data.error||'Reward not verified');
  ledger=normalizeLedger(Object.fromEntries(PATHS.map(k=>[k,data.earned.includes(k)?1:0])));const reward=REWARDS[completedRoute];
  result.replaceChildren(elem('strong','',data.first?'Path set earned · '+reward.name:'Path cleared again · reward already collected'),elem('span','',reward.crest+' · '+reward.banner+' · '+reward.theme+' · '+reward.title+' · '+reward.relic),elem('small','vs-small','Permanently saved to your account. Equip the collection in Lamina’s appearance settings.'));
  if(!oldMastery&&masteryEarned(ledger))result.append(elem('strong','vs-mastery-note','All three paths complete · '+REWARDS.mastery.title+' and the '+REWARDS.mastery.crest+' earned.'));
  renderRewards();$('again').disabled=false;
 }catch(e){const retry=elem('button','vs-button','Retry reward claim');retry.type='button';retry.addEventListener('click',()=>void claimRelease(result,proof));result.replaceChildren(elem('strong','','Reward not yet saved'),elem('small','vs-small',e.message||'Please retry before leaving the quest.'),retry);$('again').disabled=true;}
 finally{claiming=false;}
}
function renderRewards(){
 $('reward-summary').textContent=released?PATHS.filter(r=>ledger[r]>0).length+' / 3 permanent path sets collected. Replay any path or seek all three to earn mastery.':PATHS.filter(r=>ledger[r]>0).length+' / 3 path sets collected · '+PATHS.reduce((n,r)=>n+ledger[r],0)+' full playtest clears. Designs are accessible for review; only sequential full clears earn a set in this browser.';
 $('reward-list').replaceChildren(...[...PATHS,'mastery'].map(key=>{
  const r=REWARDS[key],earned=key==='mastery'?masteryEarned(ledger):ledger[key]>0,card=elem('article','vs-reward-card');card.dataset.reward=key;
  const banner=elem('canvas','vs-reward-banner');banner.width=840;banner.height=240;banner.setAttribute('role','img');banner.setAttribute('aria-label',r.banner+' original banner concept');paintRewardBanner(banner,key);
  const crest=elem('canvas','vs-reward-crest');crest.width=140;crest.height=140;crest.setAttribute('role','img');crest.setAttribute('aria-label',r.crest+' original crest concept');paintRewardCrest(crest,key);
  const heading=elem('div','vs-reward-heading'),copy=elem('div','vs-reward-copy');copy.append(elem('small','',key==='mastery'?'All three paths':ROUTES[key].name),elem('h3','',r.name),elem('span','vs-reward-state',earned?(key==='mastery'?'Mastery collected':'Collected · '+ledger[key]+' clear'+(ledger[key]===1?'':'s')):released?'Locked':'Locked · design preview'));heading.append(crest,copy);
  const theme=elem('div','vs-reward-theme');theme.append(elem('span','vs-theme-rail'),elem('div','vs-theme-content'));
  theme.lastElementChild.append(elem('small','',r.theme||'Triune collection'),elem('strong','',r.title),elem('span','vs-theme-chip',earned?'Collected':'Preview'));
  const fields=elem('dl','vs-reward-fields');
  for(const [k,v] of [['Crest',r.crest],['Banner',r.banner],['Theme',r.theme],['Title',r.title],['Museum relic',r.relic]])if(v)fields.append(elem('dt','',k),elem('dd','',v));
  card.append(banner,heading,theme,fields);return card;
 }));
}
$('view-rewards').addEventListener('click',()=>{$('reward-gallery').open=true;$('reward-gallery').scrollIntoView({block:'start'});});
if(released){document.title='The Victor’s Sorrow · Lamina';$('release-label').textContent='A hidden champion’s journey';document.querySelector('.vs-stage-picker').hidden=true;document.querySelector('.vs-labels').hidden=true;$('reward-heading').textContent='Quest reward collection';$('footer').textContent='Four trials · three paths · your rewards are saved to your Lamina account.';$('again').textContent='Explore another path';}
renderRewards();showStory();loadCareer();
