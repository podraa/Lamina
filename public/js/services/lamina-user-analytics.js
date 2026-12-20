/* Site-admin dashboard: no raw browsing histories or private content. */
(function(global){
'use strict';
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const num=n=>Number(n||0).toLocaleString();
const duration=s=>{const m=Math.round(Number(s||0)/60);return m>=60?Math.floor(m/60)+'h '+m%60+'m':m+'m';};
function memberDetail(r){
 const item=node('details','ua-member-entry'),row=node('summary','ua-member');
 row.append(node('strong','',r.name),node('span','',num(r.days)+' active days'),node('span','',num(r.entries)+' entries'),node('span','',duration(r.seconds)),node('span','ua-chevron',''));
 const detail=node('div','ua-member-detail'),sections=Array.isArray(r.sections)?r.sections.slice().sort((a,b)=>Number(b.seconds)-Number(a.seconds)||Number(b.entries)-Number(a.entries)||a.label.localeCompare(b.label)):[];
 detail.append(node('h4','','Estimated visible time by section'));
 const total=sections.reduce((sum,x)=>sum+Math.max(0,Number(x.seconds)||0),0);
 for(const x of sections){const entry=node('div','ua-member-section'),line=node('div','ua-member-section-line'),seconds=Math.max(0,Number(x.seconds)||0),share=total?seconds/total*100:0;
  line.append(node('strong','',x.label),node('span','ua-member-section-time',(seconds>0&&seconds<60?seconds+'s':duration(seconds))+(total?' · '+Math.round(share)+'%':'')));
  const track=node('div','ua-track'),fill=node('div','ua-fill');fill.style.width=share+'%';track.setAttribute('aria-hidden','true');track.append(fill);
  entry.append(line,track,node('small','ua-note',num(x.entries)+' entries · '+num(x.days)+' active days'));detail.append(entry);
 }
 if(!sections.length)detail.append(node('p','ua-note','No section breakdown available. Refresh to retry.'));
 else if(!total)detail.append(node('p','ua-note','Visits were recorded, but there was not enough continuous visible time to estimate durations.'));
 item.append(row,detail);return item;
}
function dashboard(data){
 const root=node('div','ua-dashboard');
 const metrics=node('div','ua-metrics');
 for(const [label,value] of [['Active today',num(data.summary.dau)],['Active last 30 days',num(data.summary.mau)],['Active in selected period',num(data.summary.activeUsers)],['Page entries',num(data.summary.entries)],['Estimated visible time',duration(data.summary.seconds)]]){
  const x=node('div','ua-metric');x.append(node('span','',label),node('strong','',value));metrics.append(x);
 }root.append(metrics);
 const trend=node('section','ua-panel');trend.append(node('h3','','Daily active users'));
 const graph=node('div','ua-trend');graph.setAttribute('role','img');graph.setAttribute('aria-label','Daily active users: '+data.trend.map(r=>r.day+' '+r.users).join(', '));
 const max=Math.max(1,...data.trend.map(r=>r.users));
 for(const r of data.trend){const c=node('div','ua-day'),bar=node('div','ua-day-bar');bar.style.height=(r.users?Math.max(4,r.users/max*100):0)+'%';c.title=r.day+': '+r.users+' active';c.append(bar);graph.append(c);}trend.append(graph);
 const dates=node('div','ua-axis');dates.append(node('span','',data.start),node('span','',data.today));trend.append(dates);root.append(trend);
 const pages=node('section','ua-panel');pages.append(node('h3','','Page usage'));const peak=Math.max(1,...data.pages.map(r=>r.entries));
 for(const r of data.pages){const row=node('div','ua-page'),line=node('div','ua-page-line');line.append(node('strong','',r.label),node('span','',num(r.entries)+' entries · '+num(r.users)+' users · '+duration(r.seconds)));const track=node('div','ua-track'),fill=node('div','ua-fill');fill.style.width=(r.entries/peak*100)+'%';track.append(fill);row.append(line,track);pages.append(row);}
 if(!data.pages.length)pages.append(node('p','ua-note','No shared usage recorded for this period.'));root.append(pages);
 const people=node('section','ua-panel');people.append(node('h3','','Member activity'),node('p','ua-note','Select a member to see their time by section.'));const list=node('div','ua-members');
 for(const r of data.coaches)list.append(memberDetail(r));
 if(!data.coaches.length)list.append(node('p','ua-note','No participating members recorded.'));people.append(list);if(data.partial)people.append(node('p','ua-note','Showing the top 200 members by estimated visible time.'));root.append(people);
 return root;
}
function render(root,{league,valid,load}){
 const head=node('div','ua-heading'),title=node('div');title.append(node('h3','','User analytics'),node('p','ua-note','Selected league · activity sharing enabled · UTC dates'));
 const controls=node('div','ua-controls'),period=node('select');period.setAttribute('aria-label','Analytics period');
 for(const n of [7,30]){const o=node('option','',n+' days');o.value=String(n);period.append(o);}period.value='30';
 const refresh=node('button','small-button','Refresh');refresh.type='button';controls.append(period,refresh);head.append(title,controls);
 const status=node('p','ua-note');status.setAttribute('role','status');const body=node('div');root.append(head,status,body,node('p','ua-note','Estimates use visible page heartbeats. Brief visits and idle/background time may be missed or misestimated. Private/admin sections are excluded. No search terms, notes, ballots or individual clicks. Records expire after 90 days; activity sharing can be disabled at any time.'));
 let generation=0;
 async function paint(){if(!valid())return;const gen=++generation;status.textContent='Loading usage…';body.replaceChildren();try{const data=await load(Number(period.value));if(!valid()||gen!==generation)return;if(data.leagueId!==league)throw Error('Analytics scope check failed');if(!data.ready){status.textContent='Usage analytics storage is not installed. Apply migration 012 to begin collection.';return;}status.textContent=data.summary.activeUsers?'':'No shared activity recorded yet. Data begins after installation.';body.append(dashboard(data));}catch{if(valid()&&gen===generation)status.textContent='User analytics unavailable. Refresh to retry.';}}
 refresh.addEventListener('click',()=>void paint());period.addEventListener('change',()=>void paint());queueMicrotask(()=>void paint());
}
global.LaminaUserAnalytics={render,dashboard};
})(globalThis);
