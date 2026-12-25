import test from 'node:test';
import assert from 'node:assert/strict';
import {PATHS,REWARDS,normalizeLedger,recordPreviewClear,masteryEarned,newJourney,visitStage,appendTrial,verifyVictorClear,workspaceRewardPalette} from '../public/private-preview/victors-sorrow-rewards.js';
test('Each path owns a genuinely separate reward set; replays add clears but do not duplicate rewards',()=>{
 let ledger=normalizeLedger({truth:-2,ideals:'9',corruption:Infinity,mastery:100});
 assert.deepEqual(ledger,{truth:0,ideals:0,corruption:0});
 ledger=recordPreviewClear(ledger,'truth');ledger=recordPreviewClear(ledger,'truth');
 assert.equal(ledger.truth,2);assert.equal(masteryEarned(ledger),false);
 ledger=recordPreviewClear(ledger,'ideals');ledger=recordPreviewClear(ledger,'corruption');
 assert.equal(masteryEarned(ledger),true);assert.equal(REWARDS.mastery.title,'Victor Unbound');
 for(const key of ['crest','banner','theme','title','relic'])assert.equal(new Set(PATHS.map(r=>REWARDS[r][key])).size,3);
 assert.deepEqual(recordPreviewClear(ledger,'mastery'),ledger);
});
test('Admin stage selection cannot earn a path set; a journey must clear all four stages in order',()=>{
 const practice=newJourney('truth');visitStage(practice,4,1);assert.equal(practice.eligible,false);assert.equal(appendTrial(practice,{stage:4}),false);assert.equal(verifyVictorClear(practice).ok,false);
 const run=newJourney('ideals');visitStage(run,1,1);assert.equal(run.eligible,true);assert.equal(appendTrial(run,{stage:1}),true);assert.equal(appendTrial(run,{stage:3}),false);assert.equal(run.eligible,false);
});
test('A claimed finished state, incomplete trace or fabricated action cannot verify a full quest',()=>{
 const trace=stage=>({stage,party:[1,2,4],actions:[{type:'move',dx:1,dy:0}],finished:true});
 const p={route:'truth',eligible:true,trials:[1,2,3,4].map(trace)};
 assert.equal(verifyVictorClear(p).ok,false);
 assert.equal(verifyVictorClear({...p,trials:p.trials.slice(0,3)}).ok,false);
 p.trials[0].actions=[{type:'finish'}];assert.equal(verifyVictorClear(p).ok,false);
 assert.equal(verifyVictorClear({...p,eligible:false}).ok,false);
});

test('Dragon palettes and preview CSS agree; text and accent remain readable',async()=>{
 const {readFile}=await import('node:fs/promises');
 const css=await readFile(new URL('../public/private-preview/victors-sorrow.css',import.meta.url),'utf8');
 assert.deepEqual(PATHS.map(r=>REWARDS[r].theme),['Whitefire','Black Voltage','Glacial Alloy']);
 const lum=hex=>{const s=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*s[0]+.7152*s[1]+.0722*s[2];};
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const [key,{palette:[bg,panel,ink,accent]}] of Object.entries(REWARDS)){
  const block=css.match(new RegExp('\\.vs-reward-card\\[data-reward='+key+'\\]\\{([^}]+)\\}'))?.[1];
  assert.ok(block,key);
  for(const [name,value] of [['bg',bg],['panel',panel],['ink',ink],['accent',accent]])assert.ok(block.includes('--reward-'+name+':'+value),key+' '+name);
  assert.ok(contrast(ink,panel)>=4.5,key+' text');assert.ok(contrast(accent,panel)>=4.5,key+' accent');
 }
});

