/* Site admin visual catalogue. Preview inputs are synthetic. Only explicit
   metadata saves write league-scoped display copy; never equip or award. */
(function(global){
'use strict';
const sections=new Map();
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const add=(n,...children)=>{n.append(...children);return n;};
const button=(label,fn,cls='small-button')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
const field=(label,input)=>add(el('label','cosmetic-preview-field'),el('span','small muted',label),input);
const select=(items,value,change)=>{const s=el('select');for(const [key,label] of items){const o=el('option','',label);o.value=key;s.append(o);}s.value=String(value);s.addEventListener('change',()=>change(s.value));return s;};
const panel=(title,subtitle)=>add(el('section','panel cosmetic-preview-panel'),el('h3','',title),...(subtitle?[el('p','small muted',subtitle)]:[]));
const grid=()=>el('div','cosmetic-preview-grid');
const season=n=>({season:'Season '+n,franchise:'Preview franchise'});
const previewSeasons=()=>Array.from({length:16},(_,i)=>season(i+1));
const profileBase={name:'Example coach',franchise:'Preview franchise',profileRewards:{guardian:true},covenantHonor:'earned'};
function profileCard({accent='slate',banner='arena',frame='standard',title='',crest=false,championships=[],legacy=false,firstVictor=false,admin=false},spirit,legacyBanner){
 const p={...profileBase,firstVictor,covenantHonor:admin?'admin':'earned',profileRewards:{guardian:true,adminIssued:admin},lakeGuardian:legacy,spirit:{crest,title,banner:banner==='auto'&&!legacy,adminGranted:admin},championships};
 const root=el('article','panel social-profile-card cosmetic-preview-profile');root.dataset.accent=accent;root.dataset.frame=frame;global.LaminaChampionships.frame(root,championships);
 root.append(spirit.profileBanner(p,{accent,banner,frame},{legacyBanner}));
 const ident=el('div','social-profile-identity'),copy=el('div','coach-identity-copy'),name=el('h3','',p.name);
 spirit.appendMark(name,{...p.spirit,championships});copy.append(name,el('p','coach-franchise',p.franchise));
 if(title)copy.append(el('p','social-profile-title',spirit.TITLES[title]));
 if(!admin&&(firstVictor||frame==='guardian')){
  const honor=el('div','coach-guardian-honor');honor.dataset.honor=admin?'admin':'earned';
  honor.append(spirit.crest(false,admin),el('span','',firstVictor?spirit.label('title.first-victor.name','First Victor of the Covenant'):spirit.label('honour.guardian.name','Covenant of Spirit · Guardian')));copy.append(honor);
 }
 ident.append(el('span','coach-profile-avatar','EC'),copy);root.append(ident);
 return root;
}
function register(id,label,build){
 if(typeof id!=='string'||typeof label!=='string'||typeof build!=='function'||sections.has(id))throw Error('Invalid or duplicate cosmetics preview category');
 sections.set(id,{label,build});
}
register('championships','Championships',(host,{allowed,legacyBanner,loadTrophyNames,saveTrophyName})=>{
 const c=global.LaminaChampionships,spirit=global.LaminaSpiritUI;
 let names={},ready=!loadTrophyNames,busy=false;
 const named=n=>({...season(n),trophyName:names[n]||null});
 const gallery=panel('Season trophies','All 16 current designs, rendered by the same component used in Career and Social. Each has a matching exclusive banner.');
 const galleryStage=el('div');gallery.append(galleryStage);host.append(gallery);
 const sample=panel('Trophy names and championship honours','Name each season’s trophy for the selected league. Only the name changes; no championship or reward is granted.');
 const controls=el('div','cosmetic-preview-controls'),preview=grid(),number=el('input'),name=el('input'),status=el('p','small muted');
 number.type='number';number.min='1';number.max='9999';number.value='16';number.step='1';name.type='text';name.maxLength=60;
 status.setAttribute('role','status');
 const valid=()=>allowed()&&sample.isConnected;
 const seasonNo=()=>{const n=Number(number.value);return Number.isInteger(n)&&n>=1&&n<=9999?n:null;};
 const drawGallery=()=>galleryStage.replaceChildren(c.rail(Array.from({length:16},(_,i)=>named(i+1))));
 const update=()=>{if(!allowed())return;const n=seasonNo();if(!n)return;
  preview.replaceChildren();
  const selected={...named(n),trophyName:name.value.trim()||null},single=panel('Single championship'),repeat=panel('Multiple championships');
  single.append(c.trophy(selected),profileCard({championships:[selected],banner:c.bannerId(selected.season)},spirit,legacyBanner));
  const list=[selected,named(n===1?2:n-1),named(n<=2?3:n-2)];
  repeat.append(c.rail(list,{compact:true}),profileCard({championships:list,banner:'champion-platinum'},spirit,legacyBanner));
  preview.append(single,repeat);
 };
 const sync=()=>{const n=seasonNo();name.value=names[n]||'';name.placeholder=n?c.design('Season '+n).name:'Trophy name';save.disabled=!ready||busy||!n||!saveTrophyName;name.disabled=busy;number.disabled=busy;update();};
 const save=button('Save trophy name',async()=>{const n=seasonNo();if(!valid()||!ready||!n||busy||!saveTrophyName)return;
  busy=true;save.disabled=name.disabled=number.disabled=true;status.textContent='Saving…';
  try{const result=await saveTrophyName(n,name.value.trim());if(valid()){names=result||{};drawGallery();status.textContent='Saved for this league and season.';}}
  catch(e){if(valid())status.textContent=e.message||'Could not save trophy name.';}
  finally{busy=false;if(valid())sync();}
 },'primary-action');
 number.addEventListener('input',sync);name.addEventListener('input',update);
 controls.append(field('Season number',number),field('Trophy name (blank resets)',name));
 if(saveTrophyName)controls.append(save);
 sample.append(controls,status,preview);host.append(sample);drawGallery();sync();
 if(loadTrophyNames){status.textContent='Loading saved trophy names…';Promise.resolve().then(loadTrophyNames).then(result=>{if(valid()){names=result||{};ready=true;drawGallery();status.textContent='';sync();}}).catch(e=>{if(valid())status.textContent=e.message||'Could not load saved trophy names.';});}
});
register('profiles','Profiles & banners',(host,{allowed,legacyBanner})=>{
 const spirit=global.LaminaSpiritUI,c=global.LaminaChampionships,awards=previewSeasons(),specificBanners=spirit.seasonBanners(awards),selectedAward=id=>awards.find(a=>c.bannerId(a.season)===id),config={accent:'slate',banner:'arena',frame:'standard',title:'',crest:false,championships:[],legacy:false,firstVictor:false,admin:false};
 const editor=panel('Profile preview','Mix cosmetics freely in a sample Social card. Nothing is saved or granted.');
 const controls=el('div','cosmetic-preview-controls'),preview=el('div','cosmetic-preview-profile-stage');
 const paint=()=>{if(allowed())preview.replaceChildren(profileCard(config,spirit,legacyBanner));};
 const choose=(label,key,values,convert=x=>x)=>controls.append(field(label,select(values,config[key],v=>{config[key]=convert(v);paint();})));
 choose('Banner','banner',[...spirit.freeBanners,...specificBanners,...spirit.championBanners,...spirit.guardianBanners],v=>{const award=selectedAward(v);if(award&&!config.championships.some(a=>a.season===award.season)){config.championships=[award,...config.championships.filter(a=>a.season!==award.season)].slice(0,config.championships.length||1);count.value=String(config.championships.length);}else if(spirit.isChampionBanner(v)&&!config.championships.length){config.championships=[season(16)];count.value='1';}return v;});
 choose('Accent','accent',[['slate','Slate'],['gold','Gold'],['blue','Ocean'],['green','Forest'],['rose','Rose'],['violet','Amethyst']].map(([id,name])=>[id,spirit.label('accent.'+id+'.name',name)]));
 choose('Frame','frame',[['standard',spirit.label('frame.standard.name','Standard')],['guardian',spirit.label('frame.guardian.name','Guardian')]]);
 choose('Title','title',[['','No title'],...Object.entries(spirit.TITLES)]);
 choose('Crest','crest',[['false','Hidden'],['true','Visible']],v=>v==='true');
 const count=select([['0','None'],['1','Champion'],['3','Three-time champion']],0,v=>{const award=selectedAward(config.banner);config.championships=(award?[award,...awards.slice().reverse().filter(a=>a.season!==award.season)]:awards.slice().reverse()).slice(0,Number(v));paint();});count.dataset.championCount='true';controls.append(field('Championships',count));
 choose('Honour','firstVictor',[['false','Standard'],['true',spirit.label('title.first-victor.name','First Victor')]],v=>v==='true');
 choose('Appearance source','admin',[['false','Earned'],['true','Administrator-issued']],v=>v==='true');
 editor.append(controls,preview);host.append(editor);paint();
 const banners=panel('Banner catalogue','Default banners, championship-exclusive editions and Covenant lake banners.'),gallery=grid();
 for(const [id,label] of [...spirit.freeBanners,...specificBanners,...spirit.championBanners,...spirit.guardianBanners]){
  const cell=el('div','cosmetic-preview-tile');cell.append(el('strong','',label),spirit.profileBanner({...profileBase,championships:selectedAward(id)?[selectedAward(id)]:spirit.isChampionBanner(id)?[season(16),season(15)]:[],spirit:{banner:id==='auto',crest:id==='auto',title:'guardian-title'}},{accent:'slate',banner:id,frame:'standard'},{legacyBanner}));gallery.append(cell);
 }
 const legacy=el('div','cosmetic-preview-tile');legacy.append(el('strong','',spirit.label('title.keeper.name','Keeper of the Three Lakes')),legacyBanner());gallery.append(legacy);banners.append(gallery);host.append(banners);
});
register('themes','Themes',(host,{allowed})=>{
 const spirit=global.LaminaSpiritUI,wrap=panel('Covenant editions','Full-size previews use the existing theme sample and do not change your equipped theme.'),cards=grid();
 for(const t of spirit.PALETTES){const tile=el('article','cosmetic-preview-tile');tile.append(el('h4','',t.name),el('p','small muted',t.lake+' · '+t.guardian+' · '+t.gift),spirit.themeSample(t),button('Expand preview',()=>{if(allowed()&&host.isConnected)spirit.previewTheme(t);}));cards.append(tile);}
 wrap.append(cards);host.append(wrap);
});
register('rewards','Rewards & reveals',(host,{allowed,previewAchievement,legacyBanner})=>{
 const spirit=global.LaminaSpiritUI,crest=panel('Crests and titles'),crests=grid();
 for(const admin of [false,true]){const tile=el('div','cosmetic-preview-tile cosmetic-preview-crest');tile.append(spirit.crest(true,admin),el('strong','',admin?'Administrator-issued '+spirit.label('crest.spirit.name','Spirit Crest'):spirit.label('crest.spirit.name','Spirit Crest')),spirit.name('Example coach',{crest:true,adminGranted:admin,title:'guardian-title'}));crests.append(tile);}
 crest.append(crests);
 const titles=el('div','cosmetic-preview-title-list');for(const title of [...Object.values(spirit.TITLES),spirit.label('title.keeper.name','Keeper of the Three Lakes'),spirit.label('title.first-victor.name','First Victor of the Covenant')])titles.append(el('span','spirit-title-label',title));crest.append(titles,button('Preview Covenant completion',()=>{if(allowed()&&host.isConnected)spirit.reveal({preview:true});},'primary-action'));host.append(crest);
 const museum=panel('Museum artifacts','Existing archive, event and Covenant rewards.');const artifacts=el('div','social-artifacts cosmetic-preview-artifacts');
 for(const [mark,name] of [['layers','The Hidden Layer'],['page','The Lost Page'],['anomaly','Anomaly imprint'],['visitor','Visitor’s calling card'],['origin','Covenant of the Lakes'],['acuity','Seal of Acuity'],['verity','Seal of Verity'],['valor','Seal of Valor'],['spirit','Covenant of Spirit']])artifacts.append(spirit.profileArtifact({mark,name}));
 museum.append(artifacts,legacyBanner());host.append(museum);
 const achievements=panel('Achievement showcase & unlock animations','Preview each rarity using the live celebration renderer.');const rarityGrid=grid();
 for(const [id,name] of Object.entries(global.LaminaAchievementGallery.tiers)){if(id==='unrated')continue;const pin=el('div','profile-pin');pin.dataset.rarity=id;pin.append(el('strong','','Example achievement'),el('small','muted',name),button('Preview unlock',()=>{if(allowed()&&host.isConnected)previewAchievement(id);}));rarityGrid.append(pin);}
 achievements.append(rarityGrid);host.append(achievements);
});
register('manage','Manage cosmetic text',(host,{allowed,loadCosmeticCopy,saveCosmeticCopy,copyDraft})=>{
 const catalog=global.LaminaCosmeticCopy;
 if(!catalog)return;
 const wrap=panel('Names, titles and descriptions','Edit cosmetic text for the selected league. Artwork, reward requirements, player profiles, achievement rules and ownership stay unchanged. Blank fields restore the original text.');
 const groupLabels=[...new Set(catalog.fields.map(f=>f.group))];
 const controls=el('div','cosmetic-preview-controls'),list=el('div','cosmetic-copy-fields'),status=el('p','small muted'),search=el('input');
 search.type='search';search.placeholder='Find a title, theme or reward';status.setAttribute('role','status');
 const pending=copyDraft||Object.create(null);let values=catalog.current(),ready=!loadCosmeticCopy,busy=false,group=groupLabels[0],query='';
 const valid=()=>allowed()&&wrap.isConnected;
 const save=button('Save changes',async()=>{
  if(!valid()||!ready||busy||!saveCosmeticCopy||!Object.keys(pending).length)return;
  busy=true;renderFields();sync('Saving cosmetic text…');
  try{const result=await saveCosmeticCopy({...pending});for(const id of Object.keys(pending))delete pending[id];values=result||{};if(valid()){catalog.set(values);renderFields();sync('Saved. The new text will appear in the league’s cosmetic previews and player views.');}}
  catch(e){if(valid())sync(e.message||'Could not save cosmetic text.');}
  finally{busy=false;if(valid()){renderFields();sync(status.textContent);}}
 },'primary-action');
 const discard=button('Discard unsaved changes',()=>{if(busy)return;for(const id of Object.keys(pending))delete pending[id];renderFields();sync();});
 const groupSelect=select([['all','All categories'],...groupLabels.map(g=>[g,g])],group,v=>{group=v;renderFields();});
 function sync(message){
  const count=Object.keys(pending).length;save.disabled=!ready||busy||!saveCosmeticCopy||!count;discard.disabled=busy||!count;
  status.textContent=message??(count?count+' unsaved '+(count===1?'change':'changes'):'All cosmetic text is saved.');
 }
 function draft(field,value){
  const clean=value.trim(),original=values[field.id]||'';
  if(clean===original||(!original&&clean===field.default))delete pending[field.id];else pending[field.id]=value;
  sync();
 }
 function renderFields(){
  list.replaceChildren();if(!ready)return;
  const matches=catalog.fields.filter(f=>(query||group==='all'||f.group===group)&&(!query||[f.label,f.default,f.id,values[f.id],pending[f.id]].join(' ').toLowerCase().includes(query)));
  for(const f of matches){
   const input=el('input');input.type='text';input.maxLength=f.maxLength;input.placeholder=f.default;input.value=Object.hasOwn(pending,f.id)?pending[f.id]:(values[f.id]||f.default);input.disabled=busy;input.dataset.cosmeticField=f.id;input.setAttribute('aria-label',f.label);
   const restore=button('Restore default',()=>{input.value='';draft(f,'');});restore.disabled=busy;
   input.addEventListener('input',()=>draft(f,input.value));
   const row=el('div','cosmetic-copy-row');const copy=el('div','cosmetic-copy-identity');copy.append(el('strong','',f.label),el('small','muted',f.group));
   row.append(copy,add(el('div','cosmetic-copy-input'),input,restore),el('small','muted','Original: '+f.default));list.append(row);
  }
  if(!matches.length)list.append(el('p','muted','No matching cosmetics.'));
 }
 search.addEventListener('input',()=>{query=search.value.trim().toLowerCase();renderFields();});
 controls.append(field('Category',groupSelect),field('Search',search));
 wrap.append(controls,add(el('div','cosmetic-copy-actions'),save,discard),status,list);host.append(wrap);renderFields();sync();
 if(loadCosmeticCopy){sync('Loading league cosmetics…');Promise.resolve().then(loadCosmeticCopy).then(result=>{if(valid()){values=result||{};ready=true;catalog.set(values);renderFields();sync();}}).catch(e=>{if(valid())sync(e.message||'Could not load cosmetic text.');});}
});
register('layout','Layout & motion',(host,options)=>options.renderLayout(host,options));
function render(root,options){
 if(!options.allowed())return;
 const viewOptions={...options,copyDraft:Object.create(null)};
 const shell=el('section','cosmetic-preview-gallery'),header=el('div','cosmetic-preview-heading');
 header.append(el('h2','','Cosmetics preview'),el('p','small muted','Site admin only · Sample profiles and rewards. Edit cosmetic names explicitly; previewing never grants rewards or changes records.'));
 const nav=el('div','cosmetic-preview-nav');nav.setAttribute('aria-label','Cosmetic preview categories');
 const host=el('div','cosmetic-preview-content');let selected='championships';
 const paint=()=>{if(!options.allowed())return;for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.previewCategory===selected));host.replaceChildren();sections.get(selected).build(host,viewOptions);};
 for(const [id,section] of sections){const b=button(section.label,()=>{if(options.allowed()&&shell.isConnected){selected=id;paint();}},'section-tab');b.dataset.previewCategory=id;nav.append(b);}
 shell.append(header,nav,host);root.append(shell);paint();
}
global.LaminaCosmeticsPreview={render,register};
})(globalThis);
