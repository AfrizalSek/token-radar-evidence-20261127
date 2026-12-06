const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, 'app.js');
const ui = fs.existsSync(file) ? require(file) : {};

test('excluded audit is a separate open section with reasons and safely escaped matched evidence',()=>{
  const excluded_rows=[
    {slug:'exchange-a',name:'Excluded <A>',category:'CEX',chains:['Offchain'],candidate:false,state:'excluded',reasons:['category denied','prefix denied'],exclusion_evidence:{category:'CEX',exchange_prefix:'exchange-'}},
    {slug:'pool-b',name:'Excluded B',category:'Pool',chains:['Base'],candidate:false,state:'excluded',reasons:['not eligible'],exclusion_evidence:{category:'Pool'}}
  ];
  const data=ui.normalizeData({rows:[{slug:'candidate',name:'Candidate'}],excluded_rows});
  const html=ui.dashboardMarkup(data);
  const section=html.match(/<section id="excluded"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section,'excluded audit must always be separate from the candidate workspace');
  assert.ok(section.includes('<tbody id="excluded-rows">'));
  assert.ok(html.indexOf('id="excluded"')>html.indexOf('id="detail"'));
  assert.ok(html.indexOf('id="excluded"')<html.indexOf('id="source-evidence"'));
  for(const text of ['Diaudit & Dikeluarkan','Excluded &lt;A&gt;','Excluded B','CEX','Offchain','Base','category denied','prefix denied','not eligible','Matched category: CEX','Matched prefix: exchange-','Matched category: Pool']) assert.ok(section.includes(text),text);
  assert.equal((section.match(/Bukan kandidat/g)||[]).length,2);
  assert.equal((section.match(/data-excluded-slug=/g)||[]).length,2);
  assert.ok(!/<details|data-action=|implied_value|farm|odds|rank|<script/.test(section));
  assert.deepEqual(data.excluded_rows,excluded_rows);
  assert.equal(data.rows.length,1);
  assert.ok(!ui.csvRows(data.rows).includes('Excluded'));
});

test('coverage distinguishes total audit coverage from candidate qualification at official and fixture sizes',()=>{
  for(const [candidate_rows,excluded_rows] of [[198,71],[2,1]]) {
    const rows=Array.from({length:candidate_rows},(_,i)=>({slug:'candidate-'+i}));
    const excluded=Array.from({length:excluded_rows},(_,i)=>({slug:'excluded-'+i,name:'Excluded '+i,chains:[],reasons:['category'],exclusion_evidence:{category:'CEX'},candidate:false}));
    const coverage={candidate_rows,excluded_rows,total_rows:candidate_rows+excluded_rows,baseline_commit:'8160323'};
    const html=ui.dashboardMarkup(ui.normalizeData({rows,excluded_rows:excluded,coverage}));
    assert.ok(html.includes(`${coverage.total_rows} total = ${candidate_rows} candidates + ${excluded_rows} excluded`));
    assert.ok(html.includes(`href="#excluded">Dikeluarkan (${excluded_rows})</a>`));
    assert.ok(html.includes(`QUALIFYING PROTOCOLS</span><strong>${candidate_rows}</strong>`));
    assert.equal((html.match(/data-excluded-slug=/g)||[]).length,excluded_rows);
  }
});

test('missing or empty excluded fixture data retains the audit section with an honest empty state',()=>{
  for(const excluded_rows of [undefined,null,[]]) {
    const html=ui.dashboardMarkup(ui.normalizeData({rows:[],excluded_rows}));
    const section=html.match(/<section id="excluded"[\s\S]*?<\/section>/)?.[0];
    assert.ok(section.includes('Diaudit & Dikeluarkan'));
    assert.ok(section.includes('0 excluded'));
    assert.ok(section.includes('Tidak ada baris pengecualian dalam bundle ini.'));
    assert.ok(!section.includes('data-excluded-slug='));
    assert.ok(html.includes('0 total = 0 candidates + 0 excluded'));
  }
});

