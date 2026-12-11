/* Design V1 reference and shared leaderboard component.
   Preview records are illustrative; live callers supply canonical data and actions. */
(()=>{
'use strict';
const SBL=window.SBL=window.SBL||{},T=window.SBLTheme;
const e=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const add=(n,...children)=>{n.append(...children);return n;};
const button=(label,fn,cls='dv-button')=>{const n=e('button',cls,label);n.type='button';n.addEventListener('click',fn);return n;};
const groups=[
 {title:'Golden Fist',description:'Kill differential',signed:true,rows:[['Mega Crabominable','Stealth Squadron','+6','1 brought · 1 entered'],['Mega Diancie','Narre Warren Wrappers','+6'],['Arcanine-Hisui','StarMe and StarU','+5']]},
 {title:'Damage leader',description:'Credited damage',rows:[['Arcanine-Hisui','StarMe and StarU','641%','2 brought · 2 entered'],['Entei','Fish and Cripps','619%'],['Mega Diancie','Narre Warren Wrappers','610%']]},
 {title:'Recovery leader',description:'Healing caused (self + others)',rows:[['Umbreon','Team Awesome','449%','2 brought · 2 entered'],['Milotic','Fish and Cripps','434%'],['Alomomola','Swanky Sweepers','359%']]},
 {title:'Assist leader',description:'Credited assists',rows:[['Salamence','Cranny Maggies','3','2 brought · 2 entered'],['Clodsire','Loaded 7SidedDice','3'],['Metagross','Swanky Sweepers','3']]}
];
// Example franchise colours, not claims about official team branding.
const teamColours={'Stealth Squadron':'#bd5545','Narre Warren Wrappers':'#b580ae','StarMe and StarU':'#c79b51','Fish and Cripps':'#427aaf','Team Awesome':'#5d9d77','Swanky Sweepers':'#9996bf','Cranny Maggies':'#9068ad','Loaded 7SidedDice':'#ad8457'};
const demoTypes={Fire:'#ee8130',Water:'#6390f0',Grass:'#7ac74c',Ghost:'#735797',Steel:'#b7b7ce',Dragon:'#6f35fc'};
function applyRoles(node,theme){
 const p=T.designPalette(theme);for(const [key,value] of Object.entries(p.roles))node.style.setProperty('--dv-'+key,value);
 node.dataset.mode=p.dark?'dark':'light';node.dataset.panelBorder=String(p.panelBorder);return p;
}
function dot(team,p,teamColor){
 const n=e('span','dv-dot');n.setAttribute('aria-hidden','true');const color=teamColor?teamColor(team):teamColours[team];n.style.backgroundColor=/^#[0-9a-f]{6}$/i.test(color||'')?color:'var(--dv-text-3)';n.style.boxShadow='inset 0 0 0 1px var(--dv-line-strong)';return n;
}
function sprite(name,cls=''){
 const wrap=e('span','dv-sprite '+cls);wrap.setAttribute('aria-hidden','true');
 const urls=SBL.pokemon?.staticSpriteUrlCandidates?.(name)||[],fallback=()=>{window.LaminaVisibleSprites?.unregister(wrap);wrap.replaceChildren(e('span','dv-fallback',name[0]));};
 if(!urls.length){fallback();return wrap;}
 const img=e('img');img.alt='';img.loading='lazy';img.decoding='async';let i=0;
 img.addEventListener('error',()=>{if(img.parentNode!==wrap)return;if(++i<urls.length)img.src=urls[i];else fallback();});wrap.append(img);img.src=urls[0];window.LaminaVisibleSprites?.register(wrap,name);return wrap;
}
function metric(group,value,cls){const n=e('strong',cls,value);if(group.signed&&value.startsWith('-'))n.classList.add('dv-negative');else if(group.signed&&value.startsWith('+'))n.classList.add('dv-positive');return n;}
function identity(row,p,lead,teamColor){
 const copy=e('span','dv-identity'),meta=add(e('span','dv-meta'),dot(row[1],p,teamColor),e('span','',row[1]));
 if(lead&&row[3])meta.append(e('span','dv-count',' · '+row[3]));
 return add(copy,e('strong','dv-name',row[0]),meta);
}
function leaderboard(group,p,{onProfile,onLeaderboard,spriteFor=sprite,teamColor,linkLabel='Full leaderboard'}){
 const panel=e('section','dv-leaderboard'),head=e('header','dv-leader-head');
 head.append(add(e('div','dv-heading'),e('h3','',group.title),e('p','dv-secondary',group.description)),button(linkLabel,()=>onLeaderboard(group),'dv-link'));
 panel.append(head);
 const lead=group.rows[0];
 if(lead){const hero=button('',()=>onProfile(lead,group),'dv-lead');hero.append(spriteFor(lead[0],'dv-sprite-lead'),identity(lead,p,true,teamColor),metric(group,lead[2],'dv-value'));panel.append(hero);}else panel.append(e('p','dv-secondary','No comparable recorded results.'));
 const runners=e('div','dv-runners');
 for(const [i,row] of group.rows.slice(1).entries()){const n=button('',()=>onProfile(row,group),'dv-runner');n.append(e('span','dv-rank',i+2),spriteFor(row[0]),identity(row,p,false,teamColor),metric(group,row[2],'dv-row-value'));runners.append(n);}
 panel.append(runners);return panel;
}
function render(root,{allowed}){
 if(!allowed())return;
 const shell=e('section','dv-preview-host');root.append(shell);
 const themes=T.list(),find=id=>themes.find(t=>t.id===id)||themes[0],reviewIds=['emerald','cobalt','navy','rose','ivory','snowfall'];
 let current=find('emerald'),width='auto';
 const chooser=e('select','dv-input');chooser.setAttribute('aria-label','Preview theme');for(const t of themes)chooser.append(new Option(t.name,t.id));chooser.value=current.id;
 const sizes=e('select','dv-input');sizes.setAttribute('aria-label','Preview width');for(const [v,label] of [['auto','Available width'],['360','360 px'],['390','390 px'],['430','430 px']])sizes.append(new Option(label,v));
 const stage=e('div','dv-stage'),comparison=e('div','dv-comparison');
 shell.append(e('h2','dv-host-title','Design V1 preview'),e('p','dv-host-note','Admin-only visual review · illustrative data from the supplied examples · no changes to the live Stats or Match Prep pages.'),add(e('div','dv-preview-controls'),add(e('label','','Theme'),chooser),add(e('label','','Width'),sizes)),stage,e('h2','dv-host-title','Six-theme comparison'),comparison);
 function showSheet(p,theme,title,content){
  if(!allowed()||!shell.isConnected)return;
  const dialog=e('dialog','dv-scope dv-dialog');applyRoles(dialog,theme);
  const close=button('Close',()=>dialog.close(),'dv-button dv-ghost');dialog.append(add(e('header','dv-sheet-head'),e('h3','',title),close),content);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
 }
 function actions(p,theme){return {onProfile:(row,g)=>{const body=add(e('div','dv-sheet-body'),add(e('div','dv-profile'),sprite(row[0],'dv-sprite-profile'),identity(row,p,true)),add(e('div','dv-sheet-stat'),e('span','dv-secondary',g.description),metric(g,row[2],'dv-value')),e('p','dv-caption','Illustrative profile; no additional replay evidence supplied.'));showSheet(p,theme,row[0],body);},onLeaderboard:g=>{const list=e('div','dv-sheet-body');for(const [i,row] of g.rows.entries())list.append(add(e('div','dv-rank-detail'),e('span','dv-rank',i+1),sprite(row[0]),identity(row,p,false),metric(g,row[2],'dv-row-value')));showSheet(p,theme,g.title,list);}};}
 function primitives(p,theme){
  const block=e('section','dv-samples');block.append(e('h3','','Component reference'));
  const table=e('table','dv-table'),thead=e('thead'),tr=e('tr');for(const label of ['Pokémon','Brought','Damage'])tr.append(e('th','',label));thead.append(tr);table.append(thead);
  const body=e('tbody');for(const [name,brought,damage] of [['Arcanine-Hisui','2','641%'],['Entei','2','619%'],['Mega Diancie','2','610%']])body.append(add(e('tr'),add(e('td'),add(e('span','dv-table-name'),sprite(name),e('span','',name))),e('td','',brought),e('td','',damage)));table.append(body);
  block.append(table,e('h4','','Matchup row'));
  const types=e('span','dv-type-list');for(const [label,color] of Object.entries(demoTypes)){const badge=e('span','dv-type',label),b=p.typeBadge(color);badge.style.backgroundColor=b.fill;badge.style.color=b.text;types.append(badge);}
  const check=e('input');check.type='checkbox';check.setAttribute('aria-label','Add Sinistcha to example six');
  const prep=add(e('div','dv-prep-row'),sprite('Sinistcha'),add(e('span','dv-identity'),e('strong','dv-name','Sinistcha'),e('span','dv-meta','1 entered · 4 moves revealed')),add(e('span','dv-tag','Seen'),e('span','',' · Scald')),check);
  block.append(prep,types,e('h4','','Controls'));
  const feedback=e('p','dv-caption','Example controls only.'),primary=button('Open sheet',()=>actions(p,theme).onProfile(groups[1].rows[0],groups[1]),'dv-button dv-primary'),secondary=button('Reset filters',()=>{filter.value='';feedback.textContent='Example filters reset.';},'dv-button'),filter=e('input','dv-input');filter.placeholder='Search Pokémon';filter.setAttribute('aria-label','Example search');
  const chip=button('Observed only',()=>{const on=chip.getAttribute('aria-pressed')!=='true';chip.setAttribute('aria-pressed',String(on));feedback.textContent=on?'Observed filter selected.':'Observed filter cleared.';},'dv-filter');chip.setAttribute('aria-pressed','false');
  block.append(add(e('div','dv-controls'),primary,secondary,filter,chip),add(e('div','dv-tags'),e('span','dv-tag','Seen'),e('span','dv-tag dv-possible','Possible'),e('span','dv-tag','Private')),feedback,e('h4','','Flat chart'));
  const chart=e('div','dv-chart');for(const [label,pct,second] of [['Damage',72,false],['Recovery',48,true]]){const fill=e('span',second?'dv-series-alt':'dv-series');fill.style.width=pct+'%';chart.append(add(e('div','dv-chart-row'),e('span','dv-secondary',label),add(e('div','dv-track'),fill),e('span','',pct+'%')));}block.append(chart);return block;
 }
 function paint(){if(!allowed())return;stage.replaceChildren();const frame=e('div','dv-scope dv-frame');frame.style.width=width==='auto'?'100%':width+'px';const p=applyRoles(frame,current);frame.append(e('h2','dv-page-title','Season leaders'));const grid=e('div','dv-grid');for(const group of groups)grid.append(leaderboard(group,p,actions(p,current)));frame.append(grid,primitives(p,current));stage.append(frame);}
 chooser.addEventListener('change',()=>{current=find(chooser.value);paint();});sizes.addEventListener('change',()=>{width=sizes.value;paint();});
 for(const id of reviewIds){const theme=find(id),cell=e('div','dv-scope dv-comparison-cell'),p=applyRoles(cell,theme);cell.append(e('h3','dv-theme-name',theme.name),leaderboard(groups[1],p,actions(p,theme)));comparison.append(cell);}
 paint();
}
SBL.laminaDesignComponents={leaderboard};
SBL.laminaDesignPreview={render,leaderboard};
})();
