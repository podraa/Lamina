import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveStandardProbability as resolve} from '../worker/lamina-luck-mechanics.mjs';
const c={sourceAbility:'Pressure',targetAbility:'Static',sourceItem:'none',targetItem:'none',accuracyStage:0,evasionStage:0,gravity:false,magicRoom:false,focusEnergy:0,laserFocus:false,targetStatus:'',sourceSpecies:'pikachu'};
const row=(kind,move,outcome,patch)=>({kind,move,outcome,context:{...c,...patch}});
test('Keen Eye and Unaware ignore only the appropriate accuracy stages',()=>{
 assert.equal(resolve(row('accuracy','Focus Blast','hit',{sourceAbility:'Keen Eye',evasionStage:2})).probability,.7);
 assert.equal(resolve(row('accuracy','Focus Blast','hit',{sourceAbility:'Unaware',evasionStage:2})).probability,.7);
 assert.equal(resolve(row('accuracy','Focus Blast','hit',{targetAbility:'Unaware',accuracyStage:2,evasionStage:1})).probability,.52);
});
test('Zoom Lens remains unknown without actual action queue evidence',()=>{
 assert.equal(resolve(row('accuracy','Focus Blast','hit',{sourceItem:'Zoom Lens'})).probability,null);
 assert.equal(resolve(row('accuracy','Focus Blast','hit',{sourceItem:'Zoom Lens',targetWillMove:false})).probability,.84);
 assert.equal(resolve(row('accuracy','Focus Blast','hit',{sourceItem:'Zoom Lens',targetWillMove:true})).probability,.7);
});
test('Merciless and species-specific crit items, including crit prevention',()=>{
 assert.equal(resolve(row('critical','Ice Beam','crit',{sourceAbility:'Merciless',targetStatus:'tox'})).probability,1);
 assert.equal(resolve(row('critical','Ice Beam','crit',{sourceAbility:'Merciless',targetStatus:null})).probability,null);
 assert.equal(resolve(row('critical','Ice Beam','no-crit-observed',{sourceAbility:'Merciless',targetStatus:'psn',targetAbility:'Battle Armor'})).probability,0);
 assert.equal(resolve(row('critical','Ice Beam','crit',{sourceItem:'Lucky Punch',sourceSpecies:'chansey'})).probability,.5);
 assert.equal(resolve(row('critical','Ice Beam','crit',{sourceItem:'Leek',sourceSpecies:'sirfetchd'})).probability,.5);
});
test('secondary suppression and item suppression context are not scored as failed procs',()=>{
 const patch={secondaryKind:'status',secondaryValue:'frz',hitCount:1};
 for(const extra of [{targetItem:'Covert Cloak'},{sourceAbility:'Sheer Force'},{targetAbility:'Shield Dust'},{magicRoom:true}])assert.equal(resolve(row('secondary','Ice Beam','no-proc-observed',{...patch,...extra})).probability,null);
});
