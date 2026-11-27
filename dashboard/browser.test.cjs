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
const rows = [
  {slug:'alpha',name:'Alpha Test',rank:1,chains:['Base'],category:'DEX',watchlist:true,implied_value_usd:5000000,value_low:3000000,value_high:7000000,tvl_usd:4000000,age_days:80,odds:{estimate:.4,k:8,n:20,low:.2,high:.6},feature_terms:{intercept:Math.log(5000000)},farm:{gas_usd:.2,fees_usd:.5,capital_usd:500,hours:2,total_cost_usd:2.3,capital_charge_usd:1.6,net_usd:-2.26,zero_reward_net_usd:-2.3,zero_reward_net_per_hour_usd:-1.15,assumed_reward_usd:.04,net_per_hour_usd:-1.13,assumptions:'Test scenario only',schedule:[{date:'2026-11-28',action:'Test dated research step'}],alternatives:[{chain:'Base',gas_usd:.2}]}},
  {slug:'beta',name:'Beta Test',rank:2,chains:['Ethereum'],category:'Lending',watchlist:false,implied_value_usd:2000000,value_low:1000000,value_high:3000000,tvl_usd:9000000,age_days:60,odds:{estimate:.5,k:10,n:20,low:.3,high:.7}},
  {slug:'gamma',name:'Gamma Test',rank:3,chains:['Base'],category:'DEX',watchlist:true,implied_value_usd:1000000,tvl_usd:1000000,odds:{estimate:.1,k:2,n:20}}
];
const fixture = {rows,summary:{input_rows:3,qualifying_rows:3,watchlist_rows:2,as_of:'TEST FIXTURE'},audit:{input_rows:3,states:rows.map(r=>({slug:r.slug,state:'qualifying',reasons:[]}))},validation:{evaluations:[{name:'Test A',n:2,median_abs_log_error:.2,within_3x:.8,residuals:[{slug:'beta',observed_log_value:1,predicted_log_value:.8,error_log:.2}]},{name:'Test B',n:2,median_abs_log_error:.4,within_3x:.6,residuals:[{slug:'gamma',observed_log_value:1,predicted_log_value:.6,error_log:.4}]}]},curve:{n:2,intercept:Math.log(2),slope:0,residual_scale:.1,method:'descriptive OLS log(market_cap/TVL) on log(TVL)',points:[{slug:'x',tvl_usd:1000000,market_cap_usd:2000000},{slug:'y',tvl_usd:2000000,market_cap_usd:4000000}]}};

test('real Chromium loads offline monitor, selects rows and combines live filters', async ()=>{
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
    const jsonDownload=page.waitForEvent('download');
    await page.locator('#download-evidence').click();
    const exported=JSON.parse(fs.readFileSync(await (await jsonDownload).path(),'utf8'));
    assert.deepEqual(exported.audit,fixture.audit);assert.equal(exported.rows.length,3);assert.equal(exported.validation.evaluations[0].residuals[0].slug,'beta');assert.equal(exported.curve.points.length,2);
    assert.equal(await page.locator('[data-testid="validation-test"]').count(),2);
    assert.equal(await page.locator('.scatter-point').count(),2);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
    assert.ok(requests.every(url=>url.startsWith(`http://127.0.0.1:${port}/`)||url.startsWith('blob:')));
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
});
