import {rarityGroups} from './lamina-achievement-rarity.mjs';
import {loadCosmeticCopy,saveCosmeticCopy} from './lamina-cosmetic-copy.mjs';
import {trophyNames,saveTrophyName} from './lamina-championship-names.mjs';
import {SPIRIT_ID,SPIRIT_ADMIN_GRANT,isSpiritTheme,SPIRIT_TITLES,firstSpiritVictor,spiritOwnership,spiritAppearance,publicSpiritCosmetics,ownSpiritAnchors} from './lamina-spirit-covenant.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {VICTOR_KEYS,victorThemeId,isVictorTheme,victorBannerKey,cleanVictorAppearance,victorOwnership,victorOwnershipFromClaims,victorAppearance,victorPublicAppearance,victorMuseum,grantVictorCosmetics,publicVictorCosmetics} from './lamina-victor-rewards.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {ownershipKey,projectRosters,readSeasonSnapshot} from './lamina-ownership.mjs';
const res=(status,body)=>({status,body});
const profileAccents=new Set(['slate','gold','blue','green','rose','violet']);
const championBanners=new Set(['champion-gilded','champion-platinum','champion-crimson']);
const seasonNumber=name=>{const m=String(name||'').match(/\bseason[\s_-]*(\d{1,4})(?!\d)/i);return m?Number(m[1]):null;};
const bannerId=season=>{const s=String(season||'').trim().toLowerCase(),n=seasonNumber(s);return n>0?'champion-season-'+n:'champion-trophy-'+Array.from(s,c=>c.codePointAt(0).toString(16).padStart(6,'0')).join('');};
const isSeasonBanner=id=>typeof id==='string'&&(/^champion-season-[1-9][0-9]{0,3}$/.test(id)||/^champion-trophy-(?:[a-f0-9]{6}){1,160}$/.test(id));
const isChampionBanner=id=>championBanners.has(id)||isSeasonBanner(id);
const ownsChampionBanner=(id,earned)=>!!earned?.length&&(championBanners.has(id)||earned.some(award=>bannerId(award.season)===id));
const profileBanners=new Set(['auto','arena','spectrum','summit','midnight','verdant','covenant-acuity','covenant-verity','covenant-valor',...championBanners]);
const guardianBanners=new Set(['covenant-acuity','covenant-verity','covenant-valor']);
const guardianProfile=v=>guardianBanners.has(v?.banner)||v?.frame==='guardian';
const cleanProfileText=(x,max)=>typeof x==='string'&&x.length<=max?x.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').trim():null;
function cleanPublicProfile(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['headline','bio','accent','banner','frame'].includes(k)))return null;
 const headline=cleanProfileText(v.headline,60),bio=cleanProfileText(v.bio,280);
 if(headline===null||bio===null||!profileAccents.has(v.accent)||Object.hasOwn(v,'banner')&&!profileBanners.has(v.banner)&&!isSeasonBanner(v.banner)&&!victorBannerKey(v.banner)||Object.hasOwn(v,'frame')&&!['standard','guardian'].includes(v.frame))return null;
 return {headline,bio,accent:v.accent,...(Object.hasOwn(v,'banner')?{banner:v.banner}:{}),...(Object.hasOwn(v,'frame')?{frame:v.frame}:{})};
}
const defaultPublicProfile={headline:'',bio:'',accent:'slate'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const widgets=['overview','threats','typechart','coverage','switch','speed','damage','notebook','checklist'];
const prepTools=new Set(['overview','threats','planner','typechart','coverage','switch','speed','matches','notebook','checklist','findings','gameplan']);
const pilotTools=new Set(['overview','threats','typechart','coverage','switch','speed','notebook']);
const prepPages=new Set(['overview','scouting','analysis','prep']);
const defaults={overview:'overview',threats:'scouting',matches:'scouting',planner:'analysis',typechart:'analysis',coverage:'analysis',switch:'analysis',speed:'analysis',notebook:'prep',checklist:'prep',findings:'prep',gameplan:'prep'};
export function cleanPrepLayout(raw){
 if(!Array.isArray(raw))return null;
 const seen=new Set(),out=[];
 for(const w of raw){if(!prepTools.has(w?.id)||seen.has(w.id))continue;seen.add(w.id);out.push({id:w.id,width:w.width==='half'?'half':'full',page:prepPages.has(w.page)?w.page:defaults[w.id]});}
 return out;
}
export const worksheetSections=['overview','scouting','typechart','coverage','speed','utility','switch','notebook'];
// The roster/selection and private notebook always remain reachable.
export function cleanWorksheetLayout(raw){
 if(!Array.isArray(raw))return null;
 // Migrate the exact previous six-section preference, retaining its order.
 if(raw.length===6&&!raw.some(x=>x?.id==='coverage')){const i=raw.findIndex(x=>x?.id==='typechart');if(i<0)return null;raw=[...raw.slice(0,i+1),{id:'coverage',visible:true},...raw.slice(i+1)];}
 if(raw.length===7&&!raw.some(x=>x?.id==='scouting')){raw=[raw[0],{id:'scouting',visible:true},...raw.slice(1)];}
 if(raw.length!==worksheetSections.length)return null;
 if(raw.some(x=>!x||typeof x!=='object'||!worksheetSections.includes(x.id)||typeof x.visible!=='boolean'))return null;
 if(new Set(raw.map(x=>x.id)).size!==worksheetSections.length||raw[0].id!=='overview'||raw.some(x=>['overview','notebook'].includes(x.id)&&!x.visible))return null;
 return raw.map(({id,visible})=>({id,visible}));
}
export const prepSheetColumns=['Abilities','BST','HP','ATK','DEF','SPA','SPD','Weak to','Brought / entered'];
export function cleanPrepSheetView(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![5,6,7].includes(Object.keys(raw).length)||Object.keys(raw).some(k=>!['layout','sort','possible','common','columns','speedDisplay','presentationVersion'].includes(k))||(Object.hasOwn(raw,'presentationVersion')&&raw.presentationVersion!==2)||(Object.hasOwn(raw,'speedDisplay')&&!['numbers','bars'].includes(raw.speedDisplay))||!['speed','side'].includes(raw.layout)||!['speed','draft','name'].includes(raw.sort)||typeof raw.possible!=='boolean'||typeof raw.common!=='boolean'||!Array.isArray(raw.columns)||raw.columns.length>prepSheetColumns.length||raw.columns.some(c=>!prepSheetColumns.includes(c))||new Set(raw.columns).size!==raw.columns.length)return null;
 return {layout:raw.layout,sort:raw.sort,possible:raw.possible,common:raw.common,columns:[...raw.columns],...(Object.hasOwn(raw,'presentationVersion')?{presentationVersion:2}:{}),...(Object.hasOwn(raw,'speedDisplay')?{speedDisplay:raw.speedDisplay}:{})};
}
const paletteIds=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(x=>typeof x==='string'&&/^[a-z0-9-]{1,60}$/.test(x)&&x!=='custom');
const safeList=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(x=>typeof x==='string'&&x.trim()&&x.length<=120);
export function cleanAchievementShowcase(raw){
 if(!Array.isArray(raw)||raw.length>5||raw.some(x=>typeof x!=='string'||!/^[A-Z][0-9]{2}$/.test(x))||new Set(raw).size!==raw.length)return null;
 return [...raw];
}
export function ownedShowcase(raw,definitions,awards){
 const ids=cleanAchievementShowcase(raw);if(!ids)return null;
 const known=new Set(definitions.map(r=>r.id)),earned=new Set(awards.map(a=>a.achievementId));
 return ids.every(id=>known.has(id)&&earned.has(id))?ids:null;
}
const publicRarity=new Map(Object.entries(rarityGroups).flatMap(([tier,ids])=>ids.map(id=>[id,tier])));
const rarityRank={unrated:0,poke:1,great:2,ultra:3,master:4,cherish:5};
// An explicit selection, including [], is authoritative. For a coach who has
// not made a selection, share only earned non-secret highlights. Secret
// achievements remain opt-in even when the underlying museum is public.
export function selectPublicShowcase(pins,definitions,awards){
 const counts=new Map();
 for(const a of awards)counts.set(a.achievementId,(counts.get(a.achievementId)||0)+(a.count||1));
 const known=new Map(definitions.filter(d=>counts.has(d.id)).map(d=>[d.id,d]));
 const rank=d=>rarityRank[d.secret?'cherish':publicRarity.get(d.id)||'unrated'];
 const picked=pins===null?[...known.values()].filter(d=>!d.secret).sort((a,b)=>rank(b)-rank(a)||counts.get(b.id)-counts.get(a.id)||a.name.localeCompare(b.name)).slice(0,5):pins.flatMap(id=>known.has(id)?[known.get(id)]:[]);
 return picked.map(d=>({id:d.id,name:d.name,secret:d.secret===true}));
}
const decode=s=>{try{return JSON.parse(s)||{};}catch{return {};}};
// This cosmetic is earned, never granted from a client preference. Missing
// optional discovery storage must not interfere with other preferences.
async function lakeGuardianOwnership(db,userId){
 try{return !!await db.prepare("SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id='origin-cipher'").bind(userId).first();}
 catch(e){if(/no such table: lamina_discovery_claims/i.test(String(e?.message)))return false;throw e;}
}
async function equippedLakeGuardians(db,leagueId,participants){
 if(!participants.length)return [];
 try{
  const rows=(await db.prepare(`SELECT d.user_id AS userId FROM lamina_discovery_claims d
   JOIN match_prep_layouts p ON p.user_id=d.user_id
   JOIN league_members m ON m.user_id=d.user_id AND m.league_id=? AND m.status='active'
   WHERE d.discovery_id='origin-cipher' AND CASE WHEN json_valid(p.layout) THEN json_extract(p.layout,'$.laminaPreferences.lakeGuardian') END=1`).bind(leagueId).all()).results||[];
  const equipped=new Set(rows.map(x=>x.userId));
  // Only confirmed, participating franchises in this authorized league.
  return participants.filter(x=>equipped.has(x.userId)).map(x=>x.franchiseId);
 }catch(e){if(/no such table: lamina_discovery_claims/i.test(String(e?.message)))return [];throw e;}
}
function signature(roster,name){const matches=roster.filter(m=>ownershipKey(m.name)===ownershipKey(name));return typeof name==='string'&&name.trim()&&matches.length===1?matches[0].name:null;}
async function context(db,userId,email,leagueId){
 const a=await loadPilotLeague(db,userId,email,leagueId);if(a.status!==200)return a;
 const season=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 const teamRows=season?projectRosters(readSeasonSnapshot(season.data)).teams:[];
 const rows=season?(await db.prepare(`SELECT a.user_id AS userId,f.id AS franchiseId,f.name AS franchiseName,p.signature_pokemon AS signature
 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active'
 JOIN league_members m ON m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active'
 JOIN league_season_memberships sm ON sm.user_id=a.user_id AND sm.league_id=a.league_id AND sm.season_id=? AND sm.status='participating'
 LEFT JOIN league_member_preferences p ON p.user_id=a.user_id AND p.league_id=a.league_id
 WHERE a.league_id=? AND a.status='active' LIMIT 401`).bind(season.id,leagueId).all()).results||[]:[];
 if(rows.length>400)throw Error('Directory limit');
 const unique=rows.filter(x=>rows.filter(y=>y.userId===x.userId||y.franchiseId===x.franchiseId).length===1);
 const roster=x=>teamRows.find(t=>t.franchiseName===x.franchiseName)?.pokemon||[];
 const own=unique.find(x=>x.userId===userId&&x.franchiseId===a.body.activeFranchise?.franchiseId)||null;
 return res(200,{season,own,roster:own?roster(own):[],participants:unique,signatures:unique.flatMap(x=>{const name=signature(roster(x),x.signature);return name?[{franchiseId:x.franchiseId,signaturePokemon:name}]:[];})});
}
const accountAppearanceFields=new Set(['theme','themeFavorites','themeRecent','spriteStyle','animatedSprites']);
const accountIdentity=async(db,userId,email)=>!!await db.prepare('SELECT id FROM legacy_auth_users WHERE id=? AND lower(email)=lower(?) LIMIT 1').bind(userId,email).first();
function appearanceFields(p,cosmetics,victorRewards){
 const allowedPalette=id=>isVictorTheme(id)?victorRewards.allowedThemes.includes(id):!isSpiritTheme(id)||cosmetics.allowedThemes.includes(id);
 return {theme:typeof p.theme==='string'&&allowedPalette(p.theme)?p.theme:null,spriteStyle:['2d','3d'].includes(p.spriteStyle)?p.spriteStyle:null,animatedSprites:typeof p.animatedSprites==='boolean'?p.animatedSprites:null,themeFavorites:paletteIds(p.themeFavorites,200)?p.themeFavorites.filter(allowedPalette):[],themeRecent:paletteIds(p.themeRecent,12)?p.themeRecent.filter(allowedPalette):[]};
}
// Account appearance is deliberately independent of league membership. It does
// not project league data, private prep content, other members, or quest state.
export async function loadAccountAppearance(db,userId,email){
 if(!await accountIdentity(db,userId,email))return res(403,{error:'Account identity unavailable'});
 const row=await db.prepare('SELECT layout FROM match_prep_layouts WHERE user_id=?').bind(userId).first();
 const p=decode(row?.layout).laminaPreferences||{};
 const [spiritOwned,victorOwned]=await Promise.all([spiritOwnership(db,userId),victorOwnership(db,userId)]);
 const spirit=spiritAppearance(p,spiritOwned),victorRewards=victorAppearance(p,victorOwned);
 return res(200,{accountId:userId,...appearanceFields(p,spirit,victorRewards),spirit:{allowedThemes:spirit.allowedThemes},victorRewards:{allowedThemes:victorRewards.allowedThemes}});
}
export async function loadPreferences(db,userId,email,leagueId){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,own,roster,signatures,participants}=c.body;
 const row=await db.prepare('SELECT layout FROM match_prep_layouts WHERE user_id=?').bind(userId).first();
 const layout=decode(row?.layout),p=layout.laminaPreferences||{},l=p.leagues?.[leagueId]||{};
 const legacy=Array.isArray(layout.widgets)?layout.widgets.map(x=>x.id).filter(x=>widgets.includes(x)):null;
 const {publicChampionships}=await import('./lamina-career.mjs');
 const [lakeUnlocked,lakeGuardians,spiritOwned,publicSpirit,champions,victorOwned,publicVictor]=await Promise.all([lakeGuardianOwnership(db,userId),equippedLakeGuardians(db,leagueId,participants),spiritOwnership(db,userId),publicSpiritCosmetics(db,leagueId,participants),publicChampionships(db,leagueId,[userId,...participants.map(x=>x.userId)]),victorOwnership(db,userId),publicVictorCosmetics(db,leagueId,participants)]);
 const paired=new Map(publicSpirit.map(x=>[x.franchiseId,x]));
 for(const x of publicVictor)paired.set(x.franchiseId,{...(paired.get(x.franchiseId)||{}),...x});
 for(const x of participants){const championships=champions.get(x.userId);if(championships?.length)paired.set(x.franchiseId,{...(paired.get(x.franchiseId)||{franchiseId:x.franchiseId}),championships});}
 const spiritPublic=[...paired.values()];
 const cosmetics=spiritAppearance(p,spiritOwned);const ownChampionships=champions.get(userId);if(ownChampionships?.length)cosmetics.championships=ownChampionships;if(spiritOwned.final){const anchors=await ownSpiritAnchors(db,userId);if(anchors)cosmetics.anchors=anchors;}
 const victorRewards=victorAppearance(p,victorOwned);
 return res(200,{leagueId,trophyNames:await trophyNames(db,leagueId),cosmeticCopy:await loadCosmeticCopy(db,leagueId),seasonId:season?.id??null,...appearanceFields(p,cosmetics,victorRewards),watchlist:safeList(l.watchlist,200)?l.watchlist:null,widgets:Array.isArray(p.widgets)?p.widgets.filter(x=>widgets.includes(x)):legacy,prepLayout:cleanPrepLayout(p.prepLayout)??(Array.isArray(layout.widgets)&&layout.widgets.length?cleanPrepLayout(layout.widgets):null),prepPilotLayout:cleanPrepLayout(p.prepPilotLayout)?.filter(w=>pilotTools.has(w.id))??null,prepWorksheetLayout:cleanWorksheetLayout(l.prepWorksheetLayout),prepSheetView:cleanPrepSheetView(l.prepSheetView),achievementShowcase:cleanAchievementShowcase(l.achievementShowcase),canEditSignature:!!own,signaturePokemon:own?signature(roster,own.signature):null,signatures,...(lakeUnlocked?{lakeGuardianUnlocked:true,lakeGuardian:p.lakeGuardian===true}:{}),...(lakeGuardians.length?{lakeGuardians}:{}),...(cosmetics.unlocked||spiritOwned.titles.length||ownChampionships?.length?{spirit:cosmetics}:{}),...(spiritPublic.length?{spiritPublic}:{}),...(victorRewards.owned.length?{victorRewards}:{})});
}
// The social gallery is a deliberately separate, league-authorized projection.
 // Nothing from a coach's private notes, quest progress, email, or preferences
 // is returned; only equipped cosmetics, verified pins and opted-in museum items.
