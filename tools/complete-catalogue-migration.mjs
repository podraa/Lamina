// One operator workflow: prepare in dry-run mode, or verify a fresh backup
// before restoring only missing catalogue learnsets. No account/league import.
import {backupAndVerify} from './backup-verify-d1.mjs';
import {main as restoreLearnsets} from './restore-catalogue-learnsets.mjs';
const args=process.argv.slice(2);
try{
 if(args.includes('--apply'))backupAndVerify();
 restoreLearnsets(args);
 console.log(args.includes('--apply')?'Learnset restore completed; check Site Admin infrastructure readiness.':'Dry run complete. Add --apply to take a fresh verified D1 backup and import missing learnsets.');
}catch(e){console.error(e.message);process.exitCode=1;}
