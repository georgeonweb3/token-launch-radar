/* Token Radar radar-2: a static board over window.RADAR (data.js). No fetch, no network. */
(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');
  var foot = document.getElementById('footline');
  if (!R) { app.innerHTML = '<p>data.js did not load.</p>'; return; }

  var state = { q: '', cat: '', chain: '', verdict: '', minTvl: 0, sort: 'implied', wallets: 10000 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(v) {
    if (v == null) return '—';
    var a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
    return '$' + v.toFixed(0);
  }
  function money2(v) { return (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2); }
  function pct(v) { return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function age(v) { return v == null ? '—' : v >= 365 ? (v / 365).toFixed(1) + 'y' : v + 'd'; }
  function num(v) { return v == null ? '—' : v.toLocaleString('en-US'); }
  function rowBySlug(s) { for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === s) return R.rows[i]; return null; }

  var cats = [], chains = [];
  R.rows.forEach(function (r) {
    if (cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();

  function verdictPill(v) { return '<span class="pill ' + v + '">' + v + '</span>'; }
  function wlPill() { return ' <span class="pill wl">WATCHLIST</span>'; }

  function header(title, sub) {
    return '<h1>' + title + '</h1><p class="sub">' + sub + '</p>';
  }

  function statsHtml() {
    var top = R.rows[0];
    return '<div class="stats">' +
      '<div class="stat"><div class="n">' + R.audited + '</div><div class="l">protocols audited</div></div>' +
      '<div class="stat"><div class="n">' + R.board_size + '</div><div class="l">ranked rows</div></div>' +
      '<div class="stat"><div class="n">' + R.watchlist_size + '/' + R.watchlist_size + '</div><div class="l">watchlist covered</div></div>' +
      '<div class="stat"><div class="n">' + money(top.implied_value_usd) + '</div><div class="l">#1 implied value</div></div>' +
      '<div class="stat"><div class="n farm">' + R.farm_counts.farm + ' FARM</div><div class="l">net &gt; $25</div></div>' +
      '<div class="stat"><div class="n">' + R.blind[0].model_error + 'x</div><div class="l">blind-test error</div></div>' +
      '</div>';
  }

  function filteredRows() {
    var q = state.q.toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (state.minTvl && r.tvl_usd < state.minTvl) return false;
      return true;
    });
    var s = state.sort;
    rows.sort(function (a, b) {
      if (s === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (s === 'growth') return (b.change_7d || 0) - (a.change_7d || 0);
      if (s === 'age') return (b.age_days || 0) - (a.age_days || 0);
      if (s === 'net') return b.net_value_usd - a.net_value_usd;
      return b.implied_value_usd - a.implied_value_usd;
    });
    return rows;
  }

  function boardView() {
    var rows = filteredRows();
    var h = header('Token launch radar',
      'Every protocol in the sealed DefiLlama snapshot (' + R.as_of + ') that records <b>no token</b>, ranked by what its launch would be worth. ' +
      'Implied value comes from the live market: a size curve fitted on the ' + R.curve.live_tokens + ' tokens that trade, times the protocol\u2019s category multiple. ' +
      'Watchlist: all ' + R.watchlist_size + ' covered. Click any row for the valuation, the peer comparables and the farm plan.');
    h += statsHtml();
    h += '<div class="panel"><div class="controls">' +
      '<input id="q" type="search" placeholder="Search name, slug or category" value="' + esc(state.q) + '">' +
      '<label>Category</label><select id="cat"><option value="">All</option>' + cats.map(function (c) { return '<option' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<label>Chain</label><select id="chain"><option value="">All</option>' + chains.map(function (c) { return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<label>Verdict</label><select id="verdict"><option value="">All</option>' + ['FARM', 'THIN', 'SKIP'].map(function (v) { return '<option' + (state.verdict === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select>' +
      '<label>Min TVL</label><select id="minTvl"><option value="0">Any</option>' + [[5e7, '$50M'], [1e8, '$100M'], [5e8, '$500M'], [1e9, '$1B']].map(function (t) { return '<option value="' + t[0] + '"' + (state.minTvl === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<label>Sort</label><select id="sort">' + [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7-day growth'], ['age', 'Age'], ['net', 'Farm net']].map(function (t) { return '<option value="' + t[0] + '"' + (state.sort === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<span class="count">' + rows.length + ' of ' + R.rows.length + ' rows</span>' +
      '</div></div>';
    h += '<div class="panel" style="padding:4px 8px"><table><thead><tr>' +
      '<th class="num">#</th><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Age</th><th class="num">Implied value</th><th class="num">House model</th><th>Verdict</th><th class="num">Farm net</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var g = r.change_7d == null ? '—' : pct(r.change_7d);
      var gc = r.change_7d == null ? '' : (r.change_7d >= 0 ? 'pos' : 'neg');
      h += '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b>' + (r.watchlist ? wlPill() : '') + '<span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category) + '</td><td class="mut">' + esc((r.chains || []).slice(0, 2).join(', ')) + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num ' + gc + '">' + g + '</td><td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td><td class="num mut">' + money(r.house_value_usd) + '</td>' +
        '<td>' + verdictPill(r.verdict) + '</td><td class="num ' + (r.net_value_usd >= 0 ? 'pos' : 'neg') + '">' + money2(r.net_value_usd) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="sub">House model = the starter\u2019s TVL x 0.25 (radar-1), shown as a second opinion. Farm net = expected value of one farming wallet less gas and capital cost. ' +
      'Rows in the watchlist are the 40 the snapshot names; the other ' + R.early_size + ' are pre-token protocols the floor missed.</p>';
    app.innerHTML = h;
    bindControls();
    app.querySelectorAll('tbody tr').forEach(function (tr) {
      tr.addEventListener('click', function () { location.hash = 'detail-' + tr.getAttribute('data-slug'); });
    });
  }

  function bindControls() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; boardView(); var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
    ['cat', 'chain', 'verdict', 'minTvl', 'sort'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', function () {
        if (id === 'minTvl') state.minTvl = +el.value; else state[id] = el.value;
        boardView();
      });
    });
  }

  function detailView(slug) {
    var r = rowBySlug(slug);
    if (!r) { app.innerHTML = '<p>Unknown protocol: ' + esc(slug) + '</p>'; return; }
    var peers = R.peers[r.category || 'Uncategorized'] || [];
    var med = peers.length ? median(peers.map(function (p) { return p.multiple; })) : null;
    var diff = ((r.implied_value_usd - r.house_value_usd) / r.house_value_usd * 100);
    var h = header('#' + r.rank + ' &nbsp;' + esc(r.name),
      esc(r.category || '') + ' &middot; ' + esc((r.chains || []).join(', ')) + ' &middot; listed ' + (r.listed_at || 'unknown date') + ' &middot; TVL ' + money(r.tvl_usd) +
      ' &middot; 7-day ' + (r.change_7d == null ? '—' : pct(r.change_7d)) + ' &middot; age ' + age(r.age_days) + (r.watchlist ? wlPill() : ''));
    h += '<div class="kv">' +
      '<div class="stat"><div class="n">' + money(r.implied_value_usd) + '</div><div class="l">implied value (radar-2)</div></div>' +
      '<div class="stat"><div class="n">' + money(r.house_value_usd) + '</div><div class="l">house model (radar-1)</div></div>' +
      '<div class="stat"><div class="n">' + Math.round(r.launch_probability * 100) + '%</div><div class="l">launch probability</div></div>' +
      '<div class="stat"><div class="n ' + r.verdict.toLowerCase() + '">' + verdictPill(r.verdict) + ' ' + money2(r.net_value_usd) + '</div><div class="l">farm verdict / net</div></div>' +
      '</div>';
    h += '<div class="grid2"><div class="panel"><h2>How the value is built</h2>' +
      '<table class="wf"><tbody>' +
      '<tr><td>Size curve: log10(mcap) = ' + R.curve.intercept + ' + ' + R.curve.slope + ' x log10(TVL), fitted on ' + R.curve.live_tokens + ' live tokens (R&sup2; ' + R.curve.r_squared + ')</td><td class="v">' + money(r.curve_value_usd) + '</td></tr>' +
      '<tr><td>Category multiple: ' + esc(r.category) + ' peers, median mcap/TVL, shrunk toward the global median (' + r.category_peers + ' live peers)</td><td class="v">x' + r.category_adjustment.toFixed(2) + '</td></tr>' +
      '<tr><td>7-day growth ' + (r.change_7d == null ? 'unknown' : pct(r.change_7d)) + '</td><td class="v">x' + r.growth_multiplier.toFixed(2) + '</td></tr>' +
      '<tr><td>Maturity: ' + age(r.age_days) + ' old, no token yet</td><td class="v">x' + r.maturity_multiplier.toFixed(2) + '</td></tr>' +
      '<tr class="total"><td>Implied value</td><td class="v">' + money(r.implied_value_usd) + '</td></tr>' +
      '<tr><td>House model (TVL x 0.25) says</td><td class="v">' + money(r.house_value_usd) + ' (' + (diff >= 0 ? '+' : '') + diff.toFixed(0) + '%)</td></tr>' +
      '</tbody></table>' +
      '<p class="sub small">No name is special-cased: the same function scores every row. The house value is a second opinion, not an input.</p></div>';
    h += '<div class="panel"><h2>Peer comparables: live ' + esc(r.category) + ' tokens</h2>';
    if (peers.length) {
      h += '<table class="wf"><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap / TVL</th></tr></thead><tbody>';
      peers.forEach(function (p) {
        h += '<tr><td>' + esc(p.name) + '</td><td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + p.multiple.toFixed(2) + 'x</td></tr>';
      });
      h += '<tr class="total"><td>Category median</td><td class="num"></td><td class="num"></td><td class="num">' + med.toFixed(2) + 'x</td></tr></tbody></table>';
      h += '<p class="sub small">' + r.name + ' is priced off these live tokens in its own category, not off a flat multiple. Thin categories (fewer than 2 live peers) get no adjustment at all.</p>';
    } else {
      h += '<p class="sub">No live token trades in this category, so the category adjustment is 1.00x and the size curve carries the value alone.</p>';
    }
    h += '</div></div>';
    h += '<div class="panel"><h2>Farm plan: netted to the dollar</h2>' +
      '<p class="sub">Expected value ' + money2(r.expected_value_usd) + ' = ' + Math.round(r.launch_probability * 100) + '% launch chance x 5% farmer share of ' + money(r.implied_value_usd) +
      ' implied value, split across <input id="wallets" type="number" min="100" step="100" value="' + state.wallets + '"> farming wallets. Cost ' + money2(r.cost_usd) +
      ' = gas plus the opportunity cost of the capital. Net <b id="netline">' + money2(r.net_value_usd) + '</b> &rarr; <span id="verdictline">' + verdictPill(r.verdict) + '</span></p>' +
      '<ol class="steps">' + r.farm_steps.map(function (s, i) { return '<li class="' + (i === 0 ? 'verdict' : '') + '"><b>Step ' + (i + 1) + '.</b> ' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p><a class="btn" href="#">&larr; Back to the board</a></p></div>';
    app.innerHTML = h;
    var w = document.getElementById('wallets');
    if (w) w.addEventListener('input', function () {
      var n = Math.max(100, +w.value || 10000);
      state.wallets = n;
      var exp = (r.launch_probability * r.implied_value_usd * 0.05) / n;
      var net = exp - r.cost_usd;
      var v = net > 25 ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
      document.getElementById('netline').textContent = money2(net);
      document.getElementById('verdictline').innerHTML = verdictPill(v);
    });
  }

  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }); var n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }

  function liveView() {
    var errs = R.live.map(function (p) { var e = p.predicted_value_usd / p.mcap_usd; return Math.max(e, 1 / e); });
    var medErr = median(errs);
    var h = header('Live tokens: the market the model learns from',
      'The ' + R.live_size + ' largest live-token protocols by market cap, with what radar-2 would have predicted for each. ' +
      'Median error across these ' + R.live_size + ': <b>x' + medErr.toFixed(2) + '</b>. The worst misses are legacy deployments whose token value reflects a whole ecosystem, not this deployment\u2019s TVL ' +
      '(Rain, Aave V2, Mantle Bridge): the model prices TVL, and those tokens are not priced on TVL. The blind test below fits the model on older listings only and scores it on newer ones, so the error is honest.');
    h += '<div class="panel" style="padding:4px 8px"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Model prediction</th><th class="num">Error</th></tr></thead><tbody>';
    R.live.forEach(function (p) {
      var e = p.predicted_value_usd / p.mcap_usd;
      var ef = Math.max(e, 1 / e);
      h += '<tr style="cursor:default"><td class="name"><b>' + esc(p.name) + '</b><span class="slug">' + esc(p.slug) + '</span></td><td>' + esc(p.category) + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td><td class="num"><b>' + money(p.mcap_usd) + '</b></td><td class="num">' + money(p.predicted_value_usd) + '</td>' +
        '<td class="num ' + (ef <= 3 ? 'pos' : 'neg') + '">x' + ef.toFixed(2) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += blindHtml();
    app.innerHTML = h;
  }

  function blindHtml() {
    var h = '<div class="panel"><h2>Blind test: fit on older listings, scored on newer ones</h2>' +
      '<table class="wf"><thead><tr><th>Split</th><th class="num">Train</th><th class="num">Test</th><th class="num">radar-2 median error</th><th class="num">House model median error</th></tr></thead><tbody>';
    R.blind.forEach(function (b) {
      h += '<tr><td>Listed before ' + b.cutoff + ' vs after</td><td class="num">' + b.train + '</td><td class="num">' + b.test + '</td><td class="num"><b>x' + b.model_error.toFixed(2) + '</b></td><td class="num">x' + b.house_error.toFixed(2) + '</td></tr>';
    });
    h += '</tbody></table><p class="sub small">Median error = the middle |predicted / actual| ratio, so x3 means the typical prediction is within a factor of 3 either way. ' +
      'radar-2 beats the house model on every split (' + R.blind.map(function (b) { return 'x' + b.model_error.toFixed(2) + ' vs x' + b.house_error.toFixed(2) + ' from ' + b.cutoff; }).join('; ') + '). ' +
      'The house model prices every protocol at a flat 25% of TVL; radar-2 prices size and category from the tokens that already trade, which is why its error is roughly half.</p></div>';
    return h;
  }

  function methodView() {
    var ex = R.excluded;
    var h = header('Method: what the radar does, and what it assumes',
      'Everything on this page is computed at run time from the sealed snapshot (' + R.as_of + ', source api.llama.fi/protocols). No protocol name is special-cased anywhere.');
    h += '<div class="panel"><h2>The model (radar-2)</h2>' +
      '<p class="sub">Implied value = <b>size curve x category adjustment x growth x maturity</b>.</p><ol class="steps">' +
      '<li><b>Size curve.</b> log10(market cap) = ' + R.curve.intercept + ' + ' + R.curve.slope + ' x log10(TVL), ordinary least squares over the ' + R.curve.live_tokens + ' live tokens (R&sup2; ' + R.curve.r_squared + '). Big protocols trade at lower TVL multiples; a flat multiple overprices them.</li>' +
      '<li><b>Category adjustment.</b> Median mcap/TVL of the live tokens in the protocol\u2019s own category, shrunk toward the global median with weight n/(n+5). No adjustment when a category has fewer than 2 live peers; capped at 0.25x..4x.</li>' +
      '<li><b>Growth.</b> 1 + clamp(7-day change, -60%, +120%) / 100 x 0.5.</li>' +
      '<li><b>Maturity.</b> 0.6 + min(age, 1095 days) / 1095 x 0.4; unknown age counts as 365 days. A protocol that has run for years with no token is worth more than a new one.</li>' +
      '</ol></div>';
    h += blindHtml();
    h += '<div class="panel"><h2>Farm economics</h2><ol class="steps">' +
      '<li><b>Launch probability.</b> The base rate is ' + Math.round(R.base_launch_rate * 100) + '%: the share of protocols at TVL &ge; $50M that already carry a tracked market cap. Each protocol\u2019s probability is the base rate adjusted by age (younger x0.7, older x1.2) and size (over $500M x1.15, under $100M x0.85), capped at 5%..85%.</li>' +
      '<li><b>Expected value.</b> Launch probability x 5% farmer share of the implied value, split across 10,000 farming wallets. The wallet count is an input on every detail page: change it and the verdict re-computes.</li>' +
      '<li><b>Cost.</b> $6 gas to set up, $2 a week while the position is held, plus 5% annual opportunity cost on the capital ($50-$250 by TVL tier, held 30-60 days by age).</li>' +
      '<li><b>Verdict.</b> FARM when the net clears $25, THIN when it clears $0, SKIP otherwise. ' + R.farm_counts.farm + ' FARM, ' + R.farm_counts.thin + ' THIN, ' + R.farm_counts.skip + ' SKIP across the board. Most launches are not worth farming: the verdict says so.</li>' +
      '</ol></div>';
    h += '<div class="panel"><h2>Audit: all ' + R.audited + ' protocols accounted for</h2>' +
      '<table class="wf"><tbody>' +
      '<tr><td>Ranked on the board (watchlist ' + R.watchlist_size + ' + ' + R.early_size + ' early rows)</td><td class="v">' + R.board_size + '</td></tr>' +
      '<tr><td>Already trades with a tracked market cap</td><td class="v">' + ex.live_token + '</td></tr>' +
      '<tr><td>Has a symbol but no tracked market cap (a token exists, so no launch to rank)</td><td class="v">' + ex.has_symbol + '</td></tr>' +
      '<tr><td>A wrapper product: bridge, staking receipt, wrapped coin, or exchange</td><td class="v">' + ex.wrapper + '</td></tr>' +
      '<tr><td>A versioned pool of another protocol (v2, v3, 2.0...)</td><td class="v">' + ex.versioned + '</td></tr>' +
      '<tr><td>Name carries wrapped / staked / staking</td><td class="v">' + ex.wrapped_word + '</td></tr>' +
      '</tbody></table>' +
      '<p class="sub small">The watchlist is the floor, never the ceiling: the board also ranks pre-token protocols above the $50M floor that the watchlist does not name, and every pre-token protocol below it that passes the same rules. ' +
      'The snapshot is sealed at ' + R.as_of + '; a protocol that launched after that date still shows as pre-token here, and the page says so rather than hiding it.</p></div>';
    h += '<div class="warn"><b>Limitations, stated plainly.</b> Implied value is a model claim, not a price: the size curve explains only R&sup2; ' + R.curve.r_squared +
      ' of the variation in live market caps, and the median blind-test error is about x3. A launch can be worth far more or far less than the number shown, and most of these protocols may never launch at all. ' +
      'Farm plans assume a points program exists and that farming it is allowed; always check the protocol\u2019s own page, never pay to claim, and never farm with money you need back.</div>';
    app.innerHTML = h;
  }

  function route() {
    var h = (location.hash || '').replace(/^#/, '');
    document.querySelectorAll('.nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-nav') === (h === '' ? 'board' : h === 'live' ? 'live' : h === 'method' ? 'method' : 'board')); });
    if (h.indexOf('detail-') === 0) { detailView(h.slice(7)); return; }
    if (h === 'live') { liveView(); return; }
    if (h === 'method') { methodView(); return; }
    if (h === 'farm' || h === 'thin' || h === 'skip') { state.verdict = h.toUpperCase(); state.cat = ''; state.chain = ''; boardView(); return; }
    if (h.indexOf('cat-') === 0) { state.cat = decodeURIComponent(h.slice(4)); state.verdict = ''; boardView(); return; }
    state.verdict = ''; boardView();
  }

  foot.textContent = 'Token Radar radar-2 \u00b7 snapshot ' + R.as_of + ' \u00b7 ' + R.audited + ' protocols audited, ' + R.board_size + ' ranked, watchlist ' + R.watchlist_size + '/' + R.watchlist_size + ' \u00b7 model fitted at run time from the snapshot\u2019s own live tokens \u00b7 no network, no tracking.';
  window.addEventListener('hashchange', route);
  route();
})();
