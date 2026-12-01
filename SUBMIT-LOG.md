# Token Radar — build & submit log

Competition: token-radar-01 ("Build the best token launch radar", $1,325 USDC,
10 paid places, 1st $1,000). Deadline 14 Dec 2026 10:00 UTC (17:00 WIB).
Account: @deni-saputra-2, wallet 94HBZZawr3DshFHbA3nJ1x8GQbU2ofU145K9dzk7zHiW.

## Build (1 Dec 2026, fresh session)

- Kit downloaded from https://make.fun/c/token-radar-01/kit and verified:
  kit.json bundle_sha256 ea1c9dccab78e6846655e81b921a79465c7267677ea2e0908624ddbc8a012d43,
  all 20 files match their kit.json sha256. Sealed snapshot as_of 2026-11-14,
  758 protocols, watchlist 40, floor $50M.
- Model radar-2-fit, written fresh in-session (lib/model.ts + main.ts):
  per-category median mcap/TVL fitted from the snapshot's 128 live-token
  protocols (winsorised at 2x, shrunk toward the global median 0.214x with
  strength 8, capped at 1.0); growth at half weight, clamped [-60,+120]%;
  maturity 0.6 + min(age,1095)/1095 x 0.4. Launch odds from category launch
  rates x age-band factors. Integrity strip per the watchlist rule.
- Board: 178 rows (40 watchlist + 138 early below the floor), ranks 1..178,
  total implied value $3.60B. Top: Steakhouse Financial $896.5M, Gauntlet
  $533.9M, Veda $216.1M.
- Held-out check (5 folds by slug, computed at run time): median error 91.1%
  fitted multiples, 88.9% global median alone, 88.7% flat 0.25. Stated in the
  dashboard: the fit does not beat the global median at pricing; it is kept
  for the in-sample category separation, and the board is a ranking.
- Dashboard: index.html + app.css + app.js (35,820 bytes total, no network),
  sortable/filterable board, per-protocol detail with an in-page recompute
  check and a farm-plan check. Both checks verified ✓ on 14 sampled detail
  pages covering every farm-action branch.
- Screenshots: 3 x 1440x900 PNG (board, detail, filtered), 118-128 KB each.

## Verification (1 Dec 2026)

- Two runs of main.ts byte-identical (board.json a315f0a923a43ab4394048ee12c97e1e52be7820aeca700f3eb973ebabafdb47,
  data.js 22942e19054360165c61f044b20c633fdbf1d9877314fe588d325e8e3c4846ce,
  dossier.json 4f35325d0d1b0e4ddaba5588aff23ad8e39258c84c6ce5404e653a016d202d29).
- Gate self-check 7/7 PASS: dashboard_files, board_file, sorted_by_value,
  coverage (40/40), farm_steps, screenshots, dossier_matches (byte-identical
  rebuild, 529,560 bytes, under the 1.5 MiB cap; dossier text 36,084 bytes,
  under the 65,536 cap so the judge reads the whole dashboard source).
- Repo: danigbest/token-radar-01 (public, created 2026-12-01T07:16:48Z, after
  the competition opened). Text files pushed via github push-files, commit
  9a04a9f5920e6635a4ef53fc06395297c7496e7f (branch main, 1 Dec 2026 ~07:33 WIB,
  approval card approved). Tree verified: main.ts, lib/model.ts,
  vendor/makefun-board.ts, dashboard/{index.html, app.css, app.js}, README.md,
  LICENSE, .makefun/owner.json, SUBMIT-LOG.md. Screenshots (PNG) still need
  upload via browser — push-files is text-only. Repo About (homepage +
  topics) also still to set via browser.

## Submissions

- (pending parent go-ahead to bundle + submit)
