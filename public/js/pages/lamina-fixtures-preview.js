/* CP4.199: published fixture projection, read-only, no Supabase. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const requestedLeague = new URLSearchParams(location.search).get('league') || '';
  let allowedLeagues = [];
  const say = value => { $('feedback').textContent = value; };
  async function api(path) {
    const res = await fetch(path,{credentials:'same-origin',headers:{accept:'application/json'},cache:'no-store'});
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) { const err = new Error(data.error || `Request failed (${res.status})`); err.status=res.status; throw err; }
    return data;
  }
  function clearPrivateData() {
    $('content').hidden=true;
    $('rounds').replaceChildren();
    $('seasonName').textContent='';
    $('leagueName').textContent='';
    $('fixtureNote').textContent='';
  }
  function render(data) {
    $('leagueName').textContent = data.league.leagueName;
    $('seasonName').textContent = data.season?.name || 'No active season';
    $('fixtureNote').textContent = data.fixtureStatus === 'published'
      ? `${data.rounds.length} published rounds, ${data.matchCount} matches.`
      : data.fixtureStatus === 'not_published' ? 'No fixtures have been published for this season.' : 'No active season exists for this league.';
    $('rounds').replaceChildren();
    for (const round of data.rounds || []) {
      const section = document.createElement('section');
      section.className='fixture-round';
      const heading = document.createElement('h3'); heading.textContent = /^week\b/i.test(round.week) ? round.week : `Week ${round.week}`; section.append(heading);
      for (const match of round.matches) {
        const line = document.createElement('div'); line.className='fixture-match';
        const home = document.createElement('span'); home.textContent=match.home;
        const versus = document.createElement('span'); versus.className='versus'; versus.textContent='vs';
        const away = document.createElement('span'); away.className='away'; away.textContent=match.away;
        line.append(home,versus,away); section.append(line);
      }
      $('rounds').append(section);
    }
    $('myTeamLink').href='/league.html?league='+encodeURIComponent(data.league.leagueId)+'&lamina_d1_preview=1';
    $('content').hidden=false;
    say('Published fixture data loaded from Cloudflare D1. No changes were made.');
  }
  async function load() {
    clearPrivateData();
    const id=$('leagueSelector').value;
    if (!allowedLeagues.some(x => x.leagueId===id)) {say('Choose an authorised league.');return;}
    $('refresh').disabled=true;
    say('Loading published fixtures...');
    try {
      const fixture = await api('/api/pilot/fixtures/'+encodeURIComponent(id));
      if (fixture.readOnly!==true || fixture.league?.leagueId!==id) throw new Error('Unexpected league response');
      render(fixture);
    } catch (e) {
      clearPrivateData();
      say(e.status===401 ? 'Your pilot session has ended. Sign in again.' : e.message || 'Could not load fixtures.');
    } finally {$('refresh').disabled=false;}
  }
  async function start() {
    clearPrivateData();
    try {
      const profile = await api('/api/pilot/me');
      allowedLeagues = (profile.memberships || []).filter(x=>x.membershipStatus==='active');
      if (!allowedLeagues.length) {say('No active league memberships.'); return;}
      $('leagueSelector').replaceChildren();
      for (const item of allowedLeagues) {
        const option = document.createElement('option'); option.value=item.leagueId; option.textContent=item.leagueName;
        $('leagueSelector').append(option);
      }
      $('leagueSelector').value=allowedLeagues.some(x=>x.leagueId===requestedLeague)?requestedLeague:allowedLeagues[0].leagueId;
      $('refresh').addEventListener('click',load);
      $('leagueSelector').addEventListener('change',load);
      await load();
    } catch(e) {
      clearPrivateData();
      say(e.status===401?'Sign in to the pilot first.':e.message || 'Unable to load your leagues.');
    }
  }
  document.addEventListener('visibilitychange',()=>{if (!document.hidden && allowedLeagues.length) load();});
  start();
})();
