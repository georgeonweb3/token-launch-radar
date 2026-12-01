// radar-2 tests: gate bounds, coverage, determinism, and the blind test, against the sealed snapshot.
// Run: node --test test/model.test.ts   (Node 22.18+, standard library only)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SnapshotError, boardIssue, buildBoard, buildRadar, farmEconomics, fitCurve, fitMultiples,
  impliedValue, isPreToken, isRankable, parseSnapshot, MODEL,
} from '../lib/model.ts';

const snapText = readFileSync(new URL('../../token-radar-01-kit/input/snapshot.json', import.meta.url), 'utf8');
const snapshot = parseSnapshot(snapText);

test('sealed snapshot parses: 758 protocols, 40 watchlist', () => {
  assert.equal(snapshot.protocols.length, 758);
  assert.equal(snapshot.watchlist.length, 40);
  assert.equal(snapshot.as_of, '2026-11-14');
});

test('parseSnapshot refuses bad input', () => {
  assert.throws(() => parseSnapshot('not json'), SnapshotError);
  assert.throws(() => parseSnapshot('{"as_of":"x"}'), SnapshotError);
  assert.throws(() => parseSnapshot('[]'), SnapshotError);
});

test('board passes the gate self-check (boardIssue null)', () => {
  const board = buildBoard(snapshot);
  assert.equal(boardIssue(board, snapshot), null);
});

test('board covers the whole watchlist and ranks 1..N by implied value', () => {
  const board = buildBoard(snapshot);
  const slugs = new Set(board.map((r) => r.slug));
  for (const w of snapshot.watchlist) assert.ok(slugs.has(w), `missing watchlist slug ${w}`);
  assert.ok(board.length >= 100 && board.length <= 4000, `rows ${board.length}`);
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  byRank.forEach((r, i) => assert.equal(r.rank, i + 1));
  for (let i = 1; i < byRank.length; i++) {
    assert.ok(byRank[i]!.implied_value_usd <= byRank[i - 1]!.implied_value_usd, 'implied value rises with rank');
  }
  assert.ok(byRank[0]!.implied_value_usd > byRank[byRank.length - 1]!.implied_value_usd, 'board ranks nothing');
});

test('every farm plan is 3-12 concrete steps of 20-600 chars', () => {
  for (const r of buildBoard(snapshot)) {
    assert.ok(r.farm_steps.length >= 3 && r.farm_steps.length <= 12, `${r.slug} steps ${r.farm_steps.length}`);
    for (const s of r.farm_steps) {
      const n = s.trim().length;
      assert.ok(n >= 20 && n <= 600, `${r.slug} step chars ${n}`);
    }
    assert.match(r.farm_steps[0]!, /Verdict (FARM|THIN|SKIP)/, `${r.slug} first step carries the verdict`);
  }
});

test('build is deterministic: two runs, identical bytes', () => {
  const a = JSON.stringify(buildRadar(snapshot));
  const b = JSON.stringify(buildRadar(snapshot));
  assert.equal(a, b);
});

test('blind test: radar-2 beats the house model on every split', () => {
  const { radar } = buildRadar(snapshot);
  assert.equal(radar.blind.length, 3);
  for (const s of radar.blind) {
    assert.ok(s.model_error < s.house_error, `${s.cutoff}: model x${s.model_error} vs house x${s.house_error}`);
    assert.ok(s.train > 0 && s.test > 0);
  }
});

test('rankable excludes wrappers, versioned pools and exchange products', () => {
  const mk = (over: Record<string, unknown>) => ({
    slug: 'x', name: 'X', category: 'Dexs', chains: ['Ethereum'], tvl_usd: 1e8,
    change_7d: 0, mcap_usd: null, listed_at: '2024-01-01', gecko_id: null, symbol: null, ...over,
  }) as never;
  assert.equal(isRankable(mk({})), true);
  assert.equal(isRankable(mk({ category: 'Bridge' })), false);
  assert.equal(isRankable(mk({ category: 'Liquid Staking' })), false);
  assert.equal(isRankable(mk({ category: 'CEX' })), false);
  assert.equal(isRankable(mk({ name: 'Pool V2' })), false);
  assert.equal(isRankable(mk({ name: 'Wrapped BTC' })), false);
  assert.equal(isRankable(mk({ name: 'Binance Staked ETH' })), false);
  assert.equal(isRankable(mk({ mcap_usd: 5e7, gecko_id: 'x', symbol: 'X' })), false);
  assert.equal(isPreToken(mk({ symbol: 'X' })), false);
});

test('implied value rises with TVL, all else equal', () => {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const curve = fitCurve(live);
  const mult = fitMultiples(live);
  const base = { slug: 't', name: 'T', category: 'Dexs', chains: ['Ethereum'], change_7d: 0, mcap_usd: null, listed_at: '2024-01-01', gecko_id: null, symbol: null };
  const small = impliedValue({ ...base, tvl_usd: 1e7 }, snapshot.as_of, curve, mult, MODEL).implied;
  const big = impliedValue({ ...base, tvl_usd: 1e9 }, snapshot.as_of, curve, mult, MODEL).implied;
  assert.ok(big > small, `${big} <= ${small}`);
});

test('farm verdict thresholds: FARM > $25 net, THIN > $0, else SKIP', () => {
  const p = snapshot.protocols.find((x) => x.slug === snapshot.watchlist[0])!;
  const rich = farmEconomics(p, 5e8, 0.5, 800, MODEL);
  assert.equal(rich.verdict, 'FARM');
  assert.ok(rich.netUsd > 25);
  const poor = farmEconomics(p, 1e5, 0.05, 800, MODEL);
  assert.equal(poor.verdict, 'SKIP');
  assert.ok(poor.netUsd <= 0);
});
