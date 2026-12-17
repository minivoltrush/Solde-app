/* IA · la carte de Claude dans « Votre semaine en Bourse » : le pourquoi (d'après les titres Yahoo Finance de la semaine, ligne par ligne et
   pour le marché) et, en option, un chiffre marquant. Claude propose ce chiffre comme un calcul sur les faits de la semaine (E.wrapFacts) ;
   l'app le refait (E.wrapCalc, sans eval), écrit le nombre elle-même et montre le calcul : un chiffre qui ne se refait pas n'est pas montré.
   Dépend de : aiTool, aiF, aiLoading, aiTag, aiErrText (ia/ia.js), yNews, AI_SONNET (ia/bourse.js), wrapDraw (bourse/semaine.js).
   Règle : un appel par semaine affichée et par réglage, refait seulement si la semaine a avancé ; gardé dans S.invest.wrapAI[lundi]. */
const WR_UNITS = ['eur', 'pct', 'jours', 'semaines', 'fois', 'nombre'];
/* le nombre du chiffre marquant, écrit par l'app */
function wrUnit(v, u) {
  const a = Math.abs(v), d1 = x => num(x, x >= 100 || Math.abs(x - Math.round(x)) < 0.05 ? 0 : 1);
  if (u === 'eur') return S.settings.hidden ? '•••• €' : (v < 0 ? '−' : '') + fmt(Math.round(a * 100));
  if (u === 'pct') return (v < 0 ? '−' : '') + num(a, 1) + ' %';
  if (u === 'jours' || u === 'semaines') return (v < 0 ? '−' : '') + d1(a) + ' ' + (a >= 1.95 ? u : u.slice(0, -1));
  if (u === 'fois') return '× ' + d1(a);
  return (v < 0 ? '−' : '') + d1(a);
}
/* le calcul montré en petit : chaque fait remplacé par sa valeur */
function wrCalcText(src, F) {
  return String(src).replace(/[a-z_][a-z0-9_]*/gi, k => { const v = F[k]; if (typeof v !== 'number') return k; if (/_eur$/.test(k)) return S.settings.hidden ? '•••• €' : fmt(Math.round(v * 100)); if (/_pct$/.test(k)) return num(v, 1) + ' %'; return num(v, v % 1 ? 1 : 0); })
    .replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\s+([+-])\s*/g, ' $1 ').replace(/\s+/g, ' ').trim();
}
async function aiWrap(w, force) {
  const why = aiF('wrap'), fig = aiF('wrapNum'), key = String(w.mon); if ((!why && !fig) || ui.wrapAI) return;
  const M = S.invest.wrapAI = S.invest.wrapAI || {}, C = M[key];
  if (!force && C && C.end === w.end && C.why === why && C.fig === fig) return;
  if (!force && ui.wrapAIErr && ui.wrapAIErr.k === key) return; /* une erreur : on attend « Réessayer » */
  ui.wrapAI = key; ui.wrapAIErr = null; wrapDraw(false);
  try {
    const { F, names } = E.wrapFacts(w), t0 = w.mon * 86400 - 3 * 86400, t1 = (w.end + 1) * 86400;
    const clean = N => { const seen = {}; return N.filter(n => n.t >= t0 && n.t < t1 && n.titre && !seen[n.titre] && (seen[n.titre] = 1)).map(n => ({ titre: n.titre, source: n.source, date: new Date(n.t * 1000).toISOString().slice(0, 10) })); };
    const top = w.lines.slice().sort((a, b) => Math.abs(b.eur) - Math.abs(a.eur)).slice(0, 3), L = [];
    let mk = [];
    if (why) {
      for (const y of top) { const h = S.invest.holdings[y.n] || {}; let N = clean(await yNews(y.sym)); if (N.length < 2) N = N.concat(clean(await yNews(shortName(h)))); L.push({ nom: shortName(h), symbole: y.sym, devise: y.cur, contribution_eur: Math.round(y.eur * 100) / 100, variation_cours_pct: y.pct == null ? null : Math.round(y.pct * 10) / 10, poids_pct: Math.round(y.w), articles: N.slice(0, 6) }); }
      mk = clean((await yNews('stock market week')).concat(await yNews('Bourse de Paris CAC 40'))).slice(0, 8);
    }
    const sys = 'Vous écrivez la carte de Claude dans le récap hebdomadaire de Bourse d\'un particulier français, dans son app de budget (lignes cotées seulement). Les chiffres de la semaine sont calculés par l\'app à partir des clôtures et de ses ordres : ils font foi, ne les recalculez pas et ne les contredisez pas. Écrivez en français, au vouvoiement, sobrement, sans conseil d\'achat ou de vente.'
      + (why ? '\n\npourquoi : 2 ou 3 phrases (320 caractères au plus) sur ce qui a fait bouger son portefeuille cette semaine, d\'après les titres d\'articles fournis (ceux de la semaine), le mouvement des indices et l\'effet du change. Si les articles ne permettent pas d\'expliquer, dites-le simplement et décrivez le mouvement. points : jusqu\'à 3, un par ligne qui a compté, une phrase chacun (160 caractères au plus), le nom court de la ligne dans « ligne ».' : '')
      + (fig ? '\n\nchiffre : proposez un chiffre marquant qui donne de la perspective à la semaine (par exemple le gain en jours de budget quotidien, la part d\'une ligne dans le résultat, l\'écart avec le CAC 40, la semaine comparée à une semaine ordinaire). Donnez-le comme un calcul : uniquement les noms de la liste « faits », les opérations + - * / et des parenthèses, et au besoin les constantes 2, 3, 4, 5, 7, 10, 12, 24, 52, 60, 100, 365, 1000. L\'app refait le calcul et écrit le nombre elle-même, dans l\'unité choisie ; « phrase » est ce qui suit le nombre, sans aucun chiffre (par exemple « jours de budget quotidien gagnés en cinq séances »). Choisissez un calcul dont le résultat a du sens et qui n\'est pas déjà affiché : le récap montre déjà la variation en % et en euros, l\'équivalent en jours de budget quotidien, chaque jour, chaque ligne, les indices, l\'effet du change, la série de semaines, l\'écart au plus haut et la variation depuis janvier.' : '');
    const usr = JSON.stringify({ semaine: { du: E.iso(w.mon), au: E.iso(w.end), complete: w.end >= w.mon + 4 }, faits: F, noms: names, lignes: why ? L : undefined, marche: why ? { indices: w.idx.map(x => ({ nom: x.label, variation_pct: Math.round(x.pct * 10) / 10 })), articles: mk } : undefined });
    const props = {}, req = [];
    if (why) { props.pourquoi = { type: 'string', description: '2 ou 3 phrases, 320 caractères au plus' }; props.points = { type: 'array', description: 'jusqu\'à 3 points, un par ligne', items: { type: 'object', properties: { ligne: { type: 'string', description: 'nom court de la ligne' }, texte: { type: 'string', description: 'une phrase, 160 caractères au plus' } }, required: ['ligne', 'texte'] } }; req.push('pourquoi'); }
    if (fig) { props.chiffre = { type: 'object', properties: { calcul: { type: 'string', description: 'expression : noms des faits, + - * / ( ) et constantes permises' }, unite: { type: 'string', enum: WR_UNITS }, phrase: { type: 'string', description: 'ce qui suit le nombre, sans aucun chiffre, 90 caractères au plus' } }, required: ['calcul', 'unite', 'phrase'] }; req.push('chiffre'); }
    const j = await aiTool(sys, usr, 'recap', { type: 'object', properties: props, required: req }, 1200, AI_SONNET);
    let ch = null;
    if (fig && j.chiffre && typeof j.chiffre === 'object') {
      const c = j.chiffre, v = E.wrapCalc(c.calcul, F), ph = String(c.phrase || '').trim();
      if (v != null && WR_UNITS.includes(c.unite) && ph && ph.length <= 110 && !/\d/.test(ph)) ch = { calcul: String(c.calcul).slice(0, 160), unite: c.unite, phrase: ph, v };
    }
    M[key] = { v: 1, t: Date.now(), end: w.end, why, fig, pourquoi: why ? String(j.pourquoi || '').slice(0, 400) : '', points: why ? arrOf(j, 'points').slice(0, 3).map(p => ({ l: String(p.ligne || '').slice(0, 40), x: String(p.texte || '').slice(0, 200) })) : [], chiffre: ch, refus: fig && !ch };
    Object.keys(M).sort().slice(0, -12).forEach(k => { delete M[k]; }); /* les 12 dernières semaines */
    ui.wrapAI = ''; save(); wrapDraw(false);
  } catch (e) { ui.wrapAI = ''; ui.wrapAIErr = { k: key, m: aiErrText(e) }; wrapDraw(false); }
}
/* la carte : chargement, réponse, ou erreur et « Réessayer » */
function aiWrapHTML(w) {
  const key = String(w.mon), C = (S.invest.wrapAI || {})[key], busy = ui.wrapAI === key, err = ui.wrapAIErr && ui.wrapAIErr.k === key ? ui.wrapAIErr.m : '';
  const { F } = E.wrapFacts(w);
  let body = '';
  if (C && C.chiffre) body += `<div class="wr-cl-fig wr-in" style="--d:80ms"><div class="wr-cl-k">Le chiffre de la semaine</div><div class="num">${wrUnit(C.chiffre.v, C.chiffre.unite)}</div><div class="wr-cl-ph">${esc(C.chiffre.phrase)}</div><div class="wr-cl-calc">Calcul refait par l'app : ${esc(wrCalcText(C.chiffre.calcul, F))}</div></div>`;
  if (C && C.pourquoi) body += `<div class="wr-cl-why wr-in" style="--d:200ms"><div class="wr-cl-k">Le pourquoi</div>${esc(C.pourquoi)}</div>${C.points.length ? `<div class="wr-cl-pts">${C.points.map((p, j) => `<div class="wr-in" style="--d:${300 + j * 90}ms">${p.l ? `<b>${esc(p.l)}</b> ` : ''}${esc(p.x)}</div>`).join('')}</div>` : ''}`;
  if (C && C.refus && !C.chiffre) body += '<div class="wr-note">Pas de chiffre marquant vérifiable cette fois.</div>';
  if (busy) body += aiLoading(C ? 'Claude met la carte à jour…' : 'Claude lit l\'actualité de la semaine…');
  else if (err) body += `<div class="warn" style="font-size:13px">${esc(err)}</div><button class="wr-btn cl" data-a="wrapAIRetry">Réessayer</button>`;
  else if (!C) body += `<button class="wr-btn cl" data-a="wrapAIRetry">Demander à Claude</button>`;
  return `<div class="wr-in" style="display:flex;align-items:center;gap:8px">${aiTag('Claude Sonnet')}</div>${C ? '' : `<div class="wr-h wr-in" style="--d:40ms">${aiF('wrap') ? 'Le pourquoi de la semaine.' : 'Le chiffre de la semaine.'}</div>`}${body}
<div class="wr-note">${C ? 'Du ' + dm(E.toDay(dayOf(C.t))) + ' · ' : ''}d'après les titres Yahoo Finance de la semaine · pas un conseil en investissement</div>`;
}
Object.assign(A, {
  wrapAIRetry: () => { if (!ui.wrap) return true; ui.wrapAIErr = null; const w = wrapData(ui.wrap.mon); if (w && !w.empty) aiWrap(w, true); return true; }
});
