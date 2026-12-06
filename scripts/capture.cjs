#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

const MAX_SCREENSHOT_BYTES = 512 * 1024;
const SCREENSHOT_NAMES = ['1-board.png', '2-detail.png', '3-filtered.png', '4-excluded.png'];
const repoRoot = path.resolve(__dirname, '..');

function loadPlaywright() {
  try { return require('playwright'); } catch (error) {
    const cache = path.join(os.homedir(), '.npm', '_npx');
    if (fs.existsSync(cache)) {
      for (const dir of fs.readdirSync(cache).sort().reverse()) {
        const candidate = path.join(cache, dir, 'node_modules', 'playwright');
        if (fs.existsSync(path.join(candidate, 'package.json'))) return require(candidate);
      }
    }
    throw new Error('Playwright is required for real Chromium screenshots; install it locally or in npm _npx cache.');
  }
}

function parseGeneratedData(outputDir) {
  const dataPath = path.join(outputDir, 'data.js');
  const boardPath = path.join(outputDir, 'board.json');
  const source = fs.readFileSync(dataPath, 'utf8').trim();
  const prefix = 'window.RADAR = ';
  if (!source.startsWith(prefix) || !source.endsWith(';')) throw new Error('data.js is not a generated Token Radar data bundle.');
  const data = JSON.parse(source.slice(prefix.length, -1));
  const board = JSON.parse(fs.readFileSync(boardPath, 'utf8'));
  if (!Array.isArray(data.rows) || !Array.isArray(board.rows)) throw new Error('Generated row data is missing.');
  assert.equal(data.rows.length, board.rows.length, 'data.js and board.json row counts must match');
  assert.equal(data.rows[0]?.slug, board.rows[0]?.slug, 'data.js and board.json must share the same ranked rows');
  const auditCount = data.audit?.states?.length ?? 0;
  if (!data.summary?.input_rows || auditCount !== data.summary.input_rows || data.audit.input_rows !== auditCount) {
    throw new Error('Audit states must reconcile to all input records.');
  }
  if (data.rows.length < 100) throw new Error(`Expected the complete 100+ row board, found ${data.rows.length}.`);
  const evaluations = data.validation?.evaluations || [];
  if (evaluations.length !== 2 || evaluations.some(e => !Array.isArray(e.residuals) || !e.residuals.length)) {
    throw new Error('Two numeric held-out evaluations with residual evidence are required.');
  }
  const curve = data.curve || {};
  if (!Array.isArray(curve.points) || curve.points.length < 2 || !Number.isFinite(curve.intercept) || !Number.isFinite(curve.slope)) {
    throw new Error('The fitted size curve and comparable points are required.');
  }
  const originalWatch = new Set((data.audit.states || []).filter(s => s.state === 'watchlist-qualifying').map(s => s.slug));
  const boardWatch = new Set(data.rows.filter(r => r.watchlist).map(r => r.slug));
  if (originalWatch.size !== boardWatch.size || [...originalWatch].some(slug => !boardWatch.has(slug))) {
    throw new Error('Every qualifying watchlist row must remain on the uncapped board.');
  }
  if ((data.summary.watchlist_rows ?? boardWatch.size) !== boardWatch.size) throw new Error('Watchlist total does not reconcile to visible board rows.');
  if (!data.rows.some(r => r.feature_terms && typeof r.feature_terms === 'object')) throw new Error('Visible model feature terms are missing.');
  for (const row of data.rows) {
    if (![row.implied_value_usd, row.value_low, row.value_high].every(Number.isFinite) || row.value_low > row.implied_value_usd || row.implied_value_usd > row.value_high) throw new Error(`Estimate band is incomplete for ${row.slug}.`);
    const sum = Object.values(row.feature_terms || {}).filter(Number.isFinite).reduce((a, b) => a + b, 0);
    if (Math.abs(sum - Math.log(row.implied_value_usd)) > 0.005) throw new Error(`Feature terms do not reproduce log(value) for ${row.slug}.`);
    const strata = row.odds?.strata || {};
    if (!row.odds || !Number.isFinite(row.odds.estimate) || !Number.isFinite(row.odds.k) || !Number.isFinite(row.odds.n) || !Number.isFinite(row.odds.low) || !Number.isFinite(row.odds.high) || !strata.category || !strata.size || !strata.age) throw new Error(`Token-record proxy fields are incomplete for ${row.slug}.`);
    const farm = row.farm || {};
    if (typeof farm.chain !== 'string' || !['gas_usd', 'fees_usd', 'hours', 'capital_charge_usd', 'zero_reward_net_usd', 'zero_reward_net_per_hour_usd', 'net_per_hour_usd'].every(key => Number.isFinite(farm[key])) || !Array.isArray(farm.schedule) || !farm.schedule.length || farm.schedule.some(step => !step.date)) throw new Error(`Farm costs or dated schedule are incomplete for ${row.slug}.`);
  }
  return data;
}

