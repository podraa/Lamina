(()=>{
'use strict';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),token=params.get('token'),error=params.get('error');
const mode=params.get('mode'),inviteKey='lamina:entry:invite',joinIntentKey='lamina:entry:join',createIntentKey='lamina:entry:create',sections=['signInSection','requestSection','resetSection','accountSection','registerSection','verifySection'];
const safeSession={get:k=>{try{return sessionStorage.getItem(k)||''}catch{return ''}},set:(k,v)=>{try{sessionStorage.setItem(k,v)}catch{}},remove:k=>{try{sessionStorage.removeItem(k)}catch{}}};
const suppliedInvite=params.get('invite')?.trim()||'';
if(suppliedInvite.length>=3&&suppliedInvite.length<=80){safeSession.set(inviteKey,suppliedInvite);safeSession.set(joinIntentKey,'1');}
if(mode==='join'||suppliedInvite){safeSession.set(joinIntentKey,'1');safeSession.remove(createIntentKey);}
if(mode==='create'){clearJoin();safeSession.set(createIntentKey,'1');}
if(mode==='start')clearIntent();
const wantsCreate=()=>safeSession.get(createIntentKey)==='1';
const invite=()=>safeSession.get(inviteKey);
const wantsJoin=()=>safeSession.get(joinIntentKey)==='1'||!!invite();
function clearJoin(){safeSession.remove(inviteKey);safeSession.remove(joinIntentKey);}
function clearIntent(){clearJoin();safeSession.remove(createIntentKey);}
if(token||error||params.has('invite')){const clean=new URL(location.href);for(const k of ['token','error','invite'])clean.searchParams.delete(k);history.replaceState(null,'',clean.pathname+clean.search);}

function show(section,title,intro){for(const toggle of document.querySelectorAll('[data-password-targets]')){toggle.checked=false;for(const id of toggle.dataset.passwordTargets.split(' '))$(id).type='password';}for(const id of sections)$(id).hidden=id!==section;$('entryTabs').hidden=!['signInSection','registerSection'].includes(section);for(const [id,target] of [['signInTab','signInSection'],['registerTab','registerSection']]){if(section===target)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');}$('pageTitle').textContent=title;$('intro').textContent=intro;}
function message(t){$('message').textContent=t;}
async function call(path,payload){
 const r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});let data={};try{data=await r.json();}catch{}
 if(!r.ok)throw Error(r.status===429?'Too many attempts. Please try again in 15 minutes.':data?.message||data?.error||'Request failed ('+r.status+')');return data;
}
function submit(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;message('');try{await fn();}catch(e){message(e.message||'Unable to complete request.');}finally{b.disabled=false;}});}
function password(a,b){const value=$(a).value;if(value.length<12||value.length>128||value!==$(b).value)throw Error('Use 12 to 128 characters and matching passwords.');return value;}
async function verified(){const r=await fetch('/api/pilot/me',{credentials:'same-origin',cache:'no-store'});if(!r.ok)return null;const data=await r.json();return data.identityMatchesLegacy?data:null;}
submit($('signInForm'),async()=>{await call('sign-in/email',{email:$('signInEmail').value.trim(),password:$('signInPassword').value});$('signInPassword').value='';const p=await verified();if(!p)throw Error('Account access could not be verified. Contact your league admin.');if(wantsCreate())location.replace('/auth-pilot.html?mode=create');else if(wantsJoin())location.replace('/auth-pilot.html?mode=join');else if(p.memberships?.some(x=>x.membershipStatus==='active'))location.replace('/lamina-workspace.html');else location.replace('/auth-pilot.html?mode=start');});
submit($('registerForm'),async()=>{await call('sign-up/email',{name:$('registerName').value.trim(),email:$('registerEmail').value.trim(),password:password('registerPassword','registerConfirm')});$('verifyEmail').value=$('registerEmail').value;$('registerForm').reset();show('verifySection','Verify your email','Check your inbox, then sign in.');message('Verification email requested. Check spam or resend if needed.');});
submit($('verifyForm'),async()=>{await call('send-verification-email',{email:$('verifyEmail').value.trim()});message('If this account is awaiting verification, a link will arrive shortly.');});
let selectedCode='';
async function joinCall(payload){const r=await fetch('/api/pilot/onboarding',{method:payload?'POST':'GET',credentials:'same-origin',headers:payload?{'content-type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined,cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Joining unavailable');return data;}
async function showMemberships(p){$('openLeagues').hidden=!(p?.memberships||[]).some(x=>x.membershipStatus==='active');const list=$('membershipList');list.replaceChildren();try{const data=await joinCall();$('joinStatus').textContent='Enter the code from your commissioner, or open their invitation link.';for(const m of data.memberships||[]){const item=document.createElement('div');item.className='entry-membership';const name=document.createElement('strong');name.textContent=m.leagueName;const status=document.createElement('small');status.textContent=(m.status==='pending'?'Awaiting commissioner approval':m.status==='active'?'Access approved':m.status==='rejected'?'Request not approved':m.status)+(m.franchiseName?' · '+m.franchiseName:'');item.append(name,status);if(m.status==='active'){const open=document.createElement('a');open.className='entry-button secondary';open.href='/lamina-workspace.html?league='+encodeURIComponent(m.leagueId)+'&view=my-team';open.textContent='Open league';open.addEventListener('click',clearIntent);item.append(open);}list.append(item);}}catch(e){$('joinStatus').textContent=e.message;}}
let creationRequest=null,creationInput='';
submit($('createLeagueForm'),async()=>{
 const name=$('createLeagueName').value.trim(),description=$('createLeagueDescription').value.trim(),input=JSON.stringify([name,description]);
 if(!creationRequest||creationInput!==input){creationRequest=crypto.randomUUID();creationInput=input;}
 const r=await joinCall({action:'create',requestId:creationRequest,name,description});
 if(!r.saved||typeof r.joinCode!=='string'||typeof r.leagueId!=='string')throw Error('League creation could not be confirmed.');
 clearIntent();$('createLeagueForm').hidden=true;$('createdLeague').hidden=false;
 const url=new URL('/auth-pilot.html',location.origin);url.searchParams.set('mode','join');url.searchParams.set('invite',r.joinCode);$('createdInvite').value=url.href;
 $('openCreatedLeague').href='/lamina-workspace.html?league='+encodeURIComponent(r.leagueId)+'&view=admin';
 message('Your league is ready. Invite coaches and configure your first season.');
});
$('copyInvite').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('createdInvite').value);message('Invitation copied.');}catch{$('createdInvite').select();message('Select and copy the invitation link.');}});
submit($('joinForm'),async()=>{selectedCode='';$('claimForm').hidden=true;const code=$('joinCode').value.trim(),data=await joinCall({action:'preview',code});selectedCode=code;$('joinLeagueName').textContent=data.leagueName;$('claimFranchise').replaceChildren(new Option('Membership only (no franchise)',''));for(const f of data.franchises)$('claimFranchise').append(new Option(f.name,f.id));$('claimForm').hidden=false;});
submit($('claimForm'),async()=>{if(!selectedCode||$('joinCode').value.trim()!==selectedCode)throw Error('Find your league again before submitting.');const r=await joinCall({action:'join',code:selectedCode,franchiseId:$('claimFranchise').value||null});clearJoin();$('claimForm').hidden=true;message('Request submitted to '+r.leagueName+'. Your league admin must approve it.');await showMemberships(await verified());});
submit($('requestForm'),async()=>{await call('request-password-reset',{email:$('email').value.trim()});message('If this email belongs to an eligible account, a password link will arrive shortly. Check spam. Returning players should use their original league email. If no link arrives, contact your league admin.');});
submit($('resetForm'),async()=>{if(!token)throw Error('A valid password link is required.');await call('reset-password',{token,newPassword:password('newPassword','confirmPassword')});$('resetForm').reset();show('signInSection','Sign in','Your password has been set. Sign in below.');});
submit($('changeForm'),async()=>{await call('change-password',{currentPassword:$('currentPassword').value,newPassword:password('changePassword','changeConfirm')});$('changeForm').reset();message('Password changed. Other sessions have been signed out.');});
$('signOut').addEventListener('click',async()=>{try{await call('sign-out',{});clearIntent();location.replace('/');}catch(e){message(e.message);}});
async function initialise(){
 if(mode==='register'){show('registerSection','Create account',wantsCreate()?'Create your account to start a league.':wantsJoin()?'Create your account to join your league.':'Use an email address you can verify.');return;}
 if(mode==='verify'){show('verifySection','Verify your email','Request another verification link.');return;}
 if(mode==='verified'){if(error){show('verifySection','Verify your email','Request another verification link.');message('This verification link was invalid or expired. Request a new one below.');}else show('signInSection','Sign in','Email verification complete. Sign in to continue.');return;}
 if(token){show('resetSection','Set your password','Choose a new password for your Lamina account.');return;}
 if(error||mode==='recover'){show('requestSection','Set up or reset password','Request a secure link using your account email.');if(error)message('This link was invalid or expired. Request a new one.');return;}
 try{const p=await verified();if(p){const creating=wantsCreate(),joining=!creating&&wantsJoin(),starting=!creating&&!joining&&!(p.memberships||[]).length;show('accountSection',creating?'Create a league':joining?'Join a league':starting?'Get started':'Account',creating?'Start a new league.':joining?'Find your league and request access.':starting?'Create your own league or join one using an invitation.':'Manage your memberships and account.');$('createPanel').hidden=!creating;$('joinPanel').hidden=creating||starting;$('accountPassword').hidden=joining||creating||starting;$('accountChoices').hidden=creating||joining;$('accountStepBack').hidden=!creating&&!joining;const active=(p.memberships||[]).filter(x=>x.membershipStatus==='active').length;$('accountStatus').hidden=!active;$('accountStatus').textContent=active+' active league '+(active===1?'membership.':'memberships.');$('joinCode').value=invite();await showMemberships(p);}else if(wantsCreate()){show('signInSection','Sign in','Sign in or create an account to start your league.');}else if(wantsJoin()){show('signInSection','Sign in','Sign in or create an account to join your league.');}}catch{message('Account service unavailable. Try again.');}
}
$('openLeagues').addEventListener('click',clearIntent);
$('joinCode').addEventListener('input',()=>{selectedCode='';$('claimForm').hidden=true;});
for(const toggle of document.querySelectorAll('[data-password-targets]'))toggle.addEventListener('change',()=>{for(const id of toggle.dataset.passwordTargets.split(' '))$(id).type=toggle.checked?'text':'password';});
void initialise();
})();
