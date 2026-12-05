import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {openStaticCatalogue,resolveCatalogueForms} from '../worker/lamina-static-catalogue.mjs';
import {FORM_SNAPSHOT,FORM_PARENTS} from '../worker/lamina-catalogue-form-data.mjs';
const archive=new URL('../catalogue-snapshot.json.gz',import.meta.url);
test('snapshot-pinned form data leaves unfamiliar snapshots exact-only',()=>{
 const f=resolveCatalogueForms({snapshot:'other',version:'2026-11-22',learnsetIds:['garchomp']},[{id:'garchomp'},{id:'garchompmega'}]);
 assert.equal(f.learnsetSource('garchompmega'),null);assert.equal(f.learnsetSource('garchomp'),'garchomp');
});
test('real archived snapshot resolves roster forms, preserves exact profile and evidence', {skip:!existsSync(archive)},async()=>{
 const a=JSON.parse(gunzipSync(readFileSync(archive)));
 assert.equal(a.manifest.snapshot,FORM_SNAPSHOT);
 const c=await openStaticCatalogue({ASSETS:{fetch:async req=>{
  const p=new URL(req.url).pathname.replace('/catalogue/','');
  if(p==='manifest.json')return Response.json(a.manifest);
  const k=p.replace(a.manifest.snapshot+'/','');return Object.hasOwn(a.files,k)?new Response(a.files[k]):new Response(null,{status:404});
 }}},'https://laminaapp.org');
 const audit=await c.audit();
 assert.equal(audit.counts.learnsets,91723);assert.equal(audit.counts.species,1518);
 assert.equal(audit.inheritedCount,265);assert.equal(audit.aliasCount,1);
 assert.equal(audit.exactLearned.size,1233);assert.equal(audit.learned.size,1499);
 const roster='golisopodmega sableyemega delphoxmega garchompmega chandeluremega absolmegaz raichumegax landorustherian pidgeotmega chimechomega beedrillmega dragonitemega scizormega greninjamega excadrillmega ogerponcornerstone ogerponwellspring dianciemega tyranitarmega kangaskhanmega charizardmegay lopunnymega tornadustherian swampertmega gardevoirmega sceptilemega scolipedemega garchompmegaz crabominablemega pyroarmega squawkabillyb'.split(' ');
 for(const k of roster){assert.ok(audit.ids.has(k),k+' profile');assert.ok(audit.learned.has(k),k+' learnset');}
 const p=await c.profiles(['squawkabillyb','squawkabillyblue','garchompmega','garchomp']);
 assert.deepEqual(p.missing,[]);assert.equal(p.profiles[0].canonicalId,'squawkabillyblue');assert.deepEqual(p.profiles[0].stats,p.profiles[1].stats);
 assert.notDeepEqual(p.profiles[2].stats,p.profiles[3].stats);
 const l=await c.learnset('garchompmega'),base=await c.learnset('garchomp');
 assert.equal(l.learnsetEvidence,'inherited_form');assert.equal(l.learnsetSource,'garchomp');assert.deepEqual(l.moves,base.moves);
 const alias=await c.learnset('squawkabillyb');assert.equal(alias.learnsetSource,'squawkabilly');
 const m=await c.moveSearch('earthquake');assert.ok(m.matches.includes('garchompmega'));assert.ok(m.known.includes('squawkabillyb'));
 assert.equal((await c.learnset('raichualola')).learnsetSource,'raichualola');
 assert.equal((await c.learnset('floettemega')).learnsetSource,'floetteeternal');
 assert.equal((await c.learnset('zygardecomplete')).available,false);
 assert.equal((await c.learnset('pokestarsmeargle')).available,false);
 assert.equal(Object.keys(FORM_PARENTS).length,265);
});
