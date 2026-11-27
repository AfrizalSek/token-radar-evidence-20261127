import test from 'node:test';
import assert from 'node:assert/strict';
const api=await import('../contracts.ts').catch(()=>({}));
test('board contract verifies actual universe, rank order, coverage and farm step bounds',()=>{
  assert.equal(typeof api.validateBoard,'function','validateBoard is missing');
  const protocols=Array.from({length:101},(_,i)=>({slug:`p${i}`}));
  const rows=protocols.map((p,i)=>({...p,name:p.slug,rank:i+1,implied_value_usd:101-i,farm_steps:['Verify the official protocol website before any action.','Review costs and eligibility before deploying any funds.','Withdraw and revoke approvals after authorized testing.']}));
  assert.equal(api.validateBoard(rows,{protocols,watchlist:['p100']}),null);
  assert.match(api.validateBoard(rows.slice(0,100),{protocols,watchlist:['p100']}),/watchlist/);
  assert.match(api.validateBoard([{...rows[0],slug:'invented'},...rows.slice(1)],{protocols,watchlist:[]}),/unknown/);
  assert.match(api.validateBoard(rows.map(r=>({...r,implied_value_usd:42})),{protocols,watchlist:[]}),/constant/);
  assert.match(api.validateBoard([{...rows[0],farm_steps:['short']},...rows.slice(1)],{protocols,watchlist:[]}),/farm/);
});
