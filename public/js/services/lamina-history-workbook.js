(function(global){
'use strict';
// Historical source extraction only. Never executes cell formulas or guesses
// a draft owner from the snake order. The owner confirmed Teams is post-draft.
const text=x=>x==null?'':String(x).trim();
const key=x=>text(x).toLowerCase().replace(/[^a-z0-9]/g,'');
const corrections={
 'ting lu':'Ting-Lu','deoxys-defence':'Deoxys-Defense','deoxys-def':'Deoxys-Defense','foretress':'Forretress','forrestress':'Forretress','sansdlash-alola':'Sandslash-Alola','tauros-aqua':'Tauros-Paldea-Aqua','tauros-blaze':'Tauros-Paldea-Blaze','tauros-combat':'Tauros-Paldea-Combat','tauros blaze breed':'Tauros-Paldea-Blaze','lycanroc-midday':'Lycanroc','vivillion':'Vivillon','glaile':'Glalie','gardevior':'Gardevoir','priemape':'Primeape','perrseker':'Perrserker','ogrepon-h':'Ogerpon-Hearthflame','ogerpon-h':'Ogerpon-Hearthflame','ogerpon-w':'Ogerpon-Wellspring','ogerpon-c':'Ogerpon-Cornerstone','ogerpon-t':'Ogerpon','landorus-t':'Landorus-Therian','landorus-i':'Landorus','enamorus-t':'Enamorus-Therian','enamorus incarnate':'Enamorus','decidueye-h':'Decidueye-Hisui','thundurus-incarnate':'Thundurus','bannette':'Banette','skelidirge':'Skeledirge','weaville':'Weavile','pallossand':'Palossand','scovillian':'Scovillain','tsarenna':'Tsareena','meoletta':'Meloetta','toxctricity':'Toxtricity','daschbun':'Dachsbun','niheligo':'Nihilego','charizard-y':'Charizard-Mega-Y','urshifu single strike':'Urshifu','urshifu rapid strike':'Urshifu-Rapid-Strike','meowstic male':'Meowstic','meowstic-m':'Meowstic','indeedee-m':'Indeedee','meowstic-female':'Meowstic-F','oricorio-electric':'Oricorio-Pom-Pom','oricorio-ghost':'Oricorio-Sensu','oricorio-psychic':'Oricorio-Pa’u','terapagos-middle':'Terapagos-Terastal'
};
function pokemon(x){const value=text(x).replace(/\s*\([^()]*\)\s*$/,'').trim();return corrections[value.toLowerCase()]||value;}
function seasonNumber(name){const m=text(name).match(/\bseason[\s_-]*(\d{1,3})(?!\d)/i);return m&&+m[1]>0?+m[1]:null;}
function cell(sheet,r,c){return sheet?.[r]?.[c]??null;}
const cellValue=c=>c&&typeof c==='object'&&'v' in c?c.v:c;
function v(sheet,r,c){return text(cellValue(cell(sheet,r,c)));}
const canonical=x=>key(x)==='robberobber'?'robber':key(x);
function getTeams(grid,season){
 const rows=[],teams=[],notes=[];if(!grid){notes.push('No Teams sheet. Draft ownership not imported.');return {rows,teams,notes};}
 const header=grid.findIndex(row=>key(cellValue(row?.[0]))==='team');if(header<0){notes.push('Teams header not found. Draft ownership not imported.');return {rows,teams,notes};}
 let end=grid.length;for(let r=header+3;r<grid.length;r++){if(['points','total','remainingpoints','budget'].includes(key(v(grid,r,0)))){end=r;break;}}
 const cols=Math.max(...grid.slice(header,Math.max(header+3,end)).map(x=>x?.length||0));
 for(let c=1;c<cols;c++){
  let team=v(grid,header,c),display=v(grid,header+1,c),handle=v(grid,header+2,c);
  if(season===8&&['doctorsnowman','jaymako'].includes(key(display))){[handle,display]=[display,handle];}
  if(!team&&!display&&!handle)continue;
  const allStar=/all[ -]?stars/i.test(team)&&!handle&&!display;
  if(allStar){notes.push('Excluded representative roster: '+team);continue;}
  if(!team){team='Unrecorded franchise ('+(handle||display||'column '+(c+1))+')';notes.push('Team name missing for '+(handle||display)+'. Used a clearly labelled placeholder.');}
  if(!handle||key(handle)==='nonapplicable'){handle='Unidentified coach ('+(display||team)+' / '+team+')';notes.push('No verified Showdown handle for '+team+'. Kept for review.');}
  const coach=handle;teams.push({coach,team,display});
  for(let r=header+3;r<end;r++){
   const value=cellValue(cell(grid,r,c));
   if(typeof value!=='string'||!value.trim()||/^[-–—]+$|^(?:n\/a|none|blank|free|skip|pass|\d+(?:\.\d+)?)$/i.test(value.trim()))continue;
   const mon=pokemon(value);if(mon)rows.push({type:'draft',coach,team,pokemon:mon});
  }
 }
 if(!rows.length)notes.push('Teams sheet has no Pokémon entries. No draft ownership inferred.');
 return {rows,teams,notes};
}
function honors(grid,number,teams){
 const out=[],notes=[];if(!grid)return {rows:out,notes:['No Hall of Fame sheet supplied.']};
 const teamFor=handle=>{
  const found=teams.filter(t=>canonical(t.coach)===canonical(handle));
  return found.length===1?found[0].team:'Unrecorded franchise ('+handle+')';
 };
 let section='',foundChampion=false,foundMvp=false;
 for(let i=0;i<grid.length;i++){
  const title=v(grid,i,1).toLowerCase();if(title.includes('champion')){section='champion';continue;}if(title.includes('mvp')){section='mvp';continue;}
  if(Number(v(grid,i,0))!==number||!section)continue;
  const coaches=v(grid,i,1).split(/\n+/).map(text).filter(Boolean),mons=v(grid,i,2).split(/\n+/).map(text);
  if(section==='champion'){
   if(coaches.length===1&&!/nonapplicable|^n\/a/i.test(coaches[0])){out.push({type:'champion',coach:coaches[0],team:teamFor(coaches[0]),pokemon:''});foundChampion=true;}
  }else if(section==='mvp'){
   if(coaches.length!==mons.length){notes.push('Ambiguous MVP pairing in Hall of Fame; review manually.');continue;}
   for(let j=0;j<coaches.length;j++){const coach=coaches[j];if(/nonapplicable|^n\/a/i.test(coach))continue;for(const mon of mons[j].split(/\s+&\s+/)){if(mon.trim()){out.push({type:'mvp',coach,team:teamFor(coach),pokemon:pokemon(mon)});foundMvp=true;}}}
  }
 }
 if(!foundChampion)notes.push('No confirmed champion found for this season.');if(!foundMvp)notes.push('No confirmed MVP found for this season.');
 return {rows:out,notes};
}
function replayReferences(sheets){
 const saved=new Map(),unverified=new Set();
 for(const grid of Object.values(sheets))for(const row of grid)for(const c of row||[]){
  const candidates=[cellValue(c),c?.l?.Target,c?.f];
  for(const val of candidates){if(typeof val!=='string')continue;
   for(const m of val.matchAll(/https?:\/\/(?:replay|play)\.pokemonshowdown\.com\/[^\s"'<>),;]+/gi)){
    try{
     const u=new URL(m[0]);const id=u.pathname.slice(1).replace(/\.(?:json|log)$/i,'');
     if(u.hostname!=='replay.pokemonshowdown.com'||!/^[a-z0-9][a-z0-9-]{4,179}$/i.test(id)){unverified.add(m[0]);continue;}
     const full=id.toLowerCase(),base=full.replace(/-[a-z0-9]{31}pw$/i,'');if(!saved.has(base)||full.length>saved.get(base).length)saved.set(base,full);
    }catch{unverified.add(m[0]);}
   }
  }
 }
 return {replays:[...saved.values()].map(id=>'https://replay.pokemonshowdown.com/'+id),unverified:[...unverified]};
}
function parseWorkbooks(inputs){
 const parsed=inputs.map(({name,sheets})=>{const number=seasonNumber(name);if(!number)throw Error('Cannot identify season number from '+name+'. Rename it to include Season N.');const sheet=label=>Object.entries(sheets).find(([k])=>key(k)===key(label))?.[1];return {name,number,sheets,teams:sheet('Teams'),hof:sheet('Hall Of Fame')};});
 if(new Set(parsed.map(x=>x.number)).size!==parsed.length)throw Error('Select only one workbook per season.');
 const hofs=parsed.filter(x=>x.hof).sort((a,b)=>b.number-a.number);
 return parsed.sort((a,b)=>a.number-b.number).map(x=>{
  const extracted=getTeams(x.teams,x.number);
  // The newest supplied Hall of Fame has the complete earlier honor history.
  const awards=honors(hofs[0]?.hof||x.hof,x.number,extracted.teams);
  const refs=replayReferences(x.sheets);
  return {name:'Season '+x.number,number:x.number,source:x.name,rows:[...extracted.rows,...awards.rows],notes:[...extracted.notes,...awards.notes],...refs};
 });
}
// Hall of Fame ledgers span seasons for which there may be no Teams workbook.
function parseHallOfFame(inputs){
 const books=inputs.map(({name,sheets})=>{const number=seasonNumber(name);if(!number)throw Error('Cannot identify season number from '+name);const find=label=>Object.entries(sheets).find(([k])=>key(k)===key(label))?.[1];return {name,number,hof:find('Hall Of Fame'),teams:find('Teams')};});
 const source=books.filter(b=>b.hof).sort((a,b)=>b.number-a.number)[0];
 if(!source)throw Error('No Hall of Fame sheet found in the selected workbooks.');
 const numbers=[...new Set(source.hof.map((_,i)=>Number(v(source.hof,i,0))).filter(n=>Number.isInteger(n)&&n>0&&n<=source.number))].sort((a,b)=>a-b);
 return numbers.flatMap(number=>{
  const book=books.find(b=>b.number===number),teams=book?getTeams(book.teams,number).teams:[];
  const award=honors(source.hof,number,teams);
  if(!award.rows.length)return [];
  return [{name:'Season '+number,number,source:source.name+' · Hall of Fame',rows:award.rows,notes:award.notes,replays:[],unverified:[],honorsOnly:true}];
 });
}
function fromXlsx(xlsx,book,name){
 const sheets={};for(const title of book.SheetNames){
  const sheet=book.Sheets[title];if(!sheet?.['!ref'])continue;
  // Ignore inflated formatting-only used ranges. Read nonempty cells only.
  const grid=[];for(const [address,c] of Object.entries(sheet)){if(address.startsWith('!')||!c||(!c.v&&!c.l&&!c.f&&c.v!==0))continue;const {r,c:col}=xlsx.utils.decode_cell(address);if(r>20000||col>500)throw Error('Workbook exceeds safe import dimensions.');(grid[r]??=[])[col]={v:c.v,l:c.l,f:c.f};}
  sheets[title]=Array.from({length:grid.length},(_,i)=>grid[i]||[]);
 }
 return {name,sheets};
}
global.LaminaHistoryWorkbook={parseWorkbooks,parseHallOfFame,fromXlsx,seasonNumber,pokemon,replayReferences};
})(globalThis);
