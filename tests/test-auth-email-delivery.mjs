import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../worker/lamina-auth.mjs', import.meta.url), 'utf8');

test('Better Auth deferred email tasks are passed to Cloudflare waitUntil', () => {
  assert.match(source, /backgroundTasks:\s*\{\s*handler:/);
  assert.match(source, /ctx\.waitUntil\(Promise\.resolve\(promise\)/);
  assert.match(source, /export async function handlePilotAuth\(request, env, ctx\)/);
  assert.match(source, /createPilotAuth\(env, ctx\)\.handler\(request\)/);
});

test('email tracing includes no addresses, tokens, links, or response body', () => {
  assert.match(source, /PASSWORD_RESET_EMAIL_CALLBACK/);
  assert.match(source, /RESEND_REQUEST_STARTED/);
  assert.match(source, /RESEND_HTTP_STATUS.*response\.status/);
  assert.doesNotMatch(source, /console\.(?:log|info|warn|error)\([^\n]*(?:userEmail|user\.email|\blink\b|\btoken\b|response\.text\(|response\.json\()/);
});

test('pilot scope and no-open-registration invariants are retained', () => {
  assert.match(source, /disableSignUp: true/);
  assert.match(source, /EMAIL_RECIPIENT_OUTSIDE_PILOT/);
  assert.match(source, /AUTH_PILOT_EMAIL\.trim\(\)\.toLowerCase\(\)/);
  assert.match(source, /WAITUNTIL_CONTEXT_UNAVAILABLE/);
});
