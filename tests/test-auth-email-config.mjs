import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../worker/lamina-auth.mjs', import.meta.url), 'utf8');

test('safe diagnostics name individual email configuration failures', () => {
  for (const label of ['AUTH_EMAIL_ENABLED_NOT_TRUE', 'RESEND_API_KEY_MISSING', 'RESEND_FROM_MISSING']) {
    assert.ok(source.includes(label), `Missing ${label}`);
  }
  assert.match(source, /EMAIL_DELIVERY_CONFIG_MISSING:.*failedDeliveryChecks\.join/);
});

test('reset request rejects missing delivery configuration before minting tokens', () => {
  assert.match(source, /url\.pathname === '\/api\/auth\/request-password-reset'\) \{\s*const failedDeliveryChecks = deliveryConfigurationFailures\(env\);/);
  assert.match(source, /json\(503, \{ error: 'Password recovery delivery unavailable' \}\)/);
  assert.ok(source.indexOf('Password recovery delivery unavailable') < source.indexOf('createPilotAuth(env, ctx).handler(request)'));
});

test('no email provider secrets or recipient values are written to logs', () => {
  assert.doesNotMatch(source, /console\.(?:info|error|warn|log)\([^\n]*(?:env\.RESEND_API_KEY|env\.RESEND_FROM|env\.AUTH_PILOT_EMAIL|userEmail|user\.email|\blink\b)/);
  assert.match(source, /if \(userEmail\.toLowerCase\(\) !== env\.AUTH_PILOT_EMAIL\.trim\(\)\.toLowerCase\(\)\)/);
  assert.match(source, /ctx\.waitUntil\(Promise\.resolve\(promise\)/);
});
