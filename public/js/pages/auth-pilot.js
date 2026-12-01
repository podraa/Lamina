/* Cloudflare Better Auth migration pilot, deliberately separate from legacy login. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const token = params.get('token');
  const error = params.get('error');
  // Token must not stay in history, be included in a referrer, or be logged.
  if (token || error) history.replaceState(null, '', location.pathname);
  if (token) {
    $('resetSection').hidden = false;
    $('requestSection').hidden = true;
  }
  if (error) $('message').textContent = 'This link was invalid or expired. Please request a new one.';
  async function call(path, payload) {
    const response = await fetch('/api/auth/' + path, {
      method:'POST', headers:{'content-type':'application/json'},
      credentials:'same-origin', body:JSON.stringify(payload)
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) throw new Error(data?.message || data?.error || `Request failed (${response.status})`);
    return data;
  }
  function message(text) { $('message').textContent = text; }
  async function submit(form, fn) {
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try { await fn(); } catch (err) { message(err.message || 'Could not complete request.'); }
    finally { btn.disabled = false; }
  }
  $('requestForm').addEventListener('submit', e => {
    e.preventDefault();
    submit(e.currentTarget, async () => {
      await call('request-password-reset', { email:$('email').value.trim() });
      message('If this email is enrolled for the pilot, a setup link will arrive shortly.');
    });
  });
  $('resetForm').addEventListener('submit', e => {
    e.preventDefault();
    submit(e.currentTarget, async () => {
      if (!token) throw new Error('A valid email link is required.');
      const password = $('newPassword').value;
      if (password.length < 12 || password !== $('confirmPassword').value) {
        throw new Error('Use at least 12 characters and matching passwords.');
      }
      await call('reset-password', { token, newPassword:password });
      $('resetForm').reset();
      $('resetSection').hidden = true;
      $('requestSection').hidden = false;
      message('Password set. Test signing in with your new Lamina password below.');
    });
  });
  $('signInForm').addEventListener('submit', e => {
    e.preventDefault();
    submit(e.currentTarget, async () => {
      const data = await call('sign-in/email', {
        email:$('signInEmail').value.trim(), password:$('signInPassword').value
      });
      $('signInPassword').value = '';
      $('signOut').hidden = false;
      message('Pilot sign-in succeeded for account ID: ' + (data?.user?.id || 'unknown'));
    });
  });
  $('signOut').addEventListener('click', async () => {
    try { await call('sign-out', {}); $('signOut').hidden = true; message('Signed out of pilot.'); }
    catch(e) { message(e.message || 'Could not sign out.'); }
  });
})();
