/* Original Victor cosmetics. Public art and palette metadata only: no quest engine, validation, or ownership information. */
(function(global){
const PATHS=['truth','ideals','corruption'];
const REWARDS=Object.freeze({
 truth:{name:'The Unbroken Reflection',crest:'Prism of Truth',banner:'A Clear Dawn',theme:'Whitefire',title:'Witness of Truth',relic:'The First Reflection',palette:['#f7f8fa','#e7ebef','#292d35','#ad2034'],description:'Ceremonial white enamel, silver engraving and crimson inlays.'},
 ideals:{name:'The Living Promise',crest:'Compass of Ideals',banner:'Beyond the Horizon',theme:'Black Voltage',title:'Bearer of Ideals',relic:'The Living Promise',palette:['#0c0d0e','#1c1e21','#f7f8f9','#f4f43b'],description:'Deep graphite, carbon-ceramic panels and precise electric-yellow detailing.'},
 corruption:{name:'The Fractured Crown',crest:'Crown of the Hollow',banner:'Embers of the Hollow',theme:'Glacial Alloy',title:'Keeper of the Fracture',relic:'The Fractured Seal',palette:['#343b42','#56616b','#f7f9fb','#eff4f6'],description:'Brushed gunmetal, etched frost-white facets and polished metallic edges.'},
 mastery:{name:'The Whole Reflection',crest:'Triune Relic',banner:'Where the Paths Meet',theme:null,title:'Victor Unbound',relic:'The Victor’s Sorrow',palette:['#20262c','#333b44','#f3f5f7','#d7dee3'],description:'The three paths joined in one keepsake. An exclusive crest, banner and title for collecting every path.'}
});
// Full workspace palette adapter, kept in the same manifest as the artwork.
// The caller must authorize the preview; these are never entitlement grants.
function workspaceRewardPalette(key){
 const reward=REWARDS[key];if(!reward?.theme||!PATHS.includes(key))return null;
 // Black Voltage's workspace finish is independent of its existing crest/banner art.
 const [bg,panel,text,accent]=key==='ideals'?['#08090b','#14161a','#f4f5f7','#ffe42b']:reward.palette,extra={
  truth:{panelAlt:'#dce2e8',border:'#b8c1ca',textDim:'#525b65',accentText:'#ffffff',accent2:'#c72743'},
  ideals:{panelAlt:'#22242a',border:'#40434b',textDim:'#b8bdc5',accentText:'#101114',accent2:'#fff176'},
  corruption:{panelAlt:'#606c77',border:'#8d99a3',textDim:'#e2e8eb',accentText:'#343b42',accent2:'#cdd6de'}
 }[key];
 return {id:'victor-preview-'+key,name:reward.theme,group:'Site admin preview',edition:key,description:reward.description,bg,panel,text,accent,...extra};
}
const crimson='#e24756',voltage='#f4f43b',frost='#e1e8ed';
function path(ctx,points,fill,stroke,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}}
function line(ctx,points,color,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function circle(ctx,x,y,r,color,w=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();}
function emblem(ctx,key,cx,cy,r){
 const {palette:[bg,panel,ink,accent]}=REWARDS[key];ctx.save();ctx.translate(cx,cy);ctx.scale(r/68,r/68);
 const grad=ctx.createLinearGradient(-50,-58,53,64);grad.addColorStop(0,panel);grad.addColorStop(1,bg);
 if(key==='truth'){
  path(ctx,[[0,-66],[48,-31],[48,31],[0,66],[-48,31],[-48,-31]],grad,accent,3);
  path(ctx,[[0,-47],[31,0],[0,47],[-31,0]],'#f9fafb',accent,2);
  path(ctx,[[0,-47],[0,0],[-31,0]],'#c4cbd3');path(ctx,[[0,-47],[31,0],[0,0]],'#ffffff');
  path(ctx,[[0,0],[31,0],[0,47]],'#c72743');path(ctx,[[0,0],[0,47],[-31,0]],'#e4e8ec');
  line(ctx,[[0,-59],[0,59]],'#e24756',1);
  for(const side of [-1,1])line(ctx,[[side*36,-24],[side*42,0],[side*36,24]],accent,2);
 }else if(key==='ideals'){
  path(ctx,[[0,-66],[51,-43],[60,12],[34,47],[0,66],[-34,47],[-60,12],[-51,-43]],grad,accent,3);
  circle(ctx,0,0,39,'#b9b927',1.5);circle(ctx,0,0,32,'#555a38',1);
  path(ctx,[[0,-49],[11,-10],[43,1],[13,10],[0,49],[-13,10],[-43,1],[-11,-10]],'#f4f43b',accent,2);
  path(ctx,[[0,-49],[11,-10],[0,0]],'#ffffab');path(ctx,[[0,0],[13,10],[0,49]],'#b7b926');
  for(const side of [-1,1]){line(ctx,[[side*15,33],[side*36,18],[side*52,-9]],accent,3);line(ctx,[[side*15,43],[side*42,29]],'#ffff89',2);}
 }else if(key==='corruption'){
  path(ctx,[[0,-65],[38,-52],[58,-13],[47,38],[0,66],[-43,39],[-59,-9],[-39,-51]],grad,accent,2.5);
  for(let i=0;i<6;i++){const a=i*Math.PI/3-.65,b=a+.70;ctx.beginPath();ctx.arc(0,0,43,a,b);ctx.lineWidth=5;ctx.strokeStyle=i%2?'#a1adb7':'#eff4f6';ctx.stroke();}
  path(ctx,[[0,-39],[23,-10],[12,29],[0,41],[-21,15],[-14,-18]],'#bcc6ce',accent,1.5);
  path(ctx,[[0,-39],[7,-7],[-9,5],[-14,-18]],'#ffffff');path(ctx,[[7,-7],[23,-10],[12,29],[-4,15]],'#79858f');
  line(ctx,[[-16,-42],[-3,-18],[-9,5],[15,11],[4,40]],'#343b42',3);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.3;path(ctx,[[Math.cos(a)*49,Math.sin(a)*49],[Math.cos(a+.11)*58,Math.sin(a+.11)*58],[Math.cos(a+.22)*49,Math.sin(a+.22)*49]],accent);}
 }else{
  path(ctx,[[0,-67],[55,-34],[55,34],[0,67],[-55,34],[-55,-34]],grad,accent,3);
  [crimson,voltage,frost].forEach((c,i)=>{ctx.save();ctx.rotate(i*Math.PI*2/3);path(ctx,[[0,-51],[24,-12],[0,15],[-24,-12]],c,ink,1.2);ctx.restore();});
  path(ctx,[[0,-15],[13,7],[0,22],[-13,7]],'#f5f8fa',accent,2);circle(ctx,0,0,49,'#c8d1d7',1);
 }
 ctx.restore();
}
function paintRewardCrest(canvas,key){const ctx=canvas.getContext('2d');if(!ctx||!REWARDS[key])return;ctx.clearRect(0,0,canvas.width,canvas.height);emblem(ctx,key,canvas.width/2,canvas.height/2,Math.min(canvas.width,canvas.height)*.46);}
function paintRewardBanner(canvas,key){
 const ctx=canvas.getContext('2d');if(!ctx||!REWARDS[key])return;const w=canvas.width,h=canvas.height,{palette:[bg,panel,ink,accent]}=REWARDS[key];
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,bg);g.addColorStop(.5,panel);g.addColorStop(1,bg);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const glow=ctx.createRadialGradient(w/2,h*.52,8,w/2,h*.52,w*.45);glow.addColorStop(0,accent+'46');glow.addColorStop(1,bg+'00');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 if(key==='truth'){
  for(let side of [-1,1])for(let j=0;j<6;j++){const x=w/2+side*(130+j*44);path(ctx,[[x,h*.08],[x+side*46,h*.37],[x+side*31,h*.96],[x-side*14,h*.78]],j%2?accent+'12':ink+'0d',accent+'45',1);line(ctx,[[x+side*5,h*.12],[x+side*24,h*.48],[x-side*10,h*.91]],ink+'45',1);}
  for(let i=0;i<4;i++){line(ctx,[[0,h*.61+i*13],[w*.5,h*.54+i*6],[w,h*.61+i*13]],accent+(i===0?'b0':'42'),i===0?2.5:1);}for(const side of [-1,1])path(ctx,[[w/2+side*132,h*.84],[w/2+side*223,h*.25],[w/2+side*200,h*.76],[w/2+side*315,h*.1]],accent+'36',accent+'70',1);
 }else if(key==='ideals'){
  for(let j=0;j<7;j++){const y=h*.25+j*19;line(ctx,[[-25,y],[w*.16,y-22],[w*.23,y+15],[w*.34,y-37],[w*.43,y-12],[w*.55,y-44],[w*.63,y-5],[w*.76,y-42],[w+25,y-20]],accent+(j%3===0?'a0':'35'),j%3===0?2.5:1);}
  for(let j=0;j<7;j++){const x=w*.1+j*w*.13;line(ctx,[[x,h*.94],[x+110,h*.18]],accent+'29',1);}
 }else if(key==='corruption'){
  for(let j=0;j<18;j++){const side=j%2?-1:1,x=w/2+side*(142+(j*61)%310),y=20+(j*47)%(h-28),len=18+(j*13)%42;path(ctx,[[x,y-len],[x+side*len,y],[x-side*8,y+len]],j%3===0?accent+'7e':accent+'25',accent+'46',1);}
  for(let j=0;j<5;j++){const side=j%2?1:-1;line(ctx,[[w/2+side*120,0],[w/2+side*(175+j*30),h*.42],[w/2+side*(160+j*42),h*.8],[w/2+side*(240+j*35),h]],frost+'39',1.2);}
 }else{
  [crimson,voltage,frost].forEach((c,j)=>{for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(0,h*(.18+j*.27)+i*7);ctx.bezierCurveTo(w*.32,h*(.18+j*.27),w*.42,h*.54,w*.5,h*.5);ctx.bezierCurveTo(w*.65,h*.56,w*.76,h*(.82-j*.27),w,h*(.82-j*.27)+i*8);ctx.strokeStyle=c+'72';ctx.lineWidth=i===0?3:1;ctx.stroke();}});
 }
 // Fine, restrained engraving and an original central emblem.
 for(let i=0;i<110;i++){const x=(i*73+17)%w,y=(i*43+11)%h;ctx.fillStyle=accent+(i%7===0?'70':'21');ctx.fillRect(x,y,i%7===0?2:1,i%7===0?2:1);}
 circle(ctx,w/2,h/2,h*.42,accent+'58',1);circle(ctx,w/2,h/2,h*.44,accent+'25',1);
 emblem(ctx,key,w/2,h/2,h*.38);
 ctx.strokeStyle=accent+'75';ctx.lineWidth=1;ctx.strokeRect(8.5,8.5,w-17,h-17);ctx.strokeStyle=accent+'30';ctx.strokeRect(13.5,13.5,w-27,h-27);
}