export async function loadSocialHub(db,userId,email,leagueId,{ownOnly=false}={}){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 if(!await db.prepare("SELECT 1 AS active FROM leagues WHERE id=? AND status='active'").bind(leagueId).first())return res(404,{error:'League not available'});
 const rows=(await db.prepare(`SELECT m.user_id AS userId,p.username AS coachName,l.layout,
   (SELECT CASE WHEN COUNT(DISTINCT f.id)=1 THEN MAX(f.name) ELSE NULL END FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' WHERE a.league_id=m.league_id AND a.user_id=m.user_id AND a.status='active') AS franchiseName
   FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id LEFT JOIN match_prep_layouts l ON l.user_id=m.user_id
   WHERE m.league_id=? AND m.status='active' AND EXISTS(SELECT 1 FROM league_members viewer WHERE viewer.league_id=m.league_id AND viewer.user_id=? AND viewer.status='active')
   AND (?=0 OR m.user_id=?) ORDER BY COALESCE(p.username,''),m.user_id LIMIT 401`).bind(leagueId,userId,ownOnly?1:0,userId).all()).results||[];
 if(rows.length>400)return res(409,{error:'League directory exceeds the supported size'});
 let claims=[];
 try{claims=(await db.prepare(`SELECT d.user_id AS userId,d.discovery_id AS discoveryId,d.claimed_at AS claimedAt FROM lamina_discovery_claims d JOIN league_members m ON m.user_id=d.user_id AND m.league_id=? AND m.status='active' WHERE EXISTS(SELECT 1 FROM league_members viewer WHERE viewer.league_id=m.league_id AND viewer.user_id=? AND viewer.status='active') AND (?=0 OR d.user_id=?)`).bind(leagueId,userId,ownOnly?1:0,userId).all()).results||[];}
 catch(e){if(!/no such table: lamina_discovery_claims/i.test(String(e?.message)))throw e;}
 const {REWARDS}=await import('./lamina-discovery-state.mjs');
 const {projectDiscoveryAchievements}=await import('./lamina-discovery-achievements.mjs');
 const {achievementReleasePublished}=await import('./lamina-release-spotlight.mjs');
 const published=await achievementReleasePublished(db),byUser=new Map(),victor=claims.some(c=>c.discoveryId===SPIRIT_ID)?await firstSpiritVictor(db):null;
 const {publicChampionships}=await import('./lamina-career.mjs');
 const championships=await publicChampionships(db,leagueId,rows.map(r=>r.userId));
 const {readLeagueShowcaseAwards,BATTLE_ACHIEVEMENTS}=await import('./lamina-achievement-catalog.mjs');
 const battle=published?await readLeagueShowcaseAwards(db,leagueId,ownOnly?userId:null):{ready:false,byUser:new Map()};
 for(const c of claims){if(!byUser.has(c.userId))byUser.set(c.userId,[]);byUser.get(c.userId).push(c);}
 const entries=[];
 // Batch verified public awards before projection; bound concurrent profile reads.
 for(let i=0;i<rows.length;i+=8){
  const group=await Promise.all(rows.slice(i,i+8).map(async row=>{
   const p=decode(row.layout)?.laminaPreferences||{},l=p.leagues?.[leagueId]||{},mine=byUser.get(row.userId)||[],ids=new Set(mine.map(c=>c.discoveryId));
   const victorOwned=victorOwnershipFromClaims(ids),victorRewards=victorAppearance(p,victorOwned),victorEquipped=victorPublicAppearance(p,victorOwned);
   const appearance=spiritAppearance(p,{final:ids.has(SPIRIT_ID),adminGrant:ids.has(SPIRIT_ADMIN_GRANT),titles:Object.keys(SPIRIT_TITLES).filter(id=>ids.has(SPIRIT_TITLES[id].claim))});
   const {crest,banner,title,adminGranted,shareAnchors}=appearance;
   const spirit=crest||banner||title?{crest,banner,title,...(adminGranted?{adminGranted:true}:{}),...(shareAnchors&&banner?{anchors:await ownSpiritAnchors(db,row.userId)}:{})}:null;
   const pins=published?cleanAchievementShowcase(l.achievementShowcase):[];
   const discoveries=projectDiscoveryAchievements(mine),battleAwards=battle.byUser.get(row.userId)||[];
   const showcase=selectPublicShowcase(pins,[...discoveries.definitions,...BATTLE_ACHIEVEMENTS],[...discoveries.awards,...battleAwards]);
   // Default to a league-visible cabinet; an explicit opt-out always wins.
   const shared=l.shareMuseum!==false,museum=shared?mine.flatMap(c=>{const r=Object.hasOwn(REWARDS,c.discoveryId)?REWARDS[c.discoveryId]:null;return r?[{id:r.id,name:r.name,kind:r.kind,mark:r.mark}]:[];}):[];
   if(shared)museum.push(...victorMuseum(victorOwned));
   const label=x=>typeof x==='string'?x.trim().slice(0,100):'';
   const final=ids.has(SPIRIT_ID),granted=ids.has(SPIRIT_ADMIN_GRANT),permitted=final||granted;
   const profile=cleanPublicProfile(l.publicProfile)||{...defaultPublicProfile};
   if(!permitted){if(guardianBanners.has(profile.banner))profile.banner='auto';if(profile.frame==='guardian')profile.frame='standard';}
   if(isChampionBanner(profile.banner)&&!ownsChampionBanner(profile.banner,championships.get(row.userId)))profile.banner='auto';
   if(victorBannerKey(profile.banner)&&!victorOwned.owned.includes(victorBannerKey(profile.banner)))profile.banner='auto';
   // Completion remains private unless the earned artifact or appearance is deliberately public.
   const honor=final&&(shared||guardianProfile(profile)||crest||banner||title==='guardian-title')?'earned':granted&&guardianProfile(profile)?'admin':null;
   return {name:label(row.coachName)||label(row.franchiseName)||'League member',franchise:label(row.franchiseName)||null,own:row.userId===userId,spirit,...(victorEquipped?{victor:victorEquipped}:{}),...(row.userId===userId&&victorRewards.owned.length?{victorRewards}:{}),lakeGuardian:p.lakeGuardian===true&&ids.has('origin-cipher'),museumShared:shared,museum,showcase,profile,...(row.userId===userId&&permitted?{profileRewards:{guardian:true,adminIssued:!final}}:{}),...((honor==='earned'||row.userId===userId)&&final&&row.userId===victor?{firstVictor:true}:{}),...(honor?{covenantHonor:honor}:{}),championships:championships.get(row.userId)||[]};
  }));entries.push(...group);
 }
 entries.sort((a,b)=>Number(b.own)-Number(a.own)||a.name.localeCompare(b.name));
 return res(200,{readOnly:true,leagueId,profiles:entries});
}
export async function savePreferences(db,userId,email,leagueId,p){
 const accountScope=leagueId==='account';
 let c;
 if(!accountScope){c=await context(db,userId,email,leagueId);if(c.status!==200)return c;}
 if(!p||typeof p!=='object'||Array.isArray(p))return res(400,{error:'Invalid preference'});
 const keys=Object.keys(p);if(keys.length!==1)return res(400,{error:'Save one preference at a time'});
 const field=keys[0],v=p[field];
 if(accountScope){if(!accountAppearanceFields.has(field))return res(403,{error:'This preference requires a league workspace'});if(!await accountIdentity(db,userId,email))return res(403,{error:'Account identity unavailable'});}
 if(field==='victorAdminUnlock')return grantVictorCosmetics(db,userId,v);
 if(field==='championshipTrophyName')return saveTrophyName(db,leagueId,userId,v);
 if(field==='cosmeticCopy')return saveCosmeticCopy(db,leagueId,userId,v);
 if(field==='signature'){
   if(!v||typeof v!=='object'||!Object.hasOwn(v,'name'))return res(400,{error:'Invalid signature'});
   const {season,own,roster}=c.body;
   if(!own||!season)return res(403,{error:'Participating franchise required'});
   if(v?.seasonId!==season.id)return res(409,{error:'Season changed'});
   const name=v.name===null?null:signature(roster,v.name);
   if(v.name!==null&&!name)return res(400,{error:'Choose a Pokémon from your roster'});
   const r=await db.prepare(`INSERT INTO league_member_preferences(league_id,user_id,signature_pokemon,updated_at)
   SELECT s.league_id,?,?,CURRENT_TIMESTAMP FROM league_seasons s WHERE s.id=? AND s.league_id=? AND s.status='active' AND s.data=? AND EXISTS(SELECT 1 FROM leagues l WHERE l.id=s.league_id AND l.status='active')
   AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active')
   AND EXISTS(SELECT 1 FROM league_season_memberships sm WHERE sm.league_id=s.league_id AND sm.season_id=s.id AND sm.user_id=? AND sm.status='participating')
   AND EXISTS(SELECT 1 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' WHERE a.league_id=s.league_id AND a.user_id=? AND a.franchise_id=? AND a.status='active')
   AND (SELECT COUNT(*) FROM franchise_assignments a WHERE a.league_id=s.league_id AND a.status='active' AND (a.user_id=? OR a.franchise_id=?))=1
   ON CONFLICT(league_id,user_id) DO UPDATE SET signature_pokemon=excluded.signature_pokemon,updated_at=CURRENT_TIMESTAMP RETURNING signature_pokemon`).bind(userId,name,season.id,leagueId,season.data,userId,userId,userId,own.franchiseId,userId,own.franchiseId).all();
   return r.results?.length===1?res(200,{saved:true,signaturePokemon:name}):res(409,{error:'Roster or membership changed'});
 }
 if(field==='spiritThemeChoice'){
   if(!isSpiritTheme(v))return res(400,{error:'Choose one of the three Covenant themes'});
   const owned=await spiritOwnership(db,userId);
   if(!owned.final)return res(403,{error:'Complete the Covenant first'});
   // A stale chooser is harmless for the first victor: equip but never lock.
   if(owned.firstVictor)return savePreferences(db,userId,email,leagueId,{theme:v});
   const r=await db.prepare(`INSERT INTO match_prep_layouts(user_id,layout)
   SELECT ?,json(?) WHERE EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id AND l.status='active' WHERE m.user_id=? AND m.league_id=? AND m.status='active')
   AND EXISTS(SELECT 1 FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?)
   ON CONFLICT(user_id) DO UPDATE SET layout=json_patch(COALESCE(match_prep_layouts.layout,'{}'),excluded.layout),updated_at=CURRENT_TIMESTAMP
   WHERE json_extract(match_prep_layouts.layout,'$.laminaPreferences.spiritThemeChoice') IS NULL OR json_extract(match_prep_layouts.layout,'$.laminaPreferences.spiritThemeChoice')=?
   RETURNING user_id`).bind(userId,JSON.stringify({laminaPreferences:{spiritThemeChoice:v,theme:v}}),userId,leagueId,userId,SPIRIT_ID,v).all();
   return r.results?.length===1?res(200,{saved:true,themeChoice:v}):res(409,{error:'Your permanent theme choice has already been recorded or membership changed'});
 }
 const requestedThemes=field==='theme'?[v]:['themeFavorites','themeRecent'].includes(field)&&Array.isArray(v)?v:[];
 if(requestedThemes.some(isSpiritTheme)){
   const row=await db.prepare('SELECT layout FROM match_prep_layouts WHERE user_id=?').bind(userId).first();
   const appearance=spiritAppearance(decode(row?.layout).laminaPreferences||{},await spiritOwnership(db,userId));
   if(requestedThemes.some(id=>isSpiritTheme(id)&&!appearance.allowedThemes.includes(id)))return res(403,{error:'This Covenant theme is not yours to equip'});
 }
 if(requestedThemes.some(isVictorTheme)){
   const owned=await victorOwnership(db,userId),allowed=victorAppearance({},owned).allowedThemes;
   if(requestedThemes.some(id=>isVictorTheme(id)&&!allowed.includes(id)))return res(403,{error:'This Victor theme is not yours to equip'});
 }
 const victorBanner=field==='publicProfile'&&cleanPublicProfile(v)?victorBannerKey(v.banner):null;
 if(victorBanner&&!(await victorOwnership(db,userId)).owned.includes(victorBanner))return res(403,{error:'This Victor banner is not yours to equip'});
 let patch,requiredClaim=null,allowAdminGrant=false;
 if(requestedThemes.some(isSpiritTheme)||(['spiritCrest','spiritBanner','spiritShareAnchors'].includes(field)&&v===true))requiredClaim=SPIRIT_ID;
 if(field==='publicProfile'&&cleanPublicProfile(v)&&guardianProfile(v))requiredClaim=SPIRIT_ID;
 if(field==='publicProfile'&&cleanPublicProfile(v)&&isChampionBanner(v.banner)){
   const {publicChampionships}=await import('./lamina-career.mjs');
   const earned=await publicChampionships(db,leagueId,[userId]);
   if(!ownsChampionBanner(v.banner,earned.get(userId)))return res(403,{error:'Win the corresponding verified league championship to equip this banner'});
 }
 if(requiredClaim===SPIRIT_ID&&field!=='spiritShareAnchors')allowAdminGrant=true;
 if(field==='spiritTitle'&&typeof v==='string'&&Object.hasOwn(SPIRIT_TITLES,v))requiredClaim=SPIRIT_TITLES[v].claim;
 if(requiredClaim){const owned=await spiritOwnership(db,userId);if(requiredClaim===SPIRIT_ID?!(owned.final||(allowAdminGrant&&owned.adminGrant)):!owned.titles.includes(v))return res(403,{error:'This cosmetic has not been earned'});}
 if(field==='victorEquipSet'){
   if(!VICTOR_KEYS.includes(v))return res(400,{error:'Invalid Victor set'});
   const owned=await victorOwnership(db,userId);if(!owned.owned.includes(v))return res(403,{error:'This Victor set is not yours to equip'});
   patch={victorAppearance:{crest:v,banner:v,title:v},...(v==='mastery'?{}:{theme:victorThemeId(v)})};
 }
 else if(field==='victorAppearance'){
   const a=cleanVictorAppearance(v);if(!a)return res(400,{error:'Invalid Victor appearance'});
   const owned=await victorOwnership(db,userId);if(Object.values(a).some(k=>k!==null&&!owned.owned.includes(k)))return res(403,{error:'This Victor cosmetic is not yours to equip'});
   patch={victorAppearance:a};
 }
 else if(field==='spiritTitle'&&(v===null||(typeof v==='string'&&Object.hasOwn(SPIRIT_TITLES,v))))patch={spiritTitle:v};
 else if(['spiritCrest','spiritBanner','spiritShareAnchors'].includes(field)&&typeof v==='boolean')patch={[field]:v};
 else if(field==='theme'&&typeof v==='string'&&/^[a-z0-9-]{1,60}$/.test(v)&&v!=='custom')patch={theme:v};
 else if(field==='themeFavorites'&&paletteIds(v,200))patch={themeFavorites:[...new Set(v)]};
 else if(field==='themeRecent'&&paletteIds(v,12))patch={themeRecent:[...new Set(v)]};
 else if(field==='spriteStyle'&&['2d','3d'].includes(v))patch={spriteStyle:v};
 else if(field==='animatedSprites'&&typeof v==='boolean')patch={animatedSprites:v};
 else if(field==='lakeGuardian'&&typeof v==='boolean'){
   if(v&&!await lakeGuardianOwnership(db,userId))return res(403,{error:'Complete the Lake Guardians’ trial first'});
   patch={lakeGuardian:v};
 }
 else if(field==='shareMuseum'&&typeof v==='boolean')patch={leagues:{[leagueId]:{shareMuseum:v}}};
 else if(field==='publicProfile'&&cleanPublicProfile(v))patch={leagues:{[leagueId]:{publicProfile:cleanPublicProfile(v)}}};
 else if(field==='achievementShowcase'){
   const ids=cleanAchievementShowcase(v);if(!ids)return res(400,{error:'Choose up to five distinct achievements'});
   const {achievementReleasePublished}=await import('./lamina-release-spotlight.mjs');
   if(!await achievementReleasePublished(db)){const {siteAdminFor}=await import('./lamina-admin.mjs');if(!(await siteAdminFor(db,userId)).isSiteAdmin)return res(403,{error:'Achievements are not published'});}
   if(ids.length){
    const {readPlayerAchievementCollection}=await import('./lamina-battle-achievements.mjs');
    const current=await readPlayerAchievementCollection(db,leagueId,userId);if(!current.ready)return res(503,{error:'Achievement storage unavailable'});
    if(!ownedShowcase(ids,current.definitions,current.awards))return res(400,{error:'Choose only your unlocked achievements'});
   }
   patch={leagues:{[leagueId]:{achievementShowcase:ids}}};
 }
 else if(field==='watchlist'&&safeList(v,200))patch={leagues:{[leagueId]:{watchlist:[...new Set(v)]}}};
 else if(field==='widgets'&&Array.isArray(v)&&v.length<=widgets.length&&v.every(x=>widgets.includes(x)))patch={widgets:[...new Set(v)]};
 else if(field==='prepSheetView'&&cleanPrepSheetView(v))patch={leagues:{[leagueId]:{prepSheetView:cleanPrepSheetView(v)}}};
 else if(field==='prepWorksheetLayout'&&cleanWorksheetLayout(v))patch={leagues:{[leagueId]:{prepWorksheetLayout:cleanWorksheetLayout(v)}}};
 else if(field==='prepPilotLayout'&&Array.isArray(v)&&v.length<=pilotTools.size&&v.every(w=>pilotTools.has(w?.id)&&prepPages.has(w.page)&&['half','full'].includes(w.width)))patch={prepPilotLayout:cleanPrepLayout(v)};
 else if(field==='prepLayout'&&Array.isArray(v)&&v.length<=prepTools.size&&v.every(w=>prepTools.has(w?.id)&&prepPages.has(w.page)&&['half','full'].includes(w.width)))patch={prepLayout:cleanPrepLayout(v)};
 else return res(400,{error:'Invalid preference value'});
 // Merge only our namespaced settings into the imported layout, preserving legacy widget configuration.
 if(field==='lakeGuardian'&&v)requiredClaim='origin-cipher';
 const claimGuard=requiredClaim?(allowAdminGrant?" AND EXISTS(SELECT 1 FROM lamina_discovery_claims WHERE user_id=? AND discovery_id IN (?,?))":" AND EXISTS(SELECT 1 FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?)"):"";
 const scopeGuard=accountScope?'EXISTS(SELECT 1 FROM legacy_auth_users WHERE id=? AND lower(email)=lower(?))':"EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id AND l.status='active' WHERE m.user_id=? AND m.league_id=? AND m.status='active')";
 const r=await db.prepare(`INSERT INTO match_prep_layouts(user_id,layout) SELECT ?,json(?) WHERE ${scopeGuard}${claimGuard}
 ON CONFLICT(user_id) DO UPDATE SET layout=json_patch(COALESCE(match_prep_layouts.layout,'{}'),excluded.layout),updated_at=CURRENT_TIMESTAMP RETURNING user_id`).bind(userId,JSON.stringify({laminaPreferences:patch}),userId,accountScope?email:leagueId,...(claimGuard?[userId,requiredClaim,...(allowAdminGrant?[SPIRIT_ADMIN_GRANT]:[])]:[])).all();
 return r.results?.length===1?res(200,{saved:true}):res(409,{error:'Membership changed'});
}
export async function handlePreferences(req,env,ctx,getSession){
 if(!['GET','PUT'].includes(req.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(req.url),leagueId=url.pathname.split('/').at(-1);
 if((leagueId==='account'&&url.pathname!=='/api/pilot/personal/preferences/account')||(leagueId!=='account'&&!UUID.test(leagueId)))return reply(400,{error:'Invalid league'});
 if(req.method==='PUT'&&(req.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
 const session=await getSession(req,env,ctx),u=session?.user;if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 const expected=req.headers.get('x-lamina-expected-account');
 if(expected!==null&&expected!==u.id)return reply(409,{error:'Account changed; refresh the workspace'});
 if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 let r;if(req.method==='GET'){const view=url.searchParams.get('view');r=leagueId==='account'?await loadAccountAppearance(env.AUTH_DB,u.id,u.email):view==='social'||view==='own-profile'?await loadSocialHub(env.AUTH_DB,u.id,u.email,leagueId,{ownOnly:view==='own-profile'}):await loadPreferences(env.AUTH_DB,u.id,u.email,leagueId);}
 else{const raw=await req.text();if(raw.length>30000)return reply(413,{error:'Preference too large'});let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}r=await savePreferences(env.AUTH_DB,u.id,u.email,leagueId,p);}
 return reply(r.status,r.body);
 }catch{console.warn('[Lamina preferences] REQUEST_FAILED');return reply(503,{error:'Preferences unavailable'});}
}
