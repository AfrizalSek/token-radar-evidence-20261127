# Token radar model contract

`model.ts` is a Node 22 standard-library TypeScript module. It exports:

```ts
export function buildRadar(snapshot: Snapshot): RadarResult;
```

The builder is deterministic for a frozen snapshot. It does not access the network or mutate the snapshot.

## Presentation-only excluded coverage

`excluded.ts` runs after `buildRadar` and `buildFarm`, never as an input to them. It returns `excluded_rows` and `coverage`. The former is the difference between the legacy `4835bb3` candidate predicate and the unchanged current candidate set: 71 on the official snapshot. It is not the full noncandidate audit (560 records), which remains available under `audit.states`. Display-only rows are ordered by observed TVL, not by an implied-value rank.

Each excluded record has `{slug,name,category,chains,tvl_usd,state,reasons,exclusion_evidence,candidate:false}`. Reasons are copied from the authoritative current audit; `exclusion_evidence` shows the matched source category or exchange prefix. No excluded record carries rank, value, odds, feature terms, farm or farm steps. Candidate-only CSV and `board.json` retain all 198 original rows and no excluded rows; full JSON evidence exports both separately. `coverage` explicitly reports `candidate_rows:198`, `excluded_rows:71`, `total_rows:269`, `baseline_commit:'8160323'`. This total does not change the model summary's qualifying count. Regression tests pin candidate bytes and all model/odds/farm/validation/audit fields to baseline hashes.

## `RadarResult`

```ts
interface RadarResult {
  rows: RadarRow[];       // qualifying pre-token rows, ranked by implied value
  summary: {
    as_of: string;
    input_rows: number;
    qualifying_rows: number;
    watchlist_rows: number;
    peer_rows: number;
    value_training_rows: number;
    excluded_rows: number;
    caveat: string;
  };
  audit: {
    input_rows: number;
    states: AuditState[]; // one disjoint state for every input protocol
    counts: Record<string, number>;
  };
  model: ModelSummary;    // compact fitted control, transforms and train-only parameters
  validation: ValidationReport;
  curve: SizeCurve;
  limits: string[];
}
```

Each `RadarRow` contains:

```ts
{
  slug: string;
  name: string;
  rank: number;             // conditional rank among returned pre-token rows
  implied_value_usd: number;
  farm_steps: FarmStep[];  // parent/UI may render these; model supplies the plan
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  watchlist: boolean;
  value_low: number;
  value_high: number;
  odds: {
    estimate: number;
    low: number;
    high: number;
    n: number;
    k: number;
    strata: { category: string; size: string; age: string };
    fallback_level: 'category_size_age' | 'category_size' | 'category' | 'global';
    method: string;
  };
  feature_terms: Record<string, number>;
}
```

`AuditState` has `{ slug, state, reasons }`; `state` is one of `qualifying`, `watchlist-qualifying`, `traded`, `wrapped-or-staked`, `versioned`, `exchange`, or `other-excluded`. States are mutually exclusive and the audit covers every snapshot protocol exactly once. A positive market cap, nonempty `gecko_id`, or nonempty symbol is enough to classify a record as traded even when market cap is missing. Conservative wrapper/version/exchange and invalid-TVL exclusions take precedence. The watchlist is authoritative for the watchlist flag; it is a floor, not a row cap.

`ModelSummary` contains:

```ts
{
  name: string;
  target: string;
  sidecar_features: string[];
  feature_names: string[];
  coefficients: { name: string; coefficient: number; penalty: number }[];
  transforms: Record<string, string>;
  preprocessing: { training_rows: number; log_tvl_center: number; category_levels: string[]; sidecar: { name: string; median: number; mean: number; population_sd: number }[]; fit_scope: string };
  penalties: Record<string, number>;
  bootstrap: { draws: number; seed: number; estimand: string };
}
```

`ModelSummary` contains the frozen fee+revenue ridge `target`, `sidecar_features`, `feature_names`, aligned `coefficients` (name, coefficient and penalty), `transforms`, train-only `preprocessing` statistics, declared ridge `penalties`, and seeded bootstrap design. Only `fees_yield` and `revenue_yield` from the sidecar enter this control; sidecar metadata is not used as a target or predictor. The label is `log(mcap_usd/tvl_usd)`. Each row's `feature_terms` gives numerical additive contributions from the fitted design plus `log_tvl_offset` and a bounded-value/rounding correction; their sum is `log(implied_value_usd)`.

`ValidationReport` contains `status`, `protocol`, two full `evaluations`, `research_control`, a compact `summary`, and `notes`. Each full evaluation contains `name`, `split`, `n`, `median_abs_log_error`, `within_3x`, and residuals with `slug`, `observed_log_value`, `predicted_log_value`, and `error_log`. The compact summary retains those headline metrics and the LOO control result, but omits residual arrays so it can be embedded in the proof dossier; complete residuals remain in the `data.js` export. The separate LOO research-control record includes the 119-comparable metric and residuals for reproducibility. The two hash holdouts are fixed, train-only, retrospective post-selection diagnostics, not untouched blind tests. The historical 1.146760 LOO number is an informational reproduction control, not a new sweep or selection target.

`SizeCurve` contains `method`, `n`, `intercept`, `slope`, `residual_scale`, a compact `summary` without scatter points, and observed comparable `points` with `slug`, `tvl_usd`, and `market_cap_usd`. Coefficients use `log(market_cap_usd) = intercept + slope * log(TVL_USD)`, matching the UI's plotted cap curve. It is descriptive, not a causal law.

Value uses the frozen fee+revenue sidecar when a matching record is available. Training medians, means, scales, category vocabulary, and ridge fit are learned from training rows only. Each bootstrap draw fits once, then predicts all candidates; bands describe fitted-mean resampling uncertainty, not calibrated predictive coverage. Peer strata are category × size (`<1m`, `1m-10m`, `10m-100m`, `>=100m` TVL) × age (`0-180d`, `181-730d`, `>730d`, `unknown`). If a stratum has fewer than five other eligible records, the method transparently backs off in order to category × size, category, then global. `k/n` counts observed token records (`gecko_id`, symbol, or positive market cap), always excluding the subject. The displayed point fraction uses Jeffreys smoothing `(k+0.5)/(n+1)`; its bounds are Wilson 95% intervals around the observed fraction. These are **not** calibrated future-launch probabilities because the snapshot has no launch/censoring history.
