// Conservative parsing: accept explicit exchange syntax, never infer intent
// from ordinary conversation or from a quoted/replied-to Discord message.
const snow=/^[1-9][0-9]{16,19}$/;
const clean=s=>String(s||'').replace(/\*\*/g,'').replace(/\r\n?/g,'\n').trim();
const label=/\b(out|in)\s*[:–—-]\s*/gi;
const noteLine=/^(?:i\s|should\b|would\b|this\b|that\b|thanks\b|note\b|please\b|total\b|\(?\d+\s*(?:points?|pts?)\s*(?:left|remaining|over)?\)?$)/i;
function list(raw){
 const parts=raw.replace(/\s*=\s*\d+\s*(?:points?|pts?)?\s*(?=\n|$)/gi,'').split(/\s*[,;+]\s*|\s+and\s+|\n/i);
 const picks=[],warnings=[];
 for(let value of parts){
  value=value.trim();if(!value)continue;
  if(noteLine.test(value)&&!/^\d+\s*(points?|pts?)$/i.test(value))break;
  if(/^\d+\s*(points?|pts?)$/i.test(value)){warnings.push('Message includes spare points; verify the league cap.');continue;}
  const m=value.match(/^([A-Za-zÀ-ž0-9♀♂.'’% -]{1,65}?)(?:\s*\(\s*(\d{1,3})\s*\))?$/);
  if(!m||!/[a-z]/i.test(m[1])){warnings.push('Unrecognized list text: '+value.slice(0,100));continue;}
  picks.push({name:m[1].trim(),points:m[2]===undefined?null:Number(m[2])});
  if(picks.length>16)return null;
 }
 return {picks,warnings};
}
export function parseDiscordTrade(content){
 const text=clean(content);
 if(!text||text.length>2000||/https?:\/\//i.test(text))return null;
 const team=text.match(/^(?:team\s+)?trade\s+(?:with|w\/?|w\.)\s+(<@!?([1-9][0-9]{16,19})>|@[^\n]{1,80})\s*\n\s*([^\n]+?)\s+for\s+([^\n]+)(?:\n[\s\S]*)?$/i);
 let out,incoming,kind='free_agency',counterpartyId=null,counterparty=null;
 if(team){
  kind='manual_trade';counterpartyId=team[2]||null;counterparty=team[1];out=list(team[3]);incoming=list(team[4]);
 }else{
  // Anchor the first label to the start of a line; the opposite label may
  // follow inline or on its own line. Require exactly one OUT and one IN.
  const matches=[...text.matchAll(label)];
  if(matches.length!==2||matches[0][1].toLowerCase()!=='out'||matches[1][1].toLowerCase()!=='in'||!/^(?:\s*|[^\n]*\n\s*)$/.test(text.slice(0,matches[0].index)))return null;
  out=list(text.slice(matches[0].index+matches[0][0].length,matches[1].index));incoming=list(text.slice(matches[1].index+matches[1][0].length));
 }
 if(!out?.picks.length||!incoming?.picks.length)return null;
 return {kind,out:out.picks,in:incoming.picks,counterpartyId,counterparty,warnings:[...out.warnings,...incoming.warnings]};
}
// Explicit form aliases only. Never fuzzy-match a spelling or collapse forms.
export function tradeFormKey(s){
 let x=String(s||'').toLowerCase().trim().replace(/♀/g,'-f').replace(/♂/g,'-m');
 x=x.replace(/^mega[ -]+(.+?)[ -]+([xyz])$/,'$1-mega-$2').replace(/^mega[ -]+(.+)$/,'$1-mega').replace(/^primal[ -]+(groudon|kyogre)$/,'$1-primal');
 x=x.replace(/^(alolan|galarian|hisuian|paldean)[ -]+(.+)$/,(_,r,m)=>m+'-'+({alolan:'alola',galarian:'galar',hisuian:'hisui',paldean:'paldea'}[r]));
 // Common shorthand only for species known to have these specific forms.
 x=x.replace(/^(darmanitan|slowbro|slowking|weezing|rapidash|moltres|articuno|zapdos|corsola|farfetch.d|meowth|stunfisk|yamask|ponyta|mr[. -]*mime|zigzagoon|linoone|darumaka|sirfetch.d)[ -]g$/,'$1-galar')
 .replace(/^(qwilfish|samurott|typhlosion|decidueye|zoroark|zorua|braviary|lilligant|avalugg|goodra|sliggoo|growlithe|arcanine|voltorb|electrode|sneasel)[ -]h$/,'$1-hisui')
 .replace(/^(raichu|ninetales|vulpix|sandslash|sandshrew|muk|grimer|marowak|exeggutor|persian|meowth|geodude|graveler|golem|rattata|raticate|diglett|dugtrio)[ -]a$/,'$1-alola');
 return x.replace(/[^a-z0-9]/g,'');
}
export function proposeTrade(trade,info){
 const teams=info?.teams||[],free=(info?.available||[]).filter(x=>x.points!=null);
 const byKey=new Map(),put=(name,owner,points)=>{const k=tradeFormKey(name);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push({name,owner,points});};
 for(const t of teams)for(const mon of t.pokemon||[])put(typeof mon==='string'?mon:mon.name,t.name,null);
 for(const m of free)put(m.name,null,m.points);
 const warnings=[...(trade.warnings||[])],resolve=pick=>{
  const matches=byKey.get(tradeFormKey(pick.name))||[];
  if(matches.length!==1){warnings.push((matches.length?'Ambiguous':'Not found')+': '+pick.name);return null;}
  if(matches[0].points!=null&&pick.points!=null&&matches[0].points!==pick.points)warnings.push(pick.name+': Discord price differs from current Free Agency price.');
  return matches[0];
 };
 const out=trade.out.map(resolve),incoming=trade.in.map(resolve),own=[...new Set(out.filter(Boolean).map(x=>x.owner))],other=[...new Set(incoming.filter(Boolean).map(x=>x.owner))];
 const team=own.length===1?own[0]:null,otherTeam=trade.kind==='manual_trade'&&other.length===1?other[0]:null;
 if(!team||own.includes(null))warnings.push('Outgoing Pokémon must belong to one current franchise.');
 if(trade.kind==='manual_trade'){
  if(!otherTeam||otherTeam===team)warnings.push('Incoming Pokémon must belong to a different current franchise.');
 }else if(other.some(Boolean))warnings.push('An incoming Pokémon is already rostered. Check the original message and any corrections.');
 const duplicate=new Set([...trade.out,...trade.in].map(x=>tradeFormKey(x.name))).size!==trade.out.length+trade.in.length;
 if(duplicate)warnings.push('Duplicate Pokémon in exchange.');
 const complete=!!team&&out.every(x=>x&&x.owner===team)&&incoming.every(x=>x&&x.owner===(trade.kind==='manual_trade'?otherTeam:null))&&(trade.kind!=='manual_trade'||!!otherTeam&&otherTeam!==team)&&!duplicate;
 const operations=[{franchise:team||'',remove:out.filter(x=>x&&team&&x.owner===team).map(x=>x.name),add:incoming.filter(x=>x&&x.owner===null).map(x=>x.name)}];
 if(trade.kind==='manual_trade'){operations[0].add=[];operations.push({franchise:otherTeam&&otherTeam!==team?otherTeam:'',remove:incoming.filter(x=>x&&otherTeam&&otherTeam!==team&&x.owner===otherTeam).map(x=>x.name),add:[]});}
 return {kind:trade.kind,complete:complete&&warnings.length===0,operations,warnings};
}
