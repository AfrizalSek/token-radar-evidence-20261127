import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildRadar } from '../model.ts';

function syntheticSnapshot() {
  return {
    as_of: '2026-11-14',
    source: 'unit-test',
    floor_usd: 50_000_000,
    watchlist: ['watch-pre'],
    protocols: [
      { slug: 'watch-pre', name: 'Watch Pre', category: 'Lending', chains: ['Ethereum'], tvl_usd: 80_000_000, change_7d: 10, mcap_usd: null, listed_at: '2026-01-01', gecko_id: null, symbol: null },
      { slug: 'small-pre', name: 'Small Pre', category: 'Dexs', chains: ['Base'], tvl_usd: 8_000_000, change_7d: -5, mcap_usd: null, listed_at: '2026-05-01', gecko_id: null, symbol: null },
      { slug: 'traded', name: 'Traded', category: 'Lending', chains: ['Ethereum'], tvl_usd: 90_000_000, change_7d: 0, mcap_usd: 10_000_000, listed_at: '2024-01-01', gecko_id: 'traded', symbol: 'TRD' },
      { slug: 'wrapped', name: 'Wrapped Small', category: 'Bridge', chains: ['Ethereum'], tvl_usd: 12_000_000, change_7d: 0, mcap_usd: null, listed_at: '2025-01-01', gecko_id: null, symbol: null },
    ],
  } as const;
}

test('buildRadar returns the documented result and disjoint audit', () => {
  const result = buildRadar(syntheticSnapshot());
  assert.ok(Array.isArray(result.rows));
  assert.ok(result.rows.length >= 2);
  assert.equal(result.summary.input_rows, 4);
  assert.equal(result.audit.input_rows, 4);
  assert.equal(result.audit.states.length, 4);
  assert.equal(Object.values(result.audit.counts).reduce((a, b) => a + b, 0), 4);
  assert.equal(new Set(result.audit.states.map((s) => s.slug)).size, 4);
  assert.deepEqual(result.rows.map((r) => r.slug).sort(), ['small-pre', 'watch-pre']);
  for (const row of result.rows) {
    assert.equal(typeof row.implied_value_usd, 'number');
    assert.equal(typeof row.value_low, 'number');
    assert.equal(typeof row.value_high, 'number');
    assert.ok(row.value_low <= row.implied_value_usd && row.implied_value_usd <= row.value_high);
    assert.equal(row.odds.n, 2);
    assert.equal(row.odds.estimate, (row.odds.k + 0.5) / (row.odds.n + 1));
    assert.ok(row.odds.low <= row.odds.estimate && row.odds.estimate <= row.odds.high);
    assert.ok(row.odds.strata.category);
    assert.ok(row.odds.strata.size);
    assert.ok(row.odds.strata.age);
    assert.ok(row.odds.fallback_level);
    assert.match(row.odds.method, /Jeffreys/);
    assert.match(row.odds.method, /subject excluded/);
    assert.equal(typeof row.feature_terms['intercept'], 'number');
    assert.ok(row.farm_steps.length >= 3);
  }
});

test('buildRadar classifies token identifiers even when market cap is missing', () => {
  const snapshot = {
    as_of: '2026-11-14',
    watchlist: [],
    protocols: [
      { slug: 'token-id-only', name: 'Token id only', category: 'Lending', chains: [], tvl_usd: 1_000_000, change_7d: 0, mcap_usd: null, listed_at: null, gecko_id: 'token-id-only', symbol: null },
      { slug: 'pre-token', name: 'Pre token', category: 'Lending', chains: [], tvl_usd: 2_000_000, change_7d: 0, mcap_usd: null, listed_at: null, gecko_id: null, symbol: null },
    ],
  };
  const result = buildRadar(snapshot);
  assert.equal(result.audit.states.find((s) => s.slug === 'token-id-only')?.state, 'traded');
  assert.deepEqual(result.rows.map((r) => r.slug), ['pre-token']);
});

test('buildRadar excludes the house-restricted categories regardless of slug or name wording', () => {
  const sealed = JSON.parse(readFileSync(new URL('../fixtures/snapshot.json', import.meta.url), 'utf8'));
  const sealedResult = buildRadar(sealed);
  assert.deepEqual(
    sealedResult.rows.filter((row) => ['wbtc', 'usdt0'].includes(row.slug)).map((row) => row.slug),
    [],
    'records in restricted categories must not enter the ranked candidates',
  );

  const categories = ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'];
  const snapshot = {
    as_of: '2026-11-14',
    watchlist: [],
    protocols: categories.map((category, i) => ({
      slug: `record-${i}`,
      name: `Protocol Example ${i}`,
      category,
      chains: [],
      tvl_usd: 1_000_000 + i,
      change_7d: 0,
      mcap_usd: null,
      listed_at: null,
      gecko_id: null,
      symbol: null,
    })),
  };
  const result = buildRadar(snapshot);
  assert.deepEqual(result.rows.map((row) => row.slug), []);
  assert.deepEqual(result.audit.states.map((state) => state.state), [
    'other-excluded', 'other-excluded', 'other-excluded', 'other-excluded', 'other-excluded', 'exchange',
  ]);
});

