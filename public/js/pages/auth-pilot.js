(()=>{
'use strict';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),token=params.get('token'),error=params.get('error');
const mode=params.get('mode'),sections=['signInSection','requestSection','resetSection','accountSection'];
if(token||error)history.replaceState(null,'',location.pathname);
function show(section,title,intro){for(const id of sections)$(id).hidden=id!==section;$('pageTitle').textContent=title;$('intro').textContent=intro;}
function message(t){$('message').textContent=t;}
async function call(path,payload){
 const r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});let data={};try{data=await r.json();}catch{}
 if(!r.ok)throw Error(data?.message||data?.error||'Request failed ('+r.status+')');return data;
}
function submit(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;message('');try{await fn();}catch(e){message(e.message||'Unable to complete request.');}finally{b.disabled=false;}});}
function password(a,b){const value=$(a).value;if(value.length<12||value.length>128||value!==$(b).value)throw Error('Use 12 to 128 characters and matching passwords.');return value;}
async function verified(){const r=await fetch('/api/pilot/me',{credentials:'same-origin',cache:'no-store'});if(!r.ok)return null;const data=await r.json();return data.identityMatchesLegacy?data:null;}
submit($('signInForm'),async()=>{await call('sign-in/email',{email:$('signInEmail').value.trim(),password:$('signInPassword').value});$('signInPassword').value='';if(!await verified())throw Error('Account access could not be verified. Contact your league admin.');location.replace('/lamina-workspace.html');});
submit($('requestForm'),async()=>{await call('request-password-reset',{email:$('email').value.trim()});message('If this email is activated, a secure password link will arrive shortly. Check your spam folder too.');});
submit($('resetForm'),async()=>{if(!token)throw Error('A valid password link is required.');await call('reset-password',{token,newPassword:password('newPassword','confirmPassword')});$('resetForm').reset();show('signInSection','Sign in','Your password has been set. Sign in below.');});
submit($('changeForm'),async()=>{await call('change-password',{currentPassword:$('currentPassword').value,newPassword:password('changePassword','changeConfirm')});$('changeForm').reset();message('Password changed. Other sessions have been signed out.');});
$('signOut').addEventListener('click',async()=>{try{await call('sign-out',{});location.replace('/');}catch(e){message(e.message);}});
async function initialise(){
 if(token){show('resetSection','Set your password','Choose a new password for your Lamina account.');return;}
 if(error||mode==='recover'){show('requestSection','Set up or reset password','Request a secure link using your account email.');if(error)message('This link was invalid or expired. Request a new one.');return;}
 try{const p=await verified();if(p){show('accountSection','Account','Manage your account and password.');$('accountStatus').textContent=(p.memberships||[]).filter(x=>x.membershipStatus==='active').length+' active league memberships.';}}catch{message('Account service unavailable. Try again.');}
}
void initialise();
})();
