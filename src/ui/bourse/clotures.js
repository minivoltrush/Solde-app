/* Bourse · clôtures gardées sur le téléphone : la série jour par jour de chaque titre (5 ans), lue par les courbes du portefeuille,
   du patrimoine, du bilan PDF et des fiches. Téléchargée une fois, puis seulement depuis la dernière clôture gardée moins 3 jours
   (Yahoo corrige parfois les dernières, et la séance du jour donne le cours le plus récent) ; « Forcer la mise à jour » recharge tout.
   Hors de S : ni sauvegarde, ni Miroir (des cours publics, qu'on retélécharge) ; le mode test a sa propre clé.
   Dépend de : get (socle/reseau.js), demo (socle/etat.js), fx (bourse/cours.js).
   Une série gardée avant la 4.3.11, sans dividendes (v), se recharge en entier une fois.
   Règle : une série n'est remplacée qu'après un téléchargement réussi ; ce qui est affiché est ce qui a déjà été reçu. */
const CL_KEY = () => demo ? 'solde.demo.cours' : 'solde.cours', CL_DAYS = 1830, CL_BACK = 3, CL_GAP = 60000;
let CL = null, clRun = null;
/* { sym: { d: [jours], c: [clôtures], v: [[jour du détachement, dividende par titre]], t: dernier téléchargement (ms), cur, m: { fullExchangeName, instrumentType, fiftyTwoWeekHigh, fiftyTwoWeekLow } } } */
function clLoad() { if (!CL) { try { CL = JSON.parse(localStorage.getItem(CL_KEY()) || '{}') || {}; } catch (e) { CL = {}; } } return CL; }
function clSave() { try { localStorage.setItem(CL_KEY(), JSON.stringify(CL)); } catch (e) {} }
const clOf = sym => { const s = clLoad()[sym]; return s && s.d && s.d.length ? s : null; };
/* titres dont on garde la série : cotés, hors unités de compte d'assurance vie */
const clSyms = () => [...new Set(S.invest.holdings.filter(h => !isUnlisted(h) && !h.avId && h.sym).map(h => h.sym))];
/* avec le récap de la semaine (bourse/semaine.js) : aussi le change des devises détenues et les indices comparés */
const clAll = () => { const s = clSyms(); if (!featOn('wrap') || !s.length) return s; const fxs = s.map(x => E.fxPair((clOf(x) || S.invest.cache[x] || {}).cur)).filter(Boolean).map(p => p[0]); return [...new Set(s.concat(fxs, WRAP_IDX.map(x => x[0])))]; };
/* télécharge une série : complète (5 ans) sans série gardée ou si full, sinon depuis la dernière clôture moins CL_BACK jours */
async function clFetch(sym, full) {
  const kept = clOf(sym), old = full || !(kept && kept.v) ? null : kept, t = T(), from = old ? old.d[old.d.length - 1] - CL_BACK : t - CL_DAYS;
  const j = JSON.parse(await get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?period1=' + from * 86400 + '&period2=' + (t + 1) * 86400 + '&interval=1d&events=div'));
  const r = j.chart.result[0], q = r.indicators.quote[0].close, off = r.meta.gmtoffset || 0, M = new Map();
  if (old) old.d.forEach((d, k) => { if (d < from) M.set(d, old.c[k]); });
  (r.timestamp || []).forEach((ts, n) => { if (q[n] != null) M.set(Math.floor((ts + off) / 86400), Math.round(q[n] * 1e4) / 1e4); });
  const V = (old ? old.v.filter(x => x[0] < from) : []).concat(Object.values((r.events || {}).dividends || {}).filter(x => x.amount > 0).map(x => [Math.floor((x.date + off) / 86400), Math.round(x.amount * 1e6) / 1e6])).sort((a, b) => a[0] - b[0]);
  const ds = [...M.keys()].filter(d => d >= t - CL_DAYS && d <= t).sort((a, b) => a - b), m = r.meta;
  if (!ds.length) throw new Error('vide');
  clLoad()[sym] = { d: ds, c: ds.map(d => M.get(d)), v: V, t: Date.now(), cur: m.currency || (old && old.cur) || 'EUR', m: { fullExchangeName: m.fullExchangeName || m.exchangeName || '', instrumentType: m.instrumentType || '', fiftyTwoWeekHigh: m.fiftyTwoWeekHigh, fiftyTwoWeekLow: m.fiftyTwoWeekLow } };
}
/* met les séries à jour (une synchronisation à la fois ; un titre ajouté pendant ce temps est pris au passage) ; force : tout retélécharger.
   Ensuite, courbes et fiche se relisent ; rien n'est redessiné si rien n'a changé. */
function clSync(force) {
  if (clRun) return clRun; if (!netOk('cours')) return Promise.resolve();
  clRun = (async () => {
    const fail = [], done = new Set(); let got = 0;
    for (;;) {
      const todo = clAll().filter(sym => !done.has(sym) && (force || !clOf(sym) || Date.now() - clOf(sym).t >= CL_GAP)); if (!todo.length) break;
      for (const sym of todo) { done.add(sym); let ok = false; for (let k = 0; k < 2 && !ok; k++) { try { await clFetch(sym, force); ok = true; got++; } catch (e) {} } if (!ok) fail.push(sym); }
    }
    const was = (ui.clFail || []).join(); ui.clFail = fail; if (!got && was === fail.join()) return;
    clSave(); ui.pfs = {}; if (ui.detail && ui.sheet === 'detail') detailFromStore();
    if (ui.tab === 'invest' || ui.view === 'patri' || ui.view === 'rapport' || ui.sheet === 'detail' || (ui.sheet === 'prevenir' && !soDrag)) render();
    if (ui.wrap) wrapDraw(false);
  })().finally(() => { clRun = null; });
  return clRun;
}
/* premier jour d'une période (1M, 6M, YTD, 1A, 5A), ou ce jour même s'il est donné */
const pfFrom = (range, t) => typeof range === 'number' ? range : range === 'ytd' ? E.monthDay(E.parts(t).y, 0, 1) : t - ({ '1mo': 31, '3mo': 92, '6mo': 183, '1y': 366, '3y': 1097, '5y': 1827 }[range] || 183);
/* clôtures d'une période, [jour, clôture] ; au-delà de trois ans : la dernière de chaque semaine */
function clPts(s, range) {
  const from = pfFrom(range, T()), P = []; s.d.forEach((d, n) => { if (d >= from) P.push([d, s.c[n]]); });
  return T() - from > 1100 ? P.filter((p, k) => k === P.length - 1 || E.weekMon(P[k + 1][0]) !== E.weekMon(p[0])) : P;
}
/* dernière clôture reçue des titres que la synchronisation n'a pas pu actualiser, si elle manque au moins la séance d'hier (null sinon :
   la séance du jour, elle, est dite par la ligne des cours) */
const clStale = () => {
  let d = null, y = T() - 1; while ((y + 4) % 7 === 0 || (y + 4) % 7 === 6) y--;
  (ui.clFail || []).filter(sym => clSyms().includes(sym)).forEach(sym => { const s = clOf(sym); if (s && (d === null || s.d[s.d.length - 1] < d)) d = s.d[s.d.length - 1]; });
  return d !== null && d < y ? d : null;
};
/* ligne discrète sous une courbe : ce qu'on voit est ce qui a déjà été reçu */
const clNote = () => { const d = clStale(); return d === null ? '' : `<div class="mut" style="font-size:12px">Courbe arrêtée au ${dm(d)}, pas encore actualisée (pas de connexion ?).</div>`; };
Object.assign(A, {
  /* tout recharger : cours, change et 5 ans de clôtures ; une série n'est remplacée qu'une fois reçue */
  clForce: () => {
    if (ui.invBusy || clRun || !S.invest.holdings.length) return;
    ui.flash = 'Mise à jour forcée des cours…';
    (async () => { try { await refresh(true, true); } catch (e) {} ui.pfs = {}; ui.flash = (ui.clFail || []).length || ui.invError ? 'Mise à jour incomplète : vérifiez la connexion.' : 'Cours et courbes rechargés'; render(); })();
  }
});
