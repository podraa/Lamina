// Exercise the real branch UI against the isolated synthetic worker.
import {createServer} from 'node:http';
import {browserDOM} from './analytics-browser-runner.mjs';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import preview from '../preview/analytics-worker.mjs';
import {createWorksheetBrowserFixture} from './analytics-worksheet-browser-fixture.mjs';
const worksheetFixture=await createWorksheetBrowserFixture();
const root=resolve('public'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json'};
// Each browser run is isolated and awaited sequentially. Keep its fixture mode
// on the local test server: production HTML intentionally sends no Referer.
let activeSmoke='',benchPreferenceReads=0;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  // Local deterministic benchmark images: browser runner blocks external hosts.
  // These measure layout/queue overhead, not real CDN transfer or decoder cost.
  if(url.pathname==='/__sprite-fixture.gif'){res.writeHead(200,{'content-type':'image/gif','cache-control':'public, max-age=3600'});res.end(Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64'));return;}
  const bench=activeSmoke.startsWith('sprite-bench-');
  if(bench&&req.method==='GET'&&url.pathname.startsWith('/api/pilot/personal/preferences/')){
   benchPreferenceReads++;
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({leagueId:url.pathname.split('/').at(-1),theme:'snowfall',spriteStyle:'3d',animatedSprites:activeSmoke==='sprite-bench-on',signatures:[]}));return;
  }
  if(bench&&url.pathname.startsWith('/api/pilot/read/free-agency/')){
   const leagueId=url.pathname.split('/').at(-1),names=['Pikachu','Charizard','Gengar','Sinistcha','Garchomp','Mega Crabominable','Mega Garchomp Z','Mega Froslass','Mega Clefable','Mega Glimmora','Mega Dragonite','Mega Scrafty'];
   const pokemon=Array.from({length:120},(_,i)=>({name:names[i%names.length],points:15-i%15,availability:'available',isMega:names[i%names.length].startsWith('Mega ')}));
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({readOnly:true,league:{leagueId},season:{id:'22222222-2222-4222-8222-222222222222',name:'Demo season'},section:'free-agency',pokemon,available:120,taken:0,unknown:0}));return;
  }
  const request=new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
  // Synthetic admin identity is confined to this local browser test server.
  if(activeSmoke==='prep-replacement'&&url.pathname==='/api/pilot/admin/access'){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({readOnly:true,siteAdmin:{isSiteAdmin:true},leagueAdministration:[]}));return;
  }
  if(activeSmoke==='prep-replacement'&&url.pathname.startsWith('/api/pilot/replay-facts/')&&url.searchParams.get('prepIdentity')==='1'){
   const p=await (await preview.fetch(request,{})).json(),leagueId=url.pathname.split('/').at(-1),rosters=await (await preview.fetch(new Request(new URL('/api/pilot/read/rosters/'+leagueId,url)),{})).json();
   const {formId:key}=await import('../worker/lamina-replay-facts.mjs'),current=[];
   for(const team of rosters.teams)for(const mon of team.pokemon){
    const id=key(mon.name),episodeId=team.franchiseId+'|'+id;
    current.push({franchiseId:team.franchiseId,formId:id,ownership:id==='gengar'?{status:'unknown',reason:'synthetic_unknown'}:{status:'derived',episodeId,startWeek:1,basis:'initial_roster'}});
   }
   for(const game of p.scoutingGames||[])for(const side of game.lineups||[])for(const row of side.records||[])row.ownership={status:'derived',episodeId:side.franchiseId+'|'+key(row.formId)};
   p.prepOwnership={version:1,current,partial:true};res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(p));return;
  }
  // Browser smoke only: acknowledge the isolated boolean preference write.
  if(req.method==='PUT'&&url.pathname.startsWith('/api/pilot/personal/preferences/')){
    try{const p=JSON.parse(Buffer.concat(chunks).toString());if(Object.keys(p).length===1&&typeof p.animatedSprites==='boolean'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({saved:true}));return;}}catch{}
  }
  const response=await worksheetFixture.fetch(request)||await preview.fetch(request,{ASSETS:{async fetch(r){
   const path=resolve(root,'.'+new URL(r.url).pathname);
   if(!path.startsWith(root+sep))return new Response('Not found',{status:404});
   try{return new Response(await readFile(path),{headers:{'content-type':types[extname(path)]||'application/octet-stream'}});}
   catch{return new Response('Not found',{status:404});}
  }}});
  if(url.pathname==='/lamina-workspace.html'&&['prep-replacement','prep-coach'].includes(url.searchParams.get('smoke'))){
   const adminSmoke=url.searchParams.get('smoke')==='prep-replacement';
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot'),p=root?.querySelector('.prep-sheet-preview'),body=p?.querySelector('.prep-sheet');if(!p||!body)return;
    if(stage===0){if(body.hidden||!body.querySelector('.prep-overview'))return;const groups=body.querySelectorAll('.prep-overview-team');if(groups.length!==2||!groups[0].querySelector('button')||groups[1].querySelectorAll('button').length!==8)throw Error('Overview rosters missing');groups[0].querySelector('button').click();body.querySelectorAll('.prep-overview-team')[1].querySelector('button').click();if(body.querySelectorAll('.prep-overview-report .prep-sheet-profile-id').length!==2)throw Error('Independent comparison missing');const tab=name=>[...body.querySelectorAll('.prep-sheet-actions button')].find(b=>b.textContent===name);tab('Utility').click();if(!body.querySelector('.prep-utility-table')||!body.querySelector('.prep-utility-categories button[aria-pressed="true"]'))throw Error('Utility view missing');const categories=body.querySelectorAll('.prep-utility-categories button');if(categories.length<2)throw Error('Utility categories missing');categories[1].click();if(body.querySelectorAll('.prep-utility-table thead th').length!==2)throw Error('Utility category filter failed');body.querySelector('.prep-utility-categories button').click();if(body.querySelectorAll('.prep-utility-table thead th').length<3)throw Error('Utility category reset failed');tab('Speed').click();if(body.querySelectorAll('.prep-speed-leaderboard').length!==2)throw Error('Default side by side speed missing');tab('Combined').click();const display=body.querySelector('[aria-label="Speed display"]');display.value='numbers';display.dispatchEvent(new Event('change'));stage++;}
    else if(stage===1&&!body.hidden&&body.querySelector('.prep-sheet-table')){const table=body.querySelector('.prep-sheet-table');if(table.querySelectorAll('tr[data-side="them"]').length!==8||!table.querySelector('tr[data-side="you"]'))throw Error('Both rosters not present');if(root.querySelector('.lp-workspace')?.hidden!==true)throw Error('Legacy tabs still visible');if(body.querySelectorAll('th').length!==6)throw Error('Incorrect default sheet columns');if(!body.querySelector('.prep-visible-filters')||body.querySelector('.prep-sheet-utility-filters')||body.querySelector('.prep-sheet-mobile-utility'))throw Error('Sheet clutter regressed');const mobile=innerWidth<=600;const visibleHeaders=[...table.querySelectorAll('th')].filter(x=>getComputedStyle(x).display!=='none');if(mobile){if(visibleHeaders.map(x=>x.textContent).join('|')!=='Pokémon|Types|Max|Max+')throw Error('Wrong mobile columns');for(const h of visibleHeaders.slice(-2))if(h.scrollWidth>h.clientWidth+1||h.getBoundingClientRect().height>32)throw Error('Speed heading wraps or clips');const rows=[...table.querySelectorAll('tbody tr')];if(rows.some(r=>r.getBoundingClientRect().height>58))throw Error('Excessive mobile row height');}const b=[...body.querySelectorAll('.prep-sheet-actions button')].find(x=>x.textContent.startsWith('Speed modifiers'));b.click();const d=document.querySelector('.prep-sheet-drawer[open]');if(!d)throw Error('Missing speed dialog');const scope=d.querySelector('[aria-label="Modifier scope"]');scope.value='you';scope.dispatchEvent(new Event('change'));d.querySelectorAll('button').forEach(x=>{if(x.textContent==='Choice Scarf')x.click()});if(![...d.querySelectorAll('button')].find(b=>b.textContent==='Choice Scarf'&&b.getAttribute('aria-pressed')==='true'))throw Error('Modifier not retained');let display=d.querySelector('[aria-label="Speed display"]');if(!display)throw Error('Speed display missing');display.value='bars';display.dispatchEvent(new Event('change'));const graph=body.querySelector('.prep-speed-leaderboard');if(!graph||!graph.querySelector('.prep-speed-fill'))throw Error('Missing Speed comparison');const ranked=[...graph.querySelectorAll('.prep-speed-ranking-row')];if(ranked.length!==table.querySelectorAll('tbody tr').length||!ranked.some(x=>x.dataset.side==='you')||!ranked.some(x=>x.dataset.side==='them'))throw Error('Incomplete comparison roster');for(const row of ranked)if(row.querySelectorAll('.prep-speed-value').length!==1||row.querySelectorAll('.prep-speed-track').length!==1||row.querySelectorAll('.prep-speed-fill').length>1)throw Error('Not one bar per Pokémon');const speeds=ranked.map(row=>Number(row.querySelector('.prep-speed-value').textContent)).filter(Number.isFinite);if(speeds.some((n,i)=>i&&n>speeds[i-1]))throw Error('Speed ranking out of order');const bench=graph.querySelector('[aria-label="Speed benchmark"]');if(!bench||bench.value!=='2')throw Error('Max+ not default');bench.value='0';bench.dispatchEvent(new Event('change'));if(body.querySelector('[aria-label="Speed benchmark"]').value!=='0')throw Error('Benchmark not retained');if(document.documentElement.scrollWidth>innerWidth+2)throw Error('Speed comparison overflow');display=d.querySelector('[aria-label="Speed display"]');display.value='numbers';display.dispatchEvent(new Event('change'));if(body.querySelector('.prep-speed-leaderboard')||!body.querySelector('.prep-sheet-table'))throw Error('Numeric view not restored');d.close();stage++;}
    else if(stage===2){const b=[...body.querySelectorAll('.prep-sheet-actions button')].find(x=>x.textContent==='Pick six');b.click();const d=document.querySelector('.prep-sheet-drawer[open]');const pick=d?.querySelector('[aria-label^="Select "]');if(!pick)throw Error('Six picker not interactive');pick.click();if(body.querySelectorAll('.prep-sheet-merged tr[data-side="you"]').length!==1)throw Error('Six scope not applied');d.close();const target=body.querySelector('[aria-label="Open profile Gengar Them"]');if(!target)throw Error('Missing opponent row');target.click();const profile=document.querySelector('.prep-sheet-drawer[open]');if(!profile||!profile.textContent.includes('Current ownership evidence unknown'))throw Error('Unknown evidence substituted');profile.close();stage++;}
    else if(stage===3){if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('Sheet causes horizontal page scroll');const reads=performance.getEntriesByType('resource').filter(e=>{const u=new URL(e.name,location.href);return u.pathname.startsWith('/api/pilot/replay-facts/')&&u.searchParams.get('scouting')==='1';});if(reads.length!==1||new URL(reads[0].name).searchParams.get('prepIdentity')!=='1')throw Error('Duplicate or unscoped scouting request');body.querySelector('.prep-sheet-header-actions button').click();const menu=document.querySelector('.prep-sheet-drawer[open]');const audit=[...menu.querySelectorAll('button')].find(b=>b.textContent==='Local diagnostics');if(${adminSmoke}){if(!audit)throw Error('Missing active-sheet diagnostics');audit.click();const d=document.querySelector('.prep-sheet-drawer[open]');if(!d?.textContent.includes('Scouting response, decoded bytes:')||!d.textContent.includes('Last selection to next frame, ms:')||!d.querySelector('[aria-label="Audit Pokémon"]'))throw Error('Missing diagnostic data');d.close();}else{if(audit)throw Error('Admin diagnostics exposed to coach');const leads=[...menu.querySelectorAll('button')].find(b=>b.textContent==='Recent lineups and leads');if(!leads)throw Error('Coach lead scouting unavailable');leads.click();const d=document.querySelector('.prep-sheet-drawer[open]');if(!d?.textContent.includes('Recorded leads')||!d.textContent.includes('Lead:'))throw Error('Coach lead evidence unavailable');d.close();}document.body.dataset.prepReplacementSmoke='passed';clearInterval(timer);}
   }catch(e){document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')?.startsWith('sprite-bench-')){
   const html=await response.text();
   const script=`<script>
   document.addEventListener('DOMContentLoaded',()=>{
    const P=window.SBL.pokemon,original=P.animationCandidate;
    P.staticSpriteUrlCandidates=()=>['/__sprite-fixture.gif'];
    P.animationCandidate=(name,style)=>{const source=original(name,style);return source?{...source,url:'/__sprite-fixture.gif?name='+encodeURIComponent(name),width:null,height:null}:null;};
    const start=performance.now(),on=new URLSearchParams(location.search).get('smoke')==='sprite-bench-on';
    const root=document.querySelector('#viewRoot');let ready=null,previewStarted=false;
    const timer=setInterval(()=>{try{
     const slots=root.querySelectorAll('[data-visible-sprite]');
     if(!slots.length||!root.querySelector('.fa-grid,.selected-roster-grid,.dv-live'))return;
     if(ready===null){
      ready=Math.round(performance.now()-start);
      // Season Leaders is below the fold: exercise a genuinely visible sprite.
      if(new URLSearchParams(location.search).get('view')==='stats')root.querySelector('.dv-live .dv-lead')?.scrollIntoView({block:'center',behavior:'instant'});
     }
     if(performance.now()-start<ready+300)return;
     if(P.getAnimatedSprites()!==on)throw Error('Benchmark account preference mismatch');
     const m=window.LaminaVisibleSprites.metrics();
     const phone=matchMedia('(max-width: 767px)').matches;
     if(m.loading>3||m.webp>3||m.active>(phone?12:24))throw Error('Animation scheduler cap exceeded');
     if(!on&&m.active)throw Error('Disabled animation loaded');
     if(root.querySelector('.fa-grid')&&on&&P.animationAllowed()&&!previewStarted){if(m.active)throw Error('Free Agency animated without interaction');const preview=root.querySelector('.fa-motion-preview');if(!preview)throw Error('Free Agency preview missing');preview.scrollIntoView({block:'center',behavior:'instant'});preview.click();previewStarted=true;return;}
     if(root.querySelector('.fa-grid')&&m.active>1)throw Error('Multiple Free Agency previews active');
     if(root.querySelector('.dv-live .dv-runner [data-visible-motion=playing]'))throw Error('Leaderboard runner animated');
     if(on&&P.animationAllowed()&&m.playing===0){if(performance.now()-start<ready+3000)return;throw Error('No visible animation played: '+JSON.stringify(m));}
     const first=[...slots].find(n=>n.dataset.visibleMotion==='playing');
     if(first){const overlay=first.querySelector('.lm-visible-motion');if(!overlay||getComputedStyle(overlay).objectFit!=='contain')throw Error('Motion sizing not preserved');}
     const result={view:new URLSearchParams(location.search).get('view'),on,readyMs:ready,slots:slots.length,...m};
     document.body.dataset.spriteBench=JSON.stringify(result);document.body.dataset.spriteBenchSmoke='passed';clearInterval(timer);
    }catch(e){document.body.dataset.analyticsError=e.message;clearInterval(timer);}},50);
   });
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</head>',script+'</head>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='animated-sprites'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot'),P=window.SBL?.pokemon,toggle=root?.querySelector('button[aria-label="Animated sprites"]');
    if(stage===0&&!toggle&&root?.dataset.view==='settings'&&root.querySelector('[data-account-tab="preferences"]')){root.querySelector('[data-account-tab="preferences"]').click();}
    else if(stage===0&&toggle&&P){if(!root.querySelector('.sprite-choice-grid')?.contains(toggle)&&!toggle.closest('.account-layout'))throw Error('Toggle is outside account settings');if(toggle.getAttribute('aria-checked')!=='true')throw Error('Animation not on by default');toggle.click();stage++;}
    else if(stage===1&&toggle&&!toggle.disabled){if(toggle.getAttribute('aria-checked')!=='false'||P.getAnimatedSprites())throw Error('Animation preference did not disable');
      if(P.animationCandidate('Pikachu')!==null)throw Error('Disabled animation still resolves');
      toggle.click();stage++;
    }else if(stage===2&&toggle&&!toggle.disabled){if(toggle.getAttribute('aria-checked')!=='true'||!P.getAnimatedSprites())throw Error('Animation preference did not enable');const choice=root.querySelector('[data-sprite-style="2d"]');if(!choice)throw Error('Gen 5 choice missing');choice.click();stage++;}
    else if(stage===3){if(!toggle.disabled||P.animationAllowed()||P.animationCandidate('Mega Swampert')||!P.getAnimatedSprites())throw Error('Gen 5 motion not disabled or HOME preference lost');root.querySelector('[data-sprite-style="3d"]').click();stage++;}
    else if(stage===4){if(toggle.disabled||toggle.getAttribute('aria-checked')!=='true'||!P.getAnimatedSprites())throw Error('HOME preference not restored');document.body.dataset.animatedSpriteSmoke='passed';clearInterval(timer);}
   }catch(e){document.body.dataset.animatedSpriteSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='design-live'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot'),live=root?.querySelector('.dv-live'),cards=live?[...live.querySelectorAll('.dv-leaderboard')]:[];
    if(stage===0&&cards.length===6){
      const card=cards.find(c=>c.querySelector('.dv-lead'));
      if(!card)return;
      for(const c of cards){if(getComputedStyle(c).backgroundImage!=='none')throw Error('Live leaderboard uses gradient');if(c.getBoundingClientRect().right>document.documentElement.clientWidth+1)throw Error('Live leaderboard overflows viewport');}
      const sprite=card.querySelector('.dv-lead .mon-glyph');if(getComputedStyle(sprite).backgroundColor!=='rgba(0, 0, 0, 0)')throw Error('Sprite tile remains');
      const before=getComputedStyle(card).backgroundColor,theme=document.querySelector('#themeSelect');theme.value='cobalt';theme.dispatchEvent(new Event('change'));
      if(getComputedStyle(card).backgroundColor===before)throw Error('Live card did not follow palette');
      card.querySelector('.dv-lead').click();stage++;
    }else if(stage===1&&document.querySelector('dialog[open].stat-analysis-drawer')){document.querySelector('dialog[open].stat-analysis-drawer').close();live.querySelector('.dv-link').click();stage++;}
    else if(stage===2&&root.querySelector('.stat-board-shell:not([hidden])')){document.body.dataset.designLiveSmoke='passed';clearInterval(timer);}
   }catch(e){document.body.dataset.designLiveSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='design-v1'){
   const html=await response.text();
   // Test-only isolated fixture: exercise actual reference component, never grant admin permissions.
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot');
    if(stage===0&&root?.querySelector('.analytics-leader-grid')&&window.SBL?.laminaDesignPreview){
      const mount=document.createElement('div');root.replaceChildren(mount);window.SBL.laminaDesignPreview.render(mount,{allowed:()=>true});stage++;
    }else if(stage===1){
      const frame=root.querySelector('.dv-frame'),cards=[...frame.querySelectorAll('.dv-leaderboard')],comparison=[...root.querySelectorAll('.dv-comparison-cell')];
      if(cards.length!==4||comparison.length!==6)throw Error('Incomplete theme reference');
      for(const card of [...cards,...comparison.flatMap(c=>[...c.querySelectorAll('.dv-leaderboard')])]){
        if(getComputedStyle(card).backgroundImage!=='none')throw Error('Decorative gradient');
        const hero=card.querySelector('.dv-lead'),sprite=hero.querySelector('.dv-sprite');
        if(getComputedStyle(sprite).backgroundColor!=='rgba(0, 0, 0, 0)')throw Error('Sprite tile');
        if(hero.getBoundingClientRect().right>card.getBoundingClientRect().right+1)throw Error('Leader row overflows card');
      }
      if(frame.getBoundingClientRect().right>document.documentElement.clientWidth+1)throw Error('Preview overflow');
      const chooser=root.querySelector('[aria-label="Preview theme"]');chooser.value='cobalt';chooser.dispatchEvent(new Event('change'));
      root.querySelector('.dv-frame .dv-link').click();if(!document.querySelector('dialog.dv-dialog[open]'))throw Error('Leaderboard sheet missing');
      document.querySelector('dialog.dv-dialog').close();document.body.dataset.designV1Smoke='passed';clearInterval(timer);
    }
   }catch(e){document.body.dataset.designV1Smoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='menu-scroll'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot'),menu=document.getElementById('mobileWorkspaceMenu'),body=document.getElementById('mobileMenuBody');
    if(stage===0&&root.dataset.view==='rosters'){document.getElementById('mobileMore').click();stage++;return;}
    if(stage!==1||!menu.open)return;
    const head=menu.querySelector('.mobile-menu-head'),last=body.querySelector('.mobile-menu-section:last-child .mobile-menu-item:last-child');
    if(!last)throw Error('Menu has no final action');
    if(getComputedStyle(menu).display!=='flex'||getComputedStyle(body).overflowY!=='auto')throw Error('Menu is not a constrained scroll container');
    // Force an overflowing menu even on browser runners with a larger minimum viewport.
    menu.style.maxHeight='240px';
    const start=head.getBoundingClientRect().top;
    if(body.scrollHeight<=body.clientHeight+5)throw Error('Regression fixture does not overflow');
    body.scrollTop=body.scrollHeight;
    if(body.scrollTop<=0)throw Error('Phone menu cannot scroll');
    if(last.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom+2)throw Error('Final menu action inaccessible');
    if(Math.abs(head.getBoundingClientRect().top-start)>1)throw Error('Close button scrolls away');
    document.getElementById('mobileMenuClose').click();
    if(menu.open)throw Error('Menu cannot close after scrolling');
    document.body.dataset.menuScrollSmoke='passed';clearInterval(timer);
   }catch(e){document.body.dataset.menuScrollSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer)}},100)})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='shared-ui'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot');
    const desktop=[...document.querySelectorAll('.nav-inner [data-view]')],mobile=[...document.querySelectorAll('.mobile-dock [data-mobile-view]')];
    const expect='home,my-team,season,rosters,stats,prep,social,admin';
    if(desktop.map(b=>b.dataset.view).join(',')!==expect||mobile.map(b=>b.dataset.mobileView).join(',')!=='my-team,season,rosters,stats,prep')throw Error('Primary navigation order changed');
    const active=innerWidth<=780?mobile:desktop;
    if(stage===0&&root.dataset.view==='rosters'&&root.querySelector('.teams-route-tabs')){
     if(!desktop.at(-1).hidden||mobile.some(b=>b.dataset.mobileView==='admin'))throw Error('Ordinary member sees League Admin destination');
     if(active.find(b=>b.hasAttribute('aria-current'))?.textContent.trim()!=='Teams')throw Error('Teams selection not reflected in primary nav');
     const tabs=[...root.querySelectorAll('.teams-route-tabs button')];
     if(tabs.map(b=>b.textContent).join(',')!=='Rosters,Free Agency,Transactions')throw Error('Incomplete Teams routes');
     const h=tabs.map(b=>Math.round(b.getBoundingClientRect().height));if(new Set(h).size!==1||h[0]<43)throw Error('Inconsistent Teams tab geometry');
     if(document.documentElement.scrollWidth>innerWidth+2)throw Error('Roster page overflows viewport');
     const menu=document.getElementById('mobileMore');if(!menu.getBoundingClientRect().height)throw Error('Workspace menu inaccessible');
     menu.click();stage++;
    }else if(stage===1&&document.getElementById('mobileWorkspaceMenu').open){
     const menu=document.getElementById('mobileWorkspaceMenu'),text=menu.textContent;
     if(!text.includes('Account')||!text.includes('League overview')||text.includes('Admin Hub')||text.includes('League Admin'))throw Error('Menu missing public actions or exposes privileged tools');
     const account=[...menu.querySelectorAll('.mobile-menu-item')].find(b=>b.querySelector('strong')?.textContent==='Account');account.click();stage++;
    }else if(stage===2&&root.dataset.view==='settings'&&!root.querySelector('.account-sprite-switch')&&root.querySelector('[data-account-tab="preferences"]')){
     root.querySelector('[data-account-tab="preferences"]').click();
    }else if(stage===2&&root.dataset.view==='settings'&&root.querySelector('.account-sprite-switch')){
     const buttons=[...root.querySelectorAll('.small-button')].filter(b=>b.getBoundingClientRect().height>0);
     if(buttons.some(b=>b.getBoundingClientRect().height<43))throw Error('Account action too small');
     if(document.documentElement.scrollWidth>innerWidth+2)throw Error('Account overflows viewport');
     active.find(b=>(b.dataset.view||b.dataset.mobileView)==='stats').click();stage++;
    }else if(stage===3&&root.dataset.view==='stats'&&root.querySelector('.analytics-leader-grid')){
     if(root.querySelector('.analytics-route-tabs'))throw Error('Retired nested analytics navigation remains');
     if(document.documentElement.scrollWidth>innerWidth+2)throw Error('Stats overflows viewport');
     document.body.dataset.sharedUiSmoke='passed';clearInterval(timer);
    }
   }catch(e){document.body.dataset.sharedUiSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer)}},100)})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='consistency'){
   const html=await response.text();
   const script=`<script>
   (()=>{const timer=setInterval(()=>{try{
     const root=document.querySelector('#viewRoot'),metrics=[...root.querySelectorAll('.analytics-leader-grid .dv-leaderboard')],prep=root.querySelector('.prep-sheet-actions');
     if(metrics.length!==6&&!prep?.querySelector('button'))return;
     const tokens=getComputedStyle(document.documentElement),radius=parseFloat(tokens.getPropertyValue('--ui-card-radius'))*parseFloat(tokens.fontSize);
     const buttons=[...root.querySelectorAll('.section-tab,.prep-primary-tabs button')].filter(b=>b.getBoundingClientRect().height>0);
     const min=innerWidth<=780?44:38;
     if(!buttons.length||buttons.some(b=>b.getBoundingClientRect().height<min-1))throw Error('Inconsistent tab height');
     if(metrics.length===6){const radii=metrics.map(m=>getComputedStyle(m).borderTopLeftRadius);if(new Set(radii).size!==1)throw Error('Leader card corner radius diverges');const sizes=metrics.flatMap(m=>m.querySelector('.dv-value')?[getComputedStyle(m.querySelector('.dv-value')).fontSize]:[]);if(new Set(sizes).size>1)throw Error('Leader metric type sizes diverge');}
     if(root.getBoundingClientRect().right>document.documentElement.clientWidth+1)throw Error('Workspace exceeds viewport');
     document.body.dataset.uiConsistencySmoke='passed';clearInterval(timer);
   }catch(e){document.body.dataset.uiConsistencySmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='report'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;
     const find=(root,label)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
     const timer=setInterval(()=>{try{
       const dialog=document.querySelector('dialog.stat-analysis-drawer[open]');
       if(stage===0){const b=document.querySelector('.stat-hub-lower .stat-text-action');if(b){b.click();stage++;}}
       else if(stage===1&&dialog?.querySelector('.analytics-match-mon-metrics')){const b=find(dialog,'HP flow');if(b){b.click();stage++;}}
       else if(stage===2&&dialog){const b=find(dialog,'By verified source');if(b){b.click();find(dialog,'Recovery')?.click();stage++;}}
       else if(stage===3&&dialog&&dialog.textContent.includes('Unassigned sources')){const b=dialog.querySelector('.analytics-match-sprite');if(b){b.click();stage++;}}
       else if(stage===4&&dialog?.querySelector('.analytics-contribution-lanes')){document.body.dataset.analyticsSmoke='passed';clearInterval(timer);}
     }catch(e){document.body.dataset.analyticsSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);
   })();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='layout'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const editor=document.querySelector('.analytics-layout-editor'),grid=document.querySelector('.analytics-worksheet');
    if(stage===0&&editor&&grid?.querySelector('[data-widget="utility"]')){
      editor.open=true;
      editor.querySelector('[aria-label="Show Utility moves"]').click();
      if(grid.querySelector('[data-widget="utility"]'))throw Error('Hidden utility section still rendered');
      const before=[...grid.children].findIndex(x=>x.dataset.widget==='speed');
      editor.querySelector('[aria-label="Move Speed Workbench up"]').click();
      if(grid.children[before-1]?.dataset.widget!=='speed')throw Error('Section order not updated');
      if(!grid.querySelector('[data-widget="overview"]')||!grid.querySelector('[data-widget="notebook"]'))throw Error('Required section lost');
      editor.querySelector('[aria-label="Show Utility moves"]').click();
      if(!grid.querySelector('[data-widget="utility"]'))throw Error('Section failed to restore');
      document.body.dataset.analyticsLayoutSmoke='passed';clearInterval(timer);stage++;
    }
   }catch(e){document.body.dataset.analyticsLayoutSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='worksheet'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const find=(root,label)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
    const menu=label=>{const root=document.querySelector('.prep-sheet');root.querySelector('.prep-sheet-header-actions button').click();const d=document.querySelector('.prep-sheet-drawer[open]');const b=find(d,label);if(!b)throw Error('Missing '+label);b.click();};
    const change=week=>{menu('Change matchup');const fixture=document.querySelector('.prep-sheet-drawer[open] select[aria-label="Fixture"]');if(!fixture)throw Error('Fixture chooser unavailable');fixture.value=week;fixture.dispatchEvent(new Event('change'));};
    const note=()=>menu('Private notes');
    const timer=setInterval(()=>{try{
     const body=document.querySelector('.prep-sheet'),area=document.querySelector('.analytics-worksheet-save');
     if(!body||body.hidden)return;
     const visible=body.querySelector('.prep-sheet-table'),dialog=document.querySelector('.prep-sheet-drawer[open]');
     if(!visible){if(!dialog){const speed=find(body,'Speed');if(speed&&speed.getAttribute('aria-pressed')!=='true')speed.click();const combined=find(body,'Combined');if(combined&&combined.getAttribute('aria-pressed')!=='true')combined.click();const display=body.querySelector('[aria-label="Speed display"]');if(display&&display.value!=='numbers'){display.value='numbers';display.dispatchEvent(new Event('change'));}}return;}
     const save=area&&find(area,'Save private worksheet'),notes=area?.querySelector('textarea'),reload=area&&find(area,'Reload saved worksheet');
     const fixtureTitle=area?.querySelector('h4')?.textContent||'';
     if(stage===0){stage++;change('1');}
     else if(stage===1&&body.querySelector('.prep-sheet-header h2')?.textContent.startsWith('Week 1')){const b=[...body.querySelectorAll('.prep-sheet-actions button')].find(x=>x.textContent==='Pick six');if(!b)throw Error('Six picker unavailable');b.click();const d=document.querySelector('.prep-sheet-drawer[open]'),pick=d.querySelector('[aria-label^="Select "]');if(!pick)throw Error('Roster selection unavailable');pick.click();d.close();stage++;note();}
     else if(stage===2&&dialog&&save&&!save.disabled&&fixtureTitle.includes(' · 1')){notes.value='Synthetic private worksheet note';notes.dispatchEvent(new Event('input'));save.click();stage++;}
     else if(stage===3&&dialog&&area?.textContent.includes('Saved to your account')){dialog.close();stage++;change('2');}
     else if(stage===4&&body.querySelector('.prep-sheet-header h2')?.textContent.startsWith('Week 2')){if(body.querySelectorAll('.prep-sheet-merged tr[data-side="you"]').length<2)throw Error('Selection leaked to another fixture');stage++;note();}
     else if(stage===5&&dialog&&save&&!save.disabled&&fixtureTitle.includes(' · 2')){if(notes.value)throw Error('Notes leaked to another fixture');dialog.close();stage++;change('1');}
     else if(stage===6&&body.querySelector('.prep-sheet-header h2')?.textContent.startsWith('Week 1')){if(body.querySelectorAll('.prep-sheet-merged tr[data-side="you"]').length!==1)throw Error('Saved selection not restored');stage++;note();}
     else if(stage===7&&dialog&&save&&!save.disabled&&fixtureTitle.includes(' · 1')){if(notes.value!=='Synthetic private worksheet note')throw Error('Saved note not restored');reload.click();stage++;}
     else if(stage===8&&body.querySelector('.prep-sheet-header h2')?.textContent.startsWith('Week 1')&&!dialog){stage++;note();}
     else if(stage===9&&dialog&&save&&!save.disabled&&area?.textContent.includes('Saved worksheet loaded')){if(notes.value!=='Synthetic private worksheet note'||body.querySelectorAll('.prep-sheet-merged tr[data-side="you"]').length!==1)throw Error('Server reload did not restore worksheet');dialog.close();document.body.dataset.analyticsWorksheetSmoke='passed';clearInterval(timer);}
    }catch(e){document.body.dataset.analyticsWorksheetSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='directory'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;let name='';const timer=setInterval(()=>{try{
     const root=document.querySelector('#viewRoot');
     if(stage===0){const tab=root?.querySelector('[data-section="leaderboards"]');if(tab){tab.click();stage++;}}
     else if(stage===1){const panel=[...root.querySelectorAll('.stat-reveal')].find(x=>x.querySelector('summary')?.textContent.startsWith('Other Pokémon'));if(panel)panel.open=true;const grid=root?.querySelector('.analytics-pokemon-directory');if(grid){
       const cards=[...grid.querySelectorAll('button.analytics-directory-card')],entry=cards.find(b=>b.textContent.includes('No recorded performance'));
       if(!entry)throw Error('Unplayed roster entry missing');name=entry.querySelector('div strong').textContent;entry.click();stage++;
     }}
     else if(stage===2){const dialog=document.querySelector('dialog.stat-analysis-drawer[open]');if(dialog&&dialog.textContent.includes(name)&&dialog.querySelector('.analytics-profile-base-stats')){
       if(dialog.querySelector('.stat-mon-hero-record'))throw Error('Unplayed Pokémon presented as a recorded result');
       document.body.dataset.analyticsDirectorySmoke='passed';clearInterval(timer);
     }}
   }catch(e){document.body.dataset.analyticsDirectorySmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='health'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
    const root=document.querySelector('#viewRoot');
    if(stage===0){const b=root?.querySelector('[data-section="records"]');if(b){b.click();stage++;}}
    else if(stage===1){const b=root?.querySelector('[data-stat-board="hp-flow"]');if(b){b.click();stage++;}}
    else if(stage===2){const overview=root?.querySelector('.health-overview');if(!overview)return;for(const key of ['damage','recovery'])if(!overview.querySelector('[data-health-overview="'+key+'"]'))throw Error('Missing health column '+key);for(const key of ['damage-dealt','damage-received','hp-recovered','healing-provided','damage-effects','recovery-effects'])if(!overview.querySelector('[data-health-ranking="'+key+'"]'))throw Error('Missing health ranking '+key);if(root.querySelector('.health-flow-tabs'))throw Error('Default overview is not filter-free');const row=overview.querySelector('.health-overview-leader')||overview.querySelector('.health-overview-category');if(!row)throw Error('No recorded health row');row.click();stage++;}
    else if(stage===3){const dialog=document.querySelector('dialog.stat-analysis-drawer[open]');if(!dialog)return;if(!dialog.querySelector('[aria-label="Filter Pokémon health breakdown"]'))throw Error('Health row drilldown missing');dialog.close();const explorer=root.querySelector('[data-health-explorer]');if(!explorer)throw Error('Health records missing');explorer.open=true;stage++;}
    else if(stage===4){const recovery=root.querySelector('[data-health-direction="healing"]');if(!recovery)return;recovery.click();if(recovery.getAttribute('aria-pressed')!=='true')throw Error('Recovery not selected');const redistribution=root.querySelector('[data-health-direction="redistribution"]');redistribution.click();if(redistribution.getAttribute('aria-pressed')!=='true')throw Error('Redistribution not selected');if(!root.querySelector('[aria-label="Filter Pokémon health breakdown"]'))throw Error('Health records missing search');document.body.dataset.analyticsHealthSmoke='passed';clearInterval(timer);}
   }catch(e){document.body.dataset.analyticsHealthSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  if(url.pathname==='/lamina-workspace.html'&&url.searchParams.get('smoke')==='prep-tabs'){
   const html=await response.text();
   const script=`<script>
   (()=>{let stage=0;const timer=setInterval(()=>{try{
     const root=document.querySelector('#viewRoot'),tabs=root?.querySelector('.analytics-prep-sections'),grid=root?.querySelector('.analytics-worksheet');
     const open=id=>tabs.querySelector('[data-section="'+id+'"]').click();
     const visible=id=>grid.querySelector('[data-widget="'+id+'"]:not([hidden])');
     if(stage===0&&tabs&&visible('overview')){if(grid.querySelectorAll(':scope > [data-widget]:not([hidden])').length!==1)throw Error('Multiple prep sections visible');const scout=visible('overview').querySelector('button[aria-label^="Scout "]');if(!scout)throw Error('Direct opponent scouting missing');scout.click();const dialog=document.querySelector('dialog.analytics-quick-scout[open]');if(!dialog||dialog.querySelectorAll('.analytics-scout-metric').length!==3||!dialog.textContent.includes('Moves used this season')||!dialog.textContent.includes('Items revealed'))throw Error('Scouting dossier incomplete');dialog.close();open('speed');stage++;}
     else if(stage===1&&visible('speed')){const panel=visible('speed'),m=panel.querySelector('.analytics-speed-matrix'),opt=panel.querySelector('[aria-label="Use standard Gen 9 Speed sandbox"]');if(m){if(!opt||opt.checked||m.querySelector('[data-outcome="you"],[data-outcome="opp"],[data-outcome="tie"]'))throw Error('Unverified speed scenario enabled by default');opt.click();const active=panel.querySelector('.analytics-speed-matrix');if(active.querySelectorAll('thead th').length!==9)throw Error('Opponent roster not fully displayed');if(!active.querySelector('[data-outcome="you"],[data-outcome="opp"],[data-outcome="tie"]'))throw Error('Speed outcomes missing after opt-in');opt.click();if(panel.querySelector('[data-outcome="you"],[data-outcome="opp"],[data-outcome="tie"]'))throw Error('Speed outcomes remain after opt-out');open('utility');stage++;}}
     else if(stage===2&&visible('utility')?.querySelector('.analytics-utility-tabs button')){const u=visible('utility'),tabs=[...u.querySelectorAll('.analytics-utility-tabs button')];if(tabs.length<2)throw Error('Utility categories missing');if(!u.querySelector('[data-evidence="possible"]')){const i=tabs.findIndex(b=>b.getAttribute('aria-pressed')==='true');tabs[(i+1)%tabs.length].click();}else{open('coverage');stage++;}}
     else if(stage===3&&visible('coverage')?.querySelector('.analytics-coverage-type:not(:disabled)')){visible('coverage').querySelector('.analytics-coverage-type:not(:disabled)').click();if(!visible('coverage').querySelector('.analytics-coverage-move'))throw Error('Type move drilldown missing');open('scouting');stage++;}
     else if(stage===4&&visible('scouting')?.querySelector('.analytics-scouting-set')){if(grid.querySelectorAll(':scope > [data-widget]:not([hidden])').length!==1)throw Error('Multiple prep sections visible');document.body.dataset.analyticsPrepTabsSmoke='passed';clearInterval(timer);}
   }catch(e){document.body.dataset.analyticsPrepTabsSmoke='error';document.body.dataset.analyticsError=e.message;clearInterval(timer);}},100);})();
   </script>`;
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(html.replace('</body>',script+'</body>'));return;
  }
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const host='http://127.0.0.1:'+server.address().port;
const chrome=process.env.CHROME_BIN||'google-chrome';
async function run(view,size,markers,smoke=''){
 activeSmoke=smoke;benchPreferenceReads=0;
 const output=await browserDOM({chrome,size,markers,url:host+'/lamina-workspace.html?view='+view+(smoke?'&smoke='+smoke:'')});
 if(smoke.startsWith('sprite-bench-')&&!benchPreferenceReads)throw Error('Benchmark preference fixture was not read');
 for(const marker of markers)if(!output.includes(marker))throw Error(view+' '+size+' missing '+marker+'\n'+output.match(/<div id="viewRoot"[\s\S]{0,2000}/)?.[0]);
 if(view==='prep'&&/Assess all threats|High threat|Matchup pressure/.test(output))throw Error('Retired threat UI rendered');
 if(smoke.startsWith('sprite-bench-'))console.log('Synthetic sprite benchmark',output.match(/data-sprite-bench="([^"]*)"/)?.[1]?.replaceAll('&quot;','"'));
 console.log('Analytics browser preview passed',view,size);
}
try{
 for(const size of ['360,800','390,844'])await run('rosters',size,['data-menu-scroll-smoke="passed"'],'menu-scroll');
 for(const size of ['1440,900','390,844'])await run('rosters',size,['data-shared-ui-smoke="passed"'],'shared-ui');
 for(const view of ['rosters','free-agency','stats'])for(const mode of ['off','on'])await run(view,'1440,900',['data-sprite-bench-smoke="passed"'],'sprite-bench-'+mode);
 for(const size of ['1440,900','390,844'])await run('stats',size,['data-design-live-smoke="passed"'],'design-live');
 for(const size of ['1440,900','390,844'])await run('settings',size,['data-animated-sprite-smoke="passed"'],'animated-sprites');
 for(const size of ['1440,900','360,800','390,844','430,932'])await run('stats',size,['data-design-v1-smoke="passed"'],'design-v1');
 for(const size of ['1440,900','390,844'])for(const view of ['stats','prep'])await run(view,size,['data-ui-consistency-smoke="passed"'],'consistency');
 for(const size of ['1440,900','390,844'])await run('stats',size,['DEVELOPMENT PREVIEW','data-view="stats"','Teams','Azure Owls','analytics-leader-grid','Season leaders','Golden Fist','Damage leader','Assist leader','Completed pivots','Hazards set','Ally healing','Full leaderboard']);
 for(const size of ['1440,900','390,844'])await run('stats',size,['data-analytics-smoke="passed"','analytics-contribution-lanes'],'report');
 for(const size of ['1440,900','360,800','390,844','430,932'])await run('prep',size,['data-prep-replacement-smoke="passed"'],'prep-coach');
 // Retired legacy tab-layout workflow replaced by coach worksheet smoke.
 for(const size of ['1440,900','390,844'])await run('stats',size,['data-analytics-directory-smoke="passed"'],'directory');
 for(const size of ['1440,900','390,844'])await run('stats',size,['data-analytics-health-smoke="passed"'],'health');
 // Retired legacy tabs are no longer accessible.
 for(const size of ['1440,900','360,800','390,844','430,932'])await run('prep',size,['data-prep-replacement-smoke="passed"'],'prep-replacement');
 for(const size of ['1440,900','390,844']){worksheetFixture.reset();await run('prep',size,['data-analytics-worksheet-smoke="passed"'],'worksheet');}
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));worksheetFixture.close();}

