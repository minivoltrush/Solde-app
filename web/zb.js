/* Lecture de la page « Aperçu de ma collection » de ZebraDex, exécutée dans la page par l'app Android.
   Ne lit que le texte affiché ; renvoie une chaîne JSON. Repli : tous les montants en € avec le texte qui les précède. */
(function () {
  try {
    var q = function (s, r) { return (r || document).querySelector(s); }, all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
    var tx = function (e) { return e ? e.textContent.replace(/[\s  ]+/g, ' ').trim() : ''; };
    var t = document.body ? document.body.innerText : '';
    var re = /(\d{1,3}(?:[\s  .]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s?€|€\s?(\d{1,3}(?:[\s  ,]\d{3})*(?:[.,]\d{1,2})?)/g, m, amounts = [];
    while ((m = re.exec(t)) && amounts.length < 40) { var c = t.slice(Math.max(0, m.index - 80), m.index).replace(/\s+/g, ' ').trim(); amounts.push({ raw: m[1] || m[2], ctx: c.slice(-80) }); }
    var tiles = all('.collection-cards-tile').map(function (a) { return { label: tx(q('.collection-cards-tile-label', a)), value: tx(q('.collection-cards-tile-value', a)), meta: (q('.collection-cards-tile-meta', a) ? (q('.collection-cards-tile-meta', a).innerText || q('.collection-cards-tile-meta', a).textContent) : '').split('\n').map(function (x) { return x.replace(/[\s\u00a0\u202f]+/g, ' ').trim(); }).filter(Boolean).join(' | '), href: a.getAttribute('href') || '' }; });
    var series = all('.zbd-overview-series-row').map(function (a) {
      var blk = a.closest ? a.closest('.zbd-overview-series-block') : null;
      return { name: a.getAttribute('data-series-name') || tx(q('.zbd-overview-series-row__title', a)), code: a.getAttribute('data-series-code') || tx(q('.zbd-overview-series-row__code', a)), lang: a.getAttribute('data-series-lang') || '', block: blk ? tx(q('.overview-block-heading span', blk)) : '',
        prog: all('.zbd-overview-series-progress-item', a).map(function (p) { return { label: tx(q('.zbd-overview-series-progress-item__label', p)), txt: tx(q('.series-card-progress', p)), hint: tx(q('.zbd-overview-series-progress-item__hint', p)) }; }) };
    });
    var items = all('.cards-sortable-container [data-item-id][data-price]').map(function (el) {
      var h = function (x) { return q(x, el); }, num = function (e) { return e ? Number(e.getAttribute('data-value')) : null; };
      return { id: el.getAttribute('data-item-id') || '', type: el.getAttribute('data-type') || 'card', name: tx(h('.item-name')) || (h('img') ? h('img').getAttribute('alt') : ''), code: el.getAttribute('data-code') || tx(h('.item-code-badge')),
        rarity: el.getAttribute('data-rarity') || '', lang: el.getAttribute('data-lang') || '', series: tx(h('.zbd-card-seriesname')), price: Number(el.getAttribute('data-price') || 0), evo: num(h('.item-evolution')),
        period: tx(h('.zbd-variation-period')), qty: num(h('.item-quantity')) || 1, graded: el.getAttribute('data-graded-label') || '', version: el.getAttribute('data-version-label') || '' };
    });
    var st = null;
    if (q('#statsValueChartCurrentValue')) {
      st = { value: tx(q('#statsValueChartCurrentValue')), delta: tx(q('#statsValueChartDeltaValue')), perf: all('#statsValueChartPerfStrip .zbd-finance-perf-item').map(function (e) { return { days: e.getAttribute('data-days'), locked: e.getAttribute('data-locked') === '1', val: tx(q('.zbd-finance-perf-value', e)) }; }), chart: null };
      try {
        var cv = document.getElementById('statsValueChartCanvas'), C = window.Chart, ch = C && C.getChart ? C.getChart(cv) : null;
        if (!ch && C && C.instances) { for (var k in C.instances) { if (C.instances[k] && C.instances[k].canvas === cv) ch = C.instances[k]; } }
        if (ch && ch.data) st.chart = { labels: (ch.data.labels || []).map(function (l) { return String(l); }), sets: (ch.data.datasets || []).map(function (d) { return { label: String(d.label || ''), data: (d.data || []).map(function (p) { return p && typeof p === 'object' ? (p.y != null ? p.y : null) : p; }), xs: (d.data || []).map(function (p) { return p && typeof p === 'object' && p.x != null ? String(p.x) : null; }) }; }) };
      } catch (e) { st.chartError = String(e); }
    }
    return JSON.stringify({ v: 2, stats: st, kind: st ? 'stats' : items.length || /collection_(cards|sealed)/.test(location.href) ? 'items' : 'overview', items: items, url: location.href, title: document.title, total: tx(q('#collection-overview-total-value')), meta: tx(q('#collection-overview-total-meta')), tiles: tiles, series: series, amounts: amounts,
      cards: ((t.match(/(\d[\d\s  ]*)\s*cartes?/i) || [])[1] || '').replace(/\D/g, ''), login: !q('#collection-overview-app') && /se connecter|connexion|mot de passe/i.test(t) });
  } catch (e) { return JSON.stringify({ error: String(e) }); }
})()
