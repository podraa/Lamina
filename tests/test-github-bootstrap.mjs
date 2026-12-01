import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
test('staging Worker name and assets match deployed project', () => {
  assert.equal(config.name, 'battle-tower-staging');
  assert.equal(config.main, './worker/index.mjs');
  assert.equal(config.assets.directory, './public');
  assert.equal(config.assets.binding, 'ASSETS');
});
test('D1 pilot and Node compatibility present in committed config', () => {
  assert.deepEqual(config.compatibility_flags, ['nodejs_compat']);
  assert.deepEqual(config.d1_databases.map(d=>d.binding), ['AUTH_DB']);
  assert.equal(config.d1_databases[0].database_name, 'battle-tower-migration-test');
});
test('pilot preview Worker-first routing remains enabled', () => {
  for (const route of ['/api', '/api/*','/league.html', '/rosters.html','/free-agency.html','/season.html','/stats.html','/replays.html']) {
    assert.ok(config.assets.run_worker_first.includes(route), route);
  }
});
test('pinned Better Auth and script-level test gate', () => {
  assert.equal(pkg.dependencies['better-auth'],'1.7.29');
  assert.match(pkg.scripts.test,/node --test/);
  assert.match(pkg.scripts.deploy,/wrangler deploy/);
});
