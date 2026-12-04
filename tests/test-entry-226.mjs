import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pilotRouteAllowed} from '../worker/lamina-auth.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public entry links to verified account flow without legacy dependencies',()=>{const h=read('public/lamina-landing.html'),a=read('public/auth-pilot.html'),j=read('public/js/pages/auth-pilot.js');assert.match(h,/auth-pilot.html/);assert.match(a,/changeForm/);assert.doesNotMatch(h+a+j,/supabase/i);assert.match(j,/api\/pilot\/me/);assert.match(j,/location.replace\('\/lamina-workspace.html'\)/);assert.match(j,/history.replaceState/);});
test('allow authenticated password change but no registration or administrative account changes',()=>{assert.equal(pilotRouteAllowed('/api/auth/change-password','POST'),true);for(const p of ['sign-up/email','change-email','delete-user','admin/create-user'])assert.equal(pilotRouteAllowed('/api/auth/'+p,'POST'),false);const a=read('worker/lamina-auth.mjs');assert.match(a,/getPilotSession\(request,env,ctx\)/);assert.match(a,/revokeOtherSessions:true/);assert.match(a,/Invalid origin/);});
