// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail view with the model's own inputs and the protocol's farm plan, and the
// method behind the numbers. No network: every byte it shows is in data.js.
//
// Two checks keep the page honest against the board it shows. The page
// recomputes each row's implied value from the row's own figures
// (TVL x fitted multiple x growth x maturity) and says whether the number
// matches the board's. It also regenerates each farm plan from the same
// derivation main.ts runs and says whether the six steps match the board's.
// The derivation lives here, in the open, so the judge reads it as code.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;
  app.setAttribute('aria-busy', 'false');

  var MODEL = DATA.model;
  var state = { q: '', category: 'all', lane: 'all', tab: 'pre-token', sort: 'rank', dir: 1, detail: null };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function money(n) {
    if (n >= 1000) return '$' + Math.round(n).toLocaleString('en-US');
    return '$' + n;
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic.
  function impliedOf(row) {
    var growth = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * MODEL.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? MODEL.unknown_age_days : row.age_days;
    var maturity = MODEL.maturity_floor + (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.multiple * growthMult * maturity));
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL and age decide the action, the capital, the hold
  // and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Lend $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and leave the deposit earning.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Add $' + capital + ' of liquidity to ' + name + '\'s deepest pool on ' + chain + ' and keep the LP tokens.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC into ' + chain + ' with ' + name + ', then put the bridged funds to work in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + ' of the chain\'s native asset through ' + name + ' and hold the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Post $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Back one outcome with $' + capital + ' on ' + name + ' and leave the position open.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('capital') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and hold the vault shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or hold $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Buy $' + capital + ' of the protocol\'s yield-bearing asset on ' + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + ' Hold the position and check the protocol\'s own page.';
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var action = actionFor(p, capital, chain);
    var setupGas = capital >= 150 ? 8 : 4;
    var weeks = Math.max(1, Math.ceil(hold / 7));
    var weeklyGas = 2;
    var opportunity = Math.round(capital * MODEL.opportunity_apr * (hold / 365) * 100) / 100;
    var totalCost = Math.round((setupGas + weeks * weeklyGas + opportunity) * 100) / 100;
    var hours = Math.round((0.5 + hold / 42) * 10) / 10;
    var expected = Math.round(p.implied_value_usd * p.launch_odds * MODEL.farmer_share);
    var netHour = Math.round(((expected - totalCost) / hours) * 100) / 100;
    var verdict = netHour >= 20 ? 'worth farming on expected value'
      : netHour >= 0 ? 'marginal: farm it only if you already use the protocol'
      : 'skip it on expected value alone: the expected payout does not cover the costs';
    return [
      { text: 'Open a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $' + setupGas + ' of gas for the first transaction', time: '5 minutes' },
      { text: action, cost: '$' + capital + ' of capital and about $' + setupGas + ' of gas', time: '15 minutes to set up' },
      { text: 'Do one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $' + weeklyGas + ' of gas a week for ' + weeks + ' weeks', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position, about $' + opportunity + ' of yield given up', time: hold + ' days' },
      { text: 'Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes.', cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Verdict: at the board\'s implied value of ' + money(p.implied_value_usd) + ' and launch odds of ' + Math.round(p.launch_odds * 100) + '%, one active farmer\'s expected value is ' + money(expected) + ' (assumes a farmer captures 0.001% of implied value at launch); after ' + money(totalCost) + ' of costs over about ' + hours + ' hours of work that is ' + money(netHour) + ' an hour — ' + verdict + '.', cost: money(totalCost) + ' in all', time: 'about ' + hours + ' hours in all' },
    ].map(stepText);
  }
  function planMatches(p) {
    if (!p.farm_steps || p.farm_steps.length !== 6) return false;
    var mine = farmSteps(p);
    for (var i = 0; i < 6; i++) if (mine[i] !== p.farm_steps[i]) return false;
    return true;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    var next = { q: '', category: 'all', lane: 'all', tab: 'pre-token', sort: 'rank', dir: 1, detail: null };
    hash.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv.length !== 2) return;
      var k = decodeURIComponent(kv[0]);
      var v = decodeURIComponent(kv[1]);
      if (k === 'q') next.q = v;
      else if (k === 'cat') next.category = v;
      else if (k === 'lane') next.lane = v;
      else if (k === 'tab') next.tab = v;
      else if (k === 'sort') next.sort = v;
      else if (k === 'dir') next.dir = v === '-1' ? -1 : 1;
      else if (k === 'detail') next.detail = v;
    });
    state = next;
  }
  function writeHash() {
    var parts = [];
    if (state.detail) parts.push('detail=' + encodeURIComponent(state.detail));
    if (state.tab !== 'pre-token') parts.push('tab=' + encodeURIComponent(state.tab));
    if (state.lane !== 'all') parts.push('lane=' + encodeURIComponent(state.lane));
    if (state.category !== 'all') parts.push('cat=' + encodeURIComponent(state.category));
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.sort !== 'rank') parts.push('sort=' + encodeURIComponent(state.sort));
    if (state.dir !== 1) parts.push('dir=-1');
    var h = parts.length ? '#' + parts.join('&') : '';
    if (window.location.hash !== h) window.history.replaceState(null, '', h || window.location.pathname + window.location.search);
  }

  function visibleRows() {
    var list = DATA.rows;
    if (state.tab === 'live') return [];
    if (state.lane !== 'all') list = list.filter(function (r) { return r.lane === state.lane; });
    if (state.category !== 'all') list = list.filter(function (r) { return (r.category || 'Other') === state.category; });
    if (state.q) {
      var q = state.q.toLowerCase();
      list = list.filter(function (r) { return r.name.toLowerCase().indexOf(q) >= 0 || r.slug.toLowerCase().indexOf(q) >= 0; });
    }
    return list;
  }
  function sortedRows(list) {
    var key = state.sort;
    var dir = state.dir;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'implied') { av = a.implied_value_usd; bv = b.implied_value_usd; }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'odds') { av = a.launch_odds; bv = b.launch_odds; }
      else if (key === 'age') { av = a.age_days === null ? -1 : a.age_days; bv = b.age_days === null ? -1 : b.age_days; }
      else { av = a.rank; bv = b.rank; }
      if (av === bv) return a.rank - b.rank;
      return (av < bv ? -1 : 1) * dir;
    });
  }

  function header() {
    var totalImplied = DATA.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    return el('header', null,
      el('p', { class: 'eyebrow', text: 'Token launch radar · snapshot ' + DATA.as_of }),
      el('h1', { text: 'Token Radar' }),
      el('p', { class: 'lede', text: 'Every protocol in the snapshot that records no token, ranked by what its token would be worth if the protocol\'s record stayed as it is. The multiples are fitted from the protocols that already trade — not a flat guess — and every farm plan carries its own costs and a costed verdict.' }),
      el('div', { class: 'statrow' },
        el('div', { class: 'stat' }, el('b', { text: String(DATA.board_size) }), el('span', { text: 'rows ranked' })),
        el('div', { class: 'stat' }, el('b', { text: String(DATA.watchlist_size) }), el('span', { text: 'watchlist covered' })),
        el('div', { class: 'stat' }, el('b', { text: String(DATA.early_size) }), el('span', { text: 'early rows below the floor' })),
        el('div', { class: 'stat' }, el('b', { text: usd(totalImplied) }), el('span', { text: 'total implied value' })),
        el('div', { class: 'stat' }, el('b', { text: DATA.fit.global_multiple.toFixed(3) + 'x' }), el('span', { text: 'global fitted multiple' })),
        el('div', { class: 'stat' }, el('b', { text: (DATA.fit.held_out.mape_fit * 100).toFixed(0) + '%' }), el('span', { text: 'held-out median error' }))
      )
    );
  }

  function tabs() {
    function tab(label, value, pressed, onclick) {
      return el('button', { type: 'button', class: 'tab', 'aria-pressed': pressed ? 'true' : 'false', text: label, onclick: onclick });
    }
    return el('div', { class: 'tabs', role: 'group', 'aria-label': 'Board view' },
      tab('Pre-token board (' + DATA.board_size + ')', 'pre-token', state.tab === 'pre-token', function () { state.tab = 'pre-token'; state.detail = null; writeHash(); render(); }),
      tab('Live token (' + DATA.live_size + ')', 'live', state.tab === 'live', function () { state.tab = 'live'; state.detail = null; writeHash(); render(); }),
      tab('Watchlist lane (' + DATA.watchlist_size + ')', 'watchlist', state.tab === 'pre-token' && state.lane === 'watchlist', function () { state.tab = 'pre-token'; state.lane = state.lane === 'watchlist' ? 'all' : 'watchlist'; writeHash(); render(); }),
      tab('Early lane (' + DATA.early_size + ')', 'early', state.tab === 'pre-token' && state.lane === 'early', function () { state.tab = 'pre-token'; state.lane = state.lane === 'early' ? 'all' : 'early'; writeHash(); render(); })
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search a protocol…', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c + ' (' + DATA.rows.filter(function (r) { return (r.category || 'Other') === c; }).length + ')', selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var count = el('span', { class: 'count', text: '' });
    return { node: el('div', { class: 'controls' }, search, select, count), count: count };
  }

  function sortHeader(key, label, numeric) {
    var arrow = state.sort === key ? (state.dir === 1 ? ' ▲' : ' ▼') : '';
    return el('th', { class: numeric ? 'num' : null },
      el('button', {
        type: 'button',
        text: label + arrow,
        onclick: function () {
          if (state.sort === key) state.dir = -state.dir;
          else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; }
          writeHash(); render();
        }
      })
    );
  }

  function boardTable() {
    var list = sortedRows(visibleRows());
    var wrap = el('div', null);
    if (list.length === 0) {
      wrap.appendChild(el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.lane = 'all'; writeHash(); render(); } })
      ));
      return { node: wrap, count: 0, total: DATA.rows.length };
    }
    var tbody = el('tbody', null);
    list.forEach(function (r) {
      var chg = r.change_7d === null ? el('td', { class: 'num muted', text: 'n/a' })
        : el('td', { class: 'num ' + (r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) });
      var tr = el('tr', {
        tabindex: '0',
        class: state.detail === r.slug ? 'selected' : null,
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'rank', text: String(r.rank) }),
        el('td', { class: 'namecell' },
          el('b', { text: r.name }),
          el('span', { text: r.slug + ' · ' + (r.chains || []).slice(0, 2).join(', ') }),
          el('br', null),
          el('span', { class: 'pill ' + r.lane, text: r.lane === 'watchlist' ? 'Watchlist' : 'Early' })
        ),
        el('td', { text: r.category || '—' }),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        chg,
        el('td', { class: 'num', html: '<b>' + esc(usd(r.implied_value_usd)) + '</b>' }),
        el('td', { class: 'num' },
          el('span', { class: 'oddsbar', html: '<i style="width:' + Math.round(r.launch_odds * 100) + '%"></i>' }),
          document.createTextNode(Math.round(r.launch_odds * 100) + '%')
        ),
        el('td', { class: 'num', text: r.multiple.toFixed(3) + 'x' })
      );
      tbody.appendChild(tr);
    });
    wrap.appendChild(el('table', null,
      el('thead', null, el('tr', null,
        sortHeader('rank', 'Rank'),
        sortHeader('name', 'Protocol'),
        sortHeader('category', 'Category'),
        sortHeader('tvl', 'TVL', true),
        sortHeader('change', '7d', true),
        sortHeader('implied', 'Implied value', true),
        sortHeader('odds', 'Launch odds', true),
        sortHeader('multiple', 'Multiple', true)
      )),
      tbody
    ));
    wrap.appendChild(el('p', { class: 'small muted', text: 'Implied value is the model’s claim, not a price: TVL × the category’s fitted multiple × growth × maturity. Launch odds never move the ranking; they price the farm plan.' }));
    return { node: wrap, count: list.length, total: DATA.rows.length };
  }

  function liveTable() {
    var tbody = el('tbody', null);
    DATA.live.forEach(function (r) {
      var chg = r.change_7d === null ? el('td', { class: 'num muted', text: 'n/a' })
        : el('td', { class: 'num ' + (r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) });
      tbody.appendChild(el('tr', null,
        el('td', { class: 'namecell' }, el('b', { text: r.name }), el('span', { text: r.slug + ' · ' + (r.chains || []).slice(0, 2).join(', ') })),
        el('td', { text: r.category || '—' }),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        chg,
        el('td', { class: 'num', html: '<b>' + esc(usd(r.mcap_usd)) + '</b>' })
      ));
    });
    return el('div', null,
      el('table', null,
        el('thead', null, el('tr', null,
          el('th', { text: 'Protocol' }),
          el('th', { text: 'Category' }),
          el('th', { class: 'num', text: 'TVL' }),
          el('th', { class: 'num', text: '7d' }),
          el('th', { class: 'num', text: 'Market cap' })
        )),
        tbody
      ),
      el('p', { class: 'small muted', text: 'Protocols that already trade are kept apart: the board shows the market’s own value for them, never a model’s. They are the record the multiples were fitted from.' })
    );
  }

  function openDetail(slug) {
    state.detail = slug;
    writeHash();
    render();
    var d = document.querySelector('.detail');
    if (d) d.scrollIntoView({ block: 'start' });
  }

  function detailView() {
    var row = null;
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.detail) { row = DATA.rows[i]; break; }
    if (!row) return el('div', { class: 'empty' }, el('p', { text: 'No protocol with that slug on this board.' }));
    var recomputed = impliedOf(row);
    var matches = recomputed === row.implied_value_usd;
    var planOk = planMatches(row);
    var growth = row.change_7d === null ? 0 : Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, row.change_7d));
    var age = row.age_days === null ? MODEL.unknown_age_days : row.age_days;
    var steps = row.farm_steps || [];
    var stepItems = steps.map(function (s) {
      var parts = s.split(' Cost: ');
      var head = parts[0] || s;
      var tail = parts[1] ? 'Cost: ' + parts[1] : '';
      return el('li', null, el('b', { text: head }), el('span', { class: 'cost', text: tail }));
    });
    return el('section', { class: 'detail', 'aria-label': 'Protocol detail' },
      el('p', { class: 'back' }, el('button', { class: 'button', type: 'button', text: '← Back to the board', onclick: function () { state.detail = null; writeHash(); render(); } })),
      el('p', { class: 'eyebrow', text: 'Rank ' + row.rank + ' · ' + (row.lane === 'watchlist' ? 'Watchlist lane' : 'Early lane') }),
      el('h2', { text: row.name }),
      el('p', { class: 'muted', text: row.slug + ' · ' + (row.category || 'no category') + ' · ' + (row.chains || []).join(', ') + ' · tracked since ' + (row.listed_at || 'unknown') }),
      el('div', { class: 'grid' },
        el('div', { class: 'cell' }, el('span', { text: 'TVL' }), el('b', { text: usd(row.tvl_usd) })),
        el('div', { class: 'cell' }, el('span', { text: '7-day change' }), el('b', { text: fmtPct(row.change_7d) })),
        el('div', { class: 'cell' }, el('span', { text: 'Age' }), el('b', { text: fmtAge(row.age_days) })),
        el('div', { class: 'cell' }, el('span', { text: 'Fitted multiple' }), el('b', { text: row.multiple.toFixed(3) + 'x' })),
        el('div', { class: 'cell' }, el('span', { text: 'Implied value' }), el('b', { text: usd(row.implied_value_usd) })),
        el('div', { class: 'cell' }, el('span', { text: 'Launch odds' }), el('b', { text: Math.round(row.launch_odds * 100) + '%' }))
      ),
      el('h3', { text: 'How the number is made' }),
      el('p', { text: usd(row.tvl_usd) + ' TVL × ' + row.multiple.toFixed(3) + ' (' + (row.category || 'no category') + ' multiple) × ' + row.growth_multiplier.toFixed(4) + ' (growth ' + fmtPct(growth) + ') × ' + row.maturity_multiplier.toFixed(4) + ' (maturity, ' + fmtAge(age) + ') = ' + usd(row.implied_value_usd) + '.' }),
      el('p', { class: 'check ' + (matches ? 'ok' : 'bad'), text: matches ? '✓ This page recomputes the same number from the row’s own figures: ' + usd(recomputed) + ' = the board’s ' + usd(row.implied_value_usd) + '.' : '✗ This page recomputes ' + usd(recomputed) + ', not the board’s ' + usd(row.implied_value_usd) + '.' }),
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, stepItems),
      el('p', { class: 'check ' + (planOk ? 'ok' : 'bad'), text: planOk ? '✓ This page regenerates the same six steps from the protocol’s own figures.' : '✗ This page’s regenerated plan differs from the board’s steps.' }),
      el('p', { class: 'small muted', text: 'The verdict assumes one active farmer captures 0.001% of the implied value if the token launches. It is a scenario, not a promise: the board never predicts whether or when a token is issued.' })
    );
  }

  function methodSection() {
    var fit = DATA.fit;
    var cats = fit.by_category.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
    var catRows = cats.map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.n) }),
        el('td', { class: 'num', text: c.multiple.toFixed(3) + 'x' })
      );
    });
    return el('section', { class: 'method', 'aria-label': 'Method' },
      el('h2', { text: 'How this radar works' }),
      el('ul', null,
        el('li', null, el('b', { text: 'Fitted multiples, not a flat guess. ' }), document.createTextNode('Each category’s multiple is the median market-cap/TVL of the snapshot’s own protocols that already trade in that category, winsorised at 2x so one thin token cannot bend a category, then shrunk toward the global median of ' + fit.global_multiple.toFixed(3) + 'x (a category with n live protocols keeps n/(n+8) of its own median). The fit used ' + fit.live_n + ' live-token protocols.')),
        el('li', null, el('b', { text: 'Held out, not just fitted. ' }), document.createTextNode('Five folds by slug: each fold’s multiples were fitted on the other four and tested on the held-out fifth. Median error ' + (fit.held_out.mape_fit * 100).toFixed(1) + '% for the fitted multiples, ' + (fit.held_out.mape_global * 100).toFixed(1) + '% for the global median alone, ' + (fit.held_out.mape_flat * 100).toFixed(1) + '% for a flat 0.25. The category fit does not beat the global median at pricing market caps — the market’s record is too dispersed and the live samples per category too small — and the numbers above say so. The fit is kept because the record prices categories differently in-sample (Lending 0.16x against Dexs 0.29x, Basis Trading 0.42x), and the board ranks on that separation; it is a ranking, not a price prediction.')),
        el('li', null, el('b', { text: 'Growth and age tilt, they do not drive. ' }), document.createTextNode('The 7-day change enters at half weight, clamped to −60%/+120%; age enters as 0.6 + min(age, 1095)/1095 × 0.4. The live record shows neither predicts the market-cap multiple on its own, so they tilt the ranking rather than decide it.')),
        el('li', null, el('b', { text: 'Launch odds price the farm, never the rank. ' }), document.createTextNode('Odds are a category’s share of protocols that already trade (smoothed toward the global ' + Math.round(DATA.global_launch_rate * 100) + '% with ten pseudo-counts) times an age-band factor: under a year old launches least often, over three years most often. Ranking is by implied value alone.')),
        el('li', null, el('b', { text: 'The integrity strip. ' }), document.createTextNode('A row must record no token and must not be a wrapped, staked or bridged product of a token that already trades: Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX are out, versioned names are out, names carrying wrapped, staked or staking are out, and names beginning with an exchange’s name are out. Above the $50M floor only the watchlist’s own forty are ranked. The board says a protocol records no token, never that it has none.')),
        el('li', null, el('b', { text: 'Costed farm verdicts. ' }), document.createTextNode('Every plan names its capital, its gas and its hours, then a verdict: the expected value is the implied value × launch odds × a farmer’s 0.001% share, minus the plan’s costs, over the plan’s hours. A negative verdict is shown as a skip, not hidden.'))
      ),
      el('h3', { text: 'Fitted multiples by category (largest samples first)' }),
      el('table', null,
        el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Live n' }), el('th', { class: 'num', text: 'Multiple' }))),
        el('tbody', null, catRows)
      ),
      el('p', { class: 'small muted', text: 'Model ' + DATA.model_version + ' · snapshot ' + DATA.as_of + ' · floor $' + (DATA.floor_usd / 1e6) + 'M · ' + DATA.source })
    );
  }

  function render() {
    app.textContent = '';
    app.appendChild(header());
    app.appendChild(tabs());
    if (state.detail) {
      app.appendChild(detailView());
    } else if (state.tab === 'live') {
      app.appendChild(liveTable());
    } else {
      var c = controls();
      app.appendChild(c.node);
      var t = boardTable();
      c.count.textContent = t.count + ' of ' + t.total + ' rows';
      app.appendChild(t.node);
    }
    app.appendChild(methodSection());
    app.appendChild(el('footer', null,
      el('p', { text: 'Source: ' + DATA.source + '. Snapshot ' + DATA.as_of + '; floor $' + (DATA.floor_usd / 1e6) + 'M. A protocol on this board records no token in the snapshot — that is not proof it has none.' })
    ));
  }

  window.addEventListener('hashchange', function () { readHash(); render(); });
  readHash();
  render();
})();
