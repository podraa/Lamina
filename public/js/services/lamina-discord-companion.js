(function(){
 'use strict';
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(title,action,cls='small-button')=>{const b=el('button',title,cls);b.type='button';b.addEventListener('click',action);return b;};
 const error=e=>String(e?.message||'Discord service unavailable').slice(0,300);
 const date=n=>n?new Date(n).toLocaleString('en-AU',{dateStyle:'medium',timeStyle:'short'}):'Not yet scanned';
 async function api(league,{kind,body}={}){
  const r=await fetch('/api/pilot/admin/discord-companion/'+encodeURIComponent(league)+(kind?'?kind='+encodeURIComponent(kind):''),{credentials:'same-origin',...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Discord service unavailable');return d;
 }
 function panel(root,title){
  const p=el('section',null,'panel discord-companion-panel');p.append(el('h3',title));root.append(p);return p;
 }
 function setup(root,league){
  const p=panel(root,'Discord bot automation'),status=el('p','Loading settings…','small muted');p.append(status);
  void(async()=>{
   try{
    const d=await api(league);if(!p.isConnected)return;
    if(!d.connection){status.textContent='Connect the results channel above first.';return;}
    const c=d.settings||{},form=el('div',null,'discord-companion-settings'),trade=el('input');
    trade.type='text';trade.inputMode='numeric';trade.placeholder='Discord channel ID';trade.value=c.tradeChannelId||'';trade.autocomplete='off';
    const label=el('label','Trade talks channel ID');label.append(trade);form.append(label);
    function toggle(text,on){const l=el('label',null,'discord-companion-toggle'),i=el('input');i.type='checkbox';i.checked=!!on;l.append(i,el('span',text));form.append(l);return i;}
    const replays=toggle('Detect new Showdown replays',c.replayEnabled),trades=toggle('Detect trade and Free Agency requests',c.tradeEnabled),commands=toggle('Enable /stats and /coach in this Discord server',c.commandsEnabled);
    const save=button('Save bot settings',async()=>{
     if(!confirm('Save these Discord automation settings for this league?'))return;
     save.disabled=true;status.textContent='Saving…';
     try{const r=await api(league,{body:{action:'configure',confirm:true,tradeChannelId:trade.value.trim(),replayEnabled:replays.checked,tradeEnabled:trades.checked,commandsEnabled:commands.checked}});status.textContent='Settings saved.'+(r.settings.commandsEnabled?' Commands registered. Set the Interactions Endpoint URL.':'');}
     catch(e){status.textContent=error(e);}finally{save.disabled=false;}
    },'primary-action');
    form.append(el('p','Scans every five minutes when enabled. Detections are drafts only; they never change rosters, results or ballots. Slash commands share competitive league statistics in Discord.','small muted'),el('p','After enabling commands, set the Discord Developer Portal Interactions Endpoint URL to https://laminaapp.org/api/discord/interactions.','small muted'),save);
    p.append(form);status.textContent=c.lastStatus?date(c.lastScan)+' · '+c.lastStatus:'Configure the optional bot features.';
   }catch(e){status.textContent=error(e);}
  })();
 }
 function inbox(root,{league,kind,seasonId,onReview}){
  const p=panel(root,kind==='trade'?'Discord trade requests':'Discord replay inbox'),status=el('p','Checking incoming requests…','small muted'),list=el('div',null,'discord-companion-list');
  const scan=button('Scan recent Discord messages',async()=>{
   if(scan.disabled)return;scan.disabled=true;status.textContent='Scanning Discord…';
   try{const d=await api(league,{body:{action:'scan'}});await load(d.status);}catch(e){status.textContent=error(e);}finally{scan.disabled=false;}
  },'primary-action');
  scan.hidden=true;p.append(status,scan,list);
  async function load(message){
   try{
    const data=await api(league,{kind});if(!p.isConnected)return;
    list.replaceChildren();const c=data.settings,enabled=kind==='trade'?c?.tradeEnabled:c?.replayEnabled;scan.hidden=!enabled;
    if(!enabled){status.textContent='Enable '+(kind==='trade'?'trade detection':'replay detection')+' in Site Admin → MVP setup → Discord bot automation.';return;}
    if(seasonId!==data.seasonId){status.textContent='The active season changed. Refresh the page.';scan.disabled=true;return;}
    status.textContent=message||((c.lastScan?date(c.lastScan)+' · ':'')+(c.lastStatus||'Automatic scanning is enabled.'));
    if(!data.entries.length){list.append(el('p',kind==='trade'?'No outstanding trade requests detected.':'No new replay links detected.','small muted'));return;}
    for(const entry of data.entries){
     const row=el('article',null,'discord-companion-entry'),payload=entry.payload;
     row.append(el('strong',kind==='trade'?(payload.trade.kind==='manual_trade'?'Team trade':'Free Agency')+' · '+payload.author:'New replay · '+payload.author),el('p',date(entry.postedAt),'small muted'));
     if(kind==='trade'){
      const t=payload.trade,format=items=>items.map(x=>x.name+(x.points==null?'':' ('+x.points+')')).join(', ');
      row.append(el('p','OUT: '+format(t.out)),el('p','IN: '+format(t.in)));
      if(t.counterparty)row.append(el('p','Counterparty: '+(payload.mentions?.find(x=>x.id===t.counterpartyId)?.name||t.counterparty),'small'));
      const proposal=entry.proposal;
      if(proposal?.complete)row.append(el('p',proposal.operations.map(x=>x.franchise).join(' ↔ ')+' · Ready for review','small muted'));
      else row.append(el('p',(proposal?.warnings?.join(' · ')||'Roster match is unavailable.')+' Resolve manually before submitting.','small muted'));
      const evidence=el('details');evidence.append(el('summary','Original message'),el('p',payload.content,'discord-companion-evidence'));row.append(evidence);
     }else row.append(el('p',payload.base,'small muted'));
     const actions=el('div',null,'discord-companion-actions'),source=el('a','Open Discord message','small-button');source.href=entry.source;source.target='_blank';source.rel='noopener noreferrer';
     const review=button(kind==='trade'?(entry.proposal?.complete?'Fill transaction':'Review manually'):'Fill replay import',async()=>{
      if(!p.isConnected)return;
      if(kind==='trade'&&!confirm('Verify the coach, Pokémon, any corrections and '+(payload.trade.kind==='manual_trade'?'the counterparty agreement':'current Free Agency availability')+' against Discord before recording. Continue?'))return;
      if(kind==='trade'){review.disabled=true;try{await api(league,{body:{action:'verify-source',kind,key:entry.key,seasonId}});}catch(e){status.textContent=error(e);return;}finally{review.disabled=false;}}
      if(p.isConnected)onReview(entry);
     },'primary-action');
     const dismiss=button('Dismiss',async()=>{
      if(!confirm('Dismiss this detection for the current season?'))return;
      dismiss.disabled=true;try{await api(league,{body:{action:'dismiss',kind,key:entry.key,seasonId,confirm:true}});row.remove();if(!list.children.length)await load();}catch(e){status.textContent=error(e);dismiss.disabled=false;}
     });
     actions.append(review,source,dismiss);row.append(actions);list.append(row);
    }
   }catch(e){status.textContent=error(e);scan.hidden=true;}
  }
  void load();
 }
 const handled=(league,seasonId,entry)=>api(league,{body:{action:'handled',kind:entry.kind,key:entry.key,seasonId,confirm:true}});
 window.LaminaDiscordCompanion={setup,inbox,handled};
})();
