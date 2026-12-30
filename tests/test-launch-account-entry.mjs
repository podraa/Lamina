import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../public/js/pages/auth-pilot.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/auth-pilot.html',import.meta.url),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);

async function setup(search='',memberships=null,initialStorage={}){
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:false,value:'',textContent:'',handlers:{},disabled:false,
  addEventListener(event,handler){this.handlers[event]=handler;},setAttribute(name,value){this[name]=value;},removeAttribute(name){delete this[name];},
  querySelector(){return {disabled:false};},replaceChildren(){},append(){},reset(){}}]));
 const storage=new Map(Object.entries(initialStorage)),navigations=[];
 const location={search,href:'https://laminaapp.org/auth-pilot.html'+search,origin:'https://laminaapp.org',replace:url=>navigations.push(url)};
 let signedIn=memberships!==null;
 const context={URL,URLSearchParams,location,history:{replaceState(){}},sessionStorage:{
  getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
 },document:{getElementById:id=>elements[id],querySelectorAll:()=>[],createElement:()=>({append(){},addEventListener(){}})},
 fetch:async path=>{
  if(path==='/api/auth/sign-in/email'){signedIn=true;return {ok:true,json:async()=>({})};}
  if(path==='/api/pilot/me')return {ok:signedIn,json:async()=>({identityMatchesLegacy:true,memberships:memberships||[]})};
  if(path==='/api/pilot/onboarding')return {ok:true,json:async()=>({memberships:[]})};
  throw Error('Unexpected request: '+path);
 }};
 vm.runInNewContext(script,context);
 await new Promise(resolve=>setImmediate(resolve));
 return {elements,navigations,signIn:async()=>{elements.signInEmail.value='test@example.invalid';elements.signInPassword.value='test-password';await elements.signInForm.handlers.submit({preventDefault(){}});}};
}

test('expired verification links offer verification resend, not a password reset',async()=>{
 const {elements:e}=await setup('?mode=verified&error=TOKEN_EXPIRED');
 assert.equal(e.verifySection.hidden,false);
 assert.equal(e.requestSection.hidden,true);
 assert.match(e.message.textContent,/verification link was invalid or expired/i);
});
test('expired reset links still offer password recovery',async()=>{
 const {elements:e}=await setup('?error=INVALID_TOKEN');
 assert.equal(e.requestSection.hidden,false);
 assert.equal(e.verifySection.hidden,true);
});
test('successful email verification returns to sign-in',async()=>{
 const {elements:e}=await setup('?mode=verified');
 assert.equal(e.signInSection.hidden,false);
 assert.match(e.intro.textContent,/verification complete/i);
});
test('unaffiliated first login opens the league dashboard',async()=>{
 const first=await setup();
 await first.signIn();
 assert.deepEqual(first.navigations,['/lamina-leagues.html']);
 const signedIn=await setup('?mode=start',[]);
 assert.deepEqual(signedIn.navigations,['/lamina-leagues.html']);
});
test('explicit create and invitation intents survive sign-in',async()=>{
 const create=await setup('?mode=create');
 await create.signIn();
 assert.deepEqual(create.navigations,['/auth-pilot.html?mode=create']);
 const join=await setup('?mode=join&invite=example');
 await join.signIn();
 assert.deepEqual(join.navigations,['/auth-pilot.html?mode=join']);
 const {elements:e}=await setup('?mode=join&invite=example',[]);
 assert.equal(e.joinPanel.hidden,false);
 assert.equal(e.joinCode.value,'example');
});
test('existing members and pending applicants retain their respective routes',async()=>{
 const member=await setup('',[{membershipStatus:'active'}]);
 assert.deepEqual(member.navigations,['/lamina-leagues.html']);
 const pending=await setup('?mode=start',[{membershipStatus:'pending'}]);
 assert.deepEqual(pending.navigations,['/lamina-leagues.html']);
});

test('entry tabs follow the visible form and recovery is a separate view',async()=>{
 const register=await setup('?mode=register');
 assert.equal(register.elements.registerTab['aria-current'],'page');
 assert.equal(register.elements.signInTab['aria-current'],undefined);
 assert.equal(register.elements.entryTabs.hidden,false);
 const recovery=await setup('?mode=recover');
 assert.equal(recovery.elements.entryTabs.hidden,true);
 const verify=await setup('?mode=verified');
 assert.equal(verify.elements.signInTab['aria-current'],'page');
 assert.equal(verify.elements.registerTab['aria-current'],undefined);
});
test('league options clear stale intent and keep the create and join panels focused',async()=>{
 const start=await setup('?mode=start',[],{'lamina:entry:create':'1'});
 assert.deepEqual(start.navigations,['/lamina-leagues.html']);
 const creating=await setup('?mode=create',[]);
 assert.equal(creating.elements.createPanel.hidden,false);
 assert.equal(creating.elements.accountChoices.hidden,true);
 assert.equal(creating.elements.accountStepBack.hidden,false);
 const joining=await setup('?mode=join',[]);
 assert.equal(joining.elements.joinPanel.hidden,false);
 assert.equal(joining.elements.accountChoices.hidden,true);
 assert.equal(joining.elements.accountStepBack.hidden,false);
});

test('explicit account security route remains accessible without league membership',async()=>{const {elements:e,navigations}=await setup('?mode=account',[]);assert.equal(e.accountPassword.hidden,false);assert.equal(e.openLeagues.hidden,false);assert.deepEqual(navigations,[]);});
