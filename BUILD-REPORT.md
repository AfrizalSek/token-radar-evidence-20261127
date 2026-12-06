# Token Radar — preview audit coverage

Task `vol-token-radar-varian-baru--001`. New variant based on `8160323`, not a rewrite of that commit. **NO SUBMIT / RESUBMIT / final-entry change.** Only Mus Mus may submit after Afrizal explicitly approves the final preview.

## Change from baseline

- All **198 candidates** retain byte-identical `board.json`, including every model value, odds record, rank, farm plan and watchlist flag. Candidate CSV and inspector remain candidate-only. `model.ts` and `farm.ts` are unchanged.
- **71 records** removed from the earlier `4835bb3` board are displayed in a separate, open **Diaudit & Dikeluarkan** section. Every row has **Bukan kandidat**, its current audit reason and matched snapshot category or exchange prefix. WBTC and USDT0 are audit-only, without values, ranks, odds or farm plans. Display ordering uses observed TVL only.
- Total displayed coverage is explicitly **269 = 198 candidates + 71 excluded**, not 269 launch opportunities. The full audit remains **758 unique protocols**, including **40/40 watchlist** candidates. The 71 shown exclusions are not a claim that all 560 noncandidates are these 71.
- Full JSON evidence exports candidate and excluded arrays separately. Candidate filters do not remove the audit section or mix its records into candidate controls/exports.
- Four real Chromium screenshots cover board, detail, filtered board and excluded audit. Offline artifacts and the dossier are rebuilt from the official frozen input.

## Verified locally

- Baseline suite before changes: **31 pass, 0 fail, 0 skip**.
- Test-first RED→GREEN: missing 71-row export; missing audit UI/reasons/coverage; real-data capture missing the fourth audit screenshot. Native sessions contain actual failures and fixes.
- Final suite: **39 pass, 0 fail, 0 skip**, separately on **Node 22.23.5** and **Node 24.22.2**. Includes real Chromium tests, 198+71 full-size fixture, official-data capture, malicious-text escaping, candidate exports, responsive layout and sealed 0444/0555 source regression.
- Official-data browser capture confirms all 198 candidates and 71 separate audit rows; every audit reason and matched evidence is rendered. WBTC/USDT0 never enter candidates or CSV. All 758 audit states and full held-out residuals survive JSON export. No external requests or JS errors.
- Final builds on Node22 and Node24 produced **11 byte-identical output files**. Candidate board SHA256 remains `e929d01fbbf4633eb7f0d5296e5d39fac5ea3e2630eda4d9b038e7be0bff3c4a`.
- Official input SHA256 `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`. Fixture, sidecar, vendor, model and farm hashes unchanged.
- Dashboard source **63,076 bytes**; dossier source text **63,419/65,536 bytes**, no omitted/truncated lines or files. Dossier **1,276,177 bytes**, within 1.5 MiB.
- PNGs at **1440×1000**: **263,900 / 274,863 / 197,668 / 171,118 bytes**, all within 512 KiB. Vision endpoint returned `Model is unavailable`; there is **no independent visual approval**. DOM/layout tests are narrower evidence.

## Review, packaging and gate

The independent reviewer must inspect the complete diff against `8160323`; its actual identity and verdict, final commit SHA, native transcript bundle hash, exact-commit check JSON, preview ZIP hash and verified publication handles are reported in the VOL result after those steps run. Historical files under `evidence/` describe earlier revisions; `variant-verification.json` and this report describe this variant.

The local kit was freshly downloaded at served level **142**, and all 20 files matched its hash manifest. The full native transcript bundle must preserve prior original build sessions and real continuation/reviewer families; no reconstructed logs, invented usage, omitted relevant sessions or provider changes are permitted. Run the current kit `check --commit <final-sha> --transcripts <bundle> --json` without accessing make.fun credentials. This preflight is not a scorer or a judge result.

**Recommendation: do not submit automatically.** The breadth hypothesis is unproven, and no score improvement is claimed. Preview approval by Afrizal via Mus Mus remains mandatory. No wallet, keypair or make.fun credential is needed for this build/check workflow.

Open `artifacts/dashboard/index.html` directly. Evidence logs and final packaging reports live outside the source tree under `/home/ubuntu/.vol/artifacts/vol-token-radar-varian-baru--001/`.
