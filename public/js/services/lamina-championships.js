(function(global){
'use strict';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const seasonNumber=name=>{const m=String(name||'').match(/\bseason[\s_-]*(\d{1,4})(?!\d)/i);return m?Number(m[1]):null;};
const bannerId=season=>{const s=String(season||'').trim().toLowerCase(),n=seasonNumber(s);return n>0?'champion-season-'+n:'champion-trophy-'+Array.from(s,c=>c.codePointAt(0).toString(16).padStart(6,'0')).join('');};
const isSeasonBanner=id=>typeof id==='string'&&(/^champion-season-[1-9][0-9]{0,3}$/.test(id)||/^champion-trophy-(?:[a-f0-9]{6}){1,160}$/.test(id));
const hash=s=>Array.from(String(s||'')).reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,0);
const names=['Pioneer','Crown','Aegis','Prism','Solstice','Laurel','Sovereign','Obsidian','Tempest','Radiance','Citadel','Eclipse','Zenith','Aurora','Ascendant','Legacy'];
function awards(input){
 const seen=new Set();return (Array.isArray(input)?input:[]).filter(c=>typeof c?.season==='string'&&c.season.length>0&&!seen.has(c.season.toLowerCase())&&seen.add(c.season.toLowerCase())).sort((a,b)=>(seasonNumber(b.season)??0)-(seasonNumber(a.season)??0)||b.season.localeCompare(a.season));
}
function design(season){const n=seasonNumber(season),index=n&&n>0?(n-1)%16:hash(season)%16;return {index,label:n===null?'◆':String(n),name:names[index],edition:n&&n>16?Math.floor((n-1)/16):0};}
function artwork(award,{mini=false}={}){
 const d=design(award.season),art=el('span','championship-art'+(mini?' championship-art-mini':''));
 art.dataset.design=String(d.index);if(d.edition){const hue=(d.index*29+d.edition*47)%360;art.style.setProperty('--metal','hsl('+hue+' 44% 66%)');art.style.setProperty('--shine','hsl('+hue+' 55% 90%)');art.style.setProperty('--dark','hsl('+hue+' 35% 30%)');}art.setAttribute('aria-hidden','true');
 const sculpture=el('span','championship-sculpture');
 for(const part of ['halo','wing left','wing right','crown','body','jewel','stem','foot','base'])sculpture.append(el('i','championship-'+part));
 sculpture.append(el('span','championship-engraving',d.label));art.append(sculpture);
 const image=el('img','championship-atlas-image');image.alt='';image.decoding='async';image.style.left=(-100*(d.index%4))+'%';image.style.top=(-100*Math.floor(d.index/4))+'%';
 if(d.edition)image.style.filter='hue-rotate('+((d.edition*47)%360)+'deg)';
 image.addEventListener('load',()=>art.classList.add('championship-art-loaded'));image.src='/assets/cosmetics/championships/trophy-atlas.webp';art.append(image);
 return art;
}
function trophy(award,{compact=false}={}){
 const d=design(award.season),item=el('article','championship-trophy'+(compact?' championship-trophy-compact':''));
 item.dataset.season=award.season;item.title=(award.trophyName?award.trophyName+' · ':'')+award.season+' champion'+(award.franchise?' · '+award.franchise:'');
 item.append(artwork(award),el('strong','championship-trophy-season',award.season));
 if(!compact){item.append(el('span','championship-trophy-name',award.trophyName||d.name),el('small','championship-trophy-team',award.franchise||'League champion'));}
 return item;
}
function rail(input,{compact=false,limit=Infinity,heading=false}={}){
 const list=awards(input);if(!list.length)return null;
 const root=el('section','championship-rail'+(compact?' championship-rail-compact':''));
 if(heading)root.append(el('h3','',list.length===1?'Championship trophy':'Championship collection'));
 const grid=el('div','championship-collection');for(const c of list.slice(0,limit))grid.append(trophy(c,{compact}));
 if(list.length>limit)grid.append(el('span','championship-more','+'+(list.length-limit)));
 root.append(grid);return root;
}
function mark(input){
 const list=awards(input);if(!list.length)return null;
 const badge=el('span','championship-honour-mark');badge.setAttribute('role','img');
 const title=global.LaminaCosmeticCopy?.label('honour.champion.name','Champion')||'Champion';
 const label=list.length===1?title+' · '+list[0].season+(list[0].trophyName?' · '+list[0].trophyName:''):title+' · '+list.length+' championships: '+list.map(c=>c.season+(c.trophyName?' ('+c.trophyName+')':'')).join(', ');
 badge.title=label;badge.setAttribute('aria-label',label);
 for(const award of list.slice(0,2))badge.append(artwork(award,{mini:true}));
 if(list.length>2)badge.append(el('span','championship-honour-count','+'+(list.length-2)));
 return badge;
}
function decorate(node,input){const badge=mark(input);if(badge){node.classList.add('champion-identity-inline');node.append(badge);}return node;}
function frame(node,input){const list=awards(input);if(list.length){node.classList.add('champion-honour-border');node.dataset.championshipCount=String(list.length);}return node;}
global.LaminaChampionships={awards,design,bannerId,isSeasonBanner,artwork,trophy,rail,mark,decorate,frame};
})(globalThis);
