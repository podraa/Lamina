import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('sign-in normalizes only email and separates access rejection from provider rejection',()=>{
 const a=read('worker/lamina-auth.mjs');
 assert.match(a,/SIGN_IN_ACCESS_REJECTED/);
 assert.match(a,/SIGN_IN_PROVIDER_REJECTED',response.status/);
 assert.match(a,/JSON.stringify\(\{\.\.\.data,email\}\)/);
 assert.match(a,/SIGN_IN_HANDLER_FAILED/);
 assert.match(read('worker/lamina-registration.mjs'),/REGISTRATION_ACTIVATION_FAILED/);
 for(const l of a.split('\n').filter(x=>/console\..*SIGN_IN_/.test(x)))assert.doesNotMatch(l.slice(l.indexOf('console.')),/\b(password|email|data|body|request|hash|token)\b/i);
});
test('signup and login use email as credential identifier and provide local-only password visibility',()=>{
 const h=read('public/auth-pilot.html'),j=read('public/js/pages/auth-pilot.js');
 assert.match(h,/id="registerEmail" name="username" type="email" autocomplete="username"/);
 assert.match(h,/id="registerName" name="displayName" autocomplete="nickname"/);
 assert.match(h,/id="signInPassword" name="password" type="password" autocomplete="current-password"/);
 assert.match(h,/data-password-targets="registerPassword registerConfirm"/);
 assert.match(j,/toggle.checked\?'text':'password'/);
 assert.match(j,/password:\$\('signInPassword'\).value/);
});
