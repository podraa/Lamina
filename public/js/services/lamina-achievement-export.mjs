// Build a private, allowlisted diagnostic export. Never serialize requests, raw responses,
// account IDs, raw logs, or private replay URLs. Usernames are intentional for mapping repair.
const safeText=x=>typeof x==='string'?x.replace(/https?:\/\/\S+/gi,'[redacted URL]').replace(/-[a-z0-9]{31}pw\b/gi,'').slice(0,500):null;
export function diagnosticReplayId(x){
 const s=typeof x==='string'?x.trim().replace(/^https:\/\/replay\.pokemonshowdown\.com\//i,'').replace(/-[a-z0-9]{31}pw$/i,''):'';
 return /^[a-z0-9][a-z0-9-]{4,179}$/i.test(s)?s:null;
}
const number=x=>Number.isFinite(x)?x:null;
export function achievementDiagnosticRow(replay,http,body={}){
 const d=body.diagnostics||{},b=d.battle||{},m=d.mapping||{};
 return {replayId:diagnosticReplayId(body.replayId)||diagnosticReplayId(replay),httpStatus:number(http),saved:body.saved===true,dryRun:body.dryRun===true,evaluated:body.evaluated===true,error:safeText(body.error),reason:safeText(body.reason),awardCount:number(body.awardCount),ruleCount:number(body.ruleCount),batchStatus:safeText(body.batchStatus),batchReason:safeText(body.batchReason),combatStatus:safeText(body.combatStatus),combatReason:safeText(body.combatReason),missingMappings:Array.isArray(body.missingMappings)?body.missingMappings.map(safeText).filter(Boolean):[],mappingConflict:body.mappingConflict===true,storageTable:safeText(body.storageTable),
 diagnostics:body.diagnostics?{seasonId:safeText(d.seasonId||d.legacySeasonId),players:{p1:safeText(d.players?.p1),p2:safeText(d.players?.p2)},winner:safeText(d.winner),parserVersion:safeText(d.parserVersion),parserSha:safeText(d.parserSha),storedParserSha:safeText(d.storedParserSha),parserStatus:safeText(d.parserStatus),auditAvailable:typeof d.auditAvailable==='boolean'?d.auditAvailable:null,mapping:d.mapping?{p1:m.p1===true,p2:m.p2===true,distinct:m.distinct===true,p1Source:safeText(m.p1Source),p2Source:safeText(m.p2Source),p1Guest:m.p1Guest===true,p2Guest:m.p2Guest===true}:null,battle:{status:safeText(b.status),reason:safeText(b.reason),awardCount:number(b.awardCount),ruleCount:number(b.ruleCount),batchStatus:safeText(b.batchStatus),batchReason:safeText(b.batchReason),combatStatus:safeText(b.combatStatus),combatReason:safeText(b.combatReason),awards:Array.isArray(b.awards)?b.awards.filter(a=>/^[A-Z]\d{2}$/.test(a.id)&&['p1','p2'].includes(a.side)).map(a=>({id:a.id,side:a.side,turn:number(a.turn),kind:safeText(a.kind),value:number(a.value)})):[]}}:null};
}
export function buildAchievementExport(run){
 const rows=run.rows||[],reasons=Object.create(null),missing=Object.create(null);
 for(const r of rows){if(!r.evaluated){const k=r.reason||r.error||'unavailable';reasons[k]=(reasons[k]||0)+1;}for(const name of r.missingMappings){const k=(r.diagnostics?.seasonId||'unknown')+' / '+name.trim().toLowerCase();missing[k]=(missing[k]||0)+1;}}
 return {schemaVersion:1,createdAt:run.startedAt,exportedAt:new Date().toISOString(),scope:run.scope,dryRun:run.dryRun,leagueId:run.leagueId,requested:run.requested,processed:rows.length,notChecked:Math.max(0,run.requested-rows.length),stopped:!!run.stopped,finished:!!run.finished,error:safeText(run.error),summary:{evaluated:rows.filter(r=>r.evaluated).length,saved:rows.filter(r=>r.saved).length,unresolved:rows.filter(r=>!r.evaluated).length,eligibleAwards:rows.reduce((n,r)=>n+(r.awardCount||0),0),battleEvaluated:rows.filter(r=>r.diagnostics?.battle?.status==='evaluated').length,potentialBattleAwards:rows.reduce((n,r)=>n+(r.diagnostics?.battle?.awardCount||0),0),unresolvedReasons:reasons,missingMappings:missing},rows};
}
