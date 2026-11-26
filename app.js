/* Charts for the q24 dashboard. Data is nine static CSVs in data/; everything is drawn with d3. */
(function () {
  'use strict';

  var FILES = {};  /* table key -> file name, filled from the decrypted payload */

  var D = {};
  var VKEY = { 'Negative': '--neg', 'Conditional': '--cond', 'Positive': '--pos', 'No view': '--nov' };
  var VERD = ['Negative', 'Conditional', 'Positive', 'No view'];
  var ORDER = ['Great Britain', 'Italy', 'Poland', 'Romania', 'All four'];
  var SHORT = { 'Great Britain': 'GB', 'Italy': 'IT', 'Poland': 'PL', 'Romania': 'RO', 'All four': 'All' };

  var state = { country: 'All four', contrast: 'Switch vs control', spec: 'Main', coder: 'sonnet' };

  function css(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
  }
  function pct(v) { return isNaN(v) ? '—' : d3.format('.1f')(v) + '%'; }
  function pp(v) { return isNaN(v) ? '—' : d3.format('+.1f')(v) + ' pp'; }
  function setText(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }

  /* A tooltip lives inside its own chart, so redrawing the chart takes it away too. */
  function makeTip(el) {
    var t = document.createElement('div');
    t.className = 'tip';
    el.appendChild(t);
    return {
      show: function (frag, x, y) {
        t.replaceChildren(frag);
        t.style.opacity = '1';
        var w = t.offsetWidth, h = t.offsetHeight, bw = el.clientWidth;
        t.style.left = Math.max(0, Math.min(x - w / 2, bw - w)) + 'px';
        t.style.top = Math.max(0, y - h - 10) + 'px';
      },
      hide: function () { t.style.opacity = '0'; }
    };
  }

  /* Built as nodes rather than innerHTML: the labels come from data. */
  function tipNode(title, value, sub) {
    var f = document.createDocumentFragment();
    var a = document.createElement('div');
    a.textContent = title + ' ';
    var b = document.createElement('b');
    b.textContent = value;
    a.appendChild(b);
    f.appendChild(a);
    if (sub) {
      var i = document.createElement('i');
      i.textContent = sub;
      f.appendChild(i);
    }
    return f;
  }

  /* The widest label sets the left margin, measured as drawn rather than guessed. */
  function measure(svg, labels) {
    var probe = svg.append('g').attr('opacity', 0), max = 0;
    labels.forEach(function (l) {
      var t = probe.append('text').attr('class', 'tick').text(l);
      max = Math.max(max, t.node().getComputedTextLength());
    });
    probe.remove();
    return max;
  }

  /* Labels get the room they need. Past a share of the width they shrink rather than clip. */
  function labelFit(svg, labels, width, maxFrac, minLeft) {
    var need = measure(svg, labels) + 12;
    var cap = Math.round(width * maxFrac);
    var scale = 1;
    if (need > cap) scale = Math.max(0.74, (cap - 12) / (need - 12));
    return { left: Math.min(Math.max(need * scale, minLeft || 56), cap), scale: scale };
  }

  function axisBottom(svg, x, yPos, left, innerW, fmt) {
    var g = svg.append('g').attr('transform', 'translate(0,' + yPos + ')')
      .call(d3.axisBottom(x).ticks(Math.max(3, Math.round(innerW / 85))).tickFormat(fmt).tickSize(0).tickPadding(7));
    g.select('.domain').remove();
    g.selectAll('text').attr('class', 'tick');
    return g;
  }

  /* Horizontal dot-and-interval plot. rows: {label, value, lo, hi, color, group, tip} */
  function dotCI(el, rows, opts) {
    opts = opts || {};
    el.replaceChildren();
    var width = Math.max(240, el.clientWidth || 320);
    var groups = opts.groups || 1;
    var rowH = opts.rowH || 24;
    var bandH = rowH * groups + (groups > 1 ? 8 : 0);
    var labels = Array.from(new Set(rows.map(function (r) { return r.label; })));
    var padT = 6, padB = 32;
    var height = padT + labels.length * bandH + padB;

    var svg = d3.select(el).append('svg')
      .attr('width', width).attr('height', height)
      .attr('viewBox', '0 0 ' + width + ' ' + height)
      .attr('role', 'img').attr('aria-label', opts.aria || 'Estimates with confidence intervals');

    var fit = labelFit(svg, labels, width, 0.58, 56);
    var left = fit.left;
    var right = opts.right == null ? 44 : opts.right;
    var innerW = Math.max(40, width - left - right);

    var lo = d3.min(rows, function (r) { return r.lo == null ? r.value : r.lo; });
    var hi = d3.max(rows, function (r) { return r.hi == null ? r.value : r.hi; });
    var span = Math.max(0.5, hi - lo);
    var dom = opts.domain || [Math.min(0, lo) - span * 0.08, Math.max(0, hi) + span * 0.08];
    var x = d3.scaleLinear().domain(dom).range([left, left + innerW]);
    var y = d3.scaleBand().domain(labels).range([padT, padT + labels.length * bandH]).paddingInner(0);
    var baseY = padT + labels.length * bandH;

    if (opts.zero !== false && dom[0] < 0 && dom[1] > 0) {
      svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', padT).attr('y2', baseY)
        .attr('stroke', css('--rule')).attr('stroke-width', 1);
    }

    axisBottom(svg, x, baseY + 4, left, innerW, opts.tickFormat || function (v) {
      return d3.format(opts.signed ? '+d' : 'd')(v);
    });

    svg.append('g').selectAll('text').data(labels).join('text')
      .attr('class', 'tick').attr('x', left - 10)
      .attr('y', function (d) { return y(d) + bandH / 2; })
      .attr('text-anchor', 'end').attr('dominant-baseline', 'middle')
      .attr('font-size', fit.scale < 1 ? (11 * fit.scale).toFixed(1) + 'px' : null)
      .text(function (d) { return d; });

    var tip = makeTip(el);
    function slot(r) {
      return y(r.label) + (groups > 1 ? rowH * (r.group || 0) + rowH / 2 + 4 : bandH / 2);
    }

    svg.append('g').selectAll('line')
      .data(rows.filter(function (r) { return r.lo != null; })).join('line')
      .attr('x1', function (r) { return x(r.lo); }).attr('x2', function (r) { return x(r.hi); })
      .attr('y1', slot).attr('y2', slot)
      .attr('stroke', function (r) { return r.color; })
      .attr('stroke-width', 1.4).attr('stroke-linecap', 'round');

    svg.append('g').selectAll('circle').data(rows).join('circle')
      .attr('cx', function (r) { return x(r.value); }).attr('cy', slot).attr('r', 4)
      .attr('fill', function (r) { return r.color; })
      .on('pointerenter', function (ev, r) {
        d3.select(this).attr('r', 5.5);
        tip.show(r.tip(), x(r.value), slot(r));
      })
      .on('pointerleave', function () { d3.select(this).attr('r', 4); tip.hide(); });

    if (opts.printValue) {
      svg.append('g').selectAll('text').data(rows.filter(opts.printValue)).join('text')
        .attr('class', 'val')
        .attr('x', function (r) { return Math.min(x(r.hi == null ? r.value : r.hi) + 7, width - right + 4); })
        .attr('y', slot).attr('dominant-baseline', 'middle')
        .attr('fill', function (r) { return r.color; })
        .text(opts.valueText);
    }
  }

  /* --- Section 1: the verdict split ------------------------------------- */
  function drawVerdict() {
    var el = document.getElementById('chart-verdict');
    var rows = D.verdicts;
    el.replaceChildren();

    var width = Math.max(240, el.clientWidth || 320);
    var countries = ORDER.filter(function (c) {
      return rows.some(function (r) { return r.country === c; });
    });
    var rowH = 30, padT = 4, padB = 26;
    var height = padT + countries.length * rowH + padB;

    var svg = d3.select(el).append('svg')
      .attr('width', width).attr('height', height).attr('viewBox', '0 0 ' + width + ' ' + height)
      .attr('role', 'img').attr('aria-label', 'Share of answers by verdict, for each country and pooled');

    var full = measure(svg, countries) + 12;
    var useShort = full > width * 0.45;
    var name = function (c) { return useShort ? (SHORT[c] || c) : c; };
    var left = Math.max(28, useShort ? measure(svg, countries.map(name)) + 12 : full);
    var innerW = Math.max(40, width - left - 26);
    var y = d3.scaleBand().domain(countries).range([padT, padT + countries.length * rowH]).paddingInner(0.3);
    var x = d3.scaleLinear().domain([0, 100]).range([0, innerW]);
    var tip = makeTip(el);

    svg.append('g').selectAll('text').data(countries).join('text')
      .attr('class', 'tick').attr('x', left - 10)
      .attr('y', function (c) { return y(c) + y.bandwidth() / 2; })
      .attr('text-anchor', 'end').attr('dominant-baseline', 'middle')
      .attr('font-weight', function (c) { return c === 'All four' ? '600' : null; })
      .text(name);

    countries.forEach(function (c) {
      var acc = 0;
      VERD.forEach(function (v) {
        var r = rows.find(function (d) { return d.country === c && d.verdict === v; });
        if (!r) return;
        var w = x(+r.percent);
        var cx = left + acc + w / 2, cy = y(c) + y.bandwidth() / 2;
        svg.append('rect')
          .attr('x', left + acc).attr('y', y(c)).attr('width', Math.max(0, w)).attr('height', y.bandwidth())
          .attr('fill', css(VKEY[v]))
          .on('pointerenter', function () {
            tip.show(tipNode(v + ' in ' + c + ':', pct(+r.percent),
              d3.format(',')(+r.answers) + ' of ' + d3.format(',')(+r.of_answers) + ' answers'), cx, cy);
          })
          .on('pointerleave', tip.hide);
        if (w > 34) {
          svg.append('text').attr('class', 'val').attr('x', cx).attr('y', cy)
            .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
            .attr('fill', '#fff').attr('pointer-events', 'none')
            .text(d3.format('.0f')(+r.percent) + '%');
        }
        acc += w;
      });
    });

    axisBottom(svg, x.copy().range([left, left + innerW]), padT + countries.length * rowH + 2,
      left, innerW, function (v) { return v + '%'; });
  }

  function drawHeadline() {
    var rows = D.verdicts;
    var find = function (v) {
      return rows.find(function (r) { return r.country === 'All four' && r.verdict === v; });
    };
    var tot = rows.find(function (r) { return r.country === 'All four'; });
    setText('n-total', tot ? d3.format(',')(+tot.of_answers) : '—');
    setText('lead-neg', find('Negative') ? d3.format('.0f')(+find('Negative').percent) : '—');
    setText('lead-cond', find('Conditional') ? d3.format('.0f')(+find('Conditional').percent) : '—');
    [['tile-neg', 'Negative'], ['tile-cond', 'Conditional'],
     ['tile-pos', 'Positive'], ['tile-none', 'No view']].forEach(function (p) {
      var r = find(p[1]);
      setText(p[0], r ? pct(+r.percent) : '—');
    });

    var negs = rows.filter(function (r) { return r.verdict === 'Negative' && r.country !== 'All four'; })
      .sort(function (a, b) { return +a.percent - +b.percent; });
    if (negs.length) {
      setText('neg-low', d3.format('.0f')(+negs[0].percent) + '% in ' + negs[0].country);
      var top = negs[negs.length - 1];
      setText('neg-high', d3.format('.0f')(+top.percent) + '% in ' + top.country);
    }
  }

  /* --- Section 2: reasons ----------------------------------------------- */
  function reasonRows() {
    if (state.country === 'All four') {
      return D.reasons.map(function (r) {
        return { reason: r.reason, percent: +r.percent, kappa: +r.kappa };
      });
    }
    return D.reasonsCountry.filter(function (r) { return r.country === state.country; })
      .map(function (r) { return { reason: r.reason, percent: +r.percent, kappa: null }; });
  }

  function drawReasons() {
    var el = document.getElementById('chart-reasons');
    var rows = reasonRows().sort(function (a, b) { return b.percent - a.percent; });
    el.replaceChildren();
    if (!rows.length) { el.innerHTML = '<p class="failed">No rows for this country.</p>'; return; }

    var width = Math.max(240, el.clientWidth || 320);
    var rowH = 21, padT = 4, padB = 28;
    var height = padT + rows.length * rowH + padB;
    var svg = d3.select(el).append('svg')
      .attr('width', width).attr('height', height).attr('viewBox', '0 0 ' + width + ' ' + height)
      .attr('role', 'img').attr('aria-label', 'Share of answers raising each reason, ' + state.country);

    var labels = rows.map(function (r) { return r.reason; });
    var rfit = labelFit(svg, labels, width, 0.58, 90);
    var left = rfit.left;
    var innerW = Math.max(40, width - left - 46);
    var x = d3.scaleLinear().domain([0, d3.max(rows, function (r) { return r.percent; }) * 1.08]).range([0, innerW]);
    var y = d3.scaleBand().domain(labels).range([padT, padT + rows.length * rowH]).paddingInner(0.26);
    var tip = makeTip(el);
    var fill = css('--pos');

    svg.append('g').selectAll('text').data(rows).join('text')
      .attr('class', 'tick').attr('x', left - 10)
      .attr('y', function (r) { return y(r.reason) + y.bandwidth() / 2; })
      .attr('text-anchor', 'end').attr('dominant-baseline', 'middle')
      .attr('font-size', rfit.scale < 1 ? (11 * rfit.scale).toFixed(1) + 'px' : null)
      .text(function (r) { return r.reason; });

    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', left).attr('y', function (r) { return y(r.reason); })
      .attr('width', function (r) { return Math.max(1, x(r.percent)); })
      .attr('height', y.bandwidth()).attr('fill', fill).attr('rx', 1)
      .on('pointerenter', function (ev, r) {
        tip.show(tipNode(r.reason + ':', pct(r.percent),
          r.kappa != null && !isNaN(r.kappa) ? 'coder agreement kappa ' + d3.format('.2f')(r.kappa) : state.country),
          left + x(r.percent) / 2, y(r.reason) + y.bandwidth() / 2);
      })
      .on('pointerleave', tip.hide);

    svg.append('g').selectAll('text').data(rows).join('text')
      .attr('class', 'val').attr('x', function (r) { return left + x(r.percent) + 6; })
      .attr('y', function (r) { return y(r.reason) + y.bandwidth() / 2; })
      .attr('dominant-baseline', 'middle').attr('fill', css('--ink-3'))
      .text(function (r) { return d3.format('.1f')(r.percent) + '%'; });

    axisBottom(svg, x.copy().range([left, left + innerW]), padT + rows.length * rowH + 2,
      left, innerW, function (v) { return v + '%'; });

    setText('note-reasons', state.country === 'All four'
      ? 'Share of all coded answers raising each reason, pooled across the four countries. Hover a bar for how reliably that reason was coded.'
      : 'Share of coded answers in ' + state.country + ' raising each reason. Switch to all four countries for coder reliability.');
  }

  function drawReasonsVerdict() {
    var el = document.getElementById('chart-reasons-verdict');
    var raw = D.reasonsVerdict;
    var totals = d3.rollup(raw, function (v) { return d3.sum(v, function (d) { return +d.percent; }); },
      function (d) { return d.reason; });
    var order = Array.from(totals.entries()).sort(function (a, b) { return b[1] - a[1]; })
      .map(function (d) { return d[0]; });
    var groupOf = { 'Negative': 0, 'Conditional': 1, 'Positive': 2 };

    var rows = raw.filter(function (r) { return groupOf[r.verdict] != null; }).map(function (r) {
      return {
        label: r.reason, value: +r.percent, lo: null, hi: null,
        group: groupOf[r.verdict], color: css(VKEY[r.verdict]),
        tip: function () {
          return tipNode(r.reason + ', within ' + r.verdict.toLowerCase() + ' answers:', pct(+r.percent),
            d3.format(',')(+r.answers) + ' of ' + d3.format(',')(+r.of_answers) + ' such answers');
        }
      };
    }).sort(function (a, b) { return order.indexOf(a.label) - order.indexOf(b.label); });

    dotCI(el, rows, {
      groups: 3, rowH: 9, right: 12, zero: false,
      domain: [0, d3.max(rows, function (r) { return r.value; }) * 1.06],
      tickFormat: function (v) { return v + '%'; },
      aria: 'Share of answers raising each reason, within each verdict'
    });
  }

  /* --- Section 3: the randomised scenario -------------------------------- */
  function effectRows() {
    return D.effects.filter(function (r) {
      return r.contrast === state.contrast && r.specification === state.spec && r.coder === state.coder;
    }).map(function (r) {
      return {
        outcome: r.outcome, effect: +r.effect, lo: +r.lo, hi: +r.hi,
        padj: +r.p_adjusted, held: r.held === 'yes'
      };
    });
  }

  function drawEffect() {
    var el = document.getElementById('chart-effect');
    var data = effectRows().sort(function (a, b) { return a.effect - b.effect; });
    if (!data.length) {
      el.replaceChildren();
      el.innerHTML = '<p class="failed">No estimates for this combination.</p>';
      return;
    }
    var held = css('--held'), quiet = css('--quiet');
    var rows = data.map(function (r) {
      return {
        label: r.outcome, value: r.effect, lo: r.lo, hi: r.hi,
        color: r.held ? held : quiet, held: r.held,
        tip: function () {
          return tipNode(r.outcome + ':', pp(r.effect),
            '95% interval ' + d3.format('+.1f')(r.lo) + ' to ' + d3.format('+.1f')(r.hi)
            + ' · adjusted p ' + d3.format('.3f')(r.padj));
        }
      };
    });

    dotCI(el, rows, {
      rowH: 22, signed: true, right: 58,
      aria: 'Effect of the scenario on each coded outcome, in percentage points',
      printValue: function (r) { return r.held; },
      valueText: function (r) { return d3.format('+.1f')(r.value) + ' pp'; }
    });

    var kept = data.filter(function (r) { return r.held; })
      .sort(function (a, b) { return b.effect - a.effect; });
    var coder = state.coder === 'sonnet' ? 'the primary coder' : 'the second coder';
    var note;
    if (!kept.length) {
      note = 'Nothing survives correction for testing eighteen outcomes at once, on ' + coder + '. ';
    } else {
      note = 'Colour marks what survives correction for testing eighteen outcomes at once, on ' + coder + ': '
        + kept.map(function (r) {
            return r.outcome.toLowerCase() + ' ' + d3.format('+.1f')(r.effect) + ' points';
          }).join(', ') + '. ';
    }
    setText('note-effect', note
      + 'Percentage-point change in the share of answers carrying each code; bars are 95% intervals.');
  }

  function legendInto(el, items) {
    var legend = document.createElement('div');
    legend.className = 'key';
    items.forEach(function (it) {
      var s = document.createElement('span');
      var sw = document.createElement('span');
      sw.className = 'sw';
      sw.style.background = it.color;
      s.appendChild(sw);
      s.appendChild(document.createTextNode(it.label));
      legend.appendChild(s);
    });
    el.replaceChildren(legend);
    var plot = document.createElement('div');
    plot.style.position = 'relative';
    el.appendChild(plot);
    return plot;
  }

  function drawCountry() {
    var el = document.getElementById('chart-country');
    var raw = D.effectsCountry;
    var outcomes = Array.from(new Set(raw.map(function (r) { return r.outcome; })));
    var colors = [css('--pos'), css('--cond'), css('--neg')];

    var rows = raw.map(function (r) {
      var g = outcomes.indexOf(r.outcome);
      return {
        label: r.country, value: +r.effect, lo: +r.lo, hi: +r.hi,
        group: g, color: colors[g % colors.length],
        tip: function () {
          return tipNode(r.outcome + ' in ' + r.country + ':', pp(+r.effect),
            '95% interval ' + d3.format('+.1f')(+r.lo) + ' to ' + d3.format('+.1f')(+r.hi)
            + ' · p ' + d3.format('.3f')(+r.p));
        }
      };
    });

    var plot = legendInto(el, outcomes.map(function (o, i) {
      return { label: o, color: colors[i % colors.length] };
    }));
    dotCI(plot, rows, {
      groups: outcomes.length, rowH: 13, signed: true, right: 14,
      aria: 'Effect of the switch scenario on each outcome, country by country'
    });
  }

  function drawRole() {
    var el = document.getElementById('chart-role');
    var arms = ['MPs switch', 'Conflict, MPs remain', 'No conflict (control)'];
    var colors = [css('--neg'), css('--cond'), css('--quiet')];

    var rows = D.rolediag.filter(function (r) { return arms.indexOf(r.arm) >= 0; }).map(function (r) {
      var g = arms.indexOf(r.arm);
      return {
        label: r.verdict.replace(' verdict', ''), value: +r.difference, lo: +r.lo, hi: +r.hi,
        group: g, color: colors[g],
        tip: function () {
          return tipNode(r.verdict.replace(' verdict', '') + ', ' + r.arm.toLowerCase() + ':',
            pp(+r.difference),
            '95% interval ' + d3.format('+.1f')(+r.lo) + ' to ' + d3.format('+.1f')(+r.hi));
        }
      };
    });

    var plot = legendInto(el, arms.map(function (a, i) { return { label: a, color: colors[i] }; }));
    dotCI(plot, rows, {
      groups: 3, rowH: 13, signed: true, right: 14,
      aria: 'Difference between supporters of losing and receiving parties, inside each arm'
    });
  }

  /* --- Sections 4 and 5: the tables -------------------------------------- */
  function drawTables() {
    var PILL = { 'pass': 'pill-ok', 'watch': 'pill-watch' };
    var tb = document.getElementById('rows-checks');
    tb.replaceChildren();
    D.checks.forEach(function (r) {
      var tr = document.createElement('tr');
      ['check', 'item', 'statistic', 'value'].forEach(function (f) {
        var td = document.createElement('td');
        td.textContent = r[f];
        tr.appendChild(td);
      });
      var td = document.createElement('td');
      var pill = document.createElement('span');
      pill.className = 'pill ' + (PILL[r.reading] || 'pill-flat');
      pill.textContent = r.reading;
      td.appendChild(pill);
      tr.appendChild(td);
      tb.appendChild(tr);
    });
    var coll = D.checks.find(function (r) { return r.item === 'Party roles fixed rather than randomised'; });
    setText('collinear', coll ? coll.value : '—');

    var ab = document.getElementById('rows-agree');
    ab.replaceChildren();
    D.agreement.slice().sort(function (a, b) {
      return ORDER.indexOf(a.country) - ORDER.indexOf(b.country);
    }).forEach(function (r) {
      var tr = document.createElement('tr');
      if (r.country === 'All four') tr.className = 'strong';
      [r.country, d3.format(',')(+r.answers), d3.format('.1f')(+r.agreement) + '%', d3.format('.3f')(+r.kappa)]
        .forEach(function (v) {
          var td = document.createElement('td');
          td.textContent = v;
          tr.appendChild(td);
        });
      ab.appendChild(tr);
    });
    var pooled = D.agreement.find(function (r) { return r.country === 'All four'; });
    if (pooled) {
      setText('agree-pooled', d3.format('.1f')(+pooled.agreement));
      setText('kappa-pooled', d3.format('.3f')(+pooled.kappa));
    }
  }

  /* --- Wiring ------------------------------------------------------------ */
  function drawCharts() {
    drawVerdict();
    drawReasons();
    drawReasonsVerdict();
    drawEffect();
    drawCountry();
    drawRole();
  }

  function renderAll() {
    drawHeadline();
    drawTables();
    drawCharts();
  }

  function fail(message) {
    document.querySelectorAll('.loading').forEach(function (n) {
      n.className = 'failed';
      n.textContent = message;
    });
  }

  /* --- The gate ---------------------------------------------------------
     The bundle is public ciphertext, so the passphrase must be strong and the
     derivation slow: both are set where the bundle is built. Nothing here can
     rate-limit an attacker, and nothing here pretends to. */

  function b64(s) {
    return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); });
  }

  function unlock(passphrase) {
    return fetch('bundle.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('bundle unavailable (' + r.status + ')');
      return r.json();
    }).then(function (bundle) {
      var raw = new TextEncoder().encode(passphrase);
      return crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey'])
        .then(function (base) {
          return crypto.subtle.deriveKey({
            name: 'PBKDF2', salt: b64(bundle.kdf.salt),
            iterations: bundle.kdf.iterations, hash: bundle.kdf.hash
          }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        })
        .then(function (key) {
          return crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: b64(bundle.cipher.iv) }, key, b64(bundle.ct));
        })
        .then(function (plain) {
          return JSON.parse(new TextDecoder().decode(plain));
        });
    });
  }

  /* Rebuild one table as CSV from the decrypted rows, so Sources still works. */
  function downloadTable(key, filename) {
    var rows = D[key];
    if (!rows || !rows.length) return;
    var cols = Object.keys(rows[0]);
    var esc = function (v) {
      v = v == null ? '' : String(v);
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var text = cols.map(esc).join(',') + '\n'
      + rows.map(function (r) {
          return cols.map(function (c) { return esc(r[c]); }).join(',');
        }).join('\n') + '\n';
    var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function boot(payload) {
    var parts = payload.html.split('<!--SECTIONS-->');
    document.getElementById('standfirst').innerHTML = parts[0];
    document.getElementById('content-wrap').innerHTML = parts.slice(1).join('');

    D = payload.data;
    FILES = payload.files || {};
    var byFile = {};
    Object.keys(FILES).forEach(function (k) { byFile[FILES[k]] = k; });

    var gate = document.getElementById('gate');
    if (gate) gate.remove();
    document.getElementById('content').hidden = false;

    renderAll();

    document.getElementById('sel-country').addEventListener('change', function () {
      state.country = this.value;
      drawReasons();
    });
    document.getElementById('sel-contrast').addEventListener('change', function () {
      var parts = this.value.split('|');
      state.contrast = parts[0];
      state.spec = parts[1];
      drawEffect();
    });
    document.getElementById('sel-coder').addEventListener('change', function () {
      state.coder = this.value;
      drawEffect();
    });
    document.querySelectorAll('button.dl').forEach(function (b) {
      b.addEventListener('click', function () {
        var file = b.getAttribute('data-table');
        if (byFile[file]) downloadTable(byFile[file], file);
      });
    });

    var timer = null;
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(drawCharts, 140);
    });
    if (window.matchMedia) {
      var dark = window.matchMedia('(prefers-color-scheme: dark)');
      if (dark.addEventListener) dark.addEventListener('change', function () { drawCharts(); });
    }
    window.addEventListener('beforeprint', drawCharts);
  }

  var form = document.getElementById('gate-form');
  var input = document.getElementById('pw');
  var button = document.getElementById('gate-go');
  var msg = document.getElementById('gate-msg');
  var KEY = 'q24-pass';

  function say(text, cls) {
    msg.textContent = text;
    msg.className = 'gate-msg' + (cls ? ' ' + cls : '');
  }

  function attempt(passphrase, remembered) {
    button.disabled = true;
    say('Deriving the key\u2026', 'busy');
    return unlock(passphrase).then(function (payload) {
      try { sessionStorage.setItem(KEY, passphrase); } catch (e) { /* private window */ }
      boot(payload);
    }).catch(function (err) {
      button.disabled = false;
      try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      if (err && /bundle unavailable/.test(err.message)) {
        say(err.message, 'bad');
      } else if (remembered) {
        say('', '');
      } else {
        say('That passphrase does not open this page.', 'bad');
        input.select();
      }
    });
  }

  if (!window.crypto || !crypto.subtle) {
    say('This browser cannot decrypt the page. Open it over https in a current browser.', 'bad');
    button.disabled = true;
  } else {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = input.value.trim();
      if (v) attempt(v, false);
    });
    var saved = null;
    try { saved = sessionStorage.getItem(KEY); } catch (e) { /* private window */ }
    if (saved) attempt(saved, true);
  }

})();
