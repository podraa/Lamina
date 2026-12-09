import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
const window={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-hd-motion.js',import.meta.url),'utf8'),{window});
const dir=mkdtempSync(join(tmpdir(),'lamina-hd-audit-')),limit=2*1024*1024;
try{
 for(const name of ['Clefable','Mega Lopunny','Arcanine','Slowking','Zarude']){
  const source=window.LaminaHdMotion.sourceFor(name);
  try{
   const response=await fetch(source.url,{redirect:'error',signal:AbortSignal.timeout(6000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   if(Number(response.headers.get('content-length'))>limit||!response.body)throw Error('asset too large');
   const reader=response.body.getReader(),chunks=[];let length=0;try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();throw Error('asset too large');}chunks.push(value);}}finally{reader.releaseLock();}
   const path=join(dir,name+'.webm');writeFileSync(path,Buffer.concat(chunks));
   const p=spawnSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path],{encoding:'utf8',timeout:5000});
   if(p.status!==0)throw Error('ffprobe unavailable or invalid media');
   const info=JSON.parse(p.stdout),stream=info.streams.find(s=>s.codec_type==='video');
   if(!stream||stream.width!==source.width||stream.height!==source.height||stream.codec_name!=='vp9')throw Error('media metadata mismatch');
   const a=spawnSync('ffmpeg',['-v','error','-c:v','libvpx-vp9','-i',path,'-vf','alphaextract,scale=64:64','-frames:v','3','-f','rawvideo','-pix_fmt','gray','pipe:1'],{timeout:10000,maxBuffer:100000});
   const alpha=a.status===0&&a.stdout.length>=4096&&a.stdout.some(v=>v<8)&&a.stdout.some(v=>v>240);
   const v=spawnSync('ffmpeg',['-v','error','-c:v','libvpx-vp9','-i',path,'-vf','fps=10,scale=64:64','-frames:v','4','-f','rawvideo','-pix_fmt','rgba','pipe:1'],{timeout:10000,maxBuffer:100000});
   const frame=64*64*4;let moving=false;if(v.status===0&&v.stdout.length>=frame*2){const first=v.stdout.subarray(0,frame);for(let i=frame;i+frame<=v.stdout.length;i+=frame)if(!first.equals(v.stdout.subarray(i,i+frame))){moving=true;break;}}
   console.log('HD_MOTION_AUDIT '+JSON.stringify({name,bytes:length,width:stream.width,height:stream.height,duration:info.format?.duration,alphaTag:stream.tags?.alpha_mode??stream.tags?.ALPHA_MODE??null,transparent:alpha,moving,status:alpha&&moving?'verified-media':'rejected-media'}));
  }catch(error){console.log('HD_MOTION_AUDIT '+JSON.stringify({name,status:'unverified',reason:String(error.message||error)}));}
 }
}finally{rmSync(dir,{recursive:true,force:true});}
