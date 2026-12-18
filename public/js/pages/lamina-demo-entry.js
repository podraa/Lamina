// A withdrawn demo must not leave a dead link on the landing page.
(async()=>{
 const link=document.getElementById('publicDemoLink');
 if(!link)return;
 try{const result=await fetch('/api/public/demo',{method:'HEAD',credentials:'omit',cache:'no-store'});link.hidden=!result.ok;}catch{}
})();
