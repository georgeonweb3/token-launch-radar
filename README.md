# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/georgeonweb3/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/georgeonweb3/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every protocol in the sealed DefiLlama snapshot (2026-11-14) that records no token, ranked by what its launch would be worth. Implied value comes from the live market — a log-log size curve fitted on the 128 tokens that trade, times the protocol's own category multiple, times growth and maturity — and the model is blind-tested on three time splits (median error x2.73–x3.14, against x5.24 for the house model). All 40 watchlist protocols covered, 200 rows ranked, every farm plan netted to the dollar with a FARM / THIN / SKIP verdict. 758 protocols audited.

## Run it

```sh
node main.ts
```

In the grading sandbox the sealed snapshot is mounted at /input and the output goes to /output. To run it locally against a snapshot file:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Node 22 or later, standard library only, no install. The program is deterministic: two runs write identical bytes.

## What is inside

- `main.ts` — reads the snapshot, scores the board, writes `board.json`, `data.js`, the dashboard and the screenshots, then the dossier.
- `lib/model.ts` — the radar-2 model: size curve + shrunk category multiples + growth + maturity, blind-tested at run time, farm economics with FARM / THIN / SKIP verdicts.
- `dashboard/` — the static page (board, detail view per protocol, live-token view, method). No framework, no network.
- `screenshots/` — board, detail view, filtered view, method view (blind-test table).
- `test/model.test.ts` — gate bounds, coverage, determinism and blind-test checks. Run: `node --test test/model.test.ts` (10 tests).
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored from the kit.

---

Entered on [make.fun](https://make.fun/?ref=eqkgefdh&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards
