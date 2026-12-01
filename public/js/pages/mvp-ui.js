/* CP4.187 - minimal voting surface for coaches and league administrators. */
(function(){
  'use strict';
  window.SBL=window.SBL||{};
  const SBL=window.SBL;
  const api=()=>SBL.mvp;
  const e=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const key=m=>[m.week,m.home,m.away].join('|');
  const find=(state,k)=>state.matches.find(m=>key(m)===k);
  function ballotInputs(state,match,existing,admin){
    const all=api().rosterNames(state,match);
    const options=all.map(name=>`<option value="${e(name)}">${e(name)}</option>`).join('');
    const labels=['3 points','2 points','1 point'];
    return `<form class="mvp-ballot-form" data-mvp-submit="${e(key(match))}" data-admin-ballot="${admin?'true':'false'}">
      ${labels.map((label,i)=>{
        const value=existing?.[['first_pick','second_pick','third_pick'][i]]||'';
        return `<label>${label}<select required name="pick${i}" aria-label="${label}"><option value="">Select Pokémon</option>${options}</select></label>`;
      }).join('')}
      <button type="submit" class="primary">Save ${admin?'admin ':''}3/2/1 vote</button>
      <p class="note">Vote only for Pokémon that actually appeared in this match. Saving again replaces your previous vote while voting is open.</p>
    </form>`;
  }
  function applyExisting(root,state){
    root.querySelectorAll('.mvp-ballot-form').forEach(form=>{
      const match=find(state,form.dataset.mvpSubmit);if(!match)return;
      const admin=form.dataset.adminBallot==='true';
      const existing=api().ballotsFor(state,match).find(b=>admin?b.voter_role==='admin':(b.voter_id===state.userId&&b.voter_role==='coach'));
      if(!existing)return;
      ['first_pick','second_pick','third_pick'].forEach((field,i)=>{const s=form.querySelector(`[name="pick${i}"]`);if(s)s.value=existing[field]||'';});
    });
  }
  function attachForms(host,state,reload){
    applyExisting(host,state);
    host.querySelectorAll('form[data-mvp-submit]').forEach(form=>{
      form.addEventListener('submit',async(ev)=>{
        ev.preventDefault();const match=find(state,form.dataset.mvpSubmit);if(!match)return;
        const picks=[0,1,2].map(i=>form.querySelector(`[name="pick${i}"]`)?.value||'');
        const status=host.querySelector('[data-mvp-status]');const btn=form.querySelector('button[type="submit"]');
        btn.disabled=true;
        try{
          await api().submit(state,match,picks,form.dataset.adminBallot==='true');
          if(status)status.textContent='Vote saved. Each ballot awards 3, 2 and 1 points.';
          await reload();
        }catch(error){if(status)status.textContent='Could not save MVP vote: '+(error.message||error);btn.disabled=false;}
      });
    });
  }
  let renderSequence=0;
  async function renderAdmin(host){
    const token=++renderSequence;
    host.innerHTML='<div class="panel" id="mvpAdminLoading"><h2>MVP Voting</h2><p>Loading the current league fixture and ballots…</p></div>';
    let state;
    try{state=await api().load();}
    catch(error){
      if(token===renderSequence && host.querySelector('#mvpAdminLoading'))host.innerHTML=`<div class="panel"><h2>MVP Voting</h2><div class="note danger">${e(error.message||error)}. Apply migration 065 and ensure an active season is selected.</div></div>`;
      return;
    }
    if(token!==renderSequence || !host.querySelector('#mvpAdminLoading'))return;
    const games=state.matches;
    const rankings=api().totals(state.ballots);
    host.innerHTML=`<div class="panel mvp-admin"><h2>MVP Voting &amp; Results</h2>
      <p class="note">Open voting after a match, then each participating coach can submit a 3/2/1 ballot from the Season page. A single commissioner ballot is allowed per match. Close voting when complete. All votes are stored separately from rosters, fixture and replays.</p>
      <div class="mvp-metrics"><span><strong>${games.length}</strong> scheduled games</span><span><strong>${state.windows.filter(x=>x.voting_open).length}</strong> open</span><span><strong>${state.ballots.length}</strong> submitted ballots</span></div>
      <div role="status" data-mvp-status class="note"></div>
      <h3>Season MVP leaderboard</h3>
      ${rankings.length?`<table><thead><tr><th>Pokémon</th><th>Points</th><th>3-point votes</th><th>Selections</th></tr></thead><tbody>${rankings.map((r,i)=>`<tr><td>${i+1}. ${e(r.name)}</td><td>${r.points}</td><td>${r.firsts}</td><td>${r.votes}</td></tr>`).join('')}</tbody></table>`:'<p class="note">No votes submitted yet.</p>'}
      <h3>Match ballots</h3>${games.length?games.map(match=>{
        const window=api().windowFor(state,match),ballots=api().ballotsFor(state,match),open=!!window?.voting_open;
        const adminBallot=ballots.find(b=>b.voter_role==='admin');
        return `<section class="mvp-game"><div class="mvp-game-head"><strong>${e(match.week)}: ${e(match.home)} vs ${e(match.away)}</strong><span>${open?'Voting open':'Voting closed'} · ${ballots.length} ballot${ballots.length===1?'':'s'}</span><button type="button" class="ghost" data-mvp-window="${e(key(match))}" data-open="${open?'false':'true'}">${open?'Close':'Open'} voting</button></div>
        ${open?ballotInputs(state,match,adminBallot,true):''}
        ${ballots.length?`<details><summary>View ${ballots.length} recorded ballot${ballots.length===1?'':'s'}</summary><div class="mvp-ballot-rows">${ballots.map(b=>`<p>${b.voter_role==='admin'?'Admin':'Coach'}: ${e(b.first_pick)} (3), ${e(b.second_pick)} (2), ${e(b.third_pick)} (1)</p>`).join('')}</div></details>`:''}
        </section>`;
      }).join(''):'<p class="note">Publish a manual fixture first. MVP votes are associated with its matches.</p>'}
    </div>`;
    host.querySelectorAll('[data-mvp-window]').forEach(btn=>btn.addEventListener('click',async()=>{
      const m=find(state,btn.dataset.mvpWindow);if(!m)return;
      btn.disabled=true;
      try{await api().setOpen(state,m,btn.dataset.open==='true');await renderAdmin(host);}
      catch(err){host.querySelector('[data-mvp-status]').textContent='Could not update voting: '+(err.message||err);btn.disabled=false;}
    }));
    attachForms(host,state,()=>renderAdmin(host));
  }
  async function openCoach(){
    document.getElementById('mvpVotingDialog')?.remove();
    const dialog=document.createElement('div');dialog.id='mvpVotingDialog';dialog.className='mvp-backdrop';
    dialog.innerHTML='<div class="mvp-dialog" role="dialog" aria-modal="true" aria-label="MVP Voting"><button type="button" class="mvp-close" aria-label="Close MVP voting">×</button><h2>MVP Voting</h2><p>Loading…</p></div>';
    document.body.appendChild(dialog);
    const close=()=>{dialog.remove();document.removeEventListener('keydown',onKey);};
    const onKey=ev=>{if(ev.key==='Escape')close();};
    dialog.querySelector('.mvp-close').addEventListener('click',close);
    dialog.addEventListener('click',ev=>{if(ev.target===dialog)close();});
    document.addEventListener('keydown',onKey);
    async function refresh(){
      let state;try{state=await api().load();}catch(error){dialog.querySelector('.mvp-dialog').innerHTML=`<button type="button" class="mvp-close">×</button><h2>MVP Voting</h2><p class="note danger">${e(error.message||error)}</p>`;dialog.querySelector('.mvp-close').onclick=close;return;}
      const D=SBL.getSupabase();
      const [own,participation]=await Promise.all([
        D.from('franchise_assignments').select('franchise_id').eq('league_id',state.leagueId).eq('user_id',state.userId).eq('status','active'),
        D.from('league_season_memberships').select('status').eq('league_id',state.leagueId).eq('season_id',state.seasonId).eq('user_id',state.userId).maybeSingle()
      ]);
      if(own.error)throw own.error;
      if(participation.error)throw participation.error;
      const franchiseIds=new Set((own.data||[]).map(a=>a.franchise_id));
      const franchises=await SBL.leagueDb.listFranchises(state.leagueId,D);
      const sittingOut=participation.data?.status==='sitting_out';
      const myTeams=new Set(sittingOut?[]:franchises.filter(f=>franchiseIds.has(f.id)).map(f=>f.name));
      const matches=state.matches.filter(m=>myTeams.has(m.home)||myTeams.has(m.away)).filter(m=>api().windowFor(state,m)?.voting_open);
      const host=dialog.querySelector('.mvp-dialog');
      host.innerHTML=`<button type="button" class="mvp-close" aria-label="Close MVP voting">×</button><h2>MVP Voting</h2><p class="note">Your 3/2/1 votes are private while voting is open. Only your current match ballot can be edited.</p><div role="status" data-mvp-status class="note"></div>
      ${matches.length?matches.map(m=>`<section class="mvp-game"><h3>${e(m.week)}: ${e(m.home)} vs ${e(m.away)}</h3>${ballotInputs(state,m,null,false)}</section>`).join(''):'<p class="note">There are no open MVP votes for your current fixtures.</p>'}`;
      host.querySelector('.mvp-close').onclick=close;
      attachForms(host,state,refresh);
    }
    await refresh();
  }
  function initSeason(){
    const btn=document.getElementById('openMvpVoting');if(btn)btn.addEventListener('click',()=>{void openCoach();});
  }
  SBL.mvpUI={renderAdmin,openCoach,initSeason};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initSeason);else initSeason();
})();
