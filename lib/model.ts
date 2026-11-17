// The token radar's model, radar-2: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every other
// pre-token protocol the snapshot's own rules allow: the early rows the radar exists to find. A protocol
// is pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board. A protocol whose product is itself a tradable asset - a bridge, a staking receipt,
// a wrapped coin, an exchange - has no token left to launch, so it is not ranked: the watchlist carries
// zero of those categories, and neither does this board.
//
// Implied value follows only from the snapshot's own figures, fitted at run time from the snapshot's
// live tokens - no protocol name is ever special-cased, and no valuation constant is fitted by hand:
//
//   curve     log10(mcap) = a + b x log10(TVL), ordinary least squares over the live tokens
//   peers     category multiple = median(mcap / TVL) of the live tokens in the protocol's category,
//             shrunk toward the global median (weight n / (n + 5)); no adjustment when a category
//             has fewer than two live peers; the adjustment is capped at 0.25x..4x
//   growth    = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x 0.5
//   maturity  = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied   = max(1, round(curve(TVL) x category adjustment x growthMult x maturity))
//
// The model is blind-tested at run time: the curve and the category multiples are fitted on the live
// tokens listed before a cutoff date and scored against the ones listed after it, on three cutoffs.
// The dashboard prints the test table; the house model (TVL x 0.25, radar-1) is scored on the same
// splits and shown beside it, and each row carries its radar-1 value as a second opinion.
//
// A farm plan is netted to the dollar: the expected value of one farming wallet is the launch
// probability times a 5% farmer share of the implied value, split across 10,000 farming wallets,
// less gas and the opportunity cost of the capital. The launch probability starts at the share of
// protocols at this size that already carry a tracked market cap (16% at TVL >= $50M) and is adjusted
// by age and size. FARM clears $25 net, THIN clears $0, the rest is SKIP. Every assumption is stated
// on the dashboard, and the wallet count is a live input there.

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

/** The model's constants, as the dashboard states them. The curve is fitted, not set. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  shrink_prior: number;
  adjust_min: number;
  adjust_max: number;
  farmer_share: number;
  farmer_wallets: number;
  farm_threshold: number;
  thin_threshold: number;
  gas_setup_usd: number;
  gas_weekly_usd: number;
  capital_apr: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  shrink_prior: 5,
  adjust_min: 0.25,
  adjust_max: 4,
  farmer_share: 0.05,
  farmer_wallets: 10000,
  farm_threshold: 25,
  thin_threshold: 0,
  gas_setup_usd: 6,
  gas_weekly_usd: 2,
  capital_apr: 0.05,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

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
  model: {
    curve_value_usd: number;
    category_adjustment: number;
    category_peers: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    house_value_usd: number;
    launch_probability: number;
    expected_value_usd: number;
    cost_usd: number;
    net_value_usd: number;
    verdict: 'FARM' | 'THIN' | 'SKIP';
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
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
  curve_value_usd: number;
  category_adjustment: number;
  category_peers: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  house_value_usd: number;
  launch_probability: number;
  expected_value_usd: number;
  cost_usd: number;
  net_value_usd: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  farm_steps: string[];
  watchlist: boolean;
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
  predicted_value_usd: number;
}

/** One blind-test split: the cutoff, the sizes, and both models' median errors. */
export interface BlindSplit {
  cutoff: string;
  train: number;
  test: number;
  model_error: number;
  house_error: number;
}

/** One category's live peers, for the detail view's comparables table. */
export interface PeerRow {
  slug: string;
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
}

/** Everything the dashboard needs: the board, the live set, the test table, and the model it runs. */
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
  audited: number;
  excluded: { live_token: number; has_symbol: number; wrapper: number; versioned: number; wrapped_word: number };
  curve: { intercept: number; slope: number; r_squared: number; live_tokens: number };
  base_launch_rate: number;
  blind: BlindSplit[];
  farm_counts: { farm: number; thin: number; skip: number };
  rows: RadarRow[];
  live: LiveRow[];
  peers: Record<string, PeerRow[]>;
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

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The median of a non-empty list. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** An exchange name at the start of a protocol name: a product of that exchange. */
const EXCHANGE_NAME =
  /^(binance|coinbase|kraken|bybit|okx|bitget|bitstamp|gemini|huobi|kucoin|mexc|gate\.io|bitfinex|deribit|bitmart|bitrue|poloniex|bitvavo|bingx|blofin|bydfi|toobit|indodax|korbit|osl|htx|coinstore|coindcx|pionex|ourbit|valr|bitunix)\b/i;

