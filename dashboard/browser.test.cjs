const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
let playwright;
try { playwright = require('playwright'); } catch {
  const cache = path.join(os.homedir(), '.npm/_npx');
  const modulePath = fs.readdirSync(cache).map(dir=>path.join(cache,dir,'node_modules/playwright')).find(p=>fs.existsSync(p));
  if (!modulePath) throw new Error('Install Playwright to run real Chromium UI tests');
  playwright = require(modulePath);
}
// These explicit test fixtures exercise controls; production always reads ../data.js.
const excluded_rows=[
  {slug:'excluded-cex',name:'Excluded <CEX>',category:'CEX',chains:['Offchain'],tvl_usd:900000000,state:'excluded',reasons:['category denied','exchange prefix matched'],exclusion_evidence:{category:'CEX',exchange_prefix:'excluded-'},candidate:false},
  {slug:'excluded-pool',name:'Excluded Pool',category:'Pool',chains:['Auditchain'],tvl_usd:100000000,state:'excluded',reasons:['pool category denied'],exclusion_evidence:{category:'Pool'},candidate:false}
];
const rows = [
  {slug:'alpha',name:'Alpha Test',rank:1,chains:['Base'],category:'DEX',watchlist:true,implied_value_usd:5000000,value_low:3000000,value_high:7000000,tvl_usd:4000000,age_days:80,odds:{estimate:.4,k:8,n:20,low:.2,high:.6},feature_terms:{intercept:Math.log(5000000)},farm:{gas_usd:.2,fees_usd:.5,capital_usd:500,hours:2,total_cost_usd:2.3,capital_charge_usd:1.6,net_usd:-2.26,zero_reward_net_usd:-2.3,zero_reward_net_per_hour_usd:-1.15,assumed_reward_usd:.04,net_per_hour_usd:-1.13,assumptions:'Test scenario only',schedule:[{date:'2026-11-28',action:'Test dated research step'}],alternatives:[{chain:'Base',gas_usd:.2}]}},
  {slug:'beta',name:'Beta Test',rank:2,chains:['Ethereum'],category:'Lending',watchlist:false,implied_value_usd:2000000,value_low:1000000,value_high:3000000,tvl_usd:9000000,age_days:60,odds:{estimate:.5,k:10,n:20,low:.3,high:.7}},
  {slug:'gamma',name:'Gamma Test',rank:3,chains:['Base'],category:'DEX',watchlist:true,implied_value_usd:1000000,tvl_usd:1000000,odds:{estimate:.1,k:2,n:20}}
];
const fixture = {rows,summary:{input_rows:3,qualifying_rows:3,watchlist_rows:2,as_of:'TEST FIXTURE'},audit:{input_rows:3,states:rows.map(r=>({slug:r.slug,state:'qualifying',reasons:[]}))},validation:{evaluations:[{name:'Test A',n:2,median_abs_log_error:.2,within_3x:.8,residuals:[{slug:'beta',observed_log_value:1,predicted_log_value:.8,error_log:.2}]},{name:'Test B',n:2,median_abs_log_error:.4,within_3x:.6,residuals:[{slug:'gamma',observed_log_value:1,predicted_log_value:.6,error_log:.4}]}]},curve:{n:2,intercept:Math.log(2),slope:0,residual_scale:.1,method:'descriptive OLS log(market_cap/TVL) on log(TVL)',points:[{slug:'x',tvl_usd:1000000,market_cap_usd:2000000},{slug:'y',tvl_usd:2000000,market_cap_usd:4000000}]}};

fixture.excluded_rows=excluded_rows;
fixture.coverage={candidate_rows:3,excluded_rows:2,total_rows:5,baseline_commit:'8160323'};

