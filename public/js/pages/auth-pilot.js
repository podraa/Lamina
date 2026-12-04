(()=>{
'use strict';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),token=params.get('token'),error=params.get('error');
const mode=params.get('mode'),sections=['signInSection','requestSection','resetSection','accountSection','registerSection','verifySection'];
if(token||error)history.replaceState(null,'',location.pathname);
function show(section,title,intro){for(const toggle of document.querySelectorAll('[data-password-targets]')){toggle.checked=false;for(const id of toggle.dataset.passwordTargets.split(' '))$(id).type='password';}for(const id of sections)$(id).hidden=id!==section;$('pageTitle').textContent=title;$('intro').textContent=intro;}
function message(t){$('message').textContent=t;}
async function call(path,payload){
 const r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});let data={};try{data=await r.json();}catch{}
 if(!r.ok)throw Error(r.status===429?'Too many attempts. Please try again in 15 minutes.':data?.message||data?.error||'Request failed ('+r.status+')');return data;
}
function submit(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;message('');try{await fn();}catch(e){message(e.message||'Unable to complete request.');}finally{b.disabled=false;}});}
function password(a,b){const value=$(a).value;if(value.length<12||value.length>128||value!==$(b).value)throw Error('Use 12 to 128 characters and matching passwords.');return value;}
async function verified(){const r=await fetch('/api/pilot/me',{credentials:'same-origin',cache:'no-store'});if(!r.ok)return null;const data=await r.json();return data.identityMatchesLegacy?data:null;}
submit($('signInForm'),async()=>{await call('sign-in/email',{email:$('signInEmail').value.trim(),password:$('signInPassword').value});$('signInPassword').value='';const p=await verified();if(!p)throw Error('Account access could not be verified. Contact your league admin.');if(p.memberships?.some(x=>x.membershipStatus==='active'))location.replace('/lamina-workspace.html');else location.replace('/auth-pilot.html?mode=join');});
submit($('registerForm'),async()=>{await call('sign-up/email',{name:$('registerName').value.trim(),email:$('registerEmail').value.trim(),password:password('registerPassword','registerConfirm')});$('verifyEmail').value=$('registerEmail').value;$('registerForm').reset();show('verifySection','Verify your email','Check your inbox, then sign in.');message('Verification email requested. Check spam or resend if needed.');});
submit($('verifyForm'),async()=>{await call('send-verification-email',{email:$('verifyEmail').value.trim()});message('If this account is awaiting verification, a link will arrive shortly.');});
let selectedCode='';
async function joinCall(payload){const r=await fetch('/api/pilot/onboarding',{method:payload?'POST':'GET',credentials:'same-origin',headers:payload?{'content-type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined,cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Joining unavailable');return data;}
async function showMemberships(p){$('openLeagues').hidden=!(p.memberships||[]).some(x=>x.membershipStatus==='active');try{const data=await joinCall();$('joinStatus').textContent=data.memberships.map(x=>x.leagueName+': '+x.status+(x.franchiseName?' ('+x.franchiseName+')':'')).join(' · ')||'Enter a join code provided by your league admin.';}catch(e){$('joinStatus').textContent=e.message;}}
submit($('joinForm'),async()=>{const code=$('joinCode').value.trim(),data=await joinCall({action:'preview',code});selectedCode=code;$('joinLeagueName').textContent=data.leagueName;$('claimFranchise').replaceChildren(new Option('Membership only (no franchise)',''));for(const f of data.franchises)$('claimFranchise').append(new Option(f.name,f.id));$('claimForm').hidden=false;});
submit($('claimForm'),async()=>{const r=await joinCall({action:'join',code:selectedCode,franchiseId:$('claimFranchise').value||null});$('claimForm').hidden=true;message('Request submitted to '+r.leagueName+'. Your league admin must approve it.');await showMemberships(await verified());});
submit($('requestForm'),async()=>{await call('request-password-reset',{email:$('email').value.trim()});message('If this email belongs to an eligible account, a password link will arrive shortly. Check spam. Returning players should use their original league email. If no link arrives, contact your league admin.');});
submit($('resetForm'),async()=>{if(!token)throw Error('A valid password link is required.');await call('reset-password',{token,newPassword:password('newPassword','confirmPassword')});$('resetForm').reset();show('signInSection','Sign in','Your password has been set. Sign in below.');});
submit($('changeForm'),async()=>{await call('change-password',{currentPassword:$('currentPassword').value,newPassword:password('changePassword','changeConfirm')});$('changeForm').reset();message('Password changed. Other sessions have been signed out.');});
$('signOut').addEventListener('click',async()=>{try{await call('sign-out',{});location.replace('/');}catch(e){message(e.message);}});
async function initialise(){
 if(mode==='register'){show('registerSection','Create account','Register using a real email address.');return;}
 if(mode==='verify'){show('verifySection','Verify your email','Request another verification link.');return;}
 if(mode==='verified'&&!error){show('signInSection','Sign in','Email verification complete. Sign in to continue.');return;}
 if(token){show('resetSection','Set your password','Choose a new password for your Lamina account.');return;}
 if(error||mode==='recover'){show('requestSection','Set up or reset password','Request a secure link using your account email.');if(error)message('This link was invalid or expired. Request a new one.');return;}
 try{const p=await verified();if(p){show('accountSection','Account','Manage your account and password.');$('accountStatus').textContent=(p.memberships||[]).filter(x=>x.membershipStatus==='active').length+' active league memberships.';await showMemberships(p);}}catch{message('Account service unavailable. Try again.');}
}
for(const toggle of document.querySelectorAll('[data-password-targets]'))toggle.addEventListener('change',()=>{for(const id of toggle.dataset.passwordTargets.split(' '))$(id).type=toggle.checked?'text':'password';});
void initialise();
})();
