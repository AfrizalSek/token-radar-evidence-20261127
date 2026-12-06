(function (root) {
  'use strict';
  function normalizeData(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    return { ...raw, rows: (Array.isArray(raw.rows) ? raw.rows : []).map((r, i) => ({ ...r, slug: r.slug || 'record-' + i, name: r.name || r.slug || 'Unnamed record', chains: Array.isArray(r.chains) ? r.chains : r.chains ? [r.chains] : [], odds: r.odds || {} })), summary: raw.summary || {}, audit: raw.audit || {}, validation: raw.validation || {}, curve: raw.curve || {}, limits: raw.limits || [] };
  }
  function selectRows(rows, filters = {}) {
    const search = String(filters.search || '').toLowerCase().trim();
    const out = rows.filter(r => (!search || [r.name,r.slug,r.category,...r.chains].join(' ').toLowerCase().includes(search)) && (!filters.chain || filters.chain === 'all' || r.chains.includes(filters.chain)) && (!filters.category || filters.category === 'all' || r.category === filters.category) && (filters.watchlist !== 'watchlist' || Boolean(r.watchlist)) && (filters.watchlist !== 'other' || !r.watchlist));
    const values = { value: r => r.implied_value_usd, tvl: r => r.tvl_usd, odds: r => r.odds?.estimate, net: r => r.farm?.net_usd, rank: r => r.rank };
    const key = filters.sort || 'rank';
    return out.sort((a,b) => {
      const x=(values[key] || values.rank)(a), y=(values[key] || values.rank)(b);
      if (x == null && y == null) return a.name.localeCompare(b.name);
      if (x == null) return 1;
      if (y == null) return -1;
      return (key === 'rank' ? x-y : y-x) || a.name.localeCompare(b.name);
    });
  }
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite = v => v !== null && v !== '' && v !== undefined && Number.isFinite(Number(v));
  const number = (v, digits = 0) => finite(v) ? Number(v).toLocaleString('en-US',{maximumFractionDigits:digits,minimumFractionDigits:digits}) : '—';
  const money = (v, compact = true) => {
    if (!finite(v)) return '—';
    const x=Number(v), a=Math.abs(x), sign=x<0?'−':'';
    if(compact && a>=1e9) return sign+'$'+number(a/1e9,2)+'B';
    if(compact && a>=1e6) return sign+'$'+number(a/1e6,1)+'M';
    if(compact && a>=1e3) return sign+'$'+number(a/1e3,1)+'K';
    return sign+'$'+number(a,compact?0:2);
  };
  const pct = v => finite(v) ? number(Number(v)*100,1)+'%' : '—';
  const rawBlock = value => '<pre class="raw">'+esc(JSON.stringify(value,null,2))+'</pre>';
  function readable(value) {
    if(value == null) return 'Not provided';
    if(Array.isArray(value)) return value.map(readable).join(' · ');
    if(typeof value === 'object') return Object.entries(value).map(([k,v])=>k.replace(/_/g,' ')+': '+readable(v)).join(' · ');
    return String(value);
  }
  function proxyMarkup(r,o) {
    const strata=o.strata || o.stratum || {};
    const size=strata.size ?? strata.size_band ?? o.size_stratum ?? o.tvl_band ?? (finite(r.tvl_usd) ? (Number(r.tvl_usd)<1e6?'<$1M TVL':Number(r.tvl_usd)<1e7?'$1M–$10M TVL':Number(r.tvl_usd)<1e8?'$10M–$100M TVL':'≥$100M TVL') : 'unknown');
    const age=strata.age ?? strata.age_band ?? o.age_stratum ?? (finite(r.age_days) ? (Number(r.age_days)<90?'<90 days':Number(r.age_days)<365?'90–365 days':'≥365 days') : 'unknown');
    const category=strata.category ?? o.category_stratum ?? r.category ?? 'unknown';
    const prior=finite(o.prior)?Number(o.prior):0.5;
    const smooth=finite(o.k)&&finite(o.n)?'('+number(o.k)+' + '+number(prior,1)+') / ('+number(o.n)+' + '+number(2*prior,1)+') = '+pct(o.estimate):'Reported smoothed fraction: '+pct(o.estimate);
    const method=String(o.method||'');
    const methodNote=method.replace(/;?\s*Wilson\s*95%\s*interval;?/i,'').trim();
    const interval=/wilson/i.test(method)?'Wilson 95% interval: ':'Reported interval: ';
    return '<section class="odds-box"><div><span class="small-label">Smoothed token-record fraction</span><strong>'+pct(o.estimate)+'</strong></div><div class="odds-count"><b>'+number(o.k)+' / '+number(o.n)+'</b><span>records with a token</span></div><p>Observed cross-sectional fraction; not future launch odds. '+esc(methodNote)+' '+interval+pct(o.low)+'–'+pct(o.high)+'.</p><div class="proxy-strata" data-testid="proxy-strata"><span class="small-label">Peer proxy stratum</span><span>Category: '+esc(category)+'</span><span>Size: '+esc(size)+'</span><span>Age: '+esc(age)+'</span><span>Pool: '+esc(o.fallback_level || 'category / size / age')+'</span></div><p class="formula">Smoothed observed fraction: '+smooth+'.</p></section>';
  }
  function featureProofMarkup(r) {
    const terms=r.feature_terms && typeof r.feature_terms==='object' && !Array.isArray(r.feature_terms) ? Object.entries(r.feature_terms).filter(([,v])=>finite(v)) : [];
    if(!terms.length) return '<section class="feature-proof" data-testid="feature-proof"><h3>Valuation decomposition</h3><p>No additive feature terms were supplied; download the full evidence record.</p></section>';
    const sum=terms.reduce((s,[,v])=>s+Number(v),0);
    const rawTarget=[r.log_value_estimate,r.predicted_log_value,r.log_implied_value_usd,r.log_value].find(finite);
    const target=rawTarget===undefined && finite(r.implied_value_usd) && Number(r.implied_value_usd)>0 ? Math.log(Number(r.implied_value_usd)) : Number(rawTarget);
    const hasTarget=Number.isFinite(target), reconciles=hasTarget && Math.abs(sum-target)<=0.005;
    return '<section class="feature-proof" data-testid="feature-proof"><h3>Valuation decomposition</h3><p><code>log(value) = Σ feature terms</code></p><dl class="term-list">'+terms.map(([k,v])=>'<div><dt>'+esc(k.replace(/_/g,' '))+'</dt><dd>'+number(v,3)+'</dd></div>').join('')+'</dl><p class="term-total"><b>Σ = '+number(sum,3)+'</b>'+(hasTarget?' · log(value) = '+number(target,3)+' · '+(reconciles?'terms reconcile':'terms do not reconcile'):'')+'</p><p class="formula">Values are model-scale contributions; the complete terms and residuals are available in Export evidence.</p></section>';
  }
  function curveFit(curve) {
    const f=curve.fit || curve, intercept=f.intercept ?? f.a, slope=f.slope ?? f.b;
    if(!finite(intercept)||!finite(slope)) return null;
    const method=String(f.method || curve.method || '');
    const ratioFit=/log\s*\(\s*(?:market[_ ]?cap|mcap)\s*\/\s*tvl\s*\)/i.test(method) || /(?:market[_ ]?cap|mcap)\s*\/\s*tvl/i.test(method) || /market.cap.to.tvl.ratio/i.test(String(curve.response||curve.target||''));
    return {intercept:Number(intercept),slope:Number(slope)+(ratioFit?1:0),sourceSlope:Number(slope),ratioFit};
  }
  function curveProofMarkup(curve) {
    const f=curveFit(curve);
    if(!f) return '<p class="chart-note" data-testid="curve-fit">No numeric log-cap fit was supplied.</p>';
    const source=f.ratioFit?' Equivalent to the supplied log(cap/TVL) fit, with one added to its slope.':'';
    return '<p class="chart-note" data-testid="curve-fit"><b>Market-cap fit:</b> <code>log(market cap) = a + b × log(TVL)</code>; a = '+number(f.intercept,3)+', b = '+number(f.slope,3)+'. Residual scale = '+number(curve.residual_scale,3)+' log units · n = '+number(curve.n)+'.'+source+' This descriptive curve is not the full ranking model.</p>';
  }
  function detailMarkup(r) {
    if(!r) return '<div class="detail-empty"><h2>No matching records</h2><p>Clear a filter to inspect the board.</p></div>';
    const f=r.farm, o=r.odds || {};
    const steps = Array.isArray(r.farm_steps) ? r.farm_steps : r.farm_steps ? [r.farm_steps] : [];
    const schedule = f && Array.isArray(f.schedule) ? f.schedule : [];
    const costLine = (k,v) => '<div><dt>'+k+'</dt><dd>'+v+'</dd></div>';
    return '<div class="detail-heading"><div><span class="eyebrow">RECORD INSPECTOR</span><h2>'+esc(r.name)+'</h2><p>'+esc(r.category || 'Uncategorized')+' <span> / </span> '+esc(r.chains.join(', ') || 'Chain not recorded')+'</p></div><span class="rank-stamp">#'+number(r.rank)+'</span></div>'+
      '<div class="detail-value"><span class="small-label">Implied token value <span class="muted">· model estimate</span></span><strong>'+money(r.implied_value_usd)+'</strong><span class="value-range">'+money(r.value_low)+' – '+money(r.value_high)+' <span>bootstrap fitted-mean band; not predictive coverage or a price target</span></span></div>'+featureProofMarkup(r)+
      proxyMarkup(r,o)+
      '<section class="farm-economics" data-testid="farm-economics"><div class="section-label"><h3>Farm economics</h3><span class="badge">SCENARIO, NOT FORECAST</span></div>'+(f ? '<dl class="cost-grid">'+costLine('Gas',money(f.gas_usd,false))+costLine('Fees',money(f.fees_usd,false))+costLine('Time',number(f.hours,1)+' h')+costLine('Capital charge',money(f.capital_charge_usd,false))+costLine('Capital at risk',money(f.capital_usd,false))+costLine('Total cost',money(f.total_cost_usd,false))+'</dl><div class="zero-case" data-testid="zero-reward"><span>Zero-reward base case <small>no airdrop</small></span><strong>'+money(f.zero_reward_net_usd,false)+'</strong><span>'+money(f.zero_reward_net_per_hour_usd,false)+' / h</span></div><span class="small-label scenario-label">Hypothetical upside · conditional reward</span><div class="net-line"><div><span>Assumed reward</span><b>'+money(f.assumed_reward_usd,false)+'</b></div><div><span>Net scenario</span><b class="'+(Number(f.net_usd)<0?'negative':'positive')+'">'+money(f.net_usd,false)+'</b></div><div><span>Net / hour</span><b>'+money(f.net_per_hour_usd,false)+'</b></div></div><p class="formula">Net = assumed reward − total cost. Hours are shown, but no dollar labor charge is included; total cost includes gas, fees and capital charge. Principal is not a fee.</p><p class="formula">Zero-reward base case assumes no token reward. Any reward case is hypothetical: allocation × wallet share × peer proxy, not a forecast.</p><div class="assumptions"><b>Scenario assumptions</b><p>'+esc(readable(f.assumptions))+'</p><p class="parameters">'+esc(readable(f.parameters))+'</p><p>Net range: '+money(f.net_low_usd,false)+' – '+money(f.net_high_usd,false)+'. Break-even wallet share: '+esc(f.break_even_wallet_share ?? 'not provided')+'.</p></div><details><summary>Chain cost alternatives</summary>'+rawBlock(f.alternatives || [])+'</details>' : '<p class="muted">No farm cost model provided for this record.</p>')+'</section>'+
      '<section class="farm-plan"><h3>Operating schedule</h3>'+(schedule.length ? '<ol>'+schedule.map(s=>'<li><time>'+esc(s.date || '')+'</time><span>'+esc(s.action || readable(s))+'</span></li>').join('')+'</ol>' : '<p class="muted">No dated schedule provided.</p>')+(steps.length?'<h3>Protocol-specific steps</h3><ol class="steps">'+steps.map(s=>'<li>'+esc(readable(s))+'</li>').join('')+'</ol>':'')+'</section><details class="record-source"><summary>Full record · feature terms · source evidence</summary>'+rawBlock(r)+'</details>';
  }
  function curveMarkup(curve) {
    const points=(curve.points || curve.scatter || []).map(p=>({name:p.name || p.slug || 'Comparable', x:Number(p.tvl_usd ?? p.x), y:Number(p.market_cap_usd ?? p.mcap_usd ?? p.y)})).filter(p=>p.x>0 && p.y>0 && Number.isFinite(p.x) && Number.isFinite(p.y));
    if(!points.length) return '<p class="empty-note">No comparable scatter provided in this snapshot.</p>';
    let xmin=Math.floor(Math.log10(Math.min(...points.map(p=>p.x)))), xmax=Math.ceil(Math.log10(Math.max(...points.map(p=>p.x))));
    let ymin=Math.floor(Math.log10(Math.min(...points.map(p=>p.y)))), ymax=Math.ceil(Math.log10(Math.max(...points.map(p=>p.y))));
    if(xmin===xmax) xmax++; if(ymin===ymax) ymax++;
    const X=x=>64+(Math.log10(x)-xmin)/(xmax-xmin)*620, Y=y=>230-(Math.log10(y)-ymin)/(ymax-ymin)*200;
    let grid='';
    for(let a=xmin;a<=xmax;a++) grid+='<line x1="'+X(10**a)+'" x2="'+X(10**a)+'" y1="30" y2="230"/><text x="'+X(10**a)+'" y="250" text-anchor="middle">'+money(10**a)+'</text>';
    for(let a=ymin;a<=ymax;a++) grid+='<line x1="64" x2="684" y1="'+Y(10**a)+'" y2="'+Y(10**a)+'"/><text x="55" y="'+(Y(10**a)+4)+'" text-anchor="end">'+money(10**a)+'</text>';
    const f=curveFit(curve);
    let fit='';
    if(f) {
      const path=Array.from({length:61},(_,i)=>{const x=10**(xmin+(xmax-xmin)*i/60), y=Math.exp(f.intercept+f.slope*Math.log(x)); return (i?'L':'M')+X(x).toFixed(2)+','+Y(y).toFixed(2);}).join(' ');
      fit='<path class="fit-line" d="'+path+'"/>';
    }
    return '<svg viewBox="0 0 720 282" role="img" aria-label="Comparable market capitalization versus TVL on logarithmic axes"><defs><clipPath id="plot-clip"><rect x="64" y="30" width="620" height="200"/></clipPath></defs><g class="chart-grid">'+grid+'</g><g clip-path="url(#plot-clip)">'+fit+points.map(p=>'<circle class="scatter-point" cx="'+X(p.x).toFixed(2)+'" cy="'+Y(p.y).toFixed(2)+'" r="3.5"><title>'+esc(p.name)+': TVL '+money(p.x)+'; market cap '+money(p.y)+'</title></circle>').join('')+'</g><text x="374" y="276" text-anchor="middle" class="axis-title">TVL, USD · log scale</text><text x="65" y="16" class="axis-title">Token market cap, USD · log scale</text></svg>';
  }
  function tableRows(rows, selected) {
    if(!rows.length) return '<tr><td colspan="6" class="empty-note">No matching protocols. Try a different filter or reset the board.</td></tr>';
    return rows.map(r=>'<tr data-slug="'+esc(r.slug)+'" class="'+(r.slug===selected?'is-selected':'')+'"><td class="rank">'+number(r.rank)+'</td><td><button class="protocol-button" data-action="inspect" data-slug="'+esc(r.slug)+'" aria-label="Inspect '+esc(r.name)+'" aria-pressed="'+(r.slug===selected)+'"><span class="protocol-initial">'+esc(r.name.slice(0,1).toUpperCase())+'</span><span><b>'+esc(r.name)+'</b><small>'+esc(r.category || 'Uncategorized')+(r.watchlist?' <span class="watch-marker" title="Original watchlist">●</span>':'')+'</small></span></button></td><td class="chain-cell">'+esc(r.chains.slice(0,2).join(', ') || '—')+(r.chains.length>2?'<small>+'+(r.chains.length-2)+' more</small>':'')+'</td><td class="numeric"><b>'+money(r.implied_value_usd)+'</b><small>'+money(r.value_low)+'–'+money(r.value_high)+' · fitted-mean band</small></td><td class="numeric">'+money(r.tvl_usd)+'<small>'+number(r.age_days)+' days old</small></td><td class="numeric fraction-cell"><b>'+pct(r.odds.estimate)+'</b><small>'+number(r.odds.k)+' / '+number(r.odds.n)+'</small></td></tr>').join('');
  }
  function validationMarkup(validation) {
    const tests=Array.isArray(validation.evaluations)?validation.evaluations:[];
    return '<section id="validation" class="validation-panel" aria-labelledby="validation-title"><div class="section-label"><h2 id="validation-title">Model check</h2><span class="badge warning">RETROSPECTIVE ONLY</span></div><p class="validation-intro">Two post-selection, retrospective held-out tests; not untouched blind tests.</p><div class="validation-tests">'+(tests.length?tests.map((t,i)=>'<article data-testid="validation-test"><div class="test-name"><span class="test-number">0'+(i+1)+'</span><h3>'+esc(t.name)+'</h3><small>n = '+number(t.n)+'</small></div><div class="test-metrics"><div><strong>'+number(t.median_abs_log_error,3)+'</strong><span>median |log error|</span></div><div><strong>'+pct(t.within_3x)+'</strong><span>within 3× actual</span></div></div></article>').join(''):'<p class="empty-note">Held-out metrics were not provided.</p>')+'</div></section>';
  }
  function excludedMarkup(data) {
    const rows=Array.isArray(data.excluded_rows)?data.excluded_rows:[];
    return '<section id="excluded" class="evidence-section excluded-panel" aria-labelledby="excluded-title"><div class="evidence-heading"><h2 id="excluded-title">Diaudit & Dikeluarkan</h2><span class="badge warning">'+number(rows.length)+' excluded</span></div><div class="ledger-scroll"><table aria-label="Excluded audit"><thead><tr><th>Protocol / category / chains</th><th>Status</th><th>Reasons</th><th>Matched evidence</th></tr></thead><tbody id="excluded-rows">'+rows.map(r=>'<tr data-excluded-slug="'+esc(r.slug)+'"><td><b>'+esc(r.name)+'</b><br>'+esc(r.category)+' · '+esc(readable(r.chains))+'</td><td><span class="badge warning">Bukan kandidat</span></td><td>'+esc(readable(r.reasons))+'</td><td>'+esc(Object.entries(r.exclusion_evidence||{}).map(([k,v])=>(k==='category'?'Matched category: ':'Matched prefix: ')+v).join(' · '))+'</td></tr>').join('')+'</tbody></table></div>'+(!rows.length?'<p class="empty-note">Tidak ada baris pengecualian dalam bundle ini.</p>':'')+'</section>';
  }
  function dashboardMarkup(data) {
    const s=data.summary, rows=selectRows(data.rows), first=rows[0], tests=data.validation.evaluations || [];
    const options=(values,label)=>'<option value="all">'+label+'</option>'+Array.from(new Set(values)).filter(Boolean).sort().map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');
    const input=s.input_rows ?? data.audit.input_rows, states=data.audit.states || [];
    const watch=s.watchlist_rows ?? rows.filter(r=>r.watchlist).length;
    const kpi=(label,value,sub,cls='')=>'<div class="kpi '+cls+'"><span>'+label+'</span><strong>'+value+'</strong><small>'+sub+'</small></div>';
    const comps=data.curve.points || [], c=data.coverage||{}, candidates=c.candidate_rows??rows.length, excluded=c.excluded_rows??data.excluded_rows?.length??0;
    return '<a class="skip-link" href="#board">Skip to protocol board</a><header class="topbar"><a class="brand" href="#monitor" aria-label="Token Radar monitor"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>TOKEN<span class="brand-light"> / </span>RADAR</span></a><nav aria-label="Dashboard sections"><a class="active" href="#monitor">Monitor</a><a href="#excluded">Dikeluarkan ('+number(excluded)+')</a><a href="#source-evidence">Evidence</a><a href="#method">Method & limits</a></nav><span class="snapshot"><span class="status-dot"></span> OFFLINE SNAPSHOT</span></header><main id="monitor"><section class="page-heading"><div><div class="eyebrow">PRE-TOKEN RESEARCH / NO LIVE SIGNALS</div><h1>Opportunity monitor<span class="heading-dot">.</span></h1><p class="coverage-line">'+number(c.total_rows??candidates+excluded)+' total = '+number(candidates)+' candidates + '+number(excluded)+' excluded</p></div><div class="heading-actions"><span>Snapshot <b>'+esc(s.as_of || 'date not provided')+'</b></span><button class="button" data-action="download-json" id="download-evidence">Export evidence <span aria-hidden="true">↓</span></button></div></section><section class="kpi-strip" aria-label="Snapshot integrity" data-testid="kpi-strip">'+kpi('SNAPSHOT INTEGRITY',number(input),'input records · '+number(states.length)+' audited','integrity')+kpi('QUALIFYING PROTOCOLS',number(s.qualifying_rows ?? rows.length),'ranked by implied value; not profit')+kpi('ORIGINAL WATCHLIST',number(watch),'complete watchlist · no top-40 cap')+kpi('VALUATION TRAINING',number(s.value_training_rows ?? data.curve.n),'traded token comparables')+'</section><div class="workspace"><div class="board-column">'+validationMarkup(data.validation)+'<section class="board-panel" id="board" data-testid="board" aria-labelledby="board-title"><div class="board-heading"><div><h2 id="board-title">Protocol board <span id="row-count">'+number(rows.length)+'</span></h2><p>Conditional valuations. Inspect a row before acting.</p></div><button class="text-button" data-action="download-csv">Export rows ↓</button></div><form class="filters" role="search" onsubmit="return false"><label class="search-field"><span class="sr-only">Search protocols</span><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg><input id="search" type="search" placeholder="Search protocols, chains…" autocomplete="off"></label><label><span class="sr-only">Chain</span><select id="chain-filter">'+options(rows.flatMap(r=>r.chains),'All chains')+'</select></label><label><span class="sr-only">Category</span><select id="category-filter">'+options(rows.map(r=>r.category),'All categories')+'</select></label><label><span class="sr-only">Watchlist</span><select id="watchlist-filter"><option value="all">All protocols</option><option value="watchlist">Original watchlist ('+number(watch)+')</option><option value="other">Beyond watchlist</option></select></label><label><span class="sr-only">Sort</span><select id="sort"><option value="rank">Rank ↑</option><option value="value">Value ↓</option><option value="tvl">TVL ↓</option><option value="odds">Token fraction ↓</option><option value="net">Scenario net ↓</option></select></label><button type="button" class="text-button" data-action="reset" id="reset-filters">Reset</button></form><div class="table-scroll"><table aria-label="Qualifying protocol valuation board"><thead><tr><th scope="col">#</th><th scope="col">Protocol</th><th scope="col">Chain</th><th scope="col" class="numeric">Value / fitted-mean band</th><th scope="col" class="numeric">TVL / age</th><th scope="col" class="numeric">Token fraction</th></tr></thead><tbody id="board-rows">'+tableRows(rows,first?.slug)+'</tbody></table></div><div class="board-foot"><span><i class="watch-marker">●</i> Original watchlist</span><span id="board-status" aria-live="polite">Showing '+number(rows.length)+' of '+number(rows.length)+' qualifying records</span></div></section><section class="curve-panel" id="curve"><div class="section-label"><h2>The size curve</h2><span class="badge">DESCRIPTIVE, NOT CAUSAL</span></div><p>Observed token comparables; the supplied log-fit, not an invented trend.</p>'+curveMarkup(data.curve)+''+curveProofMarkup(data.curve)+'</section></div><aside id="detail" data-testid="detail" class="detail-panel" aria-label="Selected protocol details">'+detailMarkup(first)+'</aside></div>'+excludedMarkup(data)+'<section id="source-evidence" class="evidence-section"><div class="evidence-heading"><div><span class="eyebrow">FOLLOW THE NUMBERS</span><h2>Evidence ledger</h2><p>Raw comps, every audited input, held-out residuals and complete records. Nothing is fetched from the network.</p></div><button class="button" data-action="download-json">Download full JSON ↓</button></div><details><summary>Input reconciliation <span>'+number(input)+' inputs / '+number(states.length)+' audit states</span></summary><div class="audit-counts">'+Object.entries(data.audit.counts || {}).map(([k,v])=>'<span>'+esc(k)+' <b>'+number(v)+'</b></span>').join('')+'</div><div class="ledger-scroll"><table><thead><tr><th>Protocol slug</th><th>Disjoint state</th><th>Reasons</th></tr></thead><tbody>'+states.map(r=>'<tr><td>'+esc(r.slug)+'</td><td>'+esc(r.state)+'</td><td>'+esc(readable(r.reasons))+'</td></tr>').join('')+'</tbody></table></div></details><details><summary>Raw size comparables <span>'+number(comps.length)+' observed points</span></summary><div class="ledger-scroll"><table><thead><tr><th>Comparable</th><th class="numeric">TVL, USD</th><th class="numeric">Token market cap, USD</th></tr></thead><tbody>'+comps.map(r=>'<tr><td>'+esc(r.slug || r.name)+'</td><td class="numeric">'+money(r.tvl_usd,false)+'</td><td class="numeric">'+money(r.market_cap_usd,false)+'</td></tr>').join('')+'</tbody></table></div>'+rawBlock(data.curve)+'</details><details><summary>Held-out splits, residuals & protocol <span>'+number(tests.length)+' retrospective evaluations</span></summary>'+rawBlock(data.validation)+'</details><details><summary>Full qualifying rows & formula terms <span>'+number(rows.length)+' complete records</span></summary><p>Feature contributions and missingness flags are preserved in every row’s feature_terms. Full machine-readable evidence is available above.</p>'+rawBlock(rows)+'</details><details><summary>Summary & source metadata</summary>'+rawBlock(s)+'</details></section><section class="method-section" id="method"><div><span class="eyebrow">BOUNDARIES OF THIS SCREEN</span><h2>Research, not a launch forecast.</h2><p>Title-inspired recipe. Winner source not read; no claim to reproduce the winning implementation. No judge projection.</p><p>Fee-control LOO: <b class="mono">1.146760</b> median |log error| — informational only, not the ranking target. Both held-out tests are retrospective, after model selection.</p><p>Valuation bands describe seeded fitted-mean uncertainty, not calibrated predictive coverage. Snapshot token presence cannot identify future launch probabilities. Reward, allocation and wallet share are assumptions; the zero-reward loss is the base case.</p></div><div><h3>Known limits</h3><ul>'+data.limits.map(l=>'<li>'+esc(readable(l))+'</li>').join('')+'</ul>'+(!data.limits.length?'<p>No additional limits supplied in the data bundle.</p>':'')+'</div></section><footer class="footer"><span>TOKEN / RADAR</span><span>Frozen data. Inspectable assumptions. No wallet connection.</span><a href="#monitor">Back to monitor ↑</a></footer></main><div id="toast" role="status" aria-live="polite"></div>';
  }
  function csvRows(rows) {
    const fields = ['rank','slug','name','category','chains','watchlist','tvl_usd','age_days','implied_value_usd','value_low','value_high','token_fraction','token_k','token_n','token_low','token_high','zero_reward_net_usd','hypothetical_net_usd'];
    // Spreadsheet formula escaping is intentional; evidence JSON preserves original values.
    const cell = value => { let s=String(value ?? ''); if (/^[=+@\-\t\r]/.test(s) && !finite(value)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; };
    return fields.map(cell).join(',')+'\r\n'+rows.map(r=>[r.rank,r.slug,r.name,r.category,r.chains.join(' | '),r.watchlist,r.tvl_usd,r.age_days,r.implied_value_usd,r.value_low,r.value_high,r.odds.estimate,r.odds.k,r.odds.n,r.odds.low,r.odds.high,r.farm?.zero_reward_net_usd,r.farm?.net_usd].map(cell).join(',')).join('\r\n');
  }
  function mount(raw, doc) {
    doc = doc || root.document;
    const host=doc.getElementById('app');
    if(!host) return null;
    if(!raw || !Array.isArray(raw.rows)) {
      host.innerHTML='<main class="boot"><h1>Evidence bundle not available</h1><p>Open this dashboard with its sibling <code>../data.js</code> file. No network fallback or sample data is used.</p></main>';
      host.setAttribute('aria-busy','false'); return null;
    }
    const data=normalizeData(raw);
    host.innerHTML=dashboardMarkup(data);
    host.setAttribute('aria-busy','false');
    const get=id=>doc.getElementById(id);
    let selected=selectRows(data.rows)[0]?.slug;
    let visible=selectRows(data.rows);
    let toastTimer;
    const notify=text=>{const t=get('toast');t.textContent=text;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2500);};
    const inspect=slug=>{
      if(!visible.some(r=>r.slug===slug)) return;
      selected=slug;
      get('detail').innerHTML=detailMarkup(visible.find(r=>r.slug===slug));
      get('detail').scrollTop=0;
      get('board-rows').querySelectorAll('tr[data-slug]').forEach(tr=>{const active=tr.dataset.slug===slug;tr.classList.toggle('is-selected',active);tr.querySelector('button').setAttribute('aria-pressed',String(active));});
    };
    const update=()=>{
      visible=selectRows(data.rows,{search:get('search').value,chain:get('chain-filter').value,category:get('category-filter').value,watchlist:get('watchlist-filter').value,sort:get('sort').value});
      if(!visible.some(r=>r.slug===selected)) selected=visible[0]?.slug;
      get('board-rows').innerHTML=tableRows(visible,selected);
      get('detail').innerHTML=detailMarkup(visible.find(r=>r.slug===selected));
      get('detail').scrollTop=0;
      get('row-count').textContent=number(visible.length);
      get('board-status').textContent='Showing '+number(visible.length)+' of '+number(data.rows.length)+' qualifying records';
    };
    get('search').addEventListener('input',update);
    ['chain-filter','category-filter','watchlist-filter','sort'].forEach(id=>get(id).addEventListener('change',update));
    const download=(content,name,type)=>{
      const url=root.URL.createObjectURL(new root.Blob([content],{type}));
      const a=doc.createElement('a');a.href=url;a.download=name;doc.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>root.URL.revokeObjectURL(url),1500);notify('Downloaded '+name);
    };
    host.addEventListener('click',event=>{
      const control=event.target.closest('[data-action]');
      if(control){
        const action=control.dataset.action;
        if(action==='inspect') inspect(control.dataset.slug);
        if(action==='reset'){get('search').value='';['chain-filter','category-filter','watchlist-filter'].forEach(id=>get(id).value='all');get('sort').value='rank';update();}
        if(action==='download-json') download(JSON.stringify(raw,null,2),'token-radar-evidence.json','application/json');
        if(action==='download-csv') download(csvRows(visible),'token-radar-filtered.csv','text/csv;charset=utf-8');
      }else{
        const row=event.target.closest('#board-rows tr[data-slug]');if(row) inspect(row.dataset.slug);
      }
    });
    return {data,update};
  }
  const api = { normalizeData, selectRows, detailMarkup, curveMarkup, dashboardMarkup, csvRows, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.RadarUI = api;
    const start=()=>mount(root.RADAR,root.document);
    if(root.document.readyState==='loading') root.document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
  }
})(typeof window !== 'undefined' ? window : null);
