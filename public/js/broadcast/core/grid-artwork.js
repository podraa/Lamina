/* Alpha-normalised source artwork. No cross-origin canvas reads without CORS. */
(function(){
'use strict';
const cache=new Map(),LIMIT=48,MAX=1024;
function canvas(w,h){const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;}
function analyseAlpha(bytes,w,h){
 let minX=w,minY=h,maxX=-1,maxY=-1,mass=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=bytes[(y*w+x)*4+3];if(a<=12)continue;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);mass+=a/255;}
 if(maxX<0)return null;
 const bw=maxX-minX+1,bh=maxY-minY+1;let foot=0,lowerMass=0,lowestMin=w,lowestMax=-1;
 for(let y=Math.max(minY,Math.floor(maxY-bh*.25));y<=maxY;y++)for(let x=minX;x<=maxX;x++){const a=bytes[(y*w+x)*4+3]/255;if(a<=12/255)continue;lowerMass+=a;foot+=x*a;if(y>=maxY-bh*.05){lowestMin=Math.min(lowestMin,x);lowestMax=Math.max(lowestMax,x);}}
 return {x:minX,y:minY,w:bw,h:bh,mass,anchor:lowerMass?Math.max(.12,Math.min(.88,(foot/lowerMass-minX)/bw)):.5,hover:(lowestMax-lowestMin+1)/bw<.15&&lowerMass/mass<.08};
}
// A small alpha-weighted color descriptor, sampled from actual artwork.
function appearance(p,w,h){let r=0,g=0,b=0,weight=0;const stride=Math.max(1,Math.floor(Math.sqrt(w*h/1600)));for(let y=0;y<h;y+=stride)for(let x=0;x<w;x+=stride){const i=(y*w+x)*4,a=p[i+3]/255;if(a<.65)continue;const hi=Math.max(p[i],p[i+1],p[i+2]),lo=Math.min(p[i],p[i+1],p[i+2]),v=a*(.25+(hi-lo)/255);r+=p[i]*v;g+=p[i+1]*v;b+=p[i+2]*v;weight+=v;}return weight?[r/weight/255,g/weight/255,b/weight/255]:[.5,.5,.5];}
function prepare(img,name){
 const scale=Math.min(1,MAX/Math.max(img.naturalWidth,img.naturalHeight)),full=canvas(img.naturalWidth*scale,img.naturalHeight*scale),ctx=full.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(img,0,0,full.width,full.height);
 const raw=ctx.getImageData(0,0,full.width,full.height),a=analyseAlpha(raw.data,full.width,full.height);
 if(!a)throw Error('Empty artwork');
 const cropped=canvas(a.w,a.h),c=cropped.getContext('2d',{willReadFrequently:true});
 c.drawImage(full,a.x,a.y,a.w,a.h,0,0,a.w,a.h);
 // Clean only low-alpha edge contamination, preserving fine details.
 const pixels=c.getImageData(0,0,a.w,a.h),p=pixels.data,copy=new Uint8ClampedArray(p);
 for(let y=1;y<a.h-1;y++)for(let x=1;x<a.w-1;x++){const i=(y*a.w+x)*4;if(p[i+3]<=12){p[i+3]=0;continue;}if(p[i+3]>=200)continue;let best=i;for(const j of [i-4,i+4,i-a.w*4,i+a.w*4])if(copy[j+3]>copy[best+3])best=j;if(copy[best+3]>215){for(let k=0;k<3;k++)p[i+k]=Math.round(.35*copy[i+k]+.65*copy[best+k]);}}
 c.putImageData(pixels,0,0);
 // Mild shared directional grade; retain the artwork's baked lighting.
 c.globalCompositeOperation='source-atop';const grade=c.createLinearGradient(0,0,a.w*.8,a.h);grade.addColorStop(0,'rgba(234,242,255,.05)');grade.addColorStop(.65,'rgba(0,0,0,0)');grade.addColorStop(1,'rgba(7,9,13,.18)');c.fillStyle=grade;c.fillRect(0,0,a.w,a.h);c.globalCompositeOperation='source-over';
 const silhouette=canvas(a.w,a.h),s=silhouette.getContext('2d');s.drawImage(cropped,0,0);s.globalCompositeOperation='source-in';s.fillStyle='#05070b';s.fillRect(0,0,a.w,a.h);
 const rear=canvas(a.w,a.h),r=rear.getContext('2d');r.filter='brightness(.83) saturate(.16) contrast(.88)';r.drawImage(cropped,0,0);r.filter='none';r.globalCompositeOperation='destination-in';const veil=r.createLinearGradient(0,0,0,a.h);veil.addColorStop(0,'rgba(255,255,255,.84)');veil.addColorStop(.35,'rgba(255,255,255,.76)');veil.addColorStop(.68,'rgba(255,255,255,.42)');veil.addColorStop(1,'rgba(255,255,255,0)');r.fillStyle=veil;r.fillRect(0,0,a.w,a.h);r.globalCompositeOperation='source-over';
 // Reflections are prepared once, not recomposited per frame.
 const reflection=canvas(a.w,a.h),rc=reflection.getContext('2d');rc.translate(0,a.h);rc.scale(1,-1);rc.drawImage(cropped,0,0);rc.setTransform(1,0,0,1,0,0);rc.globalCompositeOperation='destination-in';const fade=rc.createLinearGradient(0,0,0,a.h);fade.addColorStop(0,'rgba(255,255,255,.9)');fade.addColorStop(.7,'rgba(255,255,255,0)');rc.fillStyle=fade;rc.fillRect(0,0,a.w,a.h);
 const hoverOverride=/tornadus|landorus|thundurus|rotom|magnemite|magneton|magnezone|genesect.*drive/i.test(name);
 return {image:cropped,rear,silhouette,reflection,w:a.w,h:a.h,mass:a.mass,appearance:appearance(p,a.w,a.h),anchor:a.anchor,hover:a.hover||hoverOverride,sourceHeight:img.naturalHeight*(a.h/full.height),missing:false};
}
function placeholder(){return {image:null,w:340,h:420,mass:80000,anchor:.5,hover:false,sourceHeight:420,missing:true};}
function load(url,name){if(cache.has(url))return cache.get(url);const work=new Promise((resolve,reject)=>{const img=new Image();if(!url.startsWith('data:')&&!url.startsWith('blob:'))img.crossOrigin='anonymous';const timer=setTimeout(()=>{img.onload=img.onerror=null;reject(Error('Artwork timeout'));},3500);img.onload=()=>{clearTimeout(timer);try{resolve(prepare(img,name));}catch(e){reject(e);}};img.onerror=()=>{clearTimeout(timer);reject(Error('Artwork unavailable'));};img.src=url;});cache.set(url,work);work.catch(()=>{if(cache.get(url)===work)cache.delete(url);});if(cache.size>LIMIT)cache.delete(cache.keys().next().value);return work;}
async function acquire(urls,name){for(const url of [...new Set(urls||[])].filter(Boolean).slice(0,4)){try{return await load(url,name);}catch{}}return placeholder();}
// Animated sources are optional. Decode a bounded sequence once, then
// sample by timeline time. Canvas drawImage(HTMLImageElement) does not
// reliably expose GIF animation frames.
const motionCache=new Map(),MOTION_LIMIT=8;
// Decode indexed GIF frames with bounded memory, without asynchronous
// WebCodecs tasks. GIF sprites use a stable transparent logical canvas.
function gifFrames(bytes){
 const d=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 if(d.length<13||d.length>4*1024*1024||!/^GIF8[79]a$/.test(String.fromCharCode(...d.subarray(0,6))))return null;
 let p=6;
 const byte=()=>{if(p>=d.length)throw Error('Truncated GIF');return d[p++];};
 const word=()=>byte()|(byte()<<8);
 const take=n=>{if(p+n>d.length)throw Error('Truncated GIF');const v=d.subarray(p,p+n);p+=n;return v;};
 const blocks=()=>{const parts=[];let len=0;for(;;){const n=byte();if(!n)break;parts.push(take(n));len+=n;}const out=new Uint8Array(len);let o=0;for(const part of parts){out.set(part,o);o+=part.length;}return out;};
 const w=word(),h=word(),flags=byte();byte();byte();
 if(!w||!h||w>512||h>512)return null;
 const global=flags&128?take(3*(2<<(flags&7))):null;
 const rgba=new Uint8ClampedArray(w*h*4),frames=[];
 let delay=100,disposal=0,transparent=-1,duration=0,count=0,totalPixels=0,ended=false;
 function lzw(data,min,expected){
  if(min<2||min>8)throw Error('Invalid LZW code size');
  const clear=1<<min,end=clear+1,prefix=new Uint16Array(4096),suffix=new Uint8Array(4096),stack=new Uint8Array(4097),out=new Uint8Array(expected);
  let size=min+1,next=end+1,prev=-1,first=0,bit=0,offset=0;
  while(bit+size<=data.length*8){
   const pos=bit>>3,codeBits=(data[pos]||0)|((data[pos+1]||0)<<8)|((data[pos+2]||0)<<16);let code=(codeBits>>(bit&7))&((1<<size)-1);bit+=size;
   if(code===clear){size=min+1;next=end+1;prev=-1;continue;}
   if(code===end)break;
   const original=code;let top=0;
   if(code===next&&prev>=0){stack[top++]=first;code=prev;}
   else if(code>=next)throw Error('Invalid GIF dictionary code');
   while(code>=clear){if(code>=next||top>=4096)throw Error('Invalid GIF dictionary chain');stack[top++]=suffix[code];code=prefix[code];}
   first=code;stack[top++]=first;
   while(top){if(offset>=expected)throw Error('Excess GIF pixels');out[offset++]=stack[--top];}
   if(prev>=0&&next<4096){prefix[next]=prev;suffix[next]=first;next++;if(next===(1<<size)&&size<12)size++;}
   prev=original;
  }
  if(offset!==expected)throw Error('Incomplete GIF pixels');return out;
 }
 while(p<d.length){
  const type=byte();if(type===0x3b){ended=true;break;}
  if(type===0x21){const ext=byte();if(ext===0xf9){if(byte()!==4)throw Error('Bad control extension');const f=byte();delay=Math.max(20,Math.min(1000,word()*10||100));const t=byte();transparent=f&1?t:-1;disposal=(f>>2)&7;if(byte()!==0)throw Error('Bad control terminator');}else blocks();continue;}
  if(type!==0x2c)throw Error('Unsupported GIF block');
  const x=word(),y=word(),fw=word(),fh=word(),f=byte();
  if(!fw||!fh||x+fw>w||y+fh>h||++count>120||(totalPixels+=fw*fh)>16000000)return null;
  const palette=f&128?take(3*(2<<(f&7))):global;if(!palette)return null;
  const min=byte(),indexes=lzw(blocks(),min,fw*fh),previous=disposal===3?rgba.slice():null;
  const rows=[];if(f&64){for(const [start,step] of [[0,8],[4,8],[2,4],[1,2]])for(let j=start;j<fh;j+=step)rows.push(j);}else for(let j=0;j<fh;j++)rows.push(j);
  for(let j=0;j<fh;j++)for(let i=0;i<fw;i++){const index=indexes[j*fw+i];if(index===transparent)continue;const src=index*3,dest=((y+rows[j])*w+x+i)*4;if(src+2>=palette.length)throw Error('Invalid GIF palette index');rgba[dest]=palette[src];rgba[dest+1]=palette[src+1];rgba[dest+2]=palette[src+2];rgba[dest+3]=255;}
  // Store native frames up to a strict budget; later frames retain timing.
  if(frames.length<40||duration-frames.at(-1).start>=100){
   const frame={pixels:rgba.slice(),start:duration};if(frames.length>=40)frames[frames.length-1]=frame;else frames.push(frame);
  }
  duration+=delay;
  if(disposal===2)for(let j=0;j<fh;j++)rgba.fill(0,((y+j)*w+x)*4,((y+j)*w+x+fw)*4);
  else if(previous)rgba.set(previous);
  delay=100;disposal=0;transparent=-1;
 }
 return ended&&count>=2&&frames.length>=2?{w,h,frames,duration}:null;
}
function decodeMotion(bytes){
 let decoded;try{decoded=gifFrames(bytes);}catch{return null;}if(!decoded)return null;
 const {w,h,duration}=decoded,frames=[],scale=Math.min(1,256/Math.max(w,h));let union=null;
 for(const f of decoded.frames){const source=canvas(w,h),sc=source.getContext('2d');sc.putImageData(new ImageData(f.pixels,w,h),0,0);const im=canvas(w*scale,h*scale),ctx=im.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,im.width,im.height);const a=analyseAlpha(ctx.getImageData(0,0,im.width,im.height).data,im.width,im.height);if(a){const b={x:a.x,y:a.y,r:a.x+a.w,d:a.y+a.h};union=union?{x:Math.min(union.x,b.x),y:Math.min(union.y,b.y),r:Math.max(union.r,b.r),d:Math.max(union.d,b.d)}:b;}frames.push({image:im,start:f.start});}
 if(!union)return null;
 const bounds={x:union.x,y:union.y,w:union.r-union.x,h:union.d-union.y};
 for(const frame of frames){const im=frame.image,back=canvas(im.width,im.height),r=back.getContext('2d');r.filter='brightness(.83) saturate(.16) contrast(.88)';r.drawImage(im,0,0);r.filter='none';r.globalCompositeOperation='destination-in';const veil=r.createLinearGradient(0,bounds.y,0,bounds.y+bounds.h);veil.addColorStop(0,'rgba(255,255,255,.84)');veil.addColorStop(.35,'rgba(255,255,255,.76)');veil.addColorStop(.68,'rgba(255,255,255,.42)');veil.addColorStop(1,'rgba(255,255,255,0)');r.fillStyle=veil;r.fillRect(0,0,back.width,back.height);frame.rear=back;}
 return {frames,duration,bounds};
}
function loadMotion(url){
 if(motionCache.has(url))return motionCache.get(url);
 const work=(async()=>{const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),2200);try{if(url.startsWith('data:image/gif;base64,')){const raw=atob(url.slice(22));return decodeMotion(Uint8Array.from(raw,c=>c.charCodeAt(0)));}const response=await fetch(url,{signal:abort.signal,credentials:'omit'});if(!response.ok||Number(response.headers.get('content-length'))>4*1024*1024)return null;return await decodeMotion(await response.arrayBuffer());}catch{return null;}finally{clearTimeout(timer);}})();
 motionCache.set(url,work);if(motionCache.size>MOTION_LIMIT)motionCache.delete(motionCache.keys().next().value);return work;
}
function canvasMotionUrl(url){
 const prefix='https://play.pokemonshowdown.com/sprites/ani/';
 if(url.startsWith(prefix)){
  const file=url.slice(prefix.length);
  if(/^[a-z0-9][a-z0-9-]{0,79}\.gif$/.test(file))return '/api/sprites/idle/'+file;
 }
 return url;
}
async function acquireMotion(urls){
 for(const url of [...new Set(urls||[])].slice(0,2)){const result=await loadMotion(canvasMotionUrl(url));if(result)return result;}return null;
}
function motionFrame(motion,seconds){if(!motion?.frames?.length)return null;const ms=((seconds*1000)%motion.duration+motion.duration)%motion.duration;let frame=motion.frames[0];for(const f of motion.frames){if(f.start>ms)break;frame=f;}return frame;}
function drawMotion(ctx,motion,seconds,x,y,w,h,rear=false){const frame=motionFrame(motion,seconds);if(!frame)return false;const b=motion.bounds,scale=Math.min(w/b.w,h/b.h),dw=b.w*scale,dh=b.h*scale;ctx.drawImage(rear?frame.rear:frame.image,b.x,b.y,b.w,b.h,x+(w-dw)/2,y+h-dh,dw,dh);return true;}
window.LaminaGridArtwork={analyseAlpha,appearance,acquire,placeholder,gifFrames,decodeMotion,acquireMotion,motionFrame,drawMotion,canvasMotionUrl};
})();