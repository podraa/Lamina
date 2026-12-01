/* CP4.198, Lamina My Team staging D1 projection. No Supabase and no writes. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const requestedLeague = params.get('league') || '';
  let allowedLeagues = [];
  let chosen = '';
  const say = message => { $('feedback').textContent = message; };
  async function api(path) {
    const response = await fetch(path, {
      credentials: 'same-origin', headers: {accept:'application/json'}, cache:'no-store'
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(data.error || `Request failed (${response.status})`);
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function clearPrivateData() {
    $('content').hidden = true;
    $('roster').replaceChildren();
    $('rosterNote').textContent = '';
    $('franchiseName').textContent = '';
    $('leagueName').textContent = '';
    $('membership').textContent = '';
    $('seasonName').textContent = '';
    $('participation').textContent = '';
  }
  function rosterMessage(status) {
    return ({
      no_active_season: 'No active season found in the staging database.',
      no_active_franchise: 'No active franchise is assigned to your account in this league.',
      sitting_out: 'You are sitting out this season. Your franchise remains reserved; the active-roster view is not shown.',
      unavailable: 'Season roster data has not been migrated or configured yet.',
      not_found_for_franchise: 'The season roster has no exact match for your assigned franchise. This needs reconciliation before cutover.',
      empty: 'Your current season roster is empty.',
      available: 'The roster below comes from the active season snapshot stored in Cloudflare D1.'
    })[status] || 'Roster data is unavailable.';
  }
  function render(team) {
    $('leagueName').textContent = team.league?.leagueName || 'League';
    $('franchiseName').textContent = team.activeFranchise?.franchiseName || 'No active franchise assigned';
    $('membership').textContent = `Membership: ${team.league?.membershipStatus || 'unknown'} (${team.league?.role || 'member'}, ${team.league?.memberType || 'unknown'})`;
    $('seasonName').textContent = team.season?.name || 'No active season';
    $('participation').textContent = `Participation: ${team.season?.myParticipationStatus || 'not recorded'}`;
    $('roster').replaceChildren();
    const mons = Array.isArray(team.roster) ? team.roster : [];
    for (const mon of mons) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = mon.name;
      const cost = document.createElement('span');
      cost.className = 'cost';
      cost.textContent = mon.points === null ? 'Points not set' : `${mon.points} pts`;
      li.append(name,cost);
      $('roster').append(li);
    }
    $('rosterCount').textContent = team.rosterStatus === 'available' || team.rosterStatus === 'empty' ? `${mons.length} Pokémon` : 'Not displayed';
    $('rosterNote').textContent = rosterMessage(team.rosterStatus);
    $('fixturesLink').href = '/lamina-fixtures.html?league=' + encodeURIComponent(team.league.leagueId);
    $('readHubLink').href = '/rosters.html?league='+encodeURIComponent(team.league.leagueId)+'&lamina_d1_preview=1';
    $('oldSiteLink').href = '/league.html?league=' + encodeURIComponent(team.league.leagueId);
    $('content').hidden = false;
    say('My Team loaded from Cloudflare D1. No changes were made.');
  }
  async function loadTeam() {
    clearPrivateData();
    chosen = $('leagueSelector').value;
    if (!allowedLeagues.some(l => l.leagueId === chosen)) {
      say('Choose a league you belong to.');
      return;
    }
    $('refresh').disabled = true;
    say('Loading your team from Cloudflare D1...');
    try {
      const team = await api('/api/pilot/my-team/' + encodeURIComponent(chosen));
      if (team.league?.leagueId !== chosen || team.readOnly !== true) {
        throw new Error('Unexpected team response.');
      }
      render(team);
    } catch(error) {
      clearPrivateData();
      say(error.status === 401 ? 'Your pilot session has ended. Sign in again.' : error.message || 'Unable to load My Team.');
    } finally { $('refresh').disabled = false; }
  }
  async function start() {
    clearPrivateData();
    try {
      const profile = await api('/api/pilot/me');
      allowedLeagues = (profile.memberships || []).filter(m => m.membershipStatus === 'active');
      if (!allowedLeagues.length) { say('You have no active league memberships.'); return; }
      $('leagueSelector').replaceChildren();
      for (const league of allowedLeagues) {
        const option = document.createElement('option');
        option.value = league.leagueId;
        option.textContent = league.leagueName;
        $('leagueSelector').append(option);
      }
      $('leagueSelector').value = allowedLeagues.some(l => l.leagueId === requestedLeague)
        ? requestedLeague : allowedLeagues[0].leagueId;
      $('leagueSelector').addEventListener('change', loadTeam);
      $('refresh').addEventListener('click', loadTeam);
      await loadTeam();
    } catch(error) {
      clearPrivateData();
      say(error.status === 401 ? 'Sign in to the Lamina pilot before opening My Team.' : error.message || 'My Team unavailable.');
    }
  }
  // Recheck when returning to the tab so a sign-out in another tab is honored.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && allowedLeagues.length) loadTeam();
  });
  start();
})();
