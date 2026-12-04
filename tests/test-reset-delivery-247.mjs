import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordResetPayload,handlePilotAuth} from '../worker/lamina-auth.mjs';
test('reset payload uses canonical email and trusted callback only',()=>{
 assert.deepEqual(passwordResetPayload({email:'  USER@Example.COM ',redirectTo:'https://evil.test',token:'ignored'},'https://laminaapp.org'),{email:'user@example.com',redirectTo:'https://laminaapp.org/auth-pilot.html'});
 assert.equal(passwordResetPayload({email:42},'https://laminaapp.org').email,'');
});
test('ineligible account receives generic response without invoking Resend',async()=>{
 const env={AUTH_DB:{prepare(){return {bind(){return {all:async()=>({results:[]})}}}}},BETTER_AUTH_SECRET:'x'.repeat(48),AUTH_BASE_URL:'https://laminaapp.org',AUTH_PILOT_EMAIL:'pilot@example.test',AUTH_EMAIL_ENABLED:'true',RESEND_API_KEY:'test',RESEND_FROM:'Lamina <test@example.test>',LAMINA_MULTI_ACCOUNT_ENABLED:'true'};
 const req=new Request('https://laminaapp.org/api/auth/request-password-reset',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'unknown@example.test'})});
 const response=await handlePilotAuth(req,env,{waitUntil(){throw Error('Unexpected email task')}});
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:true});
});
