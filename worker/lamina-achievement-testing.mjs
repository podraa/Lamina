import {previewAchievements} from './lamina-achievement-preview.mjs';
import {previewExplicitMoveOutcomes} from './lamina-achievement-explicit-moves.mjs';

// Internal preview only. No persistence, award grants or identity inference.
export function calculateAchievementPreview(log) {
  const results = [...previewAchievements(log), ...previewExplicitMoveOutcomes(log).map(rule => ({...rule, provisional: true}))];
  const counts = {matched: 0, 'not-matched': 0, unresolved: 0};
  for (const rule of results) counts[rule.status]++;
  return {readOnly: true, results, counts};
}

export function calculateAchievementBatch(replays) {
  if (!Array.isArray(replays) || replays.length > 20) throw new Error('Invalid preview batch');
  const seen = new Set();
  let totalLength = 0;
  for (const replay of replays) {
    if (!replay || typeof replay.id !== 'string' || !replay.id.trim() || seen.has(replay.id) || typeof replay.log !== 'string' || replay.log.length > 524288) throw new Error('Invalid or duplicate replay');
    seen.add(replay.id);
    totalLength += replay.log.length;
    if (totalLength > 2097152) throw new Error('Preview batch too large');
  }
  const results = replays.map(({id, log}) => ({id, ...calculateAchievementPreview(log)}));
  const counts = {matched: 0, 'not-matched': 0, unresolved: 0};
  for (const result of results) for (const status of Object.keys(counts)) counts[status] += result.counts[status];
  return {readOnly: true, replayCount: results.length, counts, results};
}
