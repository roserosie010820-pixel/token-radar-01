(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'farm', dir: -1, selected: null };
  var comparePicked = [];
  var categoryView = null;
  var sandboxWeights = { base: DATA.model.base_multiple, growth: DATA.model.growth_weight, maturity: DATA.model.maturity_range, chain: DATA.model.chain_step };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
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
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var chains = row.chains ? row.chains.length : 0;
    var chainMult = 1 + model.chain_step * Math.min(Math.max(chains - 1, 0), model.chain_cap);
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity * chainMult));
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
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of " + chain + "'s staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' on ' + chain + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + ' on ' + chain + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of " + name + "'s yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyActionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Once a week, add or move a small amount of USDC into your ' + name + ' supply position on ' + chain + ' and leave the rest compounding.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Once a week, rebalance your ' + name + ' pool position on ' + chain + ' with a small top-up, and restake any rewards instead of withdrawing them.';
    if (c.indexOf('bridge') >= 0) return 'Once a week, bridge a small amount through ' + name + ' to ' + chain + ' and use the bridged funds in its app, so the week shows a fresh bridge.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Once a week, add a small top-up to your stake through ' + name + ' on ' + chain + ' and restake any rewards it pays.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Once a week, place one small hedge on ' + name + ' on ' + chain + ' and close it the same week, keeping the margin near $' + capital + '.';
    if (c.indexOf('prediction') >= 0) return 'Once a week, place one small market position on ' + name + ' on ' + chain + ' with $' + capital + ' and let it settle before the next week.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Once a week, check your ' + name + ' vault on ' + chain + ' and top up or rebalance a small amount so the vault sees fresh activity.';
    if (c.indexOf('stable') >= 0) return 'Once a week, mint or deposit a small amount of the stable asset through ' + name + ' on ' + chain + ' and hold it.';
    if (c.indexOf('rwa') >= 0) return 'Once a week, check the yield your ' + name + ' asset on ' + chain + ' has accrued and add a small top-up if the vault allows it.';
    if (c.indexOf('insurance') >= 0) return 'Once a week, check your ' + name + ' cover on ' + chain + ' is still active and renew or top it up with a small amount before it lapses.';
    if (c.indexOf('basis') >= 0) return 'Once a week, add $' + capital + ' of USDC to your ' + name + ' basis trade on ' + chain + ' and rebalance the hedge so the position stays delta-neutral.';
    if (c.indexOf('chain') >= 0) return 'Once a week, delegate $' + capital + ' of the native asset through ' + name + ' on ' + chain + ' and restake any rewards it pays.';
    if (c.indexOf('liquidity') >= 0) return 'Once a week, rebalance your ' + name + ' managed liquidity position on ' + chain + ' with a $' + capital + ' top-up and leave the rest compounding.';
    if (c.indexOf('cedefi') >= 0) return 'Once a week, add $' + capital + ' of USDC to your ' + name + ' position on ' + chain + ' and check the custodial yield it has accrued.';
    if (c.indexOf('anchor') >= 0) return 'Once a week, mint or top up $' + capital + ' of the BTC-anchored asset through ' + name + ' on ' + chain + ' and hold it.';
    if (c.indexOf('btc') >= 0) return 'Once a week, add $' + capital + ' of BTC to your ' + name + ' position on ' + chain + ' and keep it working in the protocol.';
    if (c.indexOf('payment') >= 0) return 'Once a week, send one $' + capital + ' payment through ' + name + ' on ' + chain + ' and top the balance back up.';
    if (c.indexOf('governance') >= 0) return 'Once a week, claim your ' + name + ' incentives on ' + chain + ' and restake $' + capital + ' of them so the position stays active.';
    if (c.indexOf('card') >= 0) return 'Once a week, load $' + capital + ' onto your ' + name + ' card on ' + chain + ' and use it for one purchase.';
    if (c.indexOf('farm') >= 0) return 'Once a week, harvest your ' + name + ' farm rewards on ' + chain + ' and restake $' + capital + ' of them instead of withdrawing.';
    return 'Once a week, add a small top-up to your ' + name + ' position on ' + chain + ' and leave at least $' + capital + ' in it so the week shows fresh activity.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: weeklyActionFor(p, capital, chain), cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw from " + p.name + ", open " + p.name + "'s own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function compareRows() {
    return comparePicked.map(function (slug) {
      return DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    }).filter(function (r) { return !!r; });
  }
  function toggleCompare(slug) {
    var at = comparePicked.indexOf(slug);
    if (at >= 0) comparePicked.splice(at, 1);
    else if (comparePicked.length < 3) comparePicked.push(slug);
    writeHash(true);
    render();
  }
  function farmFirstAction(row) {
    var first = farmSteps(row)[0] || '';
    var cut = first.indexOf(' Cost: ');
    return cut >= 0 ? first.slice(0, cut) : first;
  }
  function farmThirdAction(row) {
    var steps = farmSteps(row);
    var third = steps.length > 2 ? steps[2] : '';
    var cut = third.indexOf(' Cost: ');
    return cut >= 0 ? third.slice(0, cut) : third;
  }
  function comparePanel() {
    var picked = compareRows();
    if (picked.length < 2) return null;
    var fields = [
      { label: 'TVL', value: function (r) { return fmtUsd(r.tvl_usd); } },
      { label: '7d growth', value: function (r) { return fmtPct(r.change_7d); } },
      { label: 'Age', value: function (r) { return fmtAge(r.age_days); } },
      { label: 'Chains', value: function (r) { return String(r.chains ? r.chains.length : 0) + ' (' + (r.chains || []).join(', ') + ')'; } },
      { label: 'Category', value: function (r) { return r.category || 'Other'; } },
      { label: 'Growth multiplier', value: function (r) { return String(r.growth_multiplier); } },
      { label: 'Maturity multiplier', value: function (r) { return String(r.maturity_multiplier); } },
      { label: 'Chain multiplier', value: function (r) { return String(r.chain_multiplier); } },
      { label: 'Implied value', value: function (r) { return fmtUsd(r.implied_value_usd); } },
      { label: 'Farm step 1', value: function (r) { return farmFirstAction(r); } },
      { label: 'Farm step 3 (weekly)', value: function (r) { return farmThirdAction(r); } },
    ];
    var head = el('tr', null, el('th', { scope: 'col', text: 'Compare' }), picked.map(function (r) { return el('th', { scope: 'col', text: r.name }); }));
    var body = el('tbody');
    fields.forEach(function (f) {
      body.appendChild(el('tr', null, el('th', { scope: 'row', text: f.label }), picked.map(function (r) { return el('td', { text: f.value(r) }); })));
    });
    return el('section', { class: 'panel compare', id: 'compare-panel' },
      el('div', { class: 'compare-head' },
        el('h2', { text: 'Side by side: ' + picked.map(function (r) { return r.name; }).join(' vs ') }),
        el('button', { class: 'button', type: 'button', text: 'Clear compare', onclick: function () { comparePicked = []; writeHash(true); render(); } })
      ),
      el('div', { class: 'table-wrap' }, el('table', null, el('thead', null, head), body))
    );
  }

  function sandboxScore(row, weights) {
    var m = DATA.model;
    var clampedChange = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    if (clampedChange < m.growth_floor) clampedChange = m.growth_floor;
    if (clampedChange > m.growth_cap) clampedChange = m.growth_cap;
    var growthFactor = 1 + (clampedChange / 100) * weights.growth;
    var ageDays = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var cappedAge = ageDays < 0 ? 0 : (ageDays > m.maturity_days ? m.maturity_days : ageDays);
    var maturityFactor = m.maturity_floor + (cappedAge / m.maturity_days) * weights.maturity;
    var chainCount = row.chains ? row.chains.length : 0;
    var extraChains = chainCount - 1;
    if (extraChains < 0) extraChains = 0;
    if (extraChains > m.chain_cap) extraChains = m.chain_cap;
    var chainFactor = 1 + weights.chain * extraChains;
    var seed = row.tvl_usd * weights.base;
    var scored = seed * growthFactor * maturityFactor * chainFactor;
    var rounded = Math.round(scored);
    return rounded < 1 ? 1 : rounded;
  }
  function sandboxTop10() {
    var scored = DATA.rows.map(function (r) { return { row: r, whatIf: sandboxScore(r, sandboxWeights) }; });
    scored.sort(function (a, b) { return b.whatIf - a.whatIf || (a.row.slug < b.row.slug ? -1 : 1); });
    return scored.slice(0, 10).map(function (entry, i) {
      var official = entry.row.rank;
      var whatIfRank = i + 1;
      var move = whatIfRank < official ? '▲' : (whatIfRank > official ? '▼' : '—');
      return el('div', { class: 'sandbox-row' },
        el('span', { class: 'num', text: String(whatIfRank) }),
        el('b', { text: entry.row.name }),
        el('span', { class: 'num', text: fmtUsd(entry.whatIf) }),
        el('span', { class: 'sandbox-move', text: move + ' from #' + official })
      );
    });
  }
  function sandboxPanel() {
    var list = el('div', { class: 'sandbox-list' });
    function refreshList() {
      list.textContent = '';
      sandboxTop10().forEach(function (node) { list.appendChild(node); });
    }
    function slider(label, key, step) {
      var current = sandboxWeights[key];
      var lo = current * 0.5;
      var hi = current * 2;
      var value = el('output', { text: String(current) });
      var input = el('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), value: String(current), 'aria-label': label });
      input.addEventListener('input', function () {
        sandboxWeights[key] = parseFloat(input.value);
        value.textContent = input.value;
        refreshList();
      });
      return el('label', { class: 'sandbox-slider' }, el('span', { text: label }), input, value);
    }
    refreshList();
    return el('section', { class: 'panel sandbox' },
      el('h2', { text: 'Model sandbox: try the weights' }),
      el('p', { class: 'sub', text: 'Move a slider to recompute the top 10 as a what-if. The board itself keeps the published radar-2 weights; nothing here writes back.' }),
      el('div', { class: 'sandbox-sliders' },
        slider('Base multiple', 'base', 0.005),
        slider('Growth weight', 'growth', 0.01),
        slider('Maturity range', 'maturity', 0.01),
        slider('Chain step', 'chain', 0.005)
      ),
      el('h3', { text: 'What-if top 10' }),
      list
    );
  }

  function moversSection() {
    var growers = DATA.rows.filter(function (r) { return r.change_7d !== null && r.change_7d !== undefined; })
      .sort(function (a, b) { return b.change_7d - a.change_7d || (a.slug < b.slug ? -1 : 1); })
      .slice(0, 8)
      .map(function (r) { return { label: r.name, value: r.change_7d, display: fmtPct(r.change_7d) }; });
    var fallers = DATA.rows.filter(function (r) { return r.change_7d !== null && r.change_7d !== undefined; })
      .sort(function (a, b) { return a.change_7d - b.change_7d || (a.slug < b.slug ? -1 : 1); })
      .slice(0, 5)
      .map(function (r) { return { label: r.name, value: -r.change_7d, display: fmtPct(r.change_7d) }; });
    var newest = DATA.rows.filter(function (r) { return r.age_days !== null && r.age_days !== undefined; })
      .sort(function (a, b) { return a.age_days - b.age_days || (a.slug < b.slug ? -1 : 1); })
      .slice(0, 5)
      .map(function (r) { return { label: r.name, value: r.age_days, display: fmtAge(r.age_days) }; });
    return el('section', { class: 'charts movers' },
      el('div', { class: 'chart panel' },
        el('h3', { text: 'Fastest growers, 7d (top 8)' }),
        el('p', { class: 'sub', text: 'Growth is one factor in the model, not the ranking.' }),
        el('div', { html: barChart('Fastest growers', growers) })
      ),
      el('div', { class: 'chart panel' },
        el('h3', { text: 'Steepest fallers, 7d (top 5)' }),
        el('p', { class: 'sub', text: 'Falls cut the growth multiplier; the board still ranks by implied value.' }),
        el('div', { html: barChart('Steepest fallers', fallers) })
      ),
      el('div', { class: 'chart panel' },
        el('h3', { text: 'Newest on the board (top 5)' }),
        el('p', { class: 'sub', text: 'Newest by listing date, not by value.' }),
        el('div', { html: barChart('Newest on the board', newest) })
      )
    );
  }

  function rankDiffSection() {
    var list = rows();
    var fname=filterName(),suffix=fname?': '+fname:'';
    var byTvl = DATA.rows.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    var tvlRank = {};
    byTvl.forEach(function (r, i) { tvlRank[r.slug] = i + 1; });
    var moved = list.map(function (r) {
      return { row: r, tvl: tvlRank[r.slug], diff: tvlRank[r.slug] - r.rank };
    }).sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff) || (a.row.slug < b.row.slug ? -1 : 1); }).slice(0, 8);
    if (moved.length < 2) {
      return el('section', { class: 'panel diff' },
        el('h2', { text: 'Where implied value disagrees with TVL' + suffix }),
        el('p', { class: 'sub', text: 'This filter holds fewer than 2 protocols, so there is nothing to compare.' })
      );
    }
    var items = moved.map(function (m) {
      var arrow = m.diff > 0 ? '▲ +' : (m.diff < 0 ? '▼ −' : '± ');
      var barClass = m.diff > 0 ? 'up' : (m.diff < 0 ? 'down' : '');
      return { label: m.row.name, title: m.row.name, value: Math.abs(m.diff), barClass: barClass,
        display: arrow + Math.abs(m.diff) + ' · TVL #' + m.tvl + ' → value #' + m.row.rank };
    });
    return el('section', { class: 'panel diff' },
      el('h2',null,'Where implied value disagrees with TVL'+suffix,el('span',{class:'sub',text:' · ▲ teal = ranked above TVL'})),
      el('div', { class: 'diff2', html: barChart('TVL rank vs value rank', items) })
    );
  }

  function openCategory(cat) {
    categoryView = cat;
    writeHash(true);
    render();
  }
  function categoryChartClick(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-cat]') : null;
    if (t) openCategory(t.getAttribute('data-cat'));
  }
  function categoryDeepDive(cat) {
    var members = DATA.rows.filter(function (r) { return (r.category || 'Other') === cat; })
      .sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1); });
    var tvlTotal = 0;
    var impliedTotal = 0;
    members.forEach(function (r) { tvlTotal += r.tvl_usd; impliedTotal += r.implied_value_usd; });
    var avgImplied = members.length > 0 ? Math.round(impliedTotal / members.length) : 0;
    var topNames = members.slice(0, 3).map(function (r) { return r.name; }).join(', ');
    var barItems = members.slice(0, 8).map(function (r) { return { label: r.name, value: r.implied_value_usd, display: fmtUsd(r.implied_value_usd) }; });
    var otherCats = {};
    DATA.rows.forEach(function (r) { var c = r.category || 'Other'; if (c !== cat) otherCats[c] = (otherCats[c] || 0) + r.tvl_usd; });
    var tvlPeers = Object.keys(otherCats).map(function (c) { return { label: c, value: otherCats[c], display: fmtUsd(otherCats[c]) }; })
      .sort(function (a, b) { return b.value - a.value || (a.label < b.label ? -1 : 1); }).slice(0, 5);
    tvlPeers.unshift({ label: cat + ' (this)', value: tvlTotal, display: fmtUsd(tvlTotal) });
    return el('section', { class: 'panel deepdive' },
      el('div', { class: 'deepdive-head' },
        el('div', null,
          el('h2', { text: cat + ' (' + members.length + ' protocols)' }),
          el('p', { class: 'sub', text: 'Total TVL ' + fmtUsd(tvlTotal) + ' · average implied ' + fmtUsd(avgImplied) + ' · leaders: ' + topNames })
        ),
        el('button', { class: 'button', type: 'button', text: 'Back to board', onclick: function () { categoryView = null; writeHash(true); render(); } })
      ),
      el('div', { class: 'deepdive-bar' }, el('h3', { text: 'By implied value (top 8)' }), el('div', { html: barChart(cat + ' by implied value', barItems) })),
      el('div', { class: 'deepdive-bar' }, el('h3', { text: 'TVL against the largest other categories' }), el('div', { html: barChart(cat + ' TVL against peers', tvlPeers) })),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Value rank' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Implied value' }))),
          el('tbody', null, members.map(function (r) {
            return el('tr', { onclick: function () { openDetail(r.slug); } },
              el('td', { class: 'num', text: String(r.rank) }),
              el('td', null, el('b', { text: r.name })),
              el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
              el('td', { class: 'num', text: fmtUsd(r.implied_value_usd) })
            );
          }))
        )
      )
    );
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    var params = new URLSearchParams(hash);
    state.q = params.get('q') || '';
    state.selected = params.get('p') || null;
    state.category = params.get('category') || 'all';
    state.chain = params.get('chain') || 'all';
    comparePicked = params.get('compare') ? params.get('compare').split(',').filter(function (s) { return !!s; }).slice(0, 3) : [];
    categoryView = params.get('category-view') || null;
  }
  function writeHash(push) {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.selected) params.set('p', state.selected);
    if (comparePicked.length > 0) params.set('compare', comparePicked.join(','));
    if (categoryView) params.set('category-view', categoryView);
    var next = params.toString();
    var url = next ? '#' + next : window.location.pathname + window.location.search;
    if (push) window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (!r.chains || r.chains.indexOf(state.chain) < 0)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'farm') { av = a.farm_first_score; bv = b.farm_first_score; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      if (key === 'farm' && a.implied_value_usd !== b.implied_value_usd) return b.implied_value_usd - a.implied_value_usd;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function farmSort(l){return l.sort(function(a,b){return b.farm_first_score-a.farm_first_score||b.implied_value_usd-a.implied_value_usd||(a.slug<b.slug?-1:1);});}
  function farmTop5() { return farmSort(DATA.rows.slice()).slice(0, 5); }
  function strongest(f){return f.value>=f.likelihood&&f.value>=f.efficiency?['value','Big']:f.likelihood>=f.efficiency?['likelihood','Likely']:['efficiency','Cheap'];}
  function filterName(){return state.category!=='all'?state.category:state.chain!=='all'?state.chain:null;}
  function lv(v){return '▁▂▃▄▅▆▇█'[v*.07+.5|0];}
  function vle(f){return 'V'+lv(f.value)+' L'+lv(f.likelihood)+' E'+lv(f.efficiency);}
  function tierBadge(t) { return el('span', { class: 'tier tier-' + t.toLowerCase(), text: t }); }
  function openKeys(e, slug) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(slug); } }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    var missingGrowth = DATA.rows.filter(function (r) { return r.change_7d === null; }).length;
    var missingAge = DATA.rows.filter(function (r) { return r.age_days === null; }).length;
    var top = farmTop5()[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Farm ' + top.name + ' first' }),
        el('p', { text: 'Farm-first scores all ' + DATA.board_size + ' pre-token protocols on value, likelihood and efficiency (cost) — not just size. ' + top.name + ' scores ' + top.farm_first_score + '/100 (' + top.farm_first_tier + '). Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist' }), el('b', { text: DATA.watchlist_covered + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Beyond watchlist' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live set aside' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Coverage' }), el('b', { text: missingGrowth + ' growth unknown, ' + missingAge + ' age unknown' }))
      )
    );
  }

  function farmFiveSection() {
    var fname=filterName(),best=fname&&farmSort(rows())[0];
    return el('section', { class: 'panel diff farm5' },
      el('h2',{html:'Farm these 5 first <span class="sub"> · All 178 · ignores filters</span>'}),
      el('div', { class: 'farm5-list' }, farmTop5().map(function (r, i) {
        var mv=r.rank-(i+1),s=strongest(r.farm_first),mvTxt=mv===0?'—':(mv>0?'▲':'▼')+Math.abs(mv);
        return el('div', { class: 'farm5-row', tabindex: '0',
          onclick: function () { openDetail(r.slug); },
          onkeydown: function (e) { openKeys(e, r.slug); } },
          el('span', { class: 'num', text: String(i + 1) }),
          el('b', { text: r.name }),
          el('span', { class: 'num', text: vle(r.farm_first) }),
          el('span', { class: 'sub', text: s[1] + ' ' + mvTxt }),
          el('span', { class: 'num', text: r.farm_first_score + '/100' }),
          tierBadge(r.farm_first_tier),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        );
      })),
      best?el('p',{class:'sub',onclick:function(){openDetail(best.slug);}},'Best in '+fname+': '+best.name+', '+best.farm_first_score+' '+best.farm_first_tier):null
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a] || (a < b ? -1 : 1); });
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category, chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(true); render(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c + ' (' + chainCounts[c] + ')', selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(true); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var compareBtn = el('button', { class: 'button', type: 'button', text: 'Compare (' + comparePicked.length + ')', onclick: function () { var panel = document.getElementById('compare-panel'); if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Compare' }), compareBtn),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(true); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { openKeys(e, r.slug); }
      },
        el('td', null, el('input', { type: 'checkbox', 'aria-label': 'Compare ' + r.name, checked: comparePicked.indexOf(r.slug) >= 0 ? 'checked' : null, onclick: function (e) { e.stopPropagation(); toggleCompare(r.slug); }, onkeydown: function (e) { e.stopPropagation(); } })),
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', { class: 'ff' }, el('b', { class: 'num', text: String(r.farm_first_score) }), tierBadge(r.farm_first_tier)),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Sorted by Farm-first score. Value rank = rank by implied value. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Compare' }),
            el('th', { scope: 'col', text: 'Value rank' }),
            sortHeader('farm', 'Farm first'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x ' + m.base_multiple + ' x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') x (1 + ' + m.chain_step + ' x min(max(chains - 1, 0), ' + m.chain_cap + ')) )'
      ),
      el('div', { class: 'formula' },
        'farm_first = round( 0.5 x value + 0.3 x likelihood + 0.2 x efficiency )'
      ),
      el('p', { class: 'sub', text: 'Farm-first: value is log10(implied) scaled 0–100 across the board; likelihood averages maturity (age, capped at 3 years), growth (7d change, clamped −60 to 120) and footprint (chains, capped at 5); efficiency is log10(implied / capital) scaled 0–100, capital $250 / $150 / $100 / $50 by TVL. Tier: 70+ High, 40–69 Med, below 40 Low. The table sorts by this score by default; rank still follows implied value.' }),
      el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. Chains counts the chains a protocol runs on: one chain scores 1.00, five or more score 1.20. The board is every eligible pre-token protocol, watchlist and beyond, and the live-token protocols are set aside with their market caps shown.' })
    );
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function barChart(title, items) {
    var max = 0;
    items.forEach(function (it) { if (it.value > max) max = it.value; });
    var rows = items.map(function (it) {
      var w = max > 0 ? Math.max(2, Math.round((it.value / max) * 100)) : 0;
      var label = '<span class="hbar-label"' + (it.title ? ' title="' + esc(it.title) + '"' : '') + '>' + esc(it.label) + '</span>';
      var fill = '<i class="hbar-fill' + (it.barClass ? ' ' + it.barClass : '') + '" style="width:' + w + '%"></i>';
      return '<div class="hbar-row"' + (it.cat ? ' data-cat="' + esc(it.cat) + '"' : '') + '>' + label + '<span class="hbar-track">' + fill + '</span><span class="hbar-value">' + esc(it.display) + '</span></div>';
    }).join('');
    return '<div class="hbar" role="img" aria-label="' + esc(title) + '">' + rows + '</div>';
  }
  function chartsSection() {
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).map(function (c) { return { label: c, value: chainCounts[c], display: String(chainCounts[c]) }; })
      .sort(function (a, b) { return b.value - a.value || (a.label < b.label ? -1 : 1); }).slice(0, 8);
    var catCounts = {};
    DATA.rows.forEach(function (r) { var c = r.category || 'Other'; catCounts[c] = (catCounts[c] || 0) + 1; });
    var cats = Object.keys(catCounts).map(function (c) { return { label: c, cat: c, value: catCounts[c], display: String(catCounts[c]) }; })
      .sort(function (a, b) { return b.value - a.value || (a.label < b.label ? -1 : 1); }).slice(0, 8);
    var tvl = DATA.rows.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; }).slice(0, 10)
      .map(function (r) { return { label: r.name, value: r.tvl_usd, display: fmtUsd(r.tvl_usd) }; });
    return el('section', { class: 'charts' },
      el('div', { class: 'chart panel' }, el('h3', { text: 'Protocols by chain (top 8)' }), el('div', { html: barChart('Protocols by chain', chains) })),
      el('div', { class: 'chart panel cat-chart', onclick: function (e) { categoryChartClick(e); } }, el('h3', { text: 'Protocols by category (top 8)' }), el('div', { html: barChart('Protocols by category', cats) })),
      el('div', { class: 'chart panel' }, el('h3', { text: 'TVL leaders (top 10)' }), el('div', { html: barChart('TVL leaders', tvl) }))
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var maxBase = 0;
    DATA.rows.forEach(function (r) { var b = r.tvl_usd * DATA.model.base_multiple; if (b > maxBase) maxBase = b; });
    var base = row.tvl_usd * DATA.model.base_multiple;
    var growthCeil = 1 + (DATA.model.growth_cap / 100) * DATA.model.growth_weight;
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Value rank '+row.rank+' · Farm-first '+row.farm_first_score+' ('+row.farm_first_tier+')' }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    if (row.risk_flags && row.risk_flags.length > 0) {
      dialog.appendChild(el('div', { class: 'risk-flags' }, row.risk_flags.map(function (f) { return el('span', { class: 'risk-flag', text: f }); })));
    }
    var ff = row.farm_first;
    var st = strongest(ff);
    var verb = {High:'Farm first',Med:'Worth a position',Low:'Not a priority'}[row.farm_first_tier];
    var strong = 'Strongest part: '+st[0]+' ('+ff[st[0]]+'/100'+(st[0]==='value'?', implied '+fmtUsd(row.implied_value_usd)+', rank #'+row.rank+' of 178':'')+')';
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm-first score' }),
      el('p',{html:'<b>'+verb+': '+row.farm_first_score+'/100 · '+row.farm_first_tier+'</b> — '+strong+'.'}),
      el('div', { class: 'decomp' },
        el('div', { class: 'decomp-row' }, el('span', { text: 'Value' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, ff.value) + '%' })), el('b', { class: 'num', text: String(ff.value) })),
        el('div', { class: 'decomp-row' }, el('span', { text: 'Likelihood' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, ff.likelihood) + '%' })), el('b', { class: 'num', text: String(ff.likelihood) })),
        el('div', { class: 'decomp-row' }, el('span', { text: 'Efficiency (per dollar)' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, ff.efficiency) + '%' })), el('b', { class: 'num', text: String(ff.efficiency) }))
      ),
      el('p', { class: 'sub', text: 'Value and efficiency scale across all 178 rows; likelihood uses this row\u2019s own figures.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', { class: 'chains-row' }, el('span', { text: 'Chains' }), el('b', { class: 'num', text: String(row.chains ? row.chains.length : 0) + ' (' + (row.chains || []).join(', ') + ')' })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Chain multiplier' }), el('b', { class: 'num', text: String(row.chain_multiplier) })),
        el('div', null, el('span', { text: 'Chain count' }), el('b', { class: 'num', text: String(row.chain_count) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('div', { class: 'decomp' },
        el('div', { class: 'decomp-row' }, el('span', { text: 'Base (TVL x 0.25)' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, Math.round((base / maxBase) * 100)) + '%' })), el('b', { class: 'num', text: fmtUsd(base) })),
        el('div', { class: 'decomp-row' }, el('span', { text: 'Growth multiplier' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, Math.round((row.growth_multiplier / growthCeil) * 100)) + '%' })), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', { class: 'decomp-row' }, el('span', { text: 'Maturity multiplier' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, Math.round(row.maturity_multiplier * 100)) + '%' })), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', { class: 'decomp-row' }, el('span', { text: 'Chain multiplier' }), el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(3, Math.round((row.chain_multiplier / 1.2) * 100)) + '%' })), el('b', { class: 'num', text: String(row.chain_multiplier) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row, DATA.model)) + (impliedOf(row, DATA.model) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    var q = document.getElementById('q');
    var qFocus = !!q && document.activeElement === q;
    var qStart = qFocus ? q.selectionStart : 0;
    var qEnd = qFocus ? q.selectionEnd : 0;
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    if (state.tab === 'pre-token') {
      var hero = el('div', { class: 'hero' });
      hero.appendChild(lede());
      hero.appendChild(farmFiveSection());
      shell.appendChild(hero);
      shell.appendChild(rankDiffSection());
    } else {
      shell.appendChild(lede());
    }
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') {
      var panel = comparePanel();
      if (panel) shell.appendChild(panel);
      shell.appendChild(modelPanel());
      shell.appendChild(sandboxPanel());
      if (categoryView) shell.appendChild(categoryDeepDive(categoryView));
      else shell.appendChild(chartsSection());
      shell.appendChild(moversSection());
    }
    app.appendChild(shell);
    if (qFocus) {
      var nq = document.getElementById('q');
      if (nq) { nq.focus(); try { nq.setSelectionRange(qStart, qEnd); } catch (e) { /* the caret stays at the end */ } }
    }
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
    else if (dialog.open) dialog.close();
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    if (location.hash === '#board') return; // skip link: scroll only, keep the filters.
    var prev = { q: state.q, category: state.category, chain: state.chain };
    readHash(); render();
    if (state.q !== prev.q || state.category !== prev.category || state.chain !== prev.chain) {
      var t = document.querySelector('.table-wrap');
      if (t) t.scrollIntoView();
    }
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
