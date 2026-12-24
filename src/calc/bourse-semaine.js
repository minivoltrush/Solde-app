/* Solde : « Votre semaine en Bourse », le récap du vendredi. Pur, testé sous Node (test/bourse-semaine.js).
   À partir des clôtures gardées sur le téléphone (bourse/clotures.js : { sym: { d: [jours], c: [clôtures], cur } }, change compris :
   « USDEUR=X »…, indices : « ^FCHI »…) et des ordres de chaque ligne cotée : le gain de chaque séance, la semaine (rendement pondéré
   par le temps : un achat n'est pas un gain), ses jours, ses lignes, le marché, l'effet du change, les 52 dernières semaines, les gestes.
   Règle du gain d'une séance, la même dans WrapReceiver (Java) pour la notification : quantité détenue la veille × (clôture × change du
   jour − clôture × change de la veille) ; un ordre du jour compte en plus l'écart entre la clôture et son prix, frais déduits.
   Le chiffre marquant proposé par Claude n'est qu'un calcul : wrapCalc le refait sur les faits de la semaine (wrapFacts), jamais d'eval.
   Dépend de E (weekMon, parts, monthDay, envClock, progPlans, dailyAvg). Montants en euros (les cours), jours depuis 1970. */
(function (root) {
'use strict';
function makeWeek(E) {
const WEEKS = 52;
/* paire de change d'une devise de cotation vers l'euro : [symbole Yahoo, facteur] (pence anglais : livre ÷ 100) ; null pour l'euro */
const fxPair = cur => !cur || cur === 'EUR' ? null : cur === 'GBp' || cur === 'GBX' ? ['GBPEUR=X', 0.01] : [cur + 'EUR=X', 1];
/* semaine du récap : celle en cours le vendredi après la clôture de Paris (after) et le week-end, sinon la précédente (son lundi) */
const wrapMon = (t, after) => { const w = (t + 3) % 7; return E.weekMon(t) - (w > 4 || (w === 4 && after) ? 0 : 7); };
/* lecteur d'une série appelé à des jours croissants : la dernière clôture connue à ce jour (null avant la première) */
function reader(s) { let k = -1; return day => { while (k + 1 < s.d.length && s.d[k + 1] <= day) k++; return k >= 0 ? s.c[k] : null; }; }
/* dernière clôture à un jour : [jour, clôture] ou null */
const at = (s, day) => { let r = null; if (s && s.d) for (let k = 0; k < s.d.length && s.d[k] <= day; k++) r = [s.d[k], s.c[k]]; return r; };
const median = a => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : null; };
/* Le récap d'une semaine. o : { mon (lundi voulu, sinon wrapMon), after (vendredi après 17 h 35), fx (devise → taux actuel, à défaut
   de série de change), idx ([[symbole, nom]] des indices comparés) }. null si la semaine n'a pas commencé ; { empty } sans ligne détenue. */
function bourseWeek(S, t, CL, o) {
  o = o || {}; CL = CL || {};
  const mon = o.mon != null ? o.mon : wrapMon(t, !!o.after), end = Math.min(mon + 6, t), from = mon - (WEEKS - 1) * 7, fxNow = o.fx || (() => null);
  if (end < mon) return null;
  const I = S.invest || {}, L = [], open = new Set();
  (I.holdings || []).forEach((h, n) => {
    if (h.unlisted || h.avId || !h.sym) return; const s = CL[h.sym]; if (!s || !s.d || !s.d.length) return;
    const p = fxPair(s.cur), fs = p && CL[p[0]] && CL[p[0]].d && CL[p[0]].d.length ? CL[p[0]] : null, now = p ? fxNow(s.cur) : 1;
    if (p && !fs && now == null) return; /* ni série de change ni taux : ligne écartée */
    const fb = now != null ? now : fs.c[0] * p[1], rf = fs ? reader(fs) : null;
    s.d.forEach(d => { if (d >= from && d <= end) open.add(d); });
    L.push({ h, n, sym: h.sym, cur: s.cur, P: reader(s), F: day => { const v = rf ? rf(day) : null; return v != null ? v * p[1] : fb; }, fxSer: !p || !!fs, ords: (h.orders || []).slice().sort((a, b) => a.i - b.i), oi: 0, q: 0, p: null, f: null, gw: 0, ps: null });
  });
  /* quantités et cours la veille du premier jour (sans ordres : la quantité saisie) */
  L.forEach(x => {
    if (!x.ords.length) x.q = x.h.qty || 0;
    while (x.oi < x.ords.length && x.ords[x.oi].i < from) { const od = x.ords[x.oi++]; x.q = Math.round((od.side === 'buy' ? x.q + od.qty : x.q - Math.min(od.qty, x.q)) * 1e6) / 1e6; }
    x.p = x.P(from - 1); x.f = x.p != null ? x.F(from - 1) : null;
  });
  /* séance par séance : gain, base (valeur de la veille + achats du jour), rendement, effet du change */
  const D = []; let idx = 1, hi = 1;
  for (let d = from; d <= end; d++) {
    let g = 0, base = 0, fxE = 0, fxOk = true; const wk = d >= mon;
    if (d === mon) L.forEach(x => { x.ps = x.p; });
    for (const x of L) {
      const P1 = x.P(d), F1 = x.F(d); let gl = 0;
      if (x.q > 0 && x.p != null && P1 != null) {
        gl += x.q * (P1 * F1 - x.p * x.f); base += x.q * x.p * x.f;
        if (x.cur && x.cur !== 'EUR') { if (x.fxSer) fxE += x.q * P1 * (F1 - x.f); else fxOk = false; }
      }
      while (x.oi < x.ords.length && x.ords[x.oi].i <= d) {
        const od = x.ords[x.oi++], k = x.h.pruCur === 'EUR' ? 1 : od.fx != null ? od.fx : F1, fee = (od.fees || 0) * k, px = P1 != null ? P1 * F1 : od.price * k;
        if (od.side === 'buy') { gl += od.qty * (px - od.price * k) - fee; base += od.qty * od.price * k + fee; x.q += od.qty; }
        else { const qq = Math.min(od.qty, x.q); gl += qq * (od.price * k - px) - fee; x.q -= qq; }
        x.q = Math.round(x.q * 1e6) / 1e6;
      }
      if (P1 != null) { x.p = P1; x.f = F1; }
      if (wk) x.gw += gl;
      g += gl;
    }
    const r = base > 0 ? g / base : 0; idx *= 1 + r; hi = Math.max(hi, idx);
    D.push({ d, g, r, base, fxE, fxOk, open: open.has(d), idx });
  }
  /* les 52 semaines, de la plus ancienne à celle du récap */
  const W = [];
  for (let m = from; m <= mon; m += 7) {
    const ds = D.filter(x => x.d >= m && x.d <= m + 6), has = ds.some(x => x.base > 0);
    W.push({ mon: m, has, pct: has ? (ds.reduce((a, x) => a * (1 + x.r), 1) - 1) * 100 : null, eur: ds.reduce((a, x) => a + x.g, 0) });
  }
  const cur = W[W.length - 1]; if (!cur.has) return { mon, end, empty: true, weeks: W };
  /* les cinq jours (le week-end compte avec le vendredi), cumul depuis le vendredi précédent */
  const wd = D.filter(x => x.d >= mon), days = [0, 1, 2, 3, 4].map(k => ({ d: mon + k, g: 0, r: 0, open: false, future: mon + k > end, cum: null }));
  wd.forEach(x => { const y = days[Math.min(4, x.d - mon)]; y.g += x.g; y.r = (1 + y.r) * (1 + x.r) - 1; y.open = y.open || x.open; });
  let c = 1; days.forEach(y => { if (!y.future) { c *= 1 + y.r; y.cum = (c - 1) * 100; } y.pct = y.r * 100; });
  const od = days.filter(y => y.open && !y.future), best = od.length > 1 ? od.reduce((a, b) => b.g > a.g ? b : a) : null, worst = od.length > 1 ? od.reduce((a, b) => b.g < a.g ? b : a) : null;
  /* lignes (un même titre dans deux comptes : une ligne), de la plus forte contribution à la plus faible */
  const G = {};
  L.forEach(x => { const v = x.q * (x.p || 0) * (x.f || 0); if (!x.gw && !v) return; const y = G[x.sym] = G[x.sym] || { sym: x.sym, n: x.n, name: x.h.name || x.sym, cur: x.cur, eur: 0, val: 0, pct: x.ps && x.p ? (x.p / x.ps - 1) * 100 : null }; y.eur += x.gw; y.val += v; });
  const lines = Object.values(G).sort((a, b) => b.eur - a.eur), value = lines.reduce((a, y) => a + y.val, 0);
  lines.forEach(y => { y.w = value ? y.val / value * 100 : 0; });
  /* le marché : variation de chaque indice sur la semaine (une série arrêtée avant le lundi ne compte pas) */
  const idxs = (o.idx || []).map(([sym, label]) => { const s = CL[sym], a = at(s, mon - 1), b = at(s, end); return { sym, label, pct: a && b && b[0] >= mon && a[1] ? (b[1] / a[1] - 1) * 100 : null }; }).filter(x => x.pct != null);
  const fxHeld = L.some(x => x.cur && x.cur !== 'EUR' && (x.q > 0 || x.gw)), fx = fxHeld && wd.every(x => x.fxOk) ? wd.reduce((a, x) => a + x.fxE, 0) : null;
  /* avec du recul : série de semaines dans le même sens, plus forte depuis combien de semaines, semaine type, plus haut, depuis le 1er janvier */
  const prev = W.slice(0, -1).filter(w => w.has); let streak = 0, since = null;
  if (cur.pct) for (let k = W.length - 1; k >= 0 && W[k].has && Math.sign(W[k].pct) === Math.sign(cur.pct); k--) streak++;
  for (let k = W.length - 2; k >= 0; k--) { const w = W[k]; if (w.has && (cur.pct >= 0 ? w.pct >= cur.pct : w.pct <= cur.pct)) { since = W.length - 1 - k; break; } }
  const med = prev.length >= 8 ? median(prev.map(w => Math.abs(w.pct))) : null, mood = med == null || !med ? null : Math.abs(cur.pct) < med * 0.6 ? 'calme' : Math.abs(cur.pct) > med * 1.6 ? 'agitée' : 'ordinaire';
  const y0 = E.monthDay(E.parts(end).y, 0, 1), ytd = (D.filter(x => x.d >= y0).reduce((a, x) => a * (1 + x.r), 1) - 1) * 100, dist = (D[D.length - 1].idx / hi - 1) * 100;
  /* vos gestes : ordres de la semaine, prochain investissement programmé, cap fiscal dans les 120 jours */
  const orders = [];
  (I.holdings || []).forEach((h, n) => (h.orders || []).forEach(x => {
    if (x.i < mon || x.i > end) return; const cu = (CL[h.sym] || {}).cur, k = h.pruCur === 'EUR' ? 1 : x.fx != null ? x.fx : fxNow(cu) != null ? fxNow(cu) : 1;
    orders.push({ n, sym: h.sym, name: h.name || h.sym, side: x.side, qty: x.qty, i: x.i, eur: (x.qty * x.price + (x.side === 'buy' ? 1 : -1) * (x.fees || 0)) * k });
  }));
  orders.sort((a, b) => a.i - b.i);
  const pl = typeof E.progPlans === 'function' ? E.progPlans(S, t).filter(p => p.kind === 'inv' && p.next != null).sort((a, b) => a.next - b.next)[0] : null;
  const fisc = (I.accounts || []).map(a => ({ a, k: E.envClock(a.env, a.open, t, E.parts, E.monthDay) })).filter(x => x.k && x.k.at >= mon && x.k.at - t <= 120).map(x => ({ id: x.a.id, env: x.a.env, bank: x.a.bank || '', at: x.k.at, years: x.k.years, done: x.k.done }));
  const dly = E.dailyAvg(S, t) / 100;
  return { mon, end, pct: cur.pct, eur: cur.eur, value, days, best, worst, lines, idx: idxs, fx, weeks: W, streak, since, span: prev.length + 1, med, mood, dist, ytd,
    orders, prog: pl ? { a: pl.a, next: pl.next, dest: pl.dest, label: pl.label } : null, fisc, dly, budget: dly > 0 ? cur.eur / dly : null };
}
/* Les faits de la semaine, en nombres seuls, pour Claude et pour vérifier son chiffre marquant ; names : à quoi renvoient ligne1, ligne2… */
function wrapFacts(w) {
  const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100, F = {}, names = {}, put = (k, v) => { const x = r2(v); if (x != null) F[k] = x; };
  put('semaine_pct', w.pct); put('semaine_eur', w.eur); put('valeur_eur', w.value); put('depuis_janvier_pct', w.ytd); put('ecart_au_plus_haut_pct', w.dist);
  if (w.best) { put('meilleur_jour_eur', w.best.g); put('meilleur_jour_pct', w.best.pct); }
  if (w.worst) { put('pire_jour_eur', w.worst.g); put('pire_jour_pct', w.worst.pct); }
  put('effet_change_eur', w.fx); put('budget_quotidien_eur', w.dly || null); put('semaine_mediane_pct', w.med);
  if (w.streak > 1) put('semaines_dans_le_meme_sens', w.streak);
  if (w.since) put('plus_fort_depuis_semaines', w.since);
  w.idx.forEach(x => put(x.sym === '^FCHI' ? 'cac40_pct' : x.sym === '^GSPC' ? 'sp500_pct' : 'indice_' + x.sym.replace(/\W/g, '').toLowerCase() + '_pct', x.pct));
  w.lines.slice(0, 3).forEach((y, k) => { names['ligne' + (k + 1)] = y.name; put('ligne' + (k + 1) + '_eur', y.eur); put('ligne' + (k + 1) + '_pct', y.pct); put('ligne' + (k + 1) + '_poids_pct', y.w); });
  if (w.prog) put('prochain_investissement_eur', w.prog.a / 100);
  return { F, names };
}
/* Le calcul du chiffre marquant, refait par l'app : des faits (wrapFacts), quelques constantes d'unités (jours, semaines, mois, 100…),
   + − × ÷ et des parenthèses ; au moins un fait. Rend le nombre, ou null si le calcul utilise autre chose ou ne donne rien de fini. */
const CONSTS = new Set([2, 3, 4, 5, 7, 10, 12, 24, 52, 60, 100, 365, 1000]);
function wrapCalc(src, F) {
  const s = String(src || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-'); if (!s.trim() || s.length > 160) return null;
  const tk = []; let k = 0, facts = 0;
  while (k < s.length) {
    const c = s[k], rest = s.slice(k); let m;
    if (/\s/.test(c)) { k++; continue; }
    if ('+-*/()'.includes(c)) { tk.push(c); k++; continue; }
    if ((m = /^\d+(?:[.,]\d+)?/.exec(rest))) { const v = Number(m[0].replace(',', '.')); if (!CONSTS.has(v)) return null; tk.push(v); k += m[0].length; continue; }
    if ((m = /^[a-z_][a-z0-9_]*/i.exec(rest))) { const v = Object.prototype.hasOwnProperty.call(F, m[0]) ? F[m[0]] : undefined; if (typeof v !== 'number' || !isFinite(v)) return null; tk.push(v); facts++; k += m[0].length; continue; }
    return null;
  }
  if (!facts) return null;
  let p = 0;
  const prim = () => { const x = tk[p]; if (x === '(') { p++; const v = sum(); if (tk[p++] !== ')') throw 0; return v; } if (x === '-') { p++; return -prim(); } if (typeof x === 'number') { p++; return x; } throw 0; };
  const prod = () => { let v = prim(); while (tk[p] === '*' || tk[p] === '/') { const op = tk[p++], b = prim(); v = op === '*' ? v * b : v / b; } return v; };
  const sum = () => { let v = prod(); while (tk[p] === '+' || tk[p] === '-') { const op = tk[p++], b = prod(); v = op === '+' ? v + b : v - b; } return v; };
  try { const v = sum(); return p === tk.length && isFinite(v) ? v : null; } catch (e) { return null; }
}
return { fxPair, wrapMon, bourseWeek, wrapFacts, wrapCalc };
}
if (typeof module !== 'undefined') module.exports = makeWeek; else Object.assign(root.Engine, makeWeek(root.Engine));
})(this);