test('Workspace palettes preserve reward artwork and mastery has no fourth theme',()=>{
 for(const key of PATHS){
  const p=workspaceRewardPalette(key),r=REWARDS[key];assert.equal(p.name,r.theme);
  assert.deepEqual([p.bg,p.panel,p.text,p.accent],key==='ideals'?['#08090b','#14161a','#f4f5f7','#ffe42b']:r.palette);
  if(key==='ideals')assert.deepEqual(r.palette,['#0c0d0e','#1c1e21','#f7f8f9','#f4f43b']);
  for(const name of ['panelAlt','border','textDim','accentText','accent2'])assert.match(p[name],/^#[0-9a-f]{6}$/i);
 }
 assert.equal(workspaceRewardPalette('mastery'),null);assert.equal(workspaceRewardPalette('other'),null);
});

test('Admin workspace try-on is scope-bound, does not change the saved theme, and restores it on reset',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const workspace=await readFile(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const code=workspace.slice(workspace.indexOf('let victorAdminPreview=null;'),workspace.indexOf('const spiritUI=window.LaminaSpiritUI;'));
 assert.ok(code.includes('function applyVictorAdminPreview'));
 const styles=new Map(),node=()=>({dataset:{},style:{setProperty:(k,v)=>styles.set(k,v)},removeAttribute(){},remove(){},setAttribute(){},append(){}});
 const body=node(),root=node(),button=node(),state={theme:'snowfall'},restored=[];
 let allowed=false,scope='admin|league-a';
 const box={s:state,canSiteAdmin:()=>allowed,currentScope:()=>scope,document:{body,documentElement:root,querySelector:()=>null,querySelectorAll:()=>[]},$:()=>button,window:{SBLTheme:{workspacePalette:p=>({roles:{bg:p.bg,accent:p.accent},dark:p.id!=='victor-preview-truth'}),designPalette:p=>({roles:{accent:p.accent},panelBorder:true})}},spiritUI:{syncEditionHeader(){}},renderedViews:{clear(){}},refreshSpiritHeader(){},setTheme:(...args)=>restored.push(args)};
 runInNewContext(code+'\nthis.api={applyVictorAdminPreview,victorPreviewActive,clearVictorAdminPreview};',box);
 const mod={REWARDS,workspaceRewardPalette},api=box.api;
 assert.equal(api.applyVictorAdminPreview('truth',mod),false);assert.equal(body.dataset.victorAdminPreview,undefined);
 allowed=true;
 for(const key of PATHS){assert.equal(api.applyVictorAdminPreview(key,mod),true);assert.equal(api.victorPreviewActive(),true);assert.equal(styles.get('--accent'),workspaceRewardPalette(key).accent);assert.equal(state.theme,'snowfall');assert.equal(body.dataset.victorAdminPreview,key);}
 assert.equal(api.applyVictorAdminPreview('mastery',mod),true);assert.equal(api.victorPreviewActive(),true);assert.equal(state.theme,'snowfall');
 scope='admin|league-b';assert.equal(api.victorPreviewActive(),false);api.clearVictorAdminPreview();assert.equal(body.dataset.victorAdminPreview,undefined);assert.deepEqual(restored.at(-1),['snowfall',false]);
 assert.equal(api.applyVictorAdminPreview('unknown',mod),false);
 assert.match(workspace,/function resetSpirit\(\)\{clearVictorAdminPreview\(\)/);assert.match(workspace,/if\(!site\)clearVictorAdminPreview\(\)/);
});

test('Victor edition metadata is stable and the saved theme controls prestige without leaking to free themes',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const workspace=await readFile(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const code=workspace.slice(workspace.indexOf('function setTheme(value,sync=true)'),workspace.indexOf('const readCache='));
 const body={dataset:{},style:{setProperty(){}},removeAttribute(){}},root={style:{}},state={theme:'snowfall'},writes=[];
 const standard={id:'snowfall',name:'Snowfall',accent:'#ffffff'},spiritUI={PALETTES:[],syncEditionHeader(){}};
 let allowed=true;
 const box={s:state,victorAdminPreview:null,clearVictorAdminPreview(){},restrictedTheme:id=>id.startsWith('victor-'),restrictedThemeAllowed:()=>allowed,isVictorTheme:id=>id.startsWith('victor-'),victorThemeAllowed:()=>allowed,isSpiritTheme:()=>false,spiritThemeAllowed:()=>false,themeChoiceRevision:0,currentScope:()=> 'a|l',victorUI:globalThis.LaminaVictorRewards,spiritUI,document:{body,documentElement:root,querySelectorAll:()=>[],querySelector:()=>null},window:{SBLTheme:{resolve:()=>standard,workspacePalette:()=>({roles:{},dark:false}),designPalette:()=>({roles:{},panelBorder:false})}},$:(id)=>id==='themeSelect'?{}:null,store:{set(){}},persistPreference:async x=>writes.push(x)};
 runInNewContext(code+'\nthis.setTheme=setTheme;',box);
 for(const key of PATHS){
  const id='victor-theme-'+key,palette=globalThis.LaminaVictorRewards.themePalette(id);
  assert.equal(palette.edition,key);assert.equal(workspaceRewardPalette(key).edition,key);
  box.setTheme(id,false);assert.equal(body.dataset.victorEdition,key);assert.equal(state.theme,id);
 }
 box.setTheme('snowfall',false);assert.equal(body.dataset.victorEdition,undefined);
 allowed=false;box.setTheme('victor-theme-truth',false);assert.equal(state.theme,'snowfall');assert.equal(body.dataset.victorEdition,undefined);
 assert.deepEqual(writes,[]);
});

test('Victor wardrobe renders in the detached admin pane, handles failed verification, and loads permanently owned cosmetics',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const workspace=await readFile(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const code=workspace.slice(workspace.indexOf('function victorWait('),workspace.indexOf('const spiritUI=window.LaminaSpiritUI;'))+'\n'+workspace.slice(workspace.indexOf('function renderVictorAppearance('),workspace.indexOf('function renderSpiritAppearance('));
 class Node{
  constructor(tag='',cls='',text=''){this.tag=tag;this.cls=cls;this.textContent=text;this.children=[];this.dataset={};this.attrs={};this.hidden=false;this.disabled=false;this.parent=null;this.mounted=false;}
  get isConnected(){return this.mounted||!!this.parent?.isConnected;}
  append(...children){for(const x of children){x.parent=this;this.children.push(x);}}
  replaceChildren(...children){for(const x of this.children)x.parent=null;this.children=[];this.append(...children);}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this[k]=v;}
  querySelectorAll(selector){const found=[];for(const x of this.children){if(selector==='[data-victor-set]'&&x.dataset.victorSet||selector==='button,select'&&['button','select'].includes(x.tag))found.push(x);found.push(...x.querySelectorAll(selector));}return found;}
  click(){if(!this.disabled)return this.onClick?.();}
 }
 const el=(tag,cls,text)=>new Node(tag,cls,text),append=(n,...xs)=>(n.append(...xs),n),btn=(text,onClick,cls)=>Object.assign(el('button',cls,text),{onClick});
 const card=(title,description)=>{const panel=el('section','panel');panel.append(el('h3','',title),el('p','',description));return {panel};};
 const find=(root,fn)=>{if(fn(root))return root;for(const n of root.children){const x=find(n,fn);if(x)return x;}return null;};
 let pending=[],writes=[],preview=null,scope='admin|league',allowed=true;
 const mod={...globalThis.LaminaVictorRewards,paintRewardCrest(){},crestNode:()=>el('canvas'),bannerNode:()=>el('canvas')};
 const box={setTimeout,clearTimeout,Promise,Error,window:{LaminaVictorRewards:mod,location:{reload(){}}},s:{renderId:1,view:'site-admin',theme:'snowfall'},canSiteAdmin:()=>allowed,currentScope:()=>scope,el,append,btn,card,victorUI:mod,verifiedVictor:null,victorAllowed:()=>!!box.verifiedVictor?.owned?.length,fetchPreferences:()=>new Promise((resolve,reject)=>pending.push({resolve:x=>{box.verifiedVictor=x?.victorRewards||null;resolve(x);},reject})),persistPreference:async patch=>writes.push(patch),victorAdminPreview:null,victorPreviewActive:()=>!!preview,applyVictorAdminPreview:key=>{preview={key};box.victorAdminPreview=preview;return true;},clearVictorAdminPreview:()=>{preview=null;box.victorAdminPreview=null;},victorAdminProfile:()=>el('div'),safeMsg:e=>e.message,setView(){},setTheme(){},renderedViews:{clear(){}},readCache:{clear(){}},Option:class extends Node{constructor(label,value){super('option','',label);this.value=value;}}};
 runInNewContext(code+'\nthis.renderWardrobe=renderVictorAdminWardrobe;',box);
 const drain=()=>new Promise(r=>setImmediate(r));
 const root=el('div');box.renderWardrobe(root);
 assert.equal(root.isConnected,false);
 assert.equal(root.querySelectorAll('[data-victor-set]').length,4,'choices must render before pageTabs mounts the pane');
 const grant=find(root,n=>n.textContent==='Unlock all rewards permanently'),retry=find(root,n=>n.textContent==='Retry verification');
 assert.ok(grant);assert.equal(grant.disabled,true);assert.equal(pending.length,1);
 pending.shift().reject(Error('Network unavailable'));await drain();
 root.mounted=true;
 assert.equal(retry.hidden,false);assert.ok(find(root,n=>n.textContent==='Network unavailable'));
 retry.click();assert.equal(pending.length,1);pending.shift().resolve({});await drain();
 assert.equal(grant.disabled,false);assert.equal(retry.hidden,true);
 const granting=grant.click();await drain();assert.equal(writes.length,1);assert.equal(writes[0].victorAdminUnlock,true);
 const owned={owned:['truth','ideals','corruption','mastery'],adminGrant:true,allowedThemes:['victor-theme-truth','victor-theme-ideals','victor-theme-corruption'],equipped:{crest:null,banner:null,title:null}};
 pending.shift().resolve({victorRewards:owned});await granting;
 assert.equal(grant.textContent,'All rewards permanently unlocked');assert.equal(grant.disabled,true);
 assert.ok(find(root,n=>n.cls==='victor-permanent-set'));
 // A fast server can finish while the full view is still detached.
 const next=el('div');box.renderWardrobe(next);pending.shift().resolve({victorRewards:owned});await drain();
 assert.equal(next.isConnected,false);assert.ok(find(next,n=>n.cls==='victor-permanent-set'));
 next.mounted=true;assert.equal(find(next,n=>n.textContent==='All rewards permanently unlocked').disabled,true);
 // A late response after account scope changes cannot enable the old panel.
 const stale=el('div');box.renderWardrobe(stale);scope='other|league';pending.shift().resolve({});await drain();stale.mounted=true;
 assert.equal(find(stale,n=>n.textContent==='Unlock all rewards permanently').disabled,true);
});
