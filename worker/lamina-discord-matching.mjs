// Suggestions only. Every proposed coach and Pokémon must still be reviewed
// and recorded through the normal verified no-replacement ballot endpoint.
const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const clean=x=>typeof x==='string'&&!/https?:\/\/|\[link\]/i.test(x)&&norm(x)&&x.length<=80?x.trim():null;

// Keep aliases that identify exactly one account in the current league.
// A shared profile/Showdown name must not auto-fill either coach.
export function buildCoachHints(profiles,aliases){
 const owners=new Map(),names=new Map();
 for(const [user,raw] of [...profiles.map(p=>[p.id,p.username]),...aliases.map(a=>[a.voterId,a.alias])]){
  const name=clean(raw),key=norm(name);if(!user||!key)continue;
  if(!owners.has(key))owners.set(key,new Set());owners.get(key).add(user);
  if(!names.has(user))names.set(user,new Map());names.get(user).set(key,name);
 }
 return new Map([...names].map(([user,entries])=>[user,[...entries].filter(([key])=>owners.get(key)?.size===1).map(([,name])=>name)]));
}

export function suggestCoach(vote,slots){
 const names=new Set([vote.author,...(Array.isArray(vote.authorNames)?vote.authorNames:[])].map(clean).filter(Boolean).map(norm));
 const matches=slots.filter(c=>c.eligible&&(Array.isArray(c.discordHints)?c.discordHints:[c.label]).some(x=>names.has(norm(x))));
 return matches.length===1?matches[0].franchise:null;
}

// Explicit common form nicknames. Match the actual brought Pokémon list,
// never assign a species absent from the replay.
const formAliases={
 quaq:'Quaquaval',incin:'Incineroar',skele:'Skeledirge',gouging:'Gouging Fire',darmg:'Darmanitan-Galar',gdarm:'Darmanitan-Galar',galariandarmanitan:'Darmanitan-Galar',
 landot:'Landorus-Therian',landoi:'Landorus-Incarnate',tornt:'Tornadus-Therian',
 thundyt:'Thundurus-Therian',rotomw:'Rotom-Wash',rotomh:'Rotom-Heat',
 samurotth:'Samurott-Hisui',hsamurott:'Samurott-Hisui',hisuiansamurott:'Samurott-Hisui'
};
const normalizedCandidate=n=>norm(n);
export function suggestPokemon(raw,candidates){
 const key=norm(raw);if(!key)return '';
 const unique=rows=>rows.length===1?rows[0]:'';
 const exact=candidates.filter(n=>normalizedCandidate(n)===key||normalizedCandidate(n).replace('mega','')===key);
 if(exact.length)return unique(exact);
 const possessive=String(raw).match(/^(.+?)[’']s\s+Psychic Terrain$/i);if(possessive){const rows=candidates.filter(n=>norm(n)===norm(possessive[1])&&norm(n)==='tapulele');if(rows.length)return unique(rows);}
 if(formAliases[key]){const alias=norm(formAliases[key]);const rows=candidates.filter(n=>norm(n)===alias);return unique(rows);}
 if(key.length>=3){const rows=candidates.filter(n=>norm(n).startsWith(key));if(rows.length)return unique(rows);}
 return '';
}

export function proposeBallot(vote,match){
 const franchise=suggestCoach(vote,match.coachSlots||[]);
 const picks=Array.isArray(vote.picks)&&vote.picks.length===3?vote.picks.map(raw=>suggestPokemon(raw,match.candidates||[])):null;
 if(picks)for(const name of new Set(picks.filter(Boolean))){if(picks.filter(x=>x===name).length>1)for(let i=0;i<picks.length;i++)if(picks[i]===name)picks[i]='';}
 return {franchise,picks,complete:!!franchise&&!!picks&&picks.every(Boolean)};
}
