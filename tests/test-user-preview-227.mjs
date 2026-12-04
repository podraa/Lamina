import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('user preview hides both admin roles without changing account or server authorization',()=>{const js=read('public/js/pages/lamina-workspace.js'),html=read('public/lamina-workspace.html');assert.match(js,/!s.userPreview&&actualSiteAdmin/);assert.match(js,/!s.userPreview&&actualLeagueAdmin/);assert.match(js,/function toggleUserPreview/);assert.match(html,/userPreviewToggle/);assert.match(html,/Permissions are unchanged/);assert.match(js,/review\?m.canAdminVote:m.canCoachVote/);assert.match(js,/renderMvp\(root,data,\{review:true\}\)/);});
