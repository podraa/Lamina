/* Public reference data only. Never sends a league roster or search query. */
(()=>{
const SBL=window.SBL=window.SBL||{};
const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
let promise;
async function load(){
 if(!promise)promise=Promise.allSettled(['pokedex','learnsets'].map(async name=>{
   const r=await fetch('https://play.pokemonshowdown.com/data/'+name+'.json');
   if(!r.ok)throw Error('Reference data unavailable');return r.json();
 })).then(([d,l])=>({dex:d.status==='fulfilled'?d.value:null,learnsets:l.status==='fulfilled'?l.value:null}));
 return promise;
}
function ids(m){return [...new Set([...(SBL.pokemon?.showdownStatsIdCandidates?.(m.name)||[]),norm(m.name)])];}
function entry(m,data){for(const id of ids(m)){if(data?.dex?.[id])return data.dex[id];}return null;}
function stat(m,key,data){const s=entry(m,data)?.baseStats;if(!s||!key)return null;const v=key==='bst'?Object.values(s).reduce((n,x)=>n+Number(x),0):s[key];return Number.isFinite(v)?v:null;}
function moves(m,data){
 if(!data?.learnsets)return null;
 for(const id of ids(m)){const e=data.learnsets[id];if(e)return e.learnset||e;}
 if(m.isMega){for(const id of ids(m)){const base=id.replace(/mega[xyz]?$/,'');const e=data.learnsets[base];if(e)return e.learnset||e;}}
 return null;
}
function matches(m,f,data){
 const e=entry(m,data);
 if(f.type){if(!e?.types)return null;if(!e.types.includes(f.type))return false;}
 if(f.ability){if(!e?.abilities)return null;if(!Object.values(e.abilities).some(a=>norm(a).includes(norm(f.ability))))return false;}
 if(f.move){const ls=moves(m,data);if(!ls)return null;if(!Object.keys(ls).some(a=>norm(a).includes(norm(f.move))))return false;}
 if(f.stat){const v=stat(m,f.stat,data);if(v===null)return null;if(f.statMin!==''&&v<Number(f.statMin)||f.statMax!==''&&v>Number(f.statMax))return false;}
 return true;
}
SBL.laminaFaFilters={load,stat,matches};
})();
