# Token Radar — Evidence Monitor

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/AfrizalSek/token-radar-evidence-20261127/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/AfrizalSek/token-radar-evidence-20261127/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Offline research dashboard for `token-radar-01`. **Local fix candidate; not resubmitted.** The frozen snapshot records 758 protocols and a 40-protocol mandatory watchlist; this candidate ranks 198 records after wrapped/bridge/staking and exchange exclusions. Value is conditional hypothetical token market capitalization, not a payout or investment recommendation. The previous `4835bb3` entry remains unchanged on the competition server.

## Build and inspect

Production requires Node.js 22.18+ and uses only the standard library. `fixtures/snapshot.json` is a compact, data-identical JSON copy of the sealed kit input for portable local builds/tests (whitespace only differs); the evaluator still mounts its own unmodified `/input/snapshot.json`.

```sh
node main.ts --input fixtures/snapshot.json --output out --preview
node scripts/capture.cjs out
node main.ts --input fixtures/snapshot.json --output out
```

Open `artifacts/dashboard/index.html` from a downloaded repository for the already-built preview, or rebuild and open `out/dashboard/index.html` directly in a browser. The page loads sibling `../data.js`, never a remote API. The capture tool is development-only and needs Playwright plus a working Chromium installation; it is not imported by production.

```sh
node --test tests/*.test.ts tests/*.test.cjs dashboard/ui.test.cjs
node --test dashboard/browser.test.cjs
```

Outputs: `board.json`, `data.js`, `dashboard/`, three real `screenshots/`, and a `dossier.json` generated with the untouched kit library. Final mode refuses a build with missing screenshots. `--preview` deliberately has no dossier.

## Evidence and limitations

- Peer token-record fractions use snapshot peers, not event histories. They cannot identify future launch probability; no calibrated future-launch claim is made.
- Two fixed held-out diagnostics use training-only fitting and transformations, but this is retrospective, post-selection research, **not untouched blind testing**.
- Bootstrap intervals describe fitted-mean uncertainty, not predictive coverage. The log-log size curve is descriptive.
- Farm gas, fees, capital charge, allocation and wallet share are disclosed hypothetical scenarios. Zero token reward is the base case. No transactions, capital deployment or eligibility are implied.
- Complete records, audit assignments and held-out residuals can be exported from the page. Displayed terms and cost formulas support arithmetic reconstruction.
- The historical fee+revenue LOO control `1.146760` is reference information, not a competition score. No improvement in judge score is claimed.
- Winner repositories were withheld. The design recipe came from recurring public titles summarized in the VOL teardown, **not inspected winner code**.

See `MODEL-SCHEMA.md`, `evidence/RESEARCH-CONSTRAINTS.md`, and the final build report for numerical verification and remaining publication/transcript blockers.

## Publication gate

The existing target is `AfrizalSek/token-radar-evidence-20261127`. This fix candidate must have its local commit, any later publication and transcript gates verified separately; badges do not prove the candidate was pushed or judged. `makefun check --commit` is run without a transcript bundle for this task, so `transcripts_present` is expected to fail and other transcript checks cannot be certified. That is not a full passing preflight. No logs or usage are fabricated, and no bundle is created in this scope.

**Do not submit/resubmit or alter final-entry.** Mus Mus must show the final preview and receive Afrizal's explicit SETUJUI first. See `BUILD-REPORT.md` for candidate measurements and `artifacts/dashboard/index.html` for the offline preview.

MIT license; see `LICENSE`.
