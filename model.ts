import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

type AnyRow = Record<string, any>;
type Fitted = {
  beta: number[];
  names: string[];
  penalties: number[];
  categories: string[];
  tvlCenter: number;
  medians: number[];
  means: number[];
  scales: number[];
  design: (row: AnyRow) => number[];
};
const SIDE = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'evidence/value-sidecar.json'), 'utf8')) as {features: Record<string, Record<string, number|null>>};
const SIDE_FEATURES = ['fees_yield', 'revenue_yield'];
const EXCLUDED_CATEGORIES = new Set([
  'CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC',
]);
const EXCHANGE_PREFIXES = ['binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini'];
const CAVEAT = 'Conditional cross-sectional value estimate; retrospective feature vintage is unverified. Peer fractions are observed token-record fractions, not calibrated future launch likelihood.';
const LIMITS = [
  CAVEAT,
  'Market-cap/TVL ratios are noisy analogs, not token-holder value or investment advice.',
  'Seeded bootstrap bands describe fitted-mean resampling uncertainty; they are not predictive coverage.',
  'Both fixed held-out diagnostics are retrospective and post-selection, not untouched blind tests.',
];
const FARM_STEPS = [
  'Map the protocol’s core user journey and identify a repeatable, non-custodial action with clear completion evidence.',
  'Estimate time, gas, bridge and smart-contract risks before allocating capital; use only funds you can afford to lose.',
  'Record dated evidence and revisit the thesis after material product, liquidity or token-launch changes.',
];
const finite = (x: any): number|null => typeof x === 'number' && Number.isFinite(x) ? x : null;
const logTvl = (row: AnyRow): number => Math.log(Math.max(1, Number(row.tvl_usd) || 0));
function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function medAbs(values: number[]): number { return median(values.map(Math.abs)); }
function dayAge(date: string|null|undefined, asof: string): number {
  if (!date) return 365;
  const d = Date.parse(`${date}T00:00:00Z`), ref = Date.parse(`${asof}T00:00:00Z`);
  return Number.isFinite(d) && Number.isFinite(ref) ? Math.max(0, Math.floor((ref - d) / 86400000)) : 365;
}
function stableHash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}
function solve(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    if (Math.abs(a[col][col]) < 1e-14) a[col][col] += 1e-10;
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = a[r][col];
      if (factor !== 0) for (let j = col; j <= n; j++) a[r][j] -= factor * a[col][j];
    }
  }
  return a.map(row => row[n]);
}
function fit(rows: AnyRow[], trainIndices: number[]): Fitted {
  if (!trainIndices.length) throw new Error('ridge fit requires at least one training row');
  const train = trainIndices.map(i => rows[i]);
  const categories = [...new Set(train.map(row => String(row.category)))].sort();
  const tvlCenter = train.reduce((sum, row) => sum + logTvl(row), 0) / train.length;
  const extra = train.map(row => SIDE_FEATURES.map(key => finite(SIDE.features[row.slug]?.[key])));
  const medians = SIDE_FEATURES.map((_, j) => median(extra.map(row => row[j]).filter((x): x is number => x !== null)));
  const fill = (row: (number|null)[]) => row.map((value, j) => value === null ? medians[j] : value);
  const imputed = extra.map(fill);
  const means = SIDE_FEATURES.map((_, j) => imputed.reduce((sum, row) => sum + row[j], 0) / imputed.length);
  const scales = SIDE_FEATURES.map((_, j) => Math.sqrt(imputed.reduce((sum, row) => sum + (row[j] - means[j]) ** 2, 0) / imputed.length) || 1);
  const names = [
    'intercept', 'log_tvl_centered', 'change_7d_clipped_fraction', 'log_age_centered',
    ...categories.map(category => `category:${category}`),
    ...SIDE_FEATURES.map(key => `${key}_standardized`),
    ...SIDE_FEATURES.map(key => `${key}_missing`),
  ];
  const penalties = [0, 10, 1000, 1000, ...categories.map(() => 100), ...SIDE_FEATURES.map(() => 10), ...SIDE_FEATURES.map(() => 100)];
  const design = (row: AnyRow): number[] => {
    const features = SIDE_FEATURES.map(key => finite(SIDE.features[row.slug]?.[key]));
    const filled = fill(features);
    const age = dayAge(row.listed_at, String(row.as_of ?? ''));
    return [
      1,
      logTvl(row) - tvlCenter,
      Math.max(-60, Math.min(120, finite(row.change_7d) ?? 0)) / 100,
      Math.log(Math.max(1, age)) - Math.log(365),
      ...categories.map(category => Number(String(row.category) === category)),
      ...filled.map((value, j) => (value - means[j]) / scales[j]),
      ...features.map(value => Number(value === null)),
    ];
  };
  const x = train.map(design), p = names.length;
  const a = Array.from({length: p}, (_, j) => Array.from({length: p}, (_, k) =>
    x.reduce((sum, row) => sum + row[j] * row[k], 0) + (j === k ? penalties[j] : 0)));
  const b = Array.from({length: p}, (_, j) => x.reduce((sum, row, i) => sum + row[j] * (Number(train[i].mcap_usd) > 0 && Number(train[i].tvl_usd) > 0 ? Math.log(Number(train[i].mcap_usd) / Number(train[i].tvl_usd)) : 0), 0));
  const beta = solve(a, b);
  return {beta, names, penalties, categories, tvlCenter, medians, means, scales, design};
}
function predict(fitted: Fitted, row: AnyRow): {logMultiple: number; design: number[]} {
  const design = fitted.design(row);
  return {logMultiple: design.reduce((sum, x, i) => sum + x * fitted.beta[i], 0), design};
}
function auditState(row: AnyRow, watchlisted: boolean) {
  const name = `${String(row.name ?? '')} ${String(row.slug ?? '')} ${String(row.symbol ?? '')}`.toLowerCase();
  let state: string, reasons: string[];
  if (/\b(staked|staking|wrapped|restaked|derivative)\b/.test(name)) {
    state = 'wrapped-or-staked'; reasons = ['name or slug indicates wrapped/staked representation'];
  } else if (/\bv\d+\b/.test(name)) {
    state = 'versioned'; reasons = ['name or slug indicates a versioned protocol record'];
  } else if (/cex|exchange/.test(String(row.category ?? '').toLowerCase())) {
    state = 'exchange'; reasons = ['centralized exchange category'];
  } else if (EXCHANGE_PREFIXES.some(prefix => String(row.name ?? '').toLowerCase().startsWith(prefix))) {
    state = 'exchange'; reasons = ['name begins with a centralized exchange prefix'];
  } else if (EXCLUDED_CATEGORIES.has(String(row.category ?? ''))) {
    state = 'other-excluded'; reasons = [`excluded category: ${String(row.category)}`];
  } else if ((finite(row.mcap_usd) ?? 0) > 0 || Boolean(String(row.gecko_id ?? '').trim()) || Boolean(String(row.symbol ?? '').trim())) {
    state = 'traded'; reasons = ['positive market cap or token identifier recorded'];
  } else if ((finite(row.tvl_usd) ?? 0) <= 0) {
    state = 'other-excluded'; reasons = ['missing or nonpositive TVL'];
  } else {
    state = watchlisted ? 'watchlist-qualifying' : 'qualifying';
    reasons = [watchlisted ? 'authoritative watchlist member' : 'pre-token protocol record'];
  }
  return {slug: row.slug, state, reasons};
}
function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.959963984540054, p = k / n, d = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / d;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}
function sizeBand(tvl: number): string {
  if (tvl < 1e6) return '<1m';
  if (tvl < 1e7) return '1m-10m';
  if (tvl < 1e8) return '10m-100m';
  return '>=100m';
}
function ageBand(age: number|null): string {
  if (age === null) return 'unknown';
  if (age <= 180) return '0-180d';
  if (age <= 730) return '181-730d';
  return '>730d';
}
function peerOdds(subject: AnyRow, subjectAge: number|null, population: AnyRow[], states: Map<string, string>) {
  const category = String(subject.category ?? 'Uncategorized'), size = sizeBand(Number(subject.tvl_usd) || 0), age = ageBand(subjectAge);
  const choices = [
    {level: 'category_size_age', test: (p: AnyRow) => String(p.category ?? 'Uncategorized') === category && sizeBand(Number(p.tvl_usd) || 0) === size && ageBand(p.listed_at ? dayAge(p.listed_at, String(subject.as_of ?? '')) : null) === age},
    {level: 'category_size', test: (p: AnyRow) => String(p.category ?? 'Uncategorized') === category && sizeBand(Number(p.tvl_usd) || 0) === size},
    {level: 'category', test: (p: AnyRow) => String(p.category ?? 'Uncategorized') === category},
    {level: 'global', test: (_p: AnyRow) => true},
  ];
  const eligible = population.filter(p => ['qualifying', 'watchlist-qualifying', 'traded'].includes(states.get(String(p.slug)) ?? ''));
  let selected = {level: 'global', peers: [] as AnyRow[]};
  for (const choice of choices) {
    const peers = eligible.filter(p => String(p.slug) !== String(subject.slug) && choice.test(p));
    selected = {level: choice.level, peers};
    if (peers.length >= 5) break;
  }
  const n = selected.peers.length;
  const k = selected.peers.filter(p => states.get(String(p.slug)) === 'traded').length;
  const estimate = (k + 0.5) / (n + 1);
  const [low, high] = wilson(k, n);
  return {
    estimate, low: Math.min(low, estimate), high: Math.max(high, estimate), n, k,
    strata: {category, size, age}, fallback_level: selected.level,
    method: 'Jeffreys-smoothed observed token-record fraction; Wilson 95% interval; subject excluded; not a calibrated future launch probability',
  };
}
function seeded(seed: number) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clampLogValue(value: number): number { return Math.max(0, Math.min(Math.log(1e14), value)); }
function safeValue(logValue: number): number { return Math.max(1, Math.min(1e14, Math.round(Math.exp(clampLogValue(logValue))))); }
function makeFeatureTerms(fitted: Fitted, row: AnyRow, asof: string, integerValue: number) {
  const input = {...row, as_of: asof};
  const {logMultiple, design} = predict(fitted, input);
  const logTvlOffset = logTvl(row);
  const rawLogValue = logTvlOffset + logMultiple;
  const targetLogValue = Math.log(integerValue);
  const terms: Record<string, number> = {};
  fitted.names.forEach((name, i) => { terms[name] = design[i] * fitted.beta[i]; });
  terms.log_tvl_offset = logTvlOffset;
  terms.value_bound_and_rounding_adjustment = targetLogValue - rawLogValue;
  return terms;
}
export function buildRadar(snapshot: AnyRow) {
  const protocols: AnyRow[] = Array.isArray(snapshot.protocols) ? snapshot.protocols : [];
  const asof = String(snapshot.as_of ?? '');
  const watchlist = new Set<string>(Array.isArray(snapshot.watchlist) ? snapshot.watchlist : []);
  const auditStates = protocols.map(row => auditState(row, watchlist.has(String(row.slug))));
  const stateBySlug = new Map(auditStates.map(state => [String(state.slug), state.state]));
  const counts: Record<string, number> = {};
  for (const state of auditStates) counts[state.state] = (counts[state.state] ?? 0) + 1;
  const audit = {input_rows: protocols.length, states: auditStates, counts};
  const eligibleStates = new Set(['qualifying', 'watchlist-qualifying']);
  const candidates = protocols.filter(row => eligibleStates.has(stateBySlug.get(String(row.slug)) ?? ''));
  // The frozen fee+revenue research universe is positive mcap and TVL, excluding CEX.
  const comps = protocols.filter(row => Number(row.mcap_usd) > 0 && Number(row.tvl_usd) > 0 && row.category !== 'CEX');
  const controlFeatures = comps.map(row => ({...row, as_of: asof}));
  const fullIndices = comps.map((_, i) => i);
  const fullFit = comps.length ? fit(controlFeatures, fullIndices) : null;

  const researchResiduals: AnyRow[] = [];
  if (comps.length >= 3) {
    for (let held = 0; held < comps.length; held++) {
      const train = fullIndices.filter(i => i !== held);
      const fitted = fit(controlFeatures, train);
      const observed = Math.log(Number(comps[held].mcap_usd) / Number(comps[held].tvl_usd));
      const predicted = predict(fitted, {...controlFeatures[held], as_of: asof}).logMultiple;
      researchResiduals.push({slug: comps[held].slug, observed_log_value: observed, predicted_log_value: predicted, error_log: observed - predicted});
    }
  }
  const researchLoo = researchResiduals.map(row => row.error_log);
  const evaluations: AnyRow[] = [];
  for (const [name, seed] of [['hash-25-a', 17], ['hash-25-b', 43]] as [string, number][]) {
    const test = fullIndices.filter(i => stableHash(String(comps[i].slug) + seed) % 4 === 0);
    const testSet = new Set(test);
    const train = fullIndices.filter(i => !testSet.has(i));
    if (!test.length || train.length < 2) continue;
    const fitted = fit(controlFeatures, train);
    const residuals = test.map(i => {
      const observed = Math.log(Number(comps[i].mcap_usd) / Number(comps[i].tvl_usd));
      const predicted = predict(fitted, {...controlFeatures[i], as_of: asof}).logMultiple;
      return {slug: comps[i].slug, observed_log_value: observed, predicted_log_value: predicted, error_log: observed - predicted};
    });
    const errors = residuals.map(row => row.error_log);
    evaluations.push({
      name, split: `fixed hash bucket 1/4, seed ${seed}; label-independent split`, n: residuals.length,
      median_abs_log_error: medAbs(errors), within_3x: errors.filter(value => Math.abs(value) <= Math.log(3)).length / errors.length,
      residuals,
    });
  }

  const fitted = fullFit;
  const seedFit = fitted ?? fit([{slug: '__fallback__', category: '', tvl_usd: 1, change_7d: 0, listed_at: null, mcap_usd: 1, as_of: asof}], [0]);
  const pointBySlug = new Map<string, {logValue: number; integerValue: number}>();
  const bootstrapBySlug = new Map<string, number[]>();
  for (const row of candidates) {
    const {logMultiple} = predict(seedFit, {...row, as_of: asof});
    const logValue = logTvl(row) + logMultiple;
    pointBySlug.set(String(row.slug), {logValue, integerValue: safeValue(logValue)});
    bootstrapBySlug.set(String(row.slug), []);
  }
  const bootstrapDraws = comps.length >= 3 ? 180 : 0;
  const random = seeded(20261127);
  // Each resampled ridge model predicts every target once; no per-target refit.
  for (let draw = 0; draw < bootstrapDraws; draw++) {
    const sample = Array.from({length: comps.length}, () => Math.floor(random() * comps.length));
    const bootFit = fit(controlFeatures, sample);
    for (const row of candidates) {
      const logValue = logTvl(row) + predict(bootFit, {...row, as_of: asof}).logMultiple;
      bootstrapBySlug.get(String(row.slug))!.push(logValue);
    }
  }

  const peerPool = protocols.filter((_, i) => ['qualifying', 'watchlist-qualifying', 'traded'].includes(auditStates[i].state));
  const resultRows = candidates.map(row => {
    const slug = String(row.slug), point = pointBySlug.get(slug)!;
    const age = row.listed_at ? dayAge(row.listed_at, asof) : null;
    const draws = bootstrapBySlug.get(slug) ?? [];
    const fallbackLow = point.logValue - Math.log(3), fallbackHigh = point.logValue + Math.log(3);
    const lowLog = draws.length ? Math.min(point.logValue, quantile(draws, 0.025)) : fallbackLow;
    const highLog = draws.length ? Math.max(point.logValue, quantile(draws, 0.975)) : fallbackHigh;
    const valueLow = Math.max(1, Math.floor(Math.exp(clampLogValue(lowLog))));
    const valueHigh = Math.max(point.integerValue, Math.ceil(Math.exp(clampLogValue(highLog))));
    return {
      slug: row.slug, name: String(row.name ?? row.slug), rank: 0, implied_value_usd: point.integerValue,
      farm_steps: [...FARM_STEPS], category: row.category ?? null, chains: Array.isArray(row.chains) ? [...row.chains] : [],
      tvl_usd: Number(row.tvl_usd), change_7d: finite(row.change_7d), age_days: age, watchlist: watchlist.has(slug),
      value_low: Math.min(valueLow, point.integerValue), value_high: valueHigh,
      odds: peerOdds({...row, as_of: asof}, age, peerPool, stateBySlug),
      feature_terms: makeFeatureTerms(seedFit, row, asof, point.integerValue),
    };
  }).sort((a, b) => b.implied_value_usd - a.implied_value_usd || String(a.slug).localeCompare(String(b.slug)));
  resultRows.forEach((row, i) => { row.rank = i + 1; });

  let curveIntercept = 0, curveSlope = 1, curveScale = 0;
  const curveX = comps.map(row => Math.log(Number(row.tvl_usd)));
  const curveY = comps.map(row => Math.log(Number(row.mcap_usd)));
  if (comps.length) {
    const xm = curveX.reduce((sum, value) => sum + value, 0) / comps.length;
    const ym = curveY.reduce((sum, value) => sum + value, 0) / comps.length;
    const denominator = curveX.reduce((sum, value) => sum + (value - xm) ** 2, 0);
    curveSlope = denominator ? curveX.reduce((sum, value, i) => sum + (value - xm) * (curveY[i] - ym), 0) / denominator : 1;
    curveIntercept = ym - curveSlope * xm;
    const residuals = curveY.map((value, i) => value - (curveIntercept + curveSlope * curveX[i]));
    curveScale = Math.sqrt(residuals.reduce((sum, value) => sum + value * value, 0) / Math.max(1, residuals.length - 2));
  }

  const featureNames = seedFit.names;
  const model = {
    name: 'Frozen fee+revenue ridge control', target: 'log(mcap_usd/tvl_usd)',
    sidecar_features: [...SIDE_FEATURES], feature_names: featureNames,
    coefficients: seedFit.names.map((name, i) => ({name, coefficient: seedFit.beta[i], penalty: seedFit.penalties[i]})),
    transforms: {
      log_tvl_centered: 'ln(max(1, TVL_USD)) minus training mean',
      change_7d_clipped_fraction: 'missing to 0; clamp percentage input to [-60,120], then divide by 100',
      log_age_centered: 'ln(max(1, age_days)) minus ln(365); missing listing date uses 365 days',
      category: 'one-hot levels observed in training rows only',
      fees_yield_standardized: 'frozen asinh(annualized fees/TVL) sidecar value; training-median imputation, then training mean and population SD scaling',
      revenue_yield_standardized: 'frozen asinh(annualized revenue/TVL) sidecar value; training-median imputation, then training mean and population SD scaling',
      missing_indicators: 'one indicator per sidecar feature; 1 when the original value is missing',
    },
    preprocessing: {
      training_rows: comps.length, log_tvl_center: seedFit.tvlCenter, category_levels: seedFit.categories,
      sidecar: SIDE_FEATURES.map((name, i) => ({name, median: seedFit.medians[i], mean: seedFit.means[i], population_sd: seedFit.scales[i]})),
      fit_scope: 'comparables only; all preprocessing statistics are train-only in holdouts and bootstrap draws',
    },
    penalties: {intercept: 0, log_tvl_slope: 10, change_7d: 1000, log_age: 1000, category_dummy: 100, sidecar_standardized: 10, missing_indicator: 100},
    bootstrap: {draws: bootstrapDraws, seed: 20261127, estimand: 'fitted-mean resampling uncertainty; not predictive coverage'},
  };
  const referenceLoo = 1.1467603188865363;
  const researchControl = {
    name: 'frozen fee+revenue ridge leave-one-out reproduction', n: researchResiduals.length,
    loo_median_abs_log_error: researchResiduals.length ? medAbs(researchLoo) : null,
    reference_loo_median_abs_log_error: referenceLoo,
    difference_from_reference: researchResiduals.length ? medAbs(researchLoo) - referenceLoo : null,
    residuals: researchResiduals,
  };
  const validationProtocol = 'Two fixed slug-hash holdouts, selected independently of labels; all transforms and fits are train-only. These are retrospective post-selection diagnostics, not untouched blind tests.';
  const validationNotes = [
    'The LOO control metric reproduces the frozen fee+revenue research control; it is informational, not a new sweep or selection target.',
    'Residuals are observed minus predicted in log(market-cap/TVL) units.',
    'Snapshot metadata vintage is unverified; no future launch probability is identified.',
  ];
  const validationSummary = {
    status: evaluations.length === 2 ? 'completed' : 'insufficient data', protocol: validationProtocol,
    evaluations: evaluations.map(({name, split, n, median_abs_log_error, within_3x}) => ({name, split, n, median_abs_log_error, within_3x})),
    research_control: {
      name: researchControl.name, n: researchControl.n,
      loo_median_abs_log_error: researchControl.loo_median_abs_log_error,
      reference_loo_median_abs_log_error: researchControl.reference_loo_median_abs_log_error,
      difference_from_reference: researchControl.difference_from_reference,
    },
    notes: [...validationNotes],
  };
  const curveMethod = 'Descriptive OLS: log_market_cap = intercept + slope * log_TVL; observed comparable scatter only.';
  const curveSummary = {
    method: curveMethod, n: comps.length, intercept: curveIntercept, slope: curveSlope, residual_scale: curveScale,
  };
  const summary = {
    as_of: asof, input_rows: protocols.length, qualifying_rows: resultRows.length,
    watchlist_rows: resultRows.filter(row => row.watchlist).length, peer_rows: peerPool.length,
    value_training_rows: comps.length, excluded_rows: protocols.length - resultRows.length, caveat: CAVEAT,
  };
  return {
    rows: resultRows, summary, audit,
    model,
    validation: {
      status: validationSummary.status, protocol: validationSummary.protocol,
      evaluations, research_control: researchControl, notes: validationNotes, summary: validationSummary,
    },
    curve: {
      ...curveSummary, summary: curveSummary,
      points: comps.map(row => ({slug: row.slug, tvl_usd: Number(row.tvl_usd), market_cap_usd: Number(row.mcap_usd)})),
    },
    limits: LIMITS,
  };
}
