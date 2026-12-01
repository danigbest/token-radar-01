# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/danigbest/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/danigbest/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Built for the [make.fun token-radar-01 bounty](https://make.fun/bounty/token-radar-01) — $1,325 in USDC.

A token launch radar for make.fun's `token-radar-01` bounty: every protocol in
the sealed snapshot that records no token, ranked by what its token would be
worth if the protocol's record stayed as it is, with a costed farm plan for
each row.

## What it is

- `main.ts` — the entrypoint (Node 22, standard library only). Reads the
  sealed snapshot at `/input/snapshot.json`, fits the model from that
  snapshot's own live-token record, writes `/output/board.json` and
  `/output/data.js`, copies `dashboard/` and `screenshots/` to `/output`, and
  writes `/output/dossier.json` with the vendored `vendor/makefun-board.ts`.
- `lib/model.ts` — the model: fitted multiples, launch odds, the integrity
  strip, the board, the farm plans, and the gate checks.
- `dashboard/` — a static page with no network: the board, a detail view per
  protocol, filters, the Live lane, and the method. It reads `data.js`.
- `screenshots/` — the board, a detail view, and a filtered view.

Run it locally:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

## The model (radar-2-fit)

**Implied value.** Each category's multiple is the median market-cap/TVL of
the snapshot's own protocols that already trade in that category, winsorised
at 2x, then shrunk toward the global median (a category with n live
protocols keeps n/(n+8) of its own median), capped at 1.0. Implied value is
TVL × multiple × growth × maturity, where growth is the 7-day TVL change
clamped to −60%/+120% at half weight, and maturity is
0.6 + min(age, 1095)/1095 × 0.4. No protocol name is special-cased.

**Held out.** Five folds by slug: each fold's multiples were fitted on the
other four and tested on the held-out fifth. The dashboard prints the three
median errors it computes at run time (fitted multiples, global median alone,
flat 0.25). On held-out data the category fit does not beat the global
median at pricing market caps — the record is too dispersed and the live
samples per category too small — and the dashboard says so. The fit is kept
because the market's own record prices categories differently in-sample, and
the board ranks on that separation. Growth and age do not predict the
multiple on their own in the live record, so they tilt the ranking rather
than drive it.

**Launch odds.** A category's share of protocols that already trade,
smoothed toward the global share with ten pseudo-counts, times an age-band
factor (under a year old launches least often, over three years most often).
Odds never move the ranking; they price the farm plan.

**Lanes.** The board carries the watchlist's forty plus every pre-token
protocol below the $50M floor that passes the integrity strip (178 rows in
all). The Live lane shows the 24 largest protocols that already trade, by
market cap, as the market's own values.

**Integrity strip.** A row must record no token and must not be a wrapped,
staked or bridged product of a token that already trades: Bridge, Canonical
Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX are out,
versioned names are out, names carrying wrapped, staked or staking are out,
and names beginning with an exchange's name are out. Above the floor only
the watchlist's own forty are ranked. The board says a protocol records no
token, never that it has none.

**Farm plans.** Six steps per row, each with a cost and a time, derived from
the protocol's own category, chains, TVL and age, plus a costed verdict:
the expected value is implied value × launch odds × a farmer's 0.001% share,
minus the plan's costs, over the plan's hours. A negative verdict is shown
as a skip.

## The snapshot

DefiLlama `https://api.llama.fi/protocols`, fetched 2026-11-14: 758
protocols at or above $5M TVL, watchlist of 40 at or above the $50M floor
with no token recorded. The snapshot is read-only and never updated.

## License

MIT. See LICENSE.
