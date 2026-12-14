// Compare complete, identically scoped and ordered rankings.
(function(root){
  function movement(current, previous, identity, score){
    function ranks(rows){
      const result=new Map();
      let rank=0, last;
      rows.forEach((row,i)=>{
        const key=identity(row), value=score(row);
        if(result.has(key))throw new Error('Duplicate ranking identity');
        if(i===0||value!==last)rank=i+1;
        result.set(key,rank);last=value;
      });
      return result;
    }
    const now=ranks(current), before=ranks(previous);
    return new Map([...now].map(([key,rank])=>[key,{rank,delta:before.has(key)?before.get(key)-rank:null}]));
  }
  root.LaminaRankMovement={movement};
})(globalThis);