test('buildRadar excludes protocol names with exchange prefixes and preserves complete snapshot counts', () => {
  const prefixes = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
  const snapshot = {
    as_of: '2026-11-14',
    watchlist: [],
    protocols: [
      ...prefixes.map((prefix, i) => ({
        slug: `exchange-record-${i}`,
        name: `${prefix} example protocol`,
        category: 'Lending',
        chains: [],
        tvl_usd: 1_000_000 + i,
        change_7d: 0,
        mcap_usd: null,
        listed_at: null,
        gecko_id: i === 0 ? 'recorded-token' : null,
        symbol: null,
      })),
      {
        slug: 'independent-record',
        name: 'Independent protocol using Coinbase',
        category: 'Lending',
        chains: [],
        tvl_usd: 2_000_000,
        change_7d: 0,
        mcap_usd: null,
        listed_at: null,
        gecko_id: null,
        symbol: null,
      },
    ],
  };
  const result = buildRadar(snapshot);
  assert.deepEqual(result.rows.map((row) => row.slug), ['independent-record']);
  assert.deepEqual(result.audit.states.map((state) => state.state), [
    'exchange', 'exchange', 'exchange', 'exchange', 'exchange', 'exchange', 'exchange', 'exchange', 'qualifying',
  ]);

  const sealed = JSON.parse(readFileSync(new URL('../fixtures/snapshot.json', import.meta.url), 'utf8'));
  const full = buildRadar(sealed);
  assert.equal(full.summary.input_rows, 758);
  assert.equal(full.summary.qualifying_rows, 198);
  assert.equal(full.summary.watchlist_rows, 40);
  assert.equal(full.summary.peer_rows, 442);
  assert.equal(full.summary.excluded_rows, 560);
  assert.deepEqual(full.audit.counts, {
    exchange: 62,
    'other-excluded': 143,
    qualifying: 158,
    traded: 244,
    versioned: 78,
    'watchlist-qualifying': 40,
    'wrapped-or-staked': 33,
  });
  assert.equal(Object.values(full.audit.counts).reduce((sum, count) => sum + count, 0), 758);
  assert.equal(new Set(full.audit.states.map((state) => state.slug)).size, 758);
  assert.equal(full.rows.filter((row) => row.watchlist).length, 40);
});

test('buildRadar is deterministic and does not mutate its input snapshot', () => {
  const snapshot = structuredClone(syntheticSnapshot());
  const before = structuredClone(snapshot);
  const first = buildRadar(snapshot);
  assert.deepEqual(snapshot, before);
  const second = buildRadar(snapshot);
  assert.deepEqual(second, first);
});

test('fixed-hash holdouts average the two middle absolute residuals for even samples', () => {
  const snapshot = {
    as_of: '2026-11-14',
    watchlist: [],
    protocols: Array.from({length: 28}, (_, i) => ({
      slug: `synthetic-comp-${i}`, name: `Comparable ${i}`, category: 'Lending', chains: ['Ethereum'],
      tvl_usd: 1_000_000 * (i + 1), mcap_usd: 1_000_000 * (i + 1) * Math.exp((i % 7) - 3),
      change_7d: 0, listed_at: '2024-01-01', gecko_id: `synthetic-comp-${i}`, symbol: `SYN${i}`,
    })),
  };
  const result = buildRadar(snapshot);
  assert.deepEqual(result.validation.evaluations.map(evaluation => evaluation.n), [6, 8]);
  for (const evaluation of result.validation.evaluations) {
    const absoluteErrors = evaluation.residuals.map((residual: {error_log: number}) => Math.abs(residual.error_log)).sort((a: number, b: number) => a - b);
    const mid = absoluteErrors.length / 2;
    assert.notEqual(absoluteErrors[mid - 1], absoluteErrors[mid], 'central residuals must differ to expose upper-middle selection');
    assert.equal(evaluation.median_abs_log_error, (absoluteErrors[mid - 1] + absoluteErrors[mid]) / 2, evaluation.name);
  }
});

