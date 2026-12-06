import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('user preview hides both admin roles without changing account or server authorization',()=>{const js=read('public/js/pages/lamina-workspace.js'),html=read('public/lamina-workspace.html');assert.match(js,/!s.userPreview&&actualSiteAdmin/);assert.match(js,/!s.userPreview&&actualLeagueAdmin/);assert.match(js,/function toggleUserPreview/);assert.match(html,/userPreviewToggle/);assert.match(html,/Permissions are unchanged/);assert.match(js,/review\?m.canAdminVote:m.canCoachVote/);assert.match(js,/renderMvp\(body,data,\{review:true\}\)/);assert.match(js,/function renderMvpManagement\(root,data\)\{\s*if\(!canLeagueAdmin\(\)\)/);assert.match(js,/if\(canLeagueAdmin\(\)\)renderPrivateMvp\(body,data\)/);});

test('preview action is a text button, not a fixed-width icon control',()=>{const css=read('public/css/pages/lamina-presentation.css'),js=read('public/js/pages/lamina-workspace.js');assert.match(css,/\.top-actions #userPreviewToggle\{[^}]*width:auto;[^}]*white-space:nowrap;[^}]*font-size:12px/);assert.match(css,/\.user-preview-banner #exitUserPreview\{[^}]*white-space:nowrap/);assert.match(js,/s\.userPreview\?'Exit preview':'View as user'/);});