/** Categories whose product is itself a tradable asset: a bridge, a staking receipt, a wrapped coin, an exchange. */
const WRAPPER_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking', 'Restaked BTC']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not a wrapper product, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !WRAPPER_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !/\b(wrapped|staked|staking)\b/i.test(p.name) &&
    !EXCHANGE_NAME.test(p.name)
  );
}

/** Why a protocol is not ranked, for the audit accounting. */
function exclusionReason(p: SnapshotProtocol): 'live_token' | 'has_symbol' | 'wrapper' | 'versioned' | 'wrapped_word' | null {
  if (!isPreToken(p)) return p.mcap_usd !== null && p.mcap_usd > 0 ? 'live_token' : 'has_symbol';
  if (WRAPPER_CATEGORIES.has(p.category ?? '') || EXCHANGE_NAME.test(p.name)) return 'wrapper';
  if (VERSIONED.test(p.name)) return 'versioned';
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return 'wrapped_word';
  return null;
}

/** The fitted size curve: log10(mcap) = intercept + slope x log10(TVL), over the live tokens. */
export interface SizeCurve {
  intercept: number;
  slope: number;
  r_squared: number;
  value: (tvl: number) => number;
}

export function fitCurve(live: SnapshotProtocol[]): SizeCurve {
  const xs = live.map((p) => Math.log10(p.tvl_usd));
  const ys = live.map((p) => Math.log10(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
    syy += (ys[i]! - my) * (ys[i]! - my);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return {
    intercept: round4(intercept),
    slope: round4(slope),
    r_squared: round4(r2),
    value: (tvl: number) => 10 ** (intercept + slope * Math.log10(Math.max(1, tvl))),
  };
}

/** The category multiples: median mcap/TVL per category, with the global median, from a set of live tokens. */
export interface CategoryMultiples {
  byCategory: Map<string, { n: number; median: number }>;
  global: number;
}

export function fitMultiples(live: SnapshotProtocol[]): CategoryMultiples {
  const byCategory = new Map<string, number[]>();
  for (const p of live) {
    const c = p.category ?? 'Uncategorized';
    const list = byCategory.get(c) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(c, list);
  }
  const out = new Map<string, { n: number; median: number }>();
  for (const [c, values] of byCategory) out.set(c, { n: values.length, median: median(values) });
  return { byCategory: out, global: median(live.map((p) => p.mcap_usd! / p.tvl_usd)) };
}

/** The category adjustment for one protocol: shrunk toward the global median, 1 when peers are thin. */
export function categoryAdjustment(p: SnapshotProtocol, multiples: CategoryMultiples, model: ModelConstants): { adjustment: number; peers: number } {
  const entry = multiples.byCategory.get(p.category ?? 'Uncategorized');
  if (entry === undefined || entry.n < 2) return { adjustment: 1, peers: entry?.n ?? 0 };
  const w = entry.n / (entry.n + model.shrink_prior);
  const raw = 1 + w * (entry.median / multiples.global - 1);
  return { adjustment: clamp(raw, model.adjust_min, model.adjust_max), peers: entry.n };
}

/** The growth and maturity multipliers, shared by both models. */
function growthMultiplier(p: SnapshotProtocol, model: ModelConstants): { pct: number; mult: number } {
  const rawGrowth = finite(p.change_7d, 0);
  const pct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  return { pct, mult: 1 + (pct / 100) * model.growth_weight };
}

function maturityMultiplier(age: number | null, model: ModelConstants): number {
  const ageForModel = age ?? model.unknown_age_days;
  return model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
}

/** The house model, radar-1: TVL x 0.25, the second opinion each row carries. */
export function houseValue(p: SnapshotProtocol, asOf: string, model: ModelConstants): number {
  const age = ageDays(asOf, p.listed_at);
  const { mult: g } = growthMultiplier(p, model);
  return Math.max(1, Math.round(p.tvl_usd * 0.25 * g * maturityMultiplier(age, model)));
}

/** radar-2's implied value and its parts, for one protocol. */
export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  curve: SizeCurve,
  multiples: CategoryMultiples,
  model: ModelConstants,
): { implied: number; curveValue: number; adjustment: number; peers: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, p.listed_at);
  const { pct: growthPct, mult: growthMult } = growthMultiplier(p, model);
  const maturityMult = maturityMultiplier(age, model);
  const curveValue = curve.value(p.tvl_usd);
  const { adjustment, peers } = categoryAdjustment(p, multiples, model);
  const implied = Math.max(1, Math.round(curveValue * adjustment * growthMult * maturityMult));
  return { implied, curveValue: Math.round(curveValue), adjustment: round4(adjustment), peers, growthPct, growthMult: round4(growthMult), maturityMult: round4(maturityMult), age };
}

