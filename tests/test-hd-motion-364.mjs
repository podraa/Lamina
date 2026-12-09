import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../public/js/services/lamina-hd-motion.js',import.meta.url),'utf8');
function setup({search='',reduced=false,broadcast=true}={}){
 const listeners=new Map(),videos=[],classes=new Set(),timers=new Map();let next=0;
 function video(){const events=new Map();return {videoWidth:634,videoHeight:490,canPlayType:()=> 'probably',addEventListener:(n,f)=>events.set(n,f),setAttribute(){},removeAttribute(n){delete this[n];},play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},load(){this.unloaded=true;},remove(){this.removed=true;},fire(n){events.get(n)?.();}};}
 const document={body:{},hidden:false,createElement(){const v=video();videos.push(v);return v;},addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:k=>listeners.delete(k)};
 const mq={matches:reduced,addEventListener(){},removeEventListener(){}},window={location:{search},matchMedia:()=>mq};
 const ctx={window,document,URLSearchParams,MutationObserver:class{observe(){}disconnect(){}},setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:i=>timers.delete(i)};
 vm.runInNewContext(script,ctx);
 const node={closest:s=>broadcast&&s==='.bd-desk .bd-spotlight-dialog .bd-spot-art'?{}:null,querySelector:()=>({}),isConnected:true,dataset:{},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},append(v){this.video=v;}};
 return {api:window.LaminaHdMotion,node,videos,classes,timers,mq,listeners};
}
test('exact source forms qualify; no species substitution',()=>{const {api}=setup();assert.equal(api.sourceFor('Clefable').width,634);assert.equal(api.sourceFor('Mega Lopunny').height,696);assert.equal(api.sourceFor('Lopunny-Mega').height,696);for(const name of ['Lopunny','Mega Garchomp Z','Clefairy','constructor','Clefable-Shiny'])assert.equal(api.sourceFor(name),null);});
test('explicit opt-out, reduced-motion and motion-off contexts never request media',()=>{for(const options of [{search:'?hdmotion=0'},{reduced:true}]){const {api,node,videos}=setup(options);assert.equal(api.attach(node,'Clefable'),false);assert.equal(videos.length,0);}const {api,node,videos}=setup();assert.equal(api.attach(node,'Clefable',{motion:false}),false);assert.equal(videos.length,0);});
test('still is kept until valid playback; swap releases decoder and wrong dimensions fall back',()=>{const {api,node,videos,classes,timers}=setup();assert.equal(api.attach(node,'Clefable'),true);assert.equal(node.dataset.hdMotion,'loading');assert.equal(classes.has('lm-hd-playing'),false);videos[0].fire('playing');assert.equal(node.dataset.hdMotion,'playing');assert.equal(classes.has('lm-hd-playing'),true);assert.equal(timers.size,0);assert.equal(api.attach(node,'Mega Lopunny'),true);assert.equal(videos[0].removed,true);assert.equal(videos[0].unloaded,true);assert.equal(videos[0].paused,true);assert.equal(classes.has('lm-hd-playing'),false);videos[0].fire('error');assert.equal(node.dataset.hdMotion,'loading');videos[1].fire('playing');assert.equal(node.dataset.hdMotion,'unavailable');assert.equal(videos[1].removed,true);assert.equal(classes.has('lm-hd-playing'),false);});
test('timeout, unsupported Pokémon and closing return immediately to still art',()=>{const {api,node,videos,timers}=setup();api.attach(node,'Clefable');[...timers.values()][0]();assert.equal(node.dataset.hdMotion,'unavailable');assert.equal(videos[0].removed,true);api.attach(node,'Clefable');api.stop();assert.equal(node.dataset.hdMotion,'still');assert.equal(videos[1].removed,true);assert.equal(api.attach(node,'Mega Garchomp Z'),false);assert.equal(videos.length,2);});

test('normal navigation cannot animate a non-broadcast portrait',()=>{const {api,node,videos}=setup({broadcast:false});assert.equal(api.attach(node,'Clefable'),false);assert.equal(videos.length,0);});
test('standard stats UI has no HD video hooks',()=>{const stats=readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8');assert.doesNotMatch(stats,/LaminaHdMotion|lm-hd-video/);});

test('expanded broadcast candidates use original source URLs and native dimensions',()=>{const {api}=setup();for(const [name,w,h] of [['Glimmora',596,677],['Corviknight',989,841],['Genesect',546,733],['Sylveon',384,579]]){const s=api.sourceFor(name);assert.equal(s.width,w);assert.equal(s.height,h);assert.match(s.url,/^https:\/\/images\.wikidexcdn\.net\/.*\.webm$/);}assert.equal(api.sourceFor('Genesect-Douse'),null);assert.equal(api.sourceFor('Glimmora-Shiny'),null);});

test('plain workspace URL animates a supported broadcast portrait; fallback states are inspectable',()=>{const {api,node,videos}=setup({search:'?league=example'});assert.equal(api.attach(node,'Clefable'),true);assert.equal(videos.length,1);videos[0].fire('playing');assert.equal(node.dataset.hdMotion,'playing');api.stop();assert.equal(api.attach(node,'Mega Garchomp Z'),false);assert.equal(node.dataset.hdMotion,'unsupported');});

test('highlight-match priority candidates preserve exact forms',()=>{const {api}=setup();assert.equal(api.sourceFor('Kommo-o').width,721);assert.equal(api.sourceFor('Tornadus-Therian').height,738);assert.equal(api.sourceFor('Tornadus Therian').width,916);for(const name of ['Tornadus','Tornadus-Incarnate','Tornadus-Therian-Shiny','Kommo-o-Shiny','Glimmora-Mega'])assert.equal(api.sourceFor(name),null);});
