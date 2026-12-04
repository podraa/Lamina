import test from 'node:test';import assert from 'node:assert/strict';
import {deliveryConfigurationFailures,sendCloudflareAccountEmail} from '../worker/lamina-auth.mjs';
test('Cloudflare requires its binding, not a Resend API key',()=>{
 const env={AUTH_EMAIL_ENABLED:'true',AUTH_EMAIL_PROVIDER:'cloudflare'};
 assert.deepEqual(deliveryConfigurationFailures(env),['CLOUDFLARE_EMAIL_BINDING_MISSING']);
 assert.deepEqual(deliveryConfigurationFailures({...env,AUTH_EMAIL:{send(){}}}),[]);
 assert.deepEqual(deliveryConfigurationFailures({AUTH_EMAIL_ENABLED:'true'}),['RESEND_API_KEY_MISSING','RESEND_FROM_MISSING']);
});
test('native transport sends one account message to the specified recipient',async()=>{
 let sent;
 const env={AUTH_EMAIL:{async send(message){sent=message;return {messageId:'test'};}}};
 assert.equal((await sendCloudflareAccountEmail(env,'member@example.test','https://laminaapp.org/reset-test')).messageId,'test');
 assert.deepEqual(sent.from,{email:'accounts@laminaapp.org',name:'Lamina'});
 assert.equal(sent.to,'member@example.test');
 assert.match(sent.text,/https:\/\/laminaapp.org\/reset-test/);
 assert.match(sent.subject,/password/);
 await sendCloudflareAccountEmail(env,'member@example.test','https://laminaapp.org/verify-test',true);
 assert.match(sent.subject,/Verify/);
});
