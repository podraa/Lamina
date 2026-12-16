// Showdown may repeat player announcements or emit an empty name when a player leaves.
// Match the reviewed parser's handling of empty announcements, but reject conflicting identities.
export function achievementPlayers(rows){
 const players=new Map();
 for(const r of rows){
  if(r[0]!=='player'||!['p1','p2'].includes(r[1])||typeof r[2]!=='string'||!r[2].trim())continue;
  const name=r[2].trim();
  if(players.has(r[1])&&players.get(r[1])!==name)return null;
  players.set(r[1],name);
 }
 if(players.size!==2||new Set([...players.values()].map(n=>n.toLowerCase())).size!==2)return null;
 return Object.fromEntries(players);
}
