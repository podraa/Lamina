// Read-only snapshot of public reference assets. All reads in an operation
// pin the same manifest. Missing manifest permits D1 fallback; corrupt assets do not.
import {ownershipKey} from './lamina-ownership.mjs';
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const id=x=>typeof x==='string'&&/^[a-z0-9]+$/.test(x);
const int=(x,max)=>Number.isInteger(x)&&x>0&&x<=max;
const own=(o,k)=>Object.hasOwn(o,k);
const root='/catalogue/';
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
export function validateManifest(m){
 if(!m||m.schema!==1||typeof m.version!=='string'||!m.version||!hex(m.snapshot,24)||!int(m.counts?.species,3500)||!int(m.counts?.moves,10000)||!int(m.counts?.learnsets,5000000)||!Array.isArray(m.learnsetIds)||m.learnsetIds.length>m.counts.species||!m.learnsetIds.length||m.learnsetIds.some(x=>!id(x))||new Set(m.learnsetIds).size!==m.learnsetIds.length||!m.checksums)throw Error('Invalid static catalogue manifest');
 const paths=['profiles.json','moves.json','move-index.json',...m.learnsetIds.map(x=>'learnsets/'+x+'.json')];
 if(Object.keys(m.checksums).length!==paths.length||paths.some(p=>!own(m.checksums,p)||!hex(m.checksums[p],64)))throw Error('Invalid static catalogue file list');
 return m;
}
export async function openStaticCatalogue(env,origin){
 if(!env.ASSETS?.fetch||env.LAMINA_STATIC_CATALOGUE_ENABLED==='false')return null;
 const fetchAsset=p=>env.ASSETS.fetch(new Request(new URL(root+p,origin),{method:'GET'}));
 const r=await fetchAsset('manifest.json');
 if(r.status===404)return null;
 if(!r.ok)throw Error('Static catalogue manifest unavailable');
 const m=validateManifest(await r.json());
 const ordered=Object.fromEntries(Object.entries(m.checksums).sort(([a],[b])=>a.localeCompare(b)));
 if((await digest(JSON.stringify([m.version,ordered]))).slice(0,24)!==m.snapshot)throw Error('Static catalogue manifest checksum mismatch');
 const ids=new Set(m.learnsetIds),memo=new Map();
 async function read(path){
  if(!own(m.checksums,path))throw Error('Unknown catalogue asset');
  if(!memo.has(path))memo.set(path,(async()=>{const r=await fetchAsset(m.snapshot+'/'+path);if(!r.ok)throw Error('Static catalogue asset unavailable');const text=await r.text();if(await digest(text)!==m.checksums[path])throw Error('Static catalogue checksum mismatch');return JSON.parse(text);})());
  return memo.get(path);
 }
 async function profiles(names){
  const all=await read('profiles.json');
  if(!Array.isArray(all)||all.length!==m.counts.species)throw Error('Static species count mismatch');
  const wanted=names===null?null:[...new Set(names.map(ownershipKey).filter(Boolean))],set=wanted===null?null:new Set(wanted);
  const result=all.filter(p=>p.profileStatus!=='unavailable'&&(set===null||set.has(p.id)));
  const present=new Set(result.map(p=>p.id));
  return {version:m.version,profiles:result,missing:(wanted||[]).filter(x=>!present.has(x)),learnsetsAvailable:true};
 }
 async function learnset(name){
  const key=ownershipKey(name);
  if(!ids.has(key))return {version:m.version,id:key,available:false,moves:[]};
  const [rows,moves]=await Promise.all([read('learnsets/'+key+'.json'),read('moves.json')]);
  if(!Array.isArray(rows)||!rows.length||rows.length>1200||Object.keys(moves).length!==m.counts.moves)throw Error('Static learnset mismatch');
  const learned=rows.map(([moveId,sources])=>{if(!own(moves,moveId)||!Array.isArray(sources))throw Error('Invalid static move evidence');return {...moves[moveId],sources};}).sort((a,b)=>a.name.localeCompare(b.name));
  return {version:m.version,id:key,available:true,moves:learned};
 }
 async function moveSearch(term){
  const key=ownershipKey(term);if(!key)return {version:m.version,known:[],matches:[]};
  const index=await read('move-index.json'),matches=new Set();
  for(const [move,list] of Object.entries(index)){if(!id(move)||!Array.isArray(list))throw Error('Invalid static move index');if(move.includes(key))for(const mon of list)matches.add(mon);}
  return {version:m.version,complete:true,known:[...ids],matches:[...matches].sort()};
 }
 async function audit(){
  const [p,moves,index]=await Promise.all([read('profiles.json'),read('moves.json'),read('move-index.json')]);
  const allIds=new Set(p.map(x=>x.id)),available=new Set(p.filter(x=>x.profileStatus!=='unavailable').map(x=>x.id)),unavailable=p.filter(x=>x.profileStatus==='unavailable').map(x=>x.id),learned=new Set(),total=Object.entries(index).reduce((n,[move,list])=>{
   if(!own(moves,move)||!Array.isArray(list)||new Set(list).size!==list.length||list.some(x=>!allIds.has(x)||!ids.has(x)))throw Error('Static reverse index mismatch');
   for(const x of list)learned.add(x);return n+list.length;
  },0);
  if(allIds.size!==m.counts.species||p.length!==allIds.size||Object.keys(moves).length!==m.counts.moves||total!==m.counts.learnsets||learned.size!==ids.size)throw Error('Static catalogue counts mismatch');
  return {version:m.version,snapshot:m.snapshot,counts:m.counts,ids:available,learned,unavailable};
 }
 return {source:'static',manifest:m,profiles,learnset,moveSearch,audit};
}