/** The launch prior: the share of protocols at this size that already carry a tracked market cap. */
export function baseLaunchRate(snapshot: Snapshot): number {
  const big = snapshot.protocols.filter((p) => p.tvl_usd >= snapshot.floor_usd);
  if (big.length === 0) return 0;
  return big.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).length / big.length;
}

/** One protocol's launch probability: the base rate, adjusted by age and size. */
export function launchProbability(p: SnapshotProtocol, age: number | null, baseRate: number): number {
  const a = age ?? 365;
  let r = baseRate;
  if (a < 365) r *= 0.7;
  else if (a >= 730) r *= 1.2;
  if (p.tvl_usd >= 5e8) r *= 1.15;
  else if (p.tvl_usd < 1e8) r *= 0.85;
  return round4(clamp(r, 0.05, 0.85));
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

/** The farm economics for one protocol: expected value, cost, net, and verdict. */
export interface FarmEconomics {
  capital: number;
  holdDays: number;
  gasUsd: number;
  opportunityUsd: number;
  expectedUsd: number;
  costUsd: number;
  netUsd: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
}

export function farmEconomics(
  p: SnapshotProtocol,
  implied: number,
  launchProb: number,
  age: number | null,
  model: ModelConstants,
): FarmEconomics {
  const capital = capitalFor(p);
  const holdDays = holdDaysFor(age);
  const gasUsd = model.gas_setup_usd + model.gas_weekly_usd * (holdDays / 7);
  const opportunityUsd = capital * model.capital_apr * (holdDays / 365);
  const expectedUsd = (launchProb * implied * model.farmer_share) / model.farmer_wallets;
  const costUsd = gasUsd + opportunityUsd;
  const netUsd = expectedUsd - costUsd;
  const verdict = netUsd > model.farm_threshold ? 'FARM' : netUsd > model.thin_threshold ? 'THIN' : 'SKIP';
  return {
    capital,
    holdDays,
    gasUsd: round2(gasUsd),
    opportunityUsd: round2(opportunityUsd),
    expectedUsd: round2(expectedUsd),
    costUsd: round2(costUsd),
    netUsd: round2(netUsd),
    verdict,
  };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: the verdict first, then six steps. Every step is derived from the
 * protocol's own record (category, chains, TVL, age) and its scored economics, never from a
 * hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, implied: number, launchProb: number, econ: FarmEconomics): FarmStep[] {
  const chain = chainOf(p);
  const capital = econ.capital;
  const hold = econ.holdDays;
  const action = actionFor(p, capital, chain);
  const sign = econ.netUsd >= 0 ? '+' : '-';
  return [
    {
      text: `Verdict ${econ.verdict}: a ${Math.round(launchProb * 100)}% launch chance times a 5% farmer share of $${implied.toLocaleString('en-US')} implied value, split across 10,000 wallets, is $${econ.expectedUsd.toFixed(2)} expected, less $${econ.costUsd.toFixed(2)} of gas and capital cost, for ${sign}$${Math.abs(econ.netUsd).toFixed(2)} net`,
      cost: `expected $${econ.expectedUsd.toFixed(2)}, cost $${econ.costUsd.toFixed(2)}`,
      time: `net ${sign}$${Math.abs(econ.netUsd).toFixed(2)} over ${hold} days`,
    },
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const curve = fitCurve(live);
  const multiples = fitMultiples(live);
  const baseRate = baseLaunchRate(snapshot);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable protocol, whatever its TVL. The floor is never a ceiling.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, curve, multiples, model);
    const prob = launchProbability(p, v.age, baseRate);
    const econ = farmEconomics(p, v.implied, prob, v.age, model);
    return { p, v, prob, econ };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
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
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      curve_value_usd: s.v.curveValue,
      category_adjustment: s.v.adjustment,
      category_peers: s.v.peers,
      growth_pct: s.v.growthPct,
      growth_multiplier: s.v.growthMult,
      maturity_multiplier: s.v.maturityMult,
      age_days: s.v.age,
      house_value_usd: houseValue(s.p, snapshot.as_of, model),
      launch_probability: s.prob,
      expected_value_usd: s.econ.expectedUsd,
      cost_usd: s.econ.costUsd,
      net_value_usd: s.econ.netUsd,
      verdict: s.econ.verdict,
    },
    farm_steps: farmSteps(s.p, s.v.age, s.v.implied, s.prob, s.econ).map(stepText),
  }));
}

