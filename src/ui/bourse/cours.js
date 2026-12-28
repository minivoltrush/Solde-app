/* Bourse · cours et change : cours Yahoo (prix, veille, série), taux de change, recherche d'un titre, actualisation.
   Dépend de : get (socle/reseau.js), ecbRate, clSync (bourse/clotures.js). Java : WidgetKit.quote applique la même règle de la veille pour les widgets.
   Règle : la veille est la clôture précédente donnée par Yahoo pour la séance ; à défaut, la dernière clôture d'un jour antérieur à la dernière cotation. */
async function quote(sym) {
  const u = q => get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + q);
  const [j, j1] = await Promise.all([u('?range=1mo&interval=1d').then(JSON.parse), u('?range=1d&interval=1d').then(JSON.parse, () => null)]);
  return Object.assign(E.yahooQuote(j, j1, sym), { t: Date.now() }); /* règle de la veille : calc/engine.js */
}
/* Conversion en euros : taux Yahoo (USDEUR=X…), pence anglais divisés par 100 */
function fx(cur) { if (!cur || cur === 'EUR') return 1; const F = S.invest.fx || {}; if (cur === 'GBp' || cur === 'GBX') return F.GBP ? F.GBP.r / 100 : null; return F[cur] ? F[cur].r : null; }
async function loadFx(force) {
  const F = S.invest.fx = S.invest.fx || {}, need = [...new Set(Object.values(S.invest.cache).map(q => q.cur === 'GBp' || q.cur === 'GBX' ? 'GBP' : q.cur).filter(c => c && c !== 'EUR'))];
  for (const c of need) { if (!force && F[c] && Date.now() - F[c].t < 6 * 3600000) continue; const b = await ecbRate(c); if (b) { S.invest.fx[c] = { r: b.r, t: Date.now(), src: 'BCE' }; continue; } try { const q = await quote(c + 'EUR=X'); if (q.price > 0) S.invest.fx[c] = { r: q.price, t: Date.now(), src: 'Yahoo' }; } catch (e) {} }
}
/* titres cotés détenus ou vendus, et l'heure du plus ancien de leurs cours (ms ; null sans aucun cours) */
const qtSyms = () => [...new Set(S.invest.holdings.filter(h => !isUnlisted(h)).map(h => h.sym))];
const qtOldest = () => { const L = qtSyms().map(s => (S.invest.cache[s] || {}).t).filter(Boolean); return L.length ? Math.min(...L) : null; };
/* actualise les cours à chaque ouverture de la Bourse (une minute au moins entre deux lectures d'un même titre, contre les doublons), puis les
   clôtures gardées (bourse/clotures.js) ; force : tout relire ; full : les clôtures aussi, sur 5 ans. Hors connexion, on garde les cours reçus et une ligne grise le dit.
   calm : à l'ouverture de l'app et au retour (accueil, widgets), les cours seuls, sans redessiner sous un champ en cours de saisie.
   S peut changer pendant l'attente (un enregistrement en fait une copie) : on écrit toujours dans S.invest.cache, jamais dans une référence gardée. */