function directoryBytes(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, entry) => {
    const full = path.join(dir, entry.name);
    return total + (entry.isDirectory() ? directoryBytes(full) : fs.statSync(full).size);
  }, 0);
}

function verifyPng(file) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', `${path.basename(file)} must be a PNG`);
  assert.equal(bytes.readUInt32BE(16), 1440, `${path.basename(file)} width`);
  assert.equal(bytes.readUInt32BE(20), 1000, `${path.basename(file)} height`);
  if (bytes.length > MAX_SCREENSHOT_BYTES) throw new Error(`${path.basename(file)} exceeds 512 KiB (${bytes.length} bytes).`);
  return bytes.length;
}

async function capture(outputArg) {
  if (!outputArg) throw new Error('Usage: node scripts/capture.cjs <generated-output-dir>');
  const outputDir = path.resolve(outputArg);
  const dashboardDir = path.join(outputDir, 'dashboard');
  for (const file of ['data.js', 'board.json']) {
    if (!fs.existsSync(path.join(outputDir, file))) throw new Error(`Missing generated ${file} in ${outputDir}; run main.ts --preview first.`);
  }
  for (const file of ['index.html', 'app.js', 'app.css', '0-proof.txt']) {
    if (!fs.existsSync(path.join(dashboardDir, file))) throw new Error(`Missing generated dashboard/${file}.`);
  }
  const dashboardSize = directoryBytes(dashboardDir);
  if (dashboardSize >= 65536) throw new Error(`Dashboard bundle is ${dashboardSize} bytes; limit is <65536.`);
  const data = parseGeneratedData(outputDir);
  const playwright = loadPlaywright();
  const executable = process.env.CHROMIUM_PATH || path.join(os.homedir(), '.cache', 'ms-playwright', 'chromium-1255', 'chrome-linux64', 'chrome');
  const launchOptions = { headless: true, args: ['--no-sandbox'] };
  if (fs.existsSync(executable)) launchOptions.executablePath = executable;
  const browser = await playwright.chromium.launch(launchOptions);
  const screenshotDir = path.join(repoRoot, 'screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const remoteRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (!/^(file|blob|data):/.test(request.url())) remoteRequests.push(request.url()); });
  try {
    await page.goto(pathToFileURL(path.join(dashboardDir, 'index.html')).href, { waitUntil: 'load' });
    await page.locator('#board-rows tr[data-slug]').first().waitFor();
    const live = await page.evaluate(() => ({
      rows: window.RADAR?.rows?.length,
      inputs: window.RADAR?.summary?.input_rows,
      audited: window.RADAR?.audit?.states?.length,
      validations: window.RADAR?.validation?.evaluations?.length,
      board: document.querySelectorAll('#board-rows tr[data-slug]').length,
      featureTerms: document.querySelectorAll('#detail [data-testid="feature-proof"]').length,
      proxyStrata: document.querySelectorAll('#detail [data-testid="proxy-strata"]').length
    }));
    assert.equal(live.rows, data.rows.length);
    assert.equal(live.inputs, data.summary.input_rows);
    assert.equal(live.audited, data.summary.input_rows);
    assert.equal(live.validations, 2);
    assert.equal(live.board, data.rows.length);
    assert.equal(live.featureTerms, 1);
    assert.equal(live.proxyStrata, 1);
    const excluded = data.excluded_rows || [];
    assert.equal(data.coverage.total_rows, data.rows.length + excluded.length);
    assert.equal(await page.locator('#excluded-rows tr[data-excluded-slug]').count(), excluded.length);
    for (const row of excluded) {
      // Resolve by dataset, never interpolate a source slug into a CSS selector.
      const text = await page.locator('#excluded-rows tr[data-excluded-slug]').evaluateAll((els,slug)=>els.find(el=>el.dataset.excludedSlug===slug)?.textContent,row.slug);
      assert.ok(text && text.includes(row.name) && /Bukan kandidat/i.test(text), 'separate audit label: '+row.slug);
      assert.ok(row.reasons.every(reason=>text.includes(reason)), 'visible source reasons: '+row.slug);
      const evidence = row.exclusion_evidence;
      assert.ok(text.includes(evidence.exchange_prefix || evidence.category), 'visible matched evidence: '+row.slug);
      assert.ok(!data.rows.some(candidate=>candidate.slug===row.slug));
    }
    assert.equal(await page.locator('#excluded [data-action="inspect"]').count(),0);

    await page.screenshot({ path: path.join(screenshotDir, SCREENSHOT_NAMES[0]), animations: 'disabled' });

    const detailRow = data.rows.find(row => row.farm) || data.rows[0];
    await page.evaluate(slug => {
      const button = [...document.querySelectorAll('#board-rows [data-action="inspect"]')].find(el => el.dataset.slug === slug);
      if (!button) throw new Error('Selected real data row is not visible on the board.');
      button.click();
      const detail = document.querySelector('#detail');
      const farm = detail.querySelector('[data-testid="farm-economics"]');
      if (farm) detail.scrollTop = Math.max(0, farm.offsetTop - 50);
    }, detailRow.slug);
    await page.locator('#detail [data-testid="farm-economics"]').waitFor();
    if (detailRow.farm) {
      assert.ok(await page.locator('#detail').innerText().then(text => /Gas/.test(text) && /Fees/.test(text) && /Capital charge/.test(text)));
      assert.ok(await page.locator('#detail').innerText().then(text => /Zero-reward base case/.test(text) && /Net \/ hour/.test(text)));
    }
    await page.screenshot({ path: path.join(screenshotDir, SCREENSHOT_NAMES[1]), animations: 'disabled' });

    const target = data.rows.find(row => row.watchlist && row.category && row.chains?.length) || data.rows[0];
    if (target.chains?.[0]) await page.locator('#chain-filter').selectOption(target.chains[0]);
    if (target.category) await page.locator('#category-filter').selectOption(target.category);
    await page.locator('#watchlist-filter').selectOption(target.watchlist ? 'watchlist' : 'all');
    await page.locator('#search').fill(target.name);
    assert.equal(await page.locator('#board-rows tr[data-slug]').count(), 1, 'real-data filter should isolate the selected row');
    assert.equal(await page.locator('#board-rows tr[data-slug]').getAttribute('data-slug'), target.slug);
    await page.evaluate(() => {
      document.documentElement.style.zoom = '0.78';
      const board = document.querySelector('#board');
      window.scrollTo(0, Math.max(0, board.getBoundingClientRect().top + window.scrollY - 22));
    });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(screenshotDir, SCREENSHOT_NAMES[2]), animations: 'disabled' });
    assert.equal(await page.locator('#excluded-rows tr[data-excluded-slug]').count(),excluded.length,'candidate filters must not remove audit records');
    const csvWait=page.waitForEvent('download');
    await page.getByRole('button',{name:'Export rows'}).click();
    const csv=fs.readFileSync(await (await csvWait).path(),'utf8');
    assert.equal(csv.trim().split('\n').length,2,'filtered CSV contains just one candidate');
    for(const row of excluded)assert.ok(!csv.includes('"'+row.slug.replace(/"/g,'""')+'"'),'audit rows must not enter candidate CSV');
    await page.evaluate(()=>{document.documentElement.style.zoom='1';document.querySelector('#excluded').scrollIntoView({block:'start'});});
    await page.waitForTimeout(150);
    for(const slug of ['wbtc','usdt0']){
      const text=await page.locator('#excluded-rows tr[data-excluded-slug]').evaluateAll((els,slug)=>els.find(el=>el.dataset.excludedSlug===slug)?.textContent,slug);
      assert.ok(text && /Bukan kandidat/i.test(text));
    }
    await page.screenshot({path:path.join(screenshotDir,SCREENSHOT_NAMES[3]),animations:'disabled'});

    const evidenceWait = page.waitForEvent('download');
    await page.locator('#download-evidence').click();
    const evidenceFile = await evidenceWait;
    const exported = JSON.parse(fs.readFileSync(await evidenceFile.path(), 'utf8'));
    assert.equal(exported.audit.states.length, data.summary.input_rows, 'download must contain every audit state');
    assert.deepEqual(exported.excluded_rows,excluded,'download must preserve audit-only rows and reasons');
    assert.deepEqual(exported.coverage,data.coverage);
    assert.equal(exported.rows.length, data.rows.length, 'download must contain every board row');
    assert.deepEqual(exported.validation.evaluations.map(e => e.residuals.length), data.validation.evaluations.map(e => e.residuals.length), 'download must preserve full residual evidence');
    assert.equal(exported.curve.points.length, data.curve.points.length, 'download must preserve every curve comparable');
    assert.deepEqual(remoteRequests, [], `No network requests are allowed: ${remoteRequests.join(', ')}`);
    assert.deepEqual(errors, [], `Browser errors: ${errors.join('; ')}`);
    const sizes = SCREENSHOT_NAMES.map(name => verifyPng(path.join(screenshotDir, name)));
    process.stdout.write(`Captured ${SCREENSHOT_NAMES.length} real-data screenshots at 1440x1000; ${data.rows.length} candidates + ${excluded.length} excluded, ${data.summary.input_rows} audited inputs, dashboard ${dashboardSize} bytes; PNG bytes ${sizes.join(', ')}.\n`);
  } finally {
    await browser.close();
  }
}

capture(process.argv[2]).catch(error => {
  process.stderr.write(`capture failed: ${error.message}\n`);
  process.exitCode = 1;
});
