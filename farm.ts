// All costs and reward allocations below are declared scenarios, never observed quotes.
export const FARM_ASSUMPTIONS = Object.freeze({capital_usd:500,apr:0.08,days:14,hours:2,transactions:4,allocation:0.02,wallet_share:0.000001,start:'2026-11-28'});
const GAS_USD:Record<string,number>={Ethereum:2,Base:0.05,Arbitrum:0.08,Optimism:0.06,Solana:0.01,Polygon:0.03,BSC:0.08,Avalanche:0.08,Sui:0.03,Aptos:0.03,Hyperliquid:0.1};
const RESEARCH_ONLY_PLANS:Record<string,string>=Object.freeze({
  'risk curators':'Check official materials for whether curator scope, delegated allocation authority and withdrawal constraints are documented; read-only, and do not deposit or delegate capital unless terms and authorization are verified.',
  'onchain capital allocator':'Check official materials for the documented mandate, allocation permissions and withdrawal controls; remain read-only and do not deposit or delegate unless controls and authorization are verified.',
  'basis trading':'Research-only: check official materials for the described basis exposure and, where applicable, funding/borrow costs, collateral/liquidation risks and unwind paths; do not open a leveraged position.',
  'prediction market':'Research-only: check official materials for market resolution rules, the resolution source, liquidity/exit constraints and jurisdictional eligibility; do not place a wager.',
  'insurance':'Research-only: check any documented coverage triggers, exclusions, required evidence and claim process; do not underwrite or purchase coverage.'
});
export function buildFarm(row:any) {
  if (!row?.slug || !row?.name) throw new Error('Farm protocol identity is required');
  const a=FARM_ASSUMPTIONS;
  const alternatives=(row.chains.length?row.chains:['Unspecified']).map((chain:string)=>{
    const gas_per_tx_usd=GAS_USD[chain]??1;
    const gas_usd=gas_per_tx_usd*a.transactions;
    const fees_usd=a.capital_usd*0.001; // one 10 bps interaction allowance; not an observed protocol fee
    const capital_charge_usd=a.capital_usd*a.apr*a.days/365;
    const total_cost_usd=gas_usd+fees_usd+capital_charge_usd;
    const assumed_reward_usd=row.implied_value_usd*a.allocation*a.wallet_share*row.odds.estimate;
    return {chain,gas_per_tx_usd,gas_usd,fees_usd,hours:a.hours,capital_usd:a.capital_usd,capital_charge_usd,total_cost_usd,assumed_reward_usd,net_usd:assumed_reward_usd-total_cost_usd,net_per_hour_usd:(assumed_reward_usd-total_cost_usd)/a.hours,
      net_low_usd:row.value_low*a.allocation*a.wallet_share*row.odds.low-total_cost_usd,
      net_high_usd:row.value_high*a.allocation*a.wallet_share*row.odds.high-total_cost_usd,
      zero_reward_net_usd:-total_cost_usd,zero_reward_net_per_hour_usd:-total_cost_usd/a.hours,
      known_gas_scenario:Object.hasOwn(GAS_USD,chain)};
  }).sort((x:any,y:any)=>x.total_cost_usd-y.total_cost_usd || x.chain.localeCompare(y.chain));
  const best=alternatives[0];
  const category=row.category??'Unknown', categoryKey=String(category).toLowerCase();
  const researchOnly=Object.hasOwn(RESEARCH_ONLY_PLANS,categoryKey);
  const mechanism=RESEARCH_ONLY_PLANS[categoryKey]??(/Lending|CDP/i.test(category)?'Supply a small approved asset only after checking withdrawals; do not borrow or use leverage.':/Dex|AMM/i.test(category)?'Test one small spot swap; avoid LP exposure until pool risk and impermanent loss are understood.':/Yield|Farm|Vault/i.test(category)?'Test a small unlevered vault deposit and withdrawal only after checking strategy and lockup.':/Derivatives|Perpetual/i.test(category)?'Use read-only market research or a documented testnet; do not place a leveraged real-money trade.':/RWA|Credit/i.test(category)?'Check legal eligibility and redemption terms first; do not deposit into a restricted credit product.':'Verify an official documented interaction and redemption path first; if none is confirmed, remain research-only.');
  const schedule=[{date:a.start,action:`Research ${row.name} on ${best.chain}: verify official contracts, token record, eligibility and protocol mechanism (45 minutes).`},
    {date:'2026-11-29',action:`${researchOnly?'Research-only checkpoint':'Conditional dry-run'}: ${mechanism} User authorization required before any capital deployment (30 minutes).`},
    {date:'2026-12-05',action:'Review balances, fees, unlock conditions and risk; no repeated transactions solely for hypothetical points (15 minutes).'},
    {date:'2026-12-12',action:'If a permitted deposit was made, withdraw, revoke allowances, reconcile receipts and stop; never assume a token allocation (30 minutes).'}];
  const assumptions='Scenario only, not a forecast: 2% hypothetical token allocation × 0.000001 wallet share × cross-sectional token-record proxy. No announced eligibility or allocation is inferred. 500 USD capital, 8% annual charge, 14 days, 2 hours, 4 transactions, 10 bps fee allowance. Gas per transaction is a budget assumption, not a quote; unknown chains use 1 USD/tx. Principal loss, slippage, taxes and bridging excluded; no bridge assumed. Zero-reward case is the base case. Value/odds envelopes are sensitivity bounds, not joint predictive coverage. Verify live facts before acting.';
  const farm={...best,alternatives,schedule,assumptions,parameters:a,mechanism,verdict:'RESEARCH FIRST — no confirmed allocation',break_even_wallet_share:best.total_cost_usd/Math.max(1e-12,row.implied_value_usd*a.allocation*row.odds.estimate)};
  const farm_steps=schedule.map(x=>`${x.date}: ${x.action}`);
  farm_steps.push(`Budget on ${best.chain}: gas $${best.gas_usd.toFixed(2)}, fee allowance $${best.fees_usd.toFixed(2)}, capital charge $${best.capital_charge_usd.toFixed(2)}, total $${best.total_cost_usd.toFixed(2)} over ${a.hours} hours. These are assumptions; unknown rewards may be zero.`);
  return {farm,farm_steps};
}
