// Bounded ordered prefetch. At most width outstanding jobs; rejection is
// captured immediately, and no more work starts after cancellation.
export function orderedPrefetch(items,load,{width=4,shouldStop=()=>false}={}){
 if(!Array.isArray(items)||!Number.isSafeInteger(width)||width<1||width>8)throw Error('Invalid prefetch configuration');
 const pending=new Map();let next=0,taken=0,closed=false;
 function fill(){
  while(!closed&&!shouldStop()&&next<items.length&&pending.size<width){
   const i=next++;
   pending.set(i,Promise.resolve().then(()=>{if(closed||shouldStop())throw Object.assign(Error('Test stopped'),{code:'STOPPED'});return load(items[i]);}).then(value=>({ok:true,value}),error=>({ok:false,error})));
  }
 }
 return {async take(){
  if(closed||shouldStop()||taken>=items.length)return null;
  fill();const i=taken++,p=pending.get(i);if(!p)return null;
  const result=await p;pending.delete(i);fill();return {item:items[i],...result};
 },close(){closed=true;pending.clear();}};
}
