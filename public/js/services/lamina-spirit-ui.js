/* Earned cosmetics renderer. Entitlement and projection come from the server. */
(function(global){
'use strict';
const TITLES=Object.freeze({'acuity-title':'Sage of Acuity','verity-title':'Heart of Verity','valor-title':'Will of Valor','guardian-title':'Guardian of the Three Lakes'});
// Keep the original entitlement IDs stable. Only the visual identities change.
const PALETTES=Object.freeze([
 Object.freeze({id:'threefold-spirit',variant:'onyx',name:'Onyx Black',lake:'Lake Valor',guardian:'Azelf',gift:'Willpower',description:'Azelf · Willpower. Obsidian, lapis-blue inlays and sharp, decisive geometry inspired by Lake Valor.',group:'Earned',bg:'#08090b',panel:'#151b25',panelAlt:'#202c3a',border:'#32475b',text:'#f1f2f4',textDim:'#adb4bf',accent:'#88c5f9',accentText:'#102338',accent2:'#477eb1'}),
 Object.freeze({id:'threefold-spirit-amethyst',variant:'ivory',name:'Ivory White',lake:'Lake Acuity',guardian:'Uxie',gift:'Knowledge',description:'Uxie · Knowledge. Porcelain, champagne-gold detailing and a quiet closed-eye seal inspired by Lake Acuity.',group:'Earned',bg:'#f3f2ef',panel:'#fffefa',panelAlt:'#eeeae1',border:'#d5cbb3',text:'#20262c',textDim:'#57636d',accent:'#765920',accentText:'#342715',accent2:'#bca05b'}),
 Object.freeze({id:'threefold-spirit-jade',variant:'crimson',name:'Crimson Verity',lake:'Lake Verity',guardian:'Mesprit',gift:'Emotion',description:'Mesprit · Emotion. Deep wine, rose-quartz metallic accents and soft intersecting curves inspired by Lake Verity.',group:'Earned',bg:'#140f16',panel:'#251b26',panelAlt:'#382632',border:'#684756',text:'#f8eff4',textDim:'#cfb8c6',accent:'#ffc1c7',accentText:'#39151e',accent2:'#cb8490'})
]);
const label=(id,fallback)=>global.LaminaCosmeticCopy?.label(id,fallback)??fallback;
const namedTitles=()=>Object.fromEntries(Object.entries(TITLES).map(([id,name])=>[id,label('title.'+id+'.name',name)]));
const titleName=id=>label('title.'+id+'.name',TITLES[id]||'');
const namedPalettes=()=>PALETTES.map(t=>global.LaminaCosmeticCopy?.palette(t)||t);
const artifactName=item=>label('artifact.'+item.mark+'.name',item.name);
const artifactDescription=item=>label('artifact.'+item.mark+'.description',item.description);
const ASSET='/assets/cosmetics/covenant/v2/';
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
// The edition label belongs to the viewer's verified equipped skin, never to public awards.
function editionSigil(){const sigil=el('span','spirit-edition-sigil');sigil.setAttribute('aria-hidden','true');return sigil;}
function syncEditionHeader(t){
 const brand=document.querySelector('.site-header .header-inner .brand'),crest=document.getElementById('spiritAccountCrest');
 brand?.querySelector('.spirit-edition-sigil')?.remove();brand?.querySelector('.spirit-edition-mark')?.remove();const word=brand?.querySelector('span');
 if(t&&PALETTES.some(p=>p.id===t.id)){
   word?.append(el('small','spirit-edition-mark',t.lake+' · '+t.guardian));if(word)word.before(editionSigil());
   if(crest&&brand)brand.append(crest);
 }else if(crest&&brand?.contains(crest))document.querySelector('.header-inner .league-switch')?.after(crest);
}
function themeSample(t,expanded=false){
 const sample=el('div','spirit-theme-sample'+(expanded?' spirit-theme-sample-expanded':''));sample.dataset.spiritVariant=t.variant;
 const top=el('div','spirit-theme-sample-brand'),identity=el('div','spirit-theme-sample-wordmark');identity.append(el('strong','','LAMINA'),el('small','spirit-edition-mark',t.lake+' · '+t.guardian));top.append(editionSigil(),identity);
 const mast=el('header','spirit-theme-sample-mast view-header'),mastCopy=el('div');mastCopy.append(el('h2','','Season overview'),el('p','','SBL · Champions National Dex'));mast.append(mastCopy);
 const tabs=el('div','spirit-theme-sample-tabs');tabs.append(el('span','selected','Overview'),el('span','','My Team'),el('span','','Season'),el('span','','Teams'),el('span','','Stats'),el('span','','Social'));
 const metrics=el('div','spirit-theme-sample-metrics');
 for(const [label,value] of [['Wins','8'],['Losses','2'],['Record','80%']]){const item=el('div','spirit-theme-sample-metric metric');item.append(el('small','label',label),el('strong','number',value));metrics.append(item);}
 const chrome=el('div','spirit-theme-sample-chrome'),main=el('div','spirit-theme-sample-main');chrome.append(top,tabs);main.append(mast,metrics);sample.append(chrome,main);
 if(expanded){
   const panel=el('section','spirit-theme-sample-panel panel'),title=el('div','panel-title');title.append(el('h3','','Standings'));const table=el('table','spirit-theme-sample-table'),thead=el('thead'),header=el('tr');
   for(const label of ['Franchise','W','L','Diff'])header.append(el('th','',label));thead.append(header);const tbody=el('tbody');
   for(const row of [['Northstar','8','2','+24'],['Emberfall','6','4','+11'],['Silverwood','5','5','+3']]){const tr=el('tr');for(const value of row)tr.append(el('td','',value));tbody.append(tr);}table.append(thead,tbody);panel.append(title,table);main.append(panel);const roster=el('div','spirit-theme-sample-roster');for(const [mon,type] of [['Garchomp','Dragon · Ground'],['Milotic','Water'],['Corviknight','Flying · Steel']]){const tile=el('div','selected-mon');tile.append(el('strong','',mon),el('span','',type));roster.append(tile);}main.append(roster);
 }
 return sample;
}
function previewTheme(t,{onChoose=null}={}){
 if(!PALETTES.some(p=>p.id===t?.id))return;
 document.querySelector('.spirit-theme-preview-dialog')?.remove();
 const dialog=el('dialog','spirit-theme-preview-dialog');dialog.setAttribute('aria-label','Covenant theme previews');
 const head=el('header','spirit-theme-preview-dialog-head'),name=el('h3','',t.name),close=el('button','','Close preview');close.type='button';close.addEventListener('click',()=>dialog.close());
 head.append(name,close);
 const switches=el('div','spirit-theme-preview-switches'),body=el('div','spirit-theme-preview-dialog-body'),caption=el('p','spirit-theme-preview-caption','Preview only · Sample league data. Your current theme and permanent reward choice are unchanged.');
 const foot=el('div','spirit-theme-preview-footer'),back=el('button','small-button','Keep exploring'),choose=el('button','primary-action','Choose permanently');back.type='button';choose.type='button';back.addEventListener('click',()=>dialog.close());
 let selected=t;
 const render=palette=>{selected=palette;dialog.dataset.spiritVariant=palette.variant;name.textContent=palette.name;body.replaceChildren(themeSample(palette,true));for(const b of switches.children)b.setAttribute('aria-pressed',String(b.dataset.themePreview===palette.id));};
 for(const palette of namedPalettes()){const b=el('button','small-button',palette.name);b.type='button';b.dataset.themePreview=palette.id;b.addEventListener('click',()=>render(palette));switches.append(b);}
 if(onChoose){choose.addEventListener('click',()=>{const chosen=selected;if(!window.confirm('Permanently unlock '+chosen.name+'? You cannot choose another Covenant theme later.'))return;dialog.close();onChoose(chosen.id);});foot.append(back,choose);}else foot.append(back);
 dialog.append(head,switches,caption,body,foot);render(t);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();close.focus();
}
function crest(large=false,adminGranted=false){
 const img=el('img','spirit-crest'+(large?' spirit-crest-large':''));img.src=ASSET+(large?'crest.webp':'crest-small.webp');img.alt=label('crest.spirit.name','Spirit Crest');img.width=large?120:24;img.height=large?120:24;img.decoding='async';img.title=img.alt;return img;
}
function name(label,appearance){
 const n=el('span','spirit-identity');n.append(el('span','spirit-identity-name',label));
 if(appearance?.crest)n.append(crest(false,appearance.adminGranted));
 if(appearance?.title&&Object.hasOwn(TITLES,appearance.title))n.title=titleName(appearance.title);
 global.LaminaChampionships?.decorate(n,appearance?.championships);
 return n;
}
function appendMark(node,appearance){
 global.LaminaChampionships?.decorate(node,appearance?.championships);
 const v=global.LaminaVictorRewards,vc=v?.KEYS.includes(appearance?.victorCrest)?appearance.victorCrest:null,vt=v?.KEYS.includes(appearance?.victorTitle)?appearance.victorTitle:null;
 if(!appearance?.crest&&!appearance?.title&&!vc&&!vt)return node;
 node.classList.add('spirit-identity-inline');if(vc)node.append(v.crestNode(vc));else if(appearance.crest)node.append(crest(false,appearance.adminGranted));
 const title=vt?v.REWARDS[vt].title:Object.hasOwn(TITLES,appearance?.title)?titleName(appearance.title):null;
 if(title){node.title=title;node.setAttribute('aria-label',node.textContent+' · '+title+(vc?' · '+v.REWARDS[vc].crest:appearance.crest?' · '+label('crest.spirit.name','Spirit Crest'):''));}
 return node;
}
function banner(franchiseLabel,appearance,{anchors}={}){
 if(!appearance?.banner)return null;
 const hero=el('section','spirit-banner'),body=el('div','spirit-banner-body'),copy=el('div','spirit-banner-copy');
 if(appearance.crest)body.append(crest(true,appearance.adminGranted));
 copy.append(el('span','spirit-banner-kicker',label('banner.covenant.name','Covenant banner')),el('strong','spirit-banner-name',franchiseLabel||'Covenant of Spirit'));
 if(Object.hasOwn(TITLES,appearance.title))copy.append(el('span','spirit-banner-title',titleName(appearance.title)));
 const triad=el('span','spirit-triad');triad.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)triad.append(el('i'));copy.append(triad);
 const mons=anchors||appearance.anchors;if(Array.isArray(mons)&&mons.length===3&&mons.every(x=>typeof x==='string'))copy.append(el('small','spirit-banner-anchors',mons.join(' · ')));
 body.append(copy);hero.append(body);return hero;
}
 const freeBanners=[['auto','Equipped appearance'],['arena','Arena'],['spectrum','Spectrum'],['summit','Summit'],['midnight','Midnight'],['verdant','Verdant']];
 const guardianBanners=[['covenant-acuity','Lake Acuity'],['covenant-verity','Lake Verity'],['covenant-valor','Lake Valor']];
 const championBanners=[['champion-gilded','Gilded Arena'],['champion-platinum','Platinum Stage'],['champion-crimson','Crimson Court']];
 const isChampionBanner=id=>championBanners.some(([key])=>key===id)||!!global.LaminaChampionships?.isSeasonBanner(id);
 const seasonBanners=input=>{const c=global.LaminaChampionships;if(!c)return [];const ids=new Set();return c.awards(input).filter(a=>{const id=c.bannerId(a.season);if(ids.has(id))return false;ids.add(id);return true;}).map(a=>[c.bannerId(a.season),a.season+' · '+(a.trophyName||c.design(a.season).name)]);};
 const isGuardianBanner=id=>guardianBanners.some(([key])=>key===id);
 const namedBanners=items=>items.map(([id,name])=>[id,label('banner.'+id+'.name',name)]);
function profileBanner(p,profile,{compact=false,legacyBanner}={}){
  let id=profile.banner||'auto';
  const v=global.LaminaVictorRewards,key=v?.bannerKey(id)||(id==='auto'?p.victor?.banner:null);
  if(v?.KEYS.includes(key)){const visual=el('div','coach-banner-art coach-banner-victor'+(compact?' coach-banner-compact':''));visual.dataset.banner='victor-banner-'+key;visual.append(v.bannerNode(key));return visual;}
  const trophies=global.LaminaChampionships?.awards(p.championships)||[];
  const c=global.LaminaChampionships;
  let selected=c?.isSeasonBanner(id)?trophies.find(a=>c.bannerId(a.season)===id):null;
  if(isChampionBanner(id)&&(!trophies.length||c?.isSeasonBanner(id)&&!selected))id='auto';
  if(id==='auto'&&trophies.length&&!p.spirit?.banner&&!p.lakeGuardian){selected=trophies[0];id=c.bannerId(selected.season);}
  const visual=el('div','coach-banner-art'+(compact?' coach-banner-compact':''));visual.dataset.accent=profile.accent;visual.dataset.banner=id==='auto'?'arena':id;
  if(isChampionBanner(id)&&trophies.length){
   visual.classList.add('coach-banner-champion');
   const copy=el('div','champion-banner-copy'),title=label('honour.champion.name','Champion');
   const seasonText=trophies.length===1?trophies[0].season:trophies.length+' championships';
   if(selected){
    const d=c.design(selected.season);
    visual.classList.add('coach-banner-season');visual.dataset.trophyDesign=String(d.index);
    visual.style.setProperty('--champ-art',"url('/assets/cosmetics/championships/season-banner-"+String(d.index+1).padStart(2,'0')+".webp')");
    if(d.edition)visual.style.setProperty('--champ-metal','hsl('+((d.index*29+d.edition*47)%360)+' 54% 75%)');
    copy.append(el('span','champion-banner-kicker',title+' · '+selected.season),el('strong','champion-banner-title',selected.trophyName||d.name));
   }else copy.append(el('span','champion-banner-kicker',title),el('strong','champion-banner-title',seasonText));
   const display=el('div','champion-banner-trophies');
   for(const award of selected?[selected]:trophies.slice(0,2)){const art=c.artwork(award);art.title=award.trophyName||award.season;display.append(art);}
   visual.append(copy,display);return visual;
  }
  const showGuardian=isGuardianBanner(id)&&!!(p.covenantHonor||p.profileRewards?.guardian);
  if(isGuardianBanner(id)&&!showGuardian)visual.dataset.banner='arena';
  if(id==='auto'&&!compact){
   const equipped=banner(p.franchise||p.name,p.spirit);
   if(equipped){visual.classList.add('coach-banner-equipped');visual.append(equipped);return visual;}
   if(p.lakeGuardian&&legacyBanner){visual.classList.add('coach-banner-equipped');visual.append(legacyBanner());return visual;}
  }
  const bannerLabel=el('span','coach-banner-label',showGuardian?namedBanners(guardianBanners).find(([key])=>key===id)?.[1]:'');
  if(showGuardian){visual.append(crest(false,p.profileRewards?.adminIssued||p.covenantHonor==='admin'));visual.classList.add('coach-banner-guardian');}
  if(bannerLabel.textContent)visual.append(bannerLabel);
  const pattern=el('span','coach-banner-pattern');pattern.setAttribute('aria-hidden','true');visual.append(pattern);return visual;
 }
function profileIdentity(p,profile,{detail=false}={}){
  const ident=el('div',detail?'coach-profile-identity':'social-profile-identity');
  const initials=(p.name||'League member').trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()||'').join('');
  const avatar=el('span','coach-profile-avatar',initials||'L');avatar.setAttribute('aria-hidden','true');
  const copy=el('div','coach-identity-copy'),name=el(detail?'h2':'h3','',p.name);
  appendMark(name,{...p.spirit,championships:p.championships,victorCrest:p.victor?.crest,victorTitle:p.victor?.title});copy.append(name);
  if(p.own)copy.append(el('span','coach-own-label','Your profile'));
  if(p.franchise&&p.franchise!==p.name)copy.append(el('p','coach-franchise',p.franchise));
  else if(detail)copy.append(el('p','coach-franchise','League member'));
  if(global.LaminaVictorRewards?.KEYS.includes(p.victor?.title))copy.append(el('p','social-profile-title',global.LaminaVictorRewards.REWARDS[p.victor.title].title));
  else if(p.spirit?.title)copy.append(el('p','social-profile-title',titleName(p.spirit.title)));
  else if(p.lakeGuardian)copy.append(el('p','social-profile-title',label('title.keeper.name','Keeper of the Three Lakes')));
  if(profile.headline)copy.append(el('p','coach-profile-headline',profile.headline));
  ident.append(avatar,copy);
  if(detail&&profile.bio)ident.append(el('p','coach-profile-bio',profile.bio));
  return ident;
 }
