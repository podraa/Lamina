(()=>{
 function currentRound(rounds,results){
   const key=(week,home,away)=>JSON.stringify([week,home,away]);
   const verified=new Map((results||[]).map(r=>[key(r.week,r.home,r.away),r]));
   const valid=(rounds||[]).filter(r=>Array.isArray(r.matches)&&r.matches.length);
   const round=valid.find(r=>r.matches.some(m=>!verified.has(key(r.week,m.home,m.away))))||valid.at(-1)||null;
   const matches=round?round.matches.map(m=>({...m,result:verified.get(key(round.week,m.home,m.away))||null})):[];
   return {week:round?.week??null,matches,complete:matches.filter(m=>m.result).length,total:matches.length,allComplete:!!valid.length&&valid.every(r=>r.matches.every(m=>verified.has(key(r.week,m.home,m.away))))};
 }
 function visibleRosters(teams){
   return (teams||[]).filter(t=>t.franchise&&['participating','not_recorded'].includes(t.franchise.participation)).slice().sort((a,b)=>a.franchiseName.localeCompare(b.franchiseName));
 }
 // Swap only the match grid. Keep the previous week visible until the next
 // grid exists; animate the measured height rather than collapsing the panel.
 function createWeekSwitcher({stage,render,onCommit=()=>{},reduce=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches}){
   let current=null,index=null,requested=null,running=false;
   const height=node=>node.getBoundingClientRect().height;
   function finish(old,animations){
     for(const a of animations)try{a.cancel();}catch{}
     old?.remove();stage.style.height='';stage.classList.remove('fixture-stage-moving');
     running=false;
     if(stage.isConnected&&requested!==index)paint(requested);
   }
   function paint(next){
     const old=current,previous=index,incoming=render(next);
     const moving=old!==null&&!reduce()&&typeof incoming.animate==='function'&&typeof stage.animate==='function';
     const oldHeight=moving?height(stage):0;
     if(moving){
       // The incoming grid remains in normal flow for an accurate height.
       old.classList.add('fixture-grid-outgoing');old.setAttribute('aria-hidden','true');old.inert=true;
       stage.classList.add('fixture-stage-moving');
     }else old?.remove();
     stage.append(incoming);current=incoming;index=next;onCommit(next);
     if(!moving)return;
     const newHeight=height(stage),direction=next>previous?1:-1;
     stage.style.height=newHeight+'px';
     running=true;const animations=[];
     try{
       const timing={duration:260,easing:'cubic-bezier(.25,.65,.25,1)'};
       animations.push(old.animate([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX('+(-direction*10)+'px)'}],timing));
       animations.push(incoming.animate([{opacity:0,transform:'translateX('+(direction*10)+'px)'},{opacity:1,transform:'translateX(0)'}],timing));
       if(Math.abs(newHeight-oldHeight)>1)animations.push(stage.animate([{height:oldHeight+'px'},{height:newHeight+'px'}],timing));
       Promise.allSettled(animations.map(a=>a.finished)).then(()=>finish(old,animations));
     }catch{finish(old,animations);}
   }
   function show(next){requested=next;if(running||next===index)return;paint(next);}
   return {show};
 }
 window.LaminaSeasonHub={currentRound,visibleRosters,createWeekSwitcher};
})();