import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/js/pages/lamina-workspace.js'),html=read('public/lamina-workspace.html'),css=read('public/css/pages/lamina-presentation.css');
const block=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+1));
test('theme selection saves palette without legacy layout injection',()=>{
 const data=new Map(),sandbox={window:{},document:{currentScript:{dataset:{paletteOnly:'true'}}},localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 vm.runInNewContext(read('public/js/sbl-themes.js'),sandbox);
 const api=sandbox.window.SBLTheme;
 api.rememberPalette('slate');assert.equal(api.getSavedId(),'slate');assert.equal(api.getRecent()[0],'slate');
 api.toggleFavorite('slate');assert.ok(api.isFavorite('slate'));assert.ok(api.list().length>8);
});
test('presentation includes the original account palette library and sprite choices',()=>{
 assert.match(html,/lamina-presentation\.css/);
 const account=block('function renderSettings','async function submitClaimDecision');
 for(const x of ['theme-swatch','theme-favorite',"accountList('favorites')","accountList('recent')",'setSpriteStyle','HOME','Gen 5'])assert.ok(account.includes(x));
 assert.match(account,/persistPreference\(\{themeFavorites:next\}\)/);
 assert.doesNotMatch(account,/SBLTheme\.(getFavorites|getRecent|toggleFavorite)/);
});
test('roster list has no duplicate sprites and shares aligned panels',()=>{
 const roster=block('function renderRosters','function renderTrades');
 assert.doesNotMatch(roster,/team-preview-sprites/);
 assert.match(roster,/team-browser panel/);assert.match(css,/align-items:stretch/);
 assert.match(css,/scrollbar-gutter:stable/);assert.match(css,/\.roster-board \.roster-selected\{height:100%/);
});
test('replay management is inside League Admin, not Season',()=>{
 assert.doesNotMatch(block('function renderSeasonPage','function renderRosters'),/Replay management|renderReplays/);
 assert.match(block('function renderAdminPage','function renderAdmin(root'),/Replay management/);
 assert.match(js,/\['replays','users','admin-mvp','admin-rosters','admin-fa','career-history','permissions','draft','finals'\]\.includes\(view\)\?'admin'/);
 assert.match(js,/s\.view==='admin'&&s\.subview==='replays'/);
});
test('navigation has no timed clearing, layout-moving entry transform or flowing notices',()=>{
 assert.doesNotMatch(js,/const placeholder=setTimeout/);
 assert.match(css,/\.notice:not\(:empty\)\{position:fixed/);
 assert.doesNotMatch(block('function animateIn','function renderShell'),/translate/);
});