function profileNumbers(p){
  const row=el('div','coach-profile-numbers');
  for(const [label,value] of [['Showcase',p.showcase?.length||0],['Championships',p.championships?.length||0],['Museum',p.museumShared?(p.museum?.length||0):'Private']]){
   const tile=el('div','coach-profile-number');tile.append(el('strong','',String(value)),el('small','',label));row.append(tile);
  }
  return row;
 }
function profileHonor(p,profile){
 // A granted appearance is not a public completion honour. Render cosmetics
 // normally, while retaining the underlying server-issued entitlement source.
 if(p.covenantHonor!=='earned')return null;
 const mark=el('div','coach-guardian-honor');mark.dataset.honor='earned';
 mark.append(crest(),el('span','',p.firstVictor?label('title.first-victor.name','First Victor of the Covenant'):label('honour.guardian.name','Covenant of Spirit · Guardian')));return mark;
}
function profileHero(p,{profile=p.profile||{},legacyBanner}={}){
 const hero=el('section','coach-profile-hero');hero.dataset.accent=profile.accent||'slate';hero.dataset.frame=profile.frame||'standard';global.LaminaChampionships?.frame(hero,p.championships);
 hero.append(profileBanner(p,profile,{legacyBanner}),profileIdentity(p,profile,{detail:true}));const honor=profileHonor(p,profile);if(honor)hero.append(honor);
 hero.append(profileNumbers(p));return hero;
}
function profileArtifact(item){
  const tile=el('div','social-artifact'),mark=el('span','social-mini-artifact-mark');mark.setAttribute('aria-hidden','true');
  const vk=global.LaminaVictorRewards?.KEYS.find(k=>item.mark==='victor-'+k);
  if(vk){mark.className='social-seal';mark.append(global.LaminaVictorRewards.crestNode(vk));}
  else if(['spirit','acuity','verity','valor'].includes(item.mark)){
   mark.className='social-seal';if(item.mark==='spirit')mark.append(crest());else{const img=el('img','spirit-seal');img.src=ASSET+item.mark+'.webp';img.alt='';mark.append(img);}
  }else mark.dataset.mark=['layers','anomaly','page','visitor','origin'].includes(item.mark)?item.mark:'anomaly';
  tile.append(mark,el('span','',artifactName(item)));return tile;
 }
