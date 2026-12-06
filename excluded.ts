// Presentation-only coverage of records removed from the 4835bb3 board.
// This module runs AFTER the frozen candidate model and farm builders.
type RecordRow = Record<string, any>;
function wasLegacyCandidate(row: RecordRow): boolean {
 const identity=`${row.name??''} ${row.slug??''} ${row.symbol??''}`;
 return !(/\b(staked|staking|wrapped|restaked|derivative)\b/i.test(identity)
  || /\bv\d+\b/i.test(identity) || /cex|exchange/i.test(String(row.category??''))
  || (typeof row.mcap_usd==='number' && Number.isFinite(row.mcap_usd) && row.mcap_usd>0)
  || String(row.gecko_id??'').trim() || String(row.symbol??'').trim())
  && typeof row.tvl_usd==='number' && Number.isFinite(row.tvl_usd) && row.tvl_usd>0;
}
export function buildExcludedCoverage(snapshot: RecordRow, radar: RecordRow) {
 const candidates=new Set(radar.rows.map((r:RecordRow)=>r.slug));
 const audits=new Map<string,RecordRow>(radar.audit.states.map((r:RecordRow)=>[r.slug,r]));
 const excluded_rows=snapshot.protocols.filter((r:RecordRow)=>!candidates.has(r.slug) && wasLegacyCandidate(r)).map((r:RecordRow)=>{
  const audit=audits.get(r.slug);
  if(!audit || !['exchange','other-excluded'].includes(audit.state) || !audit.reasons?.length)throw new Error('Missing exclusion audit for '+r.slug);
  const prefix=['binance','coinbase','bybit','kraken','bitget','okx','bitfinex','gemini'].find(p=>String(r.name).toLowerCase().startsWith(p));
  return {slug:r.slug,name:r.name,category:r.category,chains:[...r.chains],tvl_usd:r.tvl_usd,state:audit.state,reasons:[...audit.reasons],exclusion_evidence:prefix?{exchange_prefix:prefix}:{category:r.category},candidate:false};
 }).sort((a:RecordRow,b:RecordRow)=>b.tvl_usd-a.tvl_usd || a.slug.localeCompare(b.slug));
 return {excluded_rows,coverage:{candidate_rows:radar.rows.length,excluded_rows:excluded_rows.length,total_rows:radar.rows.length+excluded_rows.length,baseline_commit:'8160323'}};
}
