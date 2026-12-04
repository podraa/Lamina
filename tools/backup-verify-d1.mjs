// Export the current live D1 database into a local private folder, then prove
// the SQL restores in an isolated temporary SQLite database. Never upload it.
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,chmodSync,statSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const DATABASE='battle-tower-migration-test';
const required=['legacy_auth_users','profiles','leagues','league_members','franchises','franchise_assignments','league_seasons','replays','league_replays','pokemon_catalog','pokemon_moves','pokemon_learnsets','user','account','lamina_account_access'];
const quoteIdentifier=x=>'"'+x.replaceAll('"','""')+'"';
export function verifyBackup(sql,{requiredTables=required}={}){
 const tmp=mkdtempSync(join(tmpdir(),'lamina-restore-check-'));
 let db;try{
  db=new DatabaseSync(join(tmp,'restore.sqlite'));
  // The export may load data before referenced rows. Test constraints after
  // the complete snapshot has been restored, without changing the live DB.
  db.exec('PRAGMA foreign_keys=OFF;');
  db.exec(sql);
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);
  const missing=requiredTables.filter(t=>!tables.includes(t));
  if(missing.length)throw Error('Backup lacks required tables: '+missing.join(', '));
  const integrity=db.prepare('PRAGMA integrity_check').all();
  if(integrity.length!==1||Object.values(integrity[0])[0]!=='ok')throw Error('Restored database integrity check failed');
  const violations=db.prepare('PRAGMA foreign_key_check').all();
  if(violations.length)throw Error('Restored database contains '+violations.length+' foreign key violations; reconcile before cutover');
  const counts=Object.fromEntries(tables.filter(t=>requiredTables.includes(t)).map(t=>[t,Number(db.prepare('SELECT COUNT(*) AS n FROM '+quoteIdentifier(t)).get().n)]));
  return {integrity:'ok',foreignKeyViolations:0,counts};
 }finally{db?.close();rmSync(tmp,{recursive:true,force:true});}
}
export function backupAndVerify({directory=join(homedir(),'Downloads','BattleTowerPrivateMigration')}={}){
 const dir=join(resolve(directory),'d1-verified-backup-'+new Date().toISOString().replace(/[:.]/g,'-'));
 mkdirSync(dir,{recursive:true,mode:0o700});const path=join(dir,'live-d1.sql');
 const cli=resolve('node_modules/wrangler/bin/wrangler.js');
 const r=spawnSync(process.execPath,[cli,'d1','export',DATABASE,'--remote','--output',path],{stdio:'inherit'});
 if(r.error||r.status!==0)throw Error('Remote D1 export failed; no migration performed');
 try{chmodSync(path,0o600);}catch{}
 if(statSync(path).size===0)throw Error('Empty export');
 const bytes=readFileSync(path),result=verifyBackup(bytes.toString('utf8'));
 const manifest={database:DATABASE,createdAt:new Date().toISOString(),file:'live-d1.sql',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),...result};
 writeFileSync(join(dir,'verified-manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
 console.log('Verified local restore: '+dir);console.log('Keep the SQL backup private: it contains authentication and league data.');
 return {directory:dir,manifest};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(!process.argv.includes('--remote'))throw Error('Pass --remote to export and verify the live D1 database. This does not change live data.');backupAndVerify();}
 catch(e){console.error(e.message);process.exitCode=1;}
}