function profileTrophies(profile,{includeMuseum=false}={}){
 const wrap=el('div','profile-cabinets');
 const section=(name)=>{const c=el('section','profile-cabinet');c.append(el('h3','',name));wrap.append(c);return c;};
 const achievements=section('Achievement showcase');
 if(profile.showcase?.length){const pins=el('div','profile-pin-grid');for(const a of profile.showcase){const pin=el('div','profile-pin'),rarity=window.LaminaAchievementGallery?.rarity(a);if(rarity)pin.dataset.rarity=rarity;pin.append(el('strong','',a.name));if(rarity)pin.append(el('small','muted',window.LaminaAchievementGallery.tiers[rarity]||rarity));pins.append(pin);}achievements.append(pins);}
 else achievements.append(el('p','muted','No achievements pinned.'));
 const championships=section('Championships');
 if(profile.championships?.length){const trophies=global.LaminaChampionships?.rail(profile.championships);if(trophies)championships.append(trophies);else for(const c of profile.championships)championships.append(el('p','',c.season+' · '+c.franchise));}
 else championships.append(el('p','muted','No verified championships recorded.'));
 if(includeMuseum){const museum=section('Museum');if(!profile.museumShared)museum.append(el('p','muted','Museum is private.'));else if(profile.museum?.length){const artifacts=el('div','profile-artifact-grid');for(const r of profile.museum){const item=el('div','profile-pin'),vk=global.LaminaVictorRewards?.KEYS.find(k=>r.mark==='victor-'+k);if(vk)item.append(global.LaminaVictorRewards.crestNode(vk,{large:true}));else if(['spirit','acuity','verity','valor'].includes(r.mark)){const img=el('img','profile-artifact-icon');img.src=ASSET+(r.mark==='spirit'?'crest-small.webp':r.mark+'.webp');img.alt='';item.append(img);}item.append(el('strong','',artifactName(r)));artifacts.append(item);}museum.append(artifacts);}else museum.append(el('p','muted','No artifacts collected yet.'));}
 return wrap;
}
function reveal({onClose=()=>{},preview=false}={}){
 const d=el('dialog','spirit-reveal'),body=el('div','spirit-reveal-body');
 const head=el('h2','',label('reward.covenant-complete.name','Recognised by the Three'));d.setAttribute('aria-label','Covenant of Spirit unlocked');
 body.append(el('small','spirit-banner-kicker','Covenant of Spirit'),crest(true),head,el('p','','Knowledge to understand. Emotion to connect. Willpower to endure.'),el('p','muted',preview?'Simulation complete. No actual reward or achievement has been recorded.':'Your exclusive titles, crest, Guardian edition access, three lake profile banners and Guardian profile frame are available in your collection.'));
 const close=el('button','primary-action',preview?'Close preview':'View collection');close.type='button';close.addEventListener('click',()=>d.close());body.append(close);d.append(body);document.body.append(d);d.addEventListener('close',()=>{d.remove();onClose();},{once:true});d.showModal();close.focus();
}
const PLACES=Object.freeze([['home','League overview'],['stats','Stats'],['history','Season history'],['rosters','Rosters'],['team','My Team'],['free-agency','Free Agency'],['stats-records','Records'],['stats-battles','Battles'],['career','Career'],['museum','Museum'],['social','Social hub'],['fixtures','Fixtures']]);
function casebook(items=[]){
 const book=el('details','spirit-casebook');book.append(el('summary','','Recovered casebook'));
 for(const item of items){const entry=el('article','spirit-casebook-entry');entry.append(el('strong','',item.title),el('p','',item.text));if(item.sources?.length){const refs=el('p','small muted','Research: ');for(const [i,source] of item.sources.entries()){if(i)refs.append(document.createTextNode(' · '));const a=el('a','',source.label);a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';refs.append(a);}entry.append(refs);}book.append(entry);}
 return book;
}
function fieldNote(note,{valid,submit,onLinked}){
 const panel=el('details','covenant-field-note'),body=el('div','covenant-field-note-body'),status=el('p','small muted');panel.dataset.covenantNote=note.record;
 panel.append(el('summary','','✧ '+note.title));body.append(el('p','',note.text));
 if(note.records?.length){const table=el('table','spirit-board-table'),header=el('tr');header.append(el('th','',note.recordSource==='draft'?'Original overall pick':'National Pokédex'),el('th','','Preserved Pokémon'));table.append(header);for(const r of note.records){const tr=el('tr');tr.append(el('td','','#'+r.number),el('td','',r.name));table.append(tr);}body.append(table);}
 const button=el('button','small-button','Recover account');button.type='button';status.setAttribute('role','status');body.append(button,status);panel.append(body);
 button.addEventListener('click',async()=>{if(!valid()||button.disabled)return;button.disabled=true;status.textContent='Preserving the account…';try{const result=await submit({place:note.place,record:note.record,proof:note.proof});if(valid())onLinked(result);}catch(e){if(valid()){status.textContent=e?.message||'Could not recover this account.';button.disabled=false;}}});
 return panel;
}
function archivePanel(archive,place,{valid,submit,onLinked}){
 if(Array.isArray(archive?.notes)){const matches=archive.notes.filter(n=>n.place===place);if(!matches.length)return null;const area=el('div','spirit-field-notes');for(const note of matches)area.append(fieldNote(note,{valid,submit,onLinked}));return area;}
 const records=archive?.records?.[place];if(!records?.length)return null;
 const panel=el('details','spirit-record-register'),form=el('form','spirit-story-form'),message=el('p','small muted'),record=el('select'),proof=el('select');
 panel.append(el('summary','','Pokémon research notes'),casebook(archive.casebook));message.setAttribute('role','status');
 const rows=el('div','spirit-record-list');
 for(const r of records){const label=el('label','spirit-record-item'),radio=el('input');radio.type='radio';radio.name='spirit-record';radio.value=r.id;label.append(radio,el('strong','',r.title),el('span','muted',r.mark));rows.append(label);}
 proof.append(new Option('Connect a recovered account',''));for(const p of archive.proofs)proof.append(new Option(p.title,p.id));proof.setAttribute('aria-label','Recovered evidence');
 const go=el('button','primary-action','Investigate connection');go.type='submit';go.disabled=true;let busy=false;
 const selected=()=>rows.querySelector('input:checked')?.value;
 function update(){go.disabled=busy||!selected()||!proof.value;}
 form.addEventListener('change',update);form.append(rows,proof,go,message);panel.append(form);
 form.addEventListener('submit',async e=>{e.preventDefault();if(!valid()||go.disabled)return;busy=true;update();message.textContent='Checking the connection…';try{const result=await submit({place,record:selected(),proof:proof.value});if(valid())onLinked(result);}catch(e){if(valid())message.textContent=e?.message||'These impressions cannot be linked.';}finally{busy=false;update();}});
 return panel;
}
function boardPanel(q,{valid,submit,onSolved}){
 const box=el('section','panel archive-trail spirit-story-puzzle'),form=el('form','spirit-story-form'),message=el('p','small muted');
 box.append(el('h4','',q.trial+' · '+(q.stage+1)+' / '+q.total+': '+q.title),el('p','spirit-story-narrative',q.story),el('p','',q.rules));
 if(q.casebook?.length)box.append(casebook(q.casebook));
 if(q.preservedRecords?.length){const record=el('details','spirit-casebook');record.append(el('summary','','Recovered original companion register'));for(const r of q.preservedRecords)record.append(el('p','small muted','#'+r.number+' · '+r.name));box.append(record);}
 if(q.lines){const list=el('ul','spirit-evidence');for(const line of q.lines)list.append(el('li','',line));box.append(list);}
 for(const t of q.tables||[]){const scroll=el('div','spirit-board-scroll'),table=el('table','spirit-board-table');if(t.caption)table.append(el('caption','',t.caption));const head=el('thead'),hr=el('tr');for(const h of t.headers)hr.append(el('th','',h));head.append(hr);table.append(head);const body=el('tbody');for(const row of t.rows){const tr=el('tr');for(const v of row)tr.append(el('td','',v));body.append(tr);}table.append(body);scroll.append(table);box.append(scroll);}
 const state={},fields=el('div',q.ledger?'spirit-board-fields spirit-ledger':'spirit-board-fields'),go=el('button','primary-action','Submit research');go.type='submit';let busy=false;
 const switchDisplay=q.switchBoard?el('p','spirit-signal-display'):null;
 function update(){go.disabled=busy||q.fields.some(f=>f.type==='grid'?!state[f.id]?.includes('1'):f.type==='sequence'?state[f.id]?.length!==f.max:f.type==='text'?!state[f.id]?.trim():!state[f.id]?.length);if(switchDisplay){const chosen=state.levers||[],n=[0,0,0,0,0];for(const row of q.tables[0].rows)if(chosen.includes(row[0]))for(let i=0;i<5;i++)n[i]^=row[i+1];switchDisplay.textContent='Current channels: '+n.join(' · ');}}
 for(const f of q.fields){
  const w=el('fieldset','spirit-board-field');w.append(el('legend','',f.label));
  if(f.type==='text'){state[f.id]='';if(f.events){const list=el('ul','spirit-evidence');for(const item of f.events)list.append(el('li','',item.letter+'. '+item.label));w.append(list);}const input=el('input');input.type='text';input.autocomplete='off';input.maxLength=240;input.placeholder=f.format||'Type your answer';input.setAttribute('aria-label',f.label);input.addEventListener('input',()=>{state[f.id]=input.value;update();});w.append(input);}
  else if(f.type==='select'){state[f.id]='';const sel=el('select');sel.setAttribute('aria-label',f.label);sel.append(new Option('Select…',''));for(const o of f.options)sel.append(new Option(o.label,o.value));sel.addEventListener('change',()=>{state[f.id]=sel.value;update();});w.append(sel);}
  else if(f.type==='grid'){
   state[f.id]='0'.repeat(25);const grid=el('div','spirit-ink-grid');grid.append(el('span'));for(const runs of f.cols)grid.append(el('span','spirit-ink-count',runs.join(' ')));
   for(let y=0;y<5;y++){grid.append(el('span','spirit-ink-count',f.rows[y].join(' ')));for(let x=0;x<5;x++){const i=y*5+x,b=el('button','spirit-ink-cell');b.type='button';b.setAttribute('aria-label','Row '+(y+1)+' column '+(x+1));b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>{if(busy||!valid())return;const a=state[f.id].split('');a[i]=a[i]==='0'?'1':'0';state[f.id]=a.join('');b.setAttribute('aria-pressed',String(a[i]==='1'));update();});grid.append(b);}}w.append(grid);
  }else{state[f.id]=[];const options=el('div','spirit-story-options'),summary=el('p','small muted'),buttons=[];
   function sync(){const values=state[f.id];for(const [b,o] of buttons){const i=values.indexOf(o.value);b.setAttribute('aria-pressed',String(i>=0));b.textContent=(f.type==='sequence'&&i>=0?(i+1)+'. ':'')+o.label;b.disabled=busy||(f.type==='sequence'&&(i>=0||values.length>=f.max));}summary.textContent=f.type==='sequence'?values.map(v=>f.options.find(o=>o.value===v).label).join(' → '):values.length+' selected';update();}
   for(const o of f.options){const b=el('button','spirit-story-choice',o.label);b.type='button';buttons.push([b,o]);b.addEventListener('click',()=>{if(busy||!valid())return;const a=state[f.id],i=a.indexOf(o.value);if(f.type==='multi'&&i>=0)a.splice(i,1);else if(i<0)a.push(o.value);sync();});options.append(b);}
   w.append(options,summary);if(f.type==='sequence'){const undo=el('button','small-button','Remove last'),clear=el('button','small-button','Clear order');for(const [b,fn] of [[undo,()=>state[f.id].pop()],[clear,()=>state[f.id]=[]]]){b.type='button';b.addEventListener('click',()=>{if(!busy&&valid()){fn();sync();}});}w.append(undo,clear);}sync();}
  fields.append(w);
 }
 form.append(fields);if(switchDisplay)form.append(switchDisplay);form.append(go);box.append(form,message);message.setAttribute('role','status');update();
 form.addEventListener('submit',async e=>{e.preventDefault();if(!valid()||go.disabled)return;busy=true;update();fields.inert=true;message.textContent='Checking the research…';try{const result=await submit(JSON.parse(JSON.stringify(state)));if(valid())onSolved(result);}catch(e){if(valid())message.textContent=e?.message||'The reconstruction does not align.';}finally{busy=false;fields.inert=false;update();}});return box;
}

function puzzlePanel(q,{valid,submit,onSolved,simulation=false}){
 if(q.kind==='board')return boardPanel(q,{valid,submit,onSolved});
 const box=el('section','panel archive-trail spirit-story-puzzle'),form=el('form','spirit-story-form'),message=el('p','small muted');
 box.append(el('h4','',q.trial+' · '+(q.stage+1)+' / '+q.total+': '+q.title),el('p','spirit-story-narrative',q.story),el('p','',q.hint));
 message.setAttribute('role','status');let selection=[],busy=false;
 const answer=el('button','primary-action','Verify inscription');answer.type='submit';answer.disabled=true;
 const choices=el('div','spirit-story-options'),selectionStatus=el('p','small muted');selectionStatus.setAttribute('aria-live','polite');
 let input=null,reset=null;
 const asOption=x=>typeof x==='string'?{value:x,label:x}:x;
 const options=(q.options||[]).map(asOption);
 function update(){
  const total=q.kind==='order'?options.length:1;
  answer.disabled=busy||(input?!input.value.trim():selection.length!==total);
  for(const b of choices.querySelectorAll('button')){
   const i=selection.indexOf(b.dataset.value);b.disabled=busy||(q.kind==='order'&&i>=0);b.setAttribute('aria-pressed',String(i>=0));b.textContent=(q.kind==='order'&&i>=0?(i+1)+'. ':'')+b.dataset.label;
  }
  if(reset)reset.disabled=busy||!selection.length;
  selectionStatus.textContent=q.kind==='order'?(selection.length?selection.map(v=>options.find(x=>x.value===v)?.label||v).join(' → '):'Select each tablet in order.'):'';
 }
 if(q.kind==='choice'||q.kind==='order'){
  for(const option of options){
   const b=el('button','spirit-story-choice',option.label);b.type='button';b.dataset.value=option.value;b.dataset.label=option.label;
   b.addEventListener('click',()=>{if(!valid()||busy)return;if(q.kind==='order'){if(!selection.includes(option.value))selection.push(option.value);}else selection=[option.value];update();});choices.append(b);
  }
  form.append(choices);
  if(q.kind==='order'){reset=el('button','small-button','Clear order');reset.type='button';reset.addEventListener('click',()=>{selection=[];update();});form.append(selectionStatus,reset);}
 }else{
  input=el('input');input.type='text';input.maxLength=120;input.placeholder='Your answer';input.autocomplete='off';input.required=true;input.setAttribute('aria-label',simulation?'Simulation answer':'Answer for '+q.title);input.addEventListener('input',update);form.append(input);
 }
 form.append(answer);box.append(form,message);update();
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!valid()||busy||answer.disabled)return;
  busy=true;update();if(input)input.disabled=true;message.textContent='Checking the inscription…';
  try{const result=await submit(input?input.value.trim():selection.join('|'));if(valid())onSolved(result);}
  catch(e){if(valid())message.textContent=String(e?.message||'The inscription could not be verified.');}
  finally{busy=false;if(input)input.disabled=false;update();}
 });return box;
}
function storyClue(q){
 const c=el('section','panel archive-trail spirit-story-clue');
 c.append(el('h4','',q.trial+' · '+(q.stage+1)+' / '+q.total),el('p','spirit-story-narrative',q.locationHint));
 if(q.casebook?.length)c.append(casebook(q.casebook));return c;
}
function openPuzzle(q,{valid,submit,onSolved,simulation=false}){
 if(!q?.found||!valid())return;
 const d=el('dialog','stat-dialog spirit-story-dialog'),body=el('div','stat-dialog-body'),head=el('div','stat-dialog-head');
 const close=el('button','small-button','Close');close.type='button';close.addEventListener('click',()=>d.close());
 head.append(el('h2','','A trace revealed'),close);d.setAttribute('aria-label','Covenant trace');d.append(head,body);
 body.append(puzzlePanel(q,{valid:()=>d.open&&valid(),submit,simulation,onSolved:result=>{
  if(!valid())return;onSolved(result);
  const next=result.state;if(!next)return;body.replaceChildren(el('h3','',next.completed?'The three reflections unite':'Research verified'),el('p','spirit-story-lesson',next.lesson||''));
  if(!next.completed)body.append(storyClue(next));
  const done=el('button','primary-action',next.completed?'View reward':'Continue exploration');done.type='button';done.addEventListener('click',()=>{d.close();if(next.completed)reveal({preview:simulation});});body.append(done);done.focus();
 }}));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();close.focus();
}
// Local-only test session. Every puzzle check uses the same server puzzle engine,
 // but the preview endpoint cannot write to any actual progress/attempt/award tables.