test('sealed snapshot reproduces the frozen fee-plus-revenue control and emits compact model proof', () => {
  const path = new URL('../fixtures/snapshot.json', import.meta.url);
  const bytes = readFileSync(path);
  const snapshot = JSON.parse(bytes.toString('utf8'));
  const before = JSON.stringify(snapshot);
  // Pin the sealed data after parsing, independent of fixture whitespace.
  assert.equal(createHash('sha256').update(before).digest('hex'), '0933c43da31fc70739c8b4a7f2a86970e780fb08ff5d83e63bc837d67c9ac744');
  const first = buildRadar(snapshot);
  const firstHash = createHash('sha256').update(JSON.stringify(first)).digest('hex');
  const second = buildRadar(snapshot);
  const secondHash = createHash('sha256').update(JSON.stringify(second)).digest('hex');
  assert.equal(firstHash, secondHash);
  assert.equal(JSON.stringify(snapshot), before);
  const held = first.validation.evaluations[0].residuals[0];
  const mutated = structuredClone(snapshot);
  const heldRow = mutated.protocols.find((row: any) => row.slug === held.slug);
  heldRow.mcap_usd = Number(heldRow.mcap_usd) * 1.7;
  const mutatedResult = buildRadar(mutated);
  const heldAfter = mutatedResult.validation.evaluations[0].residuals.find((row: any) => row.slug === held.slug);
  assert.equal(heldAfter.predicted_log_value, held.predicted_log_value, 'held-out label mutation must not change its prediction');
  assert.notEqual(heldAfter.observed_log_value, held.observed_log_value);
  assert.equal(first.summary.input_rows, 758);
  assert.equal(first.audit.states.length, 758);
  assert.equal(Object.values(first.audit.counts).reduce((a, b) => a + b, 0), 758);
  assert.equal(new Set(first.audit.states.map((s) => s.slug)).size, 758);
  assert.ok(first.rows.length >= 100);
  assert.equal(first.rows.filter((r) => r.watchlist).length, 40);
  assert.ok(first.rows.some((row: any) => row.odds.fallback_level === 'category_size_age'));
  assert.equal(first.summary.value_training_rows, 119);
  const controlLoo = first.validation.research_control.loo_median_abs_log_error;
  assert.equal(typeof controlLoo, 'number');
  assert.ok(Math.abs(Number(controlLoo) - 1.1467603188865363) < 1e-6);
  assert.equal(first.validation.evaluations.length, 2);
  assert.equal(first.validation.summary.evaluations.length, 2);
  assert.ok(first.validation.summary.evaluations.every((evaluation: any) => !('residuals' in evaluation)));
  assert.equal(first.validation.summary.research_control.n, 119);
  assert.ok(!('points' in first.curve.summary));
  for (const evaluation of first.validation.evaluations) {
    assert.ok(evaluation.n > 0);
    assert.ok(Number.isFinite(evaluation.median_abs_log_error));
    assert.equal(evaluation.residuals.length, evaluation.n);
    for (const residual of evaluation.residuals) {
      assert.ok(Number.isFinite(residual.observed_log_value));
      assert.ok(Number.isFinite(residual.predicted_log_value));
      assert.ok(Number.isFinite(residual.error_log));
      assert.ok(Math.abs(residual.error_log - (residual.observed_log_value - residual.predicted_log_value)) < 1e-12);
    }
  }
  assert.deepEqual(first.model.sidecar_features, ['fees_yield', 'revenue_yield']);
  assert.deepEqual(first.model.preprocessing.sidecar.map((feature: any) => feature.name), ['fees_yield', 'revenue_yield']);
  assert.equal(first.model.preprocessing.training_rows, 119);
  assert.ok(first.model.transforms.fees_yield_standardized);
  assert.ok(first.model.transforms.revenue_yield_standardized);
  assert.ok(first.model.penalties.sidecar_standardized > 0);
  assert.ok(first.model.feature_names.every((name: string) => !/mcap|market.cap|label/i.test(name)));
  assert.equal(first.model.coefficients.length, first.model.feature_names.length);
  for (const row of first.rows) {
    const sum = Object.values(row.feature_terms).reduce((a: number, b: number) => a + b, 0);
    assert.ok(Math.abs(sum - Math.log(row.implied_value_usd)) < 1e-8, `${row.slug} feature terms must sum to ln(implied value)`);
    assert.ok(Number.isFinite(row.odds.estimate));
    assert.ok(row.odds.n >= row.odds.k);
    assert.equal(row.odds.estimate, (row.odds.k + 0.5) / (row.odds.n + 1));
    assert.ok(row.odds.low <= row.odds.estimate && row.odds.estimate <= row.odds.high);
    assert.ok(row.odds.strata.category);
    assert.ok(row.odds.strata.size);
    assert.ok(row.odds.strata.age);
    assert.ok(row.odds.fallback_level);
  }
  assert.match(first.curve.method, /log_market_cap.*log_TVL/i);
  const xs = first.curve.points.map((p) => Math.log(p.tvl_usd));
  const ys = first.curve.points.map((p) => Math.log(p.market_cap_usd));
  const xm = xs.reduce((a, b) => a + b, 0) / xs.length;
  const ym = ys.reduce((a, b) => a + b, 0) / ys.length;
  const slope = xs.reduce((s, x, i) => s + (x - xm) * (ys[i] - ym), 0) / xs.reduce((s, x) => s + (x - xm) ** 2, 0);
  assert.ok(Math.abs(first.curve.slope - slope) < 1e-12);
});
