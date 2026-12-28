/* Patrimoine · bilan PDF, modèle « Comptable » (rpCompta) : un état du patrimoine dense, en tableaux seuls, mêmes données que rpBuild.
   Dépend de : rpData (rapport.js), Pdf.pdfDoc (calc/pdf.js), E.parts, E.mkey, envName, shortName, isUnlisted, PEA_CAP.
   Règles : aucune couleur, aucune courbe, aucune phrase. Montants en euros sans symbole, deux décimales (ou arrondis), alignés à
   droite ; dates JJ/MM/AAAA ; tableaux encadrés, en-têtes sur fond gris, sous-totaux et total en gras. Le récapitulatif, l'évolution
   et les échéances sont toujours là ; les autres parties suivent les choix de l'écran (o.sec). Rien ici n'écrit dans S. */
function rpCompta(o, R) {
  R = R || rpData(o);
  const doc = Pdf.pdfDoc(window.PDFF), W = doc.W, Hp = doc.H, X0 = 36, X1 = W - 36, CW = X1 - X0, BOT = Hp - 42;
  const INK = '#101114', G1 = '#575A63', G2 = '#8A8D96', GRID = '#B4B6BD', HEAD = '#E9EAEE', SUBF = '#F4F5F7';
  const FS = 7.1, RH = 11.4, y0 = E.parts(R.t).y;
  /* formats : nombres à la française, espace insécable entre milliers */
  const nb = (v, d) => { const s = Math.abs(v).toFixed(d).split('.'); return (v < 0 && Math.abs(v) >= Math.pow(10, -d) / 2 ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + s[1] : ''); };
  const Mo = c => c == null ? '' : nb((o.round ? Math.round(c / 100) * 100 : c) / 100, o.round ? 0 : 2);
  const SMo = c => c == null ? '' : (Math.round(c) > 0 ? '+' : '') + Mo(c);
  const Pc = (v, d) => v == null || !isFinite(v) ? '' : nb(v, d == null ? 2 : d) + ' %';
  const SPc = (v, d) => v == null || !isFinite(v) ? '' : (v > 0 ? '+' : '') + Pc(v, d);
  const D8 = i => { if (i == null) return ''; const p = E.parts(i); return String(p.d).padStart(2, '0') + '/' + String(p.m + 1).padStart(2, '0') + '/' + p.y; };
  const msDay = ms => ms && ms < Infinity ? E.toDay(new Date(ms).toISOString().slice(0, 10)) : null;
  const arr = D8(R.t);
  let pg = null, y = 0, secN = 0;

  /* pages : en-tête complet sur la première, rappel discret ensuite */
  const newPage = () => {
    pg = doc.page();
    if (doc.pages.length === 1) {
      pg.text(X0, 46, 'ÉTAT DU PATRIMOINE', { f: 'sb', s: 13, ls: .6 }); pg.text(X1, 46, 'Arrêté au ' + arr, { f: 'sb', s: 9, a: 'r' });
      pg.text(X0, 59, doc.fit(o.sub || 'Établi avec Solde à partir des données saisies', 'r', 7.5, CW * .62), { s: 7.5, c: G1 }); pg.text(X1, 59, 'Montants en euros' + (qtCut() ? ' · Bourse non comptée' : ''), { s: 7.5, c: G1, a: 'r' });
      pg.line(X0, 66, X1, 66, { c: INK, lw: 1.1 }); pg.line(X0, 68.2, X1, 68.2, { c: INK, lw: .4 }); y = 74;
    } else { pg.text(X0, 34, 'État du patrimoine au ' + arr, { s: 7, c: G1 }); pg.line(X0, 39, X1, 39, { c: INK, lw: .5 }); y = 46; }
  };
  const need = h => { if (!pg || y + h > BOT) newPage(); };
  /* titre de partie : numéro, capitales, filet */
  const sec = (title, est) => { need(Math.min(est || 60, 140)); y += secN ? 13 : 6; secN++; pg.mark(title, y); pg.text(X0, y + 8, secN + '. ' + title.toUpperCase(), { f: 'sb', s: 8.2, ls: .4 }); y += 11; pg.line(X0, y, X1, y, { c: INK, lw: .7 }); y += 3; };
  const subt = (s, right) => { need(RH * 3); y += 4; pg.text(X0, y + 7.5, s, { f: 'sb', s: 7.2, c: G1 }); if (right) pg.text(X1, y + 7.5, right, { s: 6.8, c: G2, a: 'r' }); y += 10; };

  /* tableau encadré : cols { l, w (poids), a }, lignes = tableaux de cellules, ou { k: 'grp'|'sub'|'tot', c: cellules, t: libellé } */
  function tbl(cols, rows, opt) {
    opt = opt || {}; const tw = cols.reduce((s, c) => s + c.w, 0), ws = cols.map(c => c.w / tw * CW), xs = ws.map((_, i) => X0 + ws.slice(0, i).reduce((s, v) => s + v, 0));
    let top = 0;
    const put = (v, i, f, yy, col) => { const c = cols[i], t = doc.fit(v == null ? '' : String(v), f, FS, ws[i] - 6); pg.text(c.a === 'r' ? xs[i] + ws[i] - 3 : c.a === 'c' ? xs[i] + ws[i] / 2 : xs[i] + 3, yy, t, { f, s: FS, c: col || INK, a: c.a || 'l' }); };
    const head = () => { top = y; if (opt.head === false) return; pg.rect(X0, y, CW, RH, { fill: HEAD }); cols.forEach((c, i) => put(c.l, i, 'sb', y + RH - 3.4, INK)); y += RH; pg.line(X0, y, X1, y, { c: INK, lw: .45 }); };
    /* ferme le cadre de la page : traits verticaux et bord */
    const close = () => { cols.forEach((_, i) => { if (i) pg.line(xs[i], top, xs[i], y, { c: GRID, lw: .3 }); }); pg.rect(X0, top, CW, y - top, { stroke: INK, lw: .6 }); };
    need(RH * (Math.min(rows.length, 3) + 1) + 2); head();
    rows.forEach(r => {
      const k = Array.isArray(r) ? '' : r.k, cells = Array.isArray(r) ? r : r.c || [];
      if (y + RH > BOT) { close(); newPage(); head(); }
      if (k === 'sub' || k === 'grp') pg.rect(X0, y, CW, RH, { fill: SUBF });
      if (k === 'tot') pg.line(X0, y, X1, y, { c: INK, lw: .7 });
      if (k === 'grp') pg.text(X0 + 3, y + RH - 3.4, doc.fit(r.t, 'sb', FS, CW - 6), { f: 'sb', s: FS, c: G1 });
      else cells.forEach((v, i) => { const o2 = v != null && typeof v === 'object' ? v : { t: v }; put(o2.t, i, k === 'sub' || k === 'tot' || o2.b ? 'sb' : 'r', y + RH - 3.4, o2.c); });
      y += RH; if (k !== 'tot') pg.line(X0, y, X1, y, { c: GRID, lw: .3 });
    });
    close(); y += 2;
  }
  /* indicateurs : paires libellé / valeur, n paires par ligne, sans en-tête */
  const kv = (items, n) => {
    n = n || 2; const L = items.filter(Boolean); if (!L.length) return; const rows = [];
    for (let k = 0; k < L.length; k += n) { const r = []; for (let j = 0; j < n; j++) { const it = L[k + j]; r.push(it ? it[0] : '', it ? it[1] : ''); } rows.push(r); }
    const cols = []; for (let j = 0; j < n; j++) cols.push({ l: '', w: n > 2 ? 2.4 : 3.4 }, { l: '', w: n > 2 ? 1.5 : 1.6, a: 'r' });
    tbl(cols, rows.map(r => r.map((v, i) => i % 2 ? { t: v, b: true } : { t: v, c: G1 })), { head: false });
  };

  /* données communes */
  const BL = { cpt: 'Comptes courants', liv: 'Épargne réglementée', inv: 'Valeurs mobilières', col: 'Objets de collection' };
  const k30 = R.Z.days.findIndex(d => d >= R.t - 30), ok30 = R.at30 != null && k30 >= 0;
  const vHead = R.kb == null ? null : R.kb === 0 ? { '6mo': 'Var. 6 mois', '1y': 'Var. 1 an', '5y': 'Var. depuis ' + D8(R.Z.days[0]) }[o.range] : 'Var. depuis ' + D8(R.Z.days[R.kb]);
  const livT = R.liv.reduce((s, x) => s + x.v, 0), wr = livT ? R.liv.reduce((s, x) => s + x.v * (x.r || 0), 0) / livT : 0;
  const IV = R.inv, hasInv = IV.accts.length || IV.lines.length, qd = msDay(IV.quoteT);

  /* ===== 1. récapitulatif ===== */
  newPage();
  sec('Récapitulatif', 160);
  const by = k => R.blocks.find(b => b.k === k), base = R.kb != null ? R.TV[R.kb] : null;
  const rowOf = (l, v, b30, ch, bs) => [l, Mo(v), R.total ? Pc(v / R.total * 100, 1) : ''].concat(ok30 ? [SMo(v - b30)] : [], vHead ? [SMo(ch), bs > 0 ? SPc(ch / bs * 100, 1) : ''] : []);
  const grp = (t, keys) => { const B = keys.map(by).filter(Boolean); if (!B.length) return []; const v = B.reduce((s, b) => s + b.v, 0), v30 = ok30 ? B.reduce((s, b) => s + b.V[k30], 0) : 0, ch = vHead ? B.reduce((s, b) => s + b.ch, 0) : 0, bs = vHead ? B.reduce((s, b) => s + b.V[R.kb], 0) : 0;
    return [{ k: 'grp', t }].concat(B.map(b => rowOf('   ' + BL[b.k], b.v, ok30 ? b.V[k30] : 0, b.ch, vHead ? b.V[R.kb] : 0)), B.length > 1 ? [{ k: 'sub', c: rowOf('Sous-total', v, v30, ch, bs) }] : []); };
  const colInv = R.D.colCat === 'invest';
  const RW = [].concat(grp('Actifs disponibles', ['cpt', 'liv']), grp('Actifs investis', colInv ? ['inv', 'col'] : ['inv']), colInv ? [] : grp('Autres actifs', ['col']));
  RW.push({ k: 'tot', c: rowOf(R.bd ? 'TOTAL DU PATRIMOINE FINANCIER' : 'TOTAL DU PATRIMOINE', R.total, R.at30 || 0, base != null ? R.total - base : 0, base || 0) });
  tbl([{ l: 'Poste', w: 3.6 }, { l: 'Montant', w: 1.7, a: 'r' }, { l: '% du total', w: 1.1, a: 'r' }].concat(ok30 ? [{ l: 'Var. 30 jours', w: 1.6, a: 'r' }] : [], vHead ? [{ l: vHead, w: 1.9, a: 'r' }, { l: 'Var. %', w: 1.1, a: 'r' }] : []), RW);
  if (R.bd) { subt('Biens et dettes'); kv([['Biens', Mo(R.bd.have)], ['Dettes', Mo(-R.bd.owe)], ['Biens moins dettes', Mo(R.bd.net)], ['PATRIMOINE NET', Mo(R.total + R.bd.net)]], 2); }
  /* indicateurs */
  const disp = R.blocks.filter(b => b.k === 'cpt' || b.k === 'liv').reduce((s, b) => s + b.v, 0), pm = R.plans.reduce((s, p) => s + p.month, 0);
  const IR = [hasInv && IV.g != null ? ['Plus-values latentes, Bourse', SMo(IV.g)] : null, R.col && R.col.G ? ['Plus-values latentes, collection', SMo(R.col.G.g)] : null,
    R.liv.length ? ['Intérêts estimés ' + y0, Mo(R.it)] : null, R.liv.length ? ['dont acquis', Mo(R.itAcq)] : null,
    R.liv.length ? ['Taux moyen pondéré, livrets', Pc(wr)] : null, IV.tri != null ? ['Rendement annuel (TRI), Bourse', SPc(IV.tri * 100)] : null,
    pm ? ['Versements programmés, par mois', Mo(pm)] : null, R.total && R.blocks.length > 1 ? ['Part disponible', Pc(disp / R.total * 100, 1)] : null].filter(Boolean);
  if (IR.length) { subt('Indicateurs'); kv(IR, 2); }

  /* ===== comptes courants ===== */
  if (o.sec.cpt && R.cpt.banks.length) {
    sec('Comptes courants' + (R.D.p.noCpt ? ' (hors total)' : ''), RH * (R.cpt.banks.length + 6));
    tbl([{ l: 'Établissement', w: 4 }, { l: 'Nature', w: 3 }, { l: 'Solde au ' + D8(S.anchor), w: 2, a: 'r' }, { l: '% des comptes', w: 1.4, a: 'r' }],
      R.cpt.banks.map(x => [x.b.name, x.b.kind === 'wallet' ? 'Carte prépayée' + (x.b.out ? ', hors budget' : '') : 'Compte courant', Mo(x.v), x.b.out || !R.cpt.v ? '' : Pc(x.v / R.cpt.v * 100, 1)]).concat([{ k: 'tot', c: ['Total', '', Mo(R.cpt.v), R.cpt.v ? Pc(100, 1) : ''] }]));
    const st = R.cpt.st;
    if (st && st.n > 1) { const f = R.cpt.first != null && R.cpt.first > R.t - 90 ? R.cpt.first : R.t - 90; subt('Statistiques du ' + D8(f) + ' au ' + arr, 'solde total, jour par jour');
      kv([['Moyenne', Mo(Math.round(st.mean))], ['Écart type', st.n > 10 ? Mo(Math.round(st.sd)) : ''], ['Minimum', Mo(st.min)], ['Maximum', Mo(st.max)]], 2); }
  }

  /* ===== épargne réglementée ===== */
  if (o.sec.liv && R.liv.length) {
    sec('Épargne réglementée', RH * (R.liv.length + 4));
    tbl([{ l: 'Produit', w: 2.6 }, { l: 'Établissement', w: 1.9 }, { l: 'Taux', w: 1, a: 'r' }, { l: 'Solde', w: 1.7, a: 'r' }, { l: 'Plafond', w: 1.6, a: 'r' }, { l: 'Utilisé', w: 1.1, a: 'r' }, { l: 'Int. acquis', w: 1.5, a: 'r' }, { l: 'Int. estimés ' + y0, w: 1.8, a: 'r' }],
      R.liv.map(x => [x.label, x.a.bank || x.ty.label || '', x.a.type === 'av' ? 'fonds €' : Pc(x.r || 0), Mo(x.v), x.ty.cap ? Mo(x.ty.cap) : '', x.ty.cap ? Pc(x.v / x.ty.cap * 100, 1) : '', Mo(x.it.acquired || 0), Mo(x.it.total)])
        .concat([{ k: 'tot', c: ['Total', '', Pc(wr), Mo(livT), '', '', Mo(R.itAcq), Mo(R.it)] }]));
  }

  /* ===== valeurs mobilières ===== */
  if (o.sec.inv && hasInv) {
    sec('Valeurs mobilières', RH * (IV.accts.length + 5));
    if (IV.accts.length) {
      subt('Comptes', qd ? 'cours au ' + D8(qd) : '');
      tbl([{ l: 'Compte', w: 1.5 }, { l: 'Établissement', w: 1.8 }, { l: 'Ouverture', w: 1.3, a: 'c' }, { l: 'Éch. fiscale', w: 1.3, a: 'c' }, { l: 'Versé net', w: 1.6, a: 'r' }, { l: 'Plafond', w: 1.6, a: 'r' }, { l: 'Valeur', w: 1.7, a: 'r' }, { l: '+/− latente', w: 1.6, a: 'r' }, { l: 'Perf.', w: 1.1, a: 'r' }],
        IV.accts.map(x => [envName(x.a.env), x.a.bank || '', D8(x.a.open), x.clock ? (x.clock.done ? 'acquise' : D8(x.clock.at)) : x.a.env === 'PER' && x.a.retire ? 'retraite' : '', Mo(x.capDep != null ? x.capDep : x.dep), x.a.env === 'PEA' ? Mo(PEA_CAP) : '', Mo(x.v), x.g != null ? SMo(x.g) : '', x.g != null && x.v - x.g > 0 ? SPc(x.g / (x.v - x.g) * 100, 1) : ''])
          .concat([{ k: 'tot', c: ['Total', '', '', '', '', '', Mo(IV.v), IV.g != null ? SMo(IV.g) : '', IV.g != null && IV.v - IV.g > 0 ? SPc(IV.g / (IV.v - IV.g) * 100, 1) : ''] }]));
    }
    if (o.sec.lines && IV.lines.length) {
      /* liquidités des comptes : la valeur des positions boucle avec celle des comptes */
      const cash = IV.accts.reduce((s, x) => s + (x.cash || 0), 0), tl = IV.lines.reduce((s, l) => s + l.ve, 0), tv = tl + cash, tg = IV.lines.reduce((s, l) => s + (l.ge || 0), 0);
      subt('Positions');
      tbl([{ l: 'Libellé', w: 2.3 }, { l: 'Code', w: 1.1 }, { l: 'Compte', w: 1.1 }, { l: 'Quantité', w: 1, a: 'r' }, { l: 'PRU', w: 1.1, a: 'r' }, { l: 'Cours', w: 1.1, a: 'r' }, { l: 'Dev.', w: .7, a: 'c' }, { l: 'Date cours', w: 1.3, a: 'c' }, { l: 'Valeur', w: 1.5, a: 'r' }, { l: '+/− latente', w: 1.5, a: 'r' }, { l: 'Perf.', w: 1.2, a: 'r' }, { l: 'Poids', w: 1.1, a: 'r' }],
        IV.lines.map(l => { const cu = l.q.cur || 'EUR'; return [shortName(l.h), isUnlisted(l.h) ? 'non coté' : l.h.sym, l.acc ? envName(l.acc.env) : '', nb(l.qty, l.qty % 1 ? 3 : 0), l.h.pru ? nb(l.h.pru, 2) : '', l.q.price != null ? nb(l.q.price, 2) : '', l.h.pruCur === 'EUR' ? 'EUR' : cu, D8(msDay(l.q.t)), Mo(l.ve), l.ge != null ? SMo(l.ge) : '', SPc(l.gp, 1), tv ? Pc(l.ve / tv * 100, 1) : '']; })
          .concat(cash ? [['Liquidités', '', '', '', '', '', 'EUR', '', Mo(cash), '', '', tv ? Pc(cash / tv * 100, 1) : '']] : [], [{ k: 'tot', c: ['Total', '', '', '', '', '', '', '', Mo(tv), SMo(tg), tl - tg > 0 ? SPc(tg / (tl - tg) * 100, 1) : '', Pc(100, 1)] }]));
    }
    const K = o.sec.risk ? IV.risk : null, per = K && K.per === 'semaine' ? 'semaine' : 'séance';
    const IND = [IV.tri != null ? ['Rendement annuel (TRI)', SPc(IV.tri * 100)] : null, IV.fees && IV.fees.tot ? ['Frais annuels estimés', Mo(Math.round(IV.fees.tot * 100)) + ' · ' + Pc(IV.fees.pct)] : null];
    if (K) IND.push(['Rendement 1 an, hors versements', SPc(K.twr)], ['Volatilité annualisée', Pc(K.vol, 1)], ['Pire baisse', SPc(K.dd * 100)], ['Date du creux', D8(K.ddT)], ['Meilleure ' + per, SPc(K.best.r * 100) + ' · ' + D8(K.best.t)], ['Pire ' + per, SPc(K.worst.r * 100) + ' · ' + D8(K.worst.t)]);
    else if (o.sec.risk) IND.push(['Performance et risque, 1 an', BR && rpBusy(o) ? 'cours en lecture' : 'non disponible']);
    if (IND.some(Boolean)) { subt('Indicateurs'); kv(IND, 2); }
  }

  /* ===== collection ===== */
  if (o.sec.col && R.col) {
    const G = R.col.G; sec('Objets de collection', RH * 4);
    tbl([{ l: 'Désignation', w: 2.6 }, { l: 'Source', w: 1.5 }, { l: 'Relevé du', w: 1.3, a: 'c' }, { l: 'Prix d\'achat', w: 1.6, a: 'r' }, { l: 'Valeur estimée', w: 1.7, a: 'r' }, { l: '+/− latente', w: 1.6, a: 'r' }, { l: 'Perf.', w: 1.1, a: 'r' }],
      [['Collection', R.col.src === 'ZebraDex' ? 'ZebraDex' : 'Saisie', D8(msDay(R.col.t)), G ? Mo(G.cost) : '', Mo(R.col.v), G ? SMo(G.g) : '', G ? SPc(G.p, 1) : '']]);
  }

  /* ===== mouvements ===== */
  if (o.sec.bd && R.bd) {
    const B = R.bd; sec('Biens et dettes', RH * (B.goods.length + B.all.length + 7));
    if (B.goods.length) tbl([{ l: 'Bien', w: 3.4 }, { l: 'Valeur du', w: 1.6, a: 'c' }, { l: 'Valeur', w: 1.7, a: 'r' }, { l: 'Reste dû', w: 1.7, a: 'r' }, { l: 'Net', w: 1.7, a: 'r' }], B.goods.map(x => [bdName(x.g), D8(x.val.base.i), Mo(x.v), Mo(-x.due), Mo(x.net)]).concat([{ k: 'tot', c: ['Total', '', Mo(B.have), Mo(-B.goods.reduce((s, x) => s + x.due, 0)), Mo(B.goods.reduce((s, x) => s + x.net, 0))] }]));
    if (B.all.length) { subt('Dettes'); tbl([{ l: 'Dette', w: 3 }, { l: 'Taux', w: 1.2, a: 'r' }, { l: 'Emprunté', w: 1.6, a: 'r' }, { l: 'Mensualité', w: 1.5, a: 'r' }, { l: 'Dernière', w: 1.3, a: 'c' }, { l: 'Reste dû', w: 1.6, a: 'r' }], B.all.map(({ l, x }) => [bdLName(l), l.lines ? l.lines.map(z => num(z.r)).join(' / ') + ' %' : '', Mo(x.amt), x.next ? Mo(x.next.pay) : '', x.free || !x.end ? '' : D8(x.end), Mo(x.due)]).concat([{ k: 'tot', c: ['Total', '', '', '', '', Mo(B.owe)] }])); }
  }
  if (o.sec.flows && (R.liv.length || hasInv)) {
    sec('Mouvements', RH * (R.liv.length + 5));
    const fr = (a, b) => [a ? Mo(a) : '', b ? Mo(b) : ''];
    const RWm = R.liv.map(x => [x.label].concat(fr(x.f30.in, x.f30.out), fr(x.fY.in, x.fY.out), fr(x.f12.in, x.f12.out), [x.f12.n ? SMo(x.f12.net) : '']));
    if (hasInv) RWm.push(['Valeurs mobilières, achats / ventes'].concat(fr(IV.bs.m.buy, IV.bs.m.sell), fr(IV.bs.y.buy, IV.bs.y.sell), fr(IV.bs.a.buy, IV.bs.a.sell), [SMo(IV.bs.a.buy - IV.bs.a.sell)]));
    const sm = (f, g) => R.liv.reduce((s, x) => s + f(x), 0) + (hasInv ? g(IV.bs) : 0);
    RWm.push({ k: 'tot', c: ['Total'].concat(fr(sm(x => x.f30.in, b => b.m.buy), sm(x => x.f30.out, b => b.m.sell)), fr(sm(x => x.fY.in, b => b.y.buy), sm(x => x.fY.out, b => b.y.sell)), fr(sm(x => x.f12.in, b => b.a.buy), sm(x => x.f12.out, b => b.a.sell)), [SMo(sm(x => x.f12.net, b => b.a.buy - b.a.sell))]) });
    tbl([{ l: 'Poste', w: 3 }, { l: 'Entrées 30 j', w: 1.4, a: 'r' }, { l: 'Sorties 30 j', w: 1.4, a: 'r' }, { l: 'Entrées ' + y0, w: 1.5, a: 'r' }, { l: 'Sorties ' + y0, w: 1.5, a: 'r' }, { l: 'Entrées 12 m', w: 1.4, a: 'r' }, { l: 'Sorties 12 m', w: 1.4, a: 'r' }, { l: 'Net 12 m', w: 1.4, a: 'r' }], RWm);
  }

  /* ===== évolution : dernier relevé de chaque mois (de chaque trimestre au-delà de deux ans) ===== */
  const ks = []; for (let k = R.kz; k < R.Z.days.length; k++) { const mk = E.mkey(R.Z.days[k]), nx = R.Z.days[k + 1]; if (nx == null || E.mkey(nx) !== mk) ks.push(k); }
  const KS = ks.length > 24 ? ks.filter((k, j) => j === ks.length - 1 || E.parts(R.Z.days[k]).m % 3 === 2) : ks;
  if (KS.length > 1) {
    sec('Évolution', RH * Math.min(KS.length + 2, 14));
    subt(ks.length > 24 ? 'Fin de trimestre' : 'Fin de mois', 'dernier relevé de la période · variation du total, apports compris');
    const bw = Math.max(1.3, 6.4 / R.blocks.length);
    tbl([{ l: 'Période', w: 1.3 }, { l: 'Relevé du', w: 1.3, a: 'c' }].concat(R.blocks.map(b => ({ l: { cpt: 'Comptes', liv: 'Épargne', inv: 'Bourse', col: 'Collection' }[b.k], w: bw, a: 'r' })), [{ l: 'Total', w: 1.6, a: 'r' }, { l: 'Variation', w: 1.5, a: 'r' }, { l: 'Var. %', w: 1, a: 'r' }]),
      KS.map((k, j) => { const p = E.parts(R.Z.days[k]), prev = j ? R.TV[KS[j - 1]] : null, v = R.TV[k];
        return [MOIS_C[p.m] + ' ' + p.y, D8(R.Z.days[k])].concat(R.blocks.map(b => Mo(b.V[k])), [{ t: Mo(v), b: true }, prev != null ? SMo(v - prev) : '', prev ? SPc((v / prev - 1) * 100, 1) : '']); }));
  }

  /* ===== échéances ===== */
  const EC = [];
  IV.accts.filter(x => x.clock && !x.clock.done).forEach(x => EC.push([x.clock.at, envName(x.a.env) + (x.a.bank ? ', ' + x.a.bank : ''), 'Antériorité fiscale de ' + x.clock.years + ' ans', '']));
  R.liv.filter(x => x.clock && !x.clock.done).forEach(x => EC.push([x.clock.at, x.label, 'Antériorité fiscale de 8 ans', '']));
  if (R.it > 0) EC.push([E.monthDay(y0, 11, 31), 'Livrets', 'Versement des intérêts, estimé', Mo(R.it)]);
  R.plans.forEach(p => EC.push([p.next, p.label, 'Versement programmé, ' + (p.every > 1 ? 'tous les ' + p.every + ' mois' : 'mensuel'), Mo(p.a)]));
  EC.sort((a, b) => (a[0] == null ? 1e9 : a[0]) - (b[0] == null ? 1e9 : b[0]));
  R.liv.filter(x => x.ty.cap && x.v >= x.ty.cap).forEach(x => EC.push([null, x.label, 'Plafond atteint', Mo(x.ty.cap)]));
  if (EC.length) { sec('Échéances', RH * (EC.length + 3)); tbl([{ l: 'Date', w: 1.3, a: 'c' }, { l: 'Objet', w: 4.2 }, { l: 'Nature', w: 3.6 }, { l: 'Montant', w: 1.6, a: 'r' }], EC.map(e => [D8(e[0]), e[1], e[2], e[3]])); }

  /* ===== notes ===== */
  if (o.sec.notes) {
    const NT = [`Soldes déclaratifs saisis dans Solde ; dernière saisie le ${D8(S.anchor)} ; aucune connexion bancaire.`];
    if (R.liv.length) NT.push('Livrets : intérêts estimés par quinzaines, aux taux en vigueur ; montants bruts.');
    if (hasInv) NT.push(`Valeurs mobilières : quantités d'après les ordres saisis ; cours Yahoo Finance${qd ? ' au ' + D8(qd) : ''} ; change BCE ; PRU frais d'achat inclus.`, 'TRI : taux annuel équivalent, dates des versements comprises. Rendement hors versements : pondéré par le temps.');
    if (R.col) NT.push(`Collection : valeur de marché estimée (${R.col.src === 'ZebraDex' ? 'ZebraDex' : 'saisie'}${R.col.t ? ', relevé du ' + D8(msDay(R.col.t)) : ''}).`);
    if (vHead) NT.push('Variations : depuis le premier jour où tous les postes ont une valeur.');
    NT.push('Montants bruts, avant impôts et prélèvements sociaux. Document sans valeur de relevé officiel.');
    sec('Notes', NT.length * 10 + 20); y += 2;
    NT.forEach((s, k) => { const L = doc.wrap(s, 'r', 6.8, CW - 16); need(L.length * 9 + 1); pg.text(X0, y + 7, (k + 1) + '.', { s: 6.8, c: G1 }); L.forEach((l, j) => pg.text(X0 + 14, y + 7 + j * 9, l, { s: 6.8, c: G1 })); y += L.length * 9 + 1; });
  }

  /* pieds de page */
  doc.pages.forEach((P, k) => { P.line(X0, Hp - 30, X1, Hp - 30, { c: GRID, lw: .4 }); P.text(X0, Hp - 21, 'Établi avec Solde le ' + arr + ' · données déclaratives · montants indicatifs', { s: 6.4, c: G2 }); P.text(X1, Hp - 21, 'Page ' + (k + 1) + ' / ' + doc.pages.length, { s: 6.4, c: G1, a: 'r' }); });
  return doc;
}