test('adapter retains all rows and distinguishes missing values from zero', () => {
  assert.equal(typeof ui.normalizeData, 'function', 'normalizeData must exist');
  const data = ui.normalizeData({rows:[{slug:'a', name:'Alpha', implied_value_usd:0, chains:['Base'], odds:{estimate:0,n:10,k:0}}],audit:{input_rows:758}});
  assert.equal(data.rows.length,1);
  assert.equal(data.rows[0].implied_value_usd,0);
  assert.deepEqual(data.rows[0].chains,['Base']);
  assert.equal(data.rows[0].odds.estimate,0);
  assert.equal(data.audit.input_rows,758);
  assert.deepEqual(ui.normalizeData().rows,[]);
});

test('board combines search, chain, category and watchlist filters and sorts without mutating data', () => {
  assert.equal(typeof ui.selectRows,'function','selectRows must exist');
  const rows = [{slug:'alpha',name:'Alpha',chains:['Base'],category:'DEX',watchlist:true,rank:2,implied_value_usd:20}, {slug:'beta',name:'Beta',chains:['Ethereum'],category:'Lending',watchlist:false,rank:1,implied_value_usd:40}, {slug:'gamma',name:'Gamma',chains:['Base'],category:'DEX',watchlist:true,rank:3,implied_value_usd:null}];
  assert.deepEqual(ui.selectRows(rows,{search:'ALP',chain:'Base',category:'DEX',watchlist:'watchlist'}).map(r=>r.slug),['alpha']);
  assert.deepEqual(ui.selectRows(rows,{sort:'value'}).map(r=>r.slug),['beta','alpha','gamma']);
  assert.deepEqual(ui.selectRows(rows,{watchlist:'other'}).map(r=>r.slug),['beta']);
  assert.equal(ui.selectRows(rows,{search:'no such record'}).length,0);
  assert.deepEqual(rows.map(r=>r.slug),['alpha','beta','gamma']);
});

test('detail exposes cross-sectional counts, costed economics and safe raw evidence', () => {
  assert.equal(typeof ui.detailMarkup,'function','detailMarkup must exist');
  const row = ui.normalizeData({rows:[{slug:'a',name:'<script>unsafe</script>',rank:1,implied_value_usd:50000000,value_low:30000000,value_high:80000000,chains:['Base'],category:'DEX',odds:{estimate:.4,low:.2,high:.6,n:20,k:8,method:'Wilson'},farm:{chain:'Base',gas_usd:3,fees_usd:4,hours:2,capital_usd:1000,capital_charge_usd:5,total_cost_usd:52,assumed_reward_usd:100,net_usd:48,net_per_hour_usd:24,schedule:[{date:'2026-12-01',action:'Supply liquidity'}],assumptions:['Time charged at $20/hour; principal at risk.']},feature_terms:{log_tvl:3}}]}).rows[0];
  const html=ui.detailMarkup(row);
  for (const text of ['8 / 20','cross-sectional','not future launch odds','Gas','Fees','Capital charge','Time','Total cost','Net / hour','2026-12-01','Supply liquidity','principal at risk','feature_terms']) assert.ok(html.includes(text),text);
  assert.ok(!html.includes('<script>unsafe'));
  assert.ok(html.includes('&lt;script&gt;unsafe'));
  assert.ok(ui.detailMarkup({...row,farm:null}).includes('No farm cost model'));
});

test('economics labels zero-reward loss separately from hypothetical upside',()=>{
  const row=ui.normalizeData({rows:[{slug:'a',farm:{zero_reward_net_usd:-42,zero_reward_net_per_hour_usd:-21,net_usd:58,net_low_usd:10,net_high_usd:90,parameters:{wallet_share:.000001,allocation:.02},alternatives:[{chain:'Base',total_cost_usd:42}],assumptions:['No token or eligibility guaranteed']}}]}).rows[0];
  const html=ui.detailMarkup(row);
  assert.ok(html.includes('Zero-reward base case'));
  assert.ok(html.includes('−$42.00'));
  assert.ok(html.includes('Hypothetical upside'));
  assert.ok(html.includes('0.000001'));
  assert.ok(html.includes('Chain cost alternatives'));
});

