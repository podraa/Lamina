/* Earned cosmetics renderer. Entitlement and projection come from the server. */
(function(global){
'use strict';
const TITLES=Object.freeze({'acuity-title':'Sage of Acuity','verity-title':'Heart of Verity','valor-title':'Will of Valor','guardian-title':'Guardian of the Three Lakes'});
const PALETTE=Object.freeze({id:'threefold-spirit',name:'Threefold Spirit',group:'Earned',bg:'#0b1117',panel:'#141c24',panelAlt:'#1b2630',border:'#34414a',text:'#f2f0e9',textDim:'#adb7be',accent:'#e7cda5',accentText:'#0b1117',accent2:'#95c8d8'});
const ASSET='/assets/cosmetics/covenant/v2/';
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
function crest(large=false,adminGranted=false){
 const img=el('img','spirit-crest'+(large?' spirit-crest-large':''));img.src=ASSET+(large?'crest.webp':'crest-small.webp');img.alt='Spirit Crest';img.width=large?120:24;img.height=large?120:24;img.decoding='async';img.title=adminGranted?'Spirit Crest · Administrator-issued':'Spirit Crest · Guardian of the Three Lakes';if(adminGranted)img.alt='Administrator-issued Spirit Crest';return img;
}
function name(label,appearance){
 const n=el('span','spirit-identity');n.append(el('span','spirit-identity-name',label));
 if(appearance?.crest)n.append(crest(false,appearance.adminGranted));
 if(appearance?.title&&Object.hasOwn(TITLES,appearance.title))n.title=TITLES[appearance.title];
 return n;
}
function appendMark(node,appearance){
 if(!appearance?.crest&&!appearance?.title)return node;
 node.classList.add('spirit-identity-inline');if(appearance.crest)node.append(crest(false,appearance.adminGranted));
 if(Object.hasOwn(TITLES,appearance.title)){node.title=TITLES[appearance.title];node.setAttribute('aria-label',node.textContent+' · '+TITLES[appearance.title]+(appearance.crest?' · Spirit Crest':''));}
 return node;
}
function banner(label,appearance,{anchors}={}){
 if(!appearance?.banner)return null;
 const hero=el('section','spirit-banner'),body=el('div','spirit-banner-body'),copy=el('div','spirit-banner-copy');
 if(appearance.crest)body.append(crest(true,appearance.adminGranted));
 copy.append(el('span','spirit-banner-kicker',appearance.adminGranted?'Administrator-issued appearance':'Covenant of Spirit'),el('strong','spirit-banner-name',label||'Covenant of Spirit'));
 if(Object.hasOwn(TITLES,appearance.title))copy.append(el('span','spirit-banner-title',TITLES[appearance.title]));
 const triad=el('span','spirit-triad');triad.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)triad.append(el('i'));copy.append(triad);
 const mons=anchors||appearance.anchors;if(Array.isArray(mons)&&mons.length===3&&mons.every(x=>typeof x==='string'))copy.append(el('small','spirit-banner-anchors',mons.join(' · ')));
 body.append(copy);hero.append(body);return hero;
}
function reveal({onClose=()=>{},preview=false}={}){
 const d=el('dialog','spirit-reveal'),body=el('div','spirit-reveal-body');
 const head=el('h2','','Recognised by the Three');d.setAttribute('aria-label','Covenant of Spirit unlocked');
 body.append(el('small','spirit-banner-kicker','Covenant of Spirit'),crest(true),head,el('p','','Knowledge to understand. Emotion to connect. Willpower to endure.'),el('p','muted',preview?'Simulation complete. No actual reward or achievement has been recorded.':'Your exclusive titles, banner, crest and Threefold Spirit theme are available in your collection.'));
 const close=el('button','primary-action',preview?'Close preview':'View collection');close.type='button';close.addEventListener('click',()=>d.close());body.append(close);d.append(body);document.body.append(d);d.addEventListener('close',()=>{d.remove();onClose();},{once:true});d.showModal();close.focus();
}
// Local-only test session. Every puzzle check uses the same server puzzle engine,
 // but the preview endpoint cannot write to any actual progress/attempt/award tables.
function renderAdmin(root,{call,allowed,onGrantChanged}){
 const panel=el('section','panel archive-panel spirit-admin-test');
 const heading=el('h3','','Covenant testing');
 const desc=el('p','muted','Private simulation. Play either puzzle path without a season, discoveries or battle awards.');
 const health=el('p','small muted','Checking migration and account eligibility…');health.setAttribute('role','status');
 const controls=el('div','spirit-test-controls'),body=el('div','spirit-test-body'),grant=el('div','spirit-reward-grid'),feedback=el('p','small muted');feedback.setAttribute('role','status');
 panel.append(heading,desc,health,controls,body,grant,feedback);root.append(panel);
 const valid=()=>panel.isConnected&&allowed();
 const button=(label,fn,cls='small-button')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',()=>{if(valid()&&!busy)void fn();});return b;};
 let busy=false,info=null,session=null,earned=[],appearance={crest:true,banner:true,title:'guardian-title'};
 const mode=el('select');mode.setAttribute('aria-label','Covenant testing scenario');mode.append(new Option('No draft / catalogue','catalogue'),new Option('Example draft','draft'));
 controls.append(mode,button('Start / reset simulation',()=>start(),'primary-action'),button('Check deployment',()=>status()),button('Preview final reward',()=>{preview(true);}));
 function block(v){busy=v;for(const c of panel.querySelectorAll('button,select,input'))c.disabled=v;}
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
 async function start(){return run(async()=>{const data=await call({action:'spirit-preview-start',mode:mode.value});if(!valid())return;session=data;earned=[];paint();});}
 async function advance(skip,input){return run(async()=>{
  if(!session||session.state.completed)return;
  const data=await call({action:skip?'spirit-preview-skip':'spirit-preview-answer',stage:session.state.stage,snapshot:session.snapshot,...(skip?{}:{answer:input})});
  if(!valid())return;
  session.state=data.state;if(data.reward)earned.push(data.reward);paint();if(session.state.completed)reveal({preview:true});
 });}
 function paint(){
  body.replaceChildren();const q=session?.state;if(!q)return;
  if(session.sampleDraft){const details=el('details','spirit-test-draft'),summary=el('summary','','Example draft record');details.append(summary);for(const a of session.sampleDraft)details.append(el('p','small','#'+a.number+' · '+a.name));body.append(details);}
  if(q.completed){body.append(el('h4','','All 13 stages complete'),el('p','muted','Simulation complete. Your real museum and achievement collection have not changed.'));}
  else{
   const trial=el('section','panel archive-trail');trial.append(el('h4','',q.trial+' · '+(q.stage+1)+' / '+q.total+': '+q.title),el('p','',q.hint));
   const form=el('form','archive-answer'),input=el('input');input.type='text';input.maxLength=80;input.placeholder='Your answer';input.autocomplete='off';input.required=true;input.setAttribute('aria-label','Simulation answer');
   const submit=el('button','primary-action','Try answer');submit.type='submit';form.append(input,submit);
   form.addEventListener('submit',e=>{e.preventDefault();if(valid()&&!busy&&input.value.trim())void advance(false,input.value);});
   trial.append(form,button('Skip this stage (test only)',()=>advance(true)));body.append(trial);
  }
  if(earned.length){const grid=el('div','archive-grid');for(const r of earned){const item=el('article','archive-artifact'),mark=el('div','spirit-museum-mark'),copy=el('div','archive-artifact-copy');if(r.mark==='spirit')mark.append(crest(true));else{const img=el('img','spirit-seal');img.src=ASSET+r.mark+'.webp';img.alt='';mark.append(img);}copy.append(el('h4','',r.name),el('p','',r.description),el('small','muted','Simulated reward'));item.append(mark,copy);grid.append(item);}body.append(grid);}
  if(q.completed)preview(false);
 }
 function preview(showReveal){
  body.querySelector('.spirit-test-preview')?.remove();
  const wrap=el('section','spirit-test-preview'),title=el('h4','','Prestige appearance preview'),shell=el('div','spirit-preview-theme');
  const switches=el('div','spirit-test-controls'),sample=el('div','spirit-test-sample');
  const select=el('select');select.setAttribute('aria-label','Preview title');select.append(new Option('No title',''));for(const [id,label] of Object.entries(TITLES))select.append(new Option(label,id));select.value=appearance.title||'';
  select.addEventListener('change',()=>{appearance.title=select.value||null;draw();});
  function toggle(field,label){const w=el('label','spirit-test-option'),input=el('input');input.type='checkbox';input.checked=appearance[field];input.addEventListener('change',()=>{appearance[field]=input.checked;draw();});w.append(input,document.createTextNode(label));return w;}
  function draw(){sample.replaceChildren();const art=banner('Example franchise',appearance,{anchors:session?.state.completed?session.state.anchors:undefined});if(art)sample.append(art);const row=el('div','spirit-test-identity');row.append(name('Example coach',appearance));if(appearance.title)row.append(el('span','muted',TITLES[appearance.title]));sample.append(row);const tile=el('section','panel');tile.append(el('h4','','Season overview'),el('p','muted','Threefold Spirit palette, gold inlay and typography.'));sample.append(tile);}
  switches.append(select,toggle('crest','Crest'),toggle('banner','Banner'));shell.append(el('div','spirit-preview-header','Lamina · Threefold Spirit'),sample);wrap.append(title,switches,shell,button('Replay unlock animation',()=>reveal({preview:true})));body.append(wrap);draw();if(showReveal)reveal({preview:true});
 }
 // The workspace can render this pane before mounting it. Wait briefly for
 // the first attachment, and refresh when the admin reopens the tab.
 let attempts=0;function initial(){if(valid())void status();else if(!panel.isConnected&&attempts++<40)setTimeout(initial,125);}
 root.addEventListener('lamina-spirit-admin-reopen',()=>{if(valid())void status();});
 queueMicrotask(initial);
}
global.LaminaSpiritUI={TITLES,PALETTE,crest,name,appendMark,banner,reveal,renderAdmin};
})(window);
