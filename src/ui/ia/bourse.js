/* IA · commentaire de Claude Sonnet sous les lignes de Bourse (évolution du jour ou de la semaine, avis sur la répartition).
   Dépend de : aiAsk, cours, lignes. */
const AI_SONNET = 'claude-sonnet-5-5';
async function yNews(q) { try { const j = JSON.parse(await get('https://query1.finance.yahoo.com/v1/finance/search?q=' + encodeURIComponent(q) + '&newsCount=8&quotesCount=0')); return (j.news || []).map(n => ({ titre: n.title, source: n.publisher, t: n.providerPublishTime })); } catch (e) { return []; } }
function aiBLines() {
  const t = T(), H = S.invest.holdings.filter(h => !h.avId && E.position(h, t).qty > 0); let tot = 0;
  const R = H.map(h => { const q = S.invest.cache[h.sym] || {}, L = lineEur(h, q), ser = q.series || []; if (L) tot += L.ve; return { h, q, L, wk: ser.length > 5 ? (q.price / ser[ser.length - 6] - 1) * 100 : null }; });
  R.forEach(r => { r.w = r.L && tot ? r.L.ve / tot * 100 : null; }); return { R, tot };
}
const r1 = v => v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
const BMODES = () => ['news', 'mix'].filter(aiF);
/* Commentaires gardés en mémoire (dans les données de l'app) : l'évolution vaut pour la journée, l'avis sur la répartition pour 7 jours */
const dayOf = t => E.iso(E.toDay(new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 10)));
function aiFresh(C, mode) { if (!C || C.v !== 2) return false; return mode === 'news' ? dayOf(C.t) === E.iso(T()) : Date.now() - C.t < 7 * 864e5; }
function bMode() { const M = BMODES(); return M.includes(S.settings.aiBMode) ? S.settings.aiBMode : M[0]; }
const pcs = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 1) + ' %';
async function aiBourse(force) {
  const mode = bMode(); if (!mode || ui.aiB) return; const per = S.settings.aiBPer || 'week', key = mode === 'news' ? 'news-' + per : 'mix';
  const { R, tot } = aiBLines(); if (!R.length) return;
  const sig = R.map(r => r.h.sym + ':' + E.position(r.h, T()).qty).join(','), C = (S.invest.ai || {})[key];
  if (aiFresh(C, mode) && !(force && mode === 'news')) return; /* évolution : une fois par jour, ou sur Actualiser ; répartition : une fois par semaine */
  ui.aiB = key; ui.aiBErr = ''; render();
  try {
    if (mode === 'news') {
      const lim = Date.now() / 1000 - (per === 'day' ? 36 : 7 * 24) * 3600, clean = N => { const seen = {}; return N.filter(n => n.t > lim && n.titre && !seen[n.titre] && (seen[n.titre] = 1)).map(n => ({ titre: n.titre, source: n.source, date: new Date(n.t * 1000).toISOString().slice(0, 10) })); };
      for (const r of R) { let N = await yNews(isUnlisted(r.h) ? (r.h.name || r.h.sym) : r.h.sym); if (clean(N).length < 2) N = N.concat(await yNews(shortName(r.h))); r.news = clean(N).slice(0, 6); }
      const mk = clean((await yNews('stock market')).concat(await yNews('Bourse de Paris'))).slice(0, 8);
      const sys = 'Vous expliquez à un particulier français l\'évolution ' + (per === 'day' ? 'du jour' : 'de la semaine') + ' de chacune de ses lignes de Bourse, dans son app de budget. Pour chaque ligne : d\'abord le mouvement (sens, ampleur, déroulé sur la période d\'après les clôtures), puis une tentative d\'explication. Croisez les titres d\'articles de la ligne, ceux du marché en général, le marché suivi pour un ETF (indice, zone, secteur) et l\'effet de change pour une ligne cotée en devise. Quand un article l\'explique, base = "articles". Quand c\'est le mouvement général du marché ou de l\'indice, base = "marché". Quand vous avancez une piste plausible sans élément fourni qui la confirme, base = "hypothèse" et formulez-la au conditionnel. N\'inventez ni chiffre ni événement daté. Ton direct, vouvoiement, français simple, aucune recommandation d\'achat ou de vente.';
      const usr = JSON.stringify({ periode: per === 'day' ? 'jour' : 'semaine', date: E.iso(T()), lignes: R.map(r => ({ nom: shortName(r.h), nom_complet: r.h.name, symbole: r.h.sym, devise: r.q.cur || 'EUR', poids_pct: r1(r.w), variation_jour_pct: r.q.prev ? r1((r.q.price / r.q.prev - 1) * 100) : null, variation_semaine_pct: r1(r.wk), clotures_recentes: (r.q.series || []).slice(-6).map(v => Math.round(v * 100) / 100), articles: r.news })), actualite_marche: mk });
      const j = await aiTool(sys, usr, 'evolution', { type: 'object', properties: { resume: { type: 'string', description: 'une phrase de synthèse sur le portefeuille, 160 caractères maximum' }, lignes: { type: 'array', items: { type: 'object', properties: { ligne: { type: 'string', description: 'nom court de la ligne' }, variation_pct: { type: 'number', description: 'variation sur la période retenue, en %' }, mouvement: { type: 'string', description: 'le déroulé en quelques mots, ex. « rebond vendredi après trois jours de baisse »' }, explication: { type: 'string', description: '1 ou 2 phrases, 240 caractères maximum' }, base: { type: 'string', enum: ['articles', 'marché', 'hypothèse'] } }, required: ['ligne', 'variation_pct', 'mouvement', 'explication', 'base'] } } }, required: ['resume', 'lignes'] }, 1600, AI_SONNET);
      j.lignes = arrOf(j, 'lignes'); if (!j.lignes.length) throw new Error('Réponse sans lignes');
      S.invest.ai = S.invest.ai || {}; S.invest.ai[key] = { v: 2, resume: String(j.resume || '').slice(0, 240), lignes: j.lignes.slice(0, 8).map(x => ({ l: String(x.ligne || '').slice(0, 40), p: Number(x.variation_pct), m: String(x.mouvement || '').slice(0, 120), x: String(x.explication || '').slice(0, 320), b: x.base })), t: Date.now(), sig, n: R.reduce((a, r) => a + r.news.length, 0) + mk.length };
    } else {
      const D = patriData(), F = feesYear(), zones = {}; R.forEach(r => { const z = ZONE_DB[r.h.sym] || { 'Non classé': 1 }; Object.entries(z).forEach(([k, v]) => { zones[k] = (zones[k] || 0) + v * (r.w || 0); }); });
      const pat = D.cpt + D.liv.reduce((a, x) => a + x.v, 0) + D.pea.v;
      const sys = 'Vous donnez un avis franc et argumenté sur la répartition du portefeuille boursier d\'un particulier français (jeune actif), dans son app de budget. Regardez : concentration par ligne, diversification géographique et sectorielle, doublons entre fonds, usage des enveloppes (PEA, compte-titres, assurance vie, PER) et leur fiscalité, frais, poids de la Bourse dans le patrimoine, cohérence avec ses règles. Appuyez-vous sur les données fournies et signalez ce qui manque. Ton direct, vouvoiement, français simple, sans formules creuses ni renvoi systématique à un conseiller. 3 à 5 points, les plus importants d\'abord.';
      const usr = JSON.stringify({ date: E.iso(T()), valeur_portefeuille_eur: Math.round(tot), part_du_patrimoine_hors_collection_pct: pat ? r1(D.pea.v / pat * 100) : null, epargne_reglementee_eur: Math.round(D.liv.reduce((a, x) => a + x.v, 0) / 100), lignes: R.map(r => ({ nom: shortName(r.h), nom_complet: r.h.name, symbole: r.h.sym, enveloppe: envName(envOf(r.h)) || 'inconnue', banque: r.h.bank || null, poids_pct: r1(r.w), plus_value_pct: r.L && r.L.gp != null ? r1(r.L.gp) : null, frais_courants_pct: terOf(r.h), non_cote: isUnlisted(r.h) })), zones_estimees_pct: Object.fromEntries(Object.entries(zones).map(([k, v]) => [k, r1(v)])), frais_annuels_eur: Math.round(F.tot), comptes: (S.invest.accounts || []).map(a => ({ enveloppe: envName(a.env), banque: a.bank || null, ouvert: a.open ? E.iso(a.open) : null })), regles: (S.rules || []).map(ruleText) });
      const j = await aiTool(sys, usr, 'avis', { type: 'object', properties: { resume: { type: 'string', description: 'votre avis en une phrase, 160 caractères maximum' }, points: { type: 'array', items: { type: 'object', properties: { ligne: { type: 'string', description: 'nom court de la ligne concernée, ou chaîne vide si général' }, texte: { type: 'string', description: '1 ou 2 phrases, 240 caractères maximum' } }, required: ['ligne', 'texte'] } } }, required: ['resume', 'points'] }, 1400, AI_SONNET);
      j.points = arrOf(j, 'points'); if (!j.points.length) throw new Error('Réponse sans points');
      S.invest.ai = S.invest.ai || {}; S.invest.ai[key] = { v: 2, resume: String(j.resume || '').slice(0, 240), points: j.points.slice(0, 6).map(p => ({ l: String(p.ligne || '').slice(0, 40), x: String(p.texte || '').slice(0, 320) })), t: Date.now(), sig };
    }
    ui.aiB = ''; save(); render();
  } catch (e) { ui.aiB = ''; ui.aiBErr = aiErrText(e); render(); }
}
function aiBourseCard() {
  if (!aiAvail()) return '';
  if (!aiReady()) return aiHint() ? '' : `<button class="row" data-a="aiGoSettings" style="min-height:52px;gap:10px"><span class="ai-invite" style="display:grid">${aiIco(22)}</span><span class="grow" style="font-family:var(--cl-serif);font-size:15.5px">L'avis de Claude sur vos lignes<span class="sub">Évolution expliquée ou avis sur la répartition, avec votre clé API</span></span><span class="mut">›</span></button>`;
  const M = BMODES(), mode = bMode(); if (!mode) return ''; const { R } = aiBLines(); if (!R.length) return '';
  const per = S.settings.aiBPer || 'week', key = mode === 'news' ? 'news-' + per : 'mix', C0 = (S.invest.ai || {})[key], C = C0 && C0.v === 2 ? C0 : null;
  if (!ui.aiBAsked) ui.aiBAsked = {}; if (!ui.aiBAsked[key] && !ui.aiB) { ui.aiBAsked[key] = 1; setTimeout(() => aiBourse(false), 400); }
  const seg = (k, v, l, on) => `<button class="ai-seg${on ? ' on' : ''}" data-a="aiBSet" data-k="${k}" data-v="${v}">${l}</button>`;
  const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), agoTxt = !C ? '' : mode === 'news' ? (aiFresh(C, mode) ? 'Aujourd\'hui à ' + hm(C.t) + ' · prochain demain ou sur Actualiser' : 'Du ' + dm(E.toDay(dayOf(C.t)))) : 'Avis du ' + dm(E.toDay(dayOf(C.t))) + ' · prochain le ' + dm(E.toDay(dayOf(C.t + 7 * 864e5)));
  const BASE = { articles: 'd\'après l\'actualité', 'marché': 'mouvement du marché', 'hypothèse': 'hypothèse' };
  let body;
  if (ui.aiB === key && !C) body = aiLoading(mode === 'news' ? 'Claude cherche ce qui a fait bouger vos lignes…' : 'Claude étudie votre répartition…');
  else if (C && mode === 'news') body = `<div class="ai-why" style="font-weight:600">${esc(C.resume)}</div><div style="display:flex;flex-direction:column;gap:10px">${C.lignes.map(x => `<div class="ai-pt"><div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><strong>${esc(x.l)}</strong><span class="ai-chg ${x.p > 0.05 ? 'up' : x.p < -0.05 ? 'down' : ''}">${pcs(isFinite(x.p) ? x.p : null)}</span><span class="ai-mv">${esc(x.m)}</span></div><div>${esc(x.x)}</div><div class="ai-base${x.b === 'hypothèse' ? ' hyp' : ''}">${BASE[x.b] || ''}</div></div>`).join('')}</div><div class="mut" style="font-size:12px">${agoTxt} · d'après ${C.n} titre${C.n > 1 ? 's' : ''} Yahoo Finance et les cours · pas un conseil en investissement</div>`;
  else if (C) body = `<div class="ai-why" style="font-weight:600">${esc(C.resume)}</div><div style="display:flex;flex-direction:column;gap:8px">${C.points.map(p => `<div class="ai-pt">${p.l ? `<strong>${esc(p.l)}</strong> ` : ''}${esc(p.x)}</div>`).join('')}</div><div class="mut" style="font-size:12px">${agoTxt} · pas un conseil en investissement</div>`;
  else body = `<div class="mut">${mode === 'news' ? 'Pas encore de commentaire.' : 'Pas encore d\'avis.'}</div>`;
  return `<div class="ai-card" style="margin-top:4px"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${aiTag('Claude Sonnet')}<span class="grow"></span>${ui.aiB || mode !== 'news' ? '' : `<button class="link" data-a="aiBRefresh" style="font-size:13px">Actualiser</button>`}</div>
${M.length > 1 || mode === 'news' ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${M.length > 1 ? `<span class="ai-segs">${seg('mode', 'news', 'Évolution', mode === 'news')}${seg('mode', 'mix', 'Répartition', mode === 'mix')}</span>` : ''}${mode === 'news' ? `<span class="ai-segs">${seg('per', 'day', 'Jour', per === 'day')}${seg('per', 'week', 'Semaine', per === 'week')}</span>` : ''}</div>` : ''}
${ui.aiB === key && C ? aiLoading(mode === 'news' ? 'Mise à jour du commentaire…' : 'Mise à jour de l\'avis…') : ''}${body}${ui.aiBErr ? `<div class="warn" style="font-size:13px">${esc(ui.aiBErr)}</div>${aiDetails()}` : ''}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aiBRefresh: () => { aiBourse(true); return true; },
  aiBSet: (v, el) => { const k = el.dataset.k; if (k === 'mode') S.settings.aiBMode = v; else S.settings.aiBPer = v; ui.aiBErr = ''; save(); }
});