const KEYS=Object.freeze([...PATHS,'mastery']);
function themePalette(id){const key=PATHS.find(k=>id==='victor-theme-'+k);if(!key)return null;return {...workspaceRewardPalette(key),id,group:'Earned'};}
function bannerKey(id){return KEYS.find(k=>id==='victor-banner-'+k)||null;}
function crestNode(key,{large=false}={}){if(!KEYS.includes(key))return null;const c=document.createElement('canvas');c.className=large?'victor-cosmetic-crest-large':'victor-cosmetic-crest';c.width=large?140:96;c.height=c.width;c.setAttribute('role','img');c.setAttribute('aria-label',REWARDS[key].crest);c.title=REWARDS[key].crest;paintRewardCrest(c,key);return c;}
function bannerNode(key){if(!KEYS.includes(key))return null;const c=document.createElement('canvas');c.className='victor-cosmetic-banner';c.width=840;c.height=240;c.setAttribute('role','img');c.setAttribute('aria-label',REWARDS[key].banner);paintRewardBanner(c,key);return c;}
global.LaminaVictorRewards=Object.freeze({PATHS,KEYS,REWARDS,workspaceRewardPalette,themePalette,bannerKey,paintRewardCrest,paintRewardBanner,crestNode,bannerNode});
})(globalThis);