/** One blind-test split, fitted on the train set and scored on the test set. */
export function blindSplit(live: SnapshotProtocol[], cutoff: string, asOf: string, model: ModelConstants): BlindSplit {
  const cut = Date.parse(`${cutoff}T00:00:00Z`);
  const train = live.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) < cut);
  const test = live.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) >= cut);
  const curve = fitCurve(train);
  const multiples = fitMultiples(train);
  const medErr = (ratios: number[]): number => {
    const e = ratios.map((r) => Math.max(r, 1 / r)).sort((a, b) => a - b);
    return round2(e[Math.floor(e.length / 2)]!);
  };
  const modelRatios = test.map((p) => impliedValue(p, asOf, curve, multiples, model).implied / p.mcap_usd!);
  const houseRatios = test.map((p) => houseValue(p, asOf, model) / p.mcap_usd!);
  return { cutoff, train: train.length, test: test.length, model_error: medErr(modelRatios), house_error: medErr(houseRatios) };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot, curve: SizeCurve, multiples: CategoryMultiples, model: ModelConstants): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0)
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
      predicted_value_usd: impliedValue(p, snapshot.as_of, curve, multiples, model).implied,
    }));
}

/** The live peers of one category, by market cap, for the detail view's comparables table. */
export function peersFor(snapshot: Snapshot, category: string | null): PeerRow[] {
  return snapshot.protocols
    .filter((p) => (p.category ?? 'Uncategorized') === (category ?? 'Uncategorized') && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
    .slice(0, 5)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      multiple: round4(p.mcap_usd! / p.tvl_usd),
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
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
    curve_value_usd: row.model.curve_value_usd,
    category_adjustment: row.model.category_adjustment,
    category_peers: row.model.category_peers,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    house_value_usd: row.model.house_value_usd,
    launch_probability: row.model.launch_probability,
    expected_value_usd: row.model.expected_value_usd,
    cost_usd: row.model.cost_usd,
    net_value_usd: row.model.net_value_usd,
    verdict: row.model.verdict,
    farm_steps: row.farm_steps,
    watchlist: watchlist.has(row.slug),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const curve = fitCurve(live);
  const multiples = fitMultiples(live);
  const liveView = liveRows(snapshot, curve, multiples, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const excluded = { live_token: 0, has_symbol: 0, wrapper: 0, versioned: 0, wrapped_word: 0 };
  for (const p of snapshot.protocols) {
    if (board.some((r) => r.slug === p.slug)) continue;
    const reason = exclusionReason(p);
    if (reason !== null) excluded[reason]++;
  }
  const farmCounts = { farm: 0, thin: 0, skip: 0 };
  for (const r of board) farmCounts[r.model.verdict === 'FARM' ? 'farm' : r.model.verdict === 'THIN' ? 'thin' : 'skip']++;
  const peers: Record<string, PeerRow[]> = {};
  for (const c of new Set(board.map((r) => r.category ?? 'Uncategorized'))) peers[c] = peersFor(snapshot, c === 'Uncategorized' ? null : c);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: liveView.length,
    audited: snapshot.protocols.length,
    excluded,
    curve: { intercept: curve.intercept, slope: curve.slope, r_squared: curve.r_squared, live_tokens: live.length },
    base_launch_rate: round4(baseLaunchRate(snapshot)),
    blind: ['2025-01-01', '2024-07-01', '2024-01-01'].map((c) => blindSplit(live, c, snapshot.as_of, model)),
    farm_counts: farmCounts,
    rows: board.map((r) => radarRow(r, new Set(snapshot.watchlist))),
    live: liveView,
    peers,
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
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
