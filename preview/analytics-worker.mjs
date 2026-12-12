// Dedicated visual review worker. No production DB, secrets, routes, cron,
// login, email, real replays, writes, or forwarding to production endpoints.
import {projectReplayFacts,formId} from '../worker/lamina-replay-facts.mjs';
import {buildStatsDetail,publicStatsDetail} from '../worker/lamina-stats-detail.mjs';
const leagueId='11111111-1111-4111-8111-111111111111',seasonId='22222222-2222-4222-8222-222222222222',a='33333333-3333-4333-8333-333333333333',b='44444444-4444-4444-8444-444444444444';
const league={leagueId,leagueName:'Demo Draft League'},season={id:seasonId,name:'Demo season',seasonName:'Demo season'},base={readOnly:true,league,season,source:'synthetic-preview'};
const key=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const namesA=['Garchomp','Rotom-Wash','Kingambit','Clefable','Weavile','Slowking','Volcarona','Mew'];
const namesB=['Corviknight','Dragapult','Toxapex','Azumarill','Ting-Lu','Iron Valiant','Gholdengo','Gengar'];
// Deliberately small illustrative catalogue, not a league legality source.
const dex=[
 ['Garchomp',['Dragon','Ground'],[108,130,95,80,85,102],['Rough Skin'],['Earthquake','Stealth Rock','Swords Dance','Dragon Claw']],
 ['Rotom-Wash',['Electric','Water'],[50,65,107,105,107,86],['Levitate'],['Volt Switch','Hydro Pump','Will-O-Wisp','Defog']],
 ['Kingambit',['Dark','Steel'],[100,135,120,60,85,50],['Supreme Overlord'],['Sucker Punch','Iron Head','Swords Dance','Kowtow Cleave']],
 ['Clefable',['Fairy'],[95,70,73,95,90,60],['Magic Guard'],['Moonblast','Wish','Stealth Rock','Thunder Wave']],
 ['Weavile',['Dark','Ice'],[70,120,65,45,85,125],['Pressure'],['Knock Off','Ice Shard','Swords Dance']],
 ['Slowking',['Water','Psychic'],[95,75,80,100,110,30],['Regenerator'],['Slack Off','Psychic','Chilly Reception']],
 ['Volcarona',['Bug','Fire'],[85,60,65,135,105,100],['Flame Body'],['Quiver Dance','Fiery Dance','Bug Buzz']],
 ['Mew',['Psychic'],[100,100,100,100,100,100],['Synchronize'],['Knock Off','Psychic','Stealth Rock','Roost']],
 ['Corviknight',['Flying','Steel'],[98,87,105,53,85,67],['Pressure','Mirror Armor'],['Defog','Brave Bird','U-turn','Roost']],
 ['Dragapult',['Dragon','Ghost'],[88,120,75,100,75,142],['Infiltrator'],['Shadow Ball','Dragon Darts','U-turn','Will-O-Wisp']],
 ['Toxapex',['Poison','Water'],[50,63,152,53,142,35],['Regenerator'],['Toxic Spikes','Recover','Haze','Scald']],
 ['Azumarill',['Water','Fairy'],[100,50,80,60,80,50],['Huge Power'],['Aqua Jet','Belly Drum','Play Rough','Knock Off']],
 ['Ting-Lu',['Dark','Ground'],[155,110,125,55,80,45],['Vessel of Ruin'],['Spikes','Stealth Rock','Earthquake','Whirlwind']],
 ['Iron Valiant',['Fairy','Fighting'],[74,130,90,120,60,116],['Quark Drive'],['Moonblast','Close Combat','Encore','Swords Dance']],
 ['Gholdengo',['Steel','Ghost'],[87,60,95,133,91,84],['Good as Gold'],['Make It Rain','Shadow Ball','Recover']],
 ['Gengar',['Ghost','Poison'],[60,65,60,130,75,110],['Cursed Body'],['Shadow Ball','Sludge Bomb','Taunt']]
];
const attack={'Earthquake':['Ground',100,'physical'],'Dragon Claw':['Dragon',80,'physical'],'Volt Switch':['Electric',70,'special'],'Hydro Pump':['Water',110,'special'],'Sucker Punch':['Dark',70,'physical'],'Iron Head':['Steel',80,'physical'],'Kowtow Cleave':['Dark',85,'physical'],'Moonblast':['Fairy',95,'special'],'Knock Off':['Dark',65,'physical'],'Ice Shard':['Ice',40,'physical'],'Psychic':['Psychic',90,'special'],'Fiery Dance':['Fire',80,'special'],'Bug Buzz':['Bug',90,'special'],'Brave Bird':['Flying',120,'physical'],'U-turn':['Bug',70,'physical'],'Shadow Ball':['Ghost',80,'special'],'Dragon Darts':['Dragon',50,'physical'],'Scald':['Water',80,'special'],'Aqua Jet':['Water',40,'physical'],'Play Rough':['Fairy',90,'physical'],'Close Combat':['Fighting',120,'physical'],'Make It Rain':['Steel',120,'special'],'Sludge Bomb':['Poison',90,'special']};
const profiles=dex.map(([name,types,stats,abilities])=>({id:key(name),name,types,stats:Object.fromEntries(['hp','atk','def','spa','spd','spe'].map((x,i)=>[x,stats[i]])),abilities}));
const moveRows=name=>(dex.find(x=>key(x[0])===key(name))?.[4]||[]).map(name=>{const [type,power,category]=attack[name]||['Normal',0,'status'];return {id:key(name),name,type,power,category};});
const teams=[[a,'Azure Owls',namesA,'#729cba'],[b,'Crimson Comets',namesB,'#bb776f']].map(([franchiseId,franchiseName,names,colour])=>({franchiseId,franchiseName,colour,franchise:{franchiseId,participation:'participating',franchiseName},pokemon:names.map((name,i)=>({name,points:Math.max(3,15-i)}))}));
const aliases=[{showdownUsername:'azure',franchiseId:a,franchiseName:teams[0].franchiseName,coachName:'Demo coach A'},{showdownUsername:'crimson',franchiseId:b,franchiseName:teams[1].franchiseName,coachName:'Demo coach B'}];
const rows=Array.from({length:4},(_,i)=>{
 const rosterA=namesA.filter((_,j)=>j!==6+i%2&&j!==5).slice(0,6),rosterB=namesB.filter((_,j)=>j!==6+i%2&&j!==5).slice(0,6);
 const mons={},events=[],winner=i%2?'crimson':'azure';
 for(const [side,roster] of [['p1',rosterA],['p2',rosterB]])for(const [j,name] of roster.entries()){
   if(j===5&&i%2)continue;
   const d=dex.find(x=>x[0]===name),moves=Object.fromEntries(d[4].slice(0,2+i%2).map((n,k)=>[n,1+(i+j+k)%3]));
   const won=(side==='p1')===(winner==='azure'),kills=j<2?1:0,deaths=won?Number(j<2):Number(j<4);
   mons[side+'|'+name]={side,species:name,sentOut:1+(j%3),leads:j===0?1:0,kills,deaths,assists:j===2?1:0,damageDealt:35+17*j,directDamage:30+15*j,indirectDamage:5+2*j,damageTaken:25+13*j,moves,confirmedItems:j%2?{'Heavy-Duty Boots':1}:{Leftovers:1}};
   events.push({side,pokemon:name,kind:'revealed',ability:d[3][0]});
 }
 return {replayId:'gen9-preview-demo-'+(i+1),replayData:JSON.stringify({parserVersion:9,players:{p1:'azure',p2:'crimson'},winner,week:String(i+1),format:'Demo Gen 9',uploadtime:100+i,teamRoster:{p1:rosterA,p2:rosterB},mons,hpFlow:{version:1,unit:'max-hp-percent',unknownEvents:0,rows:[{direction:'healing',category:'Move',effect:'Wish',source:rosterA[3],sourceSide:'p1',target:rosterA[0],targetSide:'p1',amount:32,events:1},{direction:'damage',category:'Direct attack',effect:'Earthquake',source:rosterA[0],sourceSide:'p1',target:rosterB[0],targetSide:'p2',amount:28,events:1},{direction:'healing',category:'Other',effect:'Unassigned recovery',target:rosterB[0],targetSide:'p2',amount:10,events:1}]},abilityEvidence:{events,limited:false},misc:{longestBattle:28+i*4}})};
});
const facts=projectReplayFacts(rows,aliases,{scouting:true});
const detail=publicStatsDetail(buildStatsDetail(rows,aliases,projectReplayFacts,x=>new Map(x.map(y=>[y.showdownUsername,y])),formId));
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'}});
export default {async fetch(req,env){
 const url=new URL(req.url),p=url.pathname;
 if(!['GET','HEAD'].includes(req.method))return json({error:'Demo preview is read-only. No data was saved.'},405);
 if(p==='/')return Response.redirect(new URL('/lamina-workspace.html?view=stats',url),302);
 if(p==='/api/health')return json({preview:true});
 if(p==='/api/pilot/me')return json({identityMatchesLegacy:true,accountId:'preview-demo-only',memberships:[{...league,membershipStatus:'active'}],franchiseAssignments:[{leagueId,franchiseId:a,franchiseName:teams[0].franchiseName,assignmentStatus:'active'}]});
 if(p==='/api/pilot/admin/access')return json({readOnly:true,siteAdmin:{isSiteAdmin:false},leagueAdministration:[]});
 if(p==='/api/pilot/leagues/'+leagueId)return json({...base,seasons:[{seasonStatus:'active',seasonName:season.name}]});
 if(p==='/api/pilot/read/rosters/'+leagueId)return json({...base,section:'rosters',teams});
 if(p==='/api/pilot/my-team/'+leagueId)return json({...base,activeFranchise:{franchiseId:a,franchiseName:teams[0].franchiseName},season:{...season,status:'active',myParticipationStatus:'participating'},pokemon:teams[0].pokemon});
 if(p==='/api/pilot/replay-facts/'+leagueId){
   const prep=url.searchParams.get('prepIdentity')==='1',projected=prep?projectReplayFacts(rows,aliases,{scouting:true,episodeFor:(f,id)=>id==='gengar'?{status:'unknown',reason:'synthetic_unknown'}:{status:'derived',episodeId:f.franchiseId+'|'+id,startWeek:1,basis:'initial_roster'}}):facts;
   const current=teams.flatMap(t=>t.pokemon.map(m=>{const id=formId(m.name);return {franchiseId:t.franchiseId,formId:id,ownership:id==='gengar'?{status:'unknown',reason:'synthetic_unknown'}:{status:'derived',episodeId:t.franchiseId+'|'+id,startWeek:1,basis:'initial_roster'}};}));
   return json({...base,...projected,...(prep?{prepOwnership:{version:1,current,partial:true}}:{}),...(url.searchParams.get('detail')==='1'?{detail}:{}),diagnosticsAvailable:false});
 }
 if(p==='/api/pilot/personal/preferences/'+leagueId)return json({leagueId,seasonId,theme:'snowfall',spriteStyle:'3d',signatures:[]});
 if(p==='/api/pilot/personal/notes/'+leagueId)return json({source:'unavailable',content:null,seasonId});
 if(p==='/api/pilot/personal/prep-items/'+leagueId)return json({leagueId,seasonId,opponentId:url.searchParams.get('opponent'),items:[]});
 if(p==='/api/pilot/ladder/'+leagueId)return json({...base,groups:[],matchResults:[],partialReplayIndex:true});
 if(p==='/api/pilot/catalogue'){
   const version='preview-demo-1',learnset=url.searchParams.get('learnset');
   if(learnset)return json({version,available:moveRows(learnset).length>0,moves:moveRows(learnset)});
   if(url.searchParams.has('move'))return json({version,moves:[]});
   const requested=url.searchParams.getAll('name');return json({version,profiles:profiles.filter(x=>url.searchParams.has('all')||requested.includes(x.id))});
 }
 if(p.startsWith('/api/'))return json({error:'Not available in the read-only demo preview'},404);
 if(p==='/lamina-workspace.html'||p==='/lamina-workspace'){
   const response=await env.ASSETS.fetch(new Request(new URL('/lamina-workspace.html',url),req));
   const html=await response.text();
   return new Response(html.replace('<div class="app-shell">','<div role="status" style="padding:8px 12px;background:#244a62;color:white;text-align:center;font:600 13px system-ui">DEVELOPMENT PREVIEW · Synthetic demo league · No real records or saves</div><div class="app-shell">'),{status:response.status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'}});
 }
 if(/^\/(?:js|css|assets|img|images|fonts|sprites)\//.test(p))return env.ASSETS.fetch(req);
 return new Response('This route is not available in the Analytics preview.',{status:404,headers:{'x-robots-tag':'noindex, nofollow'}});
}};