function renderAdmin(root,{call,allowed,onGrantChanged,onExplore}){
 const panel=el('section','panel archive-panel spirit-admin-test');
 const heading=el('h3','','Covenant testing');
 const desc=el('p','muted','Private simulation. Investigate Pokémon lore and recover the guardian accounts. No season or actual awards are required.');
 const health=el('p','small muted','Checking migration and account eligibility…');health.setAttribute('role','status');
 const controls=el('div','spirit-test-controls'),body=el('div','spirit-test-body'),grant=el('div','spirit-reward-grid'),feedback=el('p','small muted');feedback.setAttribute('role','status');
 panel.append(heading,desc,health,controls,body,grant,feedback);root.append(panel);
 const valid=()=>panel.isConnected&&allowed();
 const button=(label,fn,cls='small-button')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',()=>{if(valid()&&!busy)void fn();});return b;};
 let busy=false,info=null,session=null,earned=[],selectedPlace='home',appearance={crest:true,banner:true,title:'guardian-title'};
 const mode=el('select');mode.setAttribute('aria-label','Covenant testing scenario');mode.append(new Option('No draft / catalogue','catalogue'),new Option('Example draft','draft'));
 controls.append(mode,button('Start / reset simulation',()=>start(),'primary-action'),button('Check deployment',()=>status()),button('Preview final reward',()=>{preview(true);}));
 let blocked=[];
 function block(v){busy=v;if(v){blocked=[...panel.querySelectorAll('button,select,input')].map(c=>[c,c.disabled]);for(const [c] of blocked)c.disabled=true;}else{for(const [c,disabled] of blocked)if(c.isConnected)c.disabled=disabled;blocked=[];}}
 async function run(work){if(!valid()||busy)return;block(true);feedback.textContent='';try{await work();}catch(e){if(valid())feedback.textContent=String(e?.message||'Request failed');}finally{block(false);}}
 async function status(){return run(async()=>{info=await call({action:'spirit-preview-status'});if(valid())paintHealth();});}
 function paintHealth(){
  health.textContent=(info.migrationReady?'Covenant migration detected.':'Covenant migration not detected.')+' Real account: '+(info.earned?'quest completed':info.eligible?'eligible':'not yet eligible')+'.';
  grant.replaceChildren();
  if(!info.canGrant)return;
  const h=el('h4','','Your administrator cosmetics');
  const msg=el('p','small muted',info.adminGrant?'Self-grant active. Equip your crest, banner and theme in Appearance.':'Unlock the crest, banner and Threefold Spirit theme for your own account only. This does not award the quest, seals, titles or achievement.');
  const action=button(info.adminGrant?'Revoke my cosmetic grant':'Grant myself cosmetics',()=>run(async()=>{
   if(!confirm(info.adminGrant?'Revoke your administrator-issued cosmetics? Earned rewards remain.':'Grant these cosmetics to your own account without recording a quest completion?'))return;
   const result=await call({action:'spirit-admin-grant',confirm:true,enabled:!info.adminGrant});
   if(!result.saved)throw Error('Grant was not confirmed');
   if(!valid())return;
   info.adminGrant=result.adminGrant;paintHealth();
   await onGrantChanged?.();
   if(valid())feedback.textContent=info.adminGrant?'Cosmetics unlocked. Open Appearance to equip them.':'Administrator cosmetic grant revoked.';
  }),'primary-action');grant.append(h,msg,action);
 }
 async function start(){return run(async()=>{const data=await call({action:'spirit-preview-start',mode:mode.value});if(!valid())return;session=data;earned=[];selectedPlace='home';paint();});}
 async function advance(skip,input){return run(async()=>{
  if(!session||session.state.completed)return;
  const data=await call({action:skip?'spirit-preview-skip':'spirit-preview-answer',stage:session.state.stage,snapshot:session.snapshot,...(skip?{}:{answer:input})});
  if(!valid())return;
  session={...session,...data};if(data.reward)earned.push(data.reward);paint();if(session.state.completed)reveal({preview:true});
 });}
 function paint(){
  body.replaceChildren();const q=session?.state;if(!q)return;
  if(q.completed){body.append(el('h4','','All 13 stages complete'),el('p','spirit-story-lesson',q.lesson||''),el('p','muted','Simulation complete. Your real museum and achievement collection have not changed.'));}
  else{
   if(onExplore)body.append(button('Explore the real workspace',()=>onExplore(session),'primary-action'));
   body.append(storyClue(q));
   if(q.found)body.append(puzzlePanel(q,{valid,simulation:true,submit:async answer=>{const data=await call({action:'spirit-preview-answer',stage:q.stage,snapshot:session.snapshot,answer});return data;},onSolved:data=>{session={...session,...data};if(data.reward)earned.push(data.reward);paint();if(session.state.completed)reveal({preview:true});}}));
   else{
    const nav=el('nav','spirit-practice-nav');nav.setAttribute('aria-label','Practice archive sections');
    for(const [place,label] of PLACES){const b=button(label,()=>{selectedPlace=place;paint();});b.setAttribute('aria-pressed',String(selectedPlace===place));nav.append(b);}
    const area=el('section','panel spirit-practice-area');area.append(el('h4','',PLACES.find(p=>p[0]===selectedPlace)?.[1]));
    const register=archivePanel(session.archive,selectedPlace,{valid,submit:link=>call({action:'spirit-preview-locate',stage:q.stage,snapshot:session.snapshot,...link}),onLinked:data=>{session={...session,...data};paint();if(!session.state.found)feedback.textContent='Record linked. Continue investigation.';}});
    if(register){register.open=true;area.append(register);}
    body.append(nav,area);
   }
   body.append(button('Skip this stage (test only)',()=>advance(true)));
  }
  if(earned.length){const grid=el('div','archive-grid');for(const r of earned){const item=el('article','archive-artifact'),mark=el('div','spirit-museum-mark'),copy=el('div','archive-artifact-copy');if(r.mark==='spirit')mark.append(crest(true));else{const img=el('img','spirit-seal');img.src=ASSET+r.mark+'.webp';img.alt='';mark.append(img);}copy.append(el('h4','',r.name),el('p','',r.description),el('small','muted','Simulated reward'));item.append(mark,copy);grid.append(item);}body.append(grid);}
  if(q.completed)preview(false);
 }
 function preview(showReveal){
  body.querySelector('.spirit-test-preview')?.remove();
  const wrap=el('section','spirit-test-preview'),title=el('h4','','Prestige appearance preview'),shell=el('div','spirit-preview-theme');
  const switches=el('div','spirit-test-controls'),sample=el('div','spirit-test-sample');
  const select=el('select');select.setAttribute('aria-label','Preview title');select.append(new Option('No title',''));for(const [id,label] of Object.entries(namedTitles()))select.append(new Option(label,id));select.value=appearance.title||'';
  select.addEventListener('change',()=>{appearance.title=select.value||null;draw();});
  function toggle(field,label){const w=el('label','spirit-test-option'),input=el('input');input.type='checkbox';input.checked=appearance[field];input.addEventListener('change',()=>{appearance[field]=input.checked;draw();});w.append(input,document.createTextNode(label));return w;}
  function draw(){sample.replaceChildren();const art=banner('Example franchise',appearance,{anchors:session?.state.completed?session.state.anchors:undefined});if(art)sample.append(art);const row=el('div','spirit-test-identity');row.append(name('Example coach',appearance));if(appearance.title)row.append(el('span','muted',titleName(appearance.title)));sample.append(row);const title=el('header','view-header');title.append(el('h2','','Season overview'));const tabs=el('div','spirit-preview-tabs');tabs.append(el('span','selected','Overview'),el('span','','Results'),el('span','','Records'));const tile=el('section','panel');tile.append(el('h4','','Season record'));const metrics=el('div','spirit-preview-metrics');for(const [label,value] of [['Wins','8'],['Losses','2'],['Differential','+24']]){const item=el('div','metric');item.append(el('small','muted',label),el('strong','number',value));metrics.append(item);}tile.append(metrics);sample.append(title,tabs,tile);}
  const palette=el('select');palette.setAttribute('aria-label','Preview Covenant theme');for(const t of namedPalettes())palette.append(new Option(t.name,t.id));const header=el('div','spirit-preview-header');const choosePreview=()=>{const t=namedPalettes().find(x=>x.id===palette.value)||PALETTE;shell.dataset.spiritVariant=t.variant;header.textContent='Lamina · '+t.name+' · '+t.lake;};palette.addEventListener('change',choosePreview);choosePreview();switches.append(palette,select,toggle('crest','Crest'),toggle('banner','Banner'));shell.append(header,sample);wrap.append(title,switches,shell,button('Replay unlock animation',()=>reveal({preview:true})));body.append(wrap);draw();if(showReveal)reveal({preview:true});
 }
 // The workspace can render this pane before mounting it. Wait briefly for
 // the first attachment, and refresh when the admin reopens the tab.
 let attempts=0;function initial(){if(valid())void status();else if(!panel.isConnected&&attempts++<40)setTimeout(initial,125);}
 root.addEventListener('lamina-spirit-admin-reopen',()=>{if(valid())void status();});
 queueMicrotask(initial);
}
global.LaminaSpiritUI={label,titleName,artifactName,artifactDescription,get freeBanners(){return namedBanners(freeBanners);},get guardianBanners(){return namedBanners(guardianBanners);},get championBanners(){return namedBanners(championBanners);},isGuardianBanner,isChampionBanner,seasonBanners,profileBanner,profileArtifact,profileIdentity,profileHonor,profileNumbers,profileHero,get TITLES(){return namedTitles();},get PALETTE(){return namedPalettes()[0];},get PALETTES(){return namedPalettes();},syncEditionHeader,themeSample,previewTheme,crest,name,appendMark,banner,reveal,renderAdmin,puzzlePanel,storyClue,openPuzzle,archivePanel,casebook,profileTrophies,fieldNote};
})(window);
