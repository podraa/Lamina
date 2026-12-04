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
      if(cells && cells.length===3 && /^(week\s*\d+|\d+)$/i.test(cells[0])){
        const n=Number((cells[0].match(/\d+/)||[])[0]);week=`Week ${n}`;home=cells[1];away=cells[2];
      }else if(cells && cells.length===2){home=cells[0];away=cells[1];}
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
  function parseWorkbook(wb,XLSX){
    const name=wb.SheetNames.find(x=>/fixture|schedule/i.test(x))||wb.SheetNames[0];
    if(!name)throw Error('Workbook has no worksheets.');
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:'',blankrows:true});
    const cell=x=>String(x??'').trim(),quote=x=>'"'+cell(x).replaceAll('"','""')+'"';
    const header=rows.findIndex(r=>r.some(x=>/^(home|home team|team a)$/i.test(cell(x)))&&r.some(x=>/^(away|away team|team b)$/i.test(cell(x))));
    if(header>=0){
      const cols=rows[header].map(x=>cell(x).toLowerCase()),h=cols.findIndex(x=>/^(home|home team|team a)$/.test(x)),a=cols.findIndex(x=>/^(away|away team|team b)$/.test(x)),w=cols.findIndex(x=>/^(week|round|wk)$/.test(x));
      let week='Week 1';const lines=[];
      for(const row of rows.slice(header+1)){if(w>=0&&cell(row[w]))week=cell(row[w]);if(!cell(row[h])&&!cell(row[a]))continue;if(!cell(row[h])||!cell(row[a]))throw Error('Incomplete fixture row.');lines.push([week,row[h],row[a]].map(quote).join(','));}
      return parseText(lines.join('\n'));
    }
    const anchors=[];rows.forEach((row,i)=>row.forEach((v,j)=>{const x=cell(v).match(/^week\s*(\d+)\b/i);if(x)anchors.push({i,j,week:'Week '+Number(x[1])});}));
    const lines=[];
    for(const block of anchors){
      for(let i=block.i+1;i<rows.length;i++){
        const row=rows[i],home=cell(row[block.j]),vs=cell(row[block.j+1]),away=cell(row[block.j+2]);
        if(/^week\s*\d+\b/i.test(home))break;
        if(!home&&!vs&&!away)continue;
        if(/^v(?:s|ersus)?\.?$/i.test(vs)){if(!home||!away)throw Error('Incomplete matchup in '+block.week);lines.push([block.week,home,away].map(quote).join(','));}
      }
    }
    if(!lines.length)throw Error('No fixture found. Use Week/Home/Away columns or Week blocks with VS between franchises.');
    const parsed=parseText(lines.join('\n'));parsed.rounds.sort((a,b)=>Number(a.week.match(/\d+/)[0])-Number(b.week.match(/\d+/)[0]));return parsed;
  }
  window.SBL.fixtureManual={parseText,parseWorkbook};
})();
