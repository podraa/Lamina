/* Account preference transport: one write queue and one freshness boundary.
   D1 is authoritative. Expected account is a consistency check, not auth. */
(()=>{
 const SBL=window.SBL=window.SBL||{};
 function create({account,league,transport=fetch,onError=()=>{}}){
  let queue=Promise.resolve(),revision=0;
  const endpoint=id=>'/api/pilot/personal/preferences/'+encodeURIComponent(id);
  const current=(a,l)=>account()===a&&league()===l;
  const headers=a=>({'accept':'application/json','x-lamina-expected-account':a});
  async function decode(response){let x={};try{x=await response.json();}catch{}if(!response.ok)throw Error(x.error||'Preference request failed');return x;}
  function save(patch,id=league()){
   const a=account();
   if(!a||!id||id!==league())return Promise.reject(Error('Preference scope changed'));
   // Snapshot at edit time, not at the later point when the queue drains.
   const body=JSON.stringify(patch);revision++;
   const job=async()=>{
    if(account()!==a)throw Error('Account changed before preference save');
    const r=await transport(endpoint(id),{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{...headers(a),'content-type':'application/json'},body});
    const x=await decode(r);if(x.saved!==true)throw Error('Preference save not confirmed');
    return x;
   };
   const next=queue.then(job,job);queue=next.catch(()=>{});
   return next.catch(e=>{if(current(a,id))onError(e);throw e;});
  }
  async function read(id,view=''){
   const a=account(),v=revision;if(!a||!id||!current(a,id))return null;
   await queue;
   if(!current(a,id)||revision!==v)return null;
   const r=await transport(endpoint(id)+(view?'?view='+view:''),{method:'GET',credentials:'same-origin',cache:'no-store',headers:headers(a)});
   const x=await decode(r);
   return current(a,id)&&revision===v&&x.leagueId===id?x:null;
  }
  const load=(id=league())=>read(id);
  const loadSocial=(id=league())=>read(id,'social');
  const loadOwnProfile=(id=league())=>read(id,'own-profile');
  return {save,load,loadSocial,loadOwnProfile};
 }
 SBL.laminaPreferences={create};
})();

