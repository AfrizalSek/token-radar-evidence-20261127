export function validateBoard(rows:any[],snapshot:any):string|null {
  if (!Array.isArray(rows)||rows.length<100||rows.length>4000) return 'board count outside 100–4000';
  const universe=new Set(snapshot.protocols.map((p:any)=>p.slug));
  const seen=new Set<string>(),ranked=[...rows].sort((a,b)=>a.rank-b.rank);
  for(let i=0;i<ranked.length;i++){
    const r=ranked[i];
    if(!universe.has(r.slug))return 'unknown slug '+r.slug;
    if(seen.has(r.slug))return 'duplicate slug '+r.slug;
    seen.add(r.slug);
    if(typeof r.name!=='string'||!r.name.trim())return 'empty name';
    if(r.rank!==i+1)return 'noncontiguous rank';
    if(!Number.isSafeInteger(r.implied_value_usd)||r.implied_value_usd<=0||r.implied_value_usd>1e14)return 'invalid value';
    if(i>0 && r.implied_value_usd>ranked[i-1].implied_value_usd)return 'not sorted by value';
    if(!Array.isArray(r.farm_steps)||r.farm_steps.length<3||r.farm_steps.length>12||r.farm_steps.some((s:any)=>typeof s!=='string'||s.trim().length<20||s.trim().length>600))return 'invalid farm steps '+r.slug;
  }
  if(new Set(rows.map(r=>r.implied_value_usd)).size<2)return 'constant values';
  if(snapshot.watchlist.some((s:string)=>!seen.has(s)))return 'missing watchlist row';
  return null;
}
