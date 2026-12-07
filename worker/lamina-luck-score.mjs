// Signed Bernoulli residual accounting for explicitly verified eligible rolls.
// Observations and reference probabilities must never be promoted implicitly.
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const fresh=()=>({opportunities:0,expected:0,observed:0,positive:0,negative:0,net:0,variance:0,deterministic:0});
const bucket=(map,key)=>map[key]??=(fresh());
const keyOf=x=>x&&['p1','p2'].includes(x.side)&&typeof x.pokemon==='string'&&x.pokemon.trim()?x.side+'|'+x.pokemon:null;
function add(b,p,y,sign){const residual=sign*(y-p);b.opportunities++;b.expected+=sign===1?p:1-p;b.observed+=sign===1?y:1-y;b.positive+=Math.max(0,residual);b.negative+=Math.max(0,-residual);b.net+=residual;b.variance+=p*(1-p);}
function final(b,minVariance){return {...b,adjusted:b.variance>=minVariance?b.net/Math.sqrt(b.variance):null};}
export function scoreVerifiedRolls(rows,{minimumVariance=5}={}){
 if(!Array.isArray(rows)||!finite(minimumVariance)||minimumVariance<=0)throw Error('invalid roll input');
 const teams={p1:fresh(),p2:fresh()},pokemon=Object.create(null),unallocated={p1:fresh(),p2:fresh()},categories=Object.create(null),seen=new Set();
 let accepted=0,excluded=0,deterministic=0;
 for(const x of rows){
  const actor=keyOf(x?.actor),target=keyOf(x?.target),a=x?.actor?.side;
  const unilateral=['paralysis','confusion','protect','freeze'].includes(x?.kind)&&x?.target===null&&x?.counterpart==='team-only';
  const b=unilateral?(a==='p1'?'p2':'p1'):x?.target?.side;
  const valid=actor&&(target||unilateral)&&a!==b&&typeof x.id==='string'&&x.id.length>0&&typeof x.kind==='string'&&x.kind.length>0;
  if(typeof x?.id==='string'&&seen.has(x.id))throw Error('duplicate roll ID');
  if(typeof x?.id==='string')seen.add(x.id);
  const p=x?.probability,y=x?.success===true?1:x?.success===false?0:null;
  if(!valid||x.eligibility!=='verified'||x.probabilityKind!=='effective-verified'||!finite(p)||p<0||p>1||y===null){excluded++;continue;}
  if(p===0||p===1){if(y!==p)throw Error('contradictory deterministic outcome');deterministic++;teams[a].deterministic++;teams[b].deterministic++;bucket(pokemon,actor).deterministic++;(unilateral?unallocated[b]:bucket(pokemon,target)).deterministic++;continue;}
  accepted++;add(teams[a],p,y,1);add(teams[b],p,y,-1);add(bucket(pokemon,actor),p,y,1);add(unilateral?unallocated[b]:bucket(pokemon,target),p,y,-1);
  const c=categories[x.kind]??={p1:fresh(),p2:fresh()};add(c[a],p,y,1);add(c[b],p,y,-1);
 }
 const total=accepted+excluded+deterministic;
 return {version:1,accepted,excluded,deterministic,coverage:total?accepted/total:null,minimumVariance,unallocated:Object.fromEntries(Object.entries(unallocated).map(([k,v])=>[k,final(v,minimumVariance)])),teams:Object.fromEntries(Object.entries(teams).map(([k,v])=>[k,final(v,minimumVariance)])),pokemon:Object.fromEntries(Object.entries(pokemon).map(([k,v])=>[k,final(v,minimumVariance)])),categories:Object.fromEntries(Object.entries(categories).map(([k,c])=>[k,Object.fromEntries(Object.entries(c).map(([s,v])=>[s,final(v,minimumVariance)]))]))};
}
