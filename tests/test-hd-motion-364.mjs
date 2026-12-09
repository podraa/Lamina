import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../public/js/services/lamina-hd-motion.js',import.meta.url),'utf8');
function setup({search='',reduced=false,broadcast=true}={}){
 const listeners=new Map(),videos=[],images=[],classes=new Set(),timers=new Map();let next=0;
 function video(){const events=new Map();return {videoWidth:634,videoHeight:490,canPlayType:()=> 'probably',addEventListener:(n,f)=>events.set(n,f),setAttribute(){},removeAttribute(n){delete this[n];},play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},load(){this.unloaded=true;},remove(){this.removed=true;},fire(n){events.get(n)?.();}};}
 const document={body:{},hidden:false,createElement(tag){const v=video();if(tag==='img'){v.naturalWidth=512;v.naturalHeight=512;images.push(v);}else videos.push(v);return v;},addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:k=>listeners.delete(k)};
 const mq={matches:reduced,addEventListener(){},removeEventListener(){}},window={location:{search},matchMedia:()=>mq};
 const ctx={window,document,URLSearchParams,MutationObserver:class{observe(){}disconnect(){}},setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:i=>timers.delete(i)};
 vm.runInNewContext(script,ctx);
 const node={closest:s=>broadcast&&s==='.bd-desk .bd-spotlight-dialog .bd-spot-art'?{}:null,querySelector:()=>({}),isConnected:true,dataset:{},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},append(v){this.video=v;}};
 return {api:window.LaminaHdMotion,node,videos,images,classes,timers,mq,listeners,document};
}
test('exact source forms qualify; no species substitution',()=>{const {api}=setup();assert.equal(api.sourceFor('Clefable').width,634);assert.equal(api.sourceFor('Mega Lopunny').height,696);assert.equal(api.sourceFor('Lopunny-Mega').height,696);for(const name of ['Lopunny','Mega Garchomp','Clefairy','constructor','Clefable-Shiny'])assert.equal(api.sourceFor(name),null);});
test('explicit opt-out, reduced-motion and motion-off contexts never request media',()=>{for(const options of [{search:'?hdmotion=0'},{reduced:true}]){const {api,node,videos}=setup(options);assert.equal(api.attach(node,'Clefable'),false);assert.equal(videos.length,0);}const {api,node,videos}=setup();assert.equal(api.attach(node,'Clefable',{motion:false}),false);assert.equal(videos.length,0);});
test('still is kept until valid playback; swap releases decoder and wrong dimensions fall back',()=>{const {api,node,videos,classes,timers}=setup();assert.equal(api.attach(node,'Clefable'),true);assert.equal(node.dataset.hdMotion,'loading');assert.equal(classes.has('lm-hd-playing'),false);videos[0].fire('playing');assert.equal(node.dataset.hdMotion,'playing');assert.equal(classes.has('lm-hd-playing'),true);assert.equal(timers.size,0);assert.equal(api.attach(node,'Mega Lopunny'),true);assert.equal(videos[0].removed,true);assert.equal(videos[0].unloaded,true);assert.equal(videos[0].paused,true);assert.equal(classes.has('lm-hd-playing'),false);videos[0].fire('error');assert.equal(node.dataset.hdMotion,'loading');videos[1].fire('playing');assert.equal(node.dataset.hdMotion,'unavailable');assert.equal(videos[1].removed,true);assert.equal(classes.has('lm-hd-playing'),false);});
test('timeout, unsupported Pokémon and closing return immediately to still art',()=>{const {api,node,videos,timers}=setup();api.attach(node,'Clefable');[...timers.values()][0]();assert.equal(node.dataset.hdMotion,'unavailable');assert.equal(videos[0].removed,true);api.attach(node,'Clefable');api.stop();assert.equal(node.dataset.hdMotion,'still');assert.equal(videos[1].removed,true);assert.equal(api.attach(node,'Mega Garchomp'),false);assert.equal(videos.length,2);});

