/* Lamina Grid: fixed 16:9 stage and deterministic editorial identity. */
(function(){
'use strict';
const W=1920,H=1080,LEAN=Math.tan(14*Math.PI/180),INK='#07090d',PAPER='#f2f0ea',SCENE_END=10.5,HOLD=12,PACE=HOLD/SCENE_END;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),mix=(a,b,t)=>a+(b-a)*t;
const progress=(t,a,b)=>clamp((t-a)/(b-a),0,1);
const expoOut=t=>t===0?0:t===1?1:1-Math.pow(2,-10*t);
const glide=t=>t<.5?8*t*t*t*t:1-Math.pow(-2*t+2,4)/2;
const markers=Object.freeze([{t:0,name:'Slate'},{t:.5,name:'Seam ignition'},{t:.85,name:'Shutter open'},{t:.9,name:'Home ace'},{t:3.4,name:'Whip'},{t:3.9,name:'Away ace'},{t:6,name:'Grid pullback'},...[6.5,7,7.5,8,8.5].map((t,i)=>({t,name:'Start light '+(i+1)})),{t:9,name:'Lights out'},{t:9,name:'Stat plates'},{t:10,name:'VS lock'},{t:SCENE_END,name:'Hold'}].map(m=>({...m,t:m.t*PACE})));
function hue(hex){const s=String(hex||'').match(/^#([0-9a-f]{6})$/i);if(!s)return [215,.6];const a=parseInt(s[1],16),r=(a>>16)/255,g=((a>>8)&255)/255,b=(a&255)/255,M=Math.max(r,g,b),m=Math.min(r,g,b),d=M-m,L=(M+m)/2;let h=0;if(d)h=M===r?((g-b)/d)%6:M===g?(b-r)/d+2:(r-g)/d+4;return [(h*60+360)%360,d?d/(1-Math.abs(2*L-1)):0];}
function palette(a,b){const [h,s]=hue(a),[h2,s2]=hue(b);const one=(h,s)=>({accent:'hsl('+h+' '+Math.round(clamp(s,.55,.9)*100)+'% 55%)',field:'hsl('+h+' '+Math.round(Math.min(s,.6)*100)+'% 11%)',word:'hsl('+h+' '+Math.round(Math.min(s,.45)*100)+'% 19%)'});const home=one(h,s),away=one(h2,s2);if(Math.min(Math.abs(h-h2),360-Math.abs(h-h2))<35){away.field='#12161c';away.word='#242b34';}return [home,away];}
const seam=y=>960+(540-y)*LEAN;
window.LaminaGridTokens={W,H,LEAN,INK,PAPER,HOLD,SCENE_END,PACE,clamp,mix,progress,expoOut,glide,markers,palette,seam};
})();