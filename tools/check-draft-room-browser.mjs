// Synthetic browser fixture; the real D1 mutations are exercised separately.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
const script=`<script>
(async()=>{
 const check=(v,m)=>{if(!v)throw Error(m)},wait=async(fn)=>{for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Draft UI timeout');};
 const root=document.querySelector('main'),btn=(t)=>[...root.querySelectorAll('button')].find(x=>x.textContent===t),aria=t=>root.querySelector('[aria-label="'+t+'"]');
 let revision=0,owner=true,stage='unconfigured',queue=[],picks=[],config=null;
 const franchises=[{id:'a',name:'Alpha'},{id:'b',name:'Beta'}],mons=[{id:'mew',name:'Mew',points:4},{id:'ditto',name:'Ditto',points:1}];
 window.confirm=()=>true;
 window.fetch=async(url,opts={})=>{
  if(opts.body){const p=JSON.parse(opts.body);check(p.revision===String(revision),'revision');check(p.seasonId==='s','season scope');check(owner||p.action==='queue','player write');
   if(p.action==='configure'){config={order:p.order,format:p.format,rounds:p.rounds};stage='configured';}
   else if(p.action==='start'){check(p.confirm,'confirmation');stage='live';}
   else if(p.action==='pick'){check(p.team==='a'&&p.mon==='mew','pick payload');picks=[{pickNumber:1,team:'Alpha',name:'Mew',points:4}];}
   else if(p.action==='undo')picks=[];
   else if(p.action==='queue'){check(JSON.stringify(p.previous)===JSON.stringify(queue),'queue previous');queue=p.ids;}
   else throw Error('unexpected action '+p.action);
   revision++;return Response.json({saved:true});
  }
  return Response.json({league:'l',seasonId:'s',seasonName:'Test season',revision:String(revision),available:true,canManage:owner,ownTeam:owner?'a':'b',assignedReady:true,status:stage,queue,config,franchises,rules:{min:1,max:2},teams:franchises.map(f=>({...f,remaining:f.id==='a'&&picks.length?6:10,roster:f.id==='a'&&picks.length?[mons[0]]:[]})),pool:mons.map(m=>({...m,taken:m.id==='mew'&&picks.length>0})),picks,current:stage==='live'?(picks.length?'b':'a'):null,pickNumber:picks.length+1,canUndo:picks.length>0,canComplete:false});
 };
 const render=()=>window.LaminaDraftRoom.render(root,{league:'l',valid:()=>true});
 let stop=render();
 await wait(()=>btn('Save configuration'));btn('Save configuration').click();
 await wait(()=>btn('Start draft')&&!btn('Start draft').disabled);btn('Start draft').click();
 await wait(()=>aria('Pick Mew')&&!aria('Pick Mew').disabled);check(btn('Complete draft').disabled,'invalid completion is blocked');
 aria('Pick Mew').click();await wait(()=>root.textContent.includes('Beta is on the clock'));
 btn('Undo last action').click();await wait(()=>aria('Pick Mew')&&!aria('Pick Mew').disabled);
 aria('Queue Ditto').click();await wait(()=>aria('Remove Ditto')&&!aria('Remove Ditto').disabled);
 check(queue.length===1&&queue[0]==='ditto','private queue saved');
 btn('Spectator view').click();check(!root.querySelector('.draft-private-queue')&&!btn('Skip turn')&&!aria('Pick Mew'),'spectator hides writes');
 btn('Exit spectator view').click();check(!!aria('Pick Mew'),'owner can return to draft');
 stop();root.replaceChildren();owner=false;queue=[];stop=render();
 await wait(()=>aria('Queue Mew'));check(!aria('Pick Mew')&&!btn('Skip turn')&&!btn('Undo last action'),'player only gets own queue');
 check(document.documentElement.scrollWidth<=innerWidth+2,'horizontal overflow');
 stop();document.documentElement.dataset.draftRoomSmoke='passed';
})().catch(e=>document.documentElement.dataset.analyticsError=e.message);
</script>`;
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/draft.css"><style>*{box-sizing:border-box}body{margin:8px;font:16px sans-serif}main{width:100%;min-width:0}</style></head><body><main></main><script src="/draft.js"></script>'+script+'</body></html>');}
 const files={'/draft.js':['public/js/services/lamina-draft-room.js','text/javascript'],'/draft.css':['public/css/pages/lamina-draft-room.css','text/css']};
 if(files[req.url]){const [file,type]=files[req.url];res.writeHead(200,{'content-type':type});return res.end(await readFile(file));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const size of ['390,844','1440,900'])await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,markers:['data-draft-room-smoke="passed"']});console.log('Draft room owner, queue, spectator and player desktop/mobile smoke passed');}finally{await new Promise(r=>server.close(r));}
