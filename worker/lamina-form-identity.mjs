// Exact, explicitly supported spelling aliases shared by league ownership,
// replay facts and Discord. No fuzzy matching or learnset-based equivalence.
const normalize=x=>String(x??'').trim().normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
export function exactFormId(name){
 let id=normalize(name).replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m')
   .replace(/[.:_]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
 const regional=id.match(/^(alolan|galarian|hisuian|paldean)-(.+)$/);
 if(regional){const suffix={alolan:'alola',galarian:'galar',hisuian:'hisui',paldean:'paldea'}[regional[1]];if(!regional[2].endsWith('-'+suffix))id=regional[2]+'-'+suffix;}
 const pre=id.match(/^mega-(.+?)(?:-([xyz]))?$/);
 if(pre)id=pre[1]+'-mega'+(pre[2]?'-'+pre[2]:'');
 const primal=id.match(/^primal-(kyogre|groudon)$/);
 if(primal)id=primal[1]+'-primal';
 const ending=id.match(/^(.+)-mega([xyz])$/);
 if(ending)id=ending[1]+'-mega-'+ending[2];
 // Whitelisted regional shorthand only, not arbitrary one-letter form names.
 id=id.replace(/^(darmanitan|slowbro|slowking|weezing|rapidash|moltres|articuno|zapdos|corsola|farfetchd|meowth|stunfisk|yamask|mr-?mime|zigzagoon|linoone|darumaka|ponyta)-g$/,'$1-galar')
 .replace(/^(qwilfish|samurott|typhlosion|decidueye|zoroark|zorua|braviary|lilligant|avalugg|goodra|sliggoo|growlithe|arcanine|voltorb|electrode|sneasel)-h$/,'$1-hisui')
 .replace(/^(raichu|ninetales|vulpix|sandslash|sandshrew|muk|grimer|marowak|exeggutor|persian|meowth|geodude|graveler|golem|rattata|raticate|diglett|dugtrio)-a$/,'$1-alola');
 if(/^(?:squawkabilly-?b|squawkabilly-?blue(?:-?plumage)?)$/.test(id))return 'squawkabilly-blue';
 if(/^squawkabilly-?green(?:-?plumage)?$/.test(id))return 'squawkabilly';
 const plumage=id.match(/^squawkabilly-?(yellow|white)(?:-?plumage)?$/);if(plumage)return 'squawkabilly-'+plumage[1];
 return id;
}
export const exactFormKey=name=>exactFormId(name).replace(/[^a-z0-9]/g,'');
// Catalogue IDs identify literal catalogue rows rather than grouped stats.
// Retain the original compact ID for existing draft events and private queues
// as well as exact catalogue lookup before canonical alias fallback.
export function cataloguePokemonId(name){
 return String(name||'').toLowerCase().replace(/♀/g,'-f').replace(/♂/g,'-m')
  .replace(/^primal[ -]+(kyogre|groudon)$/,'$1-primal')
  .replace(/^mega[ -]+(.+?)[ -]+([xyz])$/,'$1-mega-$2')
  .replace(/^mega[ -]+(.+)$/,'$1-mega').replace(/[^a-z0-9]/g,'');
}
export function formId(name){
 const id=exactFormId(name);
 // Existing stats-only cosmetic grouping; retain distinct catalogue rows
 // for the draft/FA board, and never merge competitive forms or Megas.
 if(/^maushold-(?:four|three)$/.test(id))return 'maushold';
 if(/^dudunsparce-(?:two|three)-segment$/.test(id))return 'dudunsparce';
 return id;
}
