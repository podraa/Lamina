// League-scoped presentation metadata only. Existing league_settings storage
// keeps this independent from awards, ownership and results, with no migration.
import {siteAdminFor} from './lamina-admin.mjs';
export function trophySeasonNumber(season){
 const match=String(season||'').match(/\bseason[\s_-]*(\d{1,4})(?!\d)/i);
 const n=match?Number(match[1]):0;return n>=1&&n<=9999?n:null;
}
const safeName=value=>typeof value==='string'&&value.length<=60&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim():null;
export async function trophyNames(db,leagueId){
 let row;try{row=await db.prepare("SELECT json_extract(framework,'$.championshipTrophyNames') AS names FROM league_settings WHERE league_id=?").bind(leagueId).first();}
 catch(e){if(/no such table: league_settings/i.test(String(e?.message)))return {};throw e;}
 let values;try{values=JSON.parse(row?.names||'{}');}catch{return {};}
 if(!values||typeof values!=='object'||Array.isArray(values))return {};
 return Object.fromEntries(Object.entries(values).filter(([k,v])=>/^[1-9]\d{0,3}$/.test(k)&&safeName(v)));
}
export function trophyNameFor(names,season){const n=trophySeasonNumber(season);return n&&names?.[n]||null;}
export async function saveTrophyName(db,leagueId,userId,input){
 if(!(await siteAdminFor(db,userId)).isSiteAdmin)return {status:403,body:{error:'Site administrator required'}};
 if(!await db.prepare("SELECT 1 AS active FROM league_members WHERE league_id=? AND user_id=? AND status='active'").bind(leagueId,userId).first())return {status:403,body:{error:'League membership required'}};
 const n=input?.season,name=safeName(input?.name);
 if(!Number.isInteger(n)||n<1||n>9999||name===null)return {status:400,body:{error:'Enter a valid season number and trophy name of up to 60 characters'}};
 // json_patch merges nested keys atomically, preserving other framework settings
 // and previously named seasons. A null value deletes only this season's name.
 const settings=JSON.stringify({championshipTrophyNames:{[n]:name||null}});
 await db.prepare(`INSERT INTO league_settings(league_id,framework,updated_at) VALUES (?,?,CURRENT_TIMESTAMP)
  ON CONFLICT(league_id) DO UPDATE SET framework=json_patch(COALESCE(league_settings.framework,'{}'),excluded.framework),updated_at=CURRENT_TIMESTAMP`).bind(leagueId,settings).run();
 const names=await trophyNames(db,leagueId);
 return {status:200,body:{saved:true,trophyNames:names}};
}
