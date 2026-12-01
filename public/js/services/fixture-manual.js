/* CP4.187 - manually supplied fixture text parser. Read-only and deterministic. */
(function(){
  'use strict';
  window.SBL=window.SBL||{};
  function csvRow(line,sep){
    const cells=[];let curr='',quoted=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){
        if(quoted && line[i+1]==='"'){curr+='"';i++;}else quoted=!quoted;
      }else if(c===sep && !quoted){cells.push(curr.trim());curr='';}
      else curr+=c;
    }
    if(quoted)throw new Error('Unclosed quote in fixture text.');
    cells.push(curr.trim());return cells;
  }
  function parseText(input){
    const raw=String(input||'').trim();
    if(!raw)throw new Error('Paste a fixture or select a file.');
    const map=new Map();let current='Week 1',skipped=0,matched=0;
    for(const sourceLine of raw.split(/\r?\n/)){
      const line=sourceLine.trim();if(!line||/^#/.test(line))continue;
      const heading=line.match(/^(?:week|round|wk)\s*(\d+)\s*:?(?:\s+.*)?$/i);
      if(heading && !/[\t,|]/.test(line)){current=`Week ${Number(heading[1])}`;continue;}
      let cells=null;
      const delimiter=line.includes('\t')?'\t':(line.includes('|')?'|':',');
      if(line.includes(delimiter)) cells=csvRow(line,delimiter);
      const header=(cells||[]).map(v=>v.toLowerCase());
      if(header.includes('home') && header.includes('away'))continue;
      let week=current,home='',away='';
      if(cells && cells.length>=3 && /^(week\s*\d+|\d+)$/i.test(cells[0])){
        const n=Number((cells[0].match(/\d+/)||[])[0]);week=`Week ${n}`;home=cells[1];away=cells[2];
      }else if(cells && cells.length>=2){home=cells[0];away=cells[1];}
      else{
        const vs=line.match(/^(.+?)\s+v(?:s|ersus)?\.?\s+(.+)$/i);
        if(vs){home=vs[1].trim();away=vs[2].trim();}
      }
      if(!home || !away){skipped++;continue;}
      if(!map.has(week))map.set(week,[]);
      map.get(week).push({home,away});matched++;
    }
    if(!matched)throw new Error('No matches found. Use Week,Home,Away rows or Week headings with Team A vs Team B lines.');
    if(skipped)throw new Error(`${skipped} unrecognised/incomplete line(s). Import cancelled so no matches are silently omitted.`);
    return {rounds:[...map].map(([week,matches])=>({week,matches})),skipped};
  }
  window.SBL.fixtureManual={parseText};
})();
