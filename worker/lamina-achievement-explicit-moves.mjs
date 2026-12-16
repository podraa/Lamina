import {achievementPlayers} from './lamina-achievement-players.mjs';
// Read-only, provisional achievement candidate evidence derived from explicit
// Showdown move outcomes. This module never grants or persists achievements.
export const EXPLICIT_MOVE_RULES = Object.freeze(['S06', 'S07', 'S39', 'S40', 'S22']);

function replayEligible(rows) {
  const gameTypes = rows.filter((r) => r[0] === 'gametype');
  const identity=achievementPlayers(rows);
  const playerMap=new Map(Object.entries(identity||{}));
  const wins = rows.map((r, i) => ({r, i})).filter(({r}) => r[0] === 'win');
  const turnEntries = rows.map((r, i) => ({r, i})).filter(({r}) => r[0] === 'turn');
  const turns = turnEntries.map(({r}) => Number(r[1]));
  return gameTypes.length === 1 && gameTypes[0][1] === 'singles' &&
    identity!==null && playerMap.size === 2 && playerMap.has('p1') && playerMap.has('p2') &&
    [...playerMap.values()].every((name) => typeof name === 'string' && name.trim()) &&
    new Set(playerMap.values()).size === 2 &&
    wins.length === 1 && [...playerMap.values()].includes(wins[0].r[1]) &&
    turnEntries.length > 0 && turns.every((n, i) => Number.isSafeInteger(n) && n === i + 1) &&
    wins[0].i > turnEntries.at(-1).i && !rows.some((r) => r[0] === 'tie');
}

export function previewExplicitMoveOutcomes(log) {
  if (typeof log !== 'string' || log.length > 524288) throw new Error('Invalid replay log');
  const rows = log.split(/\r?\n/).filter((line) => line.startsWith('|')).map((line) => line.split('|').slice(1));
  if (!replayEligible(rows)) return EXPLICIT_MOVE_RULES.map((id) => ({id, status: 'unresolved', evidence: [], reason: 'invalid-or-incomplete-replay'}));

  let turn = 0;
  let current = null;
  const actionsByTurn = new Map();
  for (const r of rows) {
    const [kind, actor, move, target] = r;
    if (kind === 'turn') { turn = Number(actor); current = null; continue; }
    if (['switch', 'drag', 'faint', 'cant', 'upkeep', 'replace', '-transform'].includes(kind)) current = null;
    if (kind === 'move') {
      current = {turn, actor, move, target: target || '', outcomes: new Set(), called: r.slice(4).some((token) => token.startsWith('[from]'))};
      if (turn > 0 && /^p[12][a-z]?: /.test(actor || '')) {
        if (!actionsByTurn.has(turn)) actionsByTurn.set(turn, []);
        actionsByTurn.get(turn).push(current);
      } else current = null;
    }
    if (!current) continue;
    if (kind === '-miss' && actor === current.actor) current.outcomes.add('miss');
    if (kind === '-fail' && actor === current.actor) current.outcomes.add('fail');
    if (kind === '-singleturn' && actor === current.actor && current.move === 'Protect' && ['Protect', 'move: Protect'].includes(move)) current.outcomes.add('protect');
    if (kind === '-damage' && r.length === 3 && actor === current.target && actor?.slice(0, 2) !== current.actor.slice(0, 2)) current.outcomes.add('hit');
  }

  const evidence = Object.fromEntries(EXPLICIT_MOVE_RULES.map((id) => [id, []]));
  const append = (id, a, b) => {
    evidence[id].push({turn: a.turn, actors: [a.actor, b.actor], moves: [a.move, b.move], outcomes: [[...a.outcomes], [...b.outcomes]]});
  };
  for (const actions of actionsByTurn.values()) {
    for (let i = 0; i + 1 < actions.length; i++) {
      const a = actions[i], b = actions[i + 1];
      if (a.actor.slice(0, 2) === b.actor.slice(0, 2) || a.called || b.called) continue;
      if (a.outcomes.has('miss') && b.outcomes.has('miss')) {append('S06', a, b); append('S07', a, b);}
      if (a.outcomes.has('protect') && b.outcomes.has('protect')) append('S39', a, b);
      if (a.outcomes.has('fail') && b.outcomes.has('fail')) append('S40', a, b);
      if (a.move === b.move && a.outcomes.has('hit') && b.outcomes.has('hit')) append('S22', a, b);
    }
  }
  return EXPLICIT_MOVE_RULES.map((id) => ({id, status: evidence[id].length ? 'matched' : 'unresolved', evidence: evidence[id], reason: evidence[id].length ? 'explicit-move-outcome-candidate' : 'no-conclusive-explicit-outcome'}));
}
