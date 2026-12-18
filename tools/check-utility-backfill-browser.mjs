// Browser-only synthetic admin API fixture. All calls remain on localhost.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {browserDOM} from './analytics-browser-runner.mjs';
const script=`<script>
(async()=>{
const token='a'.repeat(64),proof='b'.repeat(64),calls=[];
const check=(x,label)=>{if(!x)throw Error(label)};
const wait=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Timed out waiting for admin state');};
let permit=false;window.confirm=()=>permit;
window.fetch=async (url,options={})=>{
 if(url.includes('parser-testing'))return Response.json({seasons:[{leagueId:'l',seasonId:'s',leagueName:'Test league',seasonName:'Current season'}]});
 if(!options.body)return Response.json({entries:[{token,week:'1',status:'missing'}],eligible:1,existing:0,missing:1,excluded:0,conflicts:0,legacyOnly:0,writesEnabled:true});
 const body=JSON.parse(options.body);calls.push(body);
 check(body.items.length===1&&body.items[0].token===token,'opaque token');
 check(!body.items[0].sidecar,'client must not send evidence');
 if(body.action==='audit'){check(!body.confirm,'audit is unconfirmed');return Response.json({results:[{token,proof,status:'ready',counts:{completedPivots:1},unallocated:{completedPivots:0},checks:30}]});}
 check(body.action==='apply'&&body.confirm===true&&body.items[0].proof===proof,'apply requires proof and confirmation');
 return Response.json({results:[{token,status:'saved',protectedFieldsVerified:true,counts:{completedPivots:1},unallocated:{completedPivots:0},checks:30}]});
};
let saved=0;
window.LaminaUtilityBackfill.render(document.querySelector('main'),{allowed:()=>true,preferredLeague:'l',onSaved:()=>saved++});
const btn=label=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(label));
await wait(()=>!btn('Audit missing evidence').disabled);
check(btn('Apply verified backfill').disabled,'apply blocked until audit');
btn('Audit missing evidence').click();
await wait(()=>btn('Apply 1 verified replays')&&!btn('Apply 1 verified replays').disabled);
check(document.body.textContent.includes('Completed pivots'),'audit shows counts');
btn('Apply 1 verified replays').click();check(calls.length===1,'cancel confirmation makes no request');
permit=true;btn('Apply 1 verified replays').click();
await wait(()=>saved===1);
check(calls.length===2,'one audit, one write');
check(document.body.textContent.includes('1 protected-field-verified sidecars saved'),'result verified');
document.documentElement.dataset.utilityBackfillSmoke='passed';
})().catch(error=>{document.documentElement.dataset.analyticsError=error.message;});
</script>`;
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main></main><script src="/backfill.js"></script>'+script+'</body></html>');}
 if(req.url==='/backfill.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(await readFile('public/js/services/lamina-utility-backfill.js'));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const size of ['390,844','1440,900'])await browserDOM({chrome:process.env.CHROME_BIN||'google-chrome',url:'http://127.0.0.1:'+server.address().port+'/',size,markers:['data-utility-backfill-smoke="passed"']});console.log('Utility backfill admin mobile/desktop audit, confirmation and apply smoke passed');}finally{await new Promise(r=>server.close(r));}
