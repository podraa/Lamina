/* Content-only browser crossfades. No cloned DOM, no network wait or timeout,
 * no animation on identity/scope changes. Cancelled callbacks cannot paint. */
(()=>{
 function create({doc=document,reduce=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
   let sequence=0,active=null;
   function cancel(){
     sequence++;const prior=active;active=null;
     if(prior)try{prior.skipTransition();}catch{}
     doc.documentElement.classList.remove('lamina-crossfade','lamina-roster-crossfade');
   }
   async function swap(update,{valid=()=>true,animate=true,target=()=>null,kind='page'}={}){
     cancel();const token=sequence;let applied=false;
     const commit=()=>{if(token!==sequence||!valid())return;applied=true;update();};
     if(!animate||reduce()){commit();return applied;}
     if(typeof doc.startViewTransition!=='function'){
       commit();
       if(applied){const node=target();if(node?.animate)node.animate([{opacity:.25},{opacity:1}],{duration:300,easing:'ease-out'});}
       return applied;
     }
     doc.documentElement.classList.add(kind==='roster'?'lamina-roster-crossfade':'lamina-crossfade');
     let transition;
     try{transition=doc.startViewTransition(commit);}catch{
       doc.documentElement.classList.remove('lamina-crossfade','lamina-roster-crossfade');commit();return applied;
     }
     active=transition;
     // A skipped transition can still invoke its update callback; sequence guard
     // protects the current page. Do not wait for the animation to finish.
     Promise.resolve(transition.finished).catch(()=>{}).finally(()=>{
       if(active===transition){active=null;doc.documentElement.classList.remove('lamina-crossfade','lamina-roster-crossfade');}
     });
     try{await transition.updateCallbackDone;}catch(e){if(!applied&&token===sequence&&valid())commit();else if(applied)throw e;}
     return applied;
   }
   return {swap,cancel};
 }
 window.LaminaTransitions={create};
})();
