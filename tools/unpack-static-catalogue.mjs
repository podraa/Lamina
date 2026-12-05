// Browser-friendly publication: one gzip file, outside the public directory.
// Recreate only the manifest-listed reference files and verify before promotion.
import {existsSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,renameSync,rmSync,statSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {gunzipSync,gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {validateManifest} from '../worker/lamina-static-catalogue.mjs';
import {verifyStaticCatalogue} from './verify-static-catalogue.mjs';
const LIMIT=64*1024*1024,FILE_LIMIT=20*1024*1024,ARCHIVE_LIMIT=24*1024*1024;
export function packCatalogue(root=resolve('public/catalogue'),archive=resolve('catalogue-snapshot.json.gz')){
 const manifest=verifyStaticCatalogue(root,true);
 const files=Object.fromEntries(Object.keys(manifest.checksums).map(p=>[p,readFileSync(join(root,manifest.snapshot,p),'utf8')]));
 const json=Buffer.from(JSON.stringify({manifest,files}));
 if(json.length>LIMIT)throw Error('Catalogue archive exceeds decoded size bound');
 const packed=gzipSync(json,{level:9});
 if(packed.length>ARCHIVE_LIMIT)throw Error('Catalogue archive exceeds browser upload size bound');
 writeFileSync(archive,packed);
 console.log('Browser upload archive ready: '+archive+' ('+packed.length+' bytes)');
 return manifest;
}
export function unpackCatalogue(archive=resolve('catalogue-snapshot.json.gz'),root=resolve('public/catalogue'),{required=false}={}){
 if(!existsSync(archive)){if(required)throw Error('Catalogue snapshot archive missing');return null;}
 if(statSync(archive).size>ARCHIVE_LIMIT)throw Error('Catalogue archive exceeds compressed size bound');
 const body=JSON.parse(gunzipSync(readFileSync(archive),{maxOutputLength:LIMIT}).toString('utf8'));
 const m=validateManifest(body.manifest),files=body.files;
 if(!files||typeof files!=='object'||Array.isArray(files)||Object.keys(files).length!==Object.keys(m.checksums).length)throw Error('Archive file list mismatch');
 const keys=Object.keys(m.checksums);
 for(const p of keys){
  if(!Object.hasOwn(files,p)||typeof files[p]!=='string'||Buffer.byteLength(files[p])>FILE_LIMIT)throw Error('Missing or invalid archive asset '+p);
 }
 mkdirSync(dirname(root),{recursive:true});
 const stage=mkdtempSync(join(dirname(root),'.catalogue-unpack-'));
 try{
  const base=join(stage,m.snapshot);
  mkdirSync(join(base,'learnsets'),{recursive:true});
  for(const p of keys)writeFileSync(join(base,p),files[p],{flag:'wx'});
  writeFileSync(join(stage,'manifest.json'),JSON.stringify(m)+'\n');
  verifyStaticCatalogue(stage,true);
  mkdirSync(root,{recursive:true});
  const dest=join(root,m.snapshot);
  if(existsSync(dest)){
   for(const p of keys)if(!existsSync(join(dest,p))||readFileSync(join(dest,p),'utf8')!==files[p])throw Error('Existing snapshot differs: '+p);
  }else renameSync(base,dest);
  const pointer=join(stage,'manifest.json');
  renameSync(pointer,join(root,'manifest.json'));
  verifyStaticCatalogue(root,true);
  console.log('Prepared verified static catalogue '+m.snapshot+' for Cloudflare assets.');
  return m;
 }finally{rmSync(stage,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.includes('--pack'))packCatalogue();else unpackCatalogue(undefined,undefined,{required:process.argv.includes('--required')});}
 catch(e){console.error(e.message);process.exitCode=1;}
}
