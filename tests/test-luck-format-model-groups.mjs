import test from 'node:test';
import assert from 'node:assert/strict';
import {publicStatsDetail} from '../worker/lamina-stats-detail.mjs';
const game=(format,parserRelease='2.41')=>({format,parserRelease,luckTeams:[{team:'A'}],events:[]});
test('legacy luck groups never compare different formats or missing format',()=>{
 const games=publicStatsDetail({games:[game('gen9natdexdraft'),game('gen9championsnatdexdraft'),game('gen9natdexdraft'),game('gen9natdexdraft','2.40'),game('')]},true).games;
 assert.equal(games[0].luckModel,games[2].luckModel);
 assert.notEqual(games[0].luckModel,games[1].luckModel);
 assert.notEqual(games[0].luckModel,games[3].luckModel);
 assert.equal(games[4].luckModel,null);
});
