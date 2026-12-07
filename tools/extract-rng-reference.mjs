// Extract only literal, top-level Showdown move data. Never execute upstream code.
// Pin the source revision; the checked-in parser embeds the resulting snapshot so
// its exact SHA also binds its reference data. This is not a format approval.
export const revision='75b873fd929db7ebf13288ba446ed5acde2c80d4';
export function extractRngReference(source){
 const out={};
 for(const match of source.matchAll(/^\t(?:"([^"]+)"|([a-z0-9]+)): \{\n([\s\S]*?)^\t\},$/gm)){
  const id=match[1]||match[2],body=match[3];
  const field=(key,pattern)=>body.match(new RegExp('^\\t\\t'+key+': ('+pattern+'),$','m'))?.[1];
  const a=field('accuracy','true|[0-9]+'),category=field('category','"Physical"|"Special"|"Status"'),power=field('basePower','[0-9]+');
  if(!a||!category||power===undefined)continue;
  const status=field('status',"'[a-z]+'|\"[a-z]+\"")?.slice(1,-1)||null;
  const fixed=/^\t\t(?:damage:|damageCallback\(|ohko:)/m.test(body);
  const multihit=/^\t\tmultihit:/m.test(body);
  const effects=[];
  // Only simple literal target secondary effects; callbacks, self effects and
  // alternative outcomes cannot be interpreted as independent Bernoulli trials.
  const single=body.match(/^\t\tsecondary: \{\n([\s\S]*?)^\t\t\},$/m)?.[1];
  const plural=body.match(/^\t\tsecondaries: \[\n([\s\S]*?)^\t\t\],$/m)?.[1];
  const blocks=single?[single]:plural?plural.split(/\}, \{/):[];
  let complex=false;
  for(const block of blocks){
   const chance=Number(block.match(/\bchance:\s*(\d+(?:\.\d+)?),/)?.[1]??100);
   if(/\bon[A-Z]\w*\s*\(|\bself\s*:/.test(block)){complex=true;continue;}
   const s=block.match(/\bstatus:\s*['"]([a-z]+)['"],/)?.[1],v=block.match(/\bvolatileStatus:\s*['"]([a-z]+)['"],/)?.[1];
   const boosts=block.match(/\bboosts:\s*\{([^{}]+)\}/)?.[1];
   if(s)effects.push([chance,'status',s]);
   else if(v)effects.push([chance,v==='flinch'?'flinch':'volatileStatus',v]);
   else if(boosts){const vals=Object.fromEntries([...boosts.matchAll(/\b(atk|def|spa|spd|spe|accuracy|evasion):\s*(-?\d+)/g)].map(m=>[m[1],Number(m[2])]));if(Object.keys(vals).length)effects.push([chance,'boost',JSON.stringify(vals)]);else complex=true;}
   else complex=true;
  }
  if(id==='triattack'){effects.length=0;effects.push([20,'status-group','brn|frz|par']);complex=false;}
  out[id]=[a==='true'?true:Number(a),category.slice(1,-1),Number(power),Number(field('critRatio','[0-9]+')||1),field('willCrit','true')==='true',status,fixed,multihit,effects,complex];
 }
 if(Object.keys(out).length<900)throw Error('Incomplete pinned move reference');
 return out;
}

// Usage: node tools/extract-rng-reference.mjs <pinned moves.ts>
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(extractRngReference(readFileSync(process.argv[2],'utf8'))));
