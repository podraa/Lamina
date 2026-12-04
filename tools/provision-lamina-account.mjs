/** Private SQL for one explicitly approved imported account. No bulk mail. */
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {writeFile,mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export function provisionSQL(email){
 const e=String(email||'').trim().toLowerCase();
 if(e.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw Error('Enter one valid email address');
 const q="'"+e.replaceAll("'","''")+"'";
 const where='lower(l.email)='+q+' AND (SELECT COUNT(*) FROM legacy_auth_users WHERE lower(email)='+q+')=1';
 const date="COALESCE(l.created_at,strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
 return '-- PRIVATE: one approved legacy account. Do not commit.\n'+
 'INSERT INTO "user" (id,name,email,emailVerified,createdAt,updatedAt) SELECT l.id,COALESCE(NULLIF(TRIM(p.username),\'\'),\'Lamina member\'),l.email,0,'+date+','+date+' FROM legacy_auth_users l LEFT JOIN profiles p ON p.id=l.id WHERE '+where+' ON CONFLICT DO NOTHING;\n'+
 'INSERT INTO "account" (id,"accountId","providerId","userId",password,"createdAt","updatedAt") SELECT l.id||\':credential\',l.id,\'credential\',l.id,NULL,'+date+','+date+' FROM legacy_auth_users l JOIN "user" u ON u.id=l.id AND lower(u.email)=lower(l.email) WHERE '+where+' AND NOT EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"=\'credential\') ON CONFLICT DO NOTHING;\n'+
 'INSERT INTO lamina_account_access(user_id,status) SELECT l.id,\'active\' FROM legacy_auth_users l JOIN "user" u ON u.id=l.id AND lower(u.email)=lower(l.email) WHERE '+where+' AND EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"=\'credential\' AND a."accountId"=l.id) ON CONFLICT(user_id) DO NOTHING;\n'+
 'SELECT COUNT(*) AS active_grants FROM lamina_account_access WHERE status=\'active\';\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const rl=createInterface({input:stdin,output:stdout});
 try{
  const email=await rl.question('Approved existing account email: ');
  const sql=provisionSQL(email),dir=join(homedir(),'Downloads','BattleTowerPrivateMigration');
  await mkdir(dir,{recursive:true});
  const path=join(dir,'lamina-account-grant-'+Date.now()+'-PRIVATE.sql');
  await writeFile(path,sql,{flag:'wx',mode:0o600});
  stdout.write('Private SQL created: '+path+'\nApply only to verified staging D1 after migration 004. User requests their own reset link.\n');
 }catch(e){console.error(e.message);process.exitCode=1;}finally{rl.close();}
}
