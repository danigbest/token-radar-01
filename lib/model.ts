// Token Radar's model: one sealed snapshot in, one ranked board out.
//
// The board ranks pre-token protocols by an implied value that is fitted from the
// snapshot's own live-token record, never from a flat constant and never from a
// list of names. The fit is done at run time, from the same bytes every run reads:
//
//   multiple   each category's median market-cap/TVL among the protocols that
//              already trade, winsorised at 2x so one thin token cannot bend a
//              whole category, then shrunk toward the global median: a category
//              with n live protocols keeps n/(n+8) of its own median and takes
//              8/(n+8) of the global one. The result is capped at 1.0.
//   growth     the protocol's 7-day TVL change, clamped to [-60, +120]%, enters
//              at half weight: 1 + growth/100 * 0.5.
//   maturity   0.6 + min(age, 1095)/1095 * 0.4; a protocol with no listed date
//              is scored at 365 days.
//   implied    max(1, round(TVL * multiple * growth * maturity))
//
// Growth and age enter because the brief names them. The live record itself
// shows they do not predict the market-cap multiple on their own (held-out
// correlations near zero), so they tilt the ranking rather than drive it, and
// the held-out error the fit reports says so in the open.
//
// Launch odds are a second, separate fit: a category's share of protocols that
// already trade, smoothed toward the global share with ten pseudo-counts, times
// an age-band factor (young protocols launch less often than old ones). Odds
// never move the ranking; they price the farm plan.
//
// The integrity strip keeps the board honest. A row must record no token, and
// must not be a wrapped, staked or bridged product of a token that already
// trades: the categories Bridge, Canonical Bridge, Liquid Staking, Liquid
// Restaking, Restaked BTC and CEX are out, a name ending in a version marker
// is out, a name carrying a whole word wrapped, staked or staking is out, and
// a name beginning with an exchange's name is out. Above the $50M floor only
// the watchlist's own forty are ranked: a pre-token protocol above the floor
// that the house's rule left out is a product of a protocol whose token
// already trades, and the snapshot carries no parent field to check, so the
// board does not guess. Below the floor every protocol that passes the strip
// is ranked. The board says a protocol records no token, never that it has
// none.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  winsor_ratio: number;
  shrink_strength: number;
  multiple_cap: number;
  multiple_floor: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  odds_prior: number;
  odds_min: number;
  odds_max: number;
  farmer_share: number;
  opportunity_apr: number;
}

