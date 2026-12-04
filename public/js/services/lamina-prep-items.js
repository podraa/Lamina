/* Private preparation tracker. The server derives the user and verifies league,
 season and opponent scope; no browser-local copy of private records. */
(()=>{
 const SBL=window.SBL=window.SBL||{};
 const labels={task:['Prep Checklist','Add preparation task'],finding:['Saved Findings','Add scouting finding'],plan:['Game Plan','Add plan entry']};
 function create({leagueId,seasonId,opponentId,opponentName,valid,el,append,card,btn,request}){
 const endpoint='/api/pilot/personal/prep-items/'+encodeURIComponent(leagueId);
 const panels=new Map(),items=new Map();let loaded=false,busy=false,error='',loadToken=0;
 function paint(){for(const [type,p] of panels){p.rows.replaceChildren();p.feedback.textContent=error||(!loaded?'Loading saved preparation…':busy?'Saving…':'Private · '+opponentName);p.add.disabled=busy||!loaded;
 const rows=[...items.values()].filter(x=>x.type===type);
 if(loaded&&!rows.length)p.rows.append(el('p','small muted','Nothing saved yet.'));
 for(const item of rows){
 const row=el('div','lp-prep-item'),text=el('textarea');text.rows=type==='plan'?4:2;text.maxLength=8000;text.value=item.content;text.setAttribute('aria-label','Edit '+type);text.disabled=busy;
 const controls=el('div','lp-prep-actions'),save=btn('Save',()=>void write({action:'update',id:item.id,content:text.value})),remove=btn('Delete',()=>{if(confirm('Delete this private preparation item?'))void write({action:'delete',id:item.id,confirm:true});});
 save.disabled=remove.disabled=busy;controls.append(save,remove);
 if(type==='task'){const check=el('input');check.type='checkbox';check.checked=item.done;check.disabled=busy;check.setAttribute('aria-label','Task completed');check.addEventListener('change',()=>void write({action:'update',id:item.id,done:check.checked}));row.append(append(el('label','lp-prep-check'),check,document.createTextNode(item.done?'Completed':'To do')));}
 row.append(text,controls);if(item.sourceWidget)row.append(el('small','muted','From '+item.sourceWidget));p.rows.append(row);
 }
 }}
 async function load(){const token=++loadToken;try{const r=await request(endpoint+'?season='+encodeURIComponent(seasonId)+'&opponent='+encodeURIComponent(opponentId));if(!valid()||token!==loadToken)return;if(r.leagueId!==leagueId||r.seasonId!==seasonId||r.opponentId!==opponentId)throw Error('Preparation scope mismatch');items.clear();for(const x of r.items||[])items.set(x.id,x);loaded=true;error=r.partial?'Showing first 300 items.':'';}catch{if(valid()){loaded=false;error='Could not load saved preparation. Refresh to retry.';}}finally{if(valid())paint();}}
 async function write(payload){if(!valid()||busy||!loaded)return false;busy=true;error='';paint();try{const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({...payload,seasonId,opponentId})});const x=await r.json();if(!r.ok||!x.saved||x.leagueId!==leagueId||x.seasonId!==seasonId||x.opponentId!==opponentId)throw Error(x.error||'Save not confirmed');if(!valid())return false;if(x.deleted)items.delete(x.item.id);else items.set(x.item.id,x.item);return true;}catch(e){error=e.message;return false;}finally{busy=false;if(valid())paint();}}
 function panel(type){const p=card(labels[type][0],'Private preparation for '+opponentName+'.'),input=el('textarea'),rows=el('div'),feedback=el('p','small muted');input.rows=type==='plan'?4:2;input.maxLength=8000;input.placeholder=labels[type][1];input.setAttribute('aria-label',labels[type][1]);feedback.setAttribute('aria-live','polite');
 const add=btn(labels[type][1],async()=>{const value=input.value;if(await write({action:'add',type,content:value,sourceWidget:type==='task'?'checklist':type==='plan'?'gameplan':'findings'}))input.value='';});panels.set(type,{rows,feedback,add});p.panel.append(input,add,feedback,rows);paint();return p.panel;}
 async function capture(type,content,sourceWidget){if(!valid())return;if(!loaded){await load();if(!loaded)return;}const ok=await write({action:'add',type,content:content.slice(0,8000),sourceWidget});if(ok)window.alert(type==='plan'?'Saved to your private Game Plan.':'Saved to your private Findings.');}
 return {panel,load,addFinding:(v,s)=>capture('finding',v,s),addPlan:(v,s)=>capture('plan',v,s)};
 }
 SBL.laminaPrepItems={create};
})();