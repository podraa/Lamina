// Compile the exact checked-in parser sources into isolated static modules.
// Never evaluate uploaded code in a Worker. The D1 active checksum selects
// one of these reviewed sources; unknown checksums block imports.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('../worker/generated-parsers/',import.meta.url);
mkdirSync(dir,{recursive:true});
writeFileSync(new URL('../public/js/services/lamina-parser-audit.mjs',import.meta.url),readFileSync(new URL('../worker/lamina-parser-audit.mjs',import.meta.url)));
const versions=['2.3','2.4','2.5','2.6','2.7','2.8','2.9','2.10','2.11','2.12','2.13','2.14','2.15','2.16','2.17','2.18','2.19','2.20','2.21','2.22','2.23','2.24','2.25','2.26','2.27','2.28','2.29','2.30','2.31','2.32','2.33','2.34','2.37','2.38','2.39','2.40','2.41','2.42'];
const imports=[],entries=[],manifest=[];
for(const [i,v] of versions.entries()){
 const bytes=readFileSync(new URL('../public/parser-v'+v+'.js',import.meta.url));
 const sha=createHash('sha256').update(bytes).digest('hex');
 const filename='parser-'+v+'.mjs';
 writeFileSync(new URL(filename,dir),'const window={SBL:{}};\n'+bytes.toString('utf8')+'\nexport const parseLog=window.SBL.replays.parseLog;\n');
 imports.push('import {parseLog as p'+i+'} from '+JSON.stringify('./'+filename)+';');
 entries.push(JSON.stringify(sha)+':p'+i);
 manifest.push({version:v,sha,asset:'/parser-v'+v+'.js'});
}
writeFileSync(new URL('index.mjs',dir),imports.join('\n')+'\nexport const parsers=Object.freeze({'+entries.join(',')+'});\nexport const reviewedParsers=Object.freeze('+JSON.stringify(manifest)+');\n');
