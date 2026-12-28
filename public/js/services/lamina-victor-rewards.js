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
 const [bg,panel,text,accent]=key==='ideals'?['#090a0c','#191b1f','#f4f5f7','#f4ff00']:reward.palette,extra={
  truth:{panelAlt:'#dce2e8',border:'#b8c1ca',textDim:'#525b65',accentText:'#ffffff',accent2:'#c72743'},
  ideals:{panelAlt:'#24262b',border:'#393c43',textDim:'#b8bdc5',accentText:'#101114',accent2:'#faff84'},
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
// Approved original abstract artwork: four equal horizontal strips, in reward order.
const BANNER_ART='/images/victor/banner-atlas-v1.webp';
const BANNER_ROWS=Object.freeze({truth:0,ideals:1,corruption:2,mastery:3});
let bannerAtlas=null;
function paintRewardBanner(canvas,key){
 const ctx=canvas.getContext('2d'),row=BANNER_ROWS[key];
 if(!ctx||!Object.hasOwn(BANNER_ROWS,key))return;
 const w=canvas.width,h=canvas.height,palette=REWARDS[key].palette;
 // A quiet fallback is visible immediately, even if the artwork cannot load.
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,palette[0]);g.addColorStop(1,palette[1]);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 if(typeof global.Image!=='function')return;
 const draw=()=>{
  const iw=bannerAtlas.naturalWidth,ih=bannerAtlas.naturalHeight;
  if(!iw||!ih)return;
  const strip=ih/4,sy=Math.ceil(row*strip)+2,sh=Math.floor((row+1)*strip)-sy-2;
  // Cover the canvas with the selected strip; never stretch or leak adjacent artwork.
  const sw=Math.min(iw,sh*w/h),sourceHeight=Math.min(sh,iw*h/w);
  ctx.drawImage(bannerAtlas,(iw-sw)/2,sy+(sh-sourceHeight)/2,sw,sourceHeight,0,0,w,h);
 };
 if(!bannerAtlas){bannerAtlas=new global.Image();bannerAtlas.decoding='async';bannerAtlas.addEventListener('load',draw,{once:true});bannerAtlas.src=BANNER_ART;}
 else if(bannerAtlas.complete&&bannerAtlas.naturalWidth)draw();
 else bannerAtlas.addEventListener('load',draw,{once:true});
}

const KEYS=Object.freeze([...PATHS,'mastery']);
function themePalette(id){const key=PATHS.find(k=>id==='victor-theme-'+k);if(!key)return null;return {...workspaceRewardPalette(key),id,group:'Earned'};}
function bannerKey(id){return KEYS.find(k=>id==='victor-banner-'+k)||null;}
function crestNode(key,{large=false}={}){if(!KEYS.includes(key))return null;const c=document.createElement('canvas');c.className=large?'victor-cosmetic-crest-large':'victor-cosmetic-crest';c.width=large?140:96;c.height=c.width;c.setAttribute('role','img');c.setAttribute('aria-label',REWARDS[key].crest);c.title=REWARDS[key].crest;paintRewardCrest(c,key);return c;}
function bannerNode(key){if(!KEYS.includes(key))return null;const c=document.createElement('canvas');c.className='victor-cosmetic-banner';c.width=840;c.height=240;c.setAttribute('role','img');c.setAttribute('aria-label',REWARDS[key].banner);paintRewardBanner(c,key);return c;}
global.LaminaVictorRewards=Object.freeze({PATHS,KEYS,REWARDS,workspaceRewardPalette,themePalette,bannerKey,paintRewardCrest,paintRewardBanner,crestNode,bannerNode});
})(globalThis);
