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
 window.LaminaSeasonHub={currentRound,visibleRosters};
})();