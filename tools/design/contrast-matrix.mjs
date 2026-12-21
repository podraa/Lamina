// Checks every theme using the product's own SBLTheme.designPalette(), so the
// result reflects what users actually get after contrast correction.
// Usage: node tools/design/contrast-matrix.mjs [--fail]
import fs from 'node:fs';import vm from 'node:vm';
const src=fs.readFileSync(new URL('../../public/js/sbl-themes.js',import.meta.url),'utf8');
const store=new Map();
const ctx={window:{},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
  document:{head:{appendChild(){}},getElementById:()=>null,documentElement:{style:{setProperty(){}},dataset:{}},body:{style:{setProperty(){}},dataset:{}},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null,createElement:()=>({style:{},dataset:{},setAttribute(){},appendChild(){}})},
  addEventListener(){},console,setTimeout,clearTimeout,matchMedia:()=>({matches:false,addEventListener(){}}),navigator:{}};
ctx.window=Object.assign(ctx,{window:ctx});vm.createContext(ctx);vm.runInContext(src,ctx);
const T=ctx.SBLTheme;if(!T?.designPalette){console.error('SBLTheme.designPalette not found');process.exit(2)}
const ids=T.list().map(t=>t.id);
let misses=0;const out=[];
for(const id of ids){
  const th=T.resolve(id);const p=T.designPalette(th),r=p.roles,c=p.contrast;
  const surfaces=[r.bg,r.surface,r['surface-muted']];
  const pairs=[['text',r.text,4.5],['text-2',r['text-2'],4.5],['text-3',r['text-3'],4.5],['accent-text',r['accent-text'],4.5]]
    .flatMap(([n,fg,min])=>surfaces.map((s,i)=>[`${n} on ${['bg','surface','surface-muted'][i]}`,c(fg,s),min]))
    .concat([['accent-fg on accent',c(r['accent-fg'],r.accent),4.5],['control border on surface',c(r['line-strong'],r.surface),3]]);
  for(const[n,v,min]of pairs)if(v<min){misses++;out.push(`${id.padEnd(14)} ${n.padEnd(30)} ${v.toFixed(2)} < ${min}`)}
}
console.log(`${ids.length} themes checked with designPalette, ${misses} misses`);if(out.length)console.log(out.join('\n'));
if(process.argv.includes('--fail')&&misses)process.exit(1);