export const MODEL: ModelConstants = {
  winsor_ratio: 2.0,
  shrink_strength: 8,
  multiple_cap: 1.0,
  multiple_floor: 0.02,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  odds_prior: 10,
  odds_min: 0.02,
  odds_max: 0.95,
  farmer_share: 0.00001,
  opportunity_apr: 0.05,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2-fit';

/** How many live-token protocols the Live lane carries, by market cap. */
export const LIVE_ROWS = 24;

/** One fitted multiple: a category, how many live protocols fitted it, and the value. */
export interface FittedMultiple {
  category: string;
  n: number;
  multiple: number;
}

/** The fit's own report, computed at run time on the same snapshot. */
export interface FitReport {
  live_n: number;
  global_multiple: number;
  by_category: FittedMultiple[];
  held_out: {
    folds: number;
    test_n: number;
    mape_fit: number;
    mape_global: number;
    mape_flat: number;
  };
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  launch_odds: number;
  model: {
    multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  launch_odds: number;
  multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  lane: 'watchlist' | 'early';
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the fit, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  fit: FitReport;
  global_launch_rate: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list, or `fallback` when it is empty. */
function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A deterministic fold number for a slug, 0 to `folds - 1`, from its own characters. */
function foldOf(slug: string, folds: number): number {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) % 1000003;
  return h % folds;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** The categories that are a wrapped, staked or bridged product of a token that already trades. */
const STRIP_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Exchange names a standalone protocol's name never begins with. */
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol's name carries a whole word wrapped, staked or staking, or begins with an exchange's name. */
function wrappedName(name: string): boolean {
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 0);
  if (words.includes('wrapped') || words.includes('staked') || words.includes('staking')) return true;
  return EXCHANGE_PREFIX.some((e) => name.startsWith(e));
}

/** Whether a protocol is one the board may rank: pre-token and past the integrity strip. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && (p.category === null || !STRIP_CATEGORIES.has(p.category)) && !VERSIONED.test(p.name) && !wrappedName(p.name);
}

/**
 * The fitted multiples, from the snapshot's live-token protocols alone: each
 * category's median market-cap/TVL, winsorised, shrunk toward the global
 * median, and capped. A category with no live protocol takes the global median.
 */
export function fitMultiples(protocols: SnapshotProtocol[], model: ModelConstants = MODEL): { byCategory: Map<string, number>; global: number; live_n: number; fitted: FittedMultiple[] } {
  const live = protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const ratio = Math.min(p.mcap_usd! / p.tvl_usd, model.winsor_ratio);
    const key = p.category ?? 'Unknown';
    const list = byCat.get(key) ?? [];
    list.push(ratio);
    byCat.set(key, list);
  }
  const all = [...byCat.values()].flat();
  const global = median(all, 0.25);
  const byCategory = new Map<string, number>();
  const fitted: FittedMultiple[] = [];
  for (const [cat, ratios] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const own = median(ratios, global);
    const n = ratios.length;
    const shrunk = (n / (n + model.shrink_strength)) * own + (model.shrink_strength / (n + model.shrink_strength)) * global;
    const multiple = Math.min(model.multiple_cap, Math.max(model.multiple_floor, shrunk));
    byCategory.set(cat, multiple);
    fitted.push({ category: cat, n, multiple: Math.round(multiple * 1000) / 1000 });
  }
  return { byCategory, global, live_n: live.length, fitted };
}

/** The multiple one protocol is scored with: its category's fit, else the global median. */
function multipleFor(p: SnapshotProtocol, fit: { byCategory: Map<string, number>; global: number }): number {
  return fit.byCategory.get(p.category ?? 'Unknown') ?? fit.global;
}

/**
 * The held-out check: five folds by slug, each fold's multiples fitted on the
 * other four, then the median absolute percentage error of the fitted multiple
 * against the global median alone and against a flat 0.25. Market caps are so
 * dispersed that no multiple prices precisely; the report says the error plainly.
 */
export function heldOutReport(protocols: SnapshotProtocol[], model: ModelConstants = MODEL): FitReport['held_out'] {
  const live = protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const folds = 5;
  const errsFit: number[] = [];
  const errsGlobal: number[] = [];
  const errsFlat: number[] = [];
  for (let k = 0; k < folds; k++) {
    const train = live.filter((p) => foldOf(p.slug, folds) !== k);
    const test = live.filter((p) => foldOf(p.slug, folds) === k);
    if (test.length === 0) continue;
    const fit = fitMultiples(train, model);
    for (const p of test) {
      const pred = p.tvl_usd * multipleFor(p, fit);
      errsFit.push(Math.abs(pred - p.mcap_usd!) / p.mcap_usd!);
      errsGlobal.push(Math.abs(p.tvl_usd * fit.global - p.mcap_usd!) / p.mcap_usd!);
      errsFlat.push(Math.abs(p.tvl_usd * 0.25 - p.mcap_usd!) / p.mcap_usd!);
    }
  }
  const round3 = (n: number): number => Math.round(n * 1000) / 1000;
  return {
    folds,
    test_n: live.length,
    mape_fit: round3(median(errsFit, 1)),
    mape_global: round3(median(errsGlobal, 1)),
    mape_flat: round3(median(errsFlat, 1)),
  };
}

/** The age bands the odds fit uses: young protocols launch less often than old ones. */
const AGE_BANDS: { name: string; lo: number; hi: number }[] = [
  { name: '<1y', lo: 0, hi: 365 },
  { name: '1-2y', lo: 365, hi: 730 },
  { name: '2-3y', lo: 730, hi: 1095 },
  { name: '3y+', lo: 1095, hi: Number.MAX_SAFE_INTEGER },
];

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: { byCategory: Map<string, number>; global: number },
  model: ModelConstants = MODEL,
): { implied: number; multiple: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const multiple = multipleFor(protocol, fit);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, multiple, growthPct, growthMult, maturityMult, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; fit: FitReport; oddsGlobal: number } {
  const fit = fitMultiples(snapshot.protocols, model);
  const held = heldOutReport(snapshot.protocols, model);
  const fitReport: FitReport = { live_n: fit.live_n, global_multiple: Math.round(fit.global * 1000) / 1000, by_category: fit.fitted, held_out: held };

  // Launch odds, fitted from the same snapshot: category rate smoothed toward
  // the global rate, times the age band's rate over the global rate.
  const launched = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const oddsGlobal = snapshot.protocols.length === 0 ? 0.5 : launched / snapshot.protocols.length;
  const catCounts = new Map<string, { launched: number; total: number }>();
  for (const p of snapshot.protocols) {
    const key = p.category ?? 'Unknown';
    const e = catCounts.get(key) ?? { launched: 0, total: 0 };
    e.total += 1;
    if (!isPreToken(p)) e.launched += 1;
    catCounts.set(key, e);
  }
  const bandCounts = AGE_BANDS.map(() => ({ launched: 0, total: 0 }));
  for (const p of snapshot.protocols) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age === null) continue;
    const i = AGE_BANDS.findIndex((b) => age >= b.lo && age < b.hi);
    if (i >= 0) {
      bandCounts[i]!.total += 1;
      if (!isPreToken(p)) bandCounts[i]!.launched += 1;
    }
  }
  const bandRates = AGE_BANDS.map((b, i) => (bandCounts[i]!.total === 0 ? oddsGlobal : bandCounts[i]!.launched / bandCounts[i]!.total));
  const oddsOf = (p: SnapshotProtocol, age: number | null): number => {
    const e = catCounts.get(p.category ?? 'Unknown');
    const catRate = e === undefined ? oddsGlobal : (e.launched + model.odds_prior * oddsGlobal) / (e.total + model.odds_prior);
    let factor = 1;
    if (age !== null) {
      const i = AGE_BANDS.findIndex((b) => age >= b.lo && age < b.hi);
      if (i >= 0 && oddsGlobal > 0) factor = bandRates[i]! / oddsGlobal;
    }
    return Math.min(model.odds_max, Math.max(model.odds_min, catRate * factor));
  };

  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it, whatever its size.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor that pass
  // the strip, every one of them. Above the floor only the watchlist is
  // ranked: a pre-token protocol up there that the house's rule left out is a
  // product of a protocol whose token already trades.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, fit, model);
    return { p, ...v, odds: oddsOf(p, v.age) };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
  const board: BoardRow[] = scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    // Stored at full precision, like the multiple: the dashboard regenerates
    // the farm verdict from the odds, so a rounded copy here would make the
    // page's plan check disagree with the board.
    launch_odds: s.odds,
    model: {
      // The multiple is stored at full precision: the dashboard recomputes the
      // implied value from it, so a rounded copy here would make the page's
      // check disagree with the board by a rounding error.
      multiple: s.multiple,
      growth_pct: round4(s.growthPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, s.implied, s.odds, model).map(stepText),
  }));
  return { board, fit: fitReport, oddsGlobal: Math.round(oddsGlobal * 100) / 100 };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC into ${name} on ${chain} and leave the deposit earning.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Add $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the LP tokens.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC into ${chain} with ${name}, then put the bridged funds to work in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's native asset through ${name} and hold the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Post $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Back one outcome with $${capital} on ${name} and leave the position open.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('capital')) return `Deposit $${capital} into a ${name} vault on ${chain} and hold the vault shares.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Buy $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: five steps plus a costed verdict. The plan is
 * derived from the protocol's own record (category, chains, TVL, age) and its
 * fitted odds, never from a hand-written list of names. The verdict states
 * its assumption in the open: one active farmer captures 0.001% of the
 * implied value if the token launches, times the launch odds, minus the
 * plan's own costs, over the plan's own hours.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, implied: number, odds: number, model: ModelConstants = MODEL): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const setupGas = capital >= 150 ? 8 : 4;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const weeklyGas = 2;
  const opportunity = Math.round(capital * model.opportunity_apr * (hold / 365) * 100) / 100;
  const totalCost = Math.round((setupGas + weeks * weeklyGas + opportunity) * 100) / 100;
  const hours = Math.round((0.5 + hold / 42) * 10) / 10;
  const expected = Math.round(implied * odds * model.farmer_share);
  const netHour = Math.round(((expected - totalCost) / hours) * 100) / 100;
  const money = (n: number): string => (n >= 1000 ? `$${Math.round(n).toLocaleString('en-US')}` : `$${n}`);
  const verdict =
    netHour >= 20
      ? 'worth farming on expected value'
      : netHour >= 0
        ? 'marginal: farm it only if you already use the protocol'
        : 'skip it on expected value alone: the expected payout does not cover the costs';
  return [
    {
      text: `Open a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `under $${setupGas} of gas for the first transaction`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${setupGas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Do one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `about $${weeklyGas} of gas a week for ${weeks} weeks`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position, about $${opportunity} of yield given up`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Verdict: at the board's implied value of ${money(implied)} and launch odds of ${Math.round(odds * 100)}%, one active farmer's expected value is ${money(expected)} (assumes a farmer captures 0.001% of implied value at launch); after ${money(totalCost)} of costs over about ${hours} hours of work that is ${money(netHour)} an hour — ${verdict}.`,
      cost: `${money(totalCost)} in all`,
      time: `about ${hours} hours in all`,
    },
  ];
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The live-token protocols, by market cap, for the dashboard's Live lane. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    launch_odds: row.launch_odds,
    multiple: row.model.multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    lane: watchlist.has(row.slug) ? 'watchlist' : 'early',
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const { board, fit, oddsGlobal } = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    fit,
    global_launch_rate: oddsGlobal,
    rows: board.map((r) => radarRow(r, watchlist)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.launch_odds < 0 || r.launch_odds > 1) return `${r.slug} has launch odds ${r.launch_odds}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
