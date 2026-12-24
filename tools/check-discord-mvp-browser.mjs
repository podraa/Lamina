import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {browserDOM} from './analytics-browser-runner.mjs';
const workspace=await readFile('public/js/pages/lamina-workspace.js','utf8');
const start=workspace.indexOf('function renderDiscordMvp(root,'),end=workspace.indexOf('async function initialise()',start);
assert.ok(start>=0&&end>start,'Discord panel missing');
const managementStart=workspace.indexOf('function renderMvpManagement('),managementEnd=workspace.indexOf('function renderMvpOverview(',managementStart);
assert.ok(managementStart>=0&&managementEnd>managementStart,'MVP management missing');
const markup='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/discord.css"><link rel="stylesheet" href="/polish.css"><style>*{box-sizing:border-box}body{margin:12px;font:14px/1.5 sans-serif;--line:#d3d8dc;--ink:#1e2930;--surface-2:#eef0f2;--surface:#fff;--amber:#855900;--green:#176f52;--focus:#246b86}main{max-width:740px;margin:auto;min-width:0}.panel{padding:16px;border:1px solid var(--line);border-radius:10px;min-width:0}button,input,select{font:inherit}button:disabled{opacity:.5}</style></head><body><main></main><script src="/panel.js"></script><script src="/fixture.js"></script></body></html>';
const scripts=String.raw`
const league='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',guild='600000000000000001',channel='600000000000000002',thread='600000000000000003',duplicate='600000000000000004',agree='600000000000000005',extras=['600000000000000006','600000000000000007','600000000000000008','600000000000000009','600000000000000016'];
const s={leagueId:league,leagueName:'Test league',renderId:1,view:'site-admin',subview:'discord-bot'};
const currentScope=()=>league,canSiteAdmin=()=>s.view==='site-admin',canLeagueAdmin=()=>true,mvpWeek=x=>x;
const el=(t,c,txt)=>{const node=document.createElement(t);if(c)node.className=c;if(txt!==undefined)node.textContent=txt;return node};
const btn=(txt,fn,c)=>{const node=el('button',c,txt);node.addEventListener('click',fn);return node};
const card=(name,desc)=>{const panel=el('section','panel');panel.append(el('h2','',name),el('p','',desc));return {panel}};
const smallLine=(a,b)=>el('div','',a+': '+b),readMvpJson=r=>r.json();
const check=(v,m)=>{if(!v)throw Error(m)},wait=async(fn)=>{for(let i=0;i<240;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Discord UI timeout');};
const b=t=>[...document.querySelectorAll('button')].find(x=>x.textContent===t&&!x.closest('[hidden]')),aria=t=>document.querySelector('[aria-label="'+t+'"]'),allAria=t=>[...document.querySelectorAll('[aria-label="'+t+'"]')];
const nav=k=>document.querySelector('[data-review="'+k+'"]');
let connected=false,payloads=[],batches=[],saved=new Set();
const state={},uiState=()=>state,renderMvp=()=>{},renderPrivateMvp=()=>{},renderMvpOverview=()=>{},childrenEmpty=()=>{};
window.confirm=()=>true;
const slots=()=>[{label:'Coach A',franchise:'A',eligible:true,ballotPresent:saved.has('A')},{label:'Coach B',franchise:'B',eligible:true,ballotPresent:saved.has('B')}];
const match=()=>({seasonId:'season',week:'Week 1',home:'A',away:'B',candidates:['Greninja','Corviknight','Zapdos'],coachSlots:slots()});
const secondMatch=()=>({seasonId:'season',week:'Week 2',home:'E',away:'F',candidates:['Greninja','Corviknight','Zapdos'],coachSlots:[{label:'Coach E',franchise:'E',eligible:true,ballotPresent:false},{label:'Coach F',franchise:'F',eligible:true,ballotPresent:false}]});
const partialMatch=()=>({seasonId:'season',week:'Week 3',home:'G',away:'H',candidates:['Greninja','Corviknight','Zapdos'],coachSlots:[{label:'Coach G',franchise:'G',eligible:true,ballotPresent:false},{label:'Coach H',franchise:'H',eligible:true,ballotPresent:false}]});
const row=id=>{
 const first=[thread,duplicate].includes(id),second=id===agree,third=id===extras[0],partial=id===extras[4];
 const v=first?{author:'Coach A',authorId:'600000000000000010',source:'message',messageId:'600000000000000011',picks:['Gren','Corv','Zapdos']}:second?{author:'Coach B',authorId:'600000000000000012',source:'agreement',agreement:true,messageId:'600000000000000013',picks:['Gren','Corv','Zapdos']}:third?{author:'Coach E',authorId:'600000000000000014',source:'message',messageId:'600000000000000015',picks:['Gren','Corv','Zapdos']}:partial?{author:'Coach G',authorId:'600000000000000017',source:'message',messageId:'600000000000000018',picks:['Gren','Corv','Unknown']}:null;
 if(v)v.proposal={franchise:first?'A':second?'B':partial?'G':'E',picks:['Greninja','Corviknight',partial?'':'Zapdos'],complete:!partial};
 if(!v)return {threadId:id,scope:id===extras[3]?'unverified':'excluded'};
 const replayId=partial?'gen9natdex-777':third?'gen9natdex-888':'gen9natdex-123';
 return {threadId:id,scope:'matched',evidence:{thread:{id,title:first?'Match thread '+id:second?'Agreement thread':'Older result'},visibleMessages:2,contentAvailable:true,replayIds:v?[replayId]:[],votes:v?[v]:[]},replays:v?[{id:replayId,status:'recorded'}]:[],fixture:v?{match:partial?partialMatch():third?secondMatch():match()}:{reason:'A unique replay link is required.'}};
};
window.fetch=async(url,opts={})=>{
 const p=opts.body?JSON.parse(opts.body):null;
 if(url.includes('/admin/discord-mvp/')){
  if(!p)return Response.json({leagueId:league,tokenConfigured:true,canConfigure:s.view==='site-admin',connection:connected?{guildId:guild,channelId:channel}:null});
  if(p.action==='connect'){check(s.view==='site-admin'&&p.guildId===guild&&p.channelId===channel&&p.confirm,'connection payload');connected=true;return Response.json({leagueId:league,connection:{guildId:guild,channelId:channel},proof:{bot:'Lamina',channel:'results',activeThreads:6,archivedThreads:1,content:'readable'},saved:true});}
  if(p.action==='threads')return Response.json({leagueId:league,threads:(p.before?[agree]:[thread,duplicate,...extras]).map(id=>({id,title:extras.slice(1,4).includes(id)?'UNUPLOADED THREAD '+id:'Match thread '+id,archived:!!p.before})),next:p.before?null:'2026-12-18T00:00:00.000Z'});
  if(p.action==='inspect-batch'){check(p.threadIds.length<=5,'batch size');batches.push(p.threadIds);return Response.json({leagueId:league,rows:p.threadIds.map(row),readOnly:true});}
  if(p.action==='inspect')return Response.json({leagueId:league,...row(p.threadId)});
  if(p.action==='coverage')return Response.json({leagueId:league,coverage:{seasonId:'season',unverifiedCompleted:0,rows:[{...partialMatch(),replayId:'gen9natdex-777',coaches:partialMatch().coachSlots,adminPresent:false,votingOpen:true},{...match(),replayId:'gen9natdex-123',coaches:slots(),adminPresent:true,votingOpen:true},{...secondMatch(),replayId:'gen9natdex-888',coaches:secondMatch().coachSlots,adminPresent:false,votingOpen:true},{seasonId:'season',week:'Week 2',home:'C',away:'D',replayId:'gen9natdex-999',coaches:[{label:'Coach C',franchise:'C',eligible:true,ballotPresent:false},{label:'Coach D',franchise:'D',eligible:true,ballotPresent:false}],adminPresent:false,votingOpen:true}]}});
 }
 if(url==='/api/pilot/mvp/'+league){
  payloads.push(p);
  check(p.operation==='discord-coach-ballot'&&['A','B'].includes(p.franchise)&&p.picks.join('|')==='Greninja|Corviknight|Zapdos'&&p.confirm===true&&!('replace'in p)&&!saved.has(p.franchise),'reviewed no-replace payload');
  saved.add(p.franchise);return Response.json({saved:true});
 }
 throw Error('Unexpected request');
};
(async()=>{
 const root=document.querySelector('main');renderDiscordMvp(root);
 await wait(()=>b('Connect')&&!b('Connect').disabled);
 const g=aria('Discord server ID'),ch=aria('Results channel ID');const gr=g.getBoundingClientRect(),cr=ch.getBoundingClientRect();
 check(cr.top>gr.bottom&&Math.abs(cr.left-gr.left)<1&&Math.abs(cr.width-gr.width)<1,'input labels in separate rows');
 check(document.documentElement.scrollWidth<=innerWidth+2,'connection has horizontal overflow');
 g.value=guild;ch.value=channel;b('Connect').click();await wait(()=>connected&&!b('Scan MVP votes').disabled);
 b('Scan MVP votes').click();await wait(()=>b('Submit verified ballots')&&!b('Scan MVP votes').disabled);
 check(batches.length===3&&batches.map(a=>a.length).join(',')==='5,2,1','bounded batches and archive paging');
 check(nav('threads').textContent==='Linked threads (5)'&&document.querySelector('.discord-mvp-threads .discord-mvp-originals').querySelectorAll('button').length===5&&!document.body.textContent.includes('UNUPLOADED THREAD')&&document.body.textContent.includes('2 unrelated threads excluded'),'only matching uploaded replay threads appear; unknown scope kept out of review');
 check(document.querySelector('.discord-mvp-scan-summary').hidden&&!document.querySelector('.discord-mvp-other').open&&document.querySelectorAll('.discord-mvp-ready .discord-mvp-candidate:not([hidden])').length===3&&aria('3 points for Coach G').closest('[hidden]'),'default scan only shows complete autofilled ballots');
 check(payloads.length===0&&document.body.textContent.includes('gen9natdex-999')&&document.body.textContent.includes('Coach C'),'coverage includes replay with no Discord thread; scan writes nothing');
 check(document.body.textContent.includes('Vote found · ballot prepared for verification')&&document.body.textContent.includes('No linked Discord thread found'),'distinguishes pending Discord evidence from missing thread');
 const followup=[...document.querySelectorAll('.discord-mvp-followup-row')];check(followup.some(x=>x.textContent.includes('Coach F')&&x.dataset.status==='missing')&&followup.some(x=>x.textContent.includes('Coach E')&&x.dataset.status==='found'),'only the coach without votes is marked missing');
 nav('missing').click();check(!document.querySelector('.discord-mvp-report').closest('[hidden]')&&document.querySelector('.discord-mvp-report-list').getBoundingClientRect().height>0,'follow-up report is visible');
 const filter=aria('Missing vote filter');filter.value='missing';filter.dispatchEvent(new Event('change'));check(document.querySelector('.discord-mvp-report-list').textContent.includes('Coach F')&&!document.querySelector('.discord-mvp-report-list').textContent.includes('Coach C'),'follow-up filter');filter.value='all';filter.dispatchEvent(new Event('change'));
 nav('ready').click();
 const a=allAria('Select ballot from Coach A'),bb=aria('Select ballot from Coach B');
 check(a.length===1&&bb&&b('Submit verified ballots').disabled&&document.body.textContent.includes('duplicate thread vote consolidated'),'nothing selected by default');
 check(allAria('Confirm coach for Coach A')[0].value==='A'&&allAria('3 points for Coach A')[0].value==='Greninja'&&allAria('2 points for Coach A')[0].value==='Corviknight','coach and Pokémon prefilled');
 const aCard=a[0].closest('.discord-mvp-candidate'),firstPick=aria('3 points for Coach A');
 firstPick.value='';firstPick.dispatchEvent(new Event('change'));check(a[0].disabled&&aCard.querySelector('.primary-action').disabled,'incomplete ballot is blocked');
 [...aCard.querySelectorAll('button')].find(x=>x.textContent==='Fill ballot').click();check(firstPick.value==='Greninja'&&!a[0].disabled&&!a[0].checked&&aCard.textContent.includes('Ballot filled')&&payloads.length===0,'fill restores suggestion without writing or verifying');
 a[0].click();check(a[0].checked,'verified coach selected');
 bb.click();check(bb.checked&&!b('Submit verified ballots').disabled,'valid selection enables bulk record');
 b('Submit verified ballots').click();await wait(()=>payloads.length===2&&!b('Scan MVP votes').disabled);
 check(saved.has('A')&&saved.has('B')&&b('Submit verified ballots').disabled&&a.every(x=>x.disabled)&&bb.disabled&&aCard.hidden&&bb.closest('.discord-mvp-candidate').hidden,'already saved selectors disabled');
 check(!document.querySelector('.discord-mvp-report-list').textContent.includes('gen9natdex-123')&&document.querySelector('.discord-mvp-report-list').textContent.includes('gen9natdex-999'),'coverage refresh removes completed ballots, preserves missing replay');
 check(document.documentElement.scrollWidth<=innerWidth+2,'bulk review has horizontal overflow');
 document.querySelector('.discord-mvp-other').open=true;nav('threads').click();const original=document.querySelector('.discord-mvp-threads .discord-mvp-originals');original.open=true;[...original.querySelectorAll('button')].find(x=>x.textContent.includes(thread)).click();
 await wait(()=>b('Record reviewed ballot')&&!b('Scan MVP votes').disabled);
 check(b('Record reviewed ballot').disabled&&aria('Confirm coach for Coach A').options[1].disabled,'individual inspection also protects saved ballots');
 // Same connected league can be reviewed in League Admin without exposing setup.
 root.replaceChildren();s.view='admin';s.subview='admin-mvp';s.renderId++;renderMvpManagement(root,{matches:[]});
 check(b('Scan MVP votes')&&b('Scan MVP votes').closest('.mvp-discord-quick-action'),'scan from main MVP screen');
 b('Scan MVP votes').click();
 await wait(()=>batches.length===6&&document.querySelector('.discord-mvp-report-list')&&b('Scan MVP votes')&&!b('Scan MVP votes').disabled);
 check(payloads.length===2&&document.body.textContent.includes('No MVP vote found from this coach'),'one-click scan does not submit any ballot');
 check(!b('Connect')&&!aria('Discord server ID')&&!aria('Results channel ID'),'league admins cannot configure the connection');
 const batchCount=batches.length;b('Ballots').click();b('Discord review').click();check(batches.length===batchCount&&aria('3 points for Coach E').value==='Greninja','switching admin tabs retains scan and ballot suggestions');
 b('Missing recorded votes').click();await wait(()=>document.querySelector('.discord-mvp-report-list')&&!b('Scan MVP votes').disabled);
 check(document.querySelector('.discord-mvp-report-list').textContent.includes('gen9natdex-999')&&payloads.length===2,'league-admin recorded coverage independently available');
 check(document.documentElement.scrollWidth<=innerWidth+2,'follow-up page has horizontal overflow');nav('ready').click();
 document.documentElement.dataset.discordMvpSmoke='passed';
})().catch(e=>document.documentElement.dataset.analyticsError=e.message);
`;
const html=await readFile('public/lamina-workspace.html','utf8');
const header=html.slice(html.indexOf('<header class="site-header"'),html.indexOf('</header>')+9);
const dock=html.slice(html.indexOf('<nav class="mobile-dock"'),html.indexOf('</nav>',html.indexOf('<nav class="mobile-dock"'))+6);
const cssPaths=[...html.matchAll(/<link rel="stylesheet" href="(\/css\/[^"?]+)(?:\?[^"]*)?">/g)].map(m=>m[1]);
const headerPage='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+cssPaths.map(path=>'<link rel="stylesheet" href="'+path+'">').join('')+'</head><body data-theme="trainer">'+header+dock+'<main class="content-wrap"><div id="userPreviewBanner" hidden></div><section id="test-root"></section></main><script src="/header-test.js"></script></body></html>';
const sourceBetween=(a,b)=>{const i=workspace.indexOf(a),j=workspace.indexOf(b,i);assert.ok(i>=0&&j>i,a);return workspace.slice(i,j);};
const headerTest=String.raw`
const $=id=>document.getElementById(id),s={view:'admin',userPreview:false,leagueId:'test-league',subview:'replays',data:{}};
let league=false,site=false,assigned=true;
const canLeagueAdmin=()=>league&&!s.userPreview,canSiteAdmin=()=>site&&!s.userPreview,actualLeagueAdmin=()=>league,actualSiteAdmin=()=>site,activeAssignment=()=>assigned,seasonText=()=> 'Season 16: Champions National Dex',syncPresenceControl=()=>{},pulsePresence=()=>{};
const check=(v,m)=>{if(!v)throw Error(m)},visible=node=>node.getBoundingClientRect().width>0&&node.getBoundingClientRect().height>0;
const el=(t,c,txt)=>{const n=document.createElement(t);if(c)n.className=c;if(txt!==undefined)n.textContent=txt;return n};
const btn=(t,fn,c)=>{const n=el('button',c,t);n.addEventListener('click',fn);return n;};
const card=(t,d)=>{const panel=el('section','panel');panel.append(el('h3','',t));if(d)panel.append(el('p','',d));return {panel}};
const append=(node,...kids)=>{node.append(...kids);return node},heading=t=>el('h2','',t),safeMsg=e=>e.message,childrenEmpty=()=>{},currentScope=()=>s.leagueId,readCache=new Map(),renderedViews=new Map(),state={},uiState=()=>state;
let refreshed=0,notes=[],calls=0;const note=t=>notes.push(t),refreshView=async()=>{refreshed++};
const setTheme=(value,sync)=>{s.theme=value;};const refreshSpiritHeader=()=>{};
window.fetch=async(url,opts)=>{calls++;const p=JSON.parse(opts.body);return Response.json(p.replay==='gen9-example-123'?{saved:true,home:'A',away:'B',week:'1'}:{saved:false,alreadyPresent:true,replayId:p.replay});};
`+sourceBetween('let victorAdminPreview=null;','const spiritUI=window.LaminaSpiritUI;')+sourceBetween('function updateAdminNav(){','function toggleUserPreview()')+sourceBetween('const primaryView=view','function installWorkspaceSearch()')+sourceBetween('function showDiscoveryEventPreview(event){','function renderDiscoveryEventAdmin(root)')+sourceBetween('function renderReplays(root,data){','function renderPrep(root,data)')+String.raw`
(async()=>{
 $('leagueSelect').replaceChildren(new Option('SBL','test-league'));updateAdminNav();renderShell();
 const admin=$('leagueAdminNav'),dockAdmin=document.querySelector('[data-mobile-view="admin"]'),mobile=innerWidth<=780;
 check(admin.hidden&&dockAdmin.hidden,'ordinary members do not have admin navigation');
 league=true;site=true;updateAdminNav();renderShell();
 check(!admin.hidden&&!dockAdmin.hidden&&admin.getAttribute('aria-current')==='page'&&dockAdmin.getAttribute('aria-current')==='page','admin navigation respects authorization and active state');
 check(mobile?visible(dockAdmin)&&!visible(admin):visible(admin)&&!visible(dockAdmin),'authorized direct navigation is visible on the right surface');
 check(document.documentElement.scrollWidth<=innerWidth+2,'header horizontal overflow');
 const brand=document.querySelector('.header-inner .brand').getBoundingClientRect(),nav=admin.getBoundingClientRect(),search=$('workspaceSearch').getBoundingClientRect();
 if(innerWidth>1210){check(Math.abs((brand.top+brand.bottom)-(nav.top+nav.bottom))<10&&Math.abs((search.top+search.bottom)-(nav.top+nav.bottom))<10,'wide header is one aligned row');}
 if(innerWidth>780&&innerWidth<=1210){check(nav.top>brand.bottom,'tablet navigation is intentionally stacked');}
 if(mobile){const buttons=[...document.querySelectorAll('.mobile-dock button:not([hidden])')];check(buttons.length===8&&buttons.every(b=>visible(b)&&b.getBoundingClientRect().width>=44)&&buttons.some(b=>b.dataset.mobileView==='home')&&buttons.some(b=>b.dataset.mobileView==='social'),'eight mobile destinations are accessible with usable touch targets');}
 victorAdminPreview={key:'truth',scope:currentScope()};document.body.dataset.victorAdminPreview='truth';s.theme='snowfall';
 s.userPreview=true;updateAdminNav();renderShell();check(admin.hidden&&dockAdmin.hidden,'preview hides privileged destinations');check(victorAdminPreview===null&&!document.body.dataset.victorAdminPreview,'user preview clears private Victor try-on');
 s.userPreview=false;updateAdminNav();renderShell();
 showDiscoveryEventPreview({title:'The Visitor',preview:{steps:[{title:'A visitor’s trace',location:'My Team → Discoveries',hint:'First clue'},{title:'The visitor’s message',location:'Season → History',hint:'Final clue',challenge:true}],reward:{name:'Visitor’s calling card',description:'A calling card',mark:'visitor'}}});
 const dialog=document.querySelector('.archive-event-preview');check(dialog.open&&dialog.textContent.includes('First clue'),'preview opens privately');
 const click=t=>[...dialog.querySelectorAll('button')].find(b=>b.textContent===t).click();
 click('Next clue');check(dialog.querySelector('input').disabled&&dialog.textContent.includes('Final clue'),'preview uses inert answer input');click('Preview reward');check(dialog.textContent.includes('Visitor’s calling card'),'reward preview');click('Done');check(calls===0,'event preview never calls a write endpoint');
 const root=$('test-root');renderReplays(root,{replays:[],importInfo:{writeAvailable:true,league:{leagueId:'test-league'},season:{id:'season'}}});
 const input=root.querySelector('textarea'),button=root.querySelector('button[type=submit]');input.value='gen9-example-123\ngen9-existing-456';
 button.click();for(let i=0;i<100&&button.disabled;i++)await new Promise(r=>setTimeout(r,20));
 check(calls===2&&refreshed===1&&input.value===''&&root.textContent.includes('1 saved · 1 already imported · 0 failed'),'successful and existing replay import refreshes automatically');
 document.documentElement.dataset.headerSmoke='passed';
})().catch(e=>document.documentElement.dataset.analyticsError=e.message);
`;
const server=createServer(async(req,res)=>{
 if(req.url==='/header'){res.writeHead(200,{'content-type':'text/html'});return res.end(headerPage);}
 if(req.url==='/header-test.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(headerTest);}
 if(cssPaths.includes(req.url)){res.writeHead(200,{'content-type':'text/css'});return res.end(await readFile('public'+req.url));}
 if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end(markup);}
 if(req.url==='/panel.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(workspace.slice(managementStart,managementEnd)+workspace.slice(start,end));}
 if(req.url==='/fixture.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(scripts);}
 if(req.url==='/polish.css'){res.writeHead(200,{'content-type':'text/css'});return res.end(await readFile('public/css/pages/lamina-collection-polish.css'));}
 if(req.url==='/discord.css'){res.writeHead(200,{'content-type':'text/css'});return res.end(await readFile('public/css/pages/lamina-discord-mvp.css'));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const size of ['390,844','1440,900'])await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,screenshotPath:'artifacts/broadcast-grid/collection-review/mvp-'+size.split(',')[0]+'.png',markers:['data-discord-mvp-smoke="passed"']});for(const size of ['320,740','390,844','1024,768','1440,900','1920,1080'])await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/header',size,screenshotPath:'artifacts/broadcast-grid/collection-review/header-'+size.split(',')[0]+'.png',markers:['data-header-smoke="passed"']});console.log('Header, event preview and automatic replay refresh verified');console.log('Discord connection, bulk scan, missing votes, duplicate protection, no-overwrite and league-admin UI passed on desktop and mobile');}finally{await new Promise(r=>server.close(r));}
