/* One account-side wardrobe. Reads fresh, server-verified reward ownership and
   uses the existing one-preference-at-a-time API; no new entitlement grants. */
(function(global){
'use strict';
const DEFAULT_PROFILE={headline:'',bio:'',accent:'slate',banner:'auto',frame:'standard'};
const normalizeProfile=p=>Object.fromEntries(Object.keys(DEFAULT_PROFILE).map(k=>[k,p?.[k]??DEFAULT_PROFILE[k]]));
const equipped=p=>({crest:null,banner:null,title:null,...p?.victorRewards?.equipped});
const owns=(p,k)=>p?.victorRewards?.owned?.includes(k)===true;
const effectiveTitle=p=>equipped(p).title?'victor:'+equipped(p).title:p?.spirit?.title?'spirit:'+p.spirit.title:p?.lakeGuardian?'legacy':'none';
const effectiveCrest=p=>equipped(p).crest?'victor:'+equipped(p).crest:p?.spirit?.crest?'spirit':'none';
function plan(prefs,profile,kind,id){
 const patches=[],eq=equipped(prefs),p=normalizeProfile(profile);
 const victor=(field,key)=>{if(key&&!owns(prefs,key))throw Error('This reward is not owned');if(eq[field]!==key){eq[field]=key;patches.push({victorAppearance:{...eq}})}};
 const set=(field,value,prior)=>{if(value!==prior)patches.push({[field]:value})};
 if(kind==='banner'){if(id.startsWith('victor-banner-')&&!owns(prefs,id.slice(14)))throw Error('This banner is not owned');if(id!==p.banner)patches.push({publicProfile:{...p,banner:id}});return patches;}
 if(kind==='title'){
  if(id.startsWith('victor:'))victor('title',id.slice(7));
  else if(id.startsWith('spirit:')){const key=id.slice(7);if(!prefs?.spirit?.titles?.includes(key))throw Error('This title is not owned');set('spiritTitle',key,prefs.spirit.title);victor('title',null);}
  else if(id==='legacy'){if(!prefs?.lakeGuardianUnlocked)throw Error('This title is not owned');set('lakeGuardian',true,!!prefs.lakeGuardian);set('spiritTitle',null,prefs.spirit?.title??null);victor('title',null);}
  else if(id==='none'){set('spiritTitle',null,prefs?.spirit?.title??null);set('lakeGuardian',false,!!prefs?.lakeGuardian);victor('title',null);}
 }
 if(kind==='crest'){
  if(id.startsWith('victor:'))victor('crest',id.slice(7));
  else if(id==='spirit'){if(!prefs?.spirit?.unlocked)throw Error('This crest is not owned');set('spiritCrest',true,!!prefs.spirit.crest);victor('crest',null);}
  else if(id==='none'){set('spiritCrest',false,!!prefs?.spirit?.crest);victor('crest',null);}
 }
 if(kind==='set'){if(!owns(prefs,id))throw Error('This set is not owned');patches.push({victorEquipSet:id});if(p.banner!=='auto')patches.push({publicProfile:{...p,banner:'auto'}});}
 return patches;
}
const el=(tag,cls='',content='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(content)n.textContent=content;return n;};
function render(root,{load,save,isCurrent,onVerified,spirit,victor,legacyBanner,initialTab='banners',onTab=()=>{},onThemes=()=>{}}){
 let data=null,busy=false,tab=initialTab,query='';
 const tabs=[['banners','Banners'],['titles','Titles'],['crests','Crests'],['sets','Sets'],['profile','Profile']];
 if(!tabs.some(([id])=>id===tab))tab='banners';
 const status=el('p','account-wardrobe-status');status.setAttribute('role','status');
 const layout=el('div','account-wardrobe'),preview=el('aside','account-wardrobe-preview'),content=el('section','panel account-wardrobe-content'),nav=el('div','account-wardrobe-tabs'),body=el('div','account-wardrobe-body');
 nav.setAttribute('aria-label','Appearance category');
 const button=(label,fn,cls='small-button')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
 content.append(nav,status,body);layout.append(preview,content);root.append(layout);
 function working(){return root.isConnected&&isCurrent();}
 function lock(value){busy=value;content.setAttribute('aria-busy',String(value));for(const b of content.querySelectorAll('button,input,select,textarea'))b.disabled=value;}
 function refreshPreview(){
  preview.replaceChildren(el('h3','','Your profile'));
  const p=data.profile;preview.append(spirit.profileHero(p,{profile:normalizeProfile(p.profile),legacyBanner}));
  preview.append(button('Browse themes',onThemes,'small-button account-theme-link'));
 }
 function choice(name,selected,click,visual=null,detail='',key=''){
  const b=button('',click,'account-cosmetic-option');b.dataset.choice=key;b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',name+(selected?', equipped':''));if(selected)b.classList.add('is-equipped');
  if(visual)b.append(visual);
  const label=el('div','account-cosmetic-caption');label.append(el('strong','',name));if(detail)label.append(el('small','muted',detail));if(selected)label.append(el('span','account-equipped','Equipped'));b.append(label);b.disabled=busy||selected;return b;
 }
 const action=(kind,id)=>commit(()=>plan(data.prefs,data.profile.profile,kind,id));
 function group(name,items,target=body){if(!items.length)return;const section=el('section','account-cosmetic-group'),grid=el('div','account-cosmetic-grid');if(name)section.append(el('h4','',name));grid.append(...items);section.append(grid);target.append(section);}
 const match=name=>!query||name.toLowerCase().includes(query.toLowerCase());
 function searchBox(onChange){
  const input=el('input','account-cosmetic-search');input.type='search';input.placeholder='Find a banner';input.value=query;input.setAttribute('aria-label','Search banners');
  input.addEventListener('input',()=>{query=input.value;onChange()});return input;
 }
 function paintBody(){
  if(!data)return;const {prefs,profile:own}=data,p=normalizeProfile(own.profile),eq=equipped(prefs),owned=(prefs.victorRewards?.owned||[]).filter(k=>victor?.REWARDS[k]);body.replaceChildren();
  if(tab==='banners'){
   body.append(el('p','small muted','Choose the banner displayed on your profile in this league.'));
   const earned=[...(own.championships?.length?[...spirit.seasonBanners(own.championships),...spirit.championBanners]:[]),...(own.profileRewards?.guardian?spirit.guardianBanners:[]),...owned.map(k=>['victor-banner-'+k,victor.REWARDS[k].banner])];
   const standard=spirit.freeBanners;
   const results=el('div','account-cosmetic-results');
   const make=([id,name])=>choice(name,p.banner===id,()=>void action('banner',id),spirit.profileBanner(own,{...p,banner:id},{compact:id!=='auto',legacyBanner}),id==='auto'?'Uses your equipped rewards':'',id);
   const draw=()=>{results.replaceChildren();group('Earned',earned.filter(([,name])=>match(name)).map(make),results);group('Standard',standard.filter(([,name])=>match(name)).map(make),results);if(![...earned,...standard].some(([,name])=>match(name)))results.append(el('p','muted','No matching banners.'));};
   if(earned.length+standard.length>8)body.append(searchBox(draw));body.append(results);draw();
  }else if(tab==='titles'){
   body.append(el('p','small muted','Your displayed title applies across your account.'));
   const selected=effectiveTitle(prefs),items=[choice('No title',selected==='none',()=>void action('title','none'),null,'','none')];
   for(const k of owned)items.push(choice(victor.REWARDS[k].title,selected==='victor:'+k,()=>void action('title','victor:'+k),null,'Victor’s Sorrow','victor:'+k));
   for(const k of prefs.spirit?.titles||[])if(spirit.TITLES[k])items.push(choice(spirit.TITLES[k],selected==='spirit:'+k,()=>void action('title','spirit:'+k),null,'Covenant','spirit:'+k));
   if(prefs.lakeGuardianUnlocked)items.push(choice('Keeper of the Three Lakes',selected==='legacy',()=>void action('title','legacy'),null,'Legacy title and banner are linked','legacy'));
   group('',items);
  }else if(tab==='crests'){
   body.append(el('p','small muted','Choose the crest displayed beside your coach identity. Championship marks remain automatic.'));
   const selected=effectiveCrest(prefs),items=[choice('No crest',selected==='none',()=>void action('crest','none'),el('span','account-crest-empty','—'),'','none')];
   for(const k of owned)items.push(choice(victor.REWARDS[k].crest,selected==='victor:'+k,()=>void action('crest','victor:'+k),victor.crestNode(k,{large:true}),'Victor’s Sorrow','victor:'+k));
   if(prefs.spirit?.unlocked)items.push(choice(spirit.label('crest.spirit.name','Spirit Crest'),selected==='spirit',()=>void action('crest','spirit'),spirit.crest(true,prefs.spirit.adminGranted),'Covenant','spirit'));
   group('',items);
  }else if(tab==='sets'){
   body.append(el('p','small muted','Equip a complete reward set in one step: banner, title, crest and its theme (when included).'));
   group('Victor’s Sorrow',owned.map(k=>{const r=victor.REWARDS[k],selected=eq.crest===k&&eq.banner===k&&eq.title===k&&p.banner==='auto'&&(k==='mastery'||prefs.theme==='victor-theme-'+k);return choice(r.name,selected,()=>void action('set',k),victor.bannerNode(k),r.theme||r.title,k);}));
   if(!owned.length)body.append(el('p','muted','No complete sets collected yet.'));
  }else{
   const form=el('form','account-profile-form'),headline=el('input'),bio=el('textarea'),accent=el('select'),frame=el('select');
   headline.maxLength=60;headline.value=p.headline;bio.maxLength=280;bio.rows=3;bio.value=p.bio;
   const field=(label,node)=>{const l=el('label','filter-field',label);l.append(node);return l;};
   for(const [id,label] of [['slate','Slate'],['gold','Gold'],['blue','Ocean'],['green','Forest'],['rose','Rose'],['violet','Amethyst']])accent.append(new Option(label,id));accent.value=p.accent;
   frame.append(new Option('Standard','standard'));if(own.profileRewards?.guardian)frame.append(new Option('Guardian','guardian'));frame.value=p.frame;
   const submit=el('button','primary-action','Save profile');submit.type='submit';
   form.append(field('Headline',headline),field('Biography',bio),field('Profile colour',accent),field('Frame',frame),submit);form.addEventListener('submit',e=>{e.preventDefault();void commit(()=>[{publicProfile:{...p,headline:headline.value,bio:bio.value,accent:accent.value,frame:frame.value||'standard'}}]);});body.append(form);
   const toggle=(label,on,patch)=>{const b=button(on?'On':'Off',()=>void commit(()=>[patch]),'small-button');b.setAttribute('role','switch');b.setAttribute('aria-checked',String(on));b.setAttribute('aria-label',label);const row=el('div','account-appearance-toggle');row.append(el('span','',label),b);body.append(row);};
   toggle('Display museum',own.museumShared===true,{shareMuseum:own.museumShared!==true});
   if(prefs.spirit?.unlocked){toggle('Covenant banner in automatic appearance',!!prefs.spirit.banner,{spiritBanner:!prefs.spirit.banner});if(!prefs.spirit.adminGranted)toggle('Share Covenant companions',!!prefs.spirit.shareAnchors,{spiritShareAnchors:!prefs.spirit.shareAnchors});}
   if(prefs.lakeGuardianUnlocked)toggle('Legacy title and banner',!!prefs.lakeGuardian,{lakeGuardian:!prefs.lakeGuardian});
  }
  if(busy)lock(true);
 }
 function paint(){
  nav.replaceChildren();for(const [id,label] of tabs){const b=button(label,()=>{if(busy)return;tab=id;query='';onTab(id);paint();},'section-tab');b.setAttribute('aria-pressed',String(tab===id));nav.append(b);}
  refreshPreview();paintBody();
 }
 async function read(){
  const fresh=await load();if(!fresh?.prefs||!fresh?.profile?.own)throw Error('Your profile could not be verified. Please retry.');
  data=fresh;onVerified(fresh.prefs);
 }
 async function reload(){
  status.textContent='Loading your wardrobe…';body.replaceChildren();try{await read();if(!isCurrent())return;status.textContent='';paint();}
  catch(e){if(isCurrent()){status.textContent=e?.message||'Could not load wardrobe.';body.replaceChildren(button('Retry',()=>void reload()));}}
 }
 async function commit(make){
  if(busy||!working())return;let wrote=false,error=null;lock(true);status.textContent='Saving…';
  try{const patches=make();for(const patch of patches){if(!isCurrent())throw Error('Account changed');await save(patch);wrote=true;}}
  catch(e){error=e;}
  if(!isCurrent())return;
  try{await read();}catch(e){error=error||e;data=null;}
  busy=false;if(!working())return;lock(false);
  if(data){paint();status.textContent=error?(wrote?'Some changes were saved. ': '')+(error.message||'Could not save appearance.'): 'Appearance saved.';}
  else{status.textContent='Could not verify the saved appearance. Retry before making further changes.';body.replaceChildren(button('Reload wardrobe',()=>void reload()));}
 }
 void reload();
}
global.LaminaAccountWardrobe=Object.freeze({render,plan,effectiveTitle,effectiveCrest,normalizeProfile});
})(globalThis);
