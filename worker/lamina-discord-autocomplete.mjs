// Discord autocomplete must answer immediately, not defer like slash commands.
// Reuse Lamina's authoritative, published season projections and return only
// safe labels + exact selection values, never the snapshot or private fields.
import {projectRosters,readSeasonSnapshot} from './lamina-ownership.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {tradeFormKey} from './lamina-discord-trades.mjs';
const options={stats:'pokemon',coach:'name',team:'name',roster:'name',fixture:'name',schedule:'week'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const normalized=x=>String(x??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/♀/g,' f ').replace(/♂/g,' m ');
const key=x=>normalized(x).replace(/[^a-z0-9]/g,'');
const tokens=x=>normalized(x).split(/[^a-z0-9]+/).filter(Boolean);
const valid=x=>typeof x==='string'&&x.trim()&&x.length<=100;
const numericWeek=x=>String(x??'').match(/^\s*(?:week\s*)?(\d+)\s*$/i)?.[1];
export function focusedDiscordOption(data){
 if(!own(options,data?.name)||!Array.isArray(data?.options))return null;
 const focused=data.options.filter(x=>x?.focused===true);
 if(focused.length!==1||focused[0].name!==options[data.name]||focused[0].type!==3||typeof focused[0].value!=='string'||focused[0].value.length>100)return null;
 return {command:data.name,query:focused[0].value};
}
function parseList(x){try{const a=typeof x==='string'?JSON.parse(x):x;return Array.isArray(a)?a:[];}catch{return [];}}
function rank(row,query,command){
 const q=key(query);if(!q)return 1;
 const rows=[row.name,row.value,...row.search].filter(valid),parts=tokens(query);
 let score=0;
 for(const value of rows){
  const n=key(value);
  if(n===q)score=Math.max(score,6);
  else if(n.startsWith(q))score=Math.max(score,5);
  else if(n.includes(q))score=Math.max(score,4);
  else if(parts.length&&parts.every(p=>n.includes(p)))score=Math.max(score,2);
  if(command==='stats'){
   const canonical=tradeFormKey(value),wanted=tradeFormKey(query);
   if(canonical&&wanted){
    if(canonical===wanted)score=Math.max(score,6);
    else if(canonical.startsWith(wanted))score=Math.max(score,5);
    else if(canonical.includes(wanted))score=Math.max(score,3);
   }
  }
  if(command==='schedule'&&numericWeek(value)===numericWeek(query)&&numericWeek(query))score=Math.max(score,6);
 }
 return score;
}
export function buildDiscordChoices({command,query='',snapshot,coachDirectory=[]}){
 if(!own(options,command)||typeof query!=='string'||query.length>100||!snapshot)return [];
 let rows=[];
 const simple=value=>({name:value,value,search:[]});
 if(command==='schedule'){
  // Schedule works independently of roster readiness.
  rows=projectPublishedFixtures(snapshot).rounds.map(r=>simple(String(r.week)));
 }else if(command==='stats'||command==='roster'){
  const data=readSeasonSnapshot(snapshot);
  const rosters=projectRosters(data);
  const teams=rosters.status==='published'?rosters.teams:[];
  if(command==='stats')rows=teams.flatMap(t=>t.pokemon.map(m=>simple(m.name)));
  else rows=teams.map(t=>simple(t.franchiseName));
 }else{
   // Only currently participating, active franchise assignments are in this
   // directory. Use exact franchise values for ambiguous coach display names.
   const directory=parseList(coachDirectory);
   if(directory.length>200)return [];
   rows=directory.filter(x=>valid(x?.franchise)).map(x=>{
    const franchise=x.franchise,coach=valid(x.coach)?x.coach:null;
    const aliases=parseList(x.aliases).filter(valid).slice(0,20);
    if(command==='coach'){
     const label=coach&&key(coach)!==key(franchise)?(coach+' · '+franchise).slice(0,100):franchise;
     return {name:label,value:franchise,search:[coach,...aliases].filter(Boolean)};
    }
    return simple(franchise);
   });
 }
 const unique=new Map();
 for(const row of rows){if(valid(row.name)&&valid(row.value)&&!unique.has(row.value))unique.set(row.value,row);}
 return [...unique.values()].map(row=>({row,score:rank(row,query,command)})).filter(x=>x.score>0)
  .sort((a,b)=>b.score-a.score||(command==='schedule'&&numericWeek(a.row.value)&&numericWeek(b.row.value)?Number(numericWeek(a.row.value))-Number(numericWeek(b.row.value)):a.row.name.localeCompare(b.row.name)))
  .slice(0,25).map(({row})=>({name:row.name,value:row.value}));
}