test('normal navigation cannot animate a non-broadcast portrait',()=>{const {api,node,videos}=setup({broadcast:false});assert.equal(api.attach(node,'Clefable'),false);assert.equal(videos.length,0);});
test('standard stats UI has no HD video hooks',()=>{const stats=readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8');assert.doesNotMatch(stats,/LaminaHdMotion|lm-hd-video/);});

test('expanded broadcast candidates use original source URLs and native dimensions',()=>{const {api}=setup();for(const [name,w,h] of [['Glimmora',596,677],['Corviknight',989,841],['Genesect',546,733],['Sylveon',384,579]]){const s=api.sourceFor(name);assert.equal(s.width,w);assert.equal(s.height,h);assert.match(s.url,/^https:\/\/images\.wikidexcdn\.net\/.*\.webm$/);}assert.equal(api.sourceFor('Genesect-Douse'),null);assert.equal(api.sourceFor('Glimmora-Shiny'),null);});

test('plain workspace URL animates a supported broadcast portrait; fallback states are inspectable',()=>{const {api,node,videos}=setup({search:'?league=example'});assert.equal(api.attach(node,'Clefable'),true);assert.equal(videos.length,1);videos[0].fire('playing');assert.equal(node.dataset.hdMotion,'playing');api.stop();assert.equal(api.attach(node,'Mega Garchomp'),false);assert.equal(node.dataset.hdMotion,'unsupported');});

test('highlight-match priority candidates preserve exact forms',()=>{const {api}=setup();assert.equal(api.sourceFor('Kommo-o').width,721);assert.equal(api.sourceFor('Tornadus-Therian').height,738);assert.equal(api.sourceFor('Tornadus Therian').width,916);for(const name of ['Tornadus','Tornadus-Incarnate','Tornadus-Therian-Shiny','Kommo-o-Shiny','Glimmora-Mega'])assert.equal(api.sourceFor(name),null);});

test('Week 3 highlight-match coverage is exact and unsupported forms stay static',()=>{const {api}=setup();const available=['Clefable','Corviknight','Cinccino','Spidops','Arctozolt','Skeledirge','Mega Lopunny','Tornadus-Therian','Genesect','Landorus','Glimmora','Komala','Leavanny','Sylveon','Arcanine','Slowking','Zarude','Mega Garchomp Z','Dugtrio','Mega Crabominable','Weezing','Slowbro'];const pending=['Mega Garchomp','Crabominable'];for(const name of available){const s=api.sourceFor(name);assert.ok(s,name);assert.ok(Math.max(s.width,s.height)>=512,name);}for(const name of [...pending,'Landorus-Therian','Landorus-Shiny','Dugtrio-Alola','Weezing-Galar','Zarude-Dada','Arcanine-Hisui'])assert.equal(api.sourceFor(name),null,name);assert.equal(api.sourceFor('Landorus-Incarnate'),api.sourceFor('Landorus'));});

test('Scarlet/Violet candidates use exact normal forms and source-listed native dimensions',()=>{const {api}=setup();for(const [name,w,h] of [['Arcanine',1517,2082],['Slowking',1362,2150],['Zarude',1152,1212]]){const s=api.sourceFor(name);assert.equal(s.width,w);assert.equal(s.height,h);assert.match(s.url,/_EP\.webm$/);}for(const name of ['Arcanine-Hisui','Slowking-Galar','Zarude-Dada','Arcanine-Shiny','Slowking-Shiny','Zarude-Shiny'])assert.equal(api.sourceFor(name),null);});

test('five final forms have exact verified WebP mappings, never aliases to base or other mega forms',()=>{const {api}=setup();for(const [name,id,game] of [['Mega Garchomp Z',10309,'champions'],['Mega Crabominable',10315,'champions'],['Dugtrio',51,'scarlet-violet'],['Weezing',110,'scarlet-violet'],['Slowbro',80,'champions']]){const s=api.sourceFor(name);assert.equal(s.kind,'webp');assert.equal(s.width,512);assert.equal(s.height,512);assert.ok(s.frames>1);assert.ok(s.bytes<5000000);assert.equal(s.url,'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/'+game+'/'+id+'.webp');}assert.equal(api.sourceFor('Mega Garchomp Z'),api.sourceFor('Garchomp-Mega-Z'));assert.equal(api.sourceFor('Mega Crabominable'),api.sourceFor('Crabominable-Mega'));for(const name of ['Mega Garchomp','Garchomp','Crabominable','Slowbro-Galar','Mega Slowbro','Dugtrio-Alola','Weezing-Galar'])assert.equal(api.sourceFor(name),null,name);});
test('native WebP stays hidden until load, validates size, releases on swap and ignores stale callbacks',()=>{const {api,node,images,videos,classes}=setup();assert.equal(api.attach(node,'Mega Garchomp Z'),true);assert.equal(images.length,1);assert.equal(videos.length,0);assert.equal(node.dataset.hdMotion,'loading');images[0].fire('load');assert.equal(node.dataset.hdMotion,'playing');assert.equal(classes.has('lm-hd-playing'),true);assert.equal(api.attach(node,'Clefable'),true);assert.equal(images[0].removed,true);assert.equal(images[0].src,undefined);images[0].fire('load');assert.equal(node.dataset.hdMotion,'loading');videos[0].fire('playing');assert.equal(node.dataset.hdMotion,'playing');api.attach(node,'Weezing');assert.equal(videos[0].removed,true);images[1].naturalWidth=128;images[1].fire('load');assert.equal(node.dataset.hdMotion,'unavailable');assert.equal(images[1].removed,true);assert.equal(classes.has('lm-hd-playing'),false);});
test('native WebP honours reduced motion, scope, hidden tab, and timeout',()=>{for(const options of [{search:'?hdmotion=0'},{reduced:true},{broadcast:false}]){const {api,node,images}=setup(options);assert.equal(api.attach(node,'Slowbro'),false);assert.equal(images.length,0);}const {api,node,images,document,listeners,timers}=setup();api.attach(node,'Slowbro');images[0].fire('load');document.hidden=true;listeners.get('visibilitychange')();assert.equal(images[0].src,undefined);assert.equal(node.dataset.hdMotion,'still');document.hidden=false;listeners.get('visibilitychange')();assert.ok(images[0].src);[...timers.values()][0]();assert.equal(node.dataset.hdMotion,'unavailable');assert.equal(images[0].removed,true);});

test('bounded warm pool reuses the exact native element on first open',()=>{
 const {api,node,videos,images}=setup();
 assert.equal(api.warm(['Mega Garchomp Z','Clefable','Mega Lopunny','Slowbro']),3);
 assert.equal(videos.length,2);assert.equal(images.length,1);
 images[0].complete=true;
 assert.equal(api.attach(node,'Mega Garchomp Z'),true);assert.equal(images.length,1);assert.equal(node.video,images[0]);assert.equal(node.dataset.hdMotion,'playing');
 assert.equal(api.attach(node,'Clefable'),true);assert.equal(videos.length,2);assert.equal(node.video,videos[0]);videos[0].fire('playing');assert.equal(node.dataset.hdMotion,'playing');
 api.stop();assert.ok(videos.every(v=>v.removed));assert.ok(images[0].removed);
});
test('new warm priority releases obsolete media, opt-outs never preload',()=>{
 const {api,videos}=setup();api.warm(['Clefable','Mega Lopunny']);api.warm(['Glimmora']);assert.equal(videos[0].removed,true);assert.equal(videos[1].removed,true);assert.equal(videos.length,3);api.stop();
 for(const options of [{search:'?hdmotion=0'},{search:'?hdwarm=0'},{reduced:true}]){const x=setup(options);assert.equal(x.api.warm(['Clefable']),0);assert.equal(x.videos.length,0);}
});
test('two scouting portraits and one card use isolated slots, arbitrary contexts rejected',()=>{
 const {api,node,videos,images}=setup();
 function scout(){return {...node,dataset:{},classList:{add(){},remove(){}},closest:s=>s==='.bd-desk .bd-scout-art'?{}:null};}
 const a=scout(),b=scout();
 assert.equal(api.attach(a,'Mega Garchomp Z',{slot:'scout-0'}),true);assert.equal(api.attach(b,'Slowbro',{slot:'scout-1'}),true);
 images[0].fire('load');images[1].fire('load');assert.equal(a.dataset.hdMotion,'playing');assert.equal(b.dataset.hdMotion,'playing');
 assert.equal(api.attach(node,'Clefable'),true);videos[0].fire('playing');
 api.stop('spotlight');assert.equal(videos[0].removed,true);assert.equal(a.dataset.hdMotion,'playing');assert.equal(b.dataset.hdMotion,'playing');
 assert.equal(api.attach(a,'Clefable',{slot:'scout-2'}),false);assert.equal(api.attach(node,'Clefable',{slot:'scout-0'}),false);
 api.stop();assert.ok(images.every(x=>x.removed));
});

test('story and highlight slots are scoped and replace previous scene media, not the player card',()=>{
 const {api,node,images,videos}=setup();
 const target=selector=>({...node,dataset:{},classList:{add(){},remove(){}},closest:s=>s===selector?{}:null});
 const story=target('.bd-desk .bs-slide [data-story-motion]'),highlight=target('.bd-desk .lg-motion-ace');
 assert.equal(api.attach(story,'Mega Garchomp Z',{slot:'story-0'}),true);images[0].fire('load');
 assert.equal(api.attach(node,'Clefable'),true);videos[0].fire('playing');
 assert.equal(api.attach(highlight,'Slowbro',{slot:'highlight-0'}),true);assert.equal(images[0].removed,true);assert.equal(story.dataset.hdMotion,'still');assert.equal(node.dataset.hdMotion,'playing');
 images[1].fire('load');assert.equal(highlight.dataset.hdMotion,'playing');
 assert.equal(api.attach(highlight,'Slowbro',{slot:'story-1'}),false);
 api.stop();assert.equal(images[1].removed,true);assert.equal(videos[0].removed,true);
});

test('recording warmup never decodes hidden WebP and keeps only one paused video',()=>{
 const {api,node,images,videos}=setup();
 api.warm(['Mega Garchomp Z','Clefable','Mega Lopunny']);assert.equal(images.length,1);assert.equal(videos.length,2);
 api.recordingReady();assert.equal(images[0].removed,true);
 api.warm(['Slowbro','Mega Lopunny','Clefable'],{recording:true});assert.equal(images.length,1);assert.equal(videos[0].removed,true);assert.equal(videos.length,2);
 api.attach(node,'Mega Lopunny');assert.equal(videos.length,2);api.stopScene();assert.equal(videos[1].removed,undefined);api.stop();
});
