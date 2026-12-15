import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectLog,auditDirectory} from '../tools/research-corpus-audit.mjs';
const log=['|player|p1|private-one','|player|p2|private-two','|gametype|singles','|gen|9','|tier|[Gen 9 Champions] NatDex Draft','|rule|Test rule','|turn|1','|switch|p1a: private-mon|Pikachu|100/100','|win|private-one'].join('\n');
test('matching tier is candidate, not proof of compatibility',()=>{
 const r=inspectLog({log});assert.equal(r.status,'candidate');assert.equal(inspectLog({log},[r.rulesFingerprint]).status,'compatible');
 assert.equal(inspectLog({log,formatid:'gen9ou'},[r.rulesFingerprint]).status,'incompatible');
 assert.equal(inspectLog({log:log.replace('|gametype|singles','|gametype|doubles')}).status,'incompatible');
 assert.equal(inspectLog({log:log.replace('|gen|9','')}).status,'unknown');
 assert.equal(inspectLog({log:log.replace('|win|private-one','')}).status,'invalid');
 assert.equal(inspectLog({log:log.replace('|rule|Test rule','')},[r.rulesFingerprint]).status,'candidate');
 assert.equal(inspectLog({log:log.replace('|turn|1','|turn|1\n|turn|1')}).status,'invalid');
 assert.equal(inspectLog({log:log.replace('|win|private-one','|tie|')}).status,'invalid');
});
test('deduplicate exact logs, quarantine contradictory metadata, no identifiers',()=>{
 const dir=mkdtempSync(join(tmpdir(),'lamina-research-'));
 try{
  writeFileSync(join(dir,'private-secret.json'),JSON.stringify({log}));
  writeFileSync(join(dir,'same.txt'),log);
  writeFileSync(join(dir,'wrong.json'),JSON.stringify({log,formatid:'gen9ou'}));
  writeFileSync(join(dir,'bad.json'),'{');
  const r=auditDirectory(dir);
  assert.equal(r.files,4);assert.equal(r.counts.duplicate,2);assert.equal(r.counts.conflicting,1);assert.equal(r.counts.invalid,1);assert.equal(r.counts.candidate,0);
  assert.ok(!JSON.stringify(r).includes('private-'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
