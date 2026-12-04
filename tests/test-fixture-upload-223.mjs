import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../public/js/services/fixture-manual.js',import.meta.url),'utf8'),{window});
const {parseText,parseWorkbook}=window.SBL.fixtureManual;
const parse=rows=>parseWorkbook({SheetNames:['FIXTURE'],Sheets:{FIXTURE:rows}},{utils:{sheet_to_json:s=>s}});
const plain=x=>JSON.parse(JSON.stringify(x));
test('fixture parser handles quoted rows and Excel side by side week blocks',()=>{
 const expected=[{week:'Week 1',matches:[{home:'Alpha',away:'Beta'}]},{week:'Week 2',matches:[{home:'Beta',away:'Alpha'}]}];
 assert.deepEqual(plain(parse([['Week 1','','','','Week 2'],['Alpha','VS','Beta','','Beta','vs','Alpha']]).rounds),expected);
 assert.deepEqual(plain(parse([['Week','Home','Away'],[1,'Alpha','Beta'],[2,'Beta','Alpha']]).rounds),expected);
 assert.deepEqual(plain(parseText('"Week 1","Alpha","Beta"\n"Week 2","Beta","Alpha"').rounds),expected);
 assert.throws(()=>parse([['Week','Home','Away'],[1,'Alpha','']]),/Incomplete/);
});