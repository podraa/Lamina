/* CP4.197: Cloudflare D1 league preview. Isolated from the legacy Supabase UI. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const status = txt => { $('feedback').textContent = txt; };
  async function getJSON(path) {
    const response = await fetch(path, {
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
      cache: 'no-store'
    });
    let value = {};
    try { value = await response.json(); } catch {}
    if (!response.ok) throw new Error(value?.error || `Request failed (${response.status})`);
    return value;
  }
  async function loadLeague() {
    const id = $('leagueSelector').value;
    if (!id) return;
    $('resultArea').hidden = true;
    $('loadLeague').disabled = true;
    status('Loading league from Cloudflare staging...');
    try {
      const data = await getJSON('/api/pilot/leagues/' + encodeURIComponent(id));
      $('leagueName').textContent = data.league.leagueName;
      $('membership').textContent = `Membership: ${data.league.membershipStatus} (${data.league.role}, ${data.league.memberType})`;
      $('franchise').textContent = data.activeFranchise
        ? `Your active franchise: ${data.activeFranchise.franchiseName}`
        : 'No active franchise assignment for this league.';
      $('seasons').replaceChildren();
      if (!data.seasons.length) {
        const item = document.createElement('li');
        item.textContent = 'No seasons found in the staging database.';
        $('seasons').append(item);
      }
      for (const season of data.seasons) {
        const item = document.createElement('li');
        item.textContent = `${season.seasonName} (${season.seasonStatus}) · Your participation: ${season.myParticipationStatus ?? 'not recorded'}`;
        $('seasons').append(item);
      }
      $('resultArea').hidden = false;
      status('League data loaded from Cloudflare D1. No changes were made.');
    } catch (e) { status(e.message || 'Could not load league.'); }
    finally { $('loadLeague').disabled = false; }
  }
  async function start() {
    try {
      const profile = await getJSON('/api/pilot/me');
      const leagues = profile.memberships.filter(m => m.membershipStatus === 'active');
      if (!leagues.length) { status('No active league memberships for this account.'); return; }
      const selector = $('leagueSelector');
      for (const league of leagues) {
        const option = document.createElement('option');
        option.value = league.leagueId;
        option.textContent = league.leagueName;
        selector.append(option);
      }
      $('selectorArea').hidden = false;
      $('loadLeague').addEventListener('click', loadLeague);
      selector.addEventListener('change', loadLeague);
      await loadLeague();
    } catch(e) { status((e.message || 'Unable to load account') + '. Sign in using the pilot page first.'); }
  }
  start();
})();