const QT_GAP = 60000, QT_OLD = 600000;
/* des cours manquent ou ont plus de dix minutes : à relire pour l'accueil et Patrimoine, qui comptent la Bourse sans qu'on l'ouvre */
const qtOld = () => !!S && qtSyms().some(s => !S.invest.cache[s] || Date.now() - S.invest.cache[s].t > QT_OLD);
/* appelé par le dessin de Patrimoine : un essai par minute au plus (hors connexion, chaque essai redessine la page) */
function qtFresh() { if (netOk('cours') && !ui.invBusy && qtOld() && Date.now() - (ui.qtTry || 0) >= QT_GAP) { ui.qtTry = Date.now(); setTimeout(() => refresh(false), 0); } }
async function refresh(force, full, calm) {
  if (!S || ui.invBusy || !S.invest.holdings.length || !netOk('cours')) return;
  const C0 = S.invest.cache; S.invest.holdings.filter(isUnlisted).forEach(h => { C0[h.sym] = manualQuote(h); });
  const stale = qtSyms().filter(s => force || !C0[s] || Date.now() - C0[s].t > QT_GAP);
  if (stale.length) {
    ui.invBusy = true; ui.invError = ''; ui.qtTry = Date.now(); if (!calm) render();
    const fails = [];
    for (const sym of stale) { try { const q = await quote(sym); S.invest.cache[sym] = q; S.invest.holdings.forEach(h => { if (h.sym === sym && !h.name) h.name = q.name; }); } catch (e) { fails.push(sym); } }
    /* sans aucun cours pour un titre : un avertissement ; avec un cours déjà reçu : la ligne grise du bloc bleu (ui.invOff) */
    const none = fails.filter(sym => !S.invest.cache[sym]); ui.invOff = fails.length > none.length;
    if (none.length) ui.invError = BR ? 'Cours indisponibles pour ' + none.join(', ') + '. Vérifiez la connexion ou le symbole.' : 'Les cours se chargent dans l\'app Android ; ce navigateur bloque la source.';
  }
  const had = Object.keys(S.invest.fx || {}).length; await loadFx(force); if (Object.keys(S.invest.fx || {}).length !== had) ui.pfs = {}; await ensureOrderFx();
  ui.invBusy = false;
  if (stale.length) { try { keep(); } catch (e) {} checkCaps(); syncWidgets(); }
  if (!calm || !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) render();
  if (!calm || ui.tab === 'invest') await clSync(!!full);
}
/* heure des cours affichés quand ils n'ont pas pu être actualisés : « de 17 h 35 » le jour même, sinon « du 16 déc. à 17 h 35 » */
const qtWhen = ms => { const d = new Date(ms), h = d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0'); return d.toDateString() === new Date().toDateString() ? 'de ' + h : 'du ' + d.getDate() + ' ' + MOIS[d.getMonth()] + ' à ' + h; };
/* l'âge des cours, à droite du titre (Bourse, Patrimoine) ; '' sans titre coté */
function qtAge() {
  if (!qtSyms().length || qtCut()) return ''; if (ui.invBusy) return 'mise à jour…'; const o = qtOldest(); if (o == null) return 'cours non chargés';
  const m = Math.max(0, Math.round((Date.now() - o) / 60000)); return ui.invOff || m >= 1440 ? 'cours ' + qtWhen(o) : 'cours d\'il y a ' + (m < 60 ? Math.max(1, m) + ' min' : Math.round(m / 60) + ' h');
}
/* Patrimoine : un titre sans aucun cours n'est pas compté dans le total, on le dit */
const qtMiss = () => qtCut() ? `<div class="warn" style="margin-top:10px">${QT_CUT} <button class="link" data-a="sub" data-v="net" style="font-size:inherit;min-height:0">Changer</button></div>` : ui.invError ? `<div class="warn" style="margin-top:10px">${esc(ui.invError)}</div>` : '';
/* titres trouvés pour un nom, un symbole ou un ISIN : [{ sym, name, ex, type }] */
async function findTitles(q) {
  const isin = /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(q.toUpperCase()); let j = { quotes: [] };
  try { j = JSON.parse(await get('https://query1.finance.yahoo.com/v1/finance/search?q=' + encodeURIComponent(q) + '&quotesCount=8&newsCount=0')); } catch (e) { if (!isin) throw e; }
  const L = (j.quotes || []).filter(x => x.symbol && /ETF|EQUITY|MUTUALFUND|INDEX/.test(x.quoteType || '')).map(x => ({ sym: x.symbol, name: x.longname || x.shortname || x.symbol, ex: x.exchDisp || '', type: x.quoteType === 'ETF' ? 'ETF' : x.quoteType === 'EQUITY' ? 'Action' : x.quoteType }));
  if (!isin) return L; const F = await figiIsin(q.toUpperCase()); return F.concat(L.filter(r => !F.some(f => f.sym === r.sym)));
}
async function search() {
  const q = ui.search.q.trim(); if (q.length < 2) return;
  ui.search.busy = true; ui.search.error = ''; render();
  try {
    ui.search.results = await findTitles(q);
    if (!ui.search.results.length) ui.search.error = 'Aucun résultat.';
  } catch (e) { ui.search.error = e && e.cut ? 'Recherche impossible : vous avez coupé l\'accès aux cours (Réglages › Accès à Internet).' : BR ? 'Recherche impossible : vérifiez la connexion.' : 'La recherche fonctionne dans l\'app Android. Ici, saisissez le symbole (ex. CW8.PA).'; }
  ui.search.busy = false; render();
}