test('real Chromium loads offline monitor, selects rows and combines live filters', async (t)=>{
  const requests=[];
  const server=http.createServer((req,res)=>{
    if(req.url==='/data.js') { res.setHeader('Content-Type','text/javascript'); return res.end('window.RADAR='+JSON.stringify(fixture)); }
    const name=path.basename(req.url);
    if(!['index.html','app.js','app.css'].includes(name)){res.statusCode=404;return res.end();}
    res.setHeader('Content-Type',name.endsWith('css')?'text/css':name.endsWith('js')?'text/javascript':'text/html');
    res.end(fs.readFileSync(path.join(__dirname,name)));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  const browser=await playwright.chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||path.join(os.homedir(),'.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'),args:['--no-sandbox']});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requests.push(r.url()));
    await page.goto(`http://127.0.0.1:${port}/dashboard/index.html`);
    assert.equal(await page.locator('#board-rows tr[data-slug]').count(),3,'must render all fixture records');
    assert.match(await page.locator('#detail').innerText(),/Alpha Test/);
    assert.match(await page.locator('#detail').innerText(),/Zero-reward base case/);
    assert.match(await page.locator('#detail').innerText(),/Test dated research step/);
    assert.equal(await page.locator('[data-testid="feature-proof"]').count(),1);
    assert.equal(await page.locator('[data-testid="proxy-strata"]').count(),1);
    assert.match(await page.locator('[data-testid="curve-fit"]').innerText(),/log\(market cap\)/);
    await page.getByRole('button',{name:'Inspect Beta Test',exact:true}).click();
    assert.match(await page.locator('#detail').innerText(),/Beta Test/);
    await page.locator('#chain-filter').selectOption('Base');
    await page.locator('#category-filter').selectOption('DEX');
    await page.locator('#watchlist-filter').selectOption('watchlist');
    assert.equal(await page.locator('#board-rows tr[data-slug]').count(),2);
    await page.locator('#search').fill('gamma');
    assert.equal(await page.locator('#board-rows tr[data-slug]').count(),1);
    assert.match(await page.locator('#detail').innerText(),/Gamma Test/);
    await page.locator('#search').fill('not-a-protocol');
    assert.match(await page.locator('#board-rows').innerText(),/No matching protocols/);
    assert.match(await page.locator('#detail').innerText(),/No matching records/);
    await page.locator('#reset-filters').click();
    assert.equal(await page.locator('#board-rows tr[data-slug]').count(),3);
    await page.locator('#sort').selectOption('tvl');
    assert.equal(await page.locator('#board-rows tr').first().getAttribute('data-slug'),'beta');
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:'Export rows'}).click();
    const csv=fs.readFileSync(await (await download).path(),'utf8');
    assert.ok(csv.includes('Beta Test')); assert.equal(csv.trim().split('\n').length,4);
    assert.ok(!csv.includes('Excluded'),'candidate CSV must never contain excluded audit records');
    const jsonDownload=page.waitForEvent('download');
    await page.locator('#download-evidence').click();
    const exported=JSON.parse(fs.readFileSync(await (await jsonDownload).path(),'utf8'));
    assert.deepEqual(exported.audit,fixture.audit);assert.equal(exported.rows.length,3);assert.equal(exported.validation.evaluations[0].residuals[0].slug,'beta');assert.equal(exported.curve.points.length,2);
    assert.deepEqual(exported.excluded_rows,excluded_rows);
    assert.deepEqual(exported.coverage,fixture.coverage);
    assert.equal(await page.locator('[data-testid="validation-test"]').count(),2);
    assert.equal(await page.locator('.scatter-point').count(),2);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
    assert.ok(requests.every(url=>url.startsWith(`http://127.0.0.1:${port}/`)||url.startsWith('blob:')));
    await t.test('excluded audit is discoverable, scrollable and never enters candidate interactions',async()=>{
      const audit=page.locator('#excluded');
      assert.equal(await audit.getByRole('heading',{name:'Diaudit & Dikeluarkan',exact:true}).count(),1);
      assert.equal(await audit.locator('[data-excluded-slug]').count(),2);
      assert.equal(await audit.locator('details,button,select,input,[data-action]').count(),0);
      assert.equal(await audit.locator('table').isVisible(),true);
      assert.match(await page.locator('.coverage-line').innerText(),/^5 total = 3 candidates \+ 2 excluded$/);
      for(const r of excluded_rows) {
        const row=audit.locator(`[data-excluded-slug="${r.slug}"]`);
        const text=await row.innerText();
        for(const value of [r.name,r.category,...r.chains,...r.reasons,'Bukan kandidat',...Object.values(r.exclusion_evidence)]) assert.ok(text.includes(value),value);
        assert.equal(await row.locator('script').count(),0);
      }
      for(const id of ['category-filter','chain-filter']) assert.doesNotMatch(await page.locator('#'+id).innerText(),/CEX|Pool|Offchain|Auditchain/);
      await page.locator('#search').fill('Excluded');
      assert.equal(await page.locator('#board-rows tr[data-slug]').count(),0);
      assert.match(await page.locator('#detail').innerText(),/No matching records/);
      assert.equal(await audit.locator('[data-excluded-slug]').count(),2,'candidate search must not filter excluded audit');
      await page.locator('#reset-filters').click();
      await page.locator('nav a[href="#excluded"]').click();
      assert.equal(await audit.isVisible(),true);
      assert.equal(await audit.locator('th').first().evaluate(el=>getComputedStyle(el).position),'sticky','audit column labels stay visible while its own area scrolls');
      assert.ok(await audit.locator('.ledger-scroll').evaluate(el=>parseFloat(getComputedStyle(el).maxHeight)<=360));
      for(const width of [390,760,1440]) {
        await page.setViewportSize({width,height:900});
        assert.equal(await page.locator('nav a[href="#excluded"]').isVisible(),true);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`no page overflow at ${width}px`);
      }
    });
    await t.test('full-size fixture keeps all 71 exclusions open and all 198 candidates interactive',async()=>{
      const full={...fixture,
        rows:Array.from({length:198},(_,i)=>({...rows[i%rows.length],slug:'candidate-'+i,name:'Candidate '+i,rank:i+1,watchlist:i<40})),
        excluded_rows:Array.from({length:71},(_,i)=>({...excluded_rows[i%excluded_rows.length],slug:'excluded-'+i,name:'Excluded '+i})),
        summary:{...fixture.summary,qualifying_rows:198,watchlist_rows:40},
        coverage:{candidate_rows:198,excluded_rows:71,total_rows:269,baseline_commit:'8160323'}
      };
      await page.route('**/data.js',route=>route.fulfill({contentType:'text/javascript',body:'window.RADAR='+JSON.stringify(full)}),{times:1});
      await page.reload();
      const audit=page.locator('#excluded');
      assert.equal(await page.locator('#board-rows tr[data-slug]').count(),198);
      assert.equal(await audit.locator('[data-excluded-slug]').count(),71);
      assert.match(await page.locator('.coverage-line').innerText(),/^269 total = 198 candidates \+ 71 excluded$/);
      assert.match(await page.locator('.kpi').nth(1).innerText(),/QUALIFYING PROTOCOLS\s+198/);
      const rendered=await audit.locator('[data-excluded-slug]').evaluateAll(els=>els.map(el=>({slug:el.dataset.excludedSlug,text:el.innerText,layout:el.getClientRects().length>0})));
      assert.equal(new Set(rendered.map(r=>r.slug)).size,71);
      for(const [i,r] of rendered.entries()) {
        assert.equal(r.slug,full.excluded_rows[i].slug);
        assert.equal(r.layout,true,'all excluded records have layout, not collapsed disclosure');
        for(const text of [full.excluded_rows[i].name,...full.excluded_rows[i].reasons,...Object.values(full.excluded_rows[i].exclusion_evidence),'Bukan kandidat']) assert.ok(r.text.includes(text),text);
      }
      assert.ok(await audit.locator('.ledger-scroll').evaluate(el=>el.scrollHeight>el.clientHeight));
      await audit.locator('[data-excluded-slug]').last().scrollIntoViewIfNeeded();
      assert.equal(await audit.locator('[data-excluded-slug]').last().isVisible(),true);
      await page.locator('#watchlist-filter').selectOption('watchlist');
      assert.equal(await page.locator('#board-rows tr[data-slug]').count(),40);
      for(const sort of ['value','tvl','odds','net','rank']) await page.locator('#sort').selectOption(sort);
      await page.locator('#reset-filters').click();
      await page.locator('#search').fill('Candidate 197');
      assert.equal(await page.locator('#board-rows tr[data-slug]').count(),1);
      assert.match(await page.locator('#detail').innerText(),/Candidate 197/);
      let download=page.waitForEvent('download');
      await page.getByRole('button',{name:'Export rows'}).click();
      let csv=fs.readFileSync(await (await download).path(),'utf8');
      assert.equal(csv.trim().split('\n').length,2);
      assert.ok(csv.includes('Candidate 197'));
      assert.ok(!csv.includes('Excluded'));
      await page.locator('#reset-filters').click();
      download=page.waitForEvent('download');
      await page.getByRole('button',{name:'Export rows'}).click();
      csv=fs.readFileSync(await (await download).path(),'utf8');
      assert.equal(csv.trim().split('\n').length,199);
      assert.ok(!csv.includes('Excluded'));
      assert.equal(await audit.locator('[data-excluded-slug]').count(),71);
      assert.deepEqual(errors,[]);
    });
    await t.test('legacy fixture without excluded data has a visible empty state',async()=>{
      const legacy={...fixture};delete legacy.excluded_rows;delete legacy.coverage;
      await page.route('**/data.js',route=>route.fulfill({contentType:'text/javascript',body:'window.RADAR='+JSON.stringify(legacy)}),{times:1});
      await page.reload();
      assert.equal(await page.locator('#excluded').isVisible(),true);
      assert.match(await page.locator('#excluded').innerText(),/Tidak ada baris pengecualian dalam bundle ini\./);
      assert.equal(await page.locator('#board-rows tr[data-slug]').count(),3);
      assert.deepEqual(errors,[]);
    });
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
});
