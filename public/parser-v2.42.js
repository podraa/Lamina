/* v2.42 candidate: preserve evidenced Baton Pass residual provenance and explicit bench revival. */
/* v2.40: measured bench recovery pool, lethal provenance and failed-move guard. Luck unchanged. */
/* v2.39: core-only explicit Mega Stone item evidence. */
/* v2.38: core-only explicit self-orb item evidence. */
/* v2.37: core-only release metadata and item provenance fixes. */
/* v2.34: verified Burning Bulwark burn provenance; no luck logic changes. */
/* v2.33: same-team Toxic Spikes and explicitly observed off-field recovery provenance; HP flow only. */
/* v2.32: explicit Flame Orb and Toxic Orb status provenance for HP flow only. */
/* v2.31: explicit self-damage HP-flow classification; competitive damage and KO scoring unchanged. */
/* v2.23: signed opposing critical hits, misses and low-accuracy hits; opportunity adjustment remains pending. */
/* v2.22: Wish and terrain source provenance. */
/* v2.21: observed ability provenance, suppression and sacrificial faint attribution. */
/* v2.20: HP expenditure, recovery provenance and substitute evidence. */
/* v2.18 HP flow statistics, independent of scoring (CP4.278). */
/* Parser v2.17: entry poison provenance, omitted charging targets, faint evidence (CP4.277). */
/* Parser v2.16: Life Orb self-KO assist attribution (CP4.276). */
/* External parser v2.7: direct-move damage evidence, based on v2.6.
   Derived from Replay-Parser-Update-v2.2-LUCK-COVERAGE.txt.
   CP4.161 explicit Mega events, identity fixes and match-wide Mega attribution. */
/* SBL Replay Service — Phase 5B
 *
 * Canonical Showdown replay parser extracted from the legacy page implementations.
 * This is the single parser entry point for replay imports and regression tests.
 */
(function(){
  'use strict';
  window.SBL=window.SBL||{};
  const SBL=window.SBL;
  // The parser/persistence IIFE is separate from the loader IIFE above. Route
  // cache invalidation through the already-exported loader API rather than an
  // out-of-scope function name.
  function invalidateReplayLoadCache(){ SBL.replays?.invalidateCache?.(); }
  // Keep the replay namespace stable even if this service is bundled or loaded
  // in a different order in a future page.
  SBL.replays=SBL.replays||{};
  function normName(n){ return String(n??'').trim().toLowerCase().replace(/-/g,' ').replace(/_/g,' ').replace(/\s+/g,' '); }
  // A single protocol reader for all HP-bearing events. Preserve existing
  // numerator-based damage units; colour suffixes on fractional HP bars are
  // metadata, not part of the denominator. Unknown is never zero.
  function readHealth(raw){
    const token=String(raw??'').replace(/\\\//g,'/').trim();
    const m=token.match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?)([gry])?|(%)?)?(?:\s+(?:fnt|brn|psn|tox|par|slp|frz))?$/i);
    if(!m)return null;
    const hp=Number(m[1]),max=m[2]?Number(m[2]):m[4]?100:null;
    if(!Number.isFinite(hp)||max!==null&&(!Number.isFinite(max)||max<=0||hp>max))return null;
    return {hp,max};
  }
  function parseHP(token){return readHealth(token)?.hp??null;}
  function parseMaxHP(token){return readHealth(token)?.max??null;}
  // Preserve useful protocol punctuation and digits only; never export
  // arbitrary replay text, nicknames, or private identifiers in warnings.
  function hpShape(raw){
    const token=String(raw??'').trim().slice(0,64);
    if(!token)return '(empty)';
    return token.replace(/[A-Za-z]+/g,w=>/^(?:fnt|brn|psn|tox|par|slp|frz|[gry]|nan|infinity)$/i.test(w)?w:'?').replace(/[^\d\s/\\.%?a-z-]/gi,'?');
  }
  function sideOf(slot){ return slot.slice(0,2); } // 'p1' / 'p2'

  // ---------- Showdown move data for luck calculations ----------
  // Accuracy comes from the same move data used by Pokemon Showdown, rather
  // than a manually maintained list. The replay itself tells us which move
  // was used; this lookup tells us that move's base accuracy.
  const MOVE_DATA_URL = 'https://play.pokemonshowdown.com/data/moves.json';
  let MOVE_DATA = null;
  let MOVE_ACCURACY_PROMISE = null;
  function moveKey(name){ return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  async function ensureMoveAccuracyData(){
    if(MOVE_DATA) return MOVE_DATA;
    if(MOVE_ACCURACY_PROMISE) return MOVE_ACCURACY_PROMISE;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    MOVE_ACCURACY_PROMISE = fetch(MOVE_DATA_URL, {cache:'force-cache', signal:controller.signal})
      .then(r=>{ if(!r.ok) throw new Error('could not load Showdown move data (' + r.status + ')'); return r.json(); })
      .then(data=>{
        const out = {};
        for(const [id, move] of Object.entries(data || {})){
          if(!move) continue;
          const acc = move.accuracy;
          const value = (typeof acc === 'number') ? acc : null;
          const statusChances = {};
          if(move.status) statusChances[move.status] = 100;
          const secondaries = Array.isArray(move.secondaries) ? move.secondaries : (move.secondary && move.secondary !== false ? [move.secondary] : []);
          const secondaryEffects = [];
          for(const sec of secondaries){
            if(!sec) continue;
            const chance = typeof sec.chance === 'number' ? sec.chance : 100;
            const effect = {chance};
            if(sec.status) { effect.kind='status'; effect.value=String(sec.status); statusChances[sec.status] = Math.max(statusChances[sec.status] || 0, chance); }
            else if(sec.volatileStatus) { effect.kind='volatileStatus'; effect.value=String(sec.volatileStatus); }
            else if(sec.boosts) { effect.kind='boost'; effect.value=JSON.stringify(sec.boosts); }
            else if(sec.flinch) { effect.kind='flinch'; effect.value='flinch'; }
            else if(sec.volatileStatus === 'confusion') { effect.kind='volatileStatus'; effect.value='confusion'; }
            else continue;
            secondaryEffects.push(effect);
          }
          // willCrit (e.g. Frost Breath, Storm Throw, Zippy Zap, Wicked Blow, Surging
          // Strikes) marks a move as an automatic, deterministic critical hit. Showdown
          // encodes this separately from critRatio, not as critRatio:4, so both must be
          // captured or guaranteed crits get scored as lucky.
          const entry = {accuracy:value, statusChances, secondaryEffects, critRatio:(typeof move.critRatio === 'number' ? move.critRatio : 1), willCrit:!!move.willCrit};
          out[moveKey(id)] = entry;
          if(move.name) out[moveKey(move.name)] = entry;
        }
        MOVE_DATA = out;
        return out;
      })
      .catch(err=>{
        console.warn('Move accuracy data unavailable; accuracy-sensitive luck events will be skipped.', err);
        MOVE_DATA = {};
        return MOVE_DATA;
      })
      .finally(()=>clearTimeout(timeout));
    return MOVE_ACCURACY_PROMISE;
  }
  // LAB-0014: Offline, reviewed probability reference for moves present in the
  // 121-replay regression corpus. Only listed moves receive fallback scoring.
  // This is BASE move accuracy, not adjusted in-battle hit probability.
  const OFFLINE_MOVE_REFERENCE = {"acidspray":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"aerialace":{"accuracy":true,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"airslash":{"accuracy":95,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false},"aurasphere":{"accuracy":true,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"bittermalice":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"blizzard":{"accuracy":70,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"frz"}],"statusChances":{"frz":10},"willCrit":false},"bodyslam":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"par"}],"statusChances":{"par":30},"willCrit":false},"boltbeak":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"bugbuzz":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"ceaselessedge":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"crunch":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"darkpulse":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":20,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false},"discharge":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"par"}],"statusChances":{"par":30},"willCrit":false},"dracometeor":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"dragonbreath":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"par"}],"statusChances":{"par":30},"willCrit":false},"earthpower":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"energyball":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"fakeout":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":100,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false},"fierydance":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"fireblast":{"accuracy":85,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"brn"}],"statusChances":{"brn":10},"willCrit":false},"firefang":{"accuracy":95,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"brn"},{"chance":10,"kind":"flinch","value":"flinch"}],"statusChances":{"brn":10},"willCrit":false},"firstimpression":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"flamethrower":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"brn"}],"statusChances":{"brn":10},"willCrit":false},"flashcannon":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"focusblast":{"accuracy":70,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"freezedry":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"frz"}],"statusChances":{"frz":10},"willCrit":false},"freezeshock":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"gunkshot":{"accuracy":80,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"headsmash":{"accuracy":80,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"heatwave":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"hurricane":{"accuracy":70,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"volatileStatus","value":"confusion"}],"statusChances":{},"willCrit":false},"hypnosis":{"accuracy":60,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"icebeam":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"frz"}],"statusChances":{"frz":10},"willCrit":false},"icefang":{"accuracy":95,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"frz"},{"chance":10,"kind":"flinch","value":"flinch"}],"statusChances":{"frz":10},"willCrit":false},"iciclecrash":{"accuracy":90,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false},"icywind":{"accuracy":95,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"ironhead":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false},"irontail":{"accuracy":75,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"lavaplume":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"brn"}],"statusChances":{"brn":30},"willCrit":false},"leafstorm":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"leechseed":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"magmastorm":{"accuracy":75,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"megahorn":{"accuracy":85,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"moonblast":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"mortalspin":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"muddywater":{"accuracy":85,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"mudshot":{"accuracy":95,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"mysticalfire":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"overheat":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"playrough":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"poisonjab":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"psn"}],"statusChances":{"psn":30},"willCrit":false},"poltergeist":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"powerwhip":{"accuracy":85,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"psychic":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"psychoboost":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"pyroball":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"rockslide":{"accuracy":90,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false},"scald":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"brn"}],"statusChances":{"brn":30},"willCrit":false},"scorchingsands":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"brn"}],"statusChances":{"brn":30},"willCrit":false},"seedflare":{"accuracy":85,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"shadowball":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"shadowbone":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"sleeppowder":{"accuracy":75,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"sludge":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"sludgebomb":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"psn"}],"statusChances":{"psn":30},"willCrit":false},"sludgewave":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"psn"}],"statusChances":{"psn":10},"willCrit":false},"snarl":{"accuracy":95,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"spark":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"par"}],"statusChances":{"par":30},"willCrit":false},"spore":{"accuracy":100,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"stoneedge":{"accuracy":80,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"strangesteam":{"accuracy":95,"critRatio":1,"secondaryEffects":[{"chance":20,"kind":"volatileStatus","value":"confusion"}],"statusChances":{},"willCrit":false},"stunspore":{"accuracy":75,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"superfang":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"swift":{"accuracy":true,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"thunder":{"accuracy":70,"critRatio":1,"secondaryEffects":[{"chance":30,"kind":"status","value":"par"}],"statusChances":{"par":30},"willCrit":false},"thunderbolt":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"par"}],"statusChances":{"par":10},"willCrit":false},"thunderfang":{"accuracy":95,"critRatio":1,"secondaryEffects":[{"chance":10,"kind":"status","value":"par"},{"chance":10,"kind":"flinch","value":"flinch"}],"statusChances":{"par":10},"willCrit":false},"thunderwave":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"toxic":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"triattack":{"accuracy":100,"critRatio":1,"secondaryEffects":[{"chance":6.6666667,"kind":"status","value":"brn"},{"chance":6.6666667,"kind":"status","value":"frz"},{"chance":6.6666667,"kind":"status","value":"par"}],"statusChances":{"brn":6.6666667,"frz":6.6666667,"par":6.6666667},"willCrit":false},"tripleaxel":{"accuracy":90,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"whirlpool":{"accuracy":85,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"willowisp":{"accuracy":85,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"zapcannon":{"accuracy":50,"critRatio":1,"secondaryEffects":[],"statusChances":{},"willCrit":false},"zenheadbutt":{"accuracy":90,"critRatio":1,"secondaryEffects":[{"chance":20,"kind":"flinch","value":"flinch"}],"statusChances":{},"willCrit":false}};
  // Generated candidate-only mechanics reference. Legacy luck lookup unchanged.
  // BEGIN RNG REFERENCE 75b873fd929db7ebf13288ba446ed5acde2c80d4
  const RNG_REFERENCE = {"10000000voltthunderbolt":[true,"Special",195,3,false,null,false,false,[],false],"absorb":[100,"Special",20,1,false,null,false,false,[],false],"accelerock":[100,"Physical",40,1,false,null,false,false,[],false],"acid":[100,"Special",40,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"acidarmor":[true,"Status",0,1,false,null,false,false,[],false],"aciddownpour":[true,"Physical",1,1,false,null,false,false,[],false],"acidspray":[100,"Special",40,1,false,null,false,false,[[100,"boost","{\"spd\":-2}"]],false],"acrobatics":[100,"Physical",55,1,false,null,false,false,[],false],"acupressure":[true,"Status",0,1,false,null,false,false,[],false],"aerialace":[true,"Physical",60,1,false,null,false,false,[],false],"aeroblast":[95,"Special",100,2,false,null,false,false,[],false],"afteryou":[true,"Status",0,1,false,null,false,false,[],false],"agility":[true,"Status",0,1,false,null,false,false,[],false],"aircutter":[95,"Special",60,2,false,null,false,false,[],false],"airslash":[95,"Special",75,1,false,null,false,false,[[30,"flinch","flinch"]],false],"alloutpummeling":[true,"Physical",1,1,false,null,false,false,[],false],"alluringvoice":[100,"Special",80,1,false,null,false,false,[],true],"allyswitch":[true,"Status",0,1,false,null,false,false,[],false],"amnesia":[true,"Status",0,1,false,null,false,false,[],false],"anchorshot":[100,"Physical",80,1,false,null,false,false,[],true],"ancientpower":[100,"Special",60,1,false,null,false,false,[],true],"appleacid":[100,"Special",80,1,false,null,false,false,[[100,"boost","{\"spd\":-1}"]],false],"aquacutter":[100,"Physical",70,2,false,null,false,false,[],false],"aquajet":[100,"Physical",40,1,false,null,false,false,[],false],"aquaring":[true,"Status",0,1,false,null,false,false,[],false],"aquastep":[100,"Physical",80,1,false,null,false,false,[],true],"aquatail":[90,"Physical",90,1,false,null,false,false,[],false],"armorcannon":[100,"Special",120,1,false,null,false,false,[],false],"armthrust":[100,"Physical",15,1,false,null,false,true,[],false],"aromatherapy":[true,"Status",0,1,false,null,false,false,[],false],"aromaticmist":[true,"Status",0,1,false,null,false,false,[],false],"assist":[true,"Status",0,1,false,null,false,false,[],false],"assurance":[100,"Physical",60,1,false,null,false,false,[],false],"astonish":[100,"Physical",30,1,false,null,false,false,[[30,"flinch","flinch"]],false],"astralbarrage":[100,"Special",120,1,false,null,false,false,[],false],"attackorder":[100,"Physical",90,2,false,null,false,false,[],false],"attract":[100,"Status",0,1,false,null,false,false,[],false],"aurasphere":[true,"Special",80,1,false,null,false,false,[],false],"aurawheel":[100,"Physical",110,1,false,null,false,false,[],true],"aurorabeam":[100,"Special",65,1,false,null,false,false,[[10,"boost","{\"atk\":-1}"]],false],"auroraveil":[true,"Status",0,1,false,null,false,false,[],false],"autotomize":[true,"Status",0,1,false,null,false,false,[],false],"avalanche":[100,"Physical",60,1,false,null,false,false,[],false],"axekick":[90,"Physical",120,1,false,null,false,false,[[30,"volatileStatus","confusion"]],false],"babydolleyes":[100,"Status",0,1,false,null,false,false,[],false],"baddybad":[95,"Special",80,1,false,null,false,false,[],false],"banefulbunker":[true,"Status",0,1,false,null,false,false,[],false],"barbbarrage":[100,"Physical",60,1,false,null,false,false,[[50,"status","psn"]],false],"barrage":[85,"Physical",15,1,false,null,false,true,[],false],"barrier":[true,"Status",0,1,false,null,false,false,[],false],"batonpass":[true,"Status",0,1,false,null,false,false,[],false],"beakblast":[100,"Physical",100,1,false,null,false,false,[],false],"beatup":[100,"Physical",0,1,false,null,false,false,[],false],"behemothbash":[100,"Physical",100,1,false,null,false,false,[],false],"behemothblade":[100,"Physical",100,1,false,null,false,false,[],false],"belch":[90,"Special",120,1,false,null,false,false,[],false],"bellydrum":[true,"Status",0,1,false,null,false,false,[],false],"bestow":[true,"Status",0,1,false,null,false,false,[],false],"bide":[true,"Physical",0,1,false,null,false,false,[],false],"bind":[85,"Physical",15,1,false,null,false,false,[],false],"bite":[100,"Physical",60,1,false,null,false,false,[[30,"flinch","flinch"]],false],"bitterblade":[100,"Physical",90,1,false,null,false,false,[],false],"bittermalice":[100,"Special",75,1,false,null,false,false,[[100,"boost","{\"atk\":-1}"]],false],"blackholeeclipse":[true,"Physical",1,1,false,null,false,false,[],false],"blastburn":[90,"Special",150,1,false,null,false,false,[],false],"blazekick":[90,"Physical",85,2,false,null,false,false,[[10,"status","brn"]],false],"blazingtorque":[100,"Physical",80,1,false,null,false,false,[[30,"status","brn"]],false],"bleakwindstorm":[80,"Special",100,1,false,null,false,false,[[30,"boost","{\"spe\":-1}"]],false],"blizzard":[70,"Special",110,1,false,null,false,false,[[10,"status","frz"]],false],"block":[true,"Status",0,1,false,null,false,false,[],false],"bloodmoon":[100,"Special",140,1,false,null,false,false,[],false],"bloomdoom":[true,"Physical",1,1,false,null,false,false,[],false],"blueflare":[85,"Special",130,1,false,null,false,false,[[20,"status","brn"]],false],"bodypress":[100,"Physical",80,1,false,null,false,false,[],false],"bodyslam":[100,"Physical",85,1,false,null,false,false,[[30,"status","par"]],false],"boltbeak":[100,"Physical",85,1,false,null,false,false,[],false],"boltstrike":[85,"Physical",130,1,false,null,false,false,[[20,"status","par"]],false],"boneclub":[85,"Physical",65,1,false,null,false,false,[[10,"flinch","flinch"]],false],"bonemerang":[90,"Physical",50,1,false,null,false,true,[],false],"bonerush":[90,"Physical",25,1,false,null,false,true,[],false],"boomburst":[100,"Special",140,1,false,null,false,false,[],false],"bounce":[85,"Physical",85,1,false,null,false,false,[[30,"status","par"]],false],"bouncybubble":[100,"Special",60,1,false,null,false,false,[],false],"branchpoke":[100,"Physical",40,1,false,null,false,false,[],false],"bravebird":[100,"Physical",120,1,false,null,false,false,[],false],"breakingswipe":[100,"Physical",60,1,false,null,false,false,[[100,"boost","{\"atk\":-1}"]],false],"breakneckblitz":[true,"Physical",1,1,false,null,false,false,[],false],"brickbreak":[100,"Physical",75,1,false,null,false,false,[],false],"brine":[100,"Special",65,1,false,null,false,false,[],false],"brutalswing":[100,"Physical",60,1,false,null,false,false,[],false],"bubble":[100,"Special",40,1,false,null,false,false,[[10,"boost","{\"spe\":-1}"]],false],"bubblebeam":[100,"Special",65,1,false,null,false,false,[[10,"boost","{\"spe\":-1}"]],false],"bugbite":[100,"Physical",60,1,false,null,false,false,[],false],"bugbuzz":[100,"Special",90,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"bulkup":[true,"Status",0,1,false,null,false,false,[],false],"bulldoze":[100,"Physical",60,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"bulletpunch":[100,"Physical",40,1,false,null,false,false,[],false],"bulletseed":[100,"Physical",25,1,false,null,false,true,[],false],"burningbulwark":[true,"Status",0,1,false,null,false,false,[],false],"burningjealousy":[100,"Special",70,1,false,null,false,false,[],true],"burnup":[100,"Special",130,1,false,null,false,false,[],false],"buzzybuzz":[100,"Special",60,1,false,null,false,false,[[100,"status","par"]],false],"calmmind":[true,"Status",0,1,false,null,false,false,[],false],"camouflage":[true,"Status",0,1,false,null,false,false,[],false],"captivate":[100,"Status",0,1,false,null,false,false,[],false],"catastropika":[true,"Physical",210,1,false,null,false,false,[],false],"ceaselessedge":[90,"Physical",65,1,false,null,false,false,[],false],"celebrate":[true,"Status",0,1,false,null,false,false,[],false],"charge":[true,"Status",0,1,false,null,false,false,[],false],"chargebeam":[90,"Special",50,1,false,null,false,false,[],true],"charm":[100,"Status",0,1,false,null,false,false,[],false],"chatter":[100,"Special",65,1,false,null,false,false,[[100,"volatileStatus","confusion"]],false],"chillingwater":[100,"Special",50,1,false,null,false,false,[[100,"boost","{\"atk\":-1}"]],false],"chillyreception":[true,"Status",0,1,false,null,false,false,[],false],"chipaway":[100,"Physical",70,1,false,null,false,false,[],false],"chloroblast":[95,"Special",150,1,false,null,false,false,[],false],"circlethrow":[90,"Physical",60,1,false,null,false,false,[],false],"clamp":[85,"Physical",35,1,false,null,false,false,[],false],"clangingscales":[100,"Special",110,1,false,null,false,false,[],false],"clangoroussoul":[100,"Status",0,1,false,null,false,false,[],false],"clangoroussoulblaze":[true,"Special",185,1,false,null,false,false,[],true],"clearsmog":[true,"Special",50,1,false,null,false,false,[],false],"closecombat":[100,"Physical",120,1,false,null,false,false,[],false],"coaching":[true,"Status",0,1,false,null,false,false,[],false],"coil":[true,"Status",0,1,false,null,false,false,[],false],"collisioncourse":[100,"Physical",100,1,false,null,false,false,[],false],"combattorque":[100,"Physical",100,1,false,null,false,false,[[30,"status","par"]],false],"cometpunch":[85,"Physical",18,1,false,null,false,true,[],false],"comeuppance":[100,"Physical",0,1,false,null,true,false,[],false],"confide":[true,"Status",0,1,false,null,false,false,[],false],"confuseray":[100,"Status",0,1,false,null,false,false,[],false],"confusion":[100,"Special",50,1,false,null,false,false,[[10,"volatileStatus","confusion"]],false],"constrict":[100,"Physical",10,1,false,null,false,false,[[10,"boost","{\"spe\":-1}"]],false],"continentalcrush":[true,"Physical",1,1,false,null,false,false,[],false],"conversion":[true,"Status",0,1,false,null,false,false,[],false],"conversion2":[true,"Status",0,1,false,null,false,false,[],false],"copycat":[true,"Status",0,1,false,null,false,false,[],false],"coreenforcer":[100,"Special",100,1,false,null,false,false,[],false],"corkscrewcrash":[true,"Physical",1,1,false,null,false,false,[],false],"corrosivegas":[100,"Status",0,1,false,null,false,false,[],false],"cosmicpower":[true,"Status",0,1,false,null,false,false,[],false],"cottonguard":[true,"Status",0,1,false,null,false,false,[],false],"cottonspore":[100,"Status",0,1,false,null,false,false,[],false],"counter":[100,"Physical",0,1,false,null,true,false,[],false],"courtchange":[100,"Status",0,1,false,null,false,false,[],false],"covet":[100,"Physical",60,1,false,null,false,false,[],false],"crabhammer":[90,"Physical",100,2,false,null,false,false,[],false],"craftyshield":[true,"Status",0,1,false,null,false,false,[],false],"crosschop":[80,"Physical",100,2,false,null,false,false,[],false],"crosspoison":[100,"Physical",70,2,false,null,false,false,[[10,"status","psn"]],false],"crunch":[100,"Physical",80,1,false,null,false,false,[[20,"boost","{\"def\":-1}"]],false],"crushclaw":[95,"Physical",75,1,false,null,false,false,[[50,"boost","{\"def\":-1}"]],false],"crushgrip":[100,"Physical",0,1,false,null,false,false,[],false],"curse":[true,"Status",0,1,false,null,false,false,[],false],"cut":[95,"Physical",50,1,false,null,false,false,[],false],"darkestlariat":[100,"Physical",85,1,false,null,false,false,[],false],"darkpulse":[100,"Special",80,1,false,null,false,false,[[20,"flinch","flinch"]],false],"darkvoid":[50,"Status",0,1,false,"slp",false,false,[],false],"dazzlinggleam":[100,"Special",80,1,false,null,false,false,[],false],"decorate":[true,"Status",0,1,false,null,false,false,[],false],"defendorder":[true,"Status",0,1,false,null,false,false,[],false],"defensecurl":[true,"Status",0,1,false,null,false,false,[],false],"defog":[true,"Status",0,1,false,null,false,false,[],false],"destinybond":[true,"Status",0,1,false,null,false,false,[],false],"detect":[true,"Status",0,1,false,null,false,false,[],false],"devastatingdrake":[true,"Physical",1,1,false,null,false,false,[],false],"diamondstorm":[95,"Physical",100,1,false,null,false,false,[],true],"dig":[100,"Physical",80,1,false,null,false,false,[],false],"direclaw":[100,"Physical",80,1,false,null,false,false,[],true],"disable":[100,"Status",0,1,false,null,false,false,[],false],"disarmingvoice":[true,"Special",40,1,false,null,false,false,[],false],"discharge":[100,"Special",80,1,false,null,false,false,[[30,"status","par"]],false],"dive":[100,"Physical",80,1,false,null,false,false,[],false],"dizzypunch":[100,"Physical",70,1,false,null,false,false,[[20,"volatileStatus","confusion"]],false],"doodle":[100,"Status",0,1,false,null,false,false,[],false],"doomdesire":[100,"Special",140,1,false,null,false,false,[],false],"doubleedge":[100,"Physical",120,1,false,null,false,false,[],false],"doublehit":[90,"Physical",35,1,false,null,false,true,[],false],"doubleironbash":[100,"Physical",60,1,false,null,false,true,[[30,"flinch","flinch"]],false],"doublekick":[100,"Physical",30,1,false,null,false,true,[],false],"doubleshock":[100,"Physical",120,1,false,null,false,false,[],false],"doubleslap":[85,"Physical",15,1,false,null,false,true,[],false],"doubleteam":[true,"Status",0,1,false,null,false,false,[],false],"dracometeor":[90,"Special",130,1,false,null,false,false,[],false],"dragonascent":[100,"Physical",120,1,false,null,false,false,[],false],"dragonbreath":[100,"Special",60,1,false,null,false,false,[[30,"status","par"]],false],"dragoncheer":[true,"Status",0,1,false,null,false,false,[],false],"dragonclaw":[100,"Physical",80,1,false,null,false,false,[],false],"dragondance":[true,"Status",0,1,false,null,false,false,[],false],"dragondarts":[100,"Physical",50,1,false,null,false,true,[],false],"dragonenergy":[100,"Special",150,1,false,null,false,false,[],false],"dragonhammer":[100,"Physical",90,1,false,null,false,false,[],false],"dragonpulse":[100,"Special",85,1,false,null,false,false,[],false],"dragonrage":[100,"Special",0,1,false,null,true,false,[],false],"dragonrush":[75,"Physical",100,1,false,null,false,false,[[20,"flinch","flinch"]],false],"dragontail":[90,"Physical",60,1,false,null,false,false,[],false],"drainingkiss":[100,"Special",50,1,false,null,false,false,[],false],"drainpunch":[100,"Physical",75,1,false,null,false,false,[],false],"dreameater":[100,"Special",100,1,false,null,false,false,[],false],"drillpeck":[100,"Physical",80,1,false,null,false,false,[],false],"drillrun":[95,"Physical",80,2,false,null,false,false,[],false],"drumbeating":[100,"Physical",80,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"dualchop":[90,"Physical",40,1,false,null,false,true,[],false],"dualwingbeat":[90,"Physical",40,1,false,null,false,true,[],false],"dynamaxcannon":[100,"Special",100,1,false,null,false,false,[],false],"dynamicpunch":[50,"Physical",100,1,false,null,false,false,[[100,"volatileStatus","confusion"]],false],"earthpower":[100,"Special",90,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"earthquake":[100,"Physical",100,1,false,null,false,false,[],false],"echoedvoice":[100,"Special",40,1,false,null,false,false,[],false],"eerieimpulse":[100,"Status",0,1,false,null,false,false,[],false],"eeriespell":[100,"Special",80,1,false,null,false,false,[],true],"eggbomb":[75,"Physical",100,1,false,null,false,false,[],false],"electricterrain":[true,"Status",0,1,false,null,false,false,[],false],"electrify":[true,"Status",0,1,false,null,false,false,[],false],"electroball":[100,"Special",0,1,false,null,false,false,[],false],"electrodrift":[100,"Special",100,1,false,null,false,false,[],false],"electroshot":[100,"Special",130,1,false,null,false,false,[],false],"electroweb":[95,"Special",55,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"embargo":[100,"Status",0,1,false,null,false,false,[],false],"ember":[100,"Special",40,1,false,null,false,false,[[10,"status","brn"]],false],"encore":[100,"Status",0,1,false,null,false,false,[],false],"endeavor":[100,"Physical",0,1,false,null,true,false,[],false],"endure":[true,"Status",0,1,false,null,false,false,[],false],"energyball":[100,"Special",90,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"entrainment":[100,"Status",0,1,false,null,false,false,[],false],"eruption":[100,"Special",150,1,false,null,false,false,[],false],"esperwing":[100,"Special",80,2,false,null,false,false,[],true],"eternabeam":[90,"Special",160,1,false,null,false,false,[],false],"expandingforce":[100,"Special",80,1,false,null,false,false,[],false],"explosion":[100,"Physical",250,1,false,null,false,false,[],false],"extrasensory":[100,"Special",80,1,false,null,false,false,[[10,"flinch","flinch"]],false],"extremeevoboost":[true,"Status",0,1,false,null,false,false,[],false],"extremespeed":[100,"Physical",80,1,false,null,false,false,[],false],"facade":[100,"Physical",70,1,false,null,false,false,[],false],"fairylock":[true,"Status",0,1,false,null,false,false,[],false],"fairywind":[100,"Special",40,1,false,null,false,false,[],false],"fakeout":[100,"Physical",40,1,false,null,false,false,[[100,"flinch","flinch"]],false],"faketears":[100,"Status",0,1,false,null,false,false,[],false],"falsesurrender":[true,"Physical",80,1,false,null,false,false,[],false],"falseswipe":[100,"Physical",40,1,false,null,false,false,[],false],"featherdance":[100,"Status",0,1,false,null,false,false,[],false],"feint":[100,"Physical",30,1,false,null,false,false,[],false],"feintattack":[true,"Physical",60,1,false,null,false,false,[],false],"fellstinger":[100,"Physical",50,1,false,null,false,false,[],false],"ficklebeam":[100,"Special",80,1,false,null,false,false,[],false],"fierydance":[100,"Special",80,1,false,null,false,false,[],true],"fierywrath":[100,"Special",90,1,false,null,false,false,[[20,"flinch","flinch"]],false],"filletaway":[true,"Status",0,1,false,null,false,false,[],false],"finalgambit":[100,"Special",0,1,false,null,true,false,[],false],"fireblast":[85,"Special",110,1,false,null,false,false,[[10,"status","brn"]],false],"firefang":[95,"Physical",65,1,false,null,false,false,[[10,"status","brn"],[10,"flinch","flinch"]],false],"firelash":[100,"Physical",80,1,false,null,false,false,[[100,"boost","{\"def\":-1}"]],false],"firepledge":[100,"Special",80,1,false,null,false,false,[],false],"firepunch":[100,"Physical",75,1,false,null,false,false,[[10,"status","brn"]],false],"firespin":[85,"Special",35,1,false,null,false,false,[],false],"firstimpression":[100,"Physical",90,1,false,null,false,false,[],false],"fishiousrend":[100,"Physical",85,1,false,null,false,false,[],false],"fissure":[30,"Physical",0,1,false,null,true,false,[],false],"flail":[100,"Physical",0,1,false,null,false,false,[],false],"flameburst":[100,"Special",70,1,false,null,false,false,[],false],"flamecharge":[100,"Physical",50,1,false,null,false,false,[],true],"flamethrower":[100,"Special",90,1,false,null,false,false,[[10,"status","brn"]],false],"flamewheel":[100,"Physical",60,1,false,null,false,false,[[10,"status","brn"]],false],"flareblitz":[100,"Physical",120,1,false,null,false,false,[[10,"status","brn"]],false],"flash":[100,"Status",0,1,false,null,false,false,[],false],"flashcannon":[100,"Special",80,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"flatter":[100,"Status",0,1,false,null,false,false,[],false],"fleurcannon":[90,"Special",130,1,false,null,false,false,[],false],"fling":[100,"Physical",0,1,false,null,false,false,[],false],"flipturn":[100,"Physical",60,1,false,null,false,false,[],false],"floatyfall":[95,"Physical",90,1,false,null,false,false,[[30,"flinch","flinch"]],false],"floralhealing":[true,"Status",0,1,false,null,false,false,[],false],"flowershield":[true,"Status",0,1,false,null,false,false,[],false],"flowertrick":[true,"Physical",70,1,true,null,false,false,[],false],"fly":[95,"Physical",90,1,false,null,false,false,[],false],"flyingpress":[95,"Physical",100,1,false,null,false,false,[],false],"focusblast":[70,"Special",120,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"focusenergy":[true,"Status",0,1,false,null,false,false,[],false],"focuspunch":[100,"Physical",150,1,false,null,false,false,[],false],"followme":[true,"Status",0,1,false,null,false,false,[],false],"forcepalm":[100,"Physical",60,1,false,null,false,false,[[30,"status","par"]],false],"foresight":[true,"Status",0,1,false,null,false,false,[],false],"forestscurse":[100,"Status",0,1,false,null,false,false,[],false],"foulplay":[100,"Physical",95,1,false,null,false,false,[],false],"freezedry":[100,"Special",70,1,false,null,false,false,[[10,"status","frz"]],false],"freezeshock":[90,"Physical",140,1,false,null,false,false,[[30,"status","par"]],false],"freezingglare":[100,"Special",90,1,false,null,false,false,[[10,"status","frz"]],false],"freezyfrost":[90,"Special",100,1,false,null,false,false,[],false],"frenzyplant":[90,"Special",150,1,false,null,false,false,[],false],"frostbreath":[90,"Special",60,1,true,null,false,false,[],false],"frustration":[100,"Physical",0,1,false,null,false,false,[],false],"furyattack":[85,"Physical",15,1,false,null,false,true,[],false],"furycutter":[95,"Physical",40,1,false,null,false,false,[],false],"furyswipes":[80,"Physical",18,1,false,null,false,true,[],false],"fusionbolt":[100,"Physical",100,1,false,null,false,false,[],false],"fusionflare":[100,"Special",100,1,false,null,false,false,[],false],"futuresight":[100,"Special",120,1,false,null,false,false,[],false],"gastroacid":[100,"Status",0,1,false,null,false,false,[],false],"geargrind":[85,"Physical",50,1,false,null,false,true,[],false],"gearup":[true,"Status",0,1,false,null,false,false,[],false],"genesissupernova":[true,"Special",185,1,false,null,false,false,[],true],"geomancy":[true,"Status",0,1,false,null,false,false,[],false],"gigadrain":[100,"Special",75,1,false,null,false,false,[],false],"gigaimpact":[90,"Physical",150,1,false,null,false,false,[],false],"gigatonhammer":[100,"Physical",160,1,false,null,false,false,[],false],"gigavolthavoc":[true,"Physical",1,1,false,null,false,false,[],false],"glaciallance":[100,"Physical",120,1,false,null,false,false,[],false],"glaciate":[95,"Special",65,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"glaiverush":[100,"Physical",120,1,false,null,false,false,[],false],"glare":[100,"Status",0,1,false,"par",false,false,[],false],"glitzyglow":[95,"Special",80,1,false,null,false,false,[],false],"gmaxbefuddle":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxcannonade":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxcentiferno":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxchistrike":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxcuddle":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxdepletion":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxdrumsolo":[true,"Physical",160,1,false,null,false,false,[],false],"gmaxfinale":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxfireball":[true,"Physical",160,1,false,null,false,false,[],false],"gmaxfoamburst":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxgoldrush":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxgravitas":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxhydrosnipe":[true,"Physical",160,1,false,null,false,false,[],false],"gmaxmalodor":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxmeltdown":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxoneblow":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxrapidflow":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxreplenish":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxresonance":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxsandblast":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxsmite":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxsnooze":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxsteelsurge":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxstonesurge":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxstunshock":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxsweetness":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxtartness":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxterror":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxvinelash":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxvolcalith":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxvoltcrash":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxwildfire":[true,"Physical",10,1,false,null,false,false,[],false],"gmaxwindrage":[true,"Physical",10,1,false,null,false,false,[],false],"grassknot":[100,"Special",0,1,false,null,false,false,[],false],"grasspledge":[100,"Special",80,1,false,null,false,false,[],false],"grasswhistle":[55,"Status",0,1,false,"slp",false,false,[],false],"grassyglide":[100,"Physical",55,1,false,null,false,false,[],false],"grassyterrain":[true,"Status",0,1,false,null,false,false,[],false],"gravapple":[100,"Physical",80,1,false,null,false,false,[[100,"boost","{\"def\":-1}"]],false],"gravity":[true,"Status",0,1,false,null,false,false,[],false],"growl":[100,"Status",0,1,false,null,false,false,[],false],"growth":[true,"Status",0,1,false,null,false,false,[],false],"grudge":[true,"Status",0,1,false,null,false,false,[],false],"guardianofalola":[true,"Special",0,1,false,null,true,false,[],false],"guardsplit":[true,"Status",0,1,false,null,false,false,[],false],"guardswap":[true,"Status",0,1,false,null,false,false,[],false],"guillotine":[30,"Physical",0,1,false,null,true,false,[],false],"gunkshot":[80,"Physical",120,1,false,null,false,false,[[30,"status","psn"]],false],"gust":[100,"Special",40,1,false,null,false,false,[],false],"gyroball":[100,"Physical",0,1,false,null,false,false,[],false],"hail":[true,"Status",0,1,false,null,false,false,[],false],"hammerarm":[90,"Physical",100,1,false,null,false,false,[],false],"happyhour":[true,"Status",0,1,false,null,false,false,[],false],"harden":[true,"Status",0,1,false,null,false,false,[],false],"hardpress":[100,"Physical",0,1,false,null,false,false,[],false],"haze":[true,"Status",0,1,false,null,false,false,[],false],"headbutt":[100,"Physical",70,1,false,null,false,false,[[30,"flinch","flinch"]],false],"headcharge":[100,"Physical",120,1,false,null,false,false,[],false],"headlongrush":[100,"Physical",120,1,false,null,false,false,[],false],"headsmash":[80,"Physical",150,1,false,null,false,false,[],false],"healbell":[true,"Status",0,1,false,null,false,false,[],false],"healblock":[100,"Status",0,1,false,null,false,false,[],false],"healingwish":[true,"Status",0,1,false,null,false,false,[],false],"healorder":[true,"Status",0,1,false,null,false,false,[],false],"healpulse":[true,"Status",0,1,false,null,false,false,[],false],"heartstamp":[100,"Physical",60,1,false,null,false,false,[[30,"flinch","flinch"]],false],"heartswap":[true,"Status",0,1,false,null,false,false,[],false],"heatcrash":[100,"Physical",0,1,false,null,false,false,[],false],"heatwave":[90,"Special",95,1,false,null,false,false,[[10,"status","brn"]],false],"heavyslam":[100,"Physical",0,1,false,null,false,false,[],false],"helpinghand":[true,"Status",0,1,false,null,false,false,[],false],"hex":[100,"Special",65,1,false,null,false,false,[],false],"hiddenpower":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerbug":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerdark":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerdragon":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerelectric":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerfighting":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerfire":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerflying":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerghost":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowergrass":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerground":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerice":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerpoison":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerpsychic":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerrock":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowersteel":[100,"Special",60,1,false,null,false,false,[],false],"hiddenpowerwater":[100,"Special",60,1,false,null,false,false,[],false],"highhorsepower":[95,"Physical",95,1,false,null,false,false,[],false],"highjumpkick":[90,"Physical",130,1,false,null,false,false,[],false],"holdback":[100,"Physical",40,1,false,null,false,false,[],false],"holdhands":[true,"Status",0,1,false,null,false,false,[],false],"honeclaws":[true,"Status",0,1,false,null,false,false,[],false],"hornattack":[100,"Physical",65,1,false,null,false,false,[],false],"horndrill":[30,"Physical",0,1,false,null,true,false,[],false],"hornleech":[100,"Physical",75,1,false,null,false,false,[],false],"howl":[true,"Status",0,1,false,null,false,false,[],false],"hurricane":[70,"Special",110,1,false,null,false,false,[[30,"volatileStatus","confusion"]],false],"hydrocannon":[90,"Special",150,1,false,null,false,false,[],false],"hydropump":[80,"Special",110,1,false,null,false,false,[],false],"hydrosteam":[100,"Special",80,1,false,null,false,false,[],false],"hydrovortex":[true,"Physical",1,1,false,null,false,false,[],false],"hyperbeam":[90,"Special",150,1,false,null,false,false,[],false],"hyperdrill":[100,"Physical",100,1,false,null,false,false,[],false],"hyperfang":[90,"Physical",80,1,false,null,false,false,[[10,"flinch","flinch"]],false],"hyperspacefury":[true,"Physical",100,1,false,null,false,false,[],false],"hyperspacehole":[true,"Special",80,1,false,null,false,false,[],false],"hypervoice":[100,"Special",90,1,false,null,false,false,[],false],"hypnosis":[60,"Status",0,1,false,"slp",false,false,[],false],"iceball":[90,"Physical",30,1,false,null,false,false,[],false],"icebeam":[100,"Special",90,1,false,null,false,false,[[10,"status","frz"]],false],"iceburn":[90,"Special",140,1,false,null,false,false,[[30,"status","brn"]],false],"icefang":[95,"Physical",65,1,false,null,false,false,[[10,"status","frz"],[10,"flinch","flinch"]],false],"icehammer":[90,"Physical",100,1,false,null,false,false,[],false],"icepunch":[100,"Physical",75,1,false,null,false,false,[[10,"status","frz"]],false],"iceshard":[100,"Physical",40,1,false,null,false,false,[],false],"icespinner":[100,"Physical",80,1,false,null,false,false,[],false],"iciclecrash":[90,"Physical",85,1,false,null,false,false,[[30,"flinch","flinch"]],false],"iciclespear":[100,"Physical",25,1,false,null,false,true,[],false],"icywind":[95,"Special",55,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"imprison":[true,"Status",0,1,false,null,false,false,[],false],"incinerate":[100,"Special",60,1,false,null,false,false,[],false],"infernalparade":[100,"Special",60,1,false,null,false,false,[[30,"status","brn"]],false],"inferno":[50,"Special",100,1,false,null,false,false,[[100,"status","brn"]],false],"infernooverdrive":[true,"Physical",1,1,false,null,false,false,[],false],"infestation":[100,"Special",20,1,false,null,false,false,[],false],"ingrain":[true,"Status",0,1,false,null,false,false,[],false],"instruct":[true,"Status",0,1,false,null,false,false,[],false],"iondeluge":[true,"Status",0,1,false,null,false,false,[],false],"irondefense":[true,"Status",0,1,false,null,false,false,[],false],"ironhead":[100,"Physical",80,1,false,null,false,false,[[30,"flinch","flinch"]],false],"irontail":[75,"Physical",100,1,false,null,false,false,[[30,"boost","{\"def\":-1}"]],false],"ivycudgel":[100,"Physical",100,2,false,null,false,false,[],false],"jawlock":[100,"Physical",80,1,false,null,false,false,[],false],"jetpunch":[100,"Physical",60,1,false,null,false,false,[],false],"judgment":[100,"Special",100,1,false,null,false,false,[],false],"jumpkick":[95,"Physical",100,1,false,null,false,false,[],false],"junglehealing":[true,"Status",0,1,false,null,false,false,[],false],"karatechop":[100,"Physical",50,2,false,null,false,false,[],false],"kinesis":[80,"Status",0,1,false,null,false,false,[],false],"kingsshield":[true,"Status",0,1,false,null,false,false,[],false],"knockoff":[100,"Physical",65,1,false,null,false,false,[],false],"kowtowcleave":[true,"Physical",85,1,false,null,false,false,[],false],"landswrath":[100,"Physical",90,1,false,null,false,false,[],false],"laserfocus":[true,"Status",0,1,false,null,false,false,[],false],"lashout":[100,"Physical",75,1,false,null,false,false,[],false],"lastresort":[100,"Physical",140,1,false,null,false,false,[],false],"lastrespects":[100,"Physical",50,1,false,null,false,false,[],false],"lavaplume":[100,"Special",80,1,false,null,false,false,[[30,"status","brn"]],false],"leafage":[100,"Physical",40,1,false,null,false,false,[],false],"leafblade":[100,"Physical",90,2,false,null,false,false,[],false],"leafstorm":[90,"Special",130,1,false,null,false,false,[],false],"leaftornado":[90,"Special",65,1,false,null,false,false,[[50,"boost","{\"accuracy\":-1}"]],false],"leechlife":[100,"Physical",80,1,false,null,false,false,[],false],"leechseed":[90,"Status",0,1,false,null,false,false,[],false],"leer":[100,"Status",0,1,false,null,false,false,[],false],"letssnuggleforever":[true,"Physical",190,1,false,null,false,false,[],false],"lick":[100,"Physical",30,1,false,null,false,false,[[30,"status","par"]],false],"lifedew":[true,"Status",0,1,false,null,false,false,[],false],"lightofruin":[90,"Special",140,1,false,null,false,false,[],false],"lightscreen":[true,"Status",0,1,false,null,false,false,[],false],"lightthatburnsthesky":[true,"Special",200,1,false,null,false,false,[],false],"liquidation":[100,"Physical",85,1,false,null,false,false,[[20,"boost","{\"def\":-1}"]],false],"lockon":[true,"Status",0,1,false,null,false,false,[],false],"lovelykiss":[75,"Status",0,1,false,"slp",false,false,[],false],"lowkick":[100,"Physical",0,1,false,null,false,false,[],false],"lowsweep":[100,"Physical",65,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"luckychant":[true,"Status",0,1,false,null,false,false,[],false],"luminacrash":[100,"Special",80,1,false,null,false,false,[[100,"boost","{\"spd\":-2}"]],false],"lunarblessing":[true,"Status",0,1,false,null,false,false,[],false],"lunardance":[true,"Status",0,1,false,null,false,false,[],false],"lunge":[100,"Physical",80,1,false,null,false,false,[[100,"boost","{\"atk\":-1}"]],false],"lusterpurge":[100,"Special",95,1,false,null,false,false,[[50,"boost","{\"spd\":-1}"]],false],"machpunch":[100,"Physical",40,1,false,null,false,false,[],false],"magicalleaf":[true,"Special",60,1,false,null,false,false,[],false],"magicaltorque":[100,"Physical",100,1,false,null,false,false,[[30,"volatileStatus","confusion"]],false],"magiccoat":[true,"Status",0,1,false,null,false,false,[],false],"magicpowder":[100,"Status",0,1,false,null,false,false,[],false],"magicroom":[true,"Status",0,1,false,null,false,false,[],false],"magmastorm":[75,"Special",100,1,false,null,false,false,[],false],"magnetbomb":[true,"Physical",60,1,false,null,false,false,[],false],"magneticflux":[true,"Status",0,1,false,null,false,false,[],false],"magnetrise":[true,"Status",0,1,false,null,false,false,[],false],"magnitude":[100,"Physical",0,1,false,null,false,false,[],false],"makeitrain":[100,"Special",120,1,false,null,false,false,[],false],"maliciousmoonsault":[true,"Physical",180,1,false,null,false,false,[],false],"malignantchain":[100,"Special",100,1,false,null,false,false,[[50,"status","tox"]],false],"matblock":[true,"Status",0,1,false,null,false,false,[],false],"matchagotcha":[90,"Special",80,1,false,null,false,false,[[20,"status","brn"]],false],"maxairstream":[true,"Physical",10,1,false,null,false,false,[],false],"maxdarkness":[true,"Physical",10,1,false,null,false,false,[],false],"maxflare":[true,"Physical",100,1,false,null,false,false,[],false],"maxflutterby":[true,"Physical",10,1,false,null,false,false,[],false],"maxgeyser":[true,"Physical",10,1,false,null,false,false,[],false],"maxguard":[true,"Status",0,1,false,null,false,false,[],false],"maxhailstorm":[true,"Physical",10,1,false,null,false,false,[],false],"maxknuckle":[true,"Physical",10,1,false,null,false,false,[],false],"maxlightning":[true,"Physical",10,1,false,null,false,false,[],false],"maxmindstorm":[true,"Physical",10,1,false,null,false,false,[],false],"maxooze":[true,"Physical",10,1,false,null,false,false,[],false],"maxovergrowth":[true,"Physical",10,1,false,null,false,false,[],false],"maxphantasm":[true,"Physical",10,1,false,null,false,false,[],false],"maxquake":[true,"Physical",10,1,false,null,false,false,[],false],"maxrockfall":[true,"Physical",10,1,false,null,false,false,[],false],"maxstarfall":[true,"Physical",10,1,false,null,false,false,[],false],"maxsteelspike":[true,"Physical",10,1,false,null,false,false,[],false],"maxstrike":[true,"Physical",10,1,false,null,false,false,[],false],"maxwyrmwind":[true,"Physical",10,1,false,null,false,false,[],false],"meanlook":[true,"Status",0,1,false,null,false,false,[],false],"meditate":[true,"Status",0,1,false,null,false,false,[],false],"mefirst":[true,"Status",0,1,false,null,false,false,[],false],"megadrain":[100,"Special",40,1,false,null,false,false,[],false],"megahorn":[85,"Physical",120,1,false,null,false,false,[],false],"megakick":[75,"Physical",120,1,false,null,false,false,[],false],"megapunch":[85,"Physical",80,1,false,null,false,false,[],false],"memento":[100,"Status",0,1,false,null,false,false,[],false],"menacingmoonrazemaelstrom":[true,"Special",200,1,false,null,false,false,[],false],"metalburst":[100,"Physical",0,1,false,null,true,false,[],false],"metalclaw":[95,"Physical",50,1,false,null,false,false,[],true],"metalsound":[85,"Status",0,1,false,null,false,false,[],false],"meteorassault":[100,"Physical",150,1,false,null,false,false,[],false],"meteorbeam":[90,"Special",120,1,false,null,false,false,[],false],"meteormash":[90,"Physical",90,1,false,null,false,false,[],true],"metronome":[true,"Status",0,1,false,null,false,false,[],false],"mightycleave":[100,"Physical",95,1,false,null,false,false,[],false],"milkdrink":[true,"Status",0,1,false,null,false,false,[],false],"mimic":[true,"Status",0,1,false,null,false,false,[],false],"mindblown":[100,"Special",150,1,false,null,false,false,[],false],"mindreader":[true,"Status",0,1,false,null,false,false,[],false],"minimize":[true,"Status",0,1,false,null,false,false,[],false],"miracleeye":[true,"Status",0,1,false,null,false,false,[],false],"mirrorcoat":[100,"Special",0,1,false,null,true,false,[],false],"mirrormove":[true,"Status",0,1,false,null,false,false,[],false],"mirrorshot":[85,"Special",65,1,false,null,false,false,[[30,"boost","{\"accuracy\":-1}"]],false],"mist":[true,"Status",0,1,false,null,false,false,[],false],"mistball":[100,"Special",95,1,false,null,false,false,[[50,"boost","{\"spa\":-1}"]],false],"mistyexplosion":[100,"Special",100,1,false,null,false,false,[],false],"mistyterrain":[true,"Status",0,1,false,null,false,false,[],false],"moonblast":[100,"Special",95,1,false,null,false,false,[[30,"boost","{\"spa\":-1}"]],false],"moongeistbeam":[100,"Special",100,1,false,null,false,false,[],false],"moonlight":[true,"Status",0,1,false,null,false,false,[],false],"morningsun":[true,"Status",0,1,false,null,false,false,[],false],"mortalspin":[100,"Physical",30,1,false,null,false,false,[[100,"status","psn"]],false],"mountaingale":[85,"Physical",100,1,false,null,false,false,[[30,"flinch","flinch"]],false],"mudbomb":[85,"Special",65,1,false,null,false,false,[[30,"boost","{\"accuracy\":-1}"]],false],"muddywater":[85,"Special",90,1,false,null,false,false,[[30,"boost","{\"accuracy\":-1}"]],false],"mudshot":[95,"Special",55,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"mudslap":[100,"Special",20,1,false,null,false,false,[[100,"boost","{\"accuracy\":-1}"]],false],"mudsport":[true,"Status",0,1,false,null,false,false,[],false],"multiattack":[100,"Physical",120,1,false,null,false,false,[],false],"mysticalfire":[100,"Special",75,1,false,null,false,false,[[100,"boost","{\"spa\":-1}"]],false],"mysticalpower":[90,"Special",70,1,false,null,false,false,[],true],"nastyplot":[true,"Status",0,1,false,null,false,false,[],false],"naturalgift":[100,"Physical",0,1,false,null,false,false,[],false],"naturepower":[true,"Status",0,1,false,null,false,false,[],false],"naturesmadness":[90,"Special",0,1,false,null,true,false,[],false],"needlearm":[100,"Physical",60,1,false,null,false,false,[[30,"flinch","flinch"]],false],"neverendingnightmare":[true,"Physical",1,1,false,null,false,false,[],false],"nightdaze":[95,"Special",85,1,false,null,false,false,[[40,"boost","{\"accuracy\":-1}"]],false],"nightmare":[100,"Status",0,1,false,null,false,false,[],false],"nightshade":[100,"Special",0,1,false,null,true,false,[],false],"nightslash":[100,"Physical",70,2,false,null,false,false,[],false],"nihillight":[100,"Special",100,1,false,null,false,false,[],false],"nobleroar":[100,"Status",0,1,false,null,false,false,[],false],"noretreat":[true,"Status",0,1,false,null,false,false,[],false],"noxioustorque":[100,"Physical",100,1,false,null,false,false,[[30,"status","psn"]],false],"nuzzle":[100,"Physical",20,1,false,null,false,false,[[100,"status","par"]],false],"oblivionwing":[100,"Special",80,1,false,null,false,false,[],false],"obstruct":[100,"Status",0,1,false,null,false,false,[],false],"oceanicoperetta":[true,"Special",195,1,false,null,false,false,[],false],"octazooka":[85,"Special",65,1,false,null,false,false,[[50,"boost","{\"accuracy\":-1}"]],false],"octolock":[100,"Status",0,1,false,null,false,false,[],false],"odorsleuth":[true,"Status",0,1,false,null,false,false,[],false],"ominouswind":[100,"Special",60,1,false,null,false,false,[],true],"orderup":[100,"Physical",80,1,false,null,false,false,[],false],"originpulse":[85,"Special",110,1,false,null,false,false,[],false],"outrage":[100,"Physical",120,1,false,null,false,false,[],false],"overdrive":[100,"Special",80,1,false,null,false,false,[],false],"overheat":[90,"Special",130,1,false,null,false,false,[],false],"painsplit":[true,"Status",0,1,false,null,false,false,[],false],"paraboliccharge":[100,"Special",65,1,false,null,false,false,[],false],"partingshot":[100,"Status",0,1,false,null,false,false,[],false],"payback":[100,"Physical",50,1,false,null,false,false,[],false],"payday":[100,"Physical",40,1,false,null,false,false,[],false],"peck":[100,"Physical",35,1,false,null,false,false,[],false],"perishsong":[true,"Status",0,1,false,null,false,false,[],false],"petalblizzard":[100,"Physical",90,1,false,null,false,false,[],false],"petaldance":[100,"Special",120,1,false,null,false,false,[],false],"phantomforce":[100,"Physical",90,1,false,null,false,false,[],false],"photongeyser":[100,"Special",100,1,false,null,false,false,[],false],"pikapapow":[true,"Special",0,1,false,null,false,false,[],false],"pinmissile":[95,"Physical",25,1,false,null,false,true,[],false],"plasmafists":[100,"Physical",100,1,false,null,false,false,[],false],"playnice":[true,"Status",0,1,false,null,false,false,[],false],"playrough":[90,"Physical",90,1,false,null,false,false,[[10,"boost","{\"atk\":-1}"]],false],"pluck":[100,"Physical",60,1,false,null,false,false,[],false],"poisonfang":[100,"Physical",50,1,false,null,false,false,[[50,"status","tox"]],false],"poisongas":[90,"Status",0,1,false,"psn",false,false,[],false],"poisonjab":[100,"Physical",80,1,false,null,false,false,[[30,"status","psn"]],false],"poisonpowder":[75,"Status",0,1,false,"psn",false,false,[],false],"poisonsting":[100,"Physical",15,1,false,null,false,false,[[30,"status","psn"]],false],"poisontail":[100,"Physical",50,2,false,null,false,false,[[10,"status","psn"]],false],"pollenpuff":[100,"Special",90,1,false,null,false,false,[],false],"poltergeist":[90,"Physical",110,1,false,null,false,false,[],false],"populationbomb":[90,"Physical",20,1,false,null,false,true,[],false],"pounce":[100,"Physical",50,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"pound":[100,"Physical",40,1,false,null,false,false,[],false],"powder":[100,"Status",0,1,false,null,false,false,[],false],"powdersnow":[100,"Special",40,1,false,null,false,false,[[10,"status","frz"]],false],"powergem":[100,"Special",80,1,false,null,false,false,[],false],"powershift":[true,"Status",0,1,false,null,false,false,[],false],"powersplit":[true,"Status",0,1,false,null,false,false,[],false],"powerswap":[true,"Status",0,1,false,null,false,false,[],false],"powertrick":[true,"Status",0,1,false,null,false,false,[],false],"powertrip":[100,"Physical",20,1,false,null,false,false,[],false],"poweruppunch":[100,"Physical",40,1,false,null,false,false,[],true],"powerwhip":[85,"Physical",120,1,false,null,false,false,[],false],"precipiceblades":[85,"Physical",120,1,false,null,false,false,[],false],"present":[90,"Physical",0,1,false,null,false,false,[],false],"prismaticlaser":[100,"Special",160,1,false,null,false,false,[],false],"protect":[true,"Status",0,1,false,null,false,false,[],false],"psybeam":[100,"Special",65,1,false,null,false,false,[[10,"volatileStatus","confusion"]],false],"psyblade":[100,"Physical",80,1,false,null,false,false,[],false],"psychic":[100,"Special",90,1,false,null,false,false,[[10,"boost","{\"spd\":-1}"]],false],"psychicfangs":[100,"Physical",85,1,false,null,false,false,[],false],"psychicnoise":[100,"Special",75,1,false,null,false,false,[[100,"volatileStatus","healblock"]],false],"psychicterrain":[true,"Status",0,1,false,null,false,false,[],false],"psychoboost":[90,"Special",140,1,false,null,false,false,[],false],"psychocut":[100,"Physical",70,2,false,null,false,false,[],false],"psychoshift":[100,"Status",0,1,false,null,false,false,[],false],"psychup":[true,"Status",0,1,false,null,false,false,[],false],"psyshieldbash":[90,"Physical",70,1,false,null,false,false,[],true],"psyshock":[100,"Special",80,1,false,null,false,false,[],false],"psystrike":[100,"Special",100,1,false,null,false,false,[],false],"psywave":[100,"Special",0,1,false,null,true,false,[],false],"pulverizingpancake":[true,"Physical",210,1,false,null,false,false,[],false],"punishment":[100,"Physical",0,1,false,null,false,false,[],false],"purify":[true,"Status",0,1,false,null,false,false,[],false],"pursuit":[100,"Physical",40,1,false,null,false,false,[],false],"pyroball":[90,"Physical",120,1,false,null,false,false,[[10,"status","brn"]],false],"quash":[100,"Status",0,1,false,null,false,false,[],false],"quickattack":[100,"Physical",40,1,false,null,false,false,[],false],"quickguard":[true,"Status",0,1,false,null,false,false,[],false],"quiverdance":[true,"Status",0,1,false,null,false,false,[],false],"rage":[100,"Physical",20,1,false,null,false,false,[],false],"ragefist":[100,"Physical",50,1,false,null,false,false,[],false],"ragepowder":[true,"Status",0,1,false,null,false,false,[],false],"ragingbull":[100,"Physical",90,1,false,null,false,false,[],false],"ragingfury":[100,"Physical",120,1,false,null,false,false,[],false],"raindance":[true,"Status",0,1,false,null,false,false,[],false],"rapidspin":[100,"Physical",50,1,false,null,false,false,[],true],"razorleaf":[95,"Physical",55,2,false,null,false,false,[],false],"razorshell":[95,"Physical",75,1,false,null,false,false,[[50,"boost","{\"def\":-1}"]],false],"razorwind":[100,"Special",80,2,false,null,false,false,[],false],"recover":[true,"Status",0,1,false,null,false,false,[],false],"recycle":[true,"Status",0,1,false,null,false,false,[],false],"reflect":[true,"Status",0,1,false,null,false,false,[],false],"reflecttype":[true,"Status",0,1,false,null,false,false,[],false],"refresh":[true,"Status",0,1,false,null,false,false,[],false],"relicsong":[100,"Special",75,1,false,null,false,false,[[10,"status","slp"]],false],"rest":[true,"Status",0,1,false,null,false,false,[],false],"retaliate":[100,"Physical",70,1,false,null,false,false,[],false],"return":[100,"Physical",0,1,false,null,false,false,[],false],"revelationdance":[100,"Special",90,1,false,null,false,false,[],false],"revenge":[100,"Physical",60,1,false,null,false,false,[],false],"reversal":[100,"Physical",0,1,false,null,false,false,[],false],"revivalblessing":[true,"Status",0,1,false,null,false,false,[],false],"risingvoltage":[100,"Special",70,1,false,null,false,false,[],false],"roar":[true,"Status",0,1,false,null,false,false,[],false],"roaroftime":[90,"Special",150,1,false,null,false,false,[],false],"rockblast":[90,"Physical",25,1,false,null,false,true,[],false],"rockclimb":[85,"Physical",90,1,false,null,false,false,[[20,"volatileStatus","confusion"]],false],"rockpolish":[true,"Status",0,1,false,null,false,false,[],false],"rockslide":[90,"Physical",75,1,false,null,false,false,[[30,"flinch","flinch"]],false],"rocksmash":[100,"Physical",40,1,false,null,false,false,[[50,"boost","{\"def\":-1}"]],false],"rockthrow":[90,"Physical",50,1,false,null,false,false,[],false],"rocktomb":[95,"Physical",60,1,false,null,false,false,[[100,"boost","{\"spe\":-1}"]],false],"rockwrecker":[90,"Physical",150,1,false,null,false,false,[],false],"roleplay":[true,"Status",0,1,false,null,false,false,[],false],"rollingkick":[85,"Physical",60,1,false,null,false,false,[[30,"flinch","flinch"]],false],"rollout":[90,"Physical",30,1,false,null,false,false,[],false],"roost":[true,"Status",0,1,false,null,false,false,[],false],"rototiller":[true,"Status",0,1,false,null,false,false,[],false],"round":[100,"Special",60,1,false,null,false,false,[],false],"ruination":[90,"Special",0,1,false,null,true,false,[],false],"sacredfire":[95,"Physical",100,1,false,null,false,false,[[50,"status","brn"]],false],"sacredsword":[100,"Physical",90,1,false,null,false,false,[],false],"safeguard":[true,"Status",0,1,false,null,false,false,[],false],"saltcure":[100,"Physical",40,1,false,null,false,false,[[100,"volatileStatus","saltcure"]],false],"sandattack":[100,"Status",0,1,false,null,false,false,[],false],"sandsearstorm":[80,"Special",100,1,false,null,false,false,[[20,"status","brn"]],false],"sandstorm":[true,"Status",0,1,false,null,false,false,[],false],"sandtomb":[85,"Physical",35,1,false,null,false,false,[],false],"sappyseed":[90,"Physical",100,1,false,null,false,false,[],false],"savagespinout":[true,"Physical",1,1,false,null,false,false,[],false],"scald":[100,"Special",80,1,false,null,false,false,[[30,"status","brn"]],false],"scaleshot":[90,"Physical",25,1,false,null,false,true,[],false],"scaryface":[100,"Status",0,1,false,null,false,false,[],false],"scorchingsands":[100,"Special",70,1,false,null,false,false,[[30,"status","brn"]],false],"scratch":[100,"Physical",40,1,false,null,false,false,[],false],"screech":[85,"Status",0,1,false,null,false,false,[],false],"searingshot":[100,"Special",100,1,false,null,false,false,[[30,"status","brn"]],false],"searingsunrazesmash":[true,"Physical",200,1,false,null,false,false,[],false],"secretpower":[100,"Physical",70,1,false,null,false,false,[[30,"status","par"]],false],"secretsword":[100,"Special",85,1,false,null,false,false,[],false],"seedbomb":[100,"Physical",80,1,false,null,false,false,[],false],"seedflare":[85,"Special",120,1,false,null,false,false,[[40,"boost","{\"spd\":-2}"]],false],"seismictoss":[100,"Physical",0,1,false,null,true,false,[],false],"selfdestruct":[100,"Physical",200,1,false,null,false,false,[],false],"shadowball":[100,"Special",80,1,false,null,false,false,[[20,"boost","{\"spd\":-1}"]],false],"shadowbone":[100,"Physical",85,1,false,null,false,false,[[20,"boost","{\"def\":-1}"]],false],"shadowclaw":[100,"Physical",70,2,false,null,false,false,[],false],"shadowforce":[100,"Physical",120,1,false,null,false,false,[],false],"shadowpunch":[true,"Physical",60,1,false,null,false,false,[],false],"shadowsneak":[100,"Physical",40,1,false,null,false,false,[],false],"sharpen":[true,"Status",0,1,false,null,false,false,[],false],"shatteredpsyche":[true,"Physical",1,1,false,null,false,false,[],false],"shedtail":[true,"Status",0,1,false,null,false,false,[],false],"sheercold":[30,"Special",0,1,false,null,true,false,[],false],"shellsidearm":[100,"Special",90,1,false,null,false,false,[[20,"status","psn"]],false],"shellsmash":[true,"Status",0,1,false,null,false,false,[],false],"shelltrap":[100,"Special",150,1,false,null,false,false,[],false],"shelter":[true,"Status",0,1,false,null,false,false,[],false],"shiftgear":[true,"Status",0,1,false,null,false,false,[],false],"shockwave":[true,"Special",60,1,false,null,false,false,[],false],"shoreup":[true,"Status",0,1,false,null,false,false,[],false],"signalbeam":[100,"Special",75,1,false,null,false,false,[[10,"volatileStatus","confusion"]],false],"silktrap":[true,"Status",0,1,false,null,false,false,[],false],"silverwind":[100,"Special",60,1,false,null,false,false,[],true],"simplebeam":[100,"Status",0,1,false,null,false,false,[],false],"sing":[55,"Status",0,1,false,"slp",false,false,[],false],"sinisterarrowraid":[true,"Physical",180,1,false,null,false,false,[],false],"sizzlyslide":[100,"Physical",60,1,false,null,false,false,[[100,"status","brn"]],false],"sketch":[true,"Status",0,1,false,null,false,false,[],false],"skillswap":[true,"Status",0,1,false,null,false,false,[],false],"skittersmack":[90,"Physical",70,1,false,null,false,false,[[100,"boost","{\"spa\":-1}"]],false],"skullbash":[100,"Physical",130,1,false,null,false,false,[],false],"skyattack":[90,"Physical",140,2,false,null,false,false,[[30,"flinch","flinch"]],false],"skydrop":[100,"Physical",60,1,false,null,false,false,[],false],"skyuppercut":[90,"Physical",85,1,false,null,false,false,[],false],"slackoff":[true,"Status",0,1,false,null,false,false,[],false],"slam":[75,"Physical",80,1,false,null,false,false,[],false],"slash":[100,"Physical",70,2,false,null,false,false,[],false],"sleeppowder":[75,"Status",0,1,false,"slp",false,false,[],false],"sleeptalk":[true,"Status",0,1,false,null,false,false,[],false],"sludge":[100,"Special",65,1,false,null,false,false,[[30,"status","psn"]],false],"sludgebomb":[100,"Special",90,1,false,null,false,false,[[30,"status","psn"]],false],"sludgewave":[100,"Special",95,1,false,null,false,false,[[10,"status","psn"]],false],"smackdown":[100,"Physical",50,1,false,null,false,false,[],false],"smartstrike":[true,"Physical",70,1,false,null,false,false,[],false],"smellingsalts":[100,"Physical",70,1,false,null,false,false,[],false],"smog":[70,"Special",30,1,false,null,false,false,[[40,"status","psn"]],false],"smokescreen":[100,"Status",0,1,false,null,false,false,[],false],"snaptrap":[100,"Physical",35,1,false,null,false,false,[],false],"snarl":[95,"Special",55,1,false,null,false,false,[[100,"boost","{\"spa\":-1}"]],false],"snatch":[true,"Status",0,1,false,null,false,false,[],false],"snipeshot":[100,"Special",80,2,false,null,false,false,[],false],"snore":[100,"Special",50,1,false,null,false,false,[[30,"flinch","flinch"]],false],"snowscape":[true,"Status",0,1,false,null,false,false,[],false],"soak":[100,"Status",0,1,false,null,false,false,[],false],"softboiled":[true,"Status",0,1,false,null,false,false,[],false],"solarbeam":[100,"Special",120,1,false,null,false,false,[],false],"solarblade":[100,"Physical",125,1,false,null,false,false,[],false],"sonicboom":[90,"Special",0,1,false,null,true,false,[],false],"soulstealing7starstrike":[true,"Physical",195,1,false,null,false,false,[],false],"spacialrend":[95,"Special",100,2,false,null,false,false,[],false],"spark":[100,"Physical",65,1,false,null,false,false,[[30,"status","par"]],false],"sparklingaria":[100,"Special",90,1,false,null,false,false,[[100,"volatileStatus","sparklingaria"]],false],"sparklyswirl":[85,"Special",120,1,false,null,false,false,[],false],"spectralthief":[100,"Physical",90,1,false,null,false,false,[],false],"speedswap":[true,"Status",0,1,false,null,false,false,[],false],"spicyextract":[true,"Status",0,1,false,null,false,false,[],false],"spiderweb":[true,"Status",0,1,false,null,false,false,[],false],"spikecannon":[100,"Physical",20,1,false,null,false,true,[],false],"spikes":[true,"Status",0,1,false,null,false,false,[],false],"spikyshield":[true,"Status",0,1,false,null,false,false,[],false],"spinout":[100,"Physical",100,1,false,null,false,false,[],false],"spiritbreak":[100,"Physical",75,1,false,null,false,false,[[100,"boost","{\"spa\":-1}"]],false],"spiritshackle":[100,"Physical",80,1,false,null,false,false,[],true],"spite":[100,"Status",0,1,false,null,false,false,[],false],"spitup":[100,"Special",0,1,false,null,false,false,[],false],"splash":[true,"Status",0,1,false,null,false,false,[],false],"splinteredstormshards":[true,"Physical",190,1,false,null,false,false,[],false],"splishysplash":[100,"Special",90,1,false,null,false,false,[[30,"status","par"]],false],"spore":[100,"Status",0,1,false,"slp",false,false,[],false],"spotlight":[true,"Status",0,1,false,null,false,false,[],false],"springtidestorm":[80,"Special",100,1,false,null,false,false,[[30,"boost","{\"atk\":-1}"]],false],"stealthrock":[true,"Status",0,1,false,null,false,false,[],false],"steameruption":[95,"Special",110,1,false,null,false,false,[[30,"status","brn"]],false],"steamroller":[100,"Physical",65,1,false,null,false,false,[[30,"flinch","flinch"]],false],"steelbeam":[95,"Special",140,1,false,null,false,false,[],false],"steelroller":[100,"Physical",130,1,false,null,false,false,[],false],"steelwing":[90,"Physical",70,1,false,null,false,false,[],true],"stickyweb":[true,"Status",0,1,false,null,false,false,[],false],"stockpile":[true,"Status",0,1,false,null,false,false,[],false],"stokedsparksurfer":[true,"Special",175,1,false,null,false,false,[[100,"status","par"]],false],"stomp":[100,"Physical",65,1,false,null,false,false,[[30,"flinch","flinch"]],false],"stompingtantrum":[100,"Physical",75,1,false,null,false,false,[],false],"stoneaxe":[90,"Physical",65,1,false,null,false,false,[],false],"stoneedge":[80,"Physical",100,2,false,null,false,false,[],false],"storedpower":[100,"Special",20,1,false,null,false,false,[],false],"stormthrow":[100,"Physical",60,1,true,null,false,false,[],false],"strangesteam":[95,"Special",90,1,false,null,false,false,[[20,"volatileStatus","confusion"]],false],"strength":[100,"Physical",80,1,false,null,false,false,[],false],"strengthsap":[100,"Status",0,1,false,null,false,false,[],false],"stringshot":[95,"Status",0,1,false,null,false,false,[],false],"struggle":[true,"Physical",50,1,false,null,false,false,[],false],"strugglebug":[100,"Special",50,1,false,null,false,false,[[100,"boost","{\"spa\":-1}"]],false],"stuffcheeks":[true,"Status",0,1,false,null,false,false,[],false],"stunspore":[75,"Status",0,1,false,"par",false,false,[],false],"submission":[80,"Physical",80,1,false,null,false,false,[],false],"substitute":[true,"Status",0,1,false,null,false,false,[],false],"subzeroslammer":[true,"Physical",1,1,false,null,false,false,[],false],"suckerpunch":[100,"Physical",70,1,false,null,false,false,[],false],"sunnyday":[true,"Status",0,1,false,null,false,false,[],false],"sunsteelstrike":[100,"Physical",100,1,false,null,false,false,[],false],"supercellslam":[95,"Physical",100,1,false,null,false,false,[],false],"superfang":[90,"Physical",0,1,false,null,true,false,[],false],"superpower":[100,"Physical",120,1,false,null,false,false,[],false],"supersonic":[55,"Status",0,1,false,null,false,false,[],false],"supersonicskystrike":[true,"Physical",1,1,false,null,false,false,[],false],"surf":[100,"Special",90,1,false,null,false,false,[],false],"surgingstrikes":[100,"Physical",25,1,true,null,false,true,[],false],"swagger":[85,"Status",0,1,false,null,false,false,[],false],"swallow":[true,"Status",0,1,false,null,false,false,[],false],"sweetkiss":[75,"Status",0,1,false,null,false,false,[],false],"sweetscent":[100,"Status",0,1,false,null,false,false,[],false],"swift":[true,"Special",60,1,false,null,false,false,[],false],"switcheroo":[100,"Status",0,1,false,null,false,false,[],false],"swordsdance":[true,"Status",0,1,false,null,false,false,[],false],"synchronoise":[100,"Special",120,1,false,null,false,false,[],false],"synthesis":[true,"Status",0,1,false,null,false,false,[],false],"syrupbomb":[85,"Special",60,1,false,null,false,false,[[100,"volatileStatus","syrupbomb"]],false],"tachyoncutter":[true,"Special",50,1,false,null,false,true,[],false],"tackle":[100,"Physical",40,1,false,null,false,false,[],false],"tailglow":[true,"Status",0,1,false,null,false,false,[],false],"tailslap":[85,"Physical",25,1,false,null,false,true,[],false],"tailwhip":[100,"Status",0,1,false,null,false,false,[],false],"tailwind":[true,"Status",0,1,false,null,false,false,[],false],"takedown":[85,"Physical",90,1,false,null,false,false,[],false],"takeheart":[true,"Status",0,1,false,null,false,false,[],false],"tarshot":[100,"Status",0,1,false,null,false,false,[],false],"taunt":[100,"Status",0,1,false,null,false,false,[],false],"tearfullook":[true,"Status",0,1,false,null,false,false,[],false],"teatime":[true,"Status",0,1,false,null,false,false,[],false],"technoblast":[100,"Special",120,1,false,null,false,false,[],false],"tectonicrage":[true,"Physical",1,1,false,null,false,false,[],false],"teeterdance":[100,"Status",0,1,false,null,false,false,[],false],"telekinesis":[true,"Status",0,1,false,null,false,false,[],false],"teleport":[true,"Status",0,1,false,null,false,false,[],false],"temperflare":[100,"Physical",75,1,false,null,false,false,[],false],"terablast":[100,"Special",80,1,false,null,false,false,[],false],"terastarstorm":[100,"Special",120,1,false,null,false,false,[],false],"terrainpulse":[100,"Special",50,1,false,null,false,false,[],false],"thief":[100,"Physical",60,1,false,null,false,false,[],false],"thousandarrows":[100,"Physical",90,1,false,null,false,false,[],false],"thousandwaves":[100,"Physical",90,1,false,null,false,false,[],false],"thrash":[100,"Physical",120,1,false,null,false,false,[],false],"throatchop":[100,"Physical",80,1,false,null,false,false,[],true],"thunder":[70,"Special",110,1,false,null,false,false,[[30,"status","par"]],false],"thunderbolt":[100,"Special",90,1,false,null,false,false,[[10,"status","par"]],false],"thundercage":[90,"Special",80,1,false,null,false,false,[],false],"thunderclap":[100,"Special",70,1,false,null,false,false,[],false],"thunderfang":[95,"Physical",65,1,false,null,false,false,[[10,"status","par"],[10,"flinch","flinch"]],false],"thunderouskick":[100,"Physical",90,1,false,null,false,false,[[100,"boost","{\"def\":-1}"]],false],"thunderpunch":[100,"Physical",75,1,false,null,false,false,[[10,"status","par"]],false],"thundershock":[100,"Special",40,1,false,null,false,false,[[10,"status","par"]],false],"thunderwave":[90,"Status",0,1,false,"par",false,false,[],false],"tickle":[100,"Status",0,1,false,null,false,false,[],false],"tidyup":[true,"Status",0,1,false,null,false,false,[],false],"topsyturvy":[true,"Status",0,1,false,null,false,false,[],false],"torchsong":[100,"Special",80,1,false,null,false,false,[],true],"torment":[100,"Status",0,1,false,null,false,false,[],false],"toxic":[90,"Status",0,1,false,"tox",false,false,[],false],"toxicspikes":[true,"Status",0,1,false,null,false,false,[],false],"toxicthread":[100,"Status",0,1,false,"psn",false,false,[],false],"trailblaze":[100,"Physical",50,1,false,null,false,false,[],true],"transform":[true,"Status",0,1,false,null,false,false,[],false],"triattack":[100,"Special",80,1,false,null,false,false,[[20,"status-group","brn|frz|par"]],false],"trick":[100,"Status",0,1,false,null,false,false,[],false],"trickortreat":[100,"Status",0,1,false,null,false,false,[],false],"trickroom":[true,"Status",0,1,false,null,false,false,[],false],"triplearrows":[100,"Physical",90,2,false,null,false,false,[[50,"boost","{\"def\":-1}"],[30,"flinch","flinch"]],false],"tripleaxel":[90,"Physical",20,1,false,null,false,true,[],false],"tripledive":[95,"Physical",30,1,false,null,false,true,[],false],"triplekick":[90,"Physical",10,1,false,null,false,true,[],false],"tropkick":[100,"Physical",70,1,false,null,false,false,[[100,"boost","{\"atk\":-1}"]],false],"trumpcard":[true,"Special",0,1,false,null,false,false,[],false],"twinbeam":[100,"Special",40,1,false,null,false,true,[],false],"twineedle":[100,"Physical",25,1,false,null,false,true,[[20,"status","psn"]],false],"twinkletackle":[true,"Physical",1,1,false,null,false,false,[],false],"twister":[100,"Special",40,1,false,null,false,false,[[20,"flinch","flinch"]],false],"upperhand":[100,"Physical",65,1,false,null,false,false,[[100,"flinch","flinch"]],false],"uproar":[100,"Special",90,1,false,null,false,false,[],false],"uturn":[100,"Physical",70,1,false,null,false,false,[],false],"vacuumwave":[100,"Special",40,1,false,null,false,false,[],false],"vcreate":[95,"Physical",180,1,false,null,false,false,[],false],"veeveevolley":[true,"Physical",0,1,false,null,false,false,[],false],"venomdrench":[100,"Status",0,1,false,null,false,false,[],false],"venoshock":[100,"Special",65,1,false,null,false,false,[],false],"victorydance":[true,"Status",0,1,false,null,false,false,[],false],"vinewhip":[100,"Physical",45,1,false,null,false,false,[],false],"visegrip":[100,"Physical",55,1,false,null,false,false,[],false],"vitalthrow":[true,"Physical",70,1,false,null,false,false,[],false],"voltswitch":[100,"Special",70,1,false,null,false,false,[],false],"volttackle":[100,"Physical",120,1,false,null,false,false,[[10,"status","par"]],false],"wakeupslap":[100,"Physical",70,1,false,null,false,false,[],false],"waterfall":[100,"Physical",80,1,false,null,false,false,[[20,"flinch","flinch"]],false],"watergun":[100,"Special",40,1,false,null,false,false,[],false],"waterpledge":[100,"Special",80,1,false,null,false,false,[],false],"waterpulse":[100,"Special",60,1,false,null,false,false,[[20,"volatileStatus","confusion"]],false],"watershuriken":[100,"Special",15,1,false,null,false,true,[],false],"watersport":[true,"Status",0,1,false,null,false,false,[],false],"waterspout":[100,"Special",150,1,false,null,false,false,[],false],"wavecrash":[100,"Physical",120,1,false,null,false,false,[],false],"weatherball":[100,"Special",50,1,false,null,false,false,[],false],"whirlpool":[85,"Special",35,1,false,null,false,false,[],false],"whirlwind":[true,"Status",0,1,false,null,false,false,[],false],"wickedblow":[100,"Physical",75,1,true,null,false,false,[],false],"wickedtorque":[100,"Physical",80,1,false,null,false,false,[[10,"status","slp"]],false],"wideguard":[true,"Status",0,1,false,null,false,false,[],false],"wildboltstorm":[80,"Special",100,1,false,null,false,false,[[20,"status","par"]],false],"wildcharge":[100,"Physical",90,1,false,null,false,false,[],false],"willowisp":[85,"Status",0,1,false,"brn",false,false,[],false],"wingattack":[100,"Physical",60,1,false,null,false,false,[],false],"wish":[true,"Status",0,1,false,null,false,false,[],false],"withdraw":[true,"Status",0,1,false,null,false,false,[],false],"wonderroom":[true,"Status",0,1,false,null,false,false,[],false],"woodhammer":[100,"Physical",120,1,false,null,false,false,[],false],"workup":[true,"Status",0,1,false,null,false,false,[],false],"worryseed":[100,"Status",0,1,false,null,false,false,[],false],"wrap":[90,"Physical",15,1,false,null,false,false,[],false],"wringout":[100,"Special",0,1,false,null,false,false,[],false],"xscissor":[100,"Physical",80,1,false,null,false,false,[],false],"yawn":[true,"Status",0,1,false,null,false,false,[],false],"zapcannon":[50,"Special",120,1,false,null,false,false,[[100,"status","par"]],false],"zenheadbutt":[90,"Physical",80,1,false,null,false,false,[[20,"flinch","flinch"]],false],"zingzap":[100,"Physical",80,1,false,null,false,false,[[30,"flinch","flinch"]],false],"zippyzap":[100,"Physical",80,1,false,null,false,false,[],true],"paleowave":[100,"Special",85,1,false,null,false,false,[[20,"boost","{\"atk\":-1}"]],false],"shadowstrike":[95,"Physical",80,1,false,null,false,false,[[50,"boost","{\"def\":-1}"]],false],"polarflare":[100,"Special",75,1,false,null,false,false,[[10,"status","frz"]],false]};
  // END RNG REFERENCE
  // Candidate native abilities, not revealed abilities. Pinned to same revision.
  const RNG_NATIVE_ABILITIES={"bulbasaur":["overgrow","chlorophyll"],"ivysaur":["overgrow","chlorophyll"],"venusaur":["overgrow","chlorophyll"],"venusaurmega":["thickfat"],"venusaurgmax":["overgrow","chlorophyll"],"charmander":["blaze","solarpower"],"charmeleon":["blaze","solarpower"],"charizard":["blaze","solarpower"],"charizardmegax":["toughclaws"],"charizardmegay":["drought"],"charizardgmax":["blaze","solarpower"],"squirtle":["torrent","raindish"],"wartortle":["torrent","raindish"],"blastoise":["torrent","raindish"],"blastoisemega":["megalauncher"],"blastoisegmax":["torrent","raindish"],"caterpie":["shielddust","runaway"],"metapod":["shedskin"],"butterfree":["compoundeyes","tintedlens"],"butterfreegmax":["compoundeyes","tintedlens"],"weedle":["shielddust","runaway"],"kakuna":["shedskin"],"beedrill":["swarm","sniper"],"beedrillmega":["adaptability"],"pidgey":["keeneye","tangledfeet","bigpecks"],"pidgeotto":["keeneye","tangledfeet","bigpecks"],"pidgeot":["keeneye","tangledfeet","bigpecks"],"pidgeotmega":["noguard"],"rattata":["runaway","guts","hustle"],"rattataalola":["gluttony","hustle","thickfat"],"raticate":["runaway","guts","hustle"],"raticatealola":["gluttony","hustle","thickfat"],"raticatealolatotem":["thickfat"],"spearow":["keeneye","sniper"],"fearow":["keeneye","sniper"],"ekans":["intimidate","shedskin","unnerve"],"arbok":["intimidate","shedskin","unnerve"],"pikachu":["static","lightningrod"],"pikachucosplay":["lightningrod"],"pikachurockstar":["lightningrod"],"pikachubelle":["lightningrod"],"pikachupopstar":["lightningrod"],"pikachuphd":["lightningrod"],"pikachulibre":["lightningrod"],"pikachuoriginal":["static","lightningrod"],"pikachuhoenn":["static","lightningrod"],"pikachusinnoh":["static","lightningrod"],"pikachuunova":["static","lightningrod"],"pikachukalos":["static","lightningrod"],"pikachualola":["static","lightningrod"],"pikachupartner":["static","lightningrod"],"pikachustarter":["static","lightningrod"],"pikachugmax":["static","lightningrod"],"pikachuworld":["static","lightningrod"],"raichu":["static","lightningrod"],"raichualola":["surgesurfer"],"raichumegax":["electricsurge"],"raichumegay":["noguard"],"sandshrew":["sandveil","sandrush"],"sandshrewalola":["snowcloak","slushrush"],"sandslash":["sandveil","sandrush"],"sandslashalola":["snowcloak","slushrush"],"nidoranf":["poisonpoint","rivalry","hustle"],"nidorina":["poisonpoint","rivalry","hustle"],"nidoqueen":["poisonpoint","rivalry","sheerforce"],"nidoranm":["poisonpoint","rivalry","hustle"],"nidorino":["poisonpoint","rivalry","hustle"],"nidoking":["poisonpoint","rivalry","sheerforce"],"clefairy":["cutecharm","magicguard","friendguard"],"clefable":["cutecharm","magicguard","unaware"],"clefablemega":["magicbounce"],"vulpix":["flashfire","drought"],"vulpixalola":["snowcloak","snowwarning"],"ninetales":["flashfire","drought"],"ninetalesalola":["snowcloak","snowwarning"],"jigglypuff":["cutecharm","competitive","friendguard"],"wigglytuff":["cutecharm","competitive","frisk"],"zubat":["innerfocus","infiltrator"],"golbat":["innerfocus","infiltrator"],"oddish":["chlorophyll","runaway"],"gloom":["chlorophyll","stench"],"vileplume":["chlorophyll","effectspore"],"paras":["effectspore","dryskin","damp"],"parasect":["effectspore","dryskin","damp"],"venonat":["compoundeyes","tintedlens","runaway"],"venomoth":["shielddust","tintedlens","wonderskin"],"diglett":["sandveil","arenatrap","sandforce"],"diglettalola":["sandveil","tanglinghair","sandforce"],"dugtrio":["sandveil","arenatrap","sandforce"],"dugtrioalola":["sandveil","tanglinghair","sandforce"],"meowth":["pickup","technician","unnerve"],"meowthalola":["pickup","technician","rattled"],"meowthgalar":["pickup","toughclaws","unnerve"],"meowthgmax":["pickup","technician","unnerve"],"persian":["limber","technician","unnerve"],"persianalola":["furcoat","technician","rattled"],"psyduck":["damp","cloudnine","swiftswim"],"golduck":["damp","cloudnine","swiftswim"],"mankey":["vitalspirit","angerpoint","defiant"],"primeape":["vitalspirit","angerpoint","defiant"],"growlithe":["intimidate","flashfire","justified"],"growlithehisui":["intimidate","flashfire","rockhead"],"arcanine":["intimidate","flashfire","justified"],"arcaninehisui":["intimidate","flashfire","rockhead"],"poliwag":["waterabsorb","damp","swiftswim"],"poliwhirl":["waterabsorb","damp","swiftswim"],"poliwrath":["waterabsorb","damp","swiftswim"],"abra":["synchronize","innerfocus","magicguard"],"kadabra":["synchronize","innerfocus","magicguard"],"alakazam":["synchronize","innerfocus","magicguard"],"alakazammega":["trace"],"machop":["guts","noguard","steadfast"],"machoke":["guts","noguard","steadfast"],"machamp":["guts","noguard","steadfast"],"machampgmax":["guts","noguard","steadfast"],"bellsprout":["chlorophyll","gluttony"],"weepinbell":["chlorophyll","gluttony"],"victreebel":["chlorophyll","gluttony"],"victreebelmega":["innardsout"],"tentacool":["clearbody","liquidooze","raindish"],"tentacruel":["clearbody","liquidooze","raindish"],"geodude":["rockhead","sturdy","sandveil"],"geodudealola":["magnetpull","sturdy","galvanize"],"graveler":["rockhead","sturdy","sandveil"],"graveleralola":["magnetpull","sturdy","galvanize"],"golem":["rockhead","sturdy","sandveil"],"golemalola":["magnetpull","sturdy","galvanize"],"ponyta":["runaway","flashfire","flamebody"],"ponytagalar":["runaway","pastelveil","anticipation"],"rapidash":["runaway","flashfire","flamebody"],"rapidashgalar":["runaway","pastelveil","anticipation"],"slowpoke":["oblivious","owntempo","regenerator"],"slowpokegalar":["gluttony","owntempo","regenerator"],"slowbro":["oblivious","owntempo","regenerator"],"slowbromega":["shellarmor"],"slowbrogalar":["quickdraw","owntempo","regenerator"],"magnemite":["magnetpull","sturdy","analytic"],"magneton":["magnetpull","sturdy","analytic"],"farfetchd":["keeneye","innerfocus","defiant"],"farfetchdgalar":["steadfast","scrappy"],"doduo":["runaway","earlybird","tangledfeet"],"dodrio":["runaway","earlybird","tangledfeet"],"seel":["thickfat","hydration","icebody"],"dewgong":["thickfat","hydration","icebody"],"grimer":["stench","stickyhold","poisontouch"],"grimeralola":["poisontouch","gluttony","powerofalchemy"],"muk":["stench","stickyhold","poisontouch"],"mukalola":["poisontouch","gluttony","powerofalchemy"],"shellder":["shellarmor","skilllink","overcoat"],"cloyster":["shellarmor","skilllink","overcoat"],"gastly":["levitate"],"haunter":["levitate"],"gengar":["cursedbody"],"gengarmega":["shadowtag"],"gengargmax":["cursedbody"],"onix":["rockhead","sturdy","weakarmor"],"drowzee":["insomnia","forewarn","innerfocus"],"hypno":["insomnia","forewarn","innerfocus"],"krabby":["hypercutter","shellarmor","sheerforce"],"kingler":["hypercutter","shellarmor","sheerforce"],"kinglergmax":["hypercutter","shellarmor","sheerforce"],"voltorb":["soundproof","static","aftermath"],"voltorbhisui":["soundproof","static","aftermath"],"electrode":["soundproof","static","aftermath"],"electrodehisui":["soundproof","static","aftermath"],"exeggcute":["chlorophyll","harvest"],"exeggutor":["chlorophyll","harvest"],"exeggutoralola":["frisk","harvest"],"cubone":["rockhead","lightningrod","battlearmor"],"marowak":["rockhead","lightningrod","battlearmor"],"marowakalola":["cursedbody","lightningrod","rockhead"],"marowakalolatotem":["rockhead"],"hitmonlee":["limber","reckless","unburden"],"hitmonchan":["keeneye","ironfist","innerfocus"],"lickitung":["owntempo","oblivious","cloudnine"],"koffing":["levitate","neutralizinggas","stench"],"weezing":["levitate","neutralizinggas","stench"],"weezinggalar":["levitate","neutralizinggas","mistysurge"],"rhyhorn":["lightningrod","rockhead","reckless"],"rhydon":["lightningrod","rockhead","reckless"],"chansey":["naturalcure","serenegrace","healer"],"tangela":["chlorophyll","leafguard","regenerator"],"kangaskhan":["earlybird","scrappy","innerfocus"],"kangaskhanmega":["parentalbond"],"horsea":["swiftswim","sniper","damp"],"seadra":["poisonpoint","sniper","damp"],"goldeen":["swiftswim","waterveil","lightningrod"],"seaking":["swiftswim","waterveil","lightningrod"],"staryu":["illuminate","naturalcure","analytic"],"starmie":["illuminate","naturalcure","analytic"],"starmiemega":["hugepower"],"mrmime":["soundproof","filter","technician"],"mrmimegalar":["vitalspirit","screencleaner","icebody"],"scyther":["swarm","technician","steadfast"],"jynx":["oblivious","forewarn","dryskin"],"electabuzz":["static","vitalspirit"],"magmar":["flamebody","vitalspirit"],"pinsir":["hypercutter","moldbreaker","moxie"],"pinsirmega":["aerilate"],"tauros":["intimidate","angerpoint","sheerforce"],"taurospaldeacombat":["intimidate","angerpoint","cudchew"],"taurospaldeablaze":["intimidate","angerpoint","cudchew"],"taurospaldeaaqua":["intimidate","angerpoint","cudchew"],"magikarp":["swiftswim","rattled"],"gyarados":["intimidate","moxie"],"gyaradosmega":["moldbreaker"],"lapras":["waterabsorb","shellarmor","hydration"],"laprasgmax":["waterabsorb","shellarmor","hydration"],"ditto":["limber","imposter"],"eevee":["runaway","adaptability","anticipation"],"eeveestarter":["runaway","adaptability","anticipation"],"eeveegmax":["runaway","adaptability","anticipation"],"vaporeon":["waterabsorb","hydration"],"jolteon":["voltabsorb","quickfeet"],"flareon":["flashfire","guts"],"porygon":["trace","download","analytic"],"omanyte":["swiftswim","shellarmor","weakarmor"],"omastar":["swiftswim","shellarmor","weakarmor"],"kabuto":["swiftswim","battlearmor","weakarmor"],"kabutops":["swiftswim","battlearmor","weakarmor"],"aerodactyl":["rockhead","pressure","unnerve"],"aerodactylmega":["toughclaws"],"snorlax":["immunity","thickfat","gluttony"],"snorlaxgmax":["immunity","thickfat","gluttony"],"articuno":["pressure","snowcloak"],"articunogalar":["competitive"],"zapdos":["pressure","static"],"zapdosgalar":["defiant"],"moltres":["pressure","flamebody"],"moltresgalar":["berserk"],"dratini":["shedskin","marvelscale"],"dragonair":["shedskin","marvelscale"],"dragonite":["innerfocus","multiscale"],"dragonitemega":["multiscale"],"mewtwo":["pressure","unnerve"],"mewtwomegax":["steadfast"],"mewtwomegay":["insomnia"],"mew":["synchronize"],"chikorita":["overgrow","leafguard"],"bayleef":["overgrow","leafguard"],"meganium":["overgrow","leafguard"],"meganiummega":["megasol"],"cyndaquil":["blaze","flashfire"],"quilava":["blaze","flashfire"],"typhlosion":["blaze","flashfire"],"typhlosionhisui":["blaze","frisk"],"totodile":["torrent","sheerforce"],"croconaw":["torrent","sheerforce"],"feraligatr":["torrent","sheerforce"],"feraligatrmega":["dragonize"],"sentret":["runaway","keeneye","frisk"],"furret":["runaway","keeneye","frisk"],"hoothoot":["insomnia","keeneye","tintedlens"],"noctowl":["insomnia","keeneye","tintedlens"],"ledyba":["swarm","earlybird","rattled"],"ledian":["swarm","earlybird","ironfist"],"spinarak":["swarm","insomnia","sniper"],"ariados":["swarm","insomnia","sniper"],"crobat":["innerfocus","infiltrator"],"chinchou":["voltabsorb","illuminate","waterabsorb"],"lanturn":["voltabsorb","illuminate","waterabsorb"],"pichu":["static","lightningrod"],"pichuspikyeared":["static"],"cleffa":["cutecharm","magicguard","friendguard"],"igglybuff":["cutecharm","competitive","friendguard"],"togepi":["hustle","serenegrace","superluck"],"togetic":["hustle","serenegrace","superluck"],"natu":["synchronize","earlybird","magicbounce"],"xatu":["synchronize","earlybird","magicbounce"],"mareep":["static","plus"],"flaaffy":["static","plus"],"ampharos":["static","plus"],"ampharosmega":["moldbreaker"],"bellossom":["chlorophyll","healer"],"marill":["thickfat","hugepower","sapsipper"],"azumarill":["thickfat","hugepower","sapsipper"],"sudowoodo":["sturdy","rockhead","rattled"],"politoed":["waterabsorb","damp","drizzle"],"hoppip":["chlorophyll","leafguard","infiltrator"],"skiploom":["chlorophyll","leafguard","infiltrator"],"jumpluff":["chlorophyll","leafguard","infiltrator"],"aipom":["runaway","pickup","skilllink"],"sunkern":["chlorophyll","solarpower","earlybird"],"sunflora":["chlorophyll","solarpower","earlybird"],"yanma":["speedboost","compoundeyes","frisk"],"wooper":["damp","waterabsorb","unaware"],"wooperpaldea":["poisonpoint","waterabsorb","unaware"],"quagsire":["damp","waterabsorb","unaware"],"espeon":["synchronize","magicbounce"],"umbreon":["synchronize","innerfocus"],"murkrow":["insomnia","superluck","prankster"],"slowking":["oblivious","owntempo","regenerator"],"slowkinggalar":["curiousmedicine","owntempo","regenerator"],"misdreavus":["levitate"],"unown":["levitate"],"wobbuffet":["shadowtag","telepathy"],"girafarig":["innerfocus","earlybird","sapsipper"],"pineco":["sturdy","overcoat"],"forretress":["sturdy","overcoat"],"dunsparce":["serenegrace","runaway","rattled"],"gligar":["hypercutter","sandveil","immunity"],"steelix":["rockhead","sturdy","sheerforce"],"steelixmega":["sandforce"],"snubbull":["intimidate","runaway","rattled"],"granbull":["intimidate","quickfeet","rattled"],"qwilfish":["poisonpoint","swiftswim","intimidate"],"qwilfishhisui":["poisonpoint","swiftswim","intimidate"],"scizor":["swarm","technician","lightmetal"],"scizormega":["technician"],"shuckle":["sturdy","gluttony","contrary"],"heracross":["swarm","guts","moxie"],"heracrossmega":["skilllink"],"sneasel":["innerfocus","keeneye","pickpocket"],"sneaselhisui":["innerfocus","keeneye","pickpocket"],"teddiursa":["pickup","quickfeet","honeygather"],"ursaring":["guts","quickfeet","unnerve"],"slugma":["magmaarmor","flamebody","weakarmor"],"magcargo":["magmaarmor","flamebody","weakarmor"],"swinub":["oblivious","snowcloak","thickfat"],"piloswine":["oblivious","snowcloak","thickfat"],"corsola":["hustle","naturalcure","regenerator"],"corsolagalar":["weakarmor","cursedbody"],"remoraid":["hustle","sniper","moody"],"octillery":["suctioncups","sniper","moody"],"delibird":["vitalspirit","hustle","insomnia"],"mantine":["swiftswim","waterabsorb","waterveil"],"skarmory":["keeneye","sturdy","weakarmor"],"skarmorymega":["stalwart"],"houndour":["earlybird","flashfire","unnerve"],"houndoom":["earlybird","flashfire","unnerve"],"houndoommega":["solarpower"],"kingdra":["swiftswim","sniper","damp"],"phanpy":["pickup","sandveil"],"donphan":["sturdy","sandveil"],"porygon2":["trace","download","analytic"],"stantler":["intimidate","frisk","sapsipper"],"smeargle":["owntempo","technician","moody"],"tyrogue":["guts","steadfast","vitalspirit"],"hitmontop":["intimidate","technician","steadfast"],"smoochum":["oblivious","forewarn","hydration"],"elekid":["static","vitalspirit"],"magby":["flamebody","vitalspirit"],"miltank":["thickfat","scrappy","sapsipper"],"blissey":["naturalcure","serenegrace","healer"],"raikou":["pressure","innerfocus"],"entei":["pressure","innerfocus"],"suicune":["pressure","innerfocus"],"larvitar":["guts","sandveil"],"pupitar":["shedskin"],"tyranitar":["sandstream","unnerve"],"tyranitarmega":["sandstream"],"lugia":["pressure","multiscale"],"hooh":["pressure","regenerator"],"celebi":["naturalcure"],"treecko":["overgrow","unburden"],"grovyle":["overgrow","unburden"],"sceptile":["overgrow","unburden"],"sceptilemega":["lightningrod"],"torchic":["blaze","speedboost"],"combusken":["blaze","speedboost"],"blaziken":["blaze","speedboost"],"blazikenmega":["speedboost"],"mudkip":["torrent","damp"],"marshtomp":["torrent","damp"],"swampert":["torrent","damp"],"swampertmega":["swiftswim"],"poochyena":["runaway","quickfeet","rattled"],"mightyena":["intimidate","quickfeet","moxie"],"zigzagoon":["pickup","gluttony","quickfeet"],"zigzagoongalar":["pickup","gluttony","quickfeet"],"linoone":["pickup","gluttony","quickfeet"],"linoonegalar":["pickup","gluttony","quickfeet"],"wurmple":["shielddust","runaway"],"silcoon":["shedskin"],"beautifly":["swarm","rivalry"],"cascoon":["shedskin"],"dustox":["shielddust","compoundeyes"],"lotad":["swiftswim","raindish","owntempo"],"lombre":["swiftswim","raindish","owntempo"],"ludicolo":["swiftswim","raindish","owntempo"],"seedot":["chlorophyll","earlybird","pickpocket"],"nuzleaf":["chlorophyll","earlybird","pickpocket"],"shiftry":["chlorophyll","windrider","pickpocket"],"taillow":["guts","scrappy"],"swellow":["guts","scrappy"],"wingull":["keeneye","hydration","raindish"],"pelipper":["keeneye","drizzle","raindish"],"ralts":["synchronize","trace","telepathy"],"kirlia":["synchronize","trace","telepathy"],"gardevoir":["synchronize","trace","telepathy"],"gardevoirmega":["pixilate"],"surskit":["swiftswim","raindish"],"masquerain":["intimidate","unnerve"],"shroomish":["effectspore","poisonheal","quickfeet"],"breloom":["effectspore","poisonheal","technician"],"slakoth":["truant"],"vigoroth":["vitalspirit"],"slaking":["truant"],"nincada":["compoundeyes","runaway"],"ninjask":["speedboost","infiltrator"],"shedinja":["wonderguard"],"whismur":["soundproof","rattled"],"loudred":["soundproof","scrappy"],"exploud":["soundproof","scrappy"],"makuhita":["thickfat","guts","sheerforce"],"hariyama":["thickfat","guts","sheerforce"],"azurill":["thickfat","hugepower","sapsipper"],"nosepass":["sturdy","magnetpull","sandforce"],"skitty":["cutecharm","normalize","wonderskin"],"delcatty":["cutecharm","normalize","wonderskin"],"sableye":["keeneye","stall","prankster"],"sableyemega":["magicbounce"],"mawile":["hypercutter","intimidate","sheerforce"],"mawilemega":["hugepower"],"aron":["sturdy","rockhead","heavymetal"],"lairon":["sturdy","rockhead","heavymetal"],"aggron":["sturdy","rockhead","heavymetal"],"aggronmega":["filter"],"meditite":["purepower","telepathy"],"medicham":["purepower","telepathy"],"medichammega":["purepower"],"electrike":["static","lightningrod","minus"],"manectric":["static","lightningrod","minus"],"manectricmega":["intimidate"],"plusle":["plus","lightningrod"],"minun":["minus","voltabsorb"],"volbeat":["illuminate","swarm","prankster"],"illumise":["oblivious","tintedlens","prankster"],"roselia":["naturalcure","poisonpoint","leafguard"],"gulpin":["liquidooze","stickyhold","gluttony"],"swalot":["liquidooze","stickyhold","gluttony"],"carvanha":["roughskin","speedboost"],"sharpedo":["roughskin","speedboost"],"sharpedomega":["strongjaw"],"wailmer":["waterveil","oblivious","pressure"],"wailord":["waterveil","oblivious","pressure"],"numel":["oblivious","simple","owntempo"],"camerupt":["magmaarmor","solidrock","angerpoint"],"cameruptmega":["sheerforce"],"torkoal":["whitesmoke","drought","shellarmor"],"spoink":["thickfat","owntempo","gluttony"],"grumpig":["thickfat","owntempo","gluttony"],"spinda":["owntempo","tangledfeet","contrary"],"trapinch":["hypercutter","arenatrap","sheerforce"],"vibrava":["levitate"],"flygon":["levitate"],"cacnea":["sandveil","waterabsorb"],"cacturne":["sandveil","waterabsorb"],"swablu":["naturalcure","cloudnine"],"altaria":["naturalcure","cloudnine"],"altariamega":["pixilate"],"zangoose":["immunity","toxicboost"],"seviper":["shedskin","infiltrator"],"lunatone":["levitate"],"solrock":["levitate"],"barboach":["oblivious","anticipation","hydration"],"whiscash":["oblivious","anticipation","hydration"],"corphish":["hypercutter","shellarmor","adaptability"],"crawdaunt":["hypercutter","shellarmor","adaptability"],"baltoy":["levitate"],"claydol":["levitate"],"lileep":["suctioncups","stormdrain"],"cradily":["suctioncups","stormdrain"],"anorith":["battlearmor","swiftswim"],"armaldo":["battlearmor","swiftswim"],"feebas":["swiftswim","oblivious","adaptability"],"milotic":["marvelscale","competitive","cutecharm"],"castform":["forecast"],"castformsunny":["forecast"],"castformrainy":["forecast"],"castformsnowy":["forecast"],"kecleon":["colorchange","protean"],"shuppet":["insomnia","frisk","cursedbody"],"banette":["insomnia","frisk","cursedbody"],"banettemega":["prankster"],"duskull":["levitate","frisk"],"dusclops":["pressure","frisk"],"tropius":["chlorophyll","solarpower","harvest"],"chimecho":["levitate"],"chimechomega":["levitate"],"absol":["pressure","superluck","justified"],"absolmega":["magicbounce"],"absolmegaz":["sharpness"],"wynaut":["shadowtag","telepathy"],"snorunt":["innerfocus","icebody","moody"],"glalie":["innerfocus","icebody","moody"],"glaliemega":["refrigerate"],"spheal":["thickfat","icebody","oblivious"],"sealeo":["thickfat","icebody","oblivious"],"walrein":["thickfat","icebody","oblivious"],"clamperl":["shellarmor","rattled"],"huntail":["swiftswim","waterveil"],"gorebyss":["swiftswim","hydration"],"relicanth":["swiftswim","rockhead","sturdy"],"luvdisc":["swiftswim","hydration"],"bagon":["rockhead","sheerforce"],"shelgon":["rockhead","overcoat"],"salamence":["intimidate","moxie"],"salamencemega":["aerilate"],"beldum":["clearbody","lightmetal"],"metang":["clearbody","lightmetal"],"metagross":["clearbody","lightmetal"],"metagrossmega":["toughclaws"],"regirock":["clearbody","sturdy"],"regice":["clearbody","icebody"],"registeel":["clearbody","lightmetal"],"latias":["levitate"],"latiasmega":["levitate"],"latios":["levitate"],"latiosmega":["levitate"],"kyogre":["drizzle"],"kyogreprimal":["primordialsea"],"groudon":["drought"],"groudonprimal":["desolateland"],"rayquaza":["airlock"],"rayquazamega":["deltastream"],"jirachi":["serenegrace"],"deoxys":["pressure"],"deoxysattack":["pressure"],"deoxysdefense":["pressure"],"deoxysspeed":["pressure"],"turtwig":["overgrow","shellarmor"],"grotle":["overgrow","shellarmor"],"torterra":["overgrow","shellarmor"],"chimchar":["blaze","ironfist"],"monferno":["blaze","ironfist"],"infernape":["blaze","ironfist"],"piplup":["torrent","competitive"],"prinplup":["torrent","competitive"],"empoleon":["torrent","competitive"],"starly":["keeneye","reckless"],"staravia":["intimidate","reckless"],"staraptor":["intimidate","reckless"],"staraptormega":["contrary"],"bidoof":["simple","unaware","moody"],"bibarel":["simple","unaware","moody"],"kricketot":["shedskin","runaway"],"kricketune":["swarm","technician"],"shinx":["rivalry","intimidate","guts"],"luxio":["rivalry","intimidate","guts"],"luxray":["rivalry","intimidate","guts"],"budew":["naturalcure","poisonpoint","leafguard"],"roserade":["naturalcure","poisonpoint","technician"],"cranidos":["moldbreaker","sheerforce"],"rampardos":["moldbreaker","sheerforce"],"shieldon":["sturdy","soundproof"],"bastiodon":["sturdy","soundproof"],"burmy":["shedskin","overcoat"],"wormadam":["anticipation","overcoat"],"wormadamsandy":["anticipation","overcoat"],"wormadamtrash":["anticipation","overcoat"],"mothim":["swarm","tintedlens"],"combee":["honeygather","hustle"],"vespiquen":["pressure","unnerve"],"pachirisu":["runaway","pickup","voltabsorb"],"buizel":["swiftswim","waterveil"],"floatzel":["swiftswim","waterveil"],"cherubi":["chlorophyll"],"cherrim":["flowergift"],"cherrimsunshine":["flowergift"],"shellos":["stickyhold","stormdrain","sandforce"],"gastrodon":["stickyhold","stormdrain","sandforce"],"ambipom":["technician","pickup","skilllink"],"drifloon":["aftermath","unburden","flareboost"],"drifblim":["aftermath","unburden","flareboost"],"buneary":["runaway","klutz","limber"],"lopunny":["cutecharm","klutz","limber"],"lopunnymega":["scrappy"],"mismagius":["levitate"],"honchkrow":["insomnia","superluck","moxie"],"glameow":["limber","owntempo","keeneye"],"purugly":["thickfat","owntempo","defiant"],"chingling":["levitate"],"stunky":["stench","aftermath","keeneye"],"skuntank":["stench","aftermath","keeneye"],"bronzor":["levitate","heatproof","heavymetal"],"bronzong":["levitate","heatproof","heavymetal"],"bonsly":["sturdy","rockhead","rattled"],"mimejr":["soundproof","filter","technician"],"happiny":["naturalcure","serenegrace","friendguard"],"chatot":["keeneye","tangledfeet","bigpecks"],"spiritomb":["pressure","infiltrator"],"gible":["sandveil","roughskin"],"gabite":["sandveil","roughskin"],"garchomp":["sandveil","roughskin"],"garchompmega":["sandforce"],"garchompmegaz":["levitate"],"munchlax":["pickup","thickfat","gluttony"],"riolu":["steadfast","innerfocus","prankster"],"lucario":["steadfast","innerfocus","justified"],"lucariomega":["adaptability"],"lucariomegaz":["auraguard"],"hippopotas":["sandstream","sandforce"],"hippowdon":["sandstream","sandforce"],"skorupi":["battlearmor","sniper","keeneye"],"drapion":["battlearmor","sniper","keeneye"],"croagunk":["anticipation","dryskin","poisontouch"],"toxicroak":["anticipation","dryskin","poisontouch"],"carnivine":["levitate"],"finneon":["swiftswim","stormdrain","waterveil"],"lumineon":["swiftswim","stormdrain","waterveil"],"mantyke":["swiftswim","waterabsorb","waterveil"],"snover":["snowwarning","soundproof"],"abomasnow":["snowwarning","soundproof"],"abomasnowmega":["snowwarning"],"weavile":["pressure","pickpocket"],"magnezone":["magnetpull","sturdy","analytic"],"lickilicky":["owntempo","oblivious","cloudnine"],"rhyperior":["lightningrod","solidrock","reckless"],"tangrowth":["chlorophyll","leafguard","regenerator"],"electivire":["motordrive","vitalspirit"],"magmortar":["flamebody","vitalspirit"],"togekiss":["hustle","serenegrace","superluck"],"yanmega":["speedboost","tintedlens","frisk"],"leafeon":["leafguard","chlorophyll"],"glaceon":["snowcloak","icebody"],"gliscor":["hypercutter","sandveil","poisonheal"],"mamoswine":["oblivious","snowcloak","thickfat"],"porygonz":["adaptability","download","analytic"],"gallade":["steadfast","sharpness","justified"],"gallademega":["innerfocus"],"probopass":["sturdy","magnetpull","sandforce"],"dusknoir":["pressure","frisk"],"froslass":["snowcloak","cursedbody"],"froslassmega":["snowwarning"],"rotom":["levitate"],"rotomheat":["levitate"],"rotomwash":["levitate"],"rotomfrost":["levitate"],"rotomfan":["levitate"],"rotommow":["levitate"],"uxie":["levitate"],"mesprit":["levitate"],"azelf":["levitate"],"dialga":["pressure","telepathy"],"dialgaorigin":["pressure","telepathy"],"palkia":["pressure","telepathy"],"palkiaorigin":["pressure","telepathy"],"heatran":["flashfire","flamebody"],"heatranmega":["flashfire","flamebody"],"regigigas":["slowstart"],"giratina":["pressure","telepathy"],"giratinaorigin":["levitate"],"cresselia":["levitate"],"phione":["hydration"],"manaphy":["hydration"],"darkrai":["baddreams"],"darkraimega":["baddreams"],"shaymin":["naturalcure"],"shayminsky":["serenegrace"],"arceus":["multitype"],"arceusbug":["multitype"],"arceusdark":["multitype"],"arceusdragon":["multitype"],"arceuselectric":["multitype"],"arceusfairy":["multitype"],"arceusfighting":["multitype"],"arceusfire":["multitype"],"arceusflying":["multitype"],"arceusghost":["multitype"],"arceusgrass":["multitype"],"arceusground":["multitype"],"arceusice":["multitype"],"arceuspoison":["multitype"],"arceuspsychic":["multitype"],"arceusrock":["multitype"],"arceussteel":["multitype"],"arceuswater":["multitype"],"victini":["victorystar"],"snivy":["overgrow","contrary"],"servine":["overgrow","contrary"],"serperior":["overgrow","contrary"],"tepig":["blaze","thickfat"],"pignite":["blaze","thickfat"],"emboar":["blaze","reckless"],"emboarmega":["moldbreaker"],"oshawott":["torrent","shellarmor"],"dewott":["torrent","shellarmor"],"samurott":["torrent","shellarmor"],"samurotthisui":["torrent","sharpness"],"patrat":["runaway","keeneye","analytic"],"watchog":["illuminate","keeneye","analytic"],"lillipup":["vitalspirit","pickup","runaway"],"herdier":["intimidate","sandrush","scrappy"],"stoutland":["intimidate","sandrush","scrappy"],"purrloin":["limber","unburden","prankster"],"liepard":["limber","unburden","prankster"],"pansage":["gluttony","overgrow"],"simisage":["gluttony","overgrow"],"pansear":["gluttony","blaze"],"simisear":["gluttony","blaze"],"panpour":["gluttony","torrent"],"simipour":["gluttony","torrent"],"munna":["forewarn","synchronize","telepathy"],"musharna":["forewarn","synchronize","telepathy"],"pidove":["bigpecks","superluck","rivalry"],"tranquill":["bigpecks","superluck","rivalry"],"unfezant":["bigpecks","superluck","rivalry"],"blitzle":["lightningrod","motordrive","sapsipper"],"zebstrika":["lightningrod","motordrive","sapsipper"],"roggenrola":["sturdy","weakarmor","sandforce"],"boldore":["sturdy","weakarmor","sandforce"],"gigalith":["sturdy","sandstream","sandforce"],"woobat":["unaware","klutz","simple"],"swoobat":["unaware","klutz","simple"],"drilbur":["sandrush","sandforce","moldbreaker"],"excadrill":["sandrush","sandforce","moldbreaker"],"excadrillmega":["piercingdrill"],"audino":["healer","regenerator","klutz"],"audinomega":["healer"],"timburr":["guts","sheerforce","ironfist"],"gurdurr":["guts","sheerforce","ironfist"],"conkeldurr":["guts","sheerforce","ironfist"],"tympole":["swiftswim","hydration","waterabsorb"],"palpitoad":["swiftswim","hydration","waterabsorb"],"seismitoad":["swiftswim","poisontouch","waterabsorb"],"throh":["guts","innerfocus","moldbreaker"],"sawk":["sturdy","innerfocus","moldbreaker"],"sewaddle":["swarm","chlorophyll","overcoat"],"swadloon":["leafguard","chlorophyll","overcoat"],"leavanny":["swarm","chlorophyll","overcoat"],"venipede":["poisonpoint","swarm","speedboost"],"whirlipede":["poisonpoint","swarm","speedboost"],"scolipede":["poisonpoint","swarm","speedboost"],"scolipedemega":["shellarmor"],"cottonee":["prankster","infiltrator","chlorophyll"],"whimsicott":["prankster","infiltrator","chlorophyll"],"petilil":["chlorophyll","owntempo","leafguard"],"lilligant":["chlorophyll","owntempo","leafguard"],"lilliganthisui":["chlorophyll","hustle","leafguard"],"basculin":["reckless","adaptability","moldbreaker"],"basculinbluestriped":["rockhead","adaptability","moldbreaker"],"basculinwhitestriped":["rattled","adaptability","moldbreaker"],"sandile":["intimidate","moxie","angerpoint"],"krokorok":["intimidate","moxie","angerpoint"],"krookodile":["intimidate","moxie","angerpoint"],"darumaka":["hustle","innerfocus"],"darumakagalar":["hustle","innerfocus"],"darmanitan":["sheerforce","zenmode"],"darmanitanzen":["zenmode"],"darmanitangalar":["gorillatactics","zenmode"],"darmanitangalarzen":["zenmode"],"maractus":["waterabsorb","chlorophyll","stormdrain"],"dwebble":["sturdy","shellarmor","weakarmor"],"crustle":["sturdy","shellarmor","weakarmor"],"scraggy":["shedskin","moxie","intimidate"],"scrafty":["shedskin","moxie","intimidate"],"scraftymega":["intimidate"],"sigilyph":["wonderskin","magicguard","tintedlens"],"yamask":["mummy"],"yamaskgalar":["wanderingspirit"],"cofagrigus":["mummy"],"tirtouga":["solidrock","sturdy","swiftswim"],"carracosta":["solidrock","sturdy","swiftswim"],"archen":["defeatist"],"archeops":["defeatist"],"trubbish":["stench","stickyhold","aftermath"],"garbodor":["stench","weakarmor","aftermath"],"garbodorgmax":["stench","weakarmor","aftermath"],"zorua":["illusion"],"zoruahisui":["illusion"],"zoroark":["illusion"],"zoroarkhisui":["illusion"],"minccino":["cutecharm","technician","skilllink"],"cinccino":["cutecharm","technician","skilllink"],"gothita":["frisk","competitive","shadowtag"],"gothorita":["frisk","competitive","shadowtag"],"gothitelle":["frisk","competitive","shadowtag"],"solosis":["overcoat","magicguard","regenerator"],"duosion":["overcoat","magicguard","regenerator"],"reuniclus":["overcoat","magicguard","regenerator"],"ducklett":["keeneye","bigpecks","hydration"],"swanna":["keeneye","bigpecks","hydration"],"vanillite":["icebody","snowcloak","weakarmor"],"vanillish":["icebody","snowcloak","weakarmor"],"vanilluxe":["icebody","snowwarning","weakarmor"],"deerling":["chlorophyll","sapsipper","serenegrace"],"sawsbuck":["chlorophyll","sapsipper","serenegrace"],"emolga":["static","motordrive"],"karrablast":["swarm","shedskin","noguard"],"escavalier":["swarm","shellarmor","overcoat"],"foongus":["effectspore","regenerator"],"amoonguss":["effectspore","regenerator"],"frillish":["waterabsorb","cursedbody","damp"],"jellicent":["waterabsorb","cursedbody","damp"],"alomomola":["healer","hydration","regenerator"],"joltik":["compoundeyes","unnerve","swarm"],"galvantula":["compoundeyes","unnerve","swarm"],"ferroseed":["ironbarbs"],"ferrothorn":["ironbarbs","anticipation"],"klink":["plus","minus","clearbody"],"klang":["plus","minus","clearbody"],"klinklang":["plus","minus","clearbody"],"tynamo":["levitate"],"eelektrik":["levitate"],"eelektross":["levitate"],"eelektrossmega":["eelevate"],"elgyem":["telepathy","synchronize","analytic"],"beheeyem":["telepathy","synchronize","analytic"],"litwick":["flashfire","flamebody","infiltrator"],"lampent":["flashfire","flamebody","infiltrator"],"chandelure":["flashfire","flamebody","infiltrator"],"chandeluremega":["infiltrator"],"axew":["rivalry","moldbreaker","unnerve"],"fraxure":["rivalry","moldbreaker","unnerve"],"haxorus":["rivalry","moldbreaker","unnerve"],"cubchoo":["snowcloak","slushrush","rattled"],"beartic":["snowcloak","slushrush","swiftswim"],"cryogonal":["levitate"],"shelmet":["hydration","shellarmor","overcoat"],"accelgor":["hydration","stickyhold","unburden"],"stunfisk":["static","limber","sandveil"],"stunfiskgalar":["mimicry"],"mienfoo":["innerfocus","regenerator","reckless"],"mienshao":["innerfocus","regenerator","reckless"],"druddigon":["roughskin","sheerforce","moldbreaker"],"golett":["ironfist","klutz","noguard"],"golurk":["ironfist","klutz","noguard"],"golurkmega":["unseenfist"],"pawniard":["defiant","innerfocus","pressure"],"bisharp":["defiant","innerfocus","pressure"],"bouffalant":["reckless","sapsipper","soundproof"],"rufflet":["keeneye","sheerforce","hustle"],"braviary":["keeneye","sheerforce","defiant"],"braviaryhisui":["keeneye","sheerforce","tintedlens"],"vullaby":["bigpecks","overcoat","weakarmor"],"mandibuzz":["bigpecks","overcoat","weakarmor"],"heatmor":["gluttony","flashfire","whitesmoke"],"durant":["swarm","hustle","truant"],"deino":["hustle"],"zweilous":["hustle"],"hydreigon":["levitate"],"larvesta":["flamebody","swarm"],"volcarona":["flamebody","swarm"],"cobalion":["justified"],"terrakion":["justified"],"virizion":["justified"],"tornadus":["prankster","defiant"],"tornadustherian":["regenerator"],"thundurus":["prankster","defiant"],"thundurustherian":["voltabsorb"],"reshiram":["turboblaze"],"zekrom":["teravolt"],"landorus":["sandforce","sheerforce"],"landorustherian":["intimidate"],"kyurem":["pressure"],"kyuremblack":["teravolt"],"kyuremwhite":["turboblaze"],"keldeo":["justified"],"keldeoresolute":["justified"],"meloetta":["serenegrace"],"meloettapirouette":["serenegrace"],"genesect":["download"],"genesectdouse":["download"],"genesectshock":["download"],"genesectburn":["download"],"genesectchill":["download"],"chespin":["overgrow","bulletproof"],"quilladin":["overgrow","bulletproof"],"chesnaught":["overgrow","bulletproof"],"chesnaughtmega":["bulletproof"],"fennekin":["blaze","magician"],"braixen":["blaze","magician"],"delphox":["blaze","magician"],"delphoxmega":["levitate"],"froakie":["torrent","protean"],"frogadier":["torrent","protean"],"greninja":["torrent","protean","battlebond"],"greninjabond":["battlebond"],"greninjaash":["battlebond"],"greninjamega":["protean"],"bunnelby":["pickup","cheekpouch","hugepower"],"diggersby":["pickup","cheekpouch","hugepower"],"fletchling":["bigpecks","galewings"],"fletchinder":["flamebody","galewings"],"talonflame":["flamebody","galewings"],"scatterbug":["shielddust","compoundeyes","friendguard"],"spewpa":["shedskin","friendguard"],"vivillon":["shielddust","compoundeyes","friendguard"],"vivillonfancy":["shielddust","compoundeyes","friendguard"],"vivillonpokeball":["shielddust","compoundeyes","friendguard"],"litleo":["rivalry","unnerve","moxie"],"pyroar":["rivalry","unnerve","moxie"],"pyroarmega":["firemane"],"flabebe":["flowerveil","symbiosis"],"floette":["flowerveil","symbiosis"],"floetteeternal":["flowerveil","symbiosis"],"floettemega":["fairyaura"],"florges":["flowerveil","symbiosis"],"skiddo":["sapsipper","grasspelt"],"gogoat":["sapsipper","grasspelt"],"pancham":["ironfist","moldbreaker","scrappy"],"pangoro":["ironfist","moldbreaker","scrappy"],"furfrou":["furcoat"],"espurr":["keeneye","infiltrator","owntempo"],"meowstic":["keeneye","infiltrator","prankster"],"meowsticf":["keeneye","infiltrator","competitive"],"meowsticmmega":["trace"],"meowsticfmega":["trace"],"honedge":["noguard"],"doublade":["noguard"],"aegislash":["stancechange"],"aegislashblade":["stancechange"],"spritzee":["healer","aromaveil"],"aromatisse":["healer","aromaveil"],"swirlix":["sweetveil","unburden"],"slurpuff":["sweetveil","unburden"],"inkay":["contrary","suctioncups","infiltrator"],"malamar":["contrary","suctioncups","infiltrator"],"malamarmega":["contrary"],"binacle":["toughclaws","sniper","pickpocket"],"barbaracle":["toughclaws","sniper","pickpocket"],"barbaraclemega":["toughclaws"],"skrelp":["poisonpoint","poisontouch","adaptability"],"dragalge":["poisonpoint","poisontouch","adaptability"],"dragalgemega":["regenerator"],"clauncher":["megalauncher"],"clawitzer":["megalauncher"],"helioptile":["dryskin","sandveil","solarpower"],"heliolisk":["dryskin","sandveil","solarpower"],"tyrunt":["strongjaw","sturdy"],"tyrantrum":["strongjaw","rockhead"],"amaura":["refrigerate","snowwarning"],"aurorus":["refrigerate","snowwarning"],"sylveon":["cutecharm","pixilate"],"hawlucha":["limber","unburden","moldbreaker"],"hawluchamega":["noguard"],"dedenne":["cheekpouch","pickup","plus"],"carbink":["clearbody","sturdy"],"goomy":["sapsipper","hydration","gooey"],"sliggoo":["sapsipper","hydration","gooey"],"sliggoohisui":["sapsipper","shellarmor","gooey"],"goodra":["sapsipper","hydration","gooey"],"goodrahisui":["sapsipper","shellarmor","gooey"],"klefki":["prankster","magician"],"phantump":["naturalcure","frisk","harvest"],"trevenant":["naturalcure","frisk","harvest"],"pumpkaboo":["pickup","frisk","insomnia"],"pumpkaboosmall":["pickup","frisk","insomnia"],"pumpkaboolarge":["pickup","frisk","insomnia"],"pumpkaboosuper":["pickup","frisk","insomnia"],"gourgeist":["pickup","frisk","insomnia"],"gourgeistsmall":["pickup","frisk","insomnia"],"gourgeistlarge":["pickup","frisk","insomnia"],"gourgeistsuper":["pickup","frisk","insomnia"],"bergmite":["owntempo","icebody","sturdy"],"avalugg":["owntempo","icebody","sturdy"],"avalugghisui":["strongjaw","icebody","sturdy"],"noibat":["frisk","infiltrator","telepathy"],"noivern":["frisk","infiltrator","telepathy"],"xerneas":["fairyaura"],"xerneasneutral":["fairyaura"],"yveltal":["darkaura"],"zygarde":["aurabreak","powerconstruct"],"zygarde10":["aurabreak","powerconstruct"],"zygardecomplete":["powerconstruct"],"zygardemega":["aurabreak"],"diancie":["clearbody"],"dianciemega":["magicbounce"],"hoopa":["magician"],"hoopaunbound":["magician"],"volcanion":["waterabsorb"],"rowlet":["overgrow","longreach"],"dartrix":["overgrow","longreach"],"decidueye":["overgrow","longreach"],"decidueyehisui":["overgrow","scrappy"],"litten":["blaze","intimidate"],"torracat":["blaze","intimidate"],"incineroar":["blaze","intimidate"],"popplio":["torrent","liquidvoice"],"brionne":["torrent","liquidvoice"],"primarina":["torrent","liquidvoice"],"pikipek":["keeneye","skilllink","pickup"],"trumbeak":["keeneye","skilllink","pickup"],"toucannon":["keeneye","skilllink","sheerforce"],"yungoos":["stakeout","strongjaw","adaptability"],"gumshoos":["stakeout","strongjaw","adaptability"],"gumshoostotem":["adaptability"],"grubbin":["swarm"],"charjabug":["battery"],"vikavolt":["levitate"],"vikavolttotem":["levitate"],"crabrawler":["hypercutter","ironfist","angerpoint"],"crabominable":["hypercutter","ironfist","angerpoint"],"crabominablemega":["ironfist"],"oricorio":["dancer"],"oricoriopompom":["dancer"],"oricoriopau":["dancer"],"oricoriosensu":["dancer"],"cutiefly":["honeygather","shielddust","sweetveil"],"ribombee":["honeygather","shielddust","sweetveil"],"ribombeetotem":["sweetveil"],"rockruff":["keeneye","vitalspirit","steadfast","owntempo"],"rockruffdusk":["owntempo"],"lycanroc":["keeneye","sandrush","steadfast"],"lycanrocmidnight":["keeneye","vitalspirit","noguard"],"lycanrocdusk":["toughclaws"],"wishiwashi":["schooling"],"wishiwashischool":["schooling"],"mareanie":["merciless","limber","regenerator"],"toxapex":["merciless","limber","regenerator"],"mudbray":["owntempo","stamina","innerfocus"],"mudsdale":["owntempo","stamina","innerfocus"],"dewpider":["waterbubble","waterabsorb"],"araquanid":["waterbubble","waterabsorb"],"araquanidtotem":["waterbubble"],"fomantis":["leafguard","contrary"],"lurantis":["leafguard","contrary"],"lurantistotem":["leafguard"],"morelull":["illuminate","effectspore","raindish"],"shiinotic":["illuminate","effectspore","raindish"],"salandit":["corrosion","oblivious"],"salazzle":["corrosion","oblivious"],"salazzletotem":["corrosion"],"stufful":["fluffy","klutz","cutecharm"],"bewear":["fluffy","klutz","unnerve"],"bounsweet":["leafguard","oblivious","sweetveil"],"steenee":["leafguard","oblivious","sweetveil"],"tsareena":["leafguard","queenlymajesty","sweetveil"],"comfey":["flowerveil","triage","naturalcure"],"oranguru":["innerfocus","telepathy","symbiosis"],"passimian":["receiver","defiant"],"wimpod":["wimpout"],"golisopod":["emergencyexit"],"golisopodmega":["toughclaws"],"sandygast":["watercompaction","sandveil"],"palossand":["watercompaction","sandveil"],"pyukumuku":["innardsout","unaware"],"typenull":["battlearmor"],"silvally":["rkssystem"],"silvallybug":["rkssystem"],"silvallydark":["rkssystem"],"silvallydragon":["rkssystem"],"silvallyelectric":["rkssystem"],"silvallyfairy":["rkssystem"],"silvallyfighting":["rkssystem"],"silvallyfire":["rkssystem"],"silvallyflying":["rkssystem"],"silvallyghost":["rkssystem"],"silvallygrass":["rkssystem"],"silvallyground":["rkssystem"],"silvallyice":["rkssystem"],"silvallypoison":["rkssystem"],"silvallypsychic":["rkssystem"],"silvallyrock":["rkssystem"],"silvallysteel":["rkssystem"],"silvallywater":["rkssystem"],"minior":["shieldsdown"],"miniormeteor":["shieldsdown"],"komala":["comatose"],"turtonator":["shellarmor"],"togedemaru":["ironbarbs","lightningrod","sturdy"],"togedemarutotem":["sturdy"],"mimikyu":["disguise"],"mimikyubusted":["disguise"],"mimikyutotem":["disguise"],"mimikyubustedtotem":["disguise"],"bruxish":["dazzling","strongjaw","wonderskin"],"drampa":["berserk","sapsipper","cloudnine"],"drampamega":["berserk"],"dhelmise":["steelworker"],"jangmoo":["bulletproof","soundproof","overcoat"],"hakamoo":["bulletproof","soundproof","overcoat"],"kommoo":["bulletproof","soundproof","overcoat"],"kommoototem":["overcoat"],"tapukoko":["electricsurge","telepathy"],"tapulele":["psychicsurge","telepathy"],"tapubulu":["grassysurge","telepathy"],"tapufini":["mistysurge","telepathy"],"cosmog":["unaware"],"cosmoem":["sturdy"],"solgaleo":["fullmetalbody"],"lunala":["shadowshield"],"nihilego":["beastboost"],"buzzwole":["beastboost"],"pheromosa":["beastboost"],"xurkitree":["beastboost"],"celesteela":["beastboost"],"kartana":["beastboost"],"guzzlord":["beastboost"],"necrozma":["prismarmor"],"necrozmaduskmane":["prismarmor"],"necrozmadawnwings":["prismarmor"],"necrozmaultra":["neuroforce"],"magearna":["soulheart"],"magearnaoriginal":["soulheart"],"magearnamega":["soulheart"],"magearnaoriginalmega":["soulheart"],"marshadow":["technician"],"poipole":["beastboost"],"naganadel":["beastboost"],"stakataka":["beastboost"],"blacephalon":["beastboost"],"zeraora":["voltabsorb"],"zeraoramega":["voltabsorb"],"meltan":["magnetpull"],"melmetal":["ironfist"],"melmetalgmax":["ironfist"],"grookey":["overgrow","grassysurge"],"thwackey":["overgrow","grassysurge"],"rillaboom":["overgrow","grassysurge"],"rillaboomgmax":["overgrow","grassysurge"],"scorbunny":["blaze","libero"],"raboot":["blaze","libero"],"cinderace":["blaze","libero"],"cinderacegmax":["blaze","libero"],"sobble":["torrent","sniper"],"drizzile":["torrent","sniper"],"inteleon":["torrent","sniper"],"inteleongmax":["torrent","sniper"],"skwovet":["cheekpouch","gluttony"],"greedent":["cheekpouch","gluttony"],"rookidee":["keeneye","unnerve","bigpecks"],"corvisquire":["keeneye","unnerve","bigpecks"],"corviknight":["pressure","unnerve","mirrorarmor"],"corviknightgmax":["pressure","unnerve","mirrorarmor"],"blipbug":["swarm","compoundeyes","telepathy"],"dottler":["swarm","compoundeyes","telepathy"],"orbeetle":["swarm","frisk","telepathy"],"orbeetlegmax":["swarm","frisk","telepathy"],"nickit":["runaway","unburden","stakeout"],"thievul":["runaway","unburden","stakeout"],"gossifleur":["cottondown","regenerator","effectspore"],"eldegoss":["cottondown","regenerator","effectspore"],"wooloo":["fluffy","runaway","bulletproof"],"dubwool":["fluffy","steadfast","bulletproof"],"chewtle":["strongjaw","shellarmor","swiftswim"],"drednaw":["strongjaw","shellarmor","swiftswim"],"drednawgmax":["strongjaw","shellarmor","swiftswim"],"yamper":["ballfetch","rattled"],"boltund":["strongjaw","competitive"],"rolycoly":["steamengine","heatproof","flashfire"],"carkol":["steamengine","flamebody","flashfire"],"coalossal":["steamengine","flamebody","flashfire"],"coalossalgmax":["steamengine","flamebody","flashfire"],"applin":["ripen","gluttony","bulletproof"],"flapple":["ripen","gluttony","hustle"],"flapplegmax":["ripen","gluttony","hustle"],"appletun":["ripen","gluttony","thickfat"],"appletungmax":["ripen","gluttony","thickfat"],"silicobra":["sandspit","shedskin","sandveil"],"sandaconda":["sandspit","shedskin","sandveil"],"sandacondagmax":["sandspit","shedskin","sandveil"],"cramorant":["gulpmissile"],"cramorantgulping":["gulpmissile"],"cramorantgorging":["gulpmissile"],"arrokuda":["swiftswim","propellertail"],"barraskewda":["swiftswim","propellertail"],"toxel":["rattled","static","klutz"],"toxtricity":["punkrock","plus","technician"],"toxtricitylowkey":["punkrock","minus","technician"],"toxtricitygmax":["punkrock","plus","technician"],"toxtricitylowkeygmax":["punkrock","minus","technician"],"sizzlipede":["flashfire","whitesmoke","flamebody"],"centiskorch":["flashfire","whitesmoke","flamebody"],"centiskorchgmax":["flashfire","whitesmoke","flamebody"],"clobbopus":["limber","technician"],"grapploct":["limber","technician"],"sinistea":["weakarmor","cursedbody"],"sinisteaantique":["weakarmor","cursedbody"],"polteageist":["weakarmor","cursedbody"],"polteageistantique":["weakarmor","cursedbody"],"hatenna":["healer","anticipation","magicbounce"],"hattrem":["healer","anticipation","magicbounce"],"hatterene":["healer","anticipation","magicbounce"],"hatterenegmax":["healer","anticipation","magicbounce"],"impidimp":["prankster","frisk","pickpocket"],"morgrem":["prankster","frisk","pickpocket"],"grimmsnarl":["prankster","frisk","pickpocket"],"grimmsnarlgmax":["prankster","frisk","pickpocket"],"obstagoon":["reckless","guts","defiant"],"perrserker":["battlearmor","toughclaws","steelyspirit"],"cursola":["weakarmor","perishbody"],"sirfetchd":["steadfast","scrappy"],"mrrime":["tangledfeet","screencleaner","icebody"],"runerigus":["wanderingspirit"],"milcery":["sweetveil","aromaveil"],"alcremie":["sweetveil","aromaveil"],"alcremiegmax":["sweetveil","aromaveil"],"falinks":["battlearmor","defiant"],"falinksmega":["defiant"],"pincurchin":["lightningrod","electricsurge"],"snom":["shielddust","icescales"],"frosmoth":["shielddust","icescales"],"stonjourner":["powerspot"],"eiscue":["iceface"],"eiscuenoice":["iceface"],"indeedee":["innerfocus","synchronize","psychicsurge"],"indeedeef":["owntempo","synchronize","psychicsurge"],"morpeko":["hungerswitch"],"morpekohangry":["hungerswitch"],"cufant":["sheerforce","heavymetal"],"copperajah":["sheerforce","heavymetal"],"copperajahgmax":["sheerforce","heavymetal"],"dracozolt":["voltabsorb","hustle","sandrush"],"arctozolt":["voltabsorb","static","slushrush"],"dracovish":["waterabsorb","strongjaw","sandrush"],"arctovish":["waterabsorb","icebody","slushrush"],"duraludon":["lightmetal","heavymetal","stalwart"],"duraludongmax":["lightmetal","heavymetal","stalwart"],"dreepy":["clearbody","infiltrator","cursedbody"],"drakloak":["clearbody","infiltrator","cursedbody"],"dragapult":["clearbody","infiltrator","cursedbody"],"zacian":["intrepidsword"],"zaciancrowned":["intrepidsword"],"zamazenta":["dauntlessshield"],"zamazentacrowned":["dauntlessshield"],"eternatus":["pressure"],"eternatuseternamax":["pressure"],"kubfu":["innerfocus"],"urshifu":["unseenfist"],"urshifurapidstrike":["unseenfist"],"urshifugmax":["unseenfist"],"urshifurapidstrikegmax":["unseenfist"],"zarude":["leafguard"],"zarudedada":["leafguard"],"regieleki":["transistor"],"regidrago":["dragonsmaw"],"glastrier":["chillingneigh"],"spectrier":["grimneigh"],"calyrex":["unnerve"],"calyrexice":["asoneglastrier"],"calyrexshadow":["asonespectrier"],"wyrdeer":["intimidate","frisk","sapsipper"],"kleavor":["swarm","sheerforce","sharpness"],"ursaluna":["guts","bulletproof","unnerve"],"ursalunabloodmoon":["mindseye"],"basculegion":["swiftswim","adaptability","moldbreaker"],"basculegionf":["swiftswim","adaptability","moldbreaker"],"sneasler":["pressure","unburden","poisontouch"],"overqwil":["poisonpoint","swiftswim","intimidate"],"enamorus":["cutecharm","contrary"],"enamorustherian":["overcoat"],"sprigatito":["overgrow","protean"],"floragato":["overgrow","protean"],"meowscarada":["overgrow","protean"],"fuecoco":["blaze","unaware"],"crocalor":["blaze","unaware"],"skeledirge":["blaze","unaware"],"quaxly":["torrent","moxie"],"quaxwell":["torrent","moxie"],"quaquaval":["torrent","moxie"],"lechonk":["aromaveil","gluttony","thickfat"],"oinkologne":["lingeringaroma","gluttony","thickfat"],"oinkolognef":["aromaveil","gluttony","thickfat"],"tarountula":["insomnia","stakeout"],"spidops":["insomnia","stakeout"],"nymble":["swarm","tintedlens"],"lokix":["swarm","tintedlens"],"pawmi":["static","naturalcure","ironfist"],"pawmo":["voltabsorb","naturalcure","ironfist"],"pawmot":["voltabsorb","naturalcure","ironfist"],"tandemaus":["runaway","pickup","owntempo"],"maushold":["friendguard","cheekpouch","technician"],"mausholdfour":["friendguard","cheekpouch","technician"],"fidough":["owntempo","klutz"],"dachsbun":["wellbakedbody","aromaveil"],"smoliv":["earlybird","harvest"],"dolliv":["earlybird","harvest"],"arboliva":["seedsower","harvest"],"squawkabilly":["intimidate","hustle","guts"],"squawkabillyblue":["intimidate","hustle","guts"],"squawkabillyyellow":["intimidate","hustle","sheerforce"],"squawkabillywhite":["intimidate","hustle","sheerforce"],"nacli":["purifyingsalt","sturdy","clearbody"],"naclstack":["purifyingsalt","sturdy","clearbody"],"garganacl":["purifyingsalt","sturdy","clearbody"],"charcadet":["flashfire","flamebody"],"armarouge":["flashfire","weakarmor"],"ceruledge":["flashfire","weakarmor"],"tadbulb":["owntempo","static","damp"],"bellibolt":["electromorphosis","static","damp"],"wattrel":["windpower","voltabsorb","competitive"],"kilowattrel":["windpower","voltabsorb","competitive"],"maschiff":["intimidate","runaway","stakeout"],"mabosstiff":["intimidate","guarddog","stakeout"],"shroodle":["unburden","pickpocket","prankster"],"grafaiai":["unburden","poisontouch","prankster"],"bramblin":["windrider","infiltrator"],"brambleghast":["windrider","infiltrator"],"toedscool":["myceliummight"],"toedscruel":["myceliummight"],"klawf":["angershell","shellarmor","regenerator"],"capsakid":["chlorophyll","insomnia","klutz"],"scovillain":["chlorophyll","insomnia","moody"],"scovillainmega":["spicyspray"],"rellor":["compoundeyes","shedskin"],"rabsca":["synchronize","telepathy"],"flittle":["anticipation","frisk","speedboost"],"espathra":["opportunist","frisk","speedboost"],"tinkatink":["moldbreaker","owntempo","pickpocket"],"tinkatuff":["moldbreaker","owntempo","pickpocket"],"tinkaton":["moldbreaker","owntempo","pickpocket"],"wiglett":["gooey","rattled","sandveil"],"wugtrio":["gooey","rattled","sandveil"],"bombirdier":["bigpecks","keeneye","rockypayload"],"finizen":["waterveil"],"palafin":["zerotohero"],"palafinhero":["zerotohero"],"varoom":["overcoat","slowstart"],"revavroom":["overcoat","filter"],"cyclizar":["shedskin","regenerator"],"orthworm":["eartheater","sandveil"],"glimmet":["toxicdebris","corrosion"],"glimmora":["toxicdebris","corrosion"],"glimmoramega":["adaptability"],"greavard":["pickup","fluffy"],"houndstone":["sandrush","fluffy"],"flamigo":["scrappy","tangledfeet","costar"],"cetoddle":["thickfat","snowcloak","sheerforce"],"cetitan":["thickfat","slushrush","sheerforce"],"veluza":["moldbreaker","sharpness"],"dondozo":["unaware","oblivious","waterveil"],"tatsugiri":["commander","stormdrain"],"tatsugiridroopy":["commander","stormdrain"],"tatsugiristretchy":["commander","stormdrain"],"tatsugiricurlymega":["commander","stormdrain"],"tatsugiridroopymega":["commander","stormdrain"],"tatsugiristretchymega":["commander","stormdrain"],"annihilape":["vitalspirit","innerfocus","defiant"],"clodsire":["poisonpoint","waterabsorb","unaware"],"farigiraf":["cudchew","armortail","sapsipper"],"dudunsparce":["serenegrace","runaway","rattled"],"dudunsparcethreesegment":["serenegrace","runaway","rattled"],"kingambit":["defiant","supremeoverlord","pressure"],"greattusk":["protosynthesis"],"screamtail":["protosynthesis"],"brutebonnet":["protosynthesis"],"fluttermane":["protosynthesis"],"slitherwing":["protosynthesis"],"sandyshocks":["protosynthesis"],"irontreads":["quarkdrive"],"ironbundle":["quarkdrive"],"ironhands":["quarkdrive"],"ironjugulis":["quarkdrive"],"ironmoth":["quarkdrive"],"ironthorns":["quarkdrive"],"frigibax":["thermalexchange","icebody"],"arctibax":["thermalexchange","icebody"],"baxcalibur":["thermalexchange","icebody"],"baxcaliburmega":["thermalexchange"],"gimmighoul":["rattled"],"gimmighoulroaming":["runaway"],"gholdengo":["goodasgold"],"wochien":["tabletsofruin"],"chienpao":["swordofruin"],"tinglu":["vesselofruin"],"chiyu":["beadsofruin"],"roaringmoon":["protosynthesis"],"ironvaliant":["quarkdrive"],"koraidon":["orichalcumpulse"],"miraidon":["hadronengine"],"walkingwake":["protosynthesis"],"ironleaves":["quarkdrive"],"dipplin":["supersweetsyrup","gluttony","stickyhold"],"poltchageist":["hospitality","heatproof"],"poltchageistartisan":["hospitality","heatproof"],"sinistcha":["hospitality","heatproof"],"sinistchamasterpiece":["hospitality","heatproof"],"okidogi":["toxicchain","guarddog"],"munkidori":["toxicchain","frisk"],"fezandipiti":["toxicchain","technician"],"ogerpon":["defiant"],"ogerponwellspring":["waterabsorb"],"ogerponhearthflame":["moldbreaker"],"ogerponcornerstone":["sturdy"],"ogerpontealtera":["embodyaspectteal"],"ogerponwellspringtera":["embodyaspectwellspring"],"ogerponhearthflametera":["embodyaspecthearthflame"],"ogerponcornerstonetera":["embodyaspectcornerstone"],"archaludon":["stamina","sturdy","stalwart"],"hydrapple":["supersweetsyrup","regenerator","stickyhold"],"gougingfire":["protosynthesis"],"ragingbolt":["protosynthesis"],"ironboulder":["quarkdrive"],"ironcrown":["quarkdrive"],"terapagos":["terashift"],"terapagosterastal":["terashell"],"terapagosstellar":["teraformzero"],"pecharunt":["poisonpuppeteer"],"syclar":["compoundeyes","snowcloak","icebody"],"syclant":["compoundeyes","mountaineer","icebody"],"revenankh":["airlock","triage","shedskin"],"embirch":["reckless","leafguard","chlorophyll"],"flarelm":["rockhead","battlearmor","whitesmoke"],"pyroak":["rockhead","battlearmor","contrary"],"breezi":["unburden","owntempo","frisk"],"fidgit":["persistent","vitalspirit","frisk"],"rebble":["levitate","solidrock","sniper"],"tactite":["levitate","technician","sniper"],"stratagem":["levitate","technician","sniper"],"privatyke":["unaware","technician"],"arghonaut":["unaware","technician"],"kitsunoh":["frisk","limber","trace"],"cyclohm":["shielddust","static","damp"],"colossoil":["rebound","guts","unnerve"],"krilowatt":["trace","magicguard","minus"],"voodoll":["voltabsorb","lightningrod","cursedbody"],"voodoom":["voltabsorb","lightningrod","cursedbody"],"scratchet":["scrappy","prankster","vitalspirit"],"tomohawk":["intimidate","prankster","justified"],"necturine":["anticipation","telepathy"],"necturna":["forewarn","telepathy"],"mollux":["dryskin","illuminate"],"cupra":["shielddust","keeneye","magicguard"],"argalis":["shedskin","compoundeyes","overcoat"],"aurumoth":["weakarmor","noguard","lightmetal"],"brattler":["harvest","infiltrator","rattled"],"malaconda":["harvest","infiltrator","drought"],"cawdet":["keeneye","voltabsorb","bigpecks"],"cawmodore":["intimidate","voltabsorb","bigpecks"],"volkritter":["anticipation","infiltrator","unnerve"],"volkraken":["analytic","infiltrator","pressure"],"snugglow":["stormdrain","vitalspirit","telepathy"],"plasmanta":["stormdrain","vitalspirit","telepathy"],"floatoy":["waterveil","heatproof","swiftswim"],"caimanoe":["waterveil","heatproof","lightmetal"],"naviathan":["guts","heatproof","lightmetal"],"crucibelle":["regenerator","moldbreaker","liquidooze"],"crucibellemega":["magicguard"],"pluffle":["naturalcure","aromaveil","friendguard"],"kerfluffle":["naturalcure","aromaveil","friendguard"],"pajantom":["comatose"],"mumbao":["trace","overcoat","solarpower"],"jumbao":["trace","overcoat","drought"],"fawnifer":["overgrow","lightningrod"],"electrelk":["overgrow","galvanize"],"caribolt":["overgrow","galvanize"],"smogecko":["blaze","technician"],"smoguana":["blaze","technician"],"smokomodo":["blaze","technician"],"swirlpool":["torrent","poisonheal"],"coribalis":["torrent","poisonheal"],"snaelstrom":["torrent","poisonheal"],"justyke":["levitate","bulletproof","justified"],"equilibra":["levitate","bulletproof","justified"],"solotl":["regenerator","vitalspirit","magician"],"astrolotl":["regenerator","vitalspirit","magician"],"miasmite":["neutralizinggas","hypercutter","compoundeyes"],"miasmaw":["neutralizinggas","hypercutter","compoundeyes"],"chromera":["colorchange"],"nohface":["frisk","limber","unnerve"],"monohm":["shielddust","static","damp"],"duohm":["shielddust","static","damp"],"dorsoil":["oblivious","guts","unnerve"],"protowatt":["trace","magicguard","minus"],"venomicon":["stamina","powerofalchemy"],"venomiconepilogue":["tintedlens"],"saharascal":["waterabsorb","pickpocket","sandspit"],"saharaja":["waterabsorb","serenegrace","sandspit"],"ababo":["pixilate","rattled","owntempo"],"scattervein":["pixilate","intimidate","owntempo"],"hemogoblin":["pixilate","intimidate","owntempo"],"cresceidon":["multiscale","roughskin","waterveil"],"chuggon":["shellarmor","whitesmoke","slowstart"],"draggalong":["armortail","whitesmoke","slowstart"],"chuggalong":["armortail","whitesmoke","slowstart"],"flox":["static","stickyhold","cudchew"],"shox":["electromorphosis","stickyhold","cudchew"],"ramnarok":["noguard"],"ramnarokradiant":["noguard"],"scraptor":["opportunist","earlybird","pickup"],"obliteryx":["opportunist","earlybird","sniper"],"pokestarsmeargle":["owntempo","technician","moody"],"pokestarufo":["levitate"],"pokestarufo2":["levitate"],"pokestarbrycenman":["levitate"],"pokestarmt":["analytic"],"pokestarmt2":["flashfire"],"pokestartransport":["motordrive"],"pokestargiant":["hugepower"],"pokestarhumanoid":["insomnia"],"pokestarmonster":["pressure"],"pokestarf00":["voltabsorb"],"pokestarf002":["reckless"],"pokestarspirit":["wonderguard"],"pokestarblackdoor":["earlybird"],"pokestarwhitedoor":["blaze"],"pokestarblackbelt":["hugepower"],"pokestarufopropu2":["levitate"]};
  function rngReference(name){
    const key=moveKey(name),v=RNG_REFERENCE[key];
    if(!v)return null;
    return {accuracy:v[0],category:v[1],power:v[2],critRatio:v[3],willCrit:v[4],primaryStatus:v[5],fixedDamage:v[6],multiHit:v[7],secondaryEffects:v[8].map(([chance,kind,value])=>({chance,kind,value})),complexSecondary:v[9]};
  }
  function moveReference(name){
    const key = moveKey(name);
    return (MOVE_DATA && MOVE_DATA[key]) || OFFLINE_MOVE_REFERENCE[key] || null;
  }
  function getMoveAccuracy(name){
    const entry = moveReference(name);
    return entry && typeof entry.accuracy === 'number' ? entry.accuracy : null;
  }
  function getMoveStatusChance(name, status){
    const entry = moveReference(name);
    if(!entry || !entry.statusChances) return null;
    const value = entry.statusChances[status];
    return typeof value === 'number' ? value : null;
  }
  function getMoveSecondaryChance(name, kind, value){
    const entry = moveReference(name);
    if(!entry || !Array.isArray(entry.secondaryEffects)) return null;
    const matches = entry.secondaryEffects.filter(e => e && e.kind === kind && (value == null || e.value === value));
    if(!matches.length) return null;
    const chance = Math.max(...matches.map(e => Number(e.chance)));
    return Number.isFinite(chance) ? chance : null;
  }
  function isLowAccuracyMove(name){
    const acc = getMoveAccuracy(name);
    return acc !== null && acc <= 85;
  }
  // LAB-0012: A logarithmic, capped scale replaces extreme 1/p scores.
  // Every probabilistic event uses the same calibration, so rare events
  // remain notable without a single ordinary critical hit dominating a match.
  function rarityLuck(probability){
    if(typeof probability !== 'number' || probability <= 0 || probability > 1) return 0;
    return Math.min(4, Math.log2(1 / probability));
  }
  function statusDodgeLuck(chance){
    // The event is failure of the status roll. 100% status has no separate roll.
    if(typeof chance !== 'number' || chance <= 0 || chance >= 100) return 0;
    return rarityLuck(1 - (chance / 100));
  }
  function moveDodgeLuck(accuracy){
    if(typeof accuracy !== 'number' || accuracy < 0 || accuracy >= 100) return 0;
    return rarityLuck(1 - (accuracy / 100));
  }
  function lowAccuracyHitLuck(accuracy){
    if(typeof accuracy !== 'number' || accuracy <= 0 || accuracy > 100) return 0;
    return rarityLuck(accuracy / 100);
  }
  function critChance(name){
    const entry = moveReference(name);
    const ratio = entry && typeof entry.critRatio === 'number' ? entry.critRatio : 1;
    // Moves with a guaranteed critical hit are excluded from luck scoring.
    // Their crit is deterministic, so it should not count as a lucky crit.
    // Guaranteed crits are flagged via willCrit (Frost Breath, Storm Throw,
    // Zippy Zap, Wicked Blow, Surging Strikes), not via critRatio.
    if((entry && entry.willCrit) || ratio >= 4 || ['frostbreath','stormthrow','zippyzap','wickedblow','surgingstrikes','flowertrick'].includes(moveKey(name))) return null;
    if(ratio >= 3) return 0.5;
    if(ratio >= 2) return 0.125;
    return 1 / 24;
  }
  function critLuck(name){
    const chance = critChance(name);
    return chance === null ? 0 : rarityLuck(chance);
  }
  function paralysisDodgeLuck(){ return rarityLuck(0.75); }
  function durationLuck(turns){
    // Each *observed lost action* matters; time frozen/asleep on the bench does not.
    // Cap long streaks to prevent one status from outweighing the entire match.
    if(!Number.isFinite(turns) || turns <= 0) return 0;
    return -Math.min(4, turns);
  }
  function newLuckSide(){ return {
    crits:0,critLuck:0,dodges:0,moveDodgeLuck:0,lowAccuracyHits:0,lowAccuracyHitLuck:0,lowAccuracyDodges:0,
    statusDodgeLuck:0,secondaryProcs:0,secondaryLuck:0,secondaryDodges:0,secondaryDodgeLuck:0,
    flinches:0,flinchLuck:0,confusionSelfHits:0,confusionLuck:0,protectSuccesses:0,protectLuck:0,
    fullParalysis:0,paralysisDodgeLuck:0,paralysisDodges:0,sleepTurns:0,sleepEvents:0,sleepDurationLuck:0,
    freezeTurns:0,freezeEvents:0,freezeDurationLuck:0,luckEvents:[]
  }; }
  // ---------- replay parsing ----------

  function canonicalBattleSpecies(name){
    const raw = String(name || '').trim();
    if(!raw) return raw;
    // Form identities must be canonical BEFORE any generic display-name helper:
    // Mega Absol != Mega Absol Z, and Kyogre != Primal Kyogre.
    const form = raw.replace(/_/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-');
    let m = form.match(/^Mega-(.+?)(?:-([XYZ]))?$/i);
    if(m) return m[1]+'-Mega'+(m[2]?'-'+m[2].toUpperCase():'');
    m = form.match(/^(.+?)-Mega-?([XYZ])$/i);
    if(m) return m[1]+'-Mega-'+m[2].toUpperCase();
    m = form.match(/^(.+?)-Mega$/i);
    if(m) return m[1]+'-Mega';
    m = form.match(/^Primal-(Kyogre|Groudon)$/i);
    if(m) return m[1].charAt(0).toUpperCase()+m[1].slice(1).toLowerCase()+'-Primal';
    m = form.match(/^(Kyogre|Groudon)-Primal$/i);
    if(m) return m[1].charAt(0).toUpperCase()+m[1].slice(1).toLowerCase()+'-Primal';
    if(window.SBL?.pokemon?.displayName) return SBL.pokemon.displayName(raw);
    const id = raw.toLowerCase().replace(/[’']/g,'').replace(/_/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-');
    const map = {
      'mimikyu-busted':'Mimikyu','aegislash-blade':'Aegislash','aegislash-shield':'Aegislash',
      'terapagos-terastal':'Terapagos','terapagos-stellar':'Terapagos','terapagos-terastal-form':'Terapagos',
      'palafin-hero':'Palafin','zacian-crowned':'Zacian','zamazenta-crowned':'Zamazenta',
      'eiscue-noice':'Eiscue','morpeko-hangry':'Morpeko','wishiwashi-school':'Wishiwashi',
      'cramorant-gulping':'Cramorant','cramorant-gorging':'Cramorant','darmanitan-zen':'Darmanitan',
      'darmanitan-zen-galar':'Darmanitan-Galar','meloetta-pirouette':'Meloetta','minior-meteor':'Minior',
      'zygarde-10-percent':'Zygarde','zygarde-50-percent':'Zygarde','necrozma-dusk-mane':'Necrozma',
      'necrozma-dawn-wings':'Necrozma','necrozma-ultra':'Necrozma','giratina-origin':'Giratina',
      'shaymin-sky':'Shaymin','hoopa-unbound':'Hoopa','kyurem-black':'Kyurem','kyurem-white':'Kyurem',
      'keldeo-resolute':'Keldeo'
    };
    return map[id] || raw;
  }

  // Permanent battle transformations are credited once to their exact final
  // form (normal Mega, Z Mega, Primal), but the forms stay distinct profiles.
  function permanentFormBase(species){
    const n=normName(canonicalBattleSpecies(species)).trim();
    let m=n.match(/^(.+?) mega(?: ?[xyz])?$/);
    if(m) return m[1];
    m=n.match(/^(.+?) primal$/);
    return m ? m[1] : null;
  }

  // CP4.163: review-only evidence, adapted from the previous Replay Parser Lab
  // v2.6/v2.7. No automatic set attribution or counterfactual KO assertions.
  const GUIDED_SET_SOURCE = 'Smogon Gen 9 OU set snapshot (small verified subset; not National Dex Draft usage)';
  const GUIDED_SETS_BUILTIN = {"Quaquaval":{"Swords Dance":{"moves":["Swords Dance","Aqua Step","Close Combat","Triple Axel"],"item":["Lum Berry","Life Orb"],"ability":"Moxie","nature":["Jolly","Adamant"],"evs":{"atk":252,"def":4,"spe":252}},"Assault Vest":{"moves":["Close Combat","Aqua Step","Knock Off","Rapid Spin"],"item":"Assault Vest","ability":"Moxie","nature":["Adamant","Jolly"],"evs":{"atk":252,"def":4,"spe":252}},"Bulk Up":{"moves":["Bulk Up","Aqua Step","Close Combat",["Roost","Taunt","Ice Spinner"]],"item":"Leftovers","ability":"Moxie","nature":"Adamant","evs":{"hp":144,"atk":252,"spe":112}}},"Amoonguss":{"Defensive":{"moves":["Foul Play","Toxic","Synthesis",["Clear Smog","Giga Drain","Sludge Bomb"]],"ability":"Regenerator","item":"Heavy-Duty Boots","nature":"Bold","evs":{"hp":248,"def":244,"spd":16}}},"Samurott-Hisui":{"Assault Vest":{"moves":["Ceaseless Edge",["Flip Turn","Razor Shell","Aqua Cutter"],["Sucker Punch","Aqua Jet"],["Knock Off","Flip Turn"]],"ability":"Sharpness","item":"Assault Vest","nature":"Adamant","evs":{"hp":248,"atk":84,"spd":124,"spe":52}},"Boots Attacker":{"moves":["Ceaseless Edge",["Razor Shell","Aqua Cutter"],"Knock Off",["Encore","Flip Turn"]],"ability":"Sharpness","item":"Heavy-Duty Boots","nature":"Jolly","evs":{"atk":252,"spd":4,"spe":252}},"Choice Scarf":{"moves":["Ceaseless Edge",["Razor Shell","Aqua Cutter"],"Knock Off",["Flip Turn","Sacred Sword"]],"ability":"Sharpness","item":"Choice Scarf","nature":"Jolly","evs":{"atk":252,"def":4,"spe":252}}},"Arcanine-Hisui":{"Choice Band":{"moves":["Head Smash","Flare Blitz","Extreme Speed",["Close Combat","Double-Edge"]],"ability":"Rock Head","item":"Choice Band","nature":"Jolly","evs":{"atk":252,"spd":4,"spe":252}}},"Dragonite":{"Dragon Dance":{"moves":["Dragon Dance",["Extreme Speed","Ice Spinner"],"Earthquake",["Ice Spinner","Roost","Encore"]],"ability":"Multiscale","item":"Heavy-Duty Boots","nature":["Adamant","Jolly"],"evs":{"atk":252,"def":4,"spe":252}},"Choice Band":{"moves":["Outrage","Extreme Speed",["Earthquake","Ice Spinner"],["Fire Punch","Ice Spinner"]],"ability":"Multiscale","item":"Choice Band","nature":"Adamant","evs":{"atk":252,"def":4,"spe":252}},"Bulky Phazer":{"moves":["Dragon Tail","Extreme Speed","Earthquake","Roost"],"ability":"Multiscale","item":"Heavy-Duty Boots","nature":"Adamant","evs":{"hp":252,"atk":240,"spe":16}}},"Meowscarada":{"Boots Pivot":{"moves":["Knock Off","Flower Trick","Triple Axel","U-turn"],"ability":"Protean","item":"Heavy-Duty Boots","nature":"Jolly","evs":{"atk":252,"spd":4,"spe":252}}},"Scizor":{"Choice Band":{"moves":["Bullet Punch","U-turn","Knock Off",["Close Combat","Dual Wingbeat"]],"ability":"Technician","item":"Choice Band","nature":"Adamant","evs":{"hp":120,"atk":252,"spe":136}}},"Tyranitar":{"Choice Band":{"moves":["Knock Off","Stone Edge","Low Kick","Ice Punch"],"item":"Choice Band","nature":"Adamant","evs":{"atk":252,"spd":4,"spe":252}}},"Zapdos":{"Defensive":{"moves":["Hurricane",["Volt Switch","U-turn"],["Thunder Wave","Discharge"],"Roost"],"ability":"Static","item":"Heavy-Duty Boots","nature":"Bold","evs":{"hp":248,"def":252,"spa":8}}},"Ninetales-Alola":{"Aurora Veil":{"moves":["Aurora Veil","Encore",["Freeze-Dry","Moonblast"],["Moonblast","Snowscape","Roar"]],"ability":"Snow Warning","item":"Light Clay","nature":"Timid","evs":{"hp":252,"def":4,"spe":252}}}};
  let GUIDED_SETS_IMPORTED = null;
  function guidedId(value){return String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');}
  function guidedOptions(value){return Array.isArray(value)?value.flat(Infinity).map(String):value==null?[]:[String(value)];}
  function guidedSetsForSpecies(species){
    const target=guidedId(species), out=[];
    // Imported data can be either species->{setname->set} or a
    // {gen9ou:{species->{setname->set}}} multi-format bundle.
    const sources=[{name:GUIDED_SET_SOURCE,sets:GUIDED_SETS_BUILTIN}];
    if(GUIDED_SETS_IMPORTED) {
      const d=GUIDED_SETS_IMPORTED;
      if(d&&typeof d==='object'&&!Array.isArray(d)){
        const byFormat=Object.keys(d).filter(x=>/^gen\d/.test(x));
        if(byFormat.length)for(const id of byFormat){
          if(!/^gen9/.test(id))continue;
          sources.push({name:`Imported ${id} sets (unverified origin)`,sets:d[id]});
        }else sources.push({name:'Imported competitive sets (unverified origin)',sets:d});
      }
    }
    for(const source of sources)for(const [key, group] of Object.entries(source.sets||{})){
      if(guidedId(key)!==target||!group||typeof group!=='object')continue;
      for(const [name,set] of Object.entries(group))if(set&&typeof set==='object'&&Array.isArray(set.moves))
        out.push({name,source:source.name,set});
    }
    return out;
  }
  function extractGuidedEvidence(rows){
    // Side + nickname avoids mixing opponents or two identically named species.
    const slotKey=Object.create(null), facts=Object.create(null);
    const slot=s=>String(s||'').match(/^(p[1-4][a-f]):/)?.[1]||null;
    const owner=s=>{const k=slot(s);return k?slotKey[k]:null;};
    const note=(id)=>facts[id]||null;
    for(const raw of rows){
      const p=raw.split('|'),op=p[1],key=slot(p[2]);
      if(['switch','drag','replace'].includes(op)&&key){
        const side=key.slice(0,2),nickname=String(p[2]).slice(String(p[2]).indexOf(':')+1).trim();
        const id=side+'|'+nickname;
        if(op==='replace' && facts[slotKey[key]]) facts[slotKey[key]].identityUncertain=true;
        slotKey[key]=id;
        const species=String(p[3]||'').split(',')[0];
        if(!facts[id])facts[id]={side,nickname,species,moves:[],item:null,ability:null,itemEvidence:false,abilityEvidence:false,identityUncertain:op==='replace'};
        else if(facts[id].species!==species)facts[id].identityUncertain=true;
      }
      if(op==='-transform'&&key){const f=note(owner(p[2]));if(f)f.identityUncertain=true;}
      if(op==='move'&&key){
        const f=note(owner(p[2]));if(f&&p[3]&&!f.moves.includes(p[3]))f.moves.push(p[3]);
        if(f&&['Transform'].includes(p[3]))f.identityUncertain=true;
      }
      if(['-item','-enditem'].includes(op)&&key){
        const f=note(owner(p[2]));if(f&&p[3]){f.item=p[3];f.itemEvidence=true;}
      }
      if(['-ability','-endability'].includes(op)&&key){
        const f=note(owner(p[2]));if(f&&p[3]){f.ability=p[3];f.abilityEvidence=true;}
      }
      if(['-damage','-heal'].includes(op)){
        const item=String(p[4]||'').match(/\[from\] item: ([^|]+)/);
        const f=note(owner(String(p[5]||'').replace(/^\[of\] /,'')))||note(owner(p[2]));
        if(item&&f){f.item=item[1];f.itemEvidence=true;}
      }
      if(op==='-start'&&String(p[3]||'').toLowerCase().includes('illusion')){
        const f=note(owner(p[2]));if(f)f.identityUncertain=true;
      }
    }
    return facts;
  }
  // LAB-0021: Retrospective guided set search. These scores rank assumptions,
  // not probabilities that a coach actually used a set. No luck/stat changes.
  function guidedRole(ev){
    const moves=(ev.moves||[]).map(guidedId);
    if(moves.some(x=>['swordsdance','dragondance','nastyplot','calmmind','bulkup','honeclaws','shellsmash'].includes(x)))return 'setup';
    if(moves.some(x=>['recover','roost','synthesis','slackoff','wish','softboiled','moonlight','strengthsap'].includes(x)))return 'bulky';
    if(moves.some(x=>['uturn','voltswitch','flipturn','partingshot','teleport'].includes(x)))return 'pivot';
    return 'unknown';
  }
  function guidedSetRole(entry){
    const n=guidedId(entry.name),m=guidedOptions(entry.set.moves).map(guidedId);
    if(/swordsdance|dragondance|bulkup|calmmind|nastyplot|setup/.test(n)||m.some(x=>['swordsdance','dragondance','bulkup','calmmind','nastyplot'].includes(x)))return 'setup';
    if(/defensive|bulky|wall|phazer|support/.test(n)||m.some(x=>['recover','roost','synthesis','wish','moonlight'].includes(x)))return 'bulky';
    if(/pivot|scarf/.test(n)||m.some(x=>['uturn','voltswitch','flipturn'].includes(x)))return 'pivot';
    return 'offensive';
  }
  function guidedFormatBonus(source){
    const x=String(source||'').toLowerCase();
    return /gen9natdex|gen9nationaldex/.test(x)?5:/gen 9|gen9/.test(x)?3:0;
  }
  function rankGuidedSets(evidence){
    if(!evidence?.species)return {status:'missing-species',candidates:[],revealedMoves:[]};
    if(evidence.identityUncertain)return {status:'identity-uncertain',candidates:[],revealedMoves:[...(evidence.moves||[])],warning:'Illusion or Transform makes the displayed identity unsafe for automated set suggestions.'};
    const sets=guidedSetsForSpecies(evidence.species), knownMoves=[...new Set((evidence.moves||[]).map(String))];
    const scored=[], adapted=[], role=guidedRole(evidence);
    for(const entry of sets){
      const set=entry.set, possibleMoves=guidedOptions(set.moves),match=knownMoves.filter(m=>possibleMoves.some(x=>guidedId(x)===guidedId(m)));
      const unmatched=knownMoves.filter(m=>!match.includes(m));
      const items=guidedOptions(set.item),abilities=guidedOptions(set.ability);
      const itemMismatch=!!(evidence.itemEvidence&&items.length&&!items.some(x=>guidedId(x)===guidedId(evidence.item)));
      const abilityMismatch=!!(evidence.abilityEvidence&&abilities.length&&!abilities.some(x=>guidedId(x)===guidedId(evidence.ability)));
      const itemMatch=!!(evidence.itemEvidence&&items.length&&!itemMismatch);
      const abilityMatch=!!(evidence.abilityEvidence&&abilities.length&&!abilityMismatch);
      const setRole=guidedSetRole(entry);
      // Unknown item/ability are neutral. Revealed contradictions are never
      // passed off as exact matches: only show explicitly adapted candidates.
      const score=Math.min(60,match.length*15)+(itemMatch?20:0)+(abilityMatch?10:0)+guidedFormatBonus(entry.source)+2+(role!=='unknown'&&setRole===role?3:0);
      const candidate={name:entry.name,source:entry.source,score,role:setRole,
        matchedMoves:match,unmatchedMoves:unmatched,moveCoverage:knownMoves.length?match.length/knownMoves.length:null,
        itemAgreement:evidence.itemEvidence?(itemMismatch?'conflict':items.length?'confirmed':'not-listed'):'unknown',
        abilityAgreement:evidence.abilityEvidence?(abilityMismatch?'conflict':abilities.length?'confirmed':'not-listed'):'unknown',
        assumptions:{items,abilities,natures:guidedOptions(set.nature),evSpreads:Array.isArray(set.evs)?set.evs:[set.evs||{}],ivs:set.ivs||{},possibleMoves:set.moves},
        // A calc candidate replaces its possible moves with the moves confirmed
        // in the replay. We preserve the source moves for traceability.
        calculatorMoves:[...knownMoves],
        requiredOverrides:{item:itemMismatch?evidence.item:null,ability:abilityMismatch?evidence.ability:null},
        basis:'competitive-example-not-confirmed'};
      if(itemMismatch||abilityMismatch||!match.length)adapted.push(candidate);else scored.push(candidate);
    }
    const ordering=(a,b)=>b.score-a.score||b.matchedMoves.length-a.matchedMoves.length||a.name.localeCompare(b.name);
    scored.sort(ordering);adapted.sort(ordering);
    const selection=[];
    // Primary best match; alternative is meaningfully different in role/spread.
    const add=c=>{if(c&&!selection.includes(c))selection.push(c);};
    add(scored[0]);
    add(scored.find(c=>c.role!==selection[0]?.role||JSON.stringify(c.assumptions.evSpreads)!==JSON.stringify(selection[0]?.assumptions.evSpreads)));
    add(scored.find(c=>!selection.includes(c)));
    // If no compatible set exists, present one explicit adaptation rather
    // than leaving known species/moves unusable (e.g. Rocky Helmet Amoonguss).
    if(!selection.length)add(adapted[0]);
    const primary=selection[0];
    const confidence=primary&&primary.matchedMoves.length>=3&&(itemMatchSafe(primary)||primary.abilityAgreement==='confirmed')?'moderate':'low';
    const status=!sets.length?'no-sample-sets':!scored.length?'adapted-only':'candidates';
    return {status,confidence,candidateCount:scored.length,sourceSetCount:sets.length,uniqueMovesKnown:knownMoves.length,
      revealedMoves:knownMoves,revealedItem:evidence.itemEvidence?evidence.item:null,revealedAbility:evidence.abilityEvidence?evidence.ability:null,
      candidates:selection.slice(0,3),adaptedCandidates:adapted.slice(0,3),
      boundaries:{offensive:'252 relevant attacking EVs; compare positive and neutral nature',defensive:'252 HP and 252 relevant defense EVs; compare positive and neutral nature',status:'manual sensitivity check only; no damage rolls computed'},
      warning:'Competitive sets are approximate draft starting points. A top match is not proof of the hidden EVs, nature, or item. No damage calculation has been performed.'};
  }
  function itemMatchSafe(c){return c.itemAgreement==='confirmed';}
  function attachGuidedSetsToCases(cases, rows){
    const facts=extractGuidedEvidence(rows);
    const bySideSpecies=Object.create(null);
    for(const f of Object.values(facts)){
      const k=f.side+'|'+guidedId(f.species);(bySideSpecies[k]||=[]).push(f);
    }
    for(const c of cases){
      for(const role of ['attacker','defender']){
        const mon=c[role], group=bySideSpecies[(mon?.side||'')+'|'+guidedId(mon?.species)]||[];
        let f=group.find(x=>x.nickname===mon?.nickname);
        // Ambiguous same-species duplicates must not borrow each other's moves.
        if(!f&&group.length===1)f=group[0];
        const guided=f?rankGuidedSets(f):{status:group.length>1?'ambiguous-identity':'no-observed-identity',candidates:[]};
        mon&&(mon.guidedSetMatch=guided);
      }
      c.guidedSetStatus='suggestions-only';
      c.calculatorEngine='not-available-in-offline-parser';
      c.damageRolls=null;
      c.result='requires-external-damage-calculation';
    }
  }
  function parseLog(json, replayId, options={}){
    const lines = json.log.split('\n');
    // One event-indexed classification serves the luck totals and review feed.
    // Only visible evidence establishes conditional guarantees; unknown sets
    // remain unknown. Modern stage bonuses are not applied to older formats.
    const abilityObservations=new Map();
    function classifyGuaranteedCrits(rows){
      const result=new Set(),active=new Map(),native=new Map();
      const record=(i,id,kind,ability,cause)=>{if(!id)return;const list=abilityObservations.get(i)||[];list.push({slot:id,kind,ability:ability||null,cause:cause||null});abilityObservations.set(i,list);};
      const slot=x=>String(x||'').match(/^(p[1-4][a-f]):/)?.[1];
      const effect=x=>moveKey(String(x||'').replace(/^(?:move|ability|item):\s*/i,''));
      const formatGen=Number(String(json.formatid||json.format||'').match(/gen\s*(\d+)/i)?.[1]||String(replayId||'').match(/^gen(\d+)/i)?.[1]||0);
      const high=new Set(['aeroblast','aircutter','aquacutter','attackorder','blazekick','crabhammer','crosschop','crosspoison','drillrun','karatechop','leafblade','nightslash','poisontail','psychocut','razorleaf','razorwind','shadowclaw','slash','skyattack','snipeshot','spacialrend','stoneedge','triplearrows']);
      let gen=formatGen,turn=0,last=null,magicRoom=false;
      for(let i=0;i<rows.length;i++){
        const p=rows[i].split('|'),op=p[1],id=slot(p[2]),key=effect(p[3]),a=active.get(id);
        if(op==='gen')gen=Number(p[2])||gen;
        if(op==='turn'){turn=Number(p[2])||turn;last=null;}
        if(op==='switch'||op==='drag'||op==='replace'){
          if(id){
            const species=effect(String(p[3]||'').split(',')[0]),identity=id.slice(0,2)+'|'+effect(String(p[2]||'').split(':').slice(1).join(':'))+'|'+species;
            // A replace is Illusion revelation, not an ordinary switch.
            // Do not reuse ability facts of the displayed disguise.
            const known=op==='replace'?null:native.get(identity)||null;
            active.set(id,{identity,species,status:String(p[4]||'').match(/\b(psn|tox|brn|par|slp|frz)\b/)?.[1]||null,focus:0,laser:null,item:null,ability:known,changed:op==='replace',suppressed:false,embargo:false,gasEnding:false});
            if(known)record(i,id,'restored',known,'previous confirmed reveal');
          }
          continue;
        }
        if(op==='-fieldstart'&&effect(p[2])==='magicroom')magicRoom=true;
        if(op==='-fieldend'&&effect(p[2])==='magicroom')magicRoom=false;
        if(a){
          const tags=p.slice(4).join('|'),from=tags.match(/\[from\]\s*([^|\[]+)/i)?.[1]||'',of=slot(tags.match(/\[of\]\s*([^|]+)/i)?.[1]);
          const observe=(who,state,value,kind,cause)=>{
            if(!state||!value)return;
            state.ability=value;state.gasEnding=false;
            if(kind==='changed')state.changed=true;
            if(!state.changed&&state.identity)native.set(state.identity,value);
            record(i,who,kind,value,cause);
          };
          if(op==='-ability')observe(id,a,key,from?'changed':'revealed',from||'ability event');
          if(op==='-endability'){a.suppressed=true;record(i,id,'suppressed',a.ability,'Gastro Acid');}
          if(op==='-activate'&&['skillswap','wanderingspirit'].includes(key)){
            const other=active.get(of);
            if(other&&of!==id){
              const prev=a.ability,otherPrev=other.ability;
              a.changed=true;other.changed=true;
              // If the simulator omits the names, swap only what was actually known.
              // Explicit later -ability lines may reveal additional information.
              a.ability=otherPrev;other.ability=prev;
              a.gasEnding=other.gasEnding=false;
              record(i,id,'changed',a.ability,p[3]);record(i,of,'changed',other.ability,p[3]);
            }else{a.changed=true;a.ability=null;record(i,id,'changed',null,p[3]);}
          }else if(op==='-activate'&&/^ability:/i.test(String(p[3]||''))){
            observe(id,a,key,'activated',p[3]);
            if(['mummy','lingeringaroma'].includes(key)&&of&&of!==id)observe(of,active.get(of),key,'changed',p[3]);
          }
          // Ability healing and explicitly owned damage/status effects are
          // revelations even without a separate -ability message.
          const abilityTag=from.match(/^ability:\s*(.+)$/i)?.[1];
          if(abilityTag&&['-heal','-damage','-status','-immune','-boost','-unboost'].includes(op)){
            const owner=of||(op==='-heal'||op==='-immune'?id:null);
            if(owner)observe(owner,active.get(owner),effect(abilityTag),'effect',from);
          }
          if(op==='-item')a.item=key;
          if(op==='-enditem')a.item=null;
          if(op==='-status')a.status=key;
          if(op==='-curestatus')a.status=null;
          if(op==='-start'){
            if(key==='focusenergy')a.focus=2;
            if(key==='laserfocus')a.laser=turn+1;
            if(key==='gastroacid'){a.suppressed=true;record(i,id,'suppressed',a.ability,'Gastro Acid');}
            if(key==='embargo')a.embargo=true;
          }
          if(op==='-end'){
            if(key==='focusenergy')a.focus=0;
            if(key==='laserfocus')a.laser=null;
            if(key==='gastroacid'){a.suppressed=false;record(i,id,'restored',a.ability,'Gastro Acid ended');}
            if(key==='neutralizinggas'){a.gasEnding=true;record(i,id,'ended',a.ability,'Neutralizing Gas ended');}
            if(key==='embargo')a.embargo=false;
          }
          if(op==='-transform'){
            const copied=active.get(slot(p[3]));a.changed=true;a.ability=copied?.ability||null;a.focus=copied?.focus||0;a.laser=null;a.species=copied?.species||'';
            record(i,id,'changed',a.ability,'Transform');
          }
          if(op==='-mega'||op==='-primal'||op==='-burst'||op==='-formechange'||op==='detailschange'){
            a.changed=true;a.ability=null;a.gasEnding=false;
            if(op==='-formechange'||op==='detailschange')a.species=effect(String(p[3]||'').split(',')[0]);
            record(i,id,'unknown',null,'Form change');
          }
          if(op==='faint'){active.delete(id);}
        }
        if(op==='move')last={source:id,move:p[3]||'',turn};
        if(op!=='-crit'||!last||last.turn!==turn)continue;
        const user=active.get(last.source),target=active.get(id),m=moveKey(last.move);
        if(critChance(last.move)===null){result.add(i);continue;}
        if(!user)continue;
        const gas=[...active.values()].some(x=>x!==user&&x.ability==='neutralizinggas'&&!x.suppressed&&!x.gasEnding);
        const ability=user.suppressed||(gas&&user.item!=='abilityshield')?null:user.ability;
        if((user.laser!==null&&turn<=user.laser)||(ability==='merciless'&&['psn','tox'].includes(target?.status))){result.add(i);continue;}
        if(gen<6)continue;
        const item=magicRoom||user.embargo||ability==='klutz'?null:user.item;
        const itemStage=['scopelens','razorclaw'].includes(item)?1:((['stick','leek'].includes(item)&&['farfetchd','farfetchdgalar','sirfetchd'].includes(user.species))||(item==='luckypunch'&&user.species==='chansey'))?2:0;
        const moveStage=Math.max(high.has(m)?1:0,(moveReference(last.move)?.critRatio||1)-1);
        if(user.focus+itemStage+(ability==='superluck'?1:0)+moveStage>=3)result.add(i);
      }
      return result;
    }
    const guaranteedCrits=classifyGuaranteedCrits(lines);
    // LAB-0017: Evaluate each missed attack without guessing unseen damage.
    // The labels describe observed *follow-up*, not a simulated outcome or
    // proof that a miss changed the eventual winner.
    function inspectMissImpact(rows){
      const hp=Object.create(null), species=Object.create(null), identities=Object.create(null), results=[]; let turn=0, lastAction=null;
      const slotOf=s=>{const m=String(s||'').match(/^(p[1-4][a-f]):/);return m?m[1]:null;};
      const hpOf=(s,previous)=>{
        const m=String(s||'').match(/^(\d+)\/(\d+)/);
        if(m&&Number(m[2])>0)return {current:Number(m[1]),max:Number(m[2])};
        return String(s||'').startsWith('0 fnt')&&previous?{current:0,max:previous.max}:null;
      };
      for(const raw of rows){
        const p=raw.split('|'),op=p[1],slot=slotOf(p[2]);
        if(op==='turn') turn=Number(p[2])||turn;
        if((op==='switch'||op==='drag'||op==='replace')&&slot){
          const v=hpOf(p[4],hp[slot]);if(v)hp[slot]=v; species[slot]=String(p[3]||'').split(',')[0]; identities[slot]=String(p[2]||'');
        }
        if((op==='-damage'||op==='-heal'||op==='-sethp')&&slot){
          const v=hpOf(p[3],hp[slot]);if(v)hp[slot]=v;
        }
        if(op==='move') lastAction={slot,turn,move:String(p[3]||'')};
        if(op==='-miss'){
          const attacker=slot, target=slotOf(p[3]);
          const before=target&&hp[target] ? hp[target].current/hp[target].max*100 : null;
          const rec={turn,attacker:attacker||null,target:target||null,move:lastAction&&lastAction.slot===attacker?lastAction.move:'Unknown',targetHpBeforeMiss:before===null?null:Math.round(before*10)/10, targetSpecies:target?species[target]||null:null,attackerSpecies:attacker?species[attacker]||null:null, targetIdentity:target?identities[target]||null:null,
            classification:'unknown',confidence:'low',targetActedAfterMiss:false,targetScoredKoAfterMiss:false,
            explanation:'The move missed, but the replay does not show how much damage it would have dealt. Its importance cannot be established.'};
          results.push(rec);
        }
        if(op==='move'&&slot){
          for(const r of results){
            if(r.target!==slot || r.targetIdentity!==identities[slot] || r.targetActedAfterMiss || turn<r.turn || turn>r.turn+1)continue;
            r.targetActedAfterMiss=true;
          }
        }
        if(op==='faint'&&slot&&lastAction){
          for(const r of results){
            if(r.target!==lastAction.slot || r.targetIdentity!==identities[lastAction.slot] || r.targetScoredKoAfterMiss || turn<r.turn || turn>r.turn+1 || slot===r.target)continue;
            if(lastAction.turn!==turn)continue;
            r.targetScoredKoAfterMiss=true;
          }
        }
      }
      for(const r of results){
        if(r.targetScoredKoAfterMiss && r.targetHpBeforeMiss!==null && r.targetHpBeforeMiss<=30){
          r.classification='possible-turning-point';r.confidence='low';
          r.explanation=`The attack missed${r.targetHpBeforeMiss===null?'':` when the target had about ${r.targetHpBeforeMiss}% HP`}. The target then acted and an opponent fainted shortly afterwards. Its low HP makes this worth reviewing, but we CANNOT tell whether the missed move would have knocked it out.`;
        }else if(r.targetActedAfterMiss){
          r.classification='continued-to-act';r.confidence='medium';
          r.explanation=`The attack missed${r.targetHpBeforeMiss===null?'':` when the target had about ${r.targetHpBeforeMiss}% HP`}. The target then used a move${r.targetScoredKoAfterMiss?' and an opponent fainted shortly afterwards':''}. The replay confirms it had another opportunity to act, but cannot establish whether the miss was decisive.`;
        }else{
          r.classification='unknown';r.confidence='low';
          r.explanation=`The attack missed${r.targetHpBeforeMiss===null?'':` when the target had about ${r.targetHpBeforeMiss}% HP`}. There is insufficient evidence to say it changed the battle. No damage is invented.`;
        }
      }
      return results;
    }
    // LAB-0018: Calculator handoff. Record visible facts at the exact event,
    // without inferring EVs/IVs/nature or manufacturing a damage distribution.
    // These cases can be passed to @smogon/calc by a future trusted adapter or
    // checked manually in the Showdown calculator. All rolls are external input.
    function collectDamageCalcCases(rows){
      const active=Object.create(null), boosts=Object.create(null), hp=Object.create(null);
      const knownItems=Object.create(null), knownAbilities=Object.create(null);
      const screens={p1:new Set(),p2:new Set()};
      const field={weather:null,terrain:null};
      const cases=[]; let turn=0, latest=null, sequence=0,lineIndex=-1;
      const slot=s=>String(s||'').match(/^(p[1-4][a-f]):/)?.[1]||null;
      const side=s=>String(s||'').match(/^(p[1-4])/)?.[1]||null;
      const hpValue=(s,old)=>{const m=String(s||'').match(/^(\d+)\/(\d+)/);return m&&Number(m[2])>0?{current:Number(m[1]),max:Number(m[2])}:String(s||'').startsWith('0 fnt')&&old?{current:0,max:old.max}:null;};
      const hpPct=s=>hp[s]?Math.round(1000*hp[s].current/hp[s].max)/10:null;
      const snapshot=s=>s?{
        species:active[s]?.species||null,nickname:active[s]?.nickname||null,side:side(s),
        hpPercent:hpPct(s),hpNumerator:hp[s]?.current??null,hpDenominator:hp[s]?.max??null,
        boosts:Object.assign({},boosts[s]||{}),item:knownItems[s]||null,ability:knownAbilities[s]||null
      }:null;
      for(const raw of rows){
        lineIndex++;
        const p=raw.split('|'), op=p[1], s=slot(p[2]);
        if(op==='turn'){turn=Number(p[2])||turn;latest=null;}
        if((op==='switch'||op==='drag'||op==='replace')&&s){
          active[s]={species:String(p[3]||'').split(',')[0],nickname:String(p[2]||'').split(': ').slice(1).join(': ')};
          const v=hpValue(p[4],hp[s]);if(v)hp[s]=v;
          boosts[s]={};knownItems[s]=null;knownAbilities[s]=null;
        }
        if((op==='-damage'||op==='-heal'||op==='-sethp')&&s){
          const v=hpValue(p[3],hp[s]);if(v)hp[s]=v;
          const item=String(p[4]||'').match(/\[from\] item: ([^|]+)/);
          const owner=slot(String(p[5]||'').replace(/^\[of\] /,''))||s;
          if(item&&owner)knownItems[owner]=item[1];
        }
        if(op==='-item'&&s)knownItems[s]=p[3]||null;
        if(op==='-enditem'&&s)knownItems[s]=null;
        if(op==='-ability'&&s)knownAbilities[s]=p[3]||null;
        if((op==='-boost'||op==='-unboost'||op==='-setboost')&&s){
          const key=String(p[3]||''),amt=Number(p[4])||0;
          if(op==='-setboost') (boosts[s]||={})[key]=amt;
          else (boosts[s]||={})[key]=Math.max(-6,Math.min(6,Number(boosts[s]?.[key]||0)+(op==='-unboost'?-amt:amt)));
        }
        if(op==='-clearboost'&&s)boosts[s]={};
        if(op==='-clearallboost')for(const x of Object.keys(boosts))boosts[x]={};
        if(op==='-weather')field.weather=p[2]==='none'?null:p[2];
        if(op==='-fieldstart'&&String(p[2]||'').includes('Terrain'))field.terrain=String(p[2]).replace(/^move: /,'');
        if(op==='-fieldend'&&String(p[2]||'').includes('Terrain'))field.terrain=null;
        if(op==='-sidestart'||op==='-sideend'){
          const k=side(p[2]),which=String(p[3]||'').replace(/^move: /,'');
          if(k&&screens[k]&&['Reflect','Light Screen','Aurora Veil'].includes(which)){
            if(op==='-sidestart')screens[k].add(which);else screens[k].delete(which);
          }
        }
        if(op==='move'){
          const target=slot(p[4]);
          latest={attacker:s,target,move:p[3]||null,turn};
        }
        if((op==='-miss'||op==='-crit')&&latest){
          const target=op==='-miss'?slot(p[3]):s;
          if(op==='-crit'&&(target!==latest.target||guaranteedCrits.has(lineIndex)))continue;
          const attacker=latest.attacker;
          const rec={id:`${turn}-${op==='-crit'?'crit':'miss'}-${++sequence}`,turn,type:op==='-crit'?'critical-hit':'miss',
            attacker:snapshot(attacker),defender:snapshot(target),move:latest.move,
            weather:field.weather,terrain:field.terrain,
            defenderScreens:[...(screens[side(target)]||[])],
            visibleHpWarning:'Showdown HP is frequently rounded; exact maximum HP and hidden sets are not known.',
            missingInputs:['attacker level/EVs/IVs/nature','defender level/EVs/IVs/nature','unrevealed items and abilities','other unlogged modifiers'],
            result:'requires-damage-calculation',damageRolls:null,verifiedKoChance:null};
          if(rec.defender?.hpPercent===null)rec.missingInputs.push('target HP before event');
          cases.push(rec);
          latest.caseRef=rec;
        }
      }
      return cases;
    }
    // An explicit multi-hit note is essential: a KO with two connected Triple Axel
    // hits does not imply a guaranteed KO when the move can miss on each hit.
    const REVIEW_MULTI_HIT = {
      tripleaxel:{minHits:1,maxHits:3,variablePowerPerHit:true,perHitAccuracy:90},
      triplekick:{minHits:1,maxHits:3,variablePowerPerHit:true,perHitAccuracy:90},
      populationbomb:{minHits:1,maxHits:10,variablePowerPerHit:false,perHitAccuracy:null}
    };
    const damageCalcCases = collectDamageCalcCases(lines);
    for(const c of damageCalcCases){
      const multi=REVIEW_MULTI_HIT[moveKey(c.move)];
      c.multihit=multi?{...multi,hitCountObserved:null,accuracyModel:'Separate per-hit checks; actual accuracy may depend on effects and item/ability.'}:null;
      c.pokemonIdentityNote='The displayed form may represent Illusion or Transform; verify the physical Pokémon before choosing a calculator set.';
    }
    // Hit counts are preserved for review only when associated with a logged
    // critical-hit case (a miss has no connected hits). This never alters luck.
    let recentReview=null;
    for(const line of lines){
      const p=line.split('|'),op=p[1];
      if(op==='move')recentReview=null;
      if(op==='-crit')recentReview=damageCalcCases.find(c=>c.type==='critical-hit'&&c.defender?.side===String(p[2]||'').slice(0,2)&&c.multihit&&c.multihit.hitCountObserved==null);
      if(op==='-hitcount' && recentReview?.multihit){
        const n=Number(p[3]);
        if(Number.isInteger(n)&&n>0)recentReview.multihit.hitCountObserved=n;
      }
    }
    attachGuidedSetsToCases(damageCalcCases, lines);
    const missImpact = inspectMissImpact(lines);
    let nextMissImpact = 0;

    // LAB-0012: Pre-read crits in battle order to obtain their observed HP impact.
    // Showdown shows HP rounded to percent and censors overkill damage. We NEVER
    // assert that a critical hit CAUSED a KO from the replay alone. We classify
    // surviving hits by visible extra damage and mark all crit KOs as uncertain.
    function inspectCriticalHits(rows){
      const hp = Object.create(null), found = new Map(), pending = [];let index=-1;
      function slotOf(raw){ const m = String(raw||'').match(/^(p[1-4][a-f]):/);return m?m[1]:null; }
      function hpOf(raw){
        const m=String(raw||'').match(/^(\d+)\/(\d+)/);
        if(!m || Number(m[2])<=0) return null;
        return {current:Number(m[1]),max:Number(m[2])};
      }
      for(const raw of rows){
        index++;
        const p=raw.split('|'), op=p[1], slot=slotOf(p[2]);
        if((op==='switch'||op==='drag'||op==='replace'||op==='-heal'||op==='-sethp') && slot){
          const h=hpOf(op==='-heal'||op==='-sethp'?p[3]:p[4]);if(h)hp[slot]=h;
        } else if(op==='-crit'){
          const record={target:slot,classification:'unknown',score:1.5,why:'The replay does not show enough HP information to estimate the extra damage.'};
          found.set(index,record);pending.push(record);
        } else if(op==='-damage' && slot){
          const before=hp[slot];
          const after=hpOf(p[3]) || (String(p[3]||"").trim().startsWith("0 fnt") && before ? {current:0,max:before.max} : null);
          const index=pending.findIndex(x=>x.target===slot);
          if(index>=0){
            const crit=pending.splice(index,1)[0];
            if(before&&after&&before.max===after.max&&after.current<=before.current){
              const loss=before.current-after.current;
              if(after.current===0){
                crit.classification='knockout-uncertain';crit.score=3;
                crit.why='The target fainted, but the replay cannot prove whether a normal hit would also have knocked it out.';
              }else if(loss>0){
                const estimatedExtra=loss / before.max * 100 / 3;
                if(estimatedExtra<=5){crit.classification='small-extra-damage';crit.score=1;}
                else if(estimatedExtra<=15){crit.classification='moderate-extra-damage';crit.score=2;}
                else{crit.classification='large-extra-damage';crit.score=3;}
                crit.why='The target survived. The extra damage is estimated from the visible hit; damage rolls and stat changes make this approximate.';
              }
            }
          }
          if(after)hp[slot]=after;
        } else if(op==='faint'&&slot){hp[slot]={current:0,max:hp[slot]?.max||100};}
      }
      return found;
    }
    const critCases=inspectCriticalHits(lines);
    const players = {p1:'', p2:''};
    const slots = {}; // slotId -> {species, hp, side, monId}
    let nextMonInstance = 0;
    // Reuse a battle identity by side + nickname, never by displayed species.
    // The nickname belongs to the physical Pokémon even while Zoroark is under
    // Illusion, so this lets switches preserve persistent state without merging
    // a disguised Zoroark into an already-seen Pokémon of the displayed species.
    const persistentMonIds = {}; // side|true nickname -> stable physical identity
    // Showdown's Illusion |replace| explicitly provides the NEW (true) nickname.
    // Pre-read complete switch stints so a Zoroark disguised as Landorus never
    // steals Landorus's persistent ID, even if the REAL Landorus appears later.
    // Index per switch event (not per slot or disguise name): supports doubles,
    // duplicate-looking disguises, re-entry, and revealed deaths in either order.
    const revealedSwitches = new Map();
    const activeSwitchIndex = new Map();
    for(let idx=0;idx<lines.length;idx++){
      const parts=lines[idx].split('|'), op=parts[1];
      const raw=String(parts[2]||'');
      const match=raw.match(/^(p[1-4][a-f]):/);
      if(!match) continue;
      const slot=match[1];
      if(op==='switch'||op==='drag') activeSwitchIndex.set(slot,idx);
      else if(op==='replace'){
        const initial=activeSwitchIndex.get(slot);
        if(initial!=null){
          const trueSpecies=String(parts[3]||'').split(',')[0].trim();
          const trueNickname=raw.slice(raw.indexOf(':')+1).trim();
          if(trueSpecies) revealedSwitches.set(initial,{species:trueSpecies,nickname:trueNickname||trueSpecies});
        }
      }
    }
    const mons = {}; // unique battle-stint id -> stats
    const appearedThisReplay = new Set();
    const teamRoster = {p1:[], p2:[]};
    let lastMove = null; // {source, target, move}
    let currentTurn = 0;
    let winner = null;
    const parseWarnings=[];
    // Separate measured HP loss from damage credited to an opponent. The
    // residual bucket is intentionally not assigned to a random Pokémon.
    const attribution={observedDamage:0,creditedDirect:0,creditedIndirect:0,unattributedDamage:0,unattributedFaints:0,invalidHpEvents:0};
    // Optional diagnostics only: no extra event ledger in saved replays.
    const audit=options?.auditEvidence===true?{damage:[],damageCount:0,provenance:[],provenanceCount:0,lifeOrbAssists:[],lifeOrbAssistCount:0,faintTrace:[],faintTraceCount:0}:null;
    function auditOrigin(event,slot,effect,source,explicit){if(!audit)return;audit.provenanceCount++;if(audit.provenance.length>=300)return;const rec={turn:currentTurn,event,slot,subject:slots[slot]?.species||null,effect:safeEffect(effect),sourceSide:source?.side||null,source:source?.species||null,explicitSourceSlot:explicit||null,previousMove:lastMove?.turn===currentTurn?safeEffect(lastMove.move):null,previousMoveSource:lastMove?.turn===currentTurn?lastMove.source:null,previousMoveTargets:lastMove?.turn===currentTurn?lastMove.targets:[]};audit.provenance.push(rec);deferIdentityLabel(rec,'source',source);}
    const safeEffect=x=>String(x||'').replace(/[^a-z0-9 .:'-]/gi,'').slice(0,80);
    // Persistent, compact HP flow totals. Independent of KO attribution.
    const hpFlows=new Map(),lastHealthByMon=new Map(),abilityEvents=[],revivableByMon=new Set();
    let leechRecovery=null;
    const wishBySlot=new Map(),sacrificeBySlot=new Map(),nicknamesBySide=new Map(),substituteHits=new Map(),substituteActive=new Set(),disguisePending=new Map();
    let synchronizePending=null,terrainState=null;
    // Explicit successful guard, blocked attack, then immediate status evidence.
    // Keep this independent of RNG and ordinary move-secondary tracking.
    const burningGuards=new Map();let pendingGuardBurn=null;
    const terrainNames=new Set(['grassyterrain','electricterrain','psychicterrain','mistyterrain']);
    const costMoves=new Set(['substitute','bellydrum','clangoroussoul','filletaway','shedtail','curse']);
    function rememberNickname(side,nickname,stats){
      if(!stats||!nickname)return;
      const k=side+'|'+normName(nickname),old=nicknamesBySide.get(k);
      if(!nicknamesBySide.has(k))nicknamesBySide.set(k,stats);
      else if(old!==stats)nicknamesBySide.set(k,null);
    }
    function taggedSupportActor(side,tags,tag){
      const raw=tags.split('|').find(x=>x.startsWith('['+tag+']'))?.slice(tag.length+2).trim();
      if(!raw)return null;
      const match=raw.match(/^(p[1-4][a-f]):\s*(.*)$/i);
      if(match&&sideOf(match[1])!==side)return null;
      return nicknamesBySide.get(side+'|'+normName(match?match[2]:raw))||null;
    }
    function supportActor(slot,tags,k){
      const target=ensureMon(slot),side=sideOf(slot);
      if(!target)return null;
      if(k==='wish'){
        const pending=wishBySlot.get(slot);
        const nickname=tags.match(/\[wisher\]\s*([^|]+)/i)?.[1]?.trim();
        const named=taggedSupportActor(side,tags,'wisher');
        if(pending?.turn===currentTurn-1){
          wishBySlot.delete(slot);
          const match=nickname?.match(/^(p[1-4][a-f]):\s*(.*)$/i);
          if(!nickname||( (!match||sideOf(match[1])===side)&&normName(pending.nickname)===normName(match?match[2]:nickname)))return pending.stats;
        }
        return named;
      }
      if(k==='healingwish'||k==='lunardance'){
        const pending=sacrificeBySlot.get(slot);
        if(pending?.kind===k){sacrificeBySlot.delete(slot);return pending.stats;}
        return taggedSupportActor(side,tags,'wisher')||taggedSupportActor(side,tags,'of');
      }
      return null;
    }
    function substituteHit(slot,broken){
      if(!lastMove||lastMove.turn!==currentTurn||lastMove.failed||!lastMove.targets.includes(slot)||sideOf(lastMove.source)===sideOf(slot))return;
      const target=ensureMon(slot),source=lastMove.sourceStats;
      if(!target||!source)return;
      const key=JSON.stringify([source.id,target.id,lastMove.move]);
      let row=substituteHits.get(key);
      if(!row){row={source:source.species,sourceSide:source.side,target:target.species,targetSide:target.side,move:lastMove.move,hits:0,breaks:0};substituteHits.set(key,row);deferIdentityLabel(row,'source',source);deferIdentityLabel(row,'target',target);}
      row.hits++;if(broken)row.breaks++;
    }
    let hpFlowUnknown=0;
    function recordFlow(direction,category,effect,source,target,amount,max){
      if(!target||!(amount>0))return;
      if(!Number.isFinite(max)||max<=0){hpFlowUnknown++;return;}
      const key=JSON.stringify([direction,category,effect,source?.id||null,target.id]);
      let row=hpFlows.get(key);
      if(!row){row={direction,category,effect,source:source?.species||null,sourceSide:source?.side||null,target:target.species,targetSide:target.side,amount:0,events:0};hpFlows.set(key,row);deferIdentityLabel(row,'source',source);deferIdentityLabel(row,'target',target);}
      row.amount+=100*amount/max;row.events++;
    }
    const flowEffect=tags=>String(tags.match(/\[from\]\s*([^|\[]+)/i)?.[1]||'').trim();
    const bareEffect=x=>safeEffect(x.replace(/^(?:move|item|ability|status):\s*/i,'').trim());
    function damageFlow(slot,source,target,amount,kind,cause,tags,max){
      const raw=flowEffect(tags),e=bareEffect(raw||cause||''),k=moveKey(e);
      let category='Other',effect=e||'Unknown damage',actor=source;
      if(kind==='self-expenditure'){category='HP expenditure';effect=bareEffect(cause);actor=target;}
      else if(kind==='disguise-loss'||k==='disguise'||(kind==='uncredited'&&/^pokemon:\s*Mimikyu-Busted$/i.test(raw)&&['mimikyu','mimikyubusted'].includes(moveKey(target.species))&&(!source||source===target))){category='Ability';effect='Disguise';actor=target;}
      else if(kind==='uncredited'&&['steelbeam','mindblown','chloroblast'].includes(k)&&(!source||source===target)&&lastMove?.turn===currentTurn&&lastMove.source===slot&&lastMove.sourceStats===target&&!lastMove.failed&&moveKey(lastMove.move)===k){category='HP expenditure';effect=lastMove.move;actor=target;}
      else if(kind==='direct'){category='Direct attack';effect=bareEffect(cause||lastMove?.move||'Unknown move');}
      else if(/^(psn|tox|brn|confusion)$/.test(k)){category='Status';effect=k==='brn'?'Burn':k==='confusion'?'Confusion':currentMajorStatus[monKey(slot)]==='tox'||k==='tox'?'Bad poison':'Poison';if(k==='confusion')actor=target;else if(!actor&&kind==='uncredited'){const origin=selfOrbStatusByMon.get(monKey(slot));if(origin&&origin.stats===target&&currentMajorStatus[monKey(slot)]===origin.status&&(k===origin.status||k==='psn'&&origin.status==='tox'))actor=target;else{const hazardOrigin=sameSidePoisonByMon.get(monKey(slot));if(hazardOrigin&&hazardOrigin.stats.side===target.side&&currentMajorStatus[monKey(slot)]===hazardOrigin.status&&(k===hazardOrigin.status||k==='psn'&&hazardOrigin.status==='tox'))actor=hazardOrigin.stats;}}}
      else if(/^(stealthrock|spikes)$/.test(k))category='Entry hazard';
      else if(/^(sandstorm|hail|snow)$/.test(k)){category='Weather';actor=actor||weatherSetter[e]||null;}
      else if(/^item:/i.test(raw)){category='Item';if(k==='lifeorb')actor=target;}
      else if(/^ability:/i.test(raw)){category='Ability';if(k==='disguise')actor=target;}
      else if(/recoil/i.test(e)){category='Recoil';effect=lastMove?.turn===currentTurn&&lastMove.source===slot?lastMove.move+' recoil':'Recoil';actor=target;}
      else if(/^(substitute|bellydrum|clangoroussoul|filletaway|shedtail|curse)$/.test(k)&&(!source||source===target)){category='HP expenditure';actor=target;}
      else if(RESIDUAL_MOVES.some(x=>moveKey(x)===k)){category='Residual move';}
      recordFlow('damage',category,effect,actor,target,amount,max);
    }
    function healFlow(slot,target,amount,max,tags,override){
      const raw=flowEffect(tags),e=bareEffect(raw),k=moveKey(e);
      const explicit=ofSlotFromTag(tags),named=tags.match(/\[(?:wisher|reviver)\]\s*(p[12][a-f])\s*:/i)?.[1];
      let actor=(explicit||named)&&slots[explicit||named]?ensureMon(explicit||named):null,category='Other recovery',effect=e||'Unknown recovery';
      if(override){effect=override;category=override==='Pain Split'||override==='HP redistribution'?'HP redistribution':'Other recovery';if(override==='Pain Split'&&lastMove?.turn===currentTurn)actor=lastMove.sourceStats;}
      else if(/^item:/i.test(raw)){category='Item';actor=actor||target;}
      else if(/^ability:/i.test(raw)){category='Ability';actor=actor||target;}
      else if(k==='drain'){category='Draining move';effect=lastMove?.turn===currentTurn&&lastMove.source===slot?lastMove.move:'Drain';actor=target;}
      else if(k==='grassyterrain'){category='Terrain';actor=terrainState?.key===k?terrainState.stats:null;}
      else if(['wish','healingwish','lunardance','revivalblessing'].includes(k)){category='Team support';actor=k==='revivalblessing'?actor:supportActor(slot,tags,k);if(k==='healingwish'&&actor&&actor.side===target.side&&actor!==target)healingWishSourceByMon[target.id]=actor;}
      else if(/^move:/i.test(raw)){category='Recovery move';}
      else if(!raw&&lastMove?.turn===currentTurn&&lastMove.source===slot&&['recover','roost','synthesis','moonlight','morningsun','slackoff','softboiled','milkdrink','shoreup','rest','healorder','strengthsap','lifedew','junglehealing','lunarblessing','floralhealing','swallow','purify'].includes(moveKey(lastMove.move))){category='Recovery move';effect=lastMove.move;actor=target;}
      else if(k==='ingrain'||k==='aquaring'||k==='leechseed'){category='Residual move';actor=target;}
      else if(!raw&&leechRecovery?.slot===slot&&leechRecovery.turn===currentTurn){category='Residual move';effect='Leech Seed';actor=target;}
      if(category==='Recovery move'&&lastMove?.turn===currentTurn&&lastMove.targets.includes(slot)&&moveKey(lastMove.move)===k)actor=actor||lastMove.sourceStats;
      recordFlow('healing',category,effect,actor,target,amount,max);
    }
    function auditDamage(slot,source,target,amount,kind,cause,tags,before,after,flowSource=source){
      damageFlow(slot,flowSource,target,amount,kind,cause,tags,slots[slot]?.hpMax);
      if(!audit)return;
      audit.damageCount++;
      if(audit.damage.length>=2000)return;
      const rec={turn:currentTurn,sourceSide:source?.side||null,source:source?.species||null,targetSide:target?.side||null,target:target?.species||null,amount,kind,cause:safeEffect(cause),effect:safeEffect(tags.match(/\[from\]\s*([^|\[]+)/i)?.[1]),explicitSourceSlot:ofSlotFromTag(tags),previousMove:lastMove?.turn===currentTurn?safeEffect(lastMove.move):null,previousMoveSource:lastMove?.turn===currentTurn?lastMove.source:null,previousMoveTargets:lastMove?.turn===currentTurn?lastMove.targets:[],targetSlot:slot,before,after};
      audit.damage.push(rec);
      deferIdentityLabel(rec,'source',source);
      deferIdentityLabel(rec,'target',target);
    }
    // LAB-0010: Store a link to the physical Pokémon behind each recorded
    // name. Illusion can reveal Zoroark only after it has scored a KO: without
    // these links, early KO descriptions keep calling Zoroark its disguise.
    // These references are only used within this parse and are NOT exported.
    const identityLabels=[];
    function deferIdentityLabel(record, field, physicalStats){
      if(record && field && physicalStats) identityLabels.push({record,field,physicalStats});
    }
    const transformedSlots=new Set();
    const revealedIllusionIds=new Set();
    // Track side screens independently so we can infer Light Clay only when a
    // screen is demonstrably active for longer than the normal 5 turns.
    // Showdown does not print the held item for this case, but it does print
    // sidestart/sideend events and turn numbers, which is enough to reconstruct
    // the observed duration.
    const activeScreens = {p1:{}, p2:{}};
    const screenInferenceRecorded = new Set();
    function finishScreen(side, condition, endTurn, reason='sideend'){
      const state = activeScreens[side]?.[condition];
      if(!state) return;
      const turns = Math.max(0, Number(endTurn||currentTurn) - Number(state.createdTurn||0));
      // Reflect / Light Screen / Aurora Veil last 5 turns normally and 8 with
      // Light Clay. We only infer Light Clay when the observed screen exceeded
      // the normal duration and therefore cannot be explained by an ordinary
      // screen. A source Pokémon must also be known from the creating move.
      if(turns > 5 && state.sourceMk && state.sourceStats){
        const key = `${state.sourceMk}|${condition}|${state.createdTurn}`;
        if(!screenInferenceRecorded.has(key)){
          screenInferenceRecorded.add(key);
          recordInferredItem(state.sourceStats, 'Light Clay', `${condition} remained active for ${turns} turns (turn ${state.createdTurn} to ${endTurn}); exceeds the normal 5-turn duration`);
        }
      }
      delete activeScreens[side][condition];
    }
    function startScreen(side, condition, sourceSlot){
      if(!SCREEN_CONDITIONS.has(condition) || !side) return;
      // A second sidestart of the same condition replaces the previous screen.
      // Finalize the old one first so a replacement cannot accidentally count
      // as an uninterrupted Light Clay screen.
      if(activeScreens[side]?.[condition]) finishScreen(side, condition, currentTurn, 'replaced');
      const source = sourceSlot && slots[sourceSlot] ? sourceSlot : null;
      const sourceStats = source ? ensureMon(source) : null;
      activeScreens[side][condition] = {
        createdTurn: currentTurn,
        sourceMk: source ? monKey(source) : null,
        sourceStats,
      };
    }
    const luck = {p1:newLuckSide(), p2:newLuckSide()};
    const luckPokemon = {};
    function pokemonLuckForSlot(slot){
      const mk = monKey(slot);
      if(!mk) return null;
      if(!luckPokemon[mk]) luckPokemon[mk] = Object.assign({species:(slots[slot] && slots[slot].species) || ''}, newLuckSide());
      return luckPokemon[mk];
    }
    function addLuckEvent(target, type, score, detail){
      if(!target || !Array.isArray(target.luckEvents)) return;
      target.luckEvents.push({turn:currentTurn, type, score:Number(score||0), detail:String(detail||'')});
    }
    // Signed counterpart for observed head-to-head RNG. Existing secondary
    // procs/flinches already debit their recipient and are not mirrored twice.
    function opposingLuck(beneficiary,other,field,type,score,detail){
      const a=sideOf(beneficiary),b=sideOf(other);
      if(!score||!slots[other]||!luck[a]||!luck[b]||a===b)return;
      for(const l of [luck[b],pokemonLuckForSlot(other)])if(l){l[field]-=score;addLuckEvent(l,type,-score,detail);}
    }
    // Candidate observation ledger, not a complete roll denominator.
    const opportunityRows=[],opportunityCounts={accuracy:0,critical:0,paralysis:0,secondary:0,confusion:0,protect:0,sleep:0,freeze:0,multihit:0},opportunityOutcomes={};
    // These are pinned reference profiles, not approval of the historical simulator.
    const declaredFormat=String(json.formatid||'').toLowerCase();
    const profileTiers={gen9natdexdraft:'[Gen 9] NatDex Draft',gen9nationaldexubers:'[Gen 9] National Dex Ubers',gen9championsnatdexdraft:'[Gen 9 Champions] NatDex Draft'};
    const exactHeader=(op,value)=>{const matches=lines.filter(x=>x.startsWith('|'+op+'|'));return matches.length===1&&matches[0].split('|')[2]===value;};
    const referenceProfile=profileTiers[declaredFormat]&&exactHeader('tier',profileTiers[declaredFormat])&&exactHeader('gen','9')&&exactHeader('gametype','singles')?(declaredFormat==='gen9championsnatdexdraft'?'champions-gen9':'standard-gen9'):'unknown';
    const paralysisReference=referenceProfile==='champions-gen9'?.875:referenceProfile==='standard-gen9'?.75:null;
    const opportunityEnabled=Number(lines.find(x=>x.startsWith('|gen|'))?.split('|')[2])===9&&!lines.some(x=>x.startsWith('|gametype|')&&x.trim()!=='|gametype|singles')&&!lines.some(x=>/^\|(?:switch|drag)\|p[12][b-f]:/.test(x));
    const opportunityParKeys=new Set();let opportunityMove=null;
    // Move-time evidence only. Never use later item/ability reveals to rewrite
    // a probability, nor treat absence of a reveal as absence of a modifier.
    const rngActive=new Map(),rngNativeItems=new Map();let rngWeather='none',rngGravity=false,rngMagicRoom=false;const rngPassPending=new Set();
    const rngSlot=x=>String(x||'').match(/^(p[12][a-f]):/)?.[1]||null;
    const rngKey=x=>moveKey(String(x||'').replace(/^(?:move|item|ability):\s*/i,''));
    const clampStage=n=>Math.max(-6,Math.min(6,n));
    function trackRngContext(parts,index){
      if(!opportunityEnabled)return;
      const op=parts[1],slot=rngSlot(parts[2]),state=rngActive.get(slot),key=rngKey(parts[3]);
      if(op==='move'&&slot&&key==='batonpass')rngPassPending.add(slot);
      if(op==='turn')rngPassPending.clear();
      if(op==='switch'||op==='drag'){
        if(slot){const identity=slot.slice(0,2)+'|'+String(parts[2]||'').split(':').slice(1).join(':').trim()+'|'+rngKey(String(parts[3]||'').split(',')[0]);
          // A Baton Pass may carry accuracy/evasion or Focus Energy; the
          // protocol may omit transfers, so conservatively mark these unknown.
          const passed=rngPassPending.has(slot);rngPassPending.delete(slot);
          rngActive.set(slot,{identity,accuracy:passed?null:0,evasion:passed?null:0,focus:passed?null:0,ability:null,item:rngNativeItems.get(identity)??null,suppressed:false,nativeContext:true,embargo:false,laserUntil:null,status:String(parts[4]||'').match(/\b(psn|tox|brn|par|slp|frz)\b/)?.[1]||null,species:rngKey(String(parts[3]||'').split(',')[0])});
        }
      }else if(op==='replace'&&state){
        // Illusion reveal: retain visible stages but not disguise identity facts.
        state.identity=null;state.ability=null;state.item=null;state.nativeContext=false;state.species=rngKey(String(parts[3]||'').split(',')[0]);
      }else if(op==='faint'&&slot)rngActive.delete(slot);
      if(op==='-weather')rngWeather=rngKey(parts[2])||'none';
      if(op==='-fieldstart'||op==='-fieldend'){const effect=rngKey(parts[2]),on=op==='-fieldstart';if(effect==='gravity')rngGravity=on;if(effect==='magicroom')rngMagicRoom=on;}
      const a=rngActive.get(slot);
      if(a){
        if(['-boost','-unboost','-setboost'].includes(op)&&['accuracy','evasion'].includes(key)){
          const n=Number(parts[4]);if(Number.isInteger(n)){if(op==='-setboost')a[key]=clampStage(n);else if(a[key]!==null)a[key]=clampStage(a[key]+(op==='-boost'?n:-n));}else a[key]=null;
        }
        if(op==='-clearboost'){a.accuracy=0;a.evasion=0;}
        if(op==='-clearpositiveboost'||op==='-clearnegativeboost'){for(const k of ['accuracy','evasion'])if(a[k]!==null)a[k]=op==='-clearpositiveboost'?Math.min(a[k],0):Math.max(a[k],0);}
        if(op==='-invertboost')for(const k of ['accuracy','evasion'])if(a[k]!==null)a[k]=-a[k];
        if(op==='-swapboost'||op==='-copyboost'){
          const b=rngActive.get(rngSlot(parts[3]));const list=String(parts[4]||'').split(',').map(x=>x.trim());
          for(const k of ['accuracy','evasion'])if(!parts[4]||list.includes(k)){const v=a[k];a[k]=b?b[k]:null;if(b&&op==='-swapboost')b[k]=v;}
        }
        if(op==='-item'||op==='-enditem'){a.item=op==='-item'?key:'none';if(a.identity)rngNativeItems.set(a.identity,a.item);}
        else if(['-heal','-damage','-status','-boost','-unboost','-immune','-activate'].includes(op)){
          const tag=parts.slice(4).find(x=>/^\[from\]\s*item:/i.test(x)),explicit=parts.slice(4).find(x=>/^\[of\]/i.test(x));
          const owner=explicit?rngActive.get(rngSlot(explicit.replace(/^\[of\]\s*/i,''))):['-heal','-activate'].includes(op)?a:null;
          const item=tag?rngKey(tag.replace(/^\[from\]\s*/i,'')):op==='-activate'&&/^item:/i.test(parts[3]||'')?key:null;
          if(owner&&item){owner.item=item;if(owner.identity)rngNativeItems.set(owner.identity,item);}
        }
        if(op==='-status')a.status=key;if(op==='-curestatus')a.status=null;
        if(op==='-start'||op==='-end'){const on=op==='-start';if(key==='focusenergy')a.focus=on?2:0;if(key==='laserfocus')a.laserUntil=on?currentTurn+1:null;if(key==='embargo')a.embargo=on;}
        if(op==='-transform'){const b=rngActive.get(rngSlot(parts[3]));a.nativeContext=false;a.accuracy=b?.accuracy??null;a.evasion=b?.evasion??null;a.focus=b?.focus??null;a.species=b?.species||'';}
        if(['-mega','-primal','-burst','-formechange','detailschange'].includes(op)){a.nativeContext=false;a.ability=null;a.species=rngKey(String(parts[3]||'').split(',')[0])||a.species;}
      }
      if(op==='-clearallboost')for(const a of rngActive.values()){a.accuracy=0;a.evasion=0;}
      for(const e of abilityObservations.get(index)||[]){
        const a=rngActive.get(e.slot);if(!a)continue;
        if(e.kind==='suppressed'||e.kind==='ended'){a.suppressed=true;continue;}
        if(e.kind==='unknown'){a.ability=null;a.nativeContext=false;continue;}
        if(e.kind==='changed')a.nativeContext=false;
        a.ability=e.ability||null;a.suppressed=false;
      }
    }
    function moveRngContext(source,target,move,base){
      const a=rngActive.get(source),b=rngActive.get(target),m=rngKey(move);
      const gas=[...rngActive.values()].some(x=>x?.ability==='neutralizinggas'&&!x.suppressed);
      const effectiveAbility=x=>x?.suppressed||gas&&x?.ability!=='neutralizinggas'&&x?.item!=='abilityshield'?null:x?.ability||null;
      const sa=effectiveAbility(a),ta=effectiveAbility(b);
      const item=x=>rngMagicRoom||x?.embargo||effectiveAbility(x)==='klutz'?'none':x?.item||null;
      const ai=item(a),bi=item(b);
      const stage=a?.accuracy!=null&&b?.evasion!=null?clampStage(a.accuracy-b.evasion):null;
      let conditional=base===null||stage===null?null:base*(stage>=0?(3+stage)/3:3/(3-stage));
      if(conditional!==null&&rngGravity)conditional*=5/3;
      // These are stage/gravity-only calculations, not exact effective
      // accuracy. Weather-specific and ability/item modifiers are recorded
      // for subsequent validation, not guessed from unrevealed sets.
      const weatherSensitive=['thunder','hurricane','blizzard','bleakwindstorm','wildboltstorm','sandsearstorm','springtidestorm'].includes(m);
      const blockers=[];
      if(!sa||!ta)blockers.push('unrevealed or suppressed ability');
      if(ai===null||bi===null)blockers.push('unrevealed item');
      if(stage===null)blockers.push('unknown accuracy/evasion stage');
      if(weatherSensitive)blockers.push('weather-sensitive move');
      if(['ohko','fissure','guillotine','horndrill','sheercold','tripleaxel','triplekick','populationbomb'].includes(m))blockers.push('special accuracy mechanic');
      // Hidden/custom mechanics and modifiers may still exist even if all
      // visible facts are present: no numeric effective probability asserted.
      const reference=rngReference(move);
      let critStage=null,critStageProbability=null;
      if(reference&&a?.focus!=null){
        const itemStage=['scopelens','razorclaw'].includes(ai)?1:((['stick','leek'].includes(ai)&&['farfetchd','farfetchdgalar','sirfetchd'].includes(a.species))||(ai==='luckypunch'&&a.species==='chansey'))?2:0;
        critStage=Math.max(0,(reference.critRatio||1)-1)+a.focus+itemStage+(sa==='superluck'?1:0);
        critStageProbability=reference.fixedDamage||reference.category==='Status'?null:reference.willCrit?1:[1/24,1/8,1/2,1][Math.min(3,critStage)];
      }
      return {sourceSpecies:a?.species||null,targetSpecies:b?.species||null,sourceNativeAbilities:a?.nativeContext&&!gas&&!a.suppressed?RNG_NATIVE_ABILITIES[a.species]||null:null,targetNativeAbilities:b?.nativeContext&&!gas&&!b.suppressed?RNG_NATIVE_ABILITIES[b.species]||null:null,sourceAbilityState:a?.suppressed||gas?'suppression-possible':sa?'observed':'unrevealed',targetAbilityState:b?.suppressed||gas?'suppression-possible':ta?'observed':'unrevealed',neutralizingGasObserved:gas,referenceCritRatio:reference?.critRatio??null,referenceWillCrit:reference?.willCrit??null,referenceRevision:'75b873fd929db7ebf13288ba446ed5acde2c80d4',referenceAccuracy:reference?.accuracy??null,referenceCategory:reference?.category??null,referenceFixedDamage:reference?.fixedDamage??null,referenceMultiHit:reference?.multiHit??null,referenceComplexSecondary:reference?.complexSecondary??null,accuracyStage:a?.accuracy??null,evasionStage:b?.evasion??null,weather:rngWeather,gravity:rngGravity,magicRoom:rngMagicRoom,sourceAbility:sa,targetAbility:ta,sourceItem:ai,targetItem:bi,targetStatus:b?.status??null,focusEnergy:a?.focus??null,laserFocus:a?.laserUntil!=null&&currentTurn<=a.laserUntil,stageGravityProbability:conditional===null?null:Math.min(1,Math.max(0,conditional)),critStageReference:critStage,critStageProbabilityReference:critStageProbability,effectiveProbability:null,blockers};
    }
    const opportunityIdentity=slot=>slot&&slots[slot]&&monKey(slot)?{side:sideOf(slot),species:slots[slot].species,id:monKey(slot)}:null;
    function recordOpportunity(kind,actor,target,outcome,move,probability,probabilityKind,reason,context=null){
      if(!opportunityEnabled||!actor)return;
      opportunityCounts[kind]++;const key=kind+'|'+outcome;opportunityOutcomes[key]=(opportunityOutcomes[key]||0)+1;
      if(opportunityRows.length<2000)opportunityRows.push({kind,turn:currentTurn,actor,target,outcome,move:move||null,probability,probabilityKind,reason,...(context?{context}:{})});
    }
    // Secondary observations are not necessarily independent eligible RNG rolls.
    function secondaryCandidates(move){
      return (rngReference(move)?.secondaryEffects||[]).filter(x=>x&&Number.isFinite(x.chance)&&x.chance>0&&x.chance<100&&['status','flinch','volatileStatus','boost','status-group'].includes(x.kind)).map(x=>({kind:x.kind,value:x.value,chance:x.chance/100,observed:false}));
    }
    function observeSecondary(parts){
      const m=opportunityMove;if(!m||m.invalid||m.outcome!=='hit'||m.turn!==currentTurn||m.hitCount!==1||monKey(m.targetSlot)!==m.target.id||monKey(m.sourceSlot)!==m.actor.id)return;
      const op=parts[1],slot=rngSlot(parts[2]);if(slot!==m.targetSlot)return;
      const effect=rngKey(parts[3]);
      if(parts.slice(op==='-boost'||op==='-unboost'?5:4).some(x=>/^\[from\]/i.test(x)))return;
      for(const e of m.secondaries){
        let match=false;
        if(e.kind==='status')match=op==='-status'&&e.value===effect;
        else if(e.kind==='status-group')match=op==='-status'&&e.value.split('|').includes(effect);
        else if(e.kind==='flinch')match=op==='-flinch'||op==='cant'&&effect==='flinch';
        else if(e.kind==='volatileStatus')match=op==='-start'&&rngKey(e.value)===effect||op==='-confusion'&&e.value==='confusion';
        else if(e.kind==='boost'&&(op==='-boost'||op==='-unboost')){
          try{const boosts=JSON.parse(e.value);const n=Number(parts[4]);match=Number.isFinite(n)&&n>0&&Math.sign(boosts[parts[3]])===(op==='-boost'?1:-1);}catch{}
        }
        if(match)e.observed=true;
      }
    }
    function finishOpportunityMove(){
      if(!opportunityMove)return;const m=opportunityMove;opportunityMove=null;
      recordOpportunity('accuracy',m.actor,m.target,m.outcome,m.move,m.base,'base-reference-only',m.outcome==='unresolved'?'no verified accuracy outcome':m.reason,m.context);
      for(const e of m.secondaries){
        const observed=m.hitCount===1&&!m.invalid&&e.observed;
        const outcome=m.outcome==='miss'?'not-reached':m.outcome!=='hit'||m.invalid||m.hitCount!==1?'unresolved':observed?'proc-observed':'no-proc-observed';
        recordOpportunity('secondary',m.actor,m.target,outcome,m.move,e.chance,'base-reference-only','candidate effect; eligibility, independence and effective chance not established',{...m.context,secondaryKind:e.kind,secondaryValue:e.value,hitCount:m.hitCount});
      }
    }
    function beginOpportunityMove(source,target,move,tags,targets){
      finishOpportunityMove();
      if(!opportunityEnabled||!source||!target||sideOf(source)===sideOf(target)||targets.length!==1||tags.some(x=>/^\[(?:from|still|notarget|spread)\]/i.test(x)))return;
      const actor=opportunityIdentity(source),recipient=opportunityIdentity(target);if(!actor||!recipient)return;
      const reference=rngReference(move),base=typeof reference?.accuracy==='number'?reference.accuracy:null;
      opportunityMove={actor,target:recipient,sourceSlot:source,targetSlot:target,turn:currentTurn,move,base:base===null?null:base/100,context:moveRngContext(source,target,move,base===null?null:base/100),outcome:'unresolved',reason:null,crit:false,guaranteed:false,invalid:false,hitCount:0,secondaries:secondaryCandidates(move)};
    }
    function matchingOpportunity(source,target){
      const m=opportunityMove;
      return m&&m.turn===currentTurn&&m.sourceSlot===source&&m.targetSlot===target&&m.actor.id===monKey(source)&&m.target.id===monKey(target)?m:null;
    }
    function recordParOpportunity(slot,blocked,called=false,move=null){
      if(!opportunityEnabled||called)return;const actor=opportunityIdentity(slot);if(!actor)return;
      const key=actor.id+'|'+currentTurn;if(opportunityParKeys.has(key))return;opportunityParKeys.add(key);
      recordOpportunity('paralysis',actor,null,blocked?'blocked':'acted',null,paralysisReference,referenceProfile==='champions-gen9'?'champions-reference-only':referenceProfile==='standard-gen9'?'gen9-standard-assumption':'unknown','observed action or explicit full paralysis',{checkEvidence:blocked?'explicit-paralysis-cant':'ordinary-move-while-paralyzed',actionMove:move,actionStatus:rngActive.get(slot)?.status??null});
    }
    // Extra RNG observations. These are evidence, not established roll
    // denominators. Never infer rolls from turns spent on the bench.
    const extraConfusion=new Map(),extraProtect=new Map(),extraStatus=new Map(),extraSeen=new Set();
    const protectionMoves=new Set(['protect','detect','banefulbunker','kingsshield','spikyshield','silktrap','obstruct','burningbulwark','maxguard','endure']);
    const multiMoves=new Set(['armthrust','barrage','bonerush','bulletseed','cometpunch','doubleslap','furyswipes','furyattack','iciclespear','pinmissile','rockblast','scaleshot','spikecannon','tailslap','watershuriken','populationbomb','tripleaxel','triplekick','dualwingbeat','doublehit','doubleironbash','dragon darts'.replace(/ /g,''),'surgingstrikes','twineedle','geargrind']);
    let extraAttack=null,extraProtection=null;
    function extraRow(kind,actor,target,outcome,move,context,reason){
      if(!actor)return;
      recordOpportunity(kind,actor,target,outcome,move,null,'unknown',reason,context);
    }
    function extraOnce(kind,actor,outcome,context,reason){
      if(!actor)return;
      const key=kind+'|'+actor.id+'|'+currentTurn;
      if(extraSeen.has(key))return;extraSeen.add(key);
      extraRow(kind,actor,null,outcome,null,context,reason);
    }
    function finishExtraProtection(){
      if(!extraProtection)return;
      const x=extraProtection;extraProtection=null;
      const state=extraProtect.get(x.actor.id);
      if(x.outcome==='success-observed')extraProtect.set(x.actor.id,{turn:x.turn,streak:x.prior+1});
      else extraProtect.delete(x.actor.id);
      extraRow('protect',x.actor,null,x.outcome,x.move,{previousConsecutiveSuccesses:x.prior},'observed protection attempt; stall counter, action order and RNG eligibility require review');
    }
    function trackExtraRng(parts){
      if(!opportunityEnabled)return;
      const op=parts[1],slot=rngSlot(parts[2]),actor=opportunityIdentity(slot),effect=rngKey(parts[3]);
      const id=actor?.id;
      if(['turn','win','tie','move'].includes(op))finishExtraProtection();
      if(['turn','win','tie','move','switch','drag','replace'].includes(op))extraAttack=null;
      if(['switch','drag','replace','faint'].includes(op)&&id){extraConfusion.delete(id);extraProtect.delete(id);if(extraProtection?.actor.id===id)finishExtraProtection();}
      if((op==='-start'||op==='-end')&&effect==='confusion'&&id){
        if(op==='-start')extraConfusion.set(id,{active:true,activatedTurn:null});
        else extraConfusion.delete(id);
      }
      if(op==='-activate'&&effect==='confusion'&&id){
        const s=extraConfusion.get(id)||{active:true,activatedTurn:null};
        s.activatedTurn=currentTurn;extraConfusion.set(id,s);
      }
      if(op==='-damage'&&id&&parts.slice(4).some(x=>/^\[from\]\s*(?:move:\s*)?confusion$/i.test(x))){
        extraOnce('confusion',actor,'self-hit-observed',{activationObserved:extraConfusion.get(id)?.activatedTurn===currentTurn,checkEvidence:'explicit-confusion-self-damage'},'explicit confusion self-damage; check eligibility independently');
      }
      if(op==='-status'&&id&&['slp','frz'].includes(effect))extraStatus.set(id,{status:effect,start:currentTurn,originTagged:parts.slice(4).some(x=>/^\[from\]/i.test(x))});
      if(op==='-curestatus'&&id&&['slp','frz'].includes(effect)){
        const s=extraStatus.get(id);extraStatus.delete(id);
        extraOnce(effect==='slp'?'sleep':'freeze',actor,'cure-observed',{startTurn:s?.start??null,tagged:parts.slice(4).some(x=>/^\[from\]/i.test(x))},'cure observed, not necessarily natural wake or thaw');
      }
      if(op==='cant'&&id&&['slp','frz'].includes(effect)){
        extraOnce(effect==='slp'?'sleep':'freeze',actor,'blocked-action-observed',{startTurn:extraStatus.get(id)?.start??null,checkEvidence:effect==='frz'?'explicit-freeze-cant':'explicit-sleep-cant'},'explicit lost action; duration distribution and censoring unresolved');
      }
      if(op==='cant'&&effect==='par'&&id&&extraConfusion.get(id)?.activatedTurn===currentTurn)extraOnce('confusion',actor,'acted-observed',{activationObserved:true,checkEvidence:'paralysis-after-confusion-activation'},'passed confusion check before full paralysis');
      if(op==='move'&&actor){
        const called=parts.slice(4).some(x=>/^\[from\]/i.test(x));
        if(!called&&extraConfusion.get(id)?.activatedTurn===currentTurn)extraOnce('confusion',actor,'acted-observed',{activationObserved:true,checkEvidence:'move-after-confusion-activation'},'move after confusion activation; independent eligibility review required');
        if(!called&&protectionMoves.has(effect)){
          const previous=extraProtect.get(id),prior=previous?.turn===currentTurn-1?previous.streak:0;
          extraProtection={actor,move:parts[3],turn:currentTurn,prior,outcome:'unresolved'};
        }else extraProtect.delete(id);
        const target=opportunityIdentity(rngSlot(parts[4]));
        if(!called&&target&&target.side!==actor.side&&multiMoves.has(effect))extraAttack={actor,target,move:parts[3],turn:currentTurn};
      }
      if(extraProtection&&id===extraProtection.actor.id&&extraProtection.turn===currentTurn){
        if(op==='-singleturn'&&rngKey(parts[3])===rngKey(extraProtection.move))extraProtection.outcome='success-observed';
        if(op==='-fail'&&extraProtection.outcome==='unresolved')extraProtection.outcome='failure-observed';
      }
      if(op==='-hitcount'&&extraAttack&&id===extraAttack.target.id&&extraAttack.turn===currentTurn){
        const n=Number(parts[3]);
        if(Number.isInteger(n)&&n>=1&&n<=10)extraRow('multihit',extraAttack.actor,extraAttack.target,'hit-count-observed',extraAttack.move,{hits:n},'reported hit count; KO, substitute, fixed count, items and interrupted hits may censor the underlying roll');
        extraAttack=null;
      }
    }
    const sleeping = {};
    const frozen = {};
    const pendingStatusChecks = {};
    const protectStreak = {};
    const pendingSecondaryChecks = {};
    const pendingConfusionSource = {};
    const currentMajorStatus = {};
    // HP-flow provenance only. Never use this ledger for competitive credit.
    const selfOrbStatusByMon=new Map();
    // Keep physical same-side hazard provenance separate from opponent credit.
    const sameSidePoisonByMon=new Map();
    const paralysisActions = new Set(); // physical identity + turn
    // NOTE: these three all store direct references to a mon's *stats object*
    // (captured at the moment of the event via ensureMon), never a slot label.
    // A slot label like "p1a" gets reused by a different mon later in the game,
    // so resolving it lazily at credit-time would silently attribute damage/
    // kills to whoever happens to be standing there now instead of whoever
    // actually did it.
    let lastAttacker = {}; // targetSlot -> attacker's stats object (for kill credit)
    // Cumulative damage contributions against each individual victim during this replay.
    // Used to award assists when a non-killer dealt at least 50% of the victim's max HP.
    let damageContributors = {}; // victim monKey -> {attacker monKey -> {stats, damage, direct, indirect}}
    // Separate percentage-based ledger: ordinary KO assist rules stay untouched.
    // Lifetime damage survives healing and revival; the remaining deficit does not.
    const orbLedgers=new Map();
    const lifeOrbTag=tags=>/(?:^|\|)\[from\]\s*item:\s*Life Orb\s*(?:\||$)/i.test(tags);
    function orbLedger(mk){
      if(!mk)return null;
      if(!orbLedgers.has(mk))orbLedgers.set(mk,{hp:null,max:null,sources:new Map()});
      return orbLedgers.get(mk);
    }
    function orbObserve(slot,health,source=null){
      const ledger=orbLedger(monKey(slot));
      if(!ledger)return null;
      const max=health?.max??ledger.max??slots[slot]?.hpMax;
      if(!health||!Number.isFinite(max)||max<=0||health.hp<0||health.hp>max){
        for(const c of ledger.sources.values())c.remaining=0;
        ledger.hp=null;ledger.max=null;
        return null;
      }
      const next=100*health.hp/max,prev=ledger.hp;
      if(prev!==null&&next>prev){
        const factor=prev>=100?0:Math.max(0,(100-next)/(100-prev));
        for(const c of ledger.sources.values())c.remaining*=factor;
      }
      if(next===100)for(const c of ledger.sources.values())c.remaining=0;
      if(source&&prev!==null&&next<prev&&ledger.max===max&&source.side!==slots[slot].side){
        const c=ledger.sources.get(source.id)||{stats:source,lifetime:0,remaining:0};
        c.lifetime+=prev-next;c.remaining+=prev-next;
        ledger.sources.set(source.id,c);
      }
      ledger.hp=next;ledger.max=max;
      return prev;
    }
    function orbCandidates(victimMk,deadStats,info,candidates){
      const ledger=orbLedgers.get(victimMk);
      if(!ledger)return;
      const groups=new Map();
      for(const c of ledger.sources.values()){
        if(!c.stats||c.stats.side===deadStats?.side)continue;
        const key=c.stats.side+'|'+normName(canonicalBattleSpecies(c.stats.species));
        const g=groups.get(key)||{stats:c.stats,lifetime:0,remaining:0};
        g.lifetime+=c.lifetime;g.remaining+=c.remaining;groups.set(key,g);
      }
      const before=info.orbHpBefore,recoil=info.orbRecoilPct;
      const decision={turn:currentTurn,victim:deadStats?.species||null,victimSide:deadStats?.side||null,hpBeforePct:before,recoilPct:recoil,recoilEstimated:info.orbRecoilEstimated,candidates:[]};
      deferIdentityLabel(decision,'victim',deadStats);
      for(const [key,g] of groups){
        const reasons=[];
        if(g.lifetime+1e-9>=25)reasons.push('lifetime');
        if(g.remaining+1e-9>=10)reasons.push('unrecovered');
        if(before!==null&&recoil!==null&&g.remaining>1e-9&&before<=recoil+1e-9&&before+g.remaining>recoil+1e-9)reasons.push('decisive');
        const detail={source:g.stats.species,sourceSide:g.stats.side,lifetimeDamagePct:g.lifetime,unrecoveredDamagePct:g.remaining,qualifiedBy:reasons,awarded:reasons.length>0};
        deferIdentityLabel(detail,'source',g.stats);
        decision.candidates.push(detail);
        if(reasons.length)candidates.set(key,{stats:g.stats,reason:'Life Orb self-KO: '+reasons.join(' + '),damage:g.lifetime*(Number(deadStats?.initialHp)||100)/100,percent:g.lifetime,orbDetail:{lifetimeDamagePct:g.lifetime,unrecoveredDamagePct:g.remaining,qualifiedBy:reasons,hpBeforePct:before,recoilPct:recoil,recoilEstimated:info.orbRecoilEstimated}});
      }
      if(audit){audit.lifeOrbAssistCount++;if(audit.lifeOrbAssists.length<300)audit.lifeOrbAssists.push(decision);}
    }
    let itemAssistContributors = {}; // victim monKey -> {canonical contributor key -> {side,species,stats,turn}}
    let healingWishSourceByMon = {}; // recipient monKey -> healer stats
    let revivalSourceByMon = {}; // recipient monKey -> reviver stats (failsafe)
    const sideHasMadeSwitch = {p1:false,p2:false};
    const sideLeadCount = {p1:0,p2:0};
    // Poison/burn (unlike confusion) persist through a switch — the same individual
    // keeps ticking for the same status after it returns to the field. So this is
    // keyed by the *individual mon* (monKey: side+species), not by slot, and is
    // deliberately NOT cleared on switch — only when the status actually ends.
    let statusSourceByMon = {}; // monKey -> stats object that inflicted brn/psn/tox on them
    let hazardSetter = {}; // side -> {hazardName: setter's stats object}
    // side (the side that GOT toxic-spiked) -> setter's stats object.
    // Toxic Spikes are a side-wide condition, so this survives switches/faints
    // and lets residual poison damage inherit kill credit from the setter.
    let toxicSpikesSetter = {};
    const entryPoisonWindow=new Set();
    let toxicDebrisOrigin=null;
    const chargeAttacks=new Set(['Solar Beam','Solar Blade','Fly','Dig','Dive','Bounce','Phantom Force','Shadow Force','Skull Bash','Sky Attack','Razor Wind','Freeze Shock','Ice Burn','Meteor Beam','Electro Shot','Sky Drop'].map(moveKey));
    function bindOmittedChargeTarget(slot,tags){
      if(tags||!lastMove||lastMove.turn!==currentTurn||lastMove.failed||lastMove.targets.some(t=>/^p[1-4][a-f]$/.test(t))||!chargeAttacks.has(moveKey(lastMove.move))||lastMove.sourceStats!==ensureMon(lastMove.source)||sideOf(lastMove.source)===sideOf(slot))return;
      const foes=Object.keys(slots).filter(k=>sideOf(k)!==sideOf(lastMove.source)&&!slots[k].fainted);
      if(foes.length!==1||foes[0]!==slot)return;
      if(lastMove.target&&lastMove.target!==sideOf(slot))return;
      lastMove.target=slot;lastMove.targets=[slot];
    }
    // Poison provenance is independent of generic status and last-hit attribution.
    const poisonSourceByMon = {};
    const delayedSetter = {}; // target slot -> confirmed source, move and setup turn
    const perishSource = {}; // physical Pokémon -> confirmed singer
    const recentFaint = {}; // same-action lethal evidence for post-faint effects
    let pendingDelayedHit = {}; // targetSlot -> {stats, cause}; Showdown emits the delayed hit as -end, then an untagged -damage
    let residualSourceByMon = {}; // monKey -> source stats for lingering move damage (Curse, Salt Cure, trapping, etc.)
    let weatherSetter = {}; // weather name -> setter's stats object for weather chip kill credit
    // Misc battle records. These are intentionally stored in the replay JSON so the
    // Stats page can build league-wide leaderboards without another database table.
    const misc = {
      moveUses:{}, itemConsumed:{}, itemKnockedOff:{}, itemRemoved:{},
      statusInflicted:{}, statusSuffered:{}, switches:{p1:0,p2:0}, leads:{p1:0,p2:0},
      crits:{}, flinches:{}, protects:{}, misses:{}, dodges:{},
      firstBlood:null, firstFallen:null, lastDowned:null, lastFallen:null, lastStanding:null,
      revengeKOs:[], closers:[], trades:[], comebackSides:[], sacrifices:[],
      longestBattle:0, totalEvents:0, maxSingleDamage:null, maxKillStreak:null, firstBloodWon:null,
      mostSpammy:null, mostSwitchesInBattle:null,
      battleDowns:{p1:0,p2:0}, battleFalls:{p1:0,p2:0}, comebackDeficitTurns:{p1:0,p2:0},
      pokemon:{}
    };
    const activeSince = {};
    let lastComebackCountTurn = 0;
    function accountComebackDeficitThrough(turn){
      const t=Math.max(0,Number(turn||0));
      if(t<=lastComebackCountTurn) return;
      const elapsed=t-lastComebackCountTurn;
      const p1Down=Number(misc.battleFalls.p1||0), p2Down=Number(misc.battleFalls.p2||0);
      if(p1Down>p2Down) misc.comebackDeficitTurns.p1 += elapsed;
      else if(p2Down>p1Down) misc.comebackDeficitTurns.p2 += elapsed;
      lastComebackCountTurn=t;
    }
    const activeTotals = {};
    const lifespanStart = {};
    const lastFallenBySide = {p1:null,p2:null};
    const lastDownByPokemon = {};
    const killStreaks = {};
    let lastDownEvent = null;
    function miscInc(bucket,key,n=1){ if(!key) return; bucket[key]=(Number(bucket[key])||0)+Number(n||0); }
    function miscPokemon(stats){
      if(!stats) return null;
      // Keep miscellaneous counters on a PHYSICAL battle identity until the
      // parser has processed Illusion reveals. Using displayed species here
      // permanently charges the disguised species for pre-reveal events.
      const key=String(stats.id||'');
      if(!key) return null;
      if(!misc.pokemon[key]) misc.pokemon[key]={side:stats.side,species:canonicalBattleSpecies(stats.species||''),moves:{},switches:0,leads:0,downs:0,fallen:0,crits:0,flinches:0,statusesInflicted:0,statusesSuffered:0,totalActiveTurns:0,maxActiveTurns:0,shortestLifespan:null,damageDealt:0,damageTaken:0,largestHit:0};
      return misc.pokemon[key];
    }
    function finishActive(monKey, turn){
      if(!monKey || !activeSince[monKey]) return;
      const turns=Math.max(0,Number(turn||0)-Number(activeSince[monKey]||0)+1);
      activeTotals[monKey]=(Number(activeTotals[monKey])||0)+turns;
      const rec=misc.pokemon[monKey]; if(rec){ rec.totalActiveTurns=(Number(rec.totalActiveTurns)||0)+turns; rec.maxActiveTurns=Math.max(Number(rec.maxActiveTurns)||0,turns); }
      const start=Number(lifespanStart[monKey]||turn);
      const lifespan=Math.max(0,Number(turn||0)-start+1);
      if(rec){ rec.shortestLifespan=rec.shortestLifespan==null?lifespan:Math.min(rec.shortestLifespan,lifespan); }
      if(!misc.shortestLifespan || lifespan<misc.shortestLifespan.turns) misc.shortestLifespan={pokemon:rec?.species||monKey.split('|')[1]||'?',side:rec?.side||monKey.split('|')[0],turns:lifespan,replayId};
      delete activeSince[monKey];
    }

    const HAZARD_MOVES = ['Stealth Rock','Spikes'];
    const SCREEN_MOVES = ['Reflect','Light Screen','Aurora Veil'];
    const SCREEN_CONDITIONS = new Set(SCREEN_MOVES);
    const DELAYED_MOVES = ['Future Sight','Doom Desire'];
    const STATUS_TAGS = ['psn','tox','brn'];
    const RESIDUAL_MOVES = [
      'Curse','Salt Cure','Bind','Clamp','Fire Spin','Magma Storm','Sand Tomb',
      'Whirlpool','Wrap','Infestation','Snap Trap','Thunder Cage','Jaw Lock',
      'Whirlpool','Nightmare','Leech Seed'
    ];
    const WEATHER_NAMES = ['Sandstorm','Hail','Snow'];


    function classifyDamageCause(cause, tags, move){
      const c = String(cause || '').trim().toLowerCase();
      const t = String(tags || '').toLowerCase();
      // Showdown's explicit move source is authoritative: this is direct damage.
      if(t&&RESIDUAL_MOVES.some(m=>moveKey(c.replace(/^move:\s*/,''))===moveKey(m)))return 'indirect';
      if(c.startsWith('move:')) return 'direct';
      if(/\[from\]\s*move:/i.test(t)) return 'direct';
      // Self-inflicted/recoil/environmental damage is never credited to an opposing mon.
      if(/confusion|recoil|life orb|substitute|belly drum|curse.*self|struggle recoil/i.test(t)) return 'self';
      if(c.includes('stealth rock') || c.includes('spikes') || c.includes('toxic spikes') || c.includes('sticky web') ||
         c.includes('sandstorm') || c.includes('hail') || c.includes('snow') || c.includes('leech seed') ||
         c.includes('residual') || c.includes('item') || c.includes('ability') || c.includes('status:') ||
         /\[from\]\s*(item|ability|status|sandstorm|hail|snow|leech seed|stealth rock|spikes|toxic spikes|sticky web)/i.test(t)) return 'indirect';
      // The untagged-line fallback (case 4 below) sets "cause" to the attacking
      // move's own bare name (e.g. "Earthquake", not "move:Earthquake"). Without
      // this check that bare name doesn't match the "move:" prefix test above and
      // falls through to the "indirect" catch-all, so every ordinary move hit
      // resolved via that fallback was being counted as indirect damage.
      if(!t && move && c === String(move).trim().toLowerCase()) return 'direct';
      // If we have an explicit source but it is not a move, treat it as indirect.
      if(c) return 'indirect';
      return 'direct';
    }

    function ofSlotFromTag(tag){
      // tag like "[of] p2a: Ferrothorn" -> "p2a"
      const m = String(tag||'').match(/\[of\]\s*(p[1-4][a-f])\s*:/i);
      return m ? m[1] : null;
    }

    function monKey(slot){
      const s = slots[slot];
      return s?.monId || null;
    }
    function recordInferredItem(stats, item, evidence){
      if(!stats || !item) return;
      stats.inferredItems ||= {};
      const key = String(item).trim();
      if(!key) return;
      // Item evidence is a per-game fact, not a per-event counter. A Pokémon can
      // trigger the same inference several times in one replay (e.g. multiple
      // 1/16 heals), but that still means it held the item in only one game.
      stats.inferredItems[key] = 1;
      stats.itemEvidence ||= {};
      stats.itemEvidence[key] ||= [];
      if(evidence && !stats.itemEvidence[key].includes(evidence)) stats.itemEvidence[key].push(evidence);
    }

    // Black Sludge is only a valid inference for Poison-type Pokémon.
    // Both Leftovers and Black Sludge restore 1/16 HP, so HP recovery alone
    // cannot distinguish them; the Pokémon's typing is the necessary extra
    // constraint. Keep this list local to the parser so replay parsing remains
    // deterministic and does not depend on a network request.
    const POISON_TYPE_SPECIES = new Set([
      'Bulbasaur','Ivysaur','Venusaur','Venusaur-Mega','Venusaur-Gmax',
      'Weedle','Kakuna','Beedrill','Beedrill-Mega','Ekans','Arbok',
      'Nidoran-F','Nidorina','Nidoqueen','Nidoran-M','Nidorino','Nidoking',
      'Zubat','Golbat','Crobat','Oddish','Gloom','Vileplume','Tentacruel',
      'Grimer','Muk','Koffing','Weezing','Weezing-Galar','Gastly','Haunter','Gengar','Gengar-Mega',
      'Spinarak','Ariados','Qwilfish','Qwilfish-Hisui','Dustox','Roselia','Swalot',
      'Seviper','Stunky','Skuntank','Croagunk','Toxicroak','Skorupi','Drapion',
      'Trubbish','Garbodor','Garbodor-Gmax','Foongus','Amoonguss','Tentacool',
      'Venipede','Whirlipede','Scolipede','Dragalge','Mareanie','Toxapex',
      'Salandit','Salazzle','Naganadel','Poipole','Eternatus','Eternatus-Eternamax',
      'Glimmet','Glimmora','Varoom','Revavroom','Clodsire','Iron Moth',
      'Pecharunt','Galarian-Weezing'
    ]);
    function isPoisonTypeSpecies(species){
      const raw=String(species||'').trim();
      if(!raw) return false;
      const normalized=raw.replace(/\s+/g,'-');
      return POISON_TYPE_SPECIES.has(raw) || POISON_TYPE_SPECIES.has(normalized);
    }

    function recordConfirmedItem(stats, item, evidence){
      if(!stats || !item) return;
      stats.confirmedItems ||= {};
      const key = String(item).trim();
      if(!key) return;
      // A confirmed item belongs to this Pokémon's game record. Repeated Showdown
      // item events in the same replay must not inflate the number of games held.
      stats.confirmedItems[key] = 1;
      stats.itemEvidence ||= {};
      stats.itemEvidence[key] ||= [];
      const ev = evidence || `Showdown item source: ${key}`;
      if(!stats.itemEvidence[key].includes(ev)) stats.itemEvidence[key].push(ev);
    }

    function inferItemFromTags(stats, tags, context='') {
      if(!stats || !tags) return;
      const text = String(tags);
      const m = text.match(/(?:\[from\]|\[of\])\s*item:\s*([^|\]]+)/i);
      if(!m) return;
      const raw = m[1].trim();
      const known = {
        'leftovers':'Leftovers','black sludge':'Black Sludge','life orb':'Life Orb','rocky helmet':'Rocky Helmet',
        'weakness policy':'Weakness Policy','booster energy':'Booster Energy','throat spray':'Throat Spray',
        'blunder policy':'Blunder Policy','white herb':'White Herb','mirror herb':'Mirror Herb',
        'clear amulet':'Clear Amulet','light clay':'Light Clay','covert cloak':'Covert Cloak','focus sash':'Focus Sash',
        'air balloon':'Air Balloon','eject button':'Eject Button','red card':'Red Card',
        'mental herb':'Mental Herb','power herb':'Power Herb','sitrus berry':'Sitrus Berry','lum berry':'Lum Berry',
        'chesto berry':'Chesto Berry','cheri berry':'Cheri Berry','pecha berry':'Pecha Berry',
        'rawst berry':'Rawst Berry','aspear berry':'Aspear Berry','persim berry':'Persim Berry',
        'aguav berry':'Aguav Berry','figy berry':'Figy Berry','iapapa berry':'Iapapa Berry','mago berry':'Mago Berry','wiki berry':'Wiki Berry'
      };
      const item = known[raw.toLowerCase()];
      if(item) recordConfirmedItem(stats, item, context || `Showdown item source: ${item}`);
    }

    function ensureMon(slot){
      const s = slots[slot];
      if(!s) return null;
      const k = monKey(slot);
      if(!mons[k]) mons[k] = {
        id:k, side:s.side, species:s.species, damageDealt:0, damageTaken:0,
        kills:0, deaths:0, assists:0, appearances:0, sentOut:0, killLog:[], deathLog:[], assistLog:[],
        moves: {}, moveDamage:{}, items: {}, confirmedItems: {}, inferredItems: {}, heldItem:null, switches:0, leads:0,
        damageDealt:0, damageTaken:0, directDamage:0, indirectDamage:0,
        totalHpAvailable:(Number(s.hpMax)>0 ? Number(s.hpMax) : 100),
        initialHp:(Number(s.hpMax)>0 ? Number(s.hpMax) : 100),
        maxHpObserved:(Number(s.hpMax)>0 ? Number(s.hpMax) : null)
      };
      // Older replay state / previously-created mon records may predate the
      // item tracking fields. Normalize them before any item event touches the
      // maps, otherwise an explicit item such as Leftovers can throw:
      // `Cannot read properties of undefined (reading 'Leftovers')`.
      mons[k].moves ||= {};
      mons[k].moveDamage ||= {};
      mons[k].items ||= {};
      mons[k].confirmedItems ||= {};
      mons[k].inferredItems ||= {};
      mons[k].itemEvidence ||= {};
      mons[k].killLog ||= [];
      mons[k].deathLog ||= [];
      mons[k].assistLog ||= [];
      if(Number.isFinite(s.hpMax) && s.hpMax > 0){
        const maxHp = Number(s.hpMax);
        mons[k].maxHpObserved = Math.max(mons[k].maxHpObserved || 0, maxHp);
        // The first observed maximum HP is the reference HP for assist scaling.
        // Do not overwrite it on later switch-ins/form changes.
        if(!Number.isFinite(mons[k].initialHp) || mons[k].initialHp <= 100 && maxHp > 100 && mons[k].totalHpAvailable === 100){
          mons[k].initialHp = maxHp;
          mons[k].totalHpAvailable = maxHp;
        }
      }
      if(!appearedThisReplay.has(k)){
        appearedThisReplay.add(k);
        mons[k].appearances += 1;
      }
      return mons[k];
    }

    // Re-label the mon currently in `slot` when its true species is revealed
    // or changes WITHOUT a switch event — Illusion breaking (`|replace|`) or
    // a mid-battle forme change like Terapagos Terastallizing into
    // Terapagos-Terastal (`|-formechange|`/`|detailschange|`). Until this is
    // called, everything recorded for that slot stays keyed to whatever
    // species was last seen at switch-in (the Illusion disguise, or
    // Terapagos's pre-transform forme).
    //
    // This renames/merges the existing stats OBJECT rather than starting a
    // fresh one at the new key, because lastAttacker/damageContributors/
    // statusSourceByMon/hazardSetter/etc. all hold direct references to that
    // object (see the note above lastAttacker) — relabeling it in place is
    // what makes credit already "in flight" resolve to the true species once
    // it's known, instead of only fixing future events.
    function migrateSlotSpecies(slot, newSpecies){
      const s = slots[slot];
      if(!s || !newSpecies) return;
      s.species = newSpecies;
      const k = monKey(slot);
      if(k && mons[k]) { mons[k].species = newSpecies; if(permanentFormBase(newSpecies)) mons[k].megaSpecies=newSpecies; }
      if(k && luckPokemon[k]) luckPokemon[k].species = newSpecies;
      // All miscellaneous events already stored against this individual's
      // identity now follow its revealed species as well.
      if(k && misc.pokemon[k]) misc.pokemon[k].species = canonicalBattleSpecies(newSpecies);
    }


    function addSecondaryProcLuck(attackerSide, attackerMk, targetSide, targetMk, chance, type, detail){
      if(typeof chance !== 'number' || chance <= 0 || chance >= 100) return;
      const score = rarityLuck(chance / 100);
      if(luck[attackerSide]) { luck[attackerSide].secondaryProcs += 1; luck[attackerSide].secondaryLuck += score; addLuckEvent(luck[attackerSide], type, score, detail); }
      if(attackerMk && luckPokemon[attackerMk]) { luckPokemon[attackerMk].secondaryProcs += 1; luckPokemon[attackerMk].secondaryLuck += score; addLuckEvent(luckPokemon[attackerMk], type, score, detail); }
      if(luck[targetSide]) { luck[targetSide].secondaryLuck -= score; addLuckEvent(luck[targetSide], type + '-against', -score, detail); }
      if(targetMk && luckPokemon[targetMk]) { luckPokemon[targetMk].secondaryLuck -= score; addLuckEvent(luckPokemon[targetMk], type + '-against', -score, detail); }
    }
    function addSecondaryDodgeLuck(targetSide, targetMk, chance, type, detail){
      if(typeof chance !== 'number' || chance <= 0 || chance >= 100) return;
      const score = rarityLuck(1 - (chance / 100));
      if(luck[targetSide]) { luck[targetSide].secondaryDodges += 1; luck[targetSide].secondaryDodgeLuck += score; addLuckEvent(luck[targetSide], type + '-dodge', score, detail); }
      if(targetMk && luckPokemon[targetMk]) { luckPokemon[targetMk].secondaryDodges += 1; luckPokemon[targetMk].secondaryDodgeLuck += score; addLuckEvent(luckPokemon[targetMk], type + '-dodge', score, detail); }
    }
    function addStatusDodgeLuck(targetSide, chance, targetMk){
      const score = statusDodgeLuck(chance);
      if(luck[targetSide]) { luck[targetSide].statusDodgeLuck += score; addLuckEvent(luck[targetSide], 'status-dodge', score, `${chance}% status chance avoided`); }
      if(targetMk && luckPokemon[targetMk]) { luckPokemon[targetMk].statusDodgeLuck += score; addLuckEvent(luckPokemon[targetMk], 'status-dodge', score, `${chance}% status chance avoided`); }
    }
    function finalizePendingStatusChecks(){
      for(const key of Object.keys(pendingStatusChecks)){
        const checks = pendingStatusChecks[key];
        for(const check of checks){
          if(!check.resolved && !check.cancelled && check.eligible){
            // Routine status non-procs are not scored; only observed rare procs are weighted.
            check.resolved = true;
          }
        }
        delete pendingStatusChecks[key];
      }
      for(const key of Object.keys(pendingSecondaryChecks)){
        const checks = pendingSecondaryChecks[key];
        for(const check of checks){
          if(!check.resolved && !check.cancelled && check.eligible){
            // No luck points for routine non-procs: 70-90% outcomes shouldn't dominate longer matches.
            check.resolved = true;
          }
        }
        delete pendingSecondaryChecks[key];
      }
    }
    function finalizeStatusDuration(mk, status){
      const store = status === 'slp' ? sleeping : frozen;
      const st = store[mk];
      if(!st) return;
      const side = mk.split('|')[0];
      const score = durationLuck(st.turns);
      if(luck[side]){
        if(status === 'slp') luck[side].sleepDurationLuck += score;
        if(status === 'frz') luck[side].freezeDurationLuck += score;
      }
      const monLuck = luckPokemon[mk];
      if(monLuck){
        if(status === 'slp') monLuck.sleepDurationLuck += score;
        if(status === 'frz') monLuck.freezeDurationLuck += score;
        addLuckEvent(monLuck, status === 'slp' ? 'sleep' : 'freeze', score, `${st.turns} turn${st.turns===1?'':'s'} unable to act due to ${status === 'slp' ? 'sleep' : 'freeze'}`);
      }
      const sideLuck = luck[side];
      if(sideLuck) addLuckEvent(sideLuck, status === 'slp' ? 'sleep' : 'freeze', score, `${st.turns} turn${st.turns===1?'':'s'} unable to act due to ${status === 'slp' ? 'sleep' : 'freeze'}`);
      delete store[mk];
    }

    function recordParalysis(slot,blocked){
      const mk=monKey(slot),side=sideOf(slot),key=mk+'|'+currentTurn;
      if(!mk||!luck[side]||paralysisActions.has(key))return;
      paralysisActions.add(key);
      const field=blocked?'fullParalysis':'paralysisDodges',score=blocked?-rarityLuck(.25):paralysisDodgeLuck(),kind=blocked?'full-paralysis':'paralysis',description=blocked?'lost turn to full paralysis':'acted through paralysis';
      for(const l of [luck[side],pokemonLuckForSlot(slot)])if(l){l[field]++;l.paralysisDodgeLuck+=score;addLuckEvent(l,kind,score,description);}
    }
    function warnHP(cmd,slot,raw){
      attribution.invalidHpEvents++;
      if(slots[slot]){slots[slot].hpUnknown=true;orbObserve(slot,null);}
      delete lastAttacker[slot];
      parseWarnings.push({turn:currentTurn,code:'invalid-hp',event:cmd,slot:/^p[1-4][a-f]$/.test(slot)?slot:null,hpToken:hpShape(raw),detail:'Unrecognised or unavailable HP; no damage inferred.'});
    }
    function clearMajorStatus(mk){
      if(!mk)return;
      if(sleeping[mk])finalizeStatusDuration(mk,'slp');
      if(frozen[mk])finalizeStatusDuration(mk,'frz');
      delete currentMajorStatus[mk];delete statusSourceByMon[mk];delete poisonSourceByMon[mk];selfOrbStatusByMon.delete(mk);sameSidePoisonByMon.delete(mk);
    }
    for(let lineIndex=0; lineIndex<lines.length; lineIndex++){
      const raw=lines[lineIndex];
      if(!raw.startsWith('|')) continue;
      const parts = raw.split('|');
      const cmd = parts[1];
      const guardSlot=String(parts[2]||'').split(':')[0].trim();
      const guardEffect=moveKey(bareEffect(String(parts[3]||'')));
      const guardEvidence=pendingGuardBurn;pendingGuardBurn=null;
      const bulwarkBurn=cmd==='-status'&&parts[3]==='brn'&&parts.slice(4).every(t=>!t.trim()||t.trim()==='[silent]')&&guardEvidence?.turn===currentTurn&&guardEvidence.attackerSlot===guardSlot&&guardEvidence.attacker===ensureMon(guardSlot)?guardEvidence.defender:null;
      if(cmd==='turn'||cmd==='win'||cmd==='tie')burningGuards.clear();
      if(['switch','drag','replace','faint'].includes(cmd))burningGuards.delete(guardSlot);
      if(cmd==='-singleturn'&&['protect','burningbulwark'].includes(guardEffect)&&lastMove?.turn===currentTurn&&lastMove.source===guardSlot&&lastMove.sourceStats===ensureMon(guardSlot)&&moveKey(lastMove.move)==='burningbulwark'&&!lastMove.failed){
        burningGuards.set(guardSlot,{turn:currentTurn,stats:lastMove.sourceStats});
      }
      if(cmd==='-activate'&&['protect','burningbulwark'].includes(guardEffect)){
        const guard=burningGuards.get(guardSlot);
        if(guard?.turn===currentTurn&&guard.stats===ensureMon(guardSlot)&&lastMove?.turn===currentTurn&&lastMove.targets.length===1&&lastMove.targets.includes(guardSlot)&&lastMove.sourceStats===ensureMon(lastMove.source)&&lastMove.sourceStats?.side!==guard.stats.side){
          pendingGuardBurn={turn:currentTurn,attackerSlot:lastMove.source,attacker:lastMove.sourceStats,defender:guard.stats};
        }
      }
      trackExtraRng(parts);
      trackRngContext(parts,lineIndex);
      observeSecondary(parts);
      if(opportunityMove&&['-fail','-notarget','-block','-immune','-end'].includes(cmd)){
        const id=String(parts[2]||'').split(':')[0].trim();
        if((id===opportunityMove.sourceSlot||id===opportunityMove.targetSlot)&&(cmd!=='-end'||/Future Sight|Doom Desire/i.test(parts[3]||'')))opportunityMove.invalid=true;
      }
      // A paired Leech Seed heal must immediately follow the explicitly
      // attributed seed damage (ignore blank separators only).
      if(cmd!=='-heal'&&cmd!=='-damage')leechRecovery=null;
      if(cmd!=='switch'&&cmd!=='drag'&&cmd!=='replace')for(const event of abilityObservations.get(lineIndex)||[]){
        const m=slots[event.slot]?ensureMon(event.slot):null;if(!m||abilityEvents.length>=500)continue;
        const row={turn:currentTurn,side:m.side,pokemon:m.species,kind:event.kind,ability:event.ability,cause:event.cause};abilityEvents.push(row);deferIdentityLabel(row,'pokemon',m);
      }

      if(cmd==='-fieldstart'||cmd==='-fieldend'){
        const key=moveKey(bareEffect(String(parts[2]||'')));
        if(terrainNames.has(key)){
          if(cmd==='-fieldend'){if(terrainState?.key===key)terrainState=null;}
          else {
            const tags=parts.slice(3).join('|'),owner=ofSlotFromTag(tags);
            const direct=lastMove?.turn===currentTurn&&!lastMove.failed&&moveKey(lastMove.move)===key;
            // Only the explicit owner or the matching successful terrain move.
            // A field effect can benefit either team after the setter switches.
            const stats=owner&&slots[owner]?ensureMon(owner):direct?lastMove.sourceStats:null;
            terrainState={key,stats};
            auditOrigin('terrain',null,bareEffect(String(parts[2]||'')),stats,owner);
          }
        }
      }
      if(['-fail','-notarget','-block','-miss','-immune'].includes(cmd)&&lastMove?.turn===currentTurn&&moveKey(lastMove.move)==='wish'){
        const pending=wishBySlot.get(lastMove.source);
        if(pending?.turn===currentTurn&&pending.stats===lastMove.sourceStats)wishBySlot.delete(lastMove.source);
      }
      if(cmd === 'poke' && parts[3]){
        const side = parts[2];
        const species = parts[3].split(',')[0].trim();
        if((side==='p1'||side==='p2') && species && !teamRoster[side].some(x=>normName(x)===normName(species))) teamRoster[side].push(species);
      } else if(cmd === 'player' && parts[3]){
        const side = parts[2];
        if(side === 'p1' || side === 'p2') players[side] = parts[3];
      } else if(cmd === 'turn'){
        const t = parseInt(parts[2], 10);
        if(!isNaN(t)){
          accountComebackDeficitThrough(t);
          finishOpportunityMove();
          currentTurn = t;
          synchronizePending=null;disguisePending.clear();
          for(const [key,w] of wishBySlot)if(w.turn+1<t)wishBySlot.delete(key);
          entryPoisonWindow.clear();toxicDebrisOrigin=null;
          for(const slot of Object.keys(recentFaint))delete recentFaint[slot];
          for(const slot of Object.keys(pendingDelayedHit))delete pendingDelayedHit[slot];
          for(const slot of Object.keys(delayedSetter))if(t-delayedSetter[slot].turn>2)delete delayedSetter[slot];
          // Status duration is based on lost action events (|cant|), not on the
          // clock. A Pokémon may sit frozen/asleep on the bench for many turns.
          finalizePendingStatusChecks();
        }
      } else if(cmd === 'win'){
        finishOpportunityMove();
        winner = (parts[2] || '').trim() || null;
      } else if(cmd === 'switch' || cmd === 'drag'){
        const slotFull = parts[2];
        
        const slot = slotFull.split(':')[0].trim();
        const side = sideOf(slot);
        const species = parts[3].split(',')[0].trim();
        const health=readHealth(parts[4]);
        const hp=health?.hp??0;
        // Capture the individual that is leaving BEFORE replacing the slot.
        // The slot is reused after switches, so this must be resolved first.
        const oldMonKey = slots[slot] ? monKey(slot) : null;
        substituteActive.delete(slot);disguisePending.delete(slot);synchronizePending=null;
        if(oldMonKey&&!slots[slot].hpUnknown&&!slots[slot].fainted)lastHealthByMon.set(oldMonKey,{hp:slots[slot].hp,max:slots[slot].hpMax});
        else if(oldMonKey)lastHealthByMon.delete(oldMonKey);
        transformedSlots.delete(slot);
        // Use the battle nickname as the physical identity. This survives
        // ordinary switches and, unlike species, cannot be stolen by a Zoroark
        // Illusion that temporarily displays as another species.
        const nickname = slotFull.includes(':') ? slotFull.split(':').slice(1).join(':').trim() : species;
        const revealed=revealedSwitches.get(lineIndex);
        const actualNickname=revealed?.nickname||nickname;
        const actualSpecies=revealed?.species||species;
        const identitySpecies = permanentFormBase(actualSpecies) || canonicalBattleSpecies(actualSpecies);
        const stableKey = side + '|nick:' + normName(actualNickname || actualSpecies) + '|species:' + normName(identitySpecies);
        let monId = persistentMonIds[stableKey];
        if(!monId){
          monId = side + '|' + (++nextMonInstance);
          persistentMonIds[stableKey] = monId;
        }
        const creditedSwitchSpecies = revealed?.species || (revealedIllusionIds.has(monId) && mons[monId]?.species ? mons[monId].species : species);
        slots[slot] = {species:creditedSwitchSpecies, hp, hpMax:health?.max??null, hpUnknown:!health, side, monId};
        if(!health)warnHP(cmd,slot,parts[4]);
        else orbObserve(slot,health);
        if(revealed){
          revealedIllusionIds.add(monId);
          parseWarnings.push({turn:currentTurn,code:'illusion-preidentified',detail:'True Pokémon identity was recovered from this switch stint’s later Illusion reveal.'});
        }
        const newStats = ensureMon(slot);
        // The public switch HP token includes the active major status. An
        // observed different or absent status invalidates old orb provenance.
        const priorOrb=selfOrbStatusByMon.get(monId);
        if(priorOrb&&health){const observed=String(parts[4]||'').trim().match(/(?:^|\s)(brn|psn|tox|par|slp|frz)(?:\s|$)/)?.[1]||null;if(observed!==priorOrb.status)selfOrbStatusByMon.delete(monId);}
        const priorHazard=sameSidePoisonByMon.get(monId);
        if(priorHazard&&health){const observed=String(parts[4]||'').trim().match(/(?:^|\s)(psn|tox)(?:\s|$)/)?.[1]||null;if(observed!==priorHazard.status)sameSidePoisonByMon.delete(monId);}
        rememberNickname(side,actualNickname,newStats);
        for(const event of abilityObservations.get(lineIndex)||[]){if(!newStats||abilityEvents.length>=500)continue;const row={turn:currentTurn,side:newStats.side,pokemon:newStats.species,kind:event.kind,ability:event.ability,cause:event.cause};abilityEvents.push(row);deferIdentityLabel(row,'pokemon',newStats);}
        // Off-field changes are measured on re-entry; never guess Regenerator.
        const prior=lastHealthByMon.get(monId);
        if(prior&&health&&newStats&&prior.max===health.max&&health.hp>prior.hp){
          // Only the observed net gain is known. Count it in the HP pool even
          // when the recovery source cannot be identified. Tagged bench heals
          // advance the baseline below so their gain is never counted again.
          const gain=health.hp-prior.hp;
          newStats.totalHpAvailable=(Number(newStats.totalHpAvailable)||100)+gain;
          healFlow(slot,newStats,gain,health.max,'','Between entries (source unknown)');
        }
        lastHealthByMon.delete(monId);
        revivableByMon.delete(monId);
        if(newStats)newStats.sentOut=(Number(newStats.sentOut)||0)+1;
        if(newStats && permanentFormBase(species) && !transformedSlots.has(slot)) newStats.megaSpecies=species;
        if(oldMonKey){
          finishActive(oldMonKey,currentTurn-1);
          // A real replacement: count the incoming Pokémon as a switch.
          sideHasMadeSwitch[side] = true;
          misc.switches[side]=(Number(misc.switches[side])||0)+1;
          const mp=miscPokemon(newStats); if(mp) mp.switches=(Number(mp.switches)||0)+1;
          if(newStats) newStats.switches = (Number(newStats.switches)||0) + 1;
        } else if(!sideHasMadeSwitch[side] && currentTurn <= 1){
          // First send-out(s) of the battle are leads. This also supports doubles:
          // both initial Pokémon can receive a Lead before the first real switch.
          if(newStats){ newStats.leads = (Number(newStats.leads)||0) + 1; sideLeadCount[side] += 1; const mp=miscPokemon(newStats); if(mp) mp.leads=(Number(mp.leads)||0)+1; misc.leads[side]=(Number(misc.leads[side])||0)+1; }
        }
        entryPoisonWindow.add(slot);
        const incomingMk=monKey(slot);
        if(incomingMk){ activeSince[incomingMk]=currentTurn; if(!lifespanStart[incomingMk]) lifespanStart[incomingMk]=currentTurn; }
        // A new mon now occupies this slot — any prior *direct-hit* attacker
        // credit for this slot belonged to the mon that just left, so that must
        // not carry over. Status-source credit (poison/burn) is intentionally
        // NOT cleared here — it lives in statusSourceByMon, keyed to the
        // individual mon rather than the slot, because poison/burn persist
        // through a switch and must keep crediting the original inflictor
        // when the same mon returns and the status keeps ticking.
        delete lastAttacker[slot];delete recentFaint[slot];
        delete pendingDelayedHit[slot];
        if(oldMonKey){
          // Explicit Baton Pass (or the immediately preceding successful move)
          // carries Perish Song, Curse and Leech Seed to the new occupant.
          const priorMove=String(lines[lineIndex-1]||'').split('|');
          const passed=cmd==='switch'&&incomingMk&&incomingMk!==oldMonKey&&
            !lastMove?.failed&&(parts.slice(5).some(x=>/^\[from\]\s*(?:move:\s*)?Baton Pass$/i.test(x))||
            (lastMove?.turn===currentTurn&&lastMove.source===slot&&lastMove.move==='Baton Pass'&&
            priorMove[1]==='move'&&priorMove[2]?.split(':')[0].trim()===slot&&priorMove[3]==='Baton Pass'));
          if(passed&&perishSource[oldMonKey])perishSource[incomingMk]=perishSource[oldMonKey];
          const residual=residualSourceByMon[oldMonKey];
          if(passed&&residual&&['Curse','Leech Seed'].includes(residual.cause))residualSourceByMon[incomingMk]=residual;
          delete residualSourceByMon[oldMonKey];delete perishSource[oldMonKey];
        }
        // ensureMon already ran above.
      } else if(cmd === '-mega'){
        // Standard Showdown: |-mega|POKEMON|MEGASTONE.
        // Some older/modded formats: |-mega|POKEMON|BASE|MEGASTONE.
        const slot=String(parts[2]||'').split(':')[0].trim();
        if(slot && slots[slot] && !transformedSlots.has(slot)){
          const extra=String(parts[4]||'').trim();
          const hasLegacyBase=!!extra && !extra.startsWith('[');
          const stone=hasLegacyBase ? extra : String(parts[3]||'').trim();
          const statedBase=hasLegacyBase ? String(parts[3]||'').split(',')[0].trim() : '';
          const existing=slots[slot].species||'';
          const base=permanentFormBase(existing)||permanentFormBase(statedBase)||statedBase||existing;
          // A named Mega Stone is explicit held-item evidence, not an inferred set.
          // Rayquaza and stone-less/custom events may only name the species or move.
          const stoneName=stone.replace(/^item:\s*/i,'').trim();
          if(/^[a-z][a-z0-9 .'-]*ite(?:[ -]+[xyz])?$/i.test(stoneName) && normName(stoneName)!==normName(base) && normName(stoneName)!==normName(existing) && normName(stoneName)!==normName(statedBase)) {
            recordConfirmedItem(ensureMon(slot),stoneName,'Explicit Showdown Mega Stone event');
          }
          // X/Y/Z Mega identities MUST stay distinct; -zpower is a Z-Move,
          // not a Mega form. The actual detailschange later wins if present.
          const variant=/(?:ite|mega)[\s-]*([xyz])$/i.exec(stone);
          if(base && !permanentFormBase(existing)) migrateSlotSpecies(slot,base+'-Mega'+(variant?'-'+variant[1].toUpperCase():''));
        }
      } else if(cmd === '-primal'){
        const slot=String(parts[2]||'').split(':')[0].trim();
        if(slot && slots[slot] && !transformedSlots.has(slot)){
          const base=permanentFormBase(slots[slot].species)||slots[slot].species;
          if(/^(?:Kyogre|Groudon)$/i.test(base)) migrateSlotSpecies(slot,base+'-Primal');
          else parseWarnings.push({turn:currentTurn,code:'unrecognised-primal',detail:'Primal event did not name Kyogre or Groudon; awaiting explicit detailschange.'});
        }
      } else if(cmd === '-burst'){
        // Ultra Burst is also a permanent physical form change; honour the
        // explicitly supplied species but never a Transform impostor.
        const slot=String(parts[2]||'').split(':')[0].trim();
        if(slot && slots[slot] && !transformedSlots.has(slot) && parts[3]) migrateSlotSpecies(slot,String(parts[3]).split(',')[0].trim());
      } else if(cmd === '-transform'){
        // Transform changes appearance/moves, never the owner's species or
        // battle identity. The copied form must not acquire KO/usage credit.
        const slotFull=parts[2]||'';
        const slot=slotFull.split(':')[0].trim();
        if(slot&&slots[slot]){
          transformedSlots.add(slot);
          parseWarnings.push({turn:currentTurn,code:'transform',detail:'A Pokémon transformed; copied moves are credited to its original owner, not its target.'});
        }
      } else if(cmd === 'replace'){
        // Illusion breaking: Showdown reveals the true species of whatever
        // is currently in this slot. No switch occurs — the same physical
        // stint continues, so re-key its stats to the real species instead
        // of leaving them attributed to the disguise.
        const slotFull = parts[2];
        const slot = slotFull ? slotFull.split(':')[0].trim() : null;
        const species = parts[3] ? parts[3].split(',')[0].trim() : '';
        if(slot && species){
          // replace is authoritative about the underlying Pokémon, even after Transform.
          const mk=monKey(slot);
          migrateSlotSpecies(slot,species);
          if(mk) revealedIllusionIds.add(mk);
          const side=sideOf(slot);
          const nick=slotFull.includes(':') ? slotFull.split(':').slice(1).join(':').trim() : '';
          if(mk && nick){
            const alias=side+'|nick:'+normName(nick)+'|species:'+normName(permanentFormBase(species)||canonicalBattleSpecies(species));
            if(!persistentMonIds[alias]||persistentMonIds[alias]===mk) persistentMonIds[alias]=mk;
          }
          parseWarnings.push({turn:currentTurn,code:'illusion-reveal',detail:'Disguised actions are credited to the revealed physical Pokémon.'});
        }
      } else if(cmd === '-formechange' || cmd === 'detailschange'){
        // Mid-battle forme change with no accompanying switch — e.g.
        // Terapagos Terastallizing into Terapagos-Terastal, or any other
        // battle-only forme (Aegislash stance, Morpeko Hunger Switch, etc.).
        // Re-key so stats for the rest of this stint land on the new forme;
        // canonicalSpecies() downstream still collapses battle-only formes
        // back to their base species for aggregation.
        const slotFull = parts[2];
        const slot = slotFull ? slotFull.split(':')[0].trim() : null;
        const species = parts[3] ? parts[3].split(',')[0].trim() : '';
        if(slot && species){
          if(transformedSlots.has(slot)) {
            // A Transform-copy appearance is not a change of the Pokémon's
            // underlying identity. Preserve the owner for league statistics.
            parseWarnings.push({turn:currentTurn,code:'transform-form',detail:'Form change while transformed was not treated as a change of owner species.'});
          } else migrateSlotSpecies(slot, species);
        }
      } else if(cmd === 'move'){
        entryPoisonWindow.clear();toxicDebrisOrigin=null;
        for(const slot of Object.keys(recentFaint))delete recentFaint[slot];
        for(const slot of Object.keys(pendingDelayedHit))delete pendingDelayedHit[slot];
        finalizePendingStatusChecks();
        synchronizePending=null;disguisePending.clear();
        const source = parts[2] ? parts[2].split(':')[0].trim() : null;
        const target = parts[4] ? parts[4].split(':')[0].trim() : null;
        const moveName = parts[3] ? parts[3].trim() : '';
        if(source) {
          if(currentMajorStatus[monKey(source)]==='par'){recordParalysis(source,false);recordParOpportunity(source,false,parts.slice(4).some(x=>/^\[from\]/i.test(x)),parts[3]||null);}
          const normalizedMove = moveKey(moveName);
          if(normalizedMove !== 'protect' && normalizedMove !== 'detect' && normalizedMove !== 'banefulbunker' && normalizedMove !== 'kingsshield' && normalizedMove !== 'spikyshield' && normalizedMove !== 'silktrap' && normalizedMove !== 'obstruct' && normalizedMove !== 'burningbulwark' && normalizedMove !== 'maxguard') protectStreak[source] = 0;
          const spread=parts.slice(5).find(x=>x.startsWith('[spread]'));
          const targets=spread?[...new Set([...(target?[target]:[]),...(spread.match(/p[1-4][a-f]/g)||[])])]:target?[target]:[];
          lastMove = {source, sourceStats:ensureMon(source), target, targets, move: moveName, accuracy:getMoveAccuracy(moveName), hitCounted:false, turn:currentTurn};
          beginOpportunityMove(source,target,moveName,parts.slice(5),targets);
          if(normalizedMove==='wish'&&lastMove.sourceStats&&!wishBySlot.has(source)){
            wishBySlot.set(source,{stats:lastMove.sourceStats,turn:currentTurn,nickname:String(parts[2]||'').split(':').slice(1).join(':').trim()});
          }
          if(source && target && sideOf(source) !== sideOf(target)){
            const targetMk = monKey(target);
            if(targetMk && !currentMajorStatus[targetMk]){
              const statusEntries = moveReference(moveName)?.statusChances || {};
              for(const [status, chanceRaw] of Object.entries(statusEntries)){
                const chance = Number(chanceRaw);
                // 100% status effects are deterministic once the move hits.
                // Only probabilistic status rolls participate in luck scoring.
                if(Number.isFinite(chance) && chance > 0 && chance < 100){
                  (pendingStatusChecks[targetMk] ||= []).push({targetSide:sideOf(target), targetMk, status, chance, source, target, resolved:false, cancelled:false, eligible:false});
                }
              }
              const moveEntry = moveReference(moveName);
              for(const effect of (moveEntry?.secondaryEffects || [])){
                if(!effect || typeof effect.chance !== 'number' || effect.chance <= 0 || effect.chance >= 100) continue;
                const key = `${effect.kind}:${effect.value}`;
                // Status effects are already tracked above. Track other secondary rolls here.
                if(effect.kind === 'status') continue;
                (pendingSecondaryChecks[targetMk] ||= []).push({targetSide:sideOf(target), targetMk, source, target, kind:effect.kind, value:effect.value, chance:effect.chance, key, resolved:false, cancelled:false, eligible:false});
              }
            }
          }
          const moveStats = ensureMon(source);
          if(moveStats && moveName){
            if(!moveStats.moves) moveStats.moves = {};
            moveStats.moves[moveName] = (moveStats.moves[moveName] || 0) + 1;
            miscInc(misc.moveUses,moveName,1);
            const mp=miscPokemon(moveStats); if(mp) miscInc(mp.moves,moveName,1);
          }
        }
        // Hazard ownership changes only on a confirmed -sidestart event.
        // Delayed ownership is established only by the successful -start event.
      } else if(cmd === '-end'){
        // Future Sight / Doom Desire are represented by Showdown as:
        //   |-end|target|move: Future Sight
        //   |-damage|target|...
        // The -damage line is deliberately untagged, so looking for
        // 'Future Sight' in its tags will never work. Resolve the setter
        // at the -end event and carry it into the following damage event.
        const slotFull = parts[2];
        const effect = parts.slice(3).join('|');
        if(/^(?:move:\s*)?transform$/i.test(effect.trim()) && slotFull){
          transformedSlots.delete(slotFull.split(':')[0].trim());
        }
        if(slotFull){
          const slot = slotFull.split(':')[0].trim();
          const mk = monKey(slot);
          if(moveKey(String(parts[3]||'').replace(/^move:\s*/i,''))==='substitute'){
            if(substituteActive.has(slot)&&!parts.slice(4).includes('[silent]'))substituteHit(slot,true);
            substituteActive.delete(slot);
          }
          if(mk){
            const endedResidual = RESIDUAL_MOVES.find(m => effect.includes(m));
            if(endedResidual && residualSourceByMon[mk]?.cause === endedResidual){
              delete residualSourceByMon[mk];
            }
          }
        }

        if(slotFull && (effect.includes('move: Future Sight') || effect.includes('move: Doom Desire'))){
          const slot = slotFull.split(':')[0].trim();
          const delayedHit = DELAYED_MOVES.find(m => effect.includes('move: ' + m));
          const queued=delayedSetter[slot];
          delete delayedSetter[slot];delete pendingDelayedHit[slot];
          if(delayedHit&&queued?.cause===delayedHit&&queued.turn+2===currentTurn){pendingDelayedHit[slot]={stats:queued.stats,cause:delayedHit,turn:currentTurn};}
        }
      } else if(cmd === '-miss'){
        if(lastMove&&lastMove.turn===currentTurn)lastMove.failed=true;
        const source = parts[2] ? parts[2].split(':')[0].trim() : null;
        const target = parts[3] ? parts[3].split(':')[0].trim() : null;
        if(source && target && sideOf(source) !== sideOf(target)){
          const m=matchingOpportunity(source,target);if(m&&!m.invalid&&m.outcome==='unresolved'){m.outcome='miss';m.reason='explicit miss';}
          miscInc(misc.misses,lastMove?.move||'Unknown',1);
          miscInc(misc.dodges,lastMove?.move||'Unknown',1);
          const targetSide = sideOf(target);
          // A miss is a dodge for the target. We also resolve the actual move
          // accuracy so the replay records whether this was a low-accuracy
          // dodge, rather than guessing from a hard-coded move list.
          if(luck[targetSide]){
            luck[targetSide].dodges += 1;
            if(lastMove && lastMove.source === source && lastMove.target === target){
              // Because the move missed, none of its secondary status rolls happened.
              // Cancel the pending status checks created by this move so a miss can
              // never be mistaken for a successful status-roll dodge.
              const missedMk = monKey(target);
              if(missedMk && pendingStatusChecks[missedMk]){
                pendingStatusChecks[missedMk] = pendingStatusChecks[missedMk].filter(check => check.source !== source || check.target !== target);
                if(!pendingStatusChecks[missedMk].length) delete pendingStatusChecks[missedMk];
              }
              if(missedMk && pendingSecondaryChecks[missedMk]){
                pendingSecondaryChecks[missedMk] = pendingSecondaryChecks[missedMk].filter(check => check.source !== source || check.target !== target);
                if(!pendingSecondaryChecks[missedMk].length) delete pendingSecondaryChecks[missedMk];
              }
              const accuracy = getMoveAccuracy(lastMove.move);
              if(accuracy !== null){
                const score = moveDodgeLuck(accuracy);
                luck[targetSide].moveDodgeLuck += score;
                addLuckEvent(luck[targetSide], 'dodge', score, `${lastMove.move} missed (base accuracy ${accuracy}%; battle modifiers may apply)`);
                const monLuck = pokemonLuckForSlot(target);
                if(monLuck) { monLuck.moveDodgeLuck += score; addLuckEvent(monLuck, 'dodge', score, `${lastMove.move} missed (base accuracy ${accuracy}%; battle modifiers may apply)`); }
                opposingLuck(target,source,'moveDodgeLuck','missed-attack',score,`${lastMove.move} missed (base accuracy ${accuracy}%; battle modifiers may apply)`);
              }
              if(isLowAccuracyMove(lastMove.move)){
                luck[targetSide].lowAccuracyDodges += 1;
                const monLuck = pokemonLuckForSlot(target);
                if(monLuck) monLuck.lowAccuracyDodges += 1;
              }
              // IMPORTANT: a move miss only means the move itself was dodged.
              // Never award a separate paralysis/sleep/freeze dodge here, because
              // the secondary status roll never occurred when the move missed.
            }
          }
          if(lastMove && lastMove.source === source && lastMove.target === target){
            lastMove.missed = true;
            lastMove.accuracy = getMoveAccuracy(lastMove.move);
          }
        }
      } else if(cmd === '-enditem' || cmd === '-item'){
        const targetFull = parts[2];
        const itemName = parts[3] ? parts[3].split('|')[0].trim() : '';
        const tags = parts.slice(4).join('|');
        if(targetFull){
          const target = targetFull.split(':')[0].trim();
          const targetMk = monKey(target);
          const heldStats = ensureMon(target);
          if(heldStats && itemName){
            // An explicit Showdown item event is high-confidence evidence even if
            // the replay never gave us a clean team-preview item record.
            recordConfirmedItem(heldStats, itemName, `Showdown ${cmd} event`);
            // Track the item this individual Pokémon was actually holding, not
            // merely the number of times an item-removal/consumption event fired.
            // A single -enditem event should count as one held-item occurrence.
            // If the Pokémon later receives/uses another item, that new item is
            // counted separately.
            heldStats.items ||= {};
            const previousHeld = String(heldStats.heldItem || '').trim();
            if(previousHeld !== itemName){
              heldStats.items[itemName] = (heldStats.items[itemName] || 0) + 1;
            }
            heldStats.heldItem = itemName;
          }
          let sourceStats = null;
          if(tags.includes('[of]')){
            const ofSlot = ofSlotFromTag(tags);
            if(ofSlot && slots[ofSlot]) sourceStats = ensureMon(ofSlot);
          }
          // Successful item removal/transfer is an assist-capable contribution.
          // Snapshot the contributor's damage HERE, at the item-removal event.
          // Do not wait until faint: the victim/source identity can change or the
          // live contribution map can be cleared/merged before the faint is read.
          // Classify the item event for Misc. Showdown uses -enditem for both
          // consumption and removal/transfer, so move/tag context is required.
          const lowerTags=String(tags||'').toLowerCase();
          const lowerItem=String(itemName||'').trim();
          const sourceMove=(lowerTags.match(/(?:move:\s*)([^|]+)/i)?.[1]||'').trim();
          const removalMove=/^(knock off|thief|covet|trick|switcheroo|fling|incinerate|corrosive gas|bug bite|pluck)$/i.test(sourceMove);
          const transferMove=/^(trick|switcheroo)$/i.test(sourceMove);
          if(cmd === '-enditem' && lowerItem){
            miscInc(misc.itemRemoved,lowerItem,1);
            if(/^knock off$/i.test(sourceMove)) miscInc(misc.itemKnockedOff,lowerItem,1);
            // Berries and explicit item-triggered endings are consumption unless
            // a known removal/transfer move caused the event.
            if(!removalMove && !transferMove) miscInc(misc.itemConsumed,lowerItem,1);
          }
          // -enditem means the held item is no longer being held by this
          // Pokémon (consumed, knocked off, removed, etc.).  Clear the live
          // state so a later newly-acquired copy is counted as another held
          // occurrence.
          if(cmd === '-enditem' && heldStats) heldStats.heldItem = null;
          if(cmd==='-enditem' && removalMove && sourceMove!=='fling' && targetMk && sourceStats && sourceStats.side !== sideOf(target)){
            // Item removal is a separate strategic contribution.  NEVER use the
            // item-removal event itself as a replacement for the attacker's damage.
            // Store only the contributor identity here.  At faint time we rebuild
            // the damage from every matching damage-contributor entry, including
            // multiple battle stints/forms of the same Pokémon.
            const contributorKey = `${String(sourceStats.side||'')}|${normName(canonicalBattleSpecies(sourceStats.species||''))}`;
            (itemAssistContributors[targetMk] ||= {})[contributorKey] = {
              stats: sourceStats,
              side: String(sourceStats.side||''),
              species: canonicalBattleSpecies(sourceStats.species||''),
              turn: currentTurn
            };
          }
        }
      } else if(cmd === '-flinch'){
        // Showdown's explicit -flinch event is authoritative. Do not require
        // move metadata or a perfectly populated lastAttacker record: the
        // protocol event itself tells us the target flinched immediately after
        // the move. Resolve the source from the move line first, then from the
        // most recent attacker for that target.
        const target = parts[2] ? parts[2].split(':')[0].trim() : (lastMove?.target || null);
        const sourceSlot = lastMove?.source || null;
        const fallbackStats = target ? lastAttacker[target]?.stats || null : null;
        let sourceStats = sourceSlot ? ensureMon(sourceSlot) : null;
        if(!sourceStats) sourceStats = fallbackStats;
        const sourceSide = sourceStats?.side || (sourceSlot ? String(sourceSlot).slice(0,2) : '');
        const targetSide = slots[target]?.side || (target ? String(target).slice(0,2) : '');
        if(target && sourceStats && sourceSide && targetSide && sourceSide !== targetSide){
          const moveName = lastMove?.move || 'Flinch';
          const chance = getMoveSecondaryChance(moveName, 'flinch', 'flinch');
          const effectiveChance = (chance !== null && chance > 0) ? chance : 100;
          const mk=monKey(target);
          if(mk && pendingSecondaryChecks[mk]){
            for(const check of pendingSecondaryChecks[mk]) if(check.source===sourceSlot && check.target===target && check.kind==='flinch') check.resolved=true;
            pendingSecondaryChecks[mk]=pendingSecondaryChecks[mk].filter(check=>!check.resolved);
            if(!pendingSecondaryChecks[mk].length) delete pendingSecondaryChecks[mk];
          }
          const score = effectiveChance < 100 ? rarityLuck(effectiveChance / 100) : 0;
          if(score){luck[sourceSide].flinches += 1; luck[sourceSide].flinchLuck += score;}
          miscInc(misc.flinches,moveName,1);
          const fp=miscPokemon(sourceStats);
          if(fp) fp.flinches=(Number(fp.flinches)||0)+1;
          if(score) addLuckEvent(luck[sourceSide], 'flinch', score, `${moveName} flinched (${chance == null ? 'unknown' : chance}% chance)`);
          const sourceLuck=pokemonLuckForSlot(sourceSlot || Object.keys(slots).find(k=>monKey(k)===sourceStats.id));
          if(score && sourceLuck){ sourceLuck.flinches+=1; sourceLuck.flinchLuck+=score; addLuckEvent(sourceLuck,'flinch',score,`${moveName} flinched (${chance == null ? 'unknown' : chance}% chance)`); }
          if(score){
            luck[targetSide].flinchLuck -= score;
            addLuckEvent(luck[targetSide], 'flinch-against', -score, `${moveName} caused a flinch (${chance}% chance)`);
            const targetLuck=pokemonLuckForSlot(target);
            if(targetLuck){targetLuck.flinchLuck-=score;addLuckEvent(targetLuck,'flinch-against',-score,`${moveName} caused a flinch (${chance}% chance)`);}
          }
        }
      } else if(cmd === '-confusion'){


        const target = parts[2] ? parts[2].split(':')[0].trim() : null;
        if(target && lastMove && lastMove.target === target && sideOf(lastMove.source) !== sideOf(target)){
          const chance=getMoveSecondaryChance(lastMove.move,'volatileStatus','confusion');
          if(chance !== null && chance > 0 && chance < 100){
            const mk=monKey(target);
            if(mk && pendingSecondaryChecks[mk]){
              for(const check of pendingSecondaryChecks[mk]) if(check.source===lastMove.source && check.target===target && check.kind==='volatileStatus' && check.value==='confusion') check.resolved=true;
              pendingSecondaryChecks[mk]=pendingSecondaryChecks[mk].filter(check=>!check.resolved);
              if(!pendingSecondaryChecks[mk].length) delete pendingSecondaryChecks[mk];
            }
            addSecondaryProcLuck(sideOf(lastMove.source),monKey(lastMove.source),sideOf(target),monKey(target),chance,'confusion-proc',`${lastMove.move} caused confusion (${chance}% chance)`);
            pendingConfusionSource[monKey(target)] = ensureMon(lastMove.source);
          }
        }
      } else if(cmd === '-boost' || cmd === '-unboost'){
        const target=parts[2] ? parts[2].split(':')[0].trim() : null;
        const boostTargetStats = target ? ensureMon(target) : null;
        inferItemFromTags(boostTargetStats, parts.slice(5).join('|'), `Showdown ${cmd} source`);
        if(target && lastMove && lastMove.target === target && sideOf(lastMove.source) !== sideOf(target)){
          const chance=getMoveSecondaryChance(lastMove.move,'boost',null);
          if(chance !== null && chance > 0 && chance < 100){
            const mk=monKey(target);
            if(mk && pendingSecondaryChecks[mk]){
              for(const check of pendingSecondaryChecks[mk]) if(check.source===lastMove.source && check.target===target && check.kind==='boost') check.resolved=true;
              pendingSecondaryChecks[mk]=pendingSecondaryChecks[mk].filter(check=>!check.resolved);
              if(!pendingSecondaryChecks[mk].length) delete pendingSecondaryChecks[mk];
            }
            addSecondaryProcLuck(sideOf(lastMove.source),monKey(lastMove.source),sideOf(target),mk,chance,'secondary-boost',`${lastMove.move} triggered a secondary stat change (${chance}% chance)`);
          }
        }
      } else if(cmd === '-ability'&&/^Toxic Debris$/i.test(String(parts[3]||''))){
        const slot=String(parts[2]||'').split(':')[0].trim();
        if(slots[slot])toxicDebrisOrigin=ensureMon(slot);
      } else if(cmd === '-activate'){
        const slotFull=parts[2];
        const effect=parts.slice(3).join('|');
        const slot=slotFull ? slotFull.split(':')[0].trim() : null;
        const activateStats = slot ? ensureMon(slot) : null;
        const activation=moveKey(String(parts[3]||'').replace(/^(?:ability|move):\s*/i,''));
        if(activation==='synchronize'&&activateStats)synchronizePending={stats:activateStats,slot,turn:currentTurn,status:currentMajorStatus[monKey(slot)]};
        if(activation==='disguise'&&activateStats)disguisePending.set(slot,activateStats.id);
        if(activation==='substitute'&&parts.slice(4).includes('[damage]'))substituteHit(slot,false);
        if(activateStats&&/^(?:ability:\s*)?Toxic Debris(?:\||$)/i.test(effect))toxicDebrisOrigin=activateStats;
        // Destiny Bond produces a faint without a damage event. Credit only
        // the explicitly activated bond and the evidenced lethal direct attacker.
        if(slot&&/^move:\s*Destiny Bond(?:\||$)/i.test(effect)){
          const lethal=lastAttacker[slot]||(recentFaint[slot]?.victim===activateStats?recentFaint[slot].lethal:null),target=lastMove?.source;
          if(activateStats&&lethal?.lethal&&lethal.damageClass==='direct'&&lastMove?.turn===currentTurn&&lastMove.targets.includes(slot)&&target&&slots[target]&&!slots[target].fainted&&lethal.stats===lastMove.sourceStats&&lethal.stats===ensureMon(target)&&lethal.stats.side!==activateStats.side&&!DELAYED_MOVES.includes(lethal.cause)){
            lastAttacker[target]={stats:activateStats,cause:'Destiny Bond',turn:currentTurn,damage:null,lethal:true,damageClass:'effect'};
          }
        }
        // Modern trapping uses -activate, not necessarily -start.
        const trap=RESIDUAL_MOVES.find(m=>moveKey(String(parts[3]||'').replace(/^move:\s*/i,''))===moveKey(m));
        if(slot&&trap&&monKey(slot)){
          const explicit=ofSlotFromTag(effect);
          const source=explicit&&slots[explicit]?ensureMon(explicit):
            lastMove?.turn===currentTurn&&lastMove.move===trap&&lastMove.targets.includes(slot)?lastMove.sourceStats:null;
          if(source&&source.side!==sideOf(slot))residualSourceByMon[monKey(slot)]={stats:source,cause:trap};
        }
        inferItemFromTags(activateStats, effect, 'Showdown activation');
        if(slot && /move:\s*(Protect|Detect|Baneful Bunker|King's Shield|Spiky Shield|Silk Trap|Obstruct|Burning Bulwark|Max Guard)/i.test(effect) && lastMove?.source===slot){
          const n=(protectStreak[slot]||0)+1;
          protectStreak[slot]=n;
          if(n>1){
            const chance=Math.pow(1/3,n-1); const score=rarityLuck(chance);
            luck[sideOf(slot)].protectSuccesses += 1; luck[sideOf(slot)].protectLuck += score; addLuckEvent(luck[sideOf(slot)],'protect',score,`successful consecutive protection (${(chance*100).toFixed(1)}% chance)`);
            const ml=pokemonLuckForSlot(slot); if(ml){ml.protectSuccesses+=1;ml.protectLuck+=score;addLuckEvent(ml,'protect',score,`successful consecutive protection (${(chance*100).toFixed(1)}% chance)`);}
          }
        } else if(slot && /confusion/i.test(effect) && pendingConfusionSource[monKey(slot)]) {
          // Keep the source attached until a self-hit is actually observed.
        }
      } else if(cmd === '-crit'){
        const target = parts[2] ? parts[2].split(':')[0].trim() : null;
        if(lastMove && target === lastMove.target)lastMove.critTarget=target;
        const om=lastMove?.source&&target?matchingOpportunity(lastMove.source,target):null;
        if(om&&!om.invalid){om.crit=true;om.guaranteed=guaranteedCrits.has(lineIndex)||critChance(om.move)===null;}
        if(lastMove && target && lastMove.source && sideOf(lastMove.source) !== sideOf(target)){
          const attackerSide = sideOf(lastMove.source);
          // Guaranteed-crit moves are deterministic and must not count as lucky crits.
          const critCase=critCases.get(lineIndex) || {score:1.5,classification:'unknown',why:'Insufficient battle evidence.'};
          const critChanceValue = critChance(lastMove.move);
          if(critChanceValue !== null&&!guaranteedCrits.has(lineIndex)){
            const critPoints=critCase.score;
            const critDescription=`${lastMove.move} critical hit: +${critPoints} luck points (${critCase.classification.replace(/-/g,' ')}). ${critCase.why}`;
            if(luck[attackerSide]){
              luck[attackerSide].crits += 1;
              luck[attackerSide].critLuck += critPoints;
              miscInc(misc.crits,lastMove.move,1); const cp=miscPokemon(ensureMon(lastMove.source)); if(cp) cp.crits=(Number(cp.crits)||0)+1;
              addLuckEvent(luck[attackerSide], 'crit', critPoints, critDescription);
            }
            const monLuck = pokemonLuckForSlot(lastMove.source);
            if(monLuck){ monLuck.crits += 1; monLuck.critLuck += critPoints; addLuckEvent(monLuck, 'crit', critPoints, critDescription); }
            opposingLuck(lastMove.source,target,'critLuck','crit-against',critPoints,`${lastMove.move} critical hit received (${critCase.classification.replace(/-/g,' ')}). ${critCase.why}`);
          }
        }
      
      } else if(cmd === '-weather'){
        const weather = (parts[2] || '').trim();
        const tags = parts.slice(3).join('|');
        if(weather === 'none'){ weatherSetter = {}; } else if(weather && WEATHER_NAMES.includes(weather)&&!tags.includes('[upkeep]')){
          weatherSetter={};
          let setter = null;
          if(tags.includes('[of]')){
            const ofSlot = ofSlotFromTag(tags);
            if(ofSlot && slots[ofSlot]) setter = ensureMon(ofSlot);
          }
          if(!setter&&lastMove?.turn===currentTurn&&(moveKey(lastMove.move)===moveKey(weather)||(weather==='Snow'&&lastMove.move==='Snowscape')))setter=lastMove.sourceStats;
          if(setter) weatherSetter[weather] = setter;
          auditOrigin('weather',null,weather,setter,ofSlotFromTag(tags));
        }
      } else if(cmd === '-start'){
        const slotFull = parts[2];
        const effect = parts.slice(3).join('|');
        if(slotFull){
          const slot = slotFull.split(':')[0].trim();
          const mk = monKey(slot);
          if(moveKey(String(parts[3]||'').replace(/^move:\s*/i,''))==='substitute')substituteActive.add(slot);
          const delayed=DELAYED_MOVES.find(m=>String(parts[3]||'').toLowerCase()===('move: '+m).toLowerCase());
          if(delayed&&lastMove?.turn===currentTurn&&lastMove.source===slot&&lastMove.move===delayed&&lastMove.target&&slots[lastMove.target]&&lastMove.sourceStats){
            delayedSetter[lastMove.target]={stats:lastMove.sourceStats,cause:delayed,turn:currentTurn};
          }
          if(mk&&parts[3]==='perish3'&&parts.slice(4).includes('[silent]')&&lastMove?.turn===currentTurn&&lastMove.move==='Perish Song'&&lastMove.sourceStats){perishSource[mk]=lastMove.sourceStats;}
          if(mk&&parts[3]==='perish0'){
            const singer=perishSource[mk];delete perishSource[mk];
            lastAttacker[slot]=singer&&singer.side!==sideOf(slot)?{stats:singer,cause:'Perish Song',turn:currentTurn,damage:null,lethal:true,damageClass:'effect'}:{stats:null,cause:'Perish Song (self or unknown source)',turn:currentTurn};
          }
          const residual = RESIDUAL_MOVES.find(m => effect.includes(m));
          if(mk&&residual){const explicit=ofSlotFromTag(effect);const source=explicit&&slots[explicit]?ensureMon(explicit):lastMove?.turn===currentTurn&&lastMove.move===residual&&lastMove.targets.includes(slot)?lastMove.sourceStats:null;if(source&&source.side!==sideOf(slot))residualSourceByMon[mk]={stats:source,cause:residual};}
        }
} else if(cmd === '-status'){
        const slotFull = parts[2];
        if(!slotFull) continue;
        const slot = slotFull.split(':')[0].trim();
        const mk = monKey(slot);
        if(!mk) continue;
        const statusTags = parts.slice(3).join('|');
        const isPoison=/^(?:psn|tox)$/i.test(String(parts[3]||'').trim());
        const explicitSpikes=/(?:^|\|)\[from\]\s*(?:move:\s*)?Toxic Spikes(?:\||$)/i.test(statusTags);
        const bareEntryPoison=isPoison&&entryPoisonWindow.has(slot)&&statusTags.split('|').slice(1).every(x=>!x.trim()||x.trim()==='[silent]');
        const inferredSpikes=bareEntryPoison&&!!toxicSpikesSetter[sideOf(slot)];
        const fromSpikes=explicitSpikes||inferredSpikes;
        entryPoisonWindow.delete(slot);
        const reflected=synchronizePending&&synchronizePending.turn===currentTurn&&synchronizePending.stats.side!==sideOf(slot)&&synchronizePending.status===String(parts[3]||'').trim()&&(!lastMove||lastMove.source===slot)?synchronizePending.stats:null;
        synchronizePending=null;
        const nonMoveStatusSource = !!bulwarkBurn||!!reflected||bareEntryPoison||fromSpikes||/\[from\]\s*(?:item:|ability:|move: Toxic Spikes|psn|brn)/i.test(statusTags);
        let inflictorStats = null;
        if(reflected){inflictorStats=reflected;}
        else if(bulwarkBurn){inflictorStats=bulwarkBurn;}
        else if(fromSpikes){
          // Poisoned on switch-in by Toxic Spikes. There is no attacker's move
          // line for the later residual damage, so permanently associate this
          // individual Pokémon with the Toxic Spikes setter until its status
          // is cured. This is keyed by mon identity rather than slot because
          // the poisoned Pokémon can switch out and back in.
          inflictorStats = toxicSpikesSetter[sideOf(slot)]||null;
        } else {
          const explicit=ofSlotFromTag(statusTags);
          if(explicit&&slots[explicit])inflictorStats=ensureMon(explicit);
          else if(!nonMoveStatusSource&&lastMove?.turn===currentTurn&&lastMove.target===slot)inflictorStats=lastMove.sourceStats||null;
        }
        if(inflictorStats?.side===sideOf(slot))inflictorStats=null;
        delete statusSourceByMon[mk];
        currentMajorStatus[mk]=String(parts[3]||'').trim()||null;
        const poisonCode=String(parts[3]||'').trim();
        selfOrbStatusByMon.delete(mk);
        sameSidePoisonByMon.delete(mk);
        const orbTag=parts.slice(4).some(t=>/^\[from\]\s*item:\s*Flame Orb$/i.test(t.trim()))&&poisonCode==='brn'||parts.slice(4).some(t=>/^\[from\]\s*item:\s*Toxic Orb$/i.test(t.trim()))&&poisonCode==='tox';
        const orbOwner=ofSlotFromTag(statusTags),orbStats=ensureMon(slot);
        if(orbTag&&!reflected&&!fromSpikes&&(!orbOwner||orbOwner===slot)&&orbStats){
          selfOrbStatusByMon.set(mk,{status:poisonCode,stats:orbStats});
          recordConfirmedItem(orbStats,poisonCode==='brn'?'Flame Orb':'Toxic Orb','Explicit Showdown item status source');
        }
        if(poisonCode==='psn'||poisonCode==='tox'){
          let origin=null,kind='Poison';
          const explicit=ofSlotFromTag(statusTags);
          if(reflected){origin=reflected;kind='Synchronize';}
          else if(fromSpikes){
            origin=toxicSpikesSetter[sideOf(slot)]||null;kind='Toxic Spikes';
          }else if(explicit&&slots[explicit]){
            origin=ensureMon(explicit);
          }else if(!nonMoveStatusSource&&!/\[from\]\s*(?:item:|ability:|move:\s*Psycho Shift)/i.test(statusTags)&&lastMove?.turn===currentTurn&&lastMove.target===slot){
            origin=lastMove.sourceStats||null;
          }
          if(origin&&origin.side!==sideOf(slot))poisonSourceByMon[mk]={stats:origin,cause:kind==='Toxic Spikes'?kind:'residual '+poisonCode};
          else delete poisonSourceByMon[mk];
          if(kind==='Toxic Spikes'&&origin&&origin.side===sideOf(slot))sameSidePoisonByMon.set(mk,{status:poisonCode,stats:origin});
          auditOrigin('poison',slot,statusTags.split('|').filter(x=>!x.startsWith('[of]')).join(' ')+(inferredSpikes?' (Toxic Spikes entry)':''),origin,explicit);
        }else if(poisonCode==='brn'){auditOrigin('burn',slot,statusTags.split('|').filter(x=>!x.startsWith('[of]')).join(' ')+(bulwarkBurn?' (Burning Bulwark protection)':''),inflictorStats,ofSlotFromTag(statusTags));}
        if(inflictorStats) {
          statusSourceByMon[mk] = inflictorStats;
          const inflictorSide = inflictorStats.side;
          const statusCode = ['brn','psn','tox','par','slp','frz','drg'].find(code => statusTags.split('|').some(x => x.trim() === code)) || null;
          currentMajorStatus[mk] = statusCode || currentMajorStatus[mk] || null;
          if(statusCode && lastMove && lastMove.target === slot){
            const pending = pendingStatusChecks[mk] || [];
            for(const check of pending){
              if(check.status === statusCode) check.resolved = true;
            }
            pendingStatusChecks[mk] = pending.filter(check => !check.resolved);
            if(!pendingStatusChecks[mk].length) delete pendingStatusChecks[mk];
          }
          if(statusCode){
            miscInc(misc.statusSuffered,statusCode,1);
            const sm=miscPokemon(ensureMon(slot)); if(sm) sm.statusesSuffered=(Number(sm.statusesSuffered)||0)+1;
          }
          if(statusCode&&bulwarkBurn&&inflictorStats===bulwarkBurn){
            miscInc(misc.statusInflicted,statusCode,1);
            const im=miscPokemon(bulwarkBurn);if(im)im.statusesInflicted=(Number(im.statusesInflicted)||0)+1;
          }
          if(statusCode && !nonMoveStatusSource && lastMove && lastMove.target === slot && sideOf(lastMove.source) !== sideOf(slot)){
            miscInc(misc.statusInflicted,statusCode,1);
            const im=miscPokemon(ensureMon(lastMove.source)); if(im) im.statusesInflicted=(Number(im.statusesInflicted)||0)+1;
            const chance = getMoveStatusChance(lastMove.move, statusCode);
            if(chance !== null && chance > 0 && chance < 100){
              addSecondaryProcLuck(sideOf(lastMove.source), monKey(lastMove.source), sideOf(slot), mk, chance, 'status-proc', `${lastMove.move} inflicted ${statusCode} (${chance}% chance)`);
            }
          }
          if(statusCode === 'slp'){
            sleeping[mk] = {startTurn:currentTurn, lastCountedTurn:-1, turns:0};
            if(inflictorSide && luck[inflictorSide]) luck[inflictorSide].sleepEvents += 1;
            const targetLuck = pokemonLuckForSlot(slot);
            if(targetLuck) targetLuck.sleepEvents += 1;
          } else if(statusCode === 'frz'){
            frozen[mk] = {startTurn:currentTurn, lastCountedTurn:-1, turns:0};
            if(inflictorSide && luck[inflictorSide]) luck[inflictorSide].freezeEvents += 1;
            const targetLuck = pokemonLuckForSlot(slot);
            if(targetLuck) targetLuck.freezeEvents += 1;
          } else if(statusCode === 'par'){
            // The status itself is not automatically treated as lucky/unlucky.
            // Luck comes from avoiding the status roll or from the duration/turn
            // behaviour of the status.
          }
          const om=lastMove?.source?matchingOpportunity(lastMove.source,slot):null;
          if(om&&!om.invalid&&om.outcome==='unresolved'&&!nonMoveStatusSource&&statusCode&&(rngReference(om.move)?.primaryStatus===statusCode||getMoveStatusChance(om.move,statusCode)===100||({hypnosis:'slp',sleeppowder:'slp',spore:'slp',thunderwave:'par',stunspore:'par',willowisp:'brn',toxic:'tox',poisonpowder:'psn'})[moveKey(om.move)]===statusCode)){om.outcome='hit';om.reason='confirmed primary status';}
          // Successful status moves have no -damage event; count the observed
          // hit using the same accuracy score as damaging moves.
          if(lastMove && lastMove.turn===currentTurn && !lastMove.failed && !lastMove.hitCounted && lastMove.target === slot && sideOf(lastMove.source)!==sideOf(slot) && isLowAccuracyMove(lastMove.move) && !nonMoveStatusSource){
            const accuracy=getMoveAccuracy(lastMove.move),score=lowAccuracyHitLuck(accuracy);
            const attackerSide=sideOf(lastMove.source),attackerLuck=pokemonLuckForSlot(lastMove.source);
            if(luck[attackerSide]){luck[attackerSide].lowAccuracyHits++;luck[attackerSide].lowAccuracyHitLuck+=score;addLuckEvent(luck[attackerSide],'low-accuracy-hit',score,`${lastMove.move} succeeded (${accuracy}% base accuracy)`);}
            if(attackerLuck){attackerLuck.lowAccuracyHits++;attackerLuck.lowAccuracyHitLuck+=score;addLuckEvent(attackerLuck,'low-accuracy-hit',score,`${lastMove.move} succeeded (${accuracy}% base accuracy)`);}
            opposingLuck(lastMove.source,slot,'lowAccuracyHitLuck','low-accuracy-hit-against',score,`${lastMove.move} hit this Pokémon (${accuracy}% base accuracy; modifiers may apply)`);
            lastMove.hitCounted = true;
          }
        }
      } else if(cmd === 'cant'){
        const slotFull = parts[2];
        const reason = parts[3] ? parts[3].trim() : '';
        if(slotFull){
          const slot = slotFull.split(':')[0].trim();
          if(reason === 'par'){recordParalysis(slot,true);recordParOpportunity(slot,true);}
          // Showdown records actual flinches as |cant|target|flinch, not
          // |-flinch|target. The old scorer never saw these 16 real events.
          if(reason === 'flinch' && lastMove && lastMove.target === slot && lastMove.source && sideOf(lastMove.source) !== sideOf(slot)){
            const sourceSide=sideOf(lastMove.source),targetSide=sideOf(slot),moveName=lastMove.move;
            const chance=getMoveSecondaryChance(moveName,'flinch','flinch');
            const score=chance !== null && chance > 0 && chance < 100 ? rarityLuck(chance/100) : 0;
            const mk=monKey(slot),sourceLuck=pokemonLuckForSlot(lastMove.source),targetLuck=pokemonLuckForSlot(slot);
            miscInc(misc.flinches,moveName,1);
            const pm=miscPokemon(ensureMon(lastMove.source));if(pm)pm.flinches=(Number(pm.flinches)||0)+1;
            if(score && luck[sourceSide]){
              luck[sourceSide].flinches++;
              luck[sourceSide].flinchLuck+=score;
              addLuckEvent(luck[sourceSide],'flinch',score,`${moveName} caused a flinch (${chance === null ? 'probability unknown' : chance+'% base chance'})`);
            }
            if(score && sourceLuck){sourceLuck.flinches++;sourceLuck.flinchLuck+=score;addLuckEvent(sourceLuck,'flinch',score,`${moveName} caused a flinch (${chance === null ? 'probability unknown' : chance+'% base chance'})`);}
            if(score && luck[targetSide]){luck[targetSide].flinchLuck-=score;addLuckEvent(luck[targetSide],'flinch-against',-score,`${moveName} caused a flinch`);}
            if(score && targetLuck){targetLuck.flinchLuck-=score;addLuckEvent(targetLuck,'flinch-against',-score,`${moveName} caused a flinch`);}
            if(mk && pendingSecondaryChecks[mk]){
              pendingSecondaryChecks[mk]=pendingSecondaryChecks[mk].filter(check => !(check.source===lastMove.source && check.target===slot && check.kind==='flinch'));
              if(!pendingSecondaryChecks[mk].length) delete pendingSecondaryChecks[mk];
            }
          }
          if(reason === 'slp' || reason === 'frz'){
            const mk = monKey(slot);
            const store = reason === 'slp' ? sleeping : frozen;
            const st = mk && store[mk];
            // A single Pokémon gets at most one lost action on a given turn.
            if(st && st.lastCountedTurn !== currentTurn){
              st.turns += 1;
              st.lastCountedTurn = currentTurn;
              const side=sideOf(slot), monLuck=luckPokemon[mk];
              if(reason === 'slp'){
                if(luck[side]) luck[side].sleepTurns += 1;
                if(monLuck) monLuck.sleepTurns += 1;
              } else {
                if(luck[side]) luck[side].freezeTurns += 1;
                if(monLuck) monLuck.freezeTurns += 1;
              }
            }
          }
        }
      } else if(cmd === '-block' || cmd === '-fail' || cmd === '-notarget'){
        if(lastMove&&lastMove.turn===currentTurn)lastMove.failed=true;
        const slotFull = parts[2];
        if(slotFull){
          const slot = slotFull.split(':')[0].trim();
          const mk = monKey(slot);
          delete pendingDelayedHit[slot];
          if(mk && pendingStatusChecks[mk]) delete pendingStatusChecks[mk];
          if(mk && pendingSecondaryChecks[mk]) delete pendingSecondaryChecks[mk];
          if(cmd === '-fail' && slot) protectStreak[slot] = 0;
          if(mk && pendingSecondaryChecks[mk]) delete pendingSecondaryChecks[mk];
          if(mk && pendingSecondaryChecks[mk]) delete pendingSecondaryChecks[mk];
          if(mk && pendingSecondaryChecks[mk]) delete pendingSecondaryChecks[mk];
        }
      } else if(cmd === '-immune'){
        if(lastMove&&lastMove.turn===currentTurn)lastMove.failed=true;
        const slotFull = parts[2];
        if(slotFull){
          const slot = slotFull.split(':')[0].trim();
          const mk = monKey(slot);
          delete pendingDelayedHit[slot];
          if(mk && pendingStatusChecks[mk]) delete pendingStatusChecks[mk];
        }
      } else if(cmd === '-cureteam'){
        const side=String(parts[2]||'').slice(0,2);
        for(const [mk,m] of Object.entries(mons))if(m.side===side)clearMajorStatus(mk);
      } else if(cmd === '-curestatus'){
        const slotFull = parts[2];
        if(!slotFull) continue;
        const slot = slotFull.split(':')[0].trim();
        let mk = monKey(slot);
        // Team-wide cures such as Aromatherapy use `p2: nickname` (no active
        // slot letter). Resolve the bench Pokémon by its persistent nickname.
        if(!mk && /^p[12]$/.test(slot) && slotFull.includes(':')){
          const nickname=slotFull.split(':').slice(1).join(':').trim();
          const prefix=slot+'|nick:'+normName(nickname)+'|species:';
          const ids=[...new Set(Object.entries(persistentMonIds).filter(([key])=>key.startsWith(prefix)).map(([,id])=>id))];
          mk=ids.length===1?ids[0]:null;
        }
        // status is gone — clear credit so it can't be reused if this individual
        // is somehow attributed residual status damage again later
        if(mk){
          const curedStatus = parts[3] ? parts[3].split('|')[0].trim() : currentMajorStatus[mk];
          if(curedStatus === 'slp') finalizeStatusDuration(mk, 'slp');
          if(curedStatus === 'frz') finalizeStatusDuration(mk, 'frz');
          delete currentMajorStatus[mk];
          selfOrbStatusByMon.delete(mk);
          sameSidePoisonByMon.delete(mk);
          delete statusSourceByMon[mk];
          delete poisonSourceByMon[mk];
        }
      } else if(cmd === '-damage'){
        const slotFull = parts[2];
        if(!slotFull) continue;
        const slot = slotFull.split(':')[0].trim();
        if(!slots[slot]) continue;
        const health=readHealth(parts[3]);
        if(!health){warnHP(cmd,slot,parts[3]);continue;}
        const newHp=health.hp;
        if(!pendingDelayedHit[slot]&&newHp<slots[slot].hp)bindOmittedChargeTarget(slot,parts.slice(4).join('|'));
        if(slots[slot].hpUnknown){slots[slot].hp=newHp;slots[slot].hpMax=health.max??slots[slot].hpMax;slots[slot].hpUnknown=false;orbObserve(slot,health);delete lastAttacker[slot];if(newHp===0&&lifeOrbTag(parts.slice(4).join('|')))lastAttacker[slot]={stats:null,cause:'item: Life Orb',turn:currentTurn,lethal:true,lifeOrb:true,orbHpBefore:null,orbRecoilPct:null,orbRecoilEstimated:true};continue;}
        const oldHp = slots[slot].hp;
        const dmg = Math.max(0, oldHp - newHp);
        const om=lastMove?.source?matchingOpportunity(lastMove.source,slot):null;
        if(om&&!om.invalid&&om.outcome!=='miss'&&dmg>0&&!parts.slice(4).some(x=>/^\[from\]/i.test(x))&&!pendingDelayedHit[slot]&&!lastMove.failed){
          if(om.outcome==='unresolved'){om.outcome='hit';om.reason='direct HP loss';}
          const reference=rngReference(om.move);
          if(!reference?.fixedDamage&&reference?.category!=='Status')recordOpportunity('critical',om.actor,om.target,om.guaranteed||reference?.willCrit&&om.crit?'deterministic-crit':om.crit?'crit':'no-crit-observed',om.move,null,'unknown','direct HP-loss event; eligibility and effective chance not established',om.context);
          om.hitCount++;om.crit=false;om.guaranteed=false;
        }
        attribution.observedDamage+=dmg;
        slots[slot].hp = newHp;
        const targetStats = ensureMon(slot);
        if(targetStats) targetStats.damageTaken += dmg;
        if(dmg>0){
          if(!misc.maxSingleDamage || dmg>Number(misc.maxSingleDamage.damage||0)) misc.maxSingleDamage={damage:dmg,pokemon:targetStats?.species||slots[slot]?.species||'?',turn:currentTurn,move:lastMove?.move||null,replayId};
          const tm=miscPokemon(targetStats); if(tm){ tm.damageTaken=(Number(tm.damageTaken)||0)+dmg; }
        }
        // A secondary/status effect can only fail to proc on a move that actually
        // connected. Never award "avoided effect" points for an attack that missed.
        if(dmg > 0 && lastMove && lastMove.target === slot && sideOf(lastMove.source) !== sideOf(slot)){
          const hitKey = monKey(slot);
          for(const check of (pendingStatusChecks[hitKey] || [])){
            if(check.source === lastMove.source && check.target === slot) check.eligible = true;
          }
          for(const check of (pendingSecondaryChecks[hitKey] || [])){
            if(check.source === lastMove.source && check.target === slot) check.eligible = true;
          }
        }
        if(lastMove && lastMove.target === slot && sideOf(lastMove.source) !== sideOf(slot)){
          if(dmg>0 && lastMove.turn===currentTurn && !lastMove.failed && !parts.slice(4).join('|').includes('[from]') && !lastMove.hitCounted && isLowAccuracyMove(lastMove.move)){
            const attackerSide = sideOf(lastMove.source);
            const hitScore = lowAccuracyHitLuck(getMoveAccuracy(lastMove.move));
            if(luck[attackerSide]){
              luck[attackerSide].lowAccuracyHits += 1;
              luck[attackerSide].lowAccuracyHitLuck += hitScore;
              addLuckEvent(luck[attackerSide], 'low-accuracy-hit', hitScore, `${lastMove.move} hit (base accuracy ${getMoveAccuracy(lastMove.move)}%; battle modifiers may apply)`);
            }
            const monLuck = pokemonLuckForSlot(lastMove.source);
            if(monLuck){
              monLuck.lowAccuracyHits += 1;
              monLuck.lowAccuracyHitLuck += hitScore;
              addLuckEvent(monLuck, 'low-accuracy-hit', hitScore, `${lastMove.move} hit (base accuracy ${getMoveAccuracy(lastMove.move)}%; battle modifiers may apply)`);
            }
            opposingLuck(lastMove.source,slot,'lowAccuracyHitLuck','low-accuracy-hit-against',hitScore,`${lastMove.move} hit this Pokémon (base accuracy ${getMoveAccuracy(lastMove.move)}%; modifiers may apply)`);
            lastMove.hitCounted = true;
          }
        }
        if(dmg <= 0){orbObserve(slot,health);continue;}

        const tags = parts.slice(4).join('|');
        // Actual self expenditure is often untagged in Showdown. Require the
        // same physical user and a current move, not a prior occupant of a slot.
        const effectKey=moveKey(bareEffect(flowEffect(tags)));
        leechRecovery=null;
        if(effectKey==='leechseed'){const recipient=ofSlotFromTag(tags);if(recipient&&slots[recipient]&&sideOf(recipient)!==sideOf(slot))leechRecovery={slot:recipient,turn:currentTurn};}
        const currentCost=lastMove?.turn===currentTurn&&lastMove.source===slot&&lastMove.sourceStats===targetStats&&!lastMove.failed&&costMoves.has(moveKey(lastMove.move))&&(moveKey(lastMove.move)!=='curse'||lastMove.targets.includes(slot)||lastMove.targets.some(t=>sideOf(t)!==sideOf(slot)));
        const selfCost=(costMoves.has(effectKey)&&effectKey!=='curse')||(effectKey==='curse'&&currentCost)||(!tags&&currentCost);
        const disguiseLoss=effectKey==='disguise'||(!tags&&disguisePending.get(slot)===targetStats?.id&&Math.abs(dmg-(slots[slot].hpMax||100)/8)<=1);
        if(selfCost||disguiseLoss){
          const cause=disguiseLoss?'Disguise':effectKey?bareEffect(flowEffect(tags)):lastMove.move;
          disguisePending.delete(slot);orbObserve(slot,health);
          attribution.unattributedDamage+=dmg;
          auditDamage(slot,null,targetStats,dmg,disguiseLoss?'disguise-loss':'self-expenditure',cause,tags,oldHp,newHp,targetStats);
          lastAttacker[slot]={stats:null,cause,turn:currentTurn,lethal:newHp===0};
          continue;
        }
        // LAB-0009: Item damage can reveal the ATTACKER'S target's item, not
        // the item of the Pokemon losing HP. For example Rocky Helmet damage
        // on Dracovish has '[of] p1a: Amoonguss'. The actual holder is the
        // '[of]' source; attributing the item to Dracovish is incorrect.
        // When Showdown omits '[of]' (e.g. Life Orb recoil), the Pokemon
        // taking this item-induced damage is the holder.
        const itemDamageMatch = tags.match(/\[from\]\s*item:\s*([^|\]]+)/i);
        if(itemDamageMatch){
          const explicitOwner = tags.match(/\[of\]\s*(p[1-4][a-f])\s*:/i);
          const holderSlot = explicitOwner ? explicitOwner[1] : slot;
          if(slots[holderSlot]){
            inferItemFromTags(ensureMon(holderSlot), '[from] item: '+itemDamageMatch[1], 'Item named in Showdown damage event');
          }
        }
        if(tags && /confusion/i.test(tags) && pendingConfusionSource[monKey(slot)]){
          const targetSide=sideOf(slot); const sourceStats=pendingConfusionSource[monKey(slot)];
          const score=rarityLuck(0.3333333333);
          luck[targetSide].confusionSelfHits += 1; luck[targetSide].confusionLuck -= score; addLuckEvent(luck[targetSide],'confusion-self-hit',-score,'hit itself in confusion (33.3% chance)');
          const ml=pokemonLuckForSlot(slot); if(ml){ml.confusionSelfHits+=1;ml.confusionLuck-=score;addLuckEvent(ml,'confusion-self-hit',-score,'hit itself in confusion (33.3% chance)');}
          if(sourceStats && sourceStats.side !== targetSide){ luck[sourceStats.side].confusionLuck += score; addLuckEvent(luck[sourceStats.side],'confusion-caused',score,'opponent hit itself in confusion (33.3% chance)'); }
          delete pendingConfusionSource[monKey(slot)];
        }
        if(lifeOrbTag(tags)){
          const ledger=orbLedger(monKey(slot)),before=ledger?.hp??null,max=health.max??ledger?.max??slots[slot].hpMax;
          // Faint lines clip damage at zero. Use nominal recoil, not clipped loss.
          const estimated=!Number.isFinite(max)||max===100||max===48;
          const recoil=Number.isFinite(max)&&max>0?(estimated?10:100*Math.max(1,Math.floor(max/10))/max):null;
          orbObserve(slot,health);
          attribution.unattributedDamage+=dmg;
          auditDamage(slot,null,targetStats,dmg,'uncredited','item: Life Orb',tags,oldHp,newHp);
          lastAttacker[slot]={stats:null,cause:'item: Life Orb',turn:currentTurn,lethal:newHp===0,lifeOrb:true,orbHpBefore:before,orbRecoilPct:recoil,orbRecoilEstimated:estimated};
          continue;
        }
        let attackerStats = null;
        let cause = null;
        const poisonTick=/(?:^|\|)\[from\]\s*(?:psn|tox)(?:\||$)/i.test(tags);
        // A poison tick never inherits the current active foe or a stale move.
        // Unknown or self-inflicted poison remains unattributed.
        if(poisonTick){
          const origin=poisonSourceByMon[monKey(slot)];
          if(origin){attackerStats=origin.stats;cause=origin.cause;}
        }

        // 1) explicit [of] source. Showdown attaches [of] to many damage lines,
        // including ordinary moves as well as indirect effects. Resolve it first so
        // direct move damage is never lost just because the line contains metadata.
        if(!poisonTick&&tags.includes('[of]')){
          const ofSlot = ofSlotFromTag(tags);
          if(ofSlot && slots[ofSlot]){
            attackerStats = ensureMon(ofSlot);
            const effectM = tags.match(/\[from\]\s*([^\|\[]+)/);
            cause = effectM ? effectM[1].trim() : 'contact/held-item effect';
          }
        }
        // 2) entry hazard chip (Stealth Rock / Spikes) -> credit whoever set it
        if(!poisonTick && !attackerStats){
          const hazardHit = HAZARD_MOVES.find(h => tags.includes(h));
          if(hazardHit && hazardSetter[sideOf(slot)] && hazardSetter[sideOf(slot)][hazardHit]){
            attackerStats = hazardSetter[sideOf(slot)][hazardHit];
            cause = hazardHit;
          }
        }
        // 3) residual status damage (burn/poison/toxic) -> credit whoever inflicted the status.
        // Looked up by the mon's own identity (monKey), not the slot, since poison/burn
        // persist through a switch and must keep crediting the original inflictor even
        // after this individual left and came back to the same or a different slot.
        // This is also what gives a Toxic Spikes setter the kill when poison damage
        // is the final damage instance before fainting.
        if(!poisonTick && !attackerStats){
          const statusHit = STATUS_TAGS.find(s => tags.split('|').some(t=>t.trim()==='[from] '+s));
          const mk = monKey(slot);
          if(statusHit && mk && statusSourceByMon[mk]){
            attackerStats = statusSourceByMon[mk];
            const sourceWasToxicSpikes = (
              toxicSpikesSetter[sideOf(slot)] &&
              toxicSpikesSetter[sideOf(slot)] === attackerStats
            );
            cause = sourceWasToxicSpikes
              ? 'Toxic Spikes'
              : 'residual ' + statusHit;
          }
        }
        // 3b) delayed hits (Future Sight / Doom Desire).
        // Showdown puts the move name on a preceding -end event, NOT on the
        // subsequent -damage line, so use the pending source captured there.
        if(!poisonTick && !attackerStats && tags==='' && pendingDelayedHit[slot]?.turn===currentTurn){
          attackerStats = pendingDelayedHit[slot].stats;
          cause = pendingDelayedHit[slot].cause;
          delete pendingDelayedHit[slot];
        }

        // 3c) lingering move effects (Curse, Salt Cure, trapping damage, Nightmare, etc.)
        // Showdown identifies these on the damage line but does not always include [of].
        if(!poisonTick && !attackerStats){
          const mk = monKey(slot);
          const residualHit = RESIDUAL_MOVES.find(m => tags.includes('[from] ' + m)||tags.includes('[from] move: ' + m));
          if(residualHit && mk && residualSourceByMon[mk]?.cause === residualHit){
            attackerStats = residualSourceByMon[mk].stats;
            cause = residualHit;
          }
        }
        // 3d) weather chip. If Showdown supplied the weather's originating setter,
        // credit the setter instead of leaving the KO unattributed.
        if(!poisonTick && !attackerStats){
          const weatherHit = WEATHER_NAMES.find(w => tags.includes('[from] ' + w));
          if(weatherHit && weatherSetter[weatherHit]){
            attackerStats = weatherSetter[weatherHit];
            cause = weatherHit;
          }
        }

        // 4) fallback: direct hit from the most recent move, if it targeted this slot.
        //    Showdown only omits [from]/[of] entirely on a -damage line for a genuine
        //    direct move hit — weather chip, confusion self-hits, recoil, etc. always
        //    carry a tag (just not one of the specific ones matched above). So this
        //    fallback must only fire on a completely untagged line, or it ends up
        //    crediting stale "last real attacker" info to indirect damage it never dealt.
        if(!poisonTick && !attackerStats && tags === '' && lastMove && !lastMove.failed && lastMove.source && lastMove.turn === currentTurn && lastMove.targets.includes(slot) && sideOf(lastMove.source) !== sideOf(slot)){
          attackerStats = lastMove.sourceStats || null;
          cause = lastMove.move || 'direct hit';
        }

        if(attackerStats && attackerStats.side !== slots[slot].side){
          const damageClass = poisonTick?'indirect':DELAYED_MOVES.includes(cause)?'direct':classifyDamageCause(cause, tags, lastMove?.move);
          if(damageClass === 'self'){
            orbObserve(slot,health);
            attribution.unattributedDamage+=dmg;
            auditDamage(slot,null,targetStats,dmg,'uncredited','Self-inflicted',tags,oldHp,newHp);
            lastAttacker[slot] = {stats:null, cause:'Self-inflicted', turn:currentTurn,lethal:newHp===0};
            continue;
          }
          attackerStats.damageDealt += dmg;
          const ap=miscPokemon(attackerStats); if(ap){ ap.damageDealt=(Number(ap.damageDealt)||0)+dmg; ap.largestHit=Math.max(Number(ap.largestHit)||0,dmg); }
          if(damageClass === 'indirect'){attackerStats.indirectDamage += dmg;attribution.creditedIndirect+=dmg;}
          else {attackerStats.directDamage += dmg;attribution.creditedDirect+=dmg;}
          // Record exact observed move damage only when the source and move can be
          // established from the battle log. Side-effects and weather/status
          // never become a direct move hit. Unknown attribution stays unknown.
          if(damageClass === 'direct'){
            const explicitMove = /^move:\s*(.+)$/i.exec(String(cause||''))?.[1]?.trim() ||
              /\[from\]\s*move:\s*([^|\]]+)/i.exec(tags)?.[1]?.trim() || '';
            const sameMove = lastMove && lastMove.source &&
              attackerStats === ensureMon(lastMove.source) && lastMove.turn === currentTurn &&
              sideOf(lastMove.source) !== sideOf(slot) &&
              lastMove.targets.includes(slot);
            // Explicit delayed attacks are allowed even though their original
            // move command happened on an earlier turn. Never use a stale
            // lastMove for ordinary residual or item effects.
            const delayed = DELAYED_MOVES.find(name=>moveKey(name)===moveKey(cause));
            const moveName=explicitMove || (delayed|| (sameMove && tags==='' ? lastMove.move : ''));
            // A [from] move event is often lingering chip (Leech Seed,
            // trapping, etc.). Only the recognised delayed strike is an
            // independently verifiable direct hit. Be conservative here.
            const taggedMove=/\[from\]\s*move:/i.test(tags);
            if(moveName && (!taggedMove || DELAYED_MOVES.some(name=>moveKey(name)===moveKey(moveName))) &&
               (!taggedMove||!RESIDUAL_MOVES.some(name=>moveKey(name)===moveKey(moveName))) &&
               (!tags.includes('[of]') || (taggedMove && DELAYED_MOVES.some(name=>moveKey(name)===moveKey(moveName))))){
              const maxHp=Number(parseMaxHP(parts[3])||slots[slot].hpMax||0);
              const percent=maxHp>0?Math.min(100,100*dmg/maxHp):null;
              const bucket=attackerStats.moveDamage[moveName] ||= {
                uses:0,hits:0,damage:0,percentSum:0,percentHits:0,percentSamples:[],
                maxPercent:null,critHits:0,targets:{},conditionsUnknown:true
              };
              bucket.hits++;bucket.damage+=dmg;
              if(percent!==null){
                bucket.percentSum+=percent;bucket.percentHits++;
                // Keep a bounded deterministic sample for replay-level median;
                // full raw logs remain the authoritative source.
                if(bucket.percentSamples.length<64)bucket.percentSamples.push(Number(percent.toFixed(2)));
                bucket.maxPercent=Math.max(bucket.maxPercent??0,percent);
              }
              if(lastMove?.critTarget===slot)bucket.critHits++;
              const targetName=canonicalBattleSpecies(targetStats?.species||slots[slot].species||'');
              if(targetName){const t=bucket.targets[targetName] ||= {hits:0,percentSum:0,percentHits:0};
                t.hits++;if(percent!==null){t.percentSum+=percent;t.percentHits++;}}
            }
          }
          orbObserve(slot,health,attackerStats);
          // Track this attacker's cumulative contribution to this specific victim.
          const victimMk = monKey(slot);
          const attackerMk = attackerStats.id || (attackerStats.side + '|' + normName(attackerStats.species));
          if(victimMk && attackerMk){
            if(!damageContributors[victimMk]) damageContributors[victimMk] = {};
            if(!damageContributors[victimMk][attackerMk]) damageContributors[victimMk][attackerMk] = {stats:attackerStats, damage:0, direct:0, indirect:0};
            damageContributors[victimMk][attackerMk].damage += dmg;
            const isIndirect = damageClass === 'indirect';
            damageContributors[victimMk][attackerMk][isIndirect ? 'indirect' : 'direct'] += dmg;
          }
          auditDamage(slot,attackerStats,targetStats,dmg,damageClass,cause,tags,oldHp,newHp);
          lastAttacker[slot] = {stats: attackerStats, cause, turn: currentTurn, damage:dmg, lethal:newHp===0,damageClass};
        } else {
          // This damage instance landed but couldn't be attributed to an opposing
          // mon (environmental chip we couldn't trace, self-inflicted damage, etc.).
          // Clear any earlier attacker on file for this slot — otherwise a mon that
          // survives a real hit and later dies to something untraceable still has
          // the kill wrongly credited to whoever landed that earlier real hit.
          orbObserve(slot,health);
          attribution.unattributedDamage+=dmg;
          auditDamage(slot,null,targetStats,dmg,'uncredited',attackerStats?.side===targetStats?.side&&attackerStats?'Same-side source':poisonTick?'Poison (source unknown)':'No opposing source',tags,oldHp,newHp,attackerStats);
          // A zero-HP token establishes lethality even without opposing credit.
          // Keep same-side setter evidence separate from the competitive killer.
          const flowStats=attackerStats?.side===targetStats?.side?attackerStats:null;
          lastAttacker[slot] = {stats:null,flowStats, cause:poisonTick?'Poison (source unknown)':safeEffect(tags.match(/\[from\]\s*([^|\[]+)/i)?.[1])||'Other', turn:currentTurn,lethal:newHp===0};
        }
      } else if(cmd === '-sethp'){
        // Pain Split and other set-HP effects can update two occupants on one
        // line. Update both baselines; do not manufacture an attacking move hit.
        for(let j=2;j+1<parts.length;j+=2){
          const target=String(parts[j]||'').split(':')[0].trim();
          if(!slots[target])break;
          const health=readHealth(parts[j+1]);if(!health){warnHP(cmd,target,parts[j+1]);continue;}
          const old=slots[target].hp,next=health.hp,m=ensureMon(target);
          if(health.max!==null)slots[target].hpMax=health.max;
          if(!slots[target].hpUnknown&&m&&next>old){m.totalHpAvailable=(Number(m.totalHpAvailable)||100)+next-old;healFlow(target,m,next-old,slots[target].hpMax,'',lastMove?.turn===currentTurn&&lastMove.move==='Pain Split'?'Pain Split':'HP redistribution');}
          if(!slots[target].hpUnknown&&m&&next<old)recordFlow('damage','HP redistribution',lastMove?.turn===currentTurn&&lastMove.move==='Pain Split'?'Pain Split':'HP redistribution',lastMove?.turn===currentTurn?lastMove.sourceStats:null,m,old-next,slots[target].hpMax);
          orbObserve(target,health);
          slots[target].hp=next;slots[target].hpUnknown=false;delete lastAttacker[target];
        }
      } else if(cmd === '-heal'){
        const slotFull = parts[2];
        if(!slotFull) continue;
        const slot = slotFull.split(':')[0].trim();
        if(!slots[slot]){
          // An explicitly logged off-field Regenerator heal can identify the
          // bench recipient. Never infer an ability from a later HP increase.
          // Advance its saved HP baseline so re-entry cannot count it twice.
          const nickname=slotFull.match(/^(p[12]):\s*(.+)$/);
          const tags=parts.slice(4).join('|');
          // Revival Blessing can target a fainted bench identity, not an active slot.
          // Only a recorded faint followed by explicit revival can restore HP.
          if(nickname&&/^move:\s*Revival Blessing$/i.test(flowEffect(tags))){
            const side=nickname[1],target=nicknamesBySide.get(side+'|'+normName(nickname[2]));
            const health=readHealth(parts[3]),active=target&&Object.values(slots).some(s=>s.monId===target.id);
            if(target&&!active&&revivableByMon.has(target.id)&&health&&health.hp>0&&health.max>0){
              const explicit=tags.match(/\[(?:reviver|of)\]\s*(p[12][a-f]):\s*([^|]+)/i);
              let source=null;
              const priorMove=String(lines[lineIndex-1]||'').split('|');
              if(explicit){
                const candidate=slots[explicit[1]]&&!slots[explicit[1]].fainted?ensureMon(explicit[1]):null;
                if(candidate&&candidate.side===side&&candidate===nicknamesBySide.get(side+'|'+normName(explicit[2])))source=candidate;
              }else if(lastMove?.turn===currentTurn&&lastMove.move==='Revival Blessing'&&!lastMove.failed&&lastMove.sourceStats?.side===side&&
                !slots[lastMove.source]?.fainted&&lastMove.sourceStats===ensureMon(lastMove.source)&&priorMove[1]==='move'&&
                priorMove[2]?.split(':')[0].trim()===lastMove.source&&priorMove[3]==='Revival Blessing'){
                source=lastMove.sourceStats;
              }
              if(source===target)source=null;
              recordFlow('healing','Team support','Revival Blessing',source,target,health.hp,health.max);
              target.totalHpAvailable=(Number(target.totalHpAvailable)||100)+health.hp;
              if(source)revivalSourceByMon[target.id]=source;
              lastHealthByMon.set(target.id,{hp:health.hp,max:health.max});
              revivableByMon.delete(target.id);
            }
            continue;
          }
          if(nickname&&/^ability:\s*Regenerator$/i.test(flowEffect(tags))&&!ofSlotFromTag(tags)){
            const target=nicknamesBySide.get(nickname[1]+'|'+normName(nickname[2]));
            const prior=target&&lastHealthByMon.get(target.id),health=readHealth(parts[3]);
            const active=target&&Object.values(slots).some(s=>s.monId===target.id);
            if(!active&&prior&&health&&prior.max===health.max&&health.hp>=prior.hp){
              const gain=health.hp-prior.hp;
              if(gain>0){
                target.totalHpAvailable=(Number(target.totalHpAvailable)||100)+gain;
                recordFlow('healing','Ability','Regenerator',target,target,gain,health.max);
              }
              lastHealthByMon.set(target.id,{hp:health.hp,max:health.max});
            }
          }
          continue;
        }
        const health=readHealth(parts[3]);if(!health){warnHP(cmd,slot,parts[3]);continue;}
        const oldHp = Number(slots[slot].hp)||0;
        const newHp=health.hp;
        orbObserve(slot,health);
        slots[slot].hp = newHp;
        const gain = slots[slot].hpUnknown?0:Math.max(0, newHp - oldHp);
        slots[slot].hpUnknown=false;
        if(gain>0)delete lastAttacker[slot];
        const targetStats = ensureMon(slot);
        if(targetStats && gain > 0) targetStats.totalHpAvailable = (Number(targetStats.totalHpAvailable)||100) + gain;
        const tags = parts.slice(4).join('|');
        if(gain>0)healFlow(slot,targetStats,gain,health.max??slots[slot].hpMax,tags);
        else if(['wish','healingwish','lunardance'].includes(moveKey(bareEffect(flowEffect(tags)))))supportActor(slot,tags,moveKey(bareEffect(flowEffect(tags))));
        leechRecovery=null;
        inferItemFromTags(targetStats, tags, 'Showdown healing source');
        // LAB-0006: A 1/16 HP gain alone DOES NOT prove Leftovers or
        // Black Sludge. It can be recovery from another mechanic, and the old
        // path counted one heal as 'repeated'. Only explicit item evidence is
        // recorded; ambiguous unlabelled recovery remains unknown.
        if(targetStats && tags.includes('Revival Blessing')){
          const sourceTag = tags.match(/\[(?:reviver|of)\]\s*(p[12][a-f])\s*:/i);
          const sourceSlot = sourceTag ? sourceTag[1] : ofSlotFromTag(tags);
          if(sourceSlot && slots[sourceSlot]) revivalSourceByMon[monKey(slot)] = ensureMon(sourceSlot);
        }
        const parsedMaxHp = parseMaxHP(parts[3]);
        if(parsedMaxHp) slots[slot].hpMax = Math.max(slots[slot].hpMax || 0, parsedMaxHp);
      } else if(cmd === '-swapsideconditions'){
        [hazardSetter.p1,hazardSetter.p2]=[hazardSetter.p2,hazardSetter.p1];
        [toxicSpikesSetter.p1,toxicSpikesSetter.p2]=[toxicSpikesSetter.p2,toxicSpikesSetter.p1];
      } else if(cmd === '-sidestart' || cmd === '-sideend'){
        const sideRaw = parts[2] || '';
        const side = sideRaw.split(':')[0].trim();
        const condition = String(parts[3] || '').trim();
        const hazard=HAZARD_MOVES.find(h=>normName(h)===normName(condition.replace(/^move:\s*/i,'')));
        if((side==='p1'||side==='p2')&&hazard){
          if(cmd==='-sideend'){if(hazardSetter[side])delete hazardSetter[side][hazard];}
          else{
            const explicit=ofSlotFromTag(parts.slice(4).join('|'));
            const setter=explicit&&slots[explicit]?ensureMon(explicit):
              lastMove?.turn===currentTurn&&(lastMove.move===hazard||(hazard==='Spikes'&&lastMove.move==='Ceaseless Edge')||(hazard==='Stealth Rock'&&lastMove.move==='Stone Axe'))?lastMove.sourceStats:null;
            hazardSetter[side] ||= {};
            if(setter&&setter.side!==side)hazardSetter[side][hazard]=setter;
            else delete hazardSetter[side][hazard];
            auditOrigin('hazard',side,hazard,setter,explicit);
          }
        }
        if((side==='p1'||side==='p2')&&/^(?:move:\s*)?Toxic Spikes$/i.test(condition)){
          if(cmd==='-sideend')delete toxicSpikesSetter[side];
          else {
            const explicit=ofSlotFromTag(parts.slice(4).join('|'));
            const setter=explicit&&slots[explicit]?ensureMon(explicit):
              lastMove?.turn===currentTurn&&lastMove.move==='Toxic Spikes'?lastMove.sourceStats:
               toxicDebrisOrigin&&toxicDebrisOrigin.side!==side?toxicDebrisOrigin:null;
            if(setter&&setter.side!==side)toxicSpikesSetter[side]=setter;
            else delete toxicSpikesSetter[side];
            auditOrigin('hazard',side,'Toxic Spikes',setter,explicit);
          }
        }
        if((side === 'p1' || side === 'p2') && SCREEN_CONDITIONS.has(condition)){
          if(cmd === '-sidestart'){
            // The creating move immediately precedes the sidestart event in
            // Showdown's protocol. Only use it when it is the matching screen
            // move and it was performed by the same side.
            const source = lastMove && SCREEN_CONDITIONS.has(lastMove.move) && sideOf(lastMove.source) === side
              ? lastMove.source : null;
            startScreen(side, condition, source);
          } else {
            finishScreen(side, condition, currentTurn, 'sideend');
          }
        }
      } else if(cmd === 'faint'){
        const slotFull = parts[2];
        if(!slotFull) continue;
        const slot = slotFull.split(':')[0].trim();
        if(!slots[slot]) continue;
        // A duplicate faint protocol line for the same active occupant must
        // never award another death/kill. A genuine Revival Blessing followed
        // by another switch is a new occupancy and may legitimately die again.
        if(slots[slot].fainted){
          parseWarnings.push({turn:currentTurn,code:'duplicate-faint',detail:'Repeated faint event ignored for the same active Pokémon.'});
          continue;
        }
        slots[slot].fainted=true;
        const victimMk = monKey(slot);
        const deadStats = ensureMon(slot);
        const support=moveKey(lastMove?.move);
        if(lastMove?.turn===currentTurn&&lastMove.source===slot&&lastMove.sourceStats===deadStats&&!lastMove.failed&&['healingwish','lunardance'].includes(support))sacrificeBySlot.set(slot,{kind:support,stats:deadStats});
        substituteActive.delete(slot);disguisePending.delete(slot);
        const previous=lastAttacker[slot];
        const sacrifice=lastMove?.turn===currentTurn&&lastMove.source===slot&&lastMove.sourceStats===deadStats&&!lastMove.failed&&['explosion','selfdestruct','mistyexplosion','mindblown','steelbeam','chloroblast','healingwish','lunardance','memento','finalgambit'].includes(support);
        // Preserve genuinely lethal opposing damage (e.g. contact damage).
        // A nonlethal earlier hit must not describe a subsequent self-sacrifice.
        const killerInfo=sacrifice&&!(previous?.lethal&&(previous?.stats||previous?.flowStats))&&!previous?.lifeOrb?{stats:null,cause:lastMove.move,turn:currentTurn,lethal:true}:previous;
        const killerStats = killerInfo?.lethal===true && killerInfo.turn===currentTurn ? killerInfo.stats : null;
        const credited = !!(killerStats && killerStats.side !== slots[slot].side);
        if(credited)recentFaint[slot]={victim:deadStats,lethal:killerInfo};else delete recentFaint[slot];
        if(!credited)attribution.unattributedFaints++;
        if(audit){audit.faintTraceCount++;if(audit.faintTrace.length<300){const trace={turn:currentTurn,target:deadStats?.species||null,targetSide:deadStats?.side||null,slot,hp:slots[slot].hp,hpUnknown:!!slots[slot].hpUnknown,credited,lastDamageSource:(killerInfo?.stats||killerInfo?.flowStats)?.species||null,lastDamageSourceSide:(killerInfo?.stats||killerInfo?.flowStats)?.side||null,lastDamageCause:safeEffect(killerInfo?.cause),lastDamageTurn:killerInfo?.turn??null,lastDamageLethal:killerInfo?.lethal===true,lastMove:safeEffect(lastMove?.move),lastMoveTurn:lastMove?.turn??null,lastMoveSource:lastMove?.sourceStats?.species||null,lastMoveTargets:lastMove?.targets||[]};audit.faintTrace.push(trace);deferIdentityLabel(trace,'target',deadStats);deferIdentityLabel(trace,'lastDamageSource',killerInfo?.stats||killerInfo?.flowStats);deferIdentityLabel(trace,'lastMoveSource',lastMove?.sourceStats);}}
        const victimSide=String(slots[slot].side||'');
        finishActive(victimMk,currentTurn);
        if(deadStats){
          const deadKey = monKey(slot);
          if(deadKey){
            if(sleeping[deadKey]) finalizeStatusDuration(deadKey, 'slp');
            if(frozen[deadKey]) finalizeStatusDuration(deadKey, 'frz');
            delete currentMajorStatus[deadKey];
            selfOrbStatusByMon.delete(deadKey);
            sameSidePoisonByMon.delete(deadKey);
            delete statusSourceByMon[deadKey];
            delete residualSourceByMon[deadKey];delete perishSource[deadKey];
            delete poisonSourceByMon[deadKey];
            delete sleeping[deadKey];
            delete frozen[deadKey];
            delete pendingStatusChecks[deadKey];
          }
          revivableByMon.add(deadStats.id);
          deadStats.deaths += 1;
          const deathEvent={
            replayId, turn: currentTurn,
            killer: credited ? killerStats.species : null,
            cause: credited ? killerInfo.cause : (killerInfo?.stats?'Unattributed faint':killerInfo?.cause || 'Other'),
            damage:credited?killerInfo.damage:null
          };
          deadStats.deathLog.push(deathEvent);
          if(credited) deferIdentityLabel(deathEvent,'killer',killerStats);
        }
        if(credited){
          killerStats.kills += 1;
          const killEvent={
            replayId, turn: currentTurn,
            victim: deadStats ? deadStats.species : slots[slot].species,
            cause: killerInfo.cause, damage:killerInfo.damage
          };
          killerStats.killLog.push(killEvent);
          deferIdentityLabel(killEvent,'victim',deadStats);
        }
        if(credited){
          const killerMk = killerStats.id || null;
          const streakKey = killerMk || (String(killerStats.side||'')+'|'+normName(canonicalBattleSpecies(killerStats.species||'')));
          killStreaks[streakKey] = Number(killStreaks[streakKey]||0) + 1;
          const streakCount = killStreaks[streakKey];
          if(!misc.maxKillStreak || streakCount > Number(misc.maxKillStreak.count||0)){
            misc.maxKillStreak = {pokemon:canonicalBattleSpecies(killerStats.species),side:killerStats.side,count:streakCount,replayId,turn:currentTurn};
            deferIdentityLabel(misc.maxKillStreak,'pokemon',killerStats);
          }
        }
        misc.battleFalls[victimSide]=(Number(misc.battleFalls[victimSide])||0)+1;
        if(credited) misc.battleDowns[String(killerStats.side||'')]=(Number(misc.battleDowns[String(killerStats.side||'')])||0)+1;
        const deadMp=miscPokemon(deadStats); if(deadMp) deadMp.fallen=(Number(deadMp.fallen)||0)+1;
        const deadStreakKey = victimMk || (String(deadStats?.side||victimSide)+'|'+normName(canonicalBattleSpecies(deadStats?.species||slots[slot].species||'')));
        delete killStreaks[deadStreakKey];
        if(credited){ const kp=miscPokemon(killerStats); if(kp) kp.downs=(Number(kp.downs)||0)+1; }
        if(!misc.firstFallen){
          misc.firstFallen={pokemon:deadStats?.species||slots[slot].species,side:victimSide,turn:currentTurn,replayId};
          deferIdentityLabel(misc.firstFallen,'pokemon',deadStats);
        }
        if(credited && !misc.firstBlood){
          misc.firstBlood={pokemon:killerStats.species,side:killerStats.side,turn:currentTurn,replayId,victim:deadStats?.species||slots[slot].species};
          deferIdentityLabel(misc.firstBlood,'pokemon',killerStats);
          deferIdentityLabel(misc.firstBlood,'victim',deadStats);
        }
        misc.lastFallen={pokemon:deadStats?.species||slots[slot].species,side:victimSide,turn:currentTurn,replayId};
        deferIdentityLabel(misc.lastFallen,'pokemon',deadStats);
        if(credited){
          misc.lastDowned={pokemon:killerStats.species,side:killerStats.side,turn:currentTurn,replayId,victim:deadStats?.species||slots[slot].species};
          deferIdentityLabel(misc.lastDowned,'pokemon',killerStats);
          deferIdentityLabel(misc.lastDowned,'victim',deadStats);
        }
        const priorTeamFall = lastFallenBySide[victimSide];
        const enteredAfterTeammateFall = priorTeamFall && lifespanStart[victimMk] != null && Number(lifespanStart[victimMk]) > Number(priorTeamFall.turn);
        const activeTurnsBeforeFaint = deadMp ? Number(deadMp.maxActiveTurns||0) : 0;
        if(!credited && enteredAfterTeammateFall && currentTurn-Number(priorTeamFall.turn)<=2 && activeTurnsBeforeFaint>0 && activeTurnsBeforeFaint<=2){
          misc.sacrifices.push({pokemon:canonicalBattleSpecies(deadStats?.species||slots[slot].species),side:victimSide,turn:currentTurn,replayId,reason:'entered after a teammate fainted and was KOed within two active turns without scoring a KO'});
        }
        if(credited && lastFallenBySide[killerStats.side] && currentTurn-lastFallenBySide[killerStats.side].turn<=2){
          // A faint can be surfaced more than once by replay parsing (for example
          // when a multi-target event resolves in separate log lines). Count one
          // revenge KO per actual killer/victim/turn event.
          const revengePokemon = canonicalBattleSpecies(killerStats.species);
          const revengeVictim = canonicalBattleSpecies(deadStats?.species||slots[slot].species);
          const revengeKey = `${replayId}|${currentTurn}|${killerStats.side}|${normName(revengePokemon)}|${normName(revengeVictim)}`;
          if(!misc.revengeKOs.some(x=>x._key===revengeKey)){
            const revengeRecord={pokemon:revengePokemon,side:killerStats.side,turn:currentTurn,replayId,victim:revengeVictim,_key:revengeKey};
            misc.revengeKOs.push(revengeRecord);
            deferIdentityLabel(revengeRecord,'pokemon',killerStats);
            deferIdentityLabel(revengeRecord,'victim',deadStats);
          }
        }
        lastFallenBySide[victimSide]={turn:currentTurn,pokemon:deadStats?.species||slots[slot].species};
        if(lastDownEvent && deadStats && lastDownEvent.killerId === deadStats.id && currentTurn-lastDownEvent.turn<=2){
          const trade={pokemon:deadStats.species,side:deadStats.side,turn:currentTurn,replayId,downsTradedFor:lastDownEvent.victim};
          misc.trades.push(trade);
          deferIdentityLabel(trade,'pokemon',deadStats);
          deferIdentityLabel(trade,'downsTradedFor',lastDownEvent.victimStats);
        }
        if(credited) lastDownEvent={killerId:killerStats.id,turn:currentTurn,victim:deadStats?.species||slots[slot].species,victimStats:deadStats};
        // Assist credit: scaled damage threshold with a 25% floor, plus explicit
        // strategic contribution events (item removal and Healing Wish/Revival Blessing).
        const victimInitialHp = deadStats && Number(deadStats.initialHp) > 0 ? Number(deadStats.initialHp) : 100;
        const victimTotalHp = deadStats && Number(deadStats.totalHpAvailable) > 0 ? Number(deadStats.totalHpAvailable) : victimInitialHp;
        const assistThresholdPct = Math.max(25, 50 * (victimInitialHp / victimTotalHp));
        const contributions = victimMk ? damageContributors[victimMk] : null;
        const candidates = new Map();
        const assistKey = stats => `${String(stats?.side||'')}|${normName(canonicalBattleSpecies(stats?.species||''))}`;
        const orbSelfKO=killerInfo?.lifeOrb===true&&killerInfo.lethal===true&&killerInfo.turn===currentTurn;
        if(orbSelfKO)orbCandidates(victimMk,deadStats,killerInfo,candidates);
        if(!orbSelfKO&&contributions){
          for(const attackerMk of Object.keys(contributions)){
            const contribution = contributions[attackerMk];
            const assistStats = contribution && contribution.stats;
            if(!assistStats || assistStats.side === slots[slot].side || (killerStats && assistStats === killerStats)) continue;
            const percentOfPool = (Number(contribution.damage)||0) / victimTotalHp * 100;
            if(percentOfPool + 1e-9 >= assistThresholdPct){
              const key = assistKey(assistStats) || assistStats.id;
              const existing = candidates.get(key);
              if(existing){
                existing.damage += Number(contribution.damage)||0;
                existing.percent = victimTotalHp > 0 ? (existing.damage / victimTotalHp * 100) : 0;
              } else {
                candidates.set(key, {stats:assistStats, reason:'damage', damage:Number(contribution.damage)||0, percent:percentOfPool});
              }
            }
          }
        }
        const itemSources = victimMk ? itemAssistContributors[victimMk] : null;
        if(!orbSelfKO&&itemSources) for(const itemEntry of Object.values(itemSources)){
          const source = itemEntry?.stats || null;
          const sourceSide = String(itemEntry?.side || source?.side || '');
          const sourceSpecies = canonicalBattleSpecies(itemEntry?.species || source?.species || '');
          if(!source || sourceSide === String(slots[slot].side||'') || (killerStats && source === killerStats)) continue;

          // IMPORTANT: item removal does NOT own a damage value.  The damage is
          // rebuilt from the canonical damage ledger for this victim by matching
          // side + canonical species and SUMMING every matching stint.  This is
          // deliberately independent of the transient mon/stint ID used by the
          // -enditem line, so a switch/form change can never turn real damage into 0.
          let damage = 0;
          const current = damageContributors?.[victimMk] || {};
          for(const contribution of Object.values(current)){
            const c = contribution?.stats;
            if(!c) continue;
            if(String(c.side||'') !== sourceSide) continue;
            if(normName(canonicalBattleSpecies(c.species||'')) !== normName(sourceSpecies)) continue;
            damage += Number(contribution.damage)||0;
          }
          const percent = victimTotalHp > 0 ? (damage / victimTotalHp * 100) : 0;
          const reason = percent > 50 ? 'item removal + damage' : 'item removal';
          // Preserve the actual contributor stats object while using the same
          // stable identity key as ordinary damage assists. If this Pokémon
          // already qualified for a damage assist, merge the item-removal event
          // into that one record instead of creating a duplicate assist.
          const candidateKey = `${sourceSide}|${normName(sourceSpecies)}`;
          const existing = candidates.get(candidateKey);
          if(existing){
            existing.stats = source;
            existing.damage = damage;
            existing.percent = percent;
            existing.reason = reason;
          } else {
            candidates.set(candidateKey, {stats:source, reason, damage, percent});
          }
        }
        // Support assists belong to the ally who enabled the credited killer,
        // not to an opposing healer of the victim. Merge with existing credit.
        for(const [source,reason] of [[killerStats&&healingWishSourceByMon[killerStats.id],'Healing Wish'],[killerStats&&revivalSourceByMon[killerStats.id],'Revival Blessing']]){
          if(!source||source===killerStats||source.side!==killerStats?.side)continue;
          const k=assistKey(source),existing=candidates.get(k);
          if(existing){if(!existing.reason.includes(reason))existing.reason+=' + '+reason;}
          else candidates.set(k,{stats:source,reason,damage:0,percent:0});
        }
        for(const entry of candidates.values()){
          const assistStats = entry.stats;
          assistStats.assists = (Number(assistStats.assists)||0) + 1;
          if(!Array.isArray(assistStats.assistLog)) assistStats.assistLog = [];
          const assistEvent={
            replayId, turn: currentTurn, victim: deadStats ? deadStats.species : slots[slot].species,
            damage: Number(entry.damage)||0, percent: Number(entry.percent)||0, killer: killerStats ? killerStats.species : null, cause: entry.reason,...(entry.orbDetail?{lifeOrb:entry.orbDetail}:{})
          };
          assistStats.assistLog.push(assistEvent);
          deferIdentityLabel(assistEvent,'victim',deadStats);
          if(credited) deferIdentityLabel(assistEvent,'killer',killerStats);
        }
        const orbLife=orbLedgers.get(victimMk);if(orbLife){orbLife.hp=null;for(const c of orbLife.sources.values())c.remaining=0;}
        if(victimMk){delete damageContributors[victimMk];delete itemAssistContributors[victimMk];delete healingWishSourceByMon[victimMk];delete revivalSourceByMon[victimMk];}
        delete lastAttacker[slot];
        delete pendingDelayedHit[slot];
      }
    }

    // If the battle ended while a Pokémon was still asleep/frozen, finalize the
    // duration so the stored luck summary still records how many turns the status lasted.
    for(const mk of Object.keys(sleeping)) finalizeStatusDuration(mk, 'slp');
    for(const mk of Object.keys(frozen)) finalizeStatusDuration(mk, 'frz');
    finalizePendingStatusChecks();

    // CP4.159: settle the credited form only after reading the entire replay.
    // Preview-only base form must not become an additional appearance.
    // A permanent form belongs to one PHYSICAL Pokémon. Do not use a single
    // side/base replacement map for every mon: that corrupts teams containing
    // two forms of the same family (including Z Mega versus regular Mega).
    const permanentFormByPhysical=new Map();
    const formsBySideBase=new Map();
    for(const stint of Object.values(mons)){
      const finalForm=stint.megaSpecies || (permanentFormBase(stint.species) ? stint.species : '');
      const base=permanentFormBase(finalForm);
      if(!base) continue;
      const credited=canonicalBattleSpecies(finalForm);
      permanentFormByPhysical.set(stint.id,credited);
      const family=stint.side+'|'+base;
      if(!formsBySideBase.has(family)) formsBySideBase.set(family,new Set());
      formsBySideBase.get(family).add(credited);
    }
    function creditedBattleSpecies(side,raw,physicalId){
      if(physicalId && permanentFormByPhysical.has(physicalId)) return permanentFormByPhysical.get(physicalId);
      const species=canonicalBattleSpecies(raw),base=permanentFormBase(species);
      const family=side+'|'+(base||normName(species));
      const forms=formsBySideBase.get(family);
      return forms?.size===1 ? [...forms][0] : species;
    }
    for(const side of ['p1','p2']){
      teamRoster[side]=[...new Map(teamRoster[side].flatMap(raw=>{
        const species=canonicalBattleSpecies(raw),base=permanentFormBase(species);
        const forms=formsBySideBase.get(side+'|'+(base||normName(species)));
        // When multiple evolved forms are known for the same preview species,
        // no extra base Pokémon should be invented. The actual forms are
        // credited from the physical stints below.
        if(!base && forms?.size>1) return [];
        const credited=creditedBattleSpecies(side,raw);
        return [[normName(credited),credited]];
      })).values()];
    }
    for(const stint of Object.values(mons)) stint.species=creditedBattleSpecies(stint.side,stint.megaSpecies||stint.species,stint.id);
    for(const [key,entry] of Object.entries(luckPokemon)) if(entry?.species) entry.species=creditedBattleSpecies(key.split('|')[0],entry.species,key);

    // Finalize active-time records and battle-level Misc records.
    for(const [slot,entry] of Object.entries(slots)){ const mk=monKey(slot); if(mk) finishActive(mk,currentTurn); }
    // Count the final turn using the post-faint board state. A comeback is based
    // on being behind in actual remaining Pokémon, not on KO credit.
    accountComebackDeficitThrough(currentTurn + 1);
    misc.longestBattle=Math.max(0,currentTurn);
    // An Illusion reveal can happen well after a Pokémon attacked, fainted,
    // or earned a battle award. Resolve all saved labels from the physical
    // Pokémon's final identity before exposing the records to the site.
    for(const link of identityLabels){
      if(link.physicalStats && link.record){
        link.record[link.field] = canonicalBattleSpecies(link.physicalStats.species);
      }
    }

    // Aggregate per-identity miscellaneous ledgers only AFTER every Illusion
    // reveal/form change has been processed. A disguised Zoroark can no longer
    // leak its earlier move/switch/status counts into the disguise's species.
    const finalMiscPokemon={};
    for(const [physicalId, record] of Object.entries(misc.pokemon)){
      const identity=mons[physicalId];
      const species=canonicalBattleSpecies(identity?.species||record.species||'');
      const side=String(identity?.side||record.side||'');
      if(!species||!side)continue;
      const key=side+'|'+normName(species);
      if(!finalMiscPokemon[key]) finalMiscPokemon[key]={...record,side,species,moves:{...(record.moves||{})}};
      else {
        const target=finalMiscPokemon[key];
        for(const name of ['switches','leads','downs','fallen','crits','flinches','statusesInflicted','statusesSuffered','totalActiveTurns','damageDealt','damageTaken'])
          target[name]=(Number(target[name])||0)+(Number(record[name])||0);
        for(const [move,count] of Object.entries(record.moves||{})) target.moves[move]=(Number(target.moves[move])||0)+(Number(count)||0);
        target.maxActiveTurns=Math.max(Number(target.maxActiveTurns)||0,Number(record.maxActiveTurns)||0);
        if(Number.isFinite(record.shortestLifespan)) target.shortestLifespan=target.shortestLifespan==null?record.shortestLifespan:Math.min(target.shortestLifespan,record.shortestLifespan);
        target.largestHit=Math.max(Number(target.largestHit)||0,Number(record.largestHit)||0);
      }
    }
    misc.pokemon=finalMiscPokemon;
    const battleEvents=Object.values(misc.pokemon);
    const switchTotal=Number(misc.switches.p1||0)+Number(misc.switches.p2||0);
    misc.mostSwitchesInBattle={count:switchTotal,replayId};
    for(const mp of battleEvents){
      const key=String(mp.side||'')+'|'+normName(mp.species||'');
      const moveEntries=Object.entries(mp.moves||{});
      if(moveEntries.length){ const [move,count]=moveEntries.sort((a,b)=>b[1]-a[1])[0]; const candidate={pokemon:mp.species,side:mp.side,move,count,replayId}; if(!misc.mostSpammy || count>misc.mostSpammy.count) misc.mostSpammy=candidate; }
    }
    // Per-battle records for trade/closer events.
    const rosterSize={p1:teamRoster.p1.length,p2:teamRoster.p2.length};
    if(misc.lastDowned && rosterSize[misc.lastFallen?.side] && misc.battleFalls[misc.lastFallen.side]>=rosterSize[misc.lastFallen.side]) misc.closers.push({...misc.lastDowned});
    const winnerSide = winner && players.p1 && String(winner).toLowerCase()===String(players.p1).toLowerCase() ? 'p1' : (winner && players.p2 && String(winner).toLowerCase()===String(players.p2).toLowerCase() ? 'p2' : null);
    if(winnerSide){
      if(misc.firstBlood){
        misc.firstBloodWon = {pokemon:canonicalBattleSpecies(misc.firstBlood.pokemon),side:misc.firstBlood.side,won:misc.firstBlood.side===winnerSide,replayId};
      }
      const standing=Object.values(mons).filter(m=>m.side===winnerSide && Number(m.deaths||0)===0 && Number(m.appearances||0)>0).sort((a,b)=>Number(b.totalActiveTurns||0)-Number(a.totalActiveTurns||0))[0];
      if(standing) misc.lastStanding={pokemon:standing.species,side:standing.side,replayId};
    }
    if(winnerSide){
      const deficitTurns=Number(misc.comebackDeficitTurns[winnerSide]||0);
      const battleTurns=Math.max(1,Number(currentTurn||0));
      // A comeback requires the winner to have been down at least one Pokémon
      // for more than half of the battle. Equal or briefly trailing games do not count.
      if(deficitTurns > battleTurns/2){
        misc.comebackSides.push({side:winnerSide,player:players[winnerSide]||'',replayId,deficitTurns,battleTurns});
      }
    }
    if(misc.maxSingleDamage) misc.maxSingleDamage.replayId=replayId;
    // LAB-0007: finish any screens BEFORE aggregation and gameSets are made;
    // otherwise their inferred Light Clay evidence is not exported.
    // Some replays end without an explicit sideend event. Finalize any screen
    // still active at the final observed turn so a full 8-turn screen is not
    // lost merely because the battle ended on that turn.
    for(const side of ['p1','p2']){
      for(const condition of Object.keys(activeScreens[side]||{})){
        finishScreen(side, condition, currentTurn, 'replay-end');
      }
    }

    // Collapse battle stints back to league-level Pokémon identities only after
    // parsing is complete. This prevents Illusion/Transform/form changes/switches
    // and duplicate species from contaminating attribution while the replay is
    // being processed.
    const aggregatedMons = {};

    // Sitewide appearance rule: a Pokémon "appears" in a week/battle when it
    // is part of the submitted team preview, even if it never gets sent onto
    // the field. Keep sentOut separately for the old field-entry concept.
    for(const side of ['p1','p2']){
      for(const rosterSpeciesRaw of (teamRoster[side]||[])){
        const species=canonicalBattleSpecies(rosterSpeciesRaw);
        if(!species) continue;
        const key=side+'|'+normName(species);
        if(!aggregatedMons[key]){
          aggregatedMons[key]={
            id:key, side, species, appearances:1, sentOut:0, kills:0, deaths:0, assists:0,
            moves:{}, moveDamage:{}, items:{}, confirmedItems:{}, inferredItems:{}, itemEvidence:{}, heldItem:null, killLog:[], deathLog:[], assistLog:[], switches:0, leads:0,
            damageDealt:0, damageTaken:0, directDamage:0, indirectDamage:0,
            totalHpAvailable:0, initialHp:100, maxHpObserved:null
          };
        }
      }
    }

    for(const stint of Object.values(mons)){
      const species = canonicalBattleSpecies(stint.species);
      const key = stint.side + '|' + normName(species);
      if(!aggregatedMons[key]){
        aggregatedMons[key] = Object.assign({}, stint, {
          id:key, species, appearances:1, sentOut:Number(stint.sentOut||0),
          moves:{...(stint.moves||{})}, moveDamage:JSON.parse(JSON.stringify(stint.moveDamage||{})), items:{...(stint.items||{})}, confirmedItems:{...(stint.confirmedItems||{})}, inferredItems:{...(stint.inferredItems||{})}, heldItem:stint.heldItem||null,
          killLog:[...(stint.killLog||[])], deathLog:[...(stint.deathLog||[])], assistLog:[...(stint.assistLog||[])],
          switches:Number(stint.switches||0), leads:Number(stint.leads||0),
          directDamage:Number(stint.directDamage||0), indirectDamage:Number(stint.indirectDamage||0),
          totalHpAvailable:Number(stint.totalHpAvailable||0), initialHp:Number(stint.initialHp||100)
        });
      } else {
        const out = aggregatedMons[key];
        out.sentOut += Number(stint.sentOut||0);
        out.damageDealt += Number(stint.damageDealt||0);
        out.damageTaken += Number(stint.damageTaken||0);
        out.kills += Number(stint.kills||0);
        out.deaths += Number(stint.deaths||0);
        out.assists += Number(stint.assists||0);
        out.switches += Number(stint.switches||0);
        out.leads += Number(stint.leads||0);
        out.directDamage += Number(stint.directDamage||0);
        out.indirectDamage += Number(stint.indirectDamage||0);
        out.totalHpAvailable += Number(stint.totalHpAvailable||0);
        out.killLog.push(...(stint.killLog||[]));
        out.deathLog.push(...(stint.deathLog||[]));
        out.assistLog.push(...(stint.assistLog||[]));
        for(const [mv,count] of Object.entries(stint.moves||{})) out.moves[mv]=(out.moves[mv]||0)+Number(count||0);
        out.moveDamage ||= {};
        for(const [mv,entry] of Object.entries(stint.moveDamage||{})){
          const dest=out.moveDamage[mv] ||= {hits:0,damage:0,percentSum:0,percentHits:0,percentSamples:[],maxPercent:null,critHits:0,targets:{}};
          for(const field of ['hits','damage','percentSum','percentHits','critHits'])dest[field]+=Number(entry[field]||0);
          dest.percentSamples.push(...(entry.percentSamples||[]).slice(0,Math.max(0,64-dest.percentSamples.length)));
          if(entry.maxPercent!==null&&entry.maxPercent!==undefined)dest.maxPercent=Math.max(dest.maxPercent??0,Number(entry.maxPercent)||0);
          for(const [target,record] of Object.entries(entry.targets||{})){
            const destTarget=dest.targets[target] ||= {hits:0,percentSum:0,percentHits:0};
            for(const field of ['hits','percentSum','percentHits'])destTarget[field]+=Number(record[field]||0);
          }
        }
        for(const [item,count] of Object.entries(stint.items||{})) out.items[item]=(out.items[item]||0)+Number(count||0);
        for(const [item,count] of Object.entries(stint.confirmedItems||{})) out.confirmedItems[item]=Math.max(Number(out.confirmedItems[item]||0),Number(count||0));
        for(const [item,count] of Object.entries(stint.inferredItems||{})) out.inferredItems[item]=Math.max(Number(out.inferredItems[item]||0),Number(count||0));
        for(const [item,evidence] of Object.entries(stint.itemEvidence||{})){ out.itemEvidence ||= {}; out.itemEvidence[item] ||= []; for(const ev of (evidence||[])) if(!out.itemEvidence[item].includes(ev)) out.itemEvidence[item].push(ev); }
        if(Number.isFinite(stint.maxHpObserved)) out.maxHpObserved=Math.max(out.maxHpObserved||0,stint.maxHpObserved);
      }
    }

    for(const m of Object.values(aggregatedMons)){
      m.appearances = 1;
      for(const [name,count] of Object.entries(m.moves||{})){
        if(m.moveDamage?.[name])m.moveDamage[name].uses=Number(count)||0;
      }
      m.gameSets=[{moves:{...(m.moves||{})}, items:{...(m.items||{})}, confirmedItems:{...(m.confirmedItems||{})}, inferredItems:{...(m.inferredItems||{})}, itemEvidence:{...(m.itemEvidence||{})}, sentOut:Number(m.sentOut||0), led:Number(m.leads||0)>0 ? 1 : 0}];
    }


    // Final parser invariant: total damage must equal direct + indirect.
    // This also repairs records produced by an older parser version when one of
    // the new buckets was missing, without changing the underlying K/D/A logs.
    for(const m of Object.values(aggregatedMons)){
      const direct = Number(m.directDamage)||0;
      const indirect = Number(m.indirectDamage)||0;
      const total = Number(m.damageDealt)||0;
      if(direct + indirect > 0) m.damageDealt = direct + indirect;
      else if(total > 0){
        // Legacy replay: retain total damage until it is explicitly reprocessed.
        m.directDamage = total;
        m.indirectDamage = 0;
      }
    }

    // Reconcile flinch counts from the per-Pokémon luck records into Misc
    // Stats. This keeps older replay rows and parser edge cases visible in the
    // Pokémon-level flinch leaderboard without double-counting newer records.
    for(const [mk,l] of Object.entries(luckPokemon)){
      const flinches=Number(l?.flinches||0);
      if(!flinches || !l?.species) continue;
      const species=canonicalBattleSpecies(l.species);
      const side=String(mk).split('|')[0];
      const rec=Object.values(misc.pokemon).find(m=>String(m.side)===side && normName(canonicalBattleSpecies(m.species||''))===normName(species));
      if(rec && Number(rec.flinches||0) < flinches) rec.flinches=flinches;
    }

    const aggregatedLuckPokemon = {};
    for(const [mk,l] of Object.entries(luckPokemon)){
      const species=canonicalBattleSpecies(l.species || mk.split('|')[1] || '');
      if(!species) continue;
      const side=String(mk).split('|')[0];
      const key=side+'|'+normName(species);
      if(!aggregatedLuckPokemon[key]) aggregatedLuckPokemon[key]=Object.assign({species}, newLuckSide());
      const out=aggregatedLuckPokemon[key];
      for(const k of ['crits','critLuck','dodges','moveDodgeLuck','lowAccuracyHits','lowAccuracyHitLuck','lowAccuracyDodges','statusDodgeLuck','secondaryProcs','secondaryLuck','secondaryDodges','secondaryDodgeLuck','flinches','flinchLuck','confusionSelfHits','confusionLuck','protectSuccesses','protectLuck','fullParalysis','paralysisDodgeLuck','paralysisDodges','sleepTurns','sleepEvents','sleepDurationLuck','freezeTurns','freezeEvents','freezeDurationLuck']) out[k]+=Number(l[k]||0);
      out.luckEvents.push(...(l.luckEvents||[]));
    }
    finishExtraProtection();
    finishOpportunityMove();
    const opportunityLabel=x=>x?{side:x.side,pokemon:creditedBattleSpecies(x.side,x.species,x.id)}:null;
    const luckOpportunities={version:4,referenceProfile,enabled:opportunityEnabled,scope:'observed candidates, not complete RNG coverage',counts:opportunityCounts,outcomes:opportunityOutcomes,limited:Object.values(opportunityCounts).reduce((a,b)=>a+b,0)>opportunityRows.length,rows:opportunityRows.map(x=>({...x,actor:opportunityLabel(x.actor),target:opportunityLabel(x.target)}))};
    return { parserVersion: 10, parserRelease:'2.42', luckOpportunities, id: replayId, format: json.formatid || json.format || '', uploadtime: json.uploadtime || null,
      players, mons:aggregatedMons, winner, teamRoster, luck, luckPokemon:aggregatedLuckPokemon, missImpact, damageCalcCases, misc,
      hpFlow:{version:1,unit:'max-hp-percent',unknownEvents:hpFlowUnknown,rows:[...hpFlows.values()],substituteHits:[...substituteHits.values()]},
      abilityEvidence:{version:1,events:abilityEvents,limited:abilityEvents.length>=500},
      parseWarnings, attribution,...(audit?{auditEvidence:audit}:{})
      };
  }
  // Shared replay persistence API. Page UIs should not reach directly into
  // the `replays` table; these helpers preserve the existing row contract
  // while giving all pages one data-access path.
  async function upsertRows(rows, client){
    const db = client || SBL.getSupabase();
    const payload = Array.isArray(rows) ? rows : [];
    if(!payload.length) return { data: [], error: null };
    const leagueId = SBL.leagueDb?.selectedLeagueId?.() || '';
    if(leagueId && SBL.leagueDb?.isAvailable && await SBL.leagueDb.isAvailable(db)){
      const data = await SBL.leagueDb.upsertReplays(leagueId,payload,db);
      invalidateReplayLoadCache();
      await SBL.performance?.invalidate?.('replays:all');
      return { data, error:null };
    }
    const legacyLeagueId = SBL.leagueDb?.selectedLeagueId?.() || '';
    const legacySeasonId = SBL.leagueDb?.selectedSeasonId?.() || null;
    const legacyPayload = payload.map(row => Object.assign({},row,legacyLeagueId?{league_id:legacyLeagueId}: {},legacySeasonId?{season_id:legacySeasonId}: {}));
    const { data, error } = await db.from('replays')
      .upsert(legacyPayload, { onConflict:'replay_id' })
      .select('replay_id,replay_data');
    if(error) throw error;
    invalidateReplayLoadCache();
    await SBL.performance?.invalidate?.('replays:all');
    return { data: data || [], error: null };
  }

  async function deleteIds(ids, client){
    const db = client || SBL.getSupabase();
    const values = (Array.isArray(ids) ? ids : []).filter(Boolean);
    if(!values.length) return { data: [], error: null };
    const leagueId = SBL.leagueDb?.selectedLeagueId?.() || '';
    if(leagueId && SBL.leagueDb?.isAvailable && await SBL.leagueDb.isAvailable(db)){
      const seasonId=SBL.leagueDb?.selectedSeasonId?.(leagueId) || null;
      const data=await SBL.leagueDb.deleteReplays(leagueId,values,db,{seasonId});
      invalidateReplayLoadCache();
      await SBL.performance?.invalidate?.('replays:all');
      return {data,error:null};
    }
    let query = db.from('replays').delete().in('replay_id', values);
    const legacyLeagueId = SBL.leagueDb?.selectedLeagueId?.() || '';
    const legacySeasonId = SBL.leagueDb?.selectedSeasonId?.(legacyLeagueId) || null;
    if (legacyLeagueId) query = query.eq('league_id',legacyLeagueId);
    if (legacySeasonId) query = query.eq('season_id',legacySeasonId);
    const { data, error } = await query.select('replay_id');
    if(error) throw error;
    await SBL.performance?.invalidate?.('replays:all');
    return { data: data || [], error: null };
  }

  async function listIds(client){
    const db = client || SBL.getSupabase();
    const leagueId = SBL.leagueDb?.selectedLeagueId?.() || '';
    if(leagueId && SBL.leagueDb?.isAvailable && await SBL.leagueDb.isAvailable(db)){
      return (await SBL.leagueDb.loadReplays(leagueId,db,{seasonId:SBL.leagueDb?.selectedSeasonId?.(leagueId)})).map(r=>({replay_id:r.replay_id}));
    }
    let query = db.from('replays').select('replay_id');
    const legacyLeagueId = SBL.leagueDb?.selectedLeagueId?.() || '';
    const legacySeasonId = SBL.leagueDb?.selectedSeasonId?.(legacyLeagueId) || null;
    if (legacyLeagueId) query = query.eq('league_id',legacyLeagueId);
    if (legacySeasonId) query = query.eq('season_id',legacySeasonId);
    const { data, error } = await query;
    if(error) throw error;
    return data || [];
  }

  async function deleteAllExcept(excludedIds = [], client){
    const db = client || SBL.getSupabase();
    const excluded = new Set((Array.isArray(excludedIds) ? excludedIds : []).filter(Boolean));
    const rows = await listIds(db);
    const ids = rows.map(r => r.replay_id).filter(id => id && !excluded.has(id));
    return deleteIds(ids, db);
  }

  async function saveSharedState(state, client, options={}){
    const db = client || SBL.getSupabase();
    const leagueId = String(options.leagueId || SBL.leagueDb?.selectedLeagueId?.() || '').trim();
    const seasonId = String(options.seasonId || SBL.leagueDb?.selectedSeasonId?.(leagueId) || '').trim();
    if(!leagueId) throw new Error('Cannot save shared state without a selected league.');
    if(!seasonId) throw new Error('Cannot save shared state without a selected season.');
    if(SBL.leagueDb?.isAvailable && await SBL.leagueDb.isAvailable(db)){
      const settings=state?.settings||{};
      const registry=settings.leagues && typeof settings.leagues==='object' ? settings.leagues : {};
      const hasRegistry=Object.keys(registry).length>0;
      const entry=registry[leagueId]||null;
      if(hasRegistry && !entry){
        // A partial/stale registry is not authority to delete a real league.
        // Refuse the save and leave all league and season records untouched.
        throw new Error('The selected league is missing from the shared league registry. Reload the league before saving.');
      }
      await SBL.leagueDb.saveState(leagueId,{teamMap:state?.teamMap||{},settings},db,{seasonId});

      const franchises=Object.entries(settings.franchiseDefinitions||settings.franchises||{}).map(([name,v])=>({name,conference:v?.conference||v?.division||''}));
      if(franchises.length) await SBL.leagueDb.upsertFranchises(leagueId,franchises,db);

      // CP2.1: authoritative league membership must never be synchronised from
      // legacy shared-state members. This save path persists season/shared state
      // only. Membership lifecycle is owned by the normalized membership and
      // franchise services/RPCs.
      if(entry && (entry.name || entry.description || entry.joinCode || entry.status)){ 
        await SBL.leagueDb.updateLeague(leagueId,{name:entry.name,description:entry.description||'',join_code:entry.joinCode||null,status:entry.status||'active'},db);
      }
      invalidateReplayLoadCache();
      await SBL.performance?.invalidate?.('replays:all');
      return {data:[],error:null};
    }
    throw new Error('Normalized league storage is unavailable; shared state was not saved.');
  }

  async function savePublishedRosters(rosters, client, options={}){
    const db = client || SBL.getSupabase();
    const leagueId=String(options.leagueId || SBL.leagueDb?.selectedLeagueId?.() || '').trim();
    const requestedSeasonId=String(options.seasonId || SBL.leagueDb?.selectedSeasonId?.(leagueId) || '').trim();
    if(!leagueId) throw new Error('Select a league before publishing rosters.');
    if(!requestedSeasonId) throw new Error('Select a season before publishing rosters.');
    if(leagueId && SBL.leagueDb?.isAvailable && await SBL.leagueDb.isAvailable(db)){
      const league=await SBL.leagueDb.getLeague(leagueId,db);
      const season=await SBL.leagueDb.getSeasonContext(leagueId,db,{seasonId:requestedSeasonId});
      if(season){
        const payload=JSON.parse(JSON.stringify(season.data||{}));
        payload.settings=payload.settings||{};
        payload.settings.rosters=rosters||{};
        await SBL.leagueDb.saveSeasonState(leagueId,season.id,payload,db);
      }
      // Keep the normalized special row as a compatibility/readback artifact.
      if(!season) throw new Error('The selected season could not be found in this league.');
      const rows=await SBL.leagueDb.upsertReplays(leagueId,[{replay_id:'__rosters__',replay_data:{rosters:rosters||{}},season_id:season.id,updated_at:new Date().toISOString()}],db);
      invalidateReplayLoadCache();
      return {data:rows,error:null};
    }
    return upsertRows([{
      replay_id:'__rosters__',
      league_id:leagueId||null,
      season_id:requestedSeasonId,
      replay_data:{rosters:rosters||{}},
      updated_at:new Date().toISOString()
    }],db);
  }

  // LAB-0018: Evaluate externally supplied 16 damage rolls (percent of target
  // max HP), under the user's explicitly selected sets and field conditions.
  // This is a conditional result, NOT a claim that the replay uniquely identifies
  // the correct EVs, nature, abilities, items or other hidden information.
  function assessDamageRolls(reviewCase, damageRolls, nonCritRolls){
    const hp=Number(reviewCase?.defender?.hpPercent);
    if(reviewCase?.defender?.hpPercent==null||!Number.isFinite(hp)||hp<0||hp>100)
      return {status:'insufficient-hp',note:'Target HP before the event is unknown.'};
    if(!Array.isArray(damageRolls)||damageRolls.length!==16||!damageRolls.every(x=>Number.isFinite(x)&&x>=0&&x<=1000))
      return {status:'invalid-rolls',note:'Enter the 16 damage rolls as percentages of target maximum HP.'};
    const ko=damageRolls.filter(x=>x+1e-9>=hp).length;
    const summary={status:ko===16?'conditional-guaranteed-ko':ko===0?'conditional-no-ko':'conditional-possible-ko',koRolls:ko,totalRolls:16,koChanceConditional:ko/16,
      hpBeforeEventPercent:hp,damageMinPercent:Math.min(...damageRolls),damageMaxPercent:Math.max(...damageRolls),
      note:'Only conditional on one assumed set and field state; not proof of a real KO. A miss deals no damage. Move accuracy is separate.'};
    if(reviewCase?.type==='critical-hit'&&Array.isArray(nonCritRolls)&&nonCritRolls.length===16&&nonCritRolls.every(x=>Number.isFinite(x)&&x>=0&&x<=1000)){
      const normal=nonCritRolls.filter(x=>x+1e-9>=hp).length;
      summary.normalKoRolls=normal;
      summary.normalKoChanceConditional=normal/16;
      summary.critChangedKoChanceConditional=(ko-normal)/16;
      summary.criticalHitKoImpact=normal===16?'normal-hit-also-guaranteed-ko':normal===0&&ko===16?'critical-hit-necessary-for-ko-under-assumed-set':'variable-damage-or-ambiguous';
    }
    return summary;
  }

  // Review only: supplied per-hit damage rolls in % of defender max HP.
  // Hit count is conditional; any per-hit accuracy is considered separately.
  function assessMultiHitRolls(reviewCase, perHitRolls){
    const hp=Number(reviewCase?.defender?.hpPercent);
    const meta=reviewCase?.multihit;
    if(!meta)return {status:'not-multi-hit',note:'No multi-hit move metadata for this case.'};
    if(reviewCase?.defender?.hpPercent==null||!Number.isFinite(hp)||hp<0||hp>100)return {status:'insufficient-hp'};
    if(Array.isArray(perHitRolls)&&perHitRolls.length>3)return {status:'requires-full-calculator',note:'More than three hits needs a trusted damage engine; do not enumerate unbounded roll combinations.'};
    if(!Array.isArray(perHitRolls)||perHitRolls.length<1||perHitRolls.length>meta.maxHits ||
       !perHitRolls.every(rolls=>Array.isArray(rolls)&&rolls.length===16&&rolls.every(x=>Number.isFinite(x)&&x>=0&&x<=1000)))
      return {status:'invalid-rolls',note:'Supply exactly sixteen damage percentages for each modelled hit, in hit order.'};
    let dist=[0], results=[];
    for(let i=0;i<perHitRolls.length;i++){
      dist=dist.flatMap(sum=>perHitRolls[i].map(v=>sum+v));
      const ko=dist.filter(v=>v+1e-9>=hp).length;
      results.push({connectedHits:i+1,koOutcomes:ko,totalOutcomes:dist.length,
        koFractionConditional:ko/dist.length,
        status:ko===dist.length?'conditional-guaranteed-ko':ko===0?'conditional-no-ko':'conditional-possible-ko',
        minDamagePercent:Math.min(...dist),maxDamagePercent:Math.max(...dist)});
    }
    const firstPossible=results.find(x=>x.koOutcomes>0)?.connectedHits??null;
    const firstGuaranteed=results.find(x=>x.koOutcomes===x.totalOutcomes)?.connectedHits??null;
    return {status:'conditional-model-only',perHitAccuracyPercent:meta.perHitAccuracy,
      firstPossibleKoAtConnectedHits:firstPossible,firstGuaranteedKoAtConnectedHits:firstGuaranteed,byConnectedHitCount:results,
      note:'Damage rolls supplied externally for one assumed set. KO fractions are conditional on the exact count of hits connecting; they exclude per-hit accuracy, alternative EVs/natures/items, battle modifiers and uncertainty in displayed HP. They do not prove a KO would have occurred.'};
  }

  // Compare several manually chosen plausible builds. "Consistent" still means
  // ONLY across tested assumptions, never across all possible hidden builds.
  function compareMultiHitBuilds(reviewCase, variants){
    if(!Array.isArray(variants)||!variants.length||variants.length>20)
      return {status:'invalid-builds',note:'Provide one to twenty named candidate-build roll sets.'};
    const outcomes=variants.map(v=>({
      name:String(v?.name||'unnamed assumption'),
      assessment:assessMultiHitRolls(reviewCase,v?.perHitRolls)
    }));
    if(outcomes.some(x=>x.assessment.status!=='conditional-model-only'))
      return {status:'incomplete-calculation',outcomes,note:'At least one candidate lacks valid roll input; cannot compare builds.'};
    const guaranteed=outcomes.map(x=>x.assessment.firstGuaranteedKoAtConnectedHits);
    const possible=outcomes.map(x=>x.assessment.firstPossibleKoAtConnectedHits);
    const consistent=guaranteed.every(x=>x===guaranteed[0])&&possible.every(x=>x===possible[0]);
    return {status:consistent?'consistent-across-tested-builds':'varies-across-tested-builds',
      outcomes,assumptionsCount:outcomes.length,
      note:'These are selected illustrative sets, not necessarily the real builds. No battle outcome is guaranteed or counterfactually proven; attack accuracy, hidden conditions, and other builds remain unknown.'};
  }
  SBL.replays.assessDamageRolls=assessDamageRolls;
  SBL.replays.assessMultiHitRolls=assessMultiHitRolls;
  SBL.replays.compareMultiHitBuilds=compareMultiHitBuilds;
  SBL.replays.matchGuidedSetCandidates=rankGuidedSets;
  SBL.replays.__setCompetitiveSetsForTests=data=>{GUIDED_SETS_IMPORTED=data||null;};
  SBL.replays.guidedSetInfo=()=>({source:GUIDED_SET_SOURCE,speciesCount:Object.keys(GUIDED_SETS_BUILTIN).length,
    imported:!!GUIDED_SETS_IMPORTED,automaticDamageCalculated:false});
  SBL.replays.parseLog=parseLog;
  SBL.replays.upsertRows=upsertRows;
  SBL.replays.deleteIds=deleteIds;
  SBL.replays.listIds=listIds;
  SBL.replays.deleteAllExcept=deleteAllExcept;
  SBL.replays.saveSharedState=saveSharedState;
  SBL.replays.savePublishedRosters=savePublishedRosters;
  SBL.replays.ensureMoveAccuracyData=ensureMoveAccuracyData;
  // Test-only hook: regression tests can inject a small Showdown move-data map
  // without depending on the network. Production code never calls this.
  SBL.replays.__setMoveDataForTests = data => { MOVE_DATA = data || {}; MOVE_ACCURACY_PROMISE = Promise.resolve(MOVE_DATA); };
  SBL.replays.canonicalBattleSpecies=canonicalBattleSpecies;
})();

// smoke-update-marker
