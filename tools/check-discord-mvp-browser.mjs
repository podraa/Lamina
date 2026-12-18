import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {browserDOM} from './analytics-browser-runner.mjs';
const workspace=await readFile('public/js/pages/lamina-workspace.js','utf8');
const start=workspace.indexOf('function renderDiscordMvp(root)'),end=workspace.indexOf('async function initialise()',start);
assert.ok(start>=0&&end>start,'Discord panel missing');
const markup='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/discord.css"><style>*{box-sizing:border-box}body{margin:12px;font:14px/1.5 sans-serif;--line:#d3d8dc;--ink:#1e2930;--surface-2:#eef0f2}main{max-width:740px;margin:auto;min-width:0}.panel{padding:16px;border:1px solid var(--line);border-radius:10px;min-width:0}button,input,select{font:inherit}button:disabled{opacity:.5}</style></head><body><main></main><script src="/panel.js"></script><script src="/fixture.js"></script></body></html>';
const scripts=String.raw`
const league='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',guild='600000000000000001',channel='600000000000000002',thread='600000000000000003';
const s={leagueId:league,leagueName:'Test league',renderId:1,view:'site-admin',subview:'mvp-setup'};
const currentScope=()=>league,canSiteAdmin=()=>true,mvpWeek=x=>x;
const el=(t,c,txt)=>{const node=document.createElement(t);if(c)node.className=c;if(txt!==undefined)node.textContent=txt;return node};
const btn=(txt,fn,c)=>{const node=el('button',c,txt);node.addEventListener('click',fn);return node};
const card=(name,desc)=>{const panel=el('section','panel');panel.append(el('h2','',name),el('p','',desc));return {panel}};
const smallLine=(a,b)=>el('div','',a+': '+b),readMvpJson=r=>r.json();
const check=(v,m)=>{if(!v)throw Error(m)},wait=async(fn)=>{for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Discord UI timeout');};
const b=t=>[...document.querySelectorAll('button')].find(x=>x.textContent===t),aria=t=>document.querySelector('[aria-label="'+t+'"]');
let connected=false,saved=false,payloads=[];
window.confirm=()=>true;
window.fetch=async(url,opts={})=>{
 const p=opts.body?JSON.parse(opts.body):null;
 if(url.includes('/admin/discord-mvp/')){
  if(!p)return Response.json({leagueId:league,tokenConfigured:true,connection:null});
  if(p.action==='connect'){check(p.guildId===guild&&p.channelId===channel&&p.confirm,'connection payload');connected=true;return Response.json({leagueId:league,connection:{guildId:guild,channelId:channel},proof:{bot:'Lamina',channel:'results',activeThreads:1,archivedThreads:0,content:'readable'},saved:true});}
  if(p.action==='threads')return Response.json({leagueId:league,threads:[{id:thread,title:'Match thread',archived:false}]});
  if(p.action==='inspect')return Response.json({leagueId:league,evidence:{thread:{id:thread,title:'Match thread'},visibleMessages:2,contentAvailable:true,votes:[{author:'Coach A',source:'message',messageId:'600000000000000004',picks:['Gren','Corv','Zapdos']}]},replays:[{id:'gen9natdex-123',status:'recorded'}],fixture:{match:{seasonId:'season',week:'Week 1',home:'A',away:'B',candidates:['Greninja','Corviknight','Zapdos'],coachSlots:[{label:'Coach A',franchise:'A',eligible:true,ballotPresent:saved},{label:'Coach B',franchise:'B',eligible:true,ballotPresent:false}]}}});
 }
 if(url==='/api/pilot/mvp/'+league){
  payloads.push(p);
  check(p.operation==='discord-coach-ballot'&&p.franchise==='A'&&p.picks.join('|')==='Greninja|Corviknight|Zapdos'&&p.confirm===true&&!('replace'in p)&&p.reference.endsWith('/600000000000000004'),'reviewed no-replace payload');
  saved=true;return Response.json({saved:true});
 }
 throw Error('Unexpected request');
};
(async()=>{
 renderDiscordMvp(document.querySelector('main'));
 await wait(()=>b('Connect')&&!b('Connect').disabled);
 const g=aria('Discord server ID'),ch=aria('Results channel ID');
 const gr=g.getBoundingClientRect(),cr=ch.getBoundingClientRect();
 check(cr.top>gr.bottom&&Math.abs(cr.left-gr.left)<1&&Math.abs(cr.width-gr.width)<1,'input labels are aligned in separate rows');
 check(document.documentElement.scrollWidth<=innerWidth+2,'connection has horizontal overflow');
 g.value=guild;ch.value=channel;b('Connect').click();await wait(()=>connected&&b('Scan match threads')&&!b('Scan match threads').disabled);
 b('Scan match threads').click();await wait(()=>[...document.querySelectorAll('button')].some(x=>x.textContent.includes('Match thread')));
 [...document.querySelectorAll('button')].find(x=>x.textContent.includes('Match thread')).click();await wait(()=>aria('Confirm coach for Coach A'));
 check(b('Record reviewed ballot').disabled,'record requires explicit coach selection');
 const slot=aria('Confirm coach for Coach A');slot.value='A';slot.dispatchEvent(new Event('change'));check(!b('Record reviewed ballot').disabled,'valid reviewed proposal enables record');
 b('Record reviewed ballot').click();await wait(()=>saved&&payloads.length===1);
 await wait(()=>aria('Confirm coach for Coach A')?.options[1]?.disabled);
 check(b('Record reviewed ballot').disabled,'saved vote cannot be recorded again');
 check(document.documentElement.scrollWidth<=innerWidth+2,'review has horizontal overflow');
 document.documentElement.dataset.discordMvpSmoke='passed';
})().catch(e=>document.documentElement.dataset.analyticsError=e.message);
`;
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end(markup);}
 if(req.url==='/panel.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(workspace.slice(start,end));}
 if(req.url==='/fixture.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(scripts);}
 if(req.url==='/discord.css'){res.writeHead(200,{'content-type':'text/css'});return res.end(await readFile('public/css/pages/lamina-discord-mvp.css'));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const size of ['390,844','1440,900'])await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,markers:['data-discord-mvp-smoke="passed"']});console.log('Discord connection form, preview, coach confirmation and no-overwrite UI passed on desktop and mobile');}finally{await new Promise(r=>server.close(r));}
