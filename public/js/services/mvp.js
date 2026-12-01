/* CP4.187 - season-scoped MVP voting, server-enforced 3/2/1 ballots. */
(function(){
  'use strict';
  window.SBL=window.SBL||{};
  const db=()=>window.SBL.getSupabase();
  function scope(){
    const leagueId=window.SBL.leagueDb?.selectedLeagueId?.();
    if(!leagueId)throw new Error('Select a league first.');
    return {leagueId};
  }
  async function load(){
    const {leagueId}=scope(),D=db();
    const season=await window.SBL.leagueDb.getSeasonContext(leagueId,D);
    if(!season||season.status!=='active')throw new Error('MVP voting is available only for the active season.');
    const seasonId=season.id;
    const [windows,ballots,auth]=await Promise.all([
      D.from('sbl_mvp_matches').select('*').eq('league_id',leagueId).eq('season_id',seasonId),
      D.from('sbl_mvp_ballots').select('*').eq('league_id',leagueId).eq('season_id',seasonId),
      D.auth.getUser()
    ]);
    if(windows.error)throw windows.error;
    if(ballots.error)throw ballots.error;
    if(auth.error)throw auth.error;
    const fixture=season.data?.settings?.fixture?.rounds||[];
    const matches=fixture.flatMap(r=>(r.matches||[]).map(m=>({week:r.week,home:m.home,away:m.away})));
    return {leagueId,seasonId,season,matches,windows:windows.data||[],ballots:ballots.data||[],userId:auth.data?.user?.id||''};
  }
  function same(a,b){return a.week===b.week&&a.home===b.home_team&&a.away===b.away_team;}
  function windowFor(state,match){return state.windows.find(w=>same(match,w));}
  function ballotsFor(state,match){return state.ballots.filter(b=>same(match,b));}
  function rosterNames(state,match){
    const rosters=state.season.data?.settings?.rosters||{};
    const names=[];
    for(const team of [match.home,match.away]){
      const key=Object.keys(rosters).find(k=>k.trim().toLowerCase()===String(team||'').trim().toLowerCase());
      for(const row of (rosters[key]||[])){
        const name=String(typeof row==='string'?row:row?.name||'').trim();
        if(name&&!names.some(n=>n.toLowerCase()===name.toLowerCase()))names.push(name);
      }
    }
    return names.sort((a,b)=>a.localeCompare(b));
  }
  async function setOpen(state,match,open){
    const {data,error}=await db().rpc('sbl_mvp_set_voting',{
      p_league_id:state.leagueId,p_season_id:state.seasonId,
      p_week:match.week,p_home:match.home,p_away:match.away,p_open:!!open
    });
    if(error)throw error;return data;
  }
  async function submit(state,match,picks,asAdmin=false){
    if(picks.length!==3 || new Set(picks.map(x=>x.toLowerCase())).size!==3 || picks.some(x=>!x))throw new Error('Select three different Pokémon.');
    const {data,error}=await db().rpc('sbl_mvp_cast_ballot',{
      p_league_id:state.leagueId,p_season_id:state.seasonId,p_week:match.week,
      p_home:match.home,p_away:match.away,p_first:picks[0],p_second:picks[1],p_third:picks[2],p_as_admin:!!asAdmin
    });
    if(error)throw error;return data;
  }
  function totals(ballots){
    const map=new Map();
    for(const ballot of ballots||[]){
      for(const [field,score] of [['first_pick',3],['second_pick',2],['third_pick',1]]){
        const name=ballot[field];if(!name)continue;
        const key=String(name).toLowerCase();const row=map.get(key)||{name,points:0,firsts:0,votes:0};
        row.points+=score;row.votes++;if(score===3)row.firsts++;map.set(key,row);
      }
    }
    return [...map.values()].sort((a,b)=>b.points-a.points||b.firsts-a.firsts||a.name.localeCompare(b.name));
  }
  window.SBL.mvp={load,scope,windowFor,ballotsFor,rosterNames,setOpen,submit,totals};
})();
