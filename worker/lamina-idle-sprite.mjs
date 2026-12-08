// Only exact Showdown idle asset names; never relay caller URLs or credentials.
const MAX=4*1024*1024;
function error(status){return new Response(null,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});}
export async function handleIdleSprite(request,fetcher=fetch){
 const url=new URL(request.url),match=/^\/api\/sprites\/idle\/([a-z0-9][a-z0-9-]{0,79}\.gif)$/.exec(url.pathname);
 if(request.method!=='GET')return error(405);
 if(!match||url.search)return error(404);
 try{
  const upstream=await fetcher('https://play.pokemonshowdown.com/sprites/ani/'+match[1],{method:'GET',redirect:'error',signal:AbortSignal.timeout(3500),headers:{Accept:'image/gif'},cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':86400,'404':300,'500-599':0}}});
  if(!upstream.ok)return error(upstream.status===404?404:502);
  if(Number(upstream.headers.get('content-length'))>MAX||!upstream.body)return error(502);
  const reader=upstream.body.getReader(),chunks=[];let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX){await reader.cancel();return error(502);}chunks.push(value);}}finally{reader.releaseLock();}
  const data=new Uint8Array(length);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
  const header=String.fromCharCode(...data.subarray(0,6));if(header!=='GIF87a'&&header!=='GIF89a')return error(502);
  return new Response(data,{headers:{'content-type':'image/gif','cache-control':'public, max-age=86400','x-content-type-options':'nosniff'}});
 }catch{return error(502);}
}
