// Observed actor credit, separate from official stats. Never guess an Illusion identity.
const pivots=new Set(['U-turn','Volt Switch','Flip Turn','Parting Shot','Teleport','Chilly Reception','Baton Pass','Shed Tail']);
const clears=new Set(['Defog','Rapid Spin','Mortal Spin','Tidy Up']);
const hazards=new Set(['Stealth Rock','Spikes','Toxic Spikes','Sticky Web']);
const side=x=>/^(p[12])(?:a)?(?::|$)/.exec(String(x||''))?.[1]??null;
const species=x=>String(x||'').split(',')[0].trim();
const clean=x=>String(x||'').replace(/^move: /,'');
const metrics=['completedPivots','ownHazardTypesCleared','otherHazardTypesCleared','ownClearTurns','hazardsSet'];
const zero=()=>Object.fromEntries(metrics.map(k=>[k,0]));
export function utilityActors(raw){
 if(typeof raw?.log!=='string')return null;
 const lines=raw.log.split(/\r?\n/),header=(k,v)=>{const a=lines.filter(l=>l.startsWith('|'+k+'|'));return a.length===1&&a[0].split('|')[2]===v;};
 if(!header('gen','9')||!header('gametype','singles'))return null;
 const preview={p1:new Set(),p2:new Set()},active={p1:null,p2:null},hazardState={p1:new Set(),p2:new Set()};
 for(const l of lines){const p=l.split('|');if(p[1]==='poke'&&preview[p[2]])preview[p[2]].add(species(p[3]));}
 const risky=s=>preview[s].size===0||[...preview[s]].some(x=>/^(Zorua|Zoroark)(-|$)/.test(x));
 let turn=0,last=null;const events=[],clearTurns=new Set();
 const push=(s,stint,metric,move)=>events.push({side:s,stint,metric,move,turn});
 const actor=id=>{const s=side(id),a=active[s];return a&&a.id===id&&a.alive?a:null;};
 for(const l of lines){const p=l.split('|'),op=p[1],s=side(p[2]),c=clean(p[3]);
  if(op==='turn'){turn=Number(p[2]);last=null;continue;}
  if(op==='move'){last={stint:actor(p[2]),side:s,move:p[3],turn};continue;}
  if((op==='-activate'||op==='-ability')&&p.some(x=>/Magic (Bounce|Coat)/i.test(x))){last=null;continue;}
  if(op==='faint'&&s&&active[s]?.id===p[2]){active[s].alive=false;continue;}
  if(op==='replace'&&s&&active[s]){active[s].entrySpecies=species(p[3]);active[s].id=p[2];active[s].revealed=true;continue;}
  if((op==='switch'||op==='drag')&&s){
   const move=clean(p.slice(5).find(x=>x.startsWith('[from] '))?.slice(7));
   if(op==='switch'&&pivots.has(move)){const a=active[s];push(s,a?.alive&&last?.stint===a&&last.move===move&&last.turn===turn?a:null,'completedPivots',move);}
   if(last?.stint===active[s])last=null;
   active[s]={id:p[2],entrySpecies:species(p[3]),alive:!String(p[4]||'').includes('fnt'),revealed:false};continue;
  }
  if(op==='-swapsideconditions'){[hazardState.p1,hazardState.p2]=[hazardState.p2,hazardState.p1];continue;}
  if(op==='-sidestart'&&s&&hazards.has(c)){
   hazardState[s].add(c);
   const opposing=s==='p1'?'p2':'p1',id=p.slice(4).find(x=>x.startsWith('[of] '))?.slice(5),from=p.slice(4).find(x=>x.startsWith('[from] '))?.slice(7);
   const explicit=side(id)===opposing&&(!from||from==='move: '+c)?actor(id):null;
   const context=!id&&!from&&last?.side===opposing&&last.move===c&&last.turn===turn?last.stint:null;
   push(opposing,explicit||context,'hazardsSet',c);continue;
  }
  if(op==='-sideend'&&s&&hazards.has(c)&&hazardState[s].delete(c)){
   const move=p.slice(4).find(x=>x.startsWith('[from] move: '))?.slice(13),id=p.slice(4).find(x=>x.startsWith('[of] '))?.slice(5),a=side(id);
   if(!a||!clears.has(move))continue;
   const stint=actor(id);push(a,stint,a===s?'ownHazardTypesCleared':'otherHazardTypesCleared',move);
   const key=a+'|'+turn;if(a===s&&turn>0&&!clearTurns.has(key)){clearTurns.add(key);push(a,stint,'ownClearTurns',move);}
  }
 }
 const unallocated={p1:zero(),p2:zero()},totals={p1:zero(),p2:zero()},rows=new Map();
 for(const e of events){totals[e.side][e.metric]++;const a=e.stint;
  if(!a?.entrySpecies||(!a.revealed&&(risky(e.side)||!preview[e.side].has(a.entrySpecies)))){unallocated[e.side][e.metric]++;continue;}
  const k=JSON.stringify([e.side,a.entrySpecies]);if(!rows.has(k))rows.set(k,{side:e.side,species:a.entrySpecies,...zero(),moves:{}});const row=rows.get(k);row[e.metric]++;const moves=row.moves[e.metric]??(row.moves[e.metric]={});moves[e.move]=(moves[e.move]||0)+1;
 }
 return {version:2,totals,unallocated,rows:[...rows.values()]};
}