test('curve uses real positive scatter points and supplied log-fit parameters',()=>{
  assert.equal(typeof ui.curveMarkup,'function','curveMarkup must exist');
  const svg=ui.curveMarkup({points:[{name:'A',tvl_usd:1000000,market_cap_usd:2000000},{name:'B',tvl_usd:10000000,market_cap_usd:20000000},{tvl_usd:-2,market_cap_usd:5}],fit:{intercept:Math.log(2),slope:1}});
  assert.equal((svg.match(/class="scatter-point"/g)||[]).length,2);
  assert.ok(svg.includes('class="fit-line"'));
  assert.ok(svg.includes('TVL'));
  assert.ok(!svg.includes('NaN'));
  assert.ok(ui.curveMarkup({}).includes('No comparable scatter'));
});

test('ratio-fit is converted to market-cap units and the numeric curve fit is visible',()=>{
  const curve={method:'descriptive OLS log(market_cap/TVL) on log(TVL)',n:2,intercept:Math.log(2),slope:0,residual_scale:.25,points:[{slug:'A',tvl_usd:1e6,market_cap_usd:2e6},{slug:'B',tvl_usd:1e7,market_cap_usd:2e7}]};
  const svg=ui.curveMarkup(curve);
  const path=svg.match(/class="fit-line" d="([^"]+)"/)[1];
  const y=Number(path.match(/^M[\d.]+,([\d.]+)/)[1]);
  const expected=230-(Math.log10(2e6)-6)/(8-6)*200;
  assert.ok(Math.abs(y-expected)<.02,`fit line should use market-cap units: got y=${y}, expected ${expected}`);
  const html=ui.dashboardMarkup(ui.normalizeData({rows:[],curve}));
  assert.ok(html.includes('data-testid="curve-fit"'));
  assert.ok(html.includes('log(market cap)'));
  assert.ok(html.includes('b = 1.000'));
  assert.ok(html.includes('Residual scale'));
});

test('detail shows proxy strata and an auditable additive log-value decomposition',()=>{
  const row=ui.normalizeData({rows:[{slug:'proof',name:'Proof',category:'DEX',tvl_usd:5000000,age_days:120,implied_value_usd:Math.round(Math.exp(3.75)),feature_terms:{intercept:1.5,log_tvl:1.25,peer_adjustment:1},odds:{estimate:8.5/21,low:.2,high:.6,k:8,n:20,prior:.5,method:'Wilson 95%',fallback_level:'category_size',strata:{category:'DEX',size:'$1M–$10M TVL',age:'90–365 days'}}}]}).rows[0];
  const html=ui.detailMarkup(row);
  for(const text of ['data-testid="proxy-strata"','Category: DEX','Size: $1M–$10M TVL','Age: 90–365 days','Pool: category_size','Smoothed observed fraction','Wilson','not future launch odds','data-testid="feature-proof"','log(value) = Σ feature terms','intercept','log_tvl','peer_adjustment','Σ = 3.750']) assert.ok(html.includes(text),text);
  assert.ok(!html.includes('future launch probability'));
});

test('monitor renders complete counts, two honest held-out diagnostics and expandable evidence',()=>{
  assert.equal(typeof ui.dashboardMarkup,'function','dashboardMarkup must exist');
  const data=ui.normalizeData({rows:[{slug:'a',name:'Alpha',rank:1,watchlist:true,chains:['Base'],odds:{}}],summary:{input_rows:758,watchlist_rows:40,qualifying_rows:400,as_of:'2026-11-27'},audit:{input_rows:758,states:[{slug:'a',state:'watchlist-qualifying',reasons:[]}]},validation:{evaluations:[{name:'Size holdout',n:31,median_abs_log_error:.7,within_3x:.8},{name:'Fee holdout',n:22,median_abs_log_error:1.2,within_3x:.6}]}});
  const html=ui.dashboardMarkup(data);
  for(const text of ['758','40','Size holdout','Fee holdout','0.700','1.200','retrospective','not untouched blind','data-testid="board"','data-testid="detail"','id="search"','id="chain-filter"','id="category-filter"','id="watchlist-filter"','id="sort"','id="source-evidence"','Winner source not read','1.146760']) assert.ok(html.includes(text),text);
  assert.equal((html.match(/data-testid="validation-test"/g)||[]).length,2);
});
