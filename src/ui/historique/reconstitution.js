/* ⚠ FONCTION DÉSACTIVÉE (RB_ON = false depuis la 3.26.5), GARDÉE VOLONTAIREMENT pour une réactivation possible (décision de l'auteur, 8 déc. 2026).
   Ne pas la supprimer au ménage ; pour la réactiver : RB_ON = true, puis essai avec de vrais relevés.
   Historique · reconstitution depuis des relevés CSV : soldes passés recalculés à rebours, 3 mois au plus.
   Dépend de : IA (aiTool), banques, hChain. */
/* ---------- Reconstituer l'historique (test) : relevés CSV → soldes passés, 3 mois au plus ----------
   Claude ne lit que l'en-tête et quelques lignes pour comprendre les colonnes ; les opérations sont lues et les soldes calculés sur le téléphone. */
const RB_MAX = 92, RB_ON = false;
function csvRows(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter(x => x.trim()), sample = lines.slice(0, 6).join('\n');
  const d = [';', '\t', ','].map(c => [c, sample.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const split = line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === d && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
  return { lines, rows: lines.map(split), d };
}
function rbNum(v) {
  let x = String(v == null ? '' : v).replace(/[\s  "'€]|EUR/g, '').replace(/−/g, '-'); if (!x) return null;
  if (x.includes(',') && x.includes('.')) x = x.lastIndexOf(',') > x.lastIndexOf('.') ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, ''); else x = x.replace(',', '.');
  const n = Number(x); return isFinite(n) ? Math.round(n * 100) : null;
}
function rbDate(v, f) {
  const x = String(v || '').trim(); let m;
  if (f === 'AAAA-MM-JJ' && (m = x.match(/^(\d{4})-(\d{2})-(\d{2})/))) return E.toDay(m[1] + '-' + m[2] + '-' + m[3]);
  if ((m = x.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3], a = f === 'MM/JJ/AAAA' ? m[2] : m[1], b = f === 'MM/JJ/AAAA' ? m[1] : m[2]; return E.toDay(y + '-' + b.padStart(2, '0') + '-' + a.padStart(2, '0')); }
  if ((m = x.match(/^(\d{4})-(\d{2})-(\d{2})/))) return E.toDay(m[1] + '-' + m[2] + '-' + m[3]);
  return null;
}
const rbFmt = v => /^\d{4}-\d{2}-\d{2}/.test(v) ? 'AAAA-MM-JJ' : 'JJ/MM/AAAA';
/* date d'achat écrite dans le libellé (cartes LCL : « CB LECLERC 27/11 », « … 271125 ») : prime sur la date de passage si elle la précède de 10 jours au plus */
function rbLabelDay(l, d, f) {
  if (!f || f === 'aucune') return d; let m, dd, mm, yy = E.parts(d).y;
  if (f === 'JJMMAA' && (m = l.match(/\b(\d{2})(\d{2})(\d{2})\b/))) { dd = m[1]; mm = m[2]; yy = 2000 + +m[3]; }
  else if ((m = l.match(/\b(\d{2})\/(\d{2})(?:\/(\d{2,4}))?\b/))) { dd = m[1]; mm = m[2]; if (m[3]) yy = m[3].length === 2 ? 2000 + +m[3] : +m[3]; else if (+mm > E.parts(d).m + 1) yy--; }
  else return d;
  const x = E.toDay(yy + '-' + mm + '-' + dd); return x != null && isFinite(x) && x <= d && d - x <= 10 ? x : d;
}
/* format connu (Boursorama) : lu sans IA */
function rbKnown(R) {
  const h = (R.rows[0] || []).map(norm), di = h.indexOf('dateop'), ai = h.indexOf('amount'), li = h.indexOf('label');
  if (di < 0 || ai < 0 || li < 0) return null; const r1 = R.rows[1] || [];
  return { entete: 1, date_col: di, date_format: rbFmt(r1[di] || ''), libelle_cols: [li], montant_col: ai, debit_col: -1, credit_col: -1, debit_positif: false, solde_col: -1, date_dans_libelle: 'aucune', banque: (S.banks || []).map(b => b.name).find(n => /bours/i.test(n)) || '', known: true };
}
const ci = v => v == null || v === '' ? -1 : Number(v);
/* une ligne du relevé lue avec la description des colonnes : { pd, a, l, bal } ou null */
const rbBalType = M => M && M.type === 'soldes';
/* cellule « LIBELLÉ -12.34 | LIBELLÉ +5.00 » : opérations du jour d'un relevé de soldes */
function rbOpsCell(v) { return String(v || '').split(/\s*\|\s*/).map(x => { const m = x.trim().match(/^(.*?)\s*([+\-−]\s?\d[\d\s\u202f]*(?:[.,]\d{1,2})?)\s*(?:€|EUR)?$/); if (!m) return null; const a = rbNum(m[2]); return a ? { l: m[1].replace(/\s+/g, ' ').trim().slice(0, 80) || 'Opération', a } : null; }).filter(Boolean); }
function rbRow(M, r) {
  if (!r) return null; const pd = rbDate(r[ci(M.date_col)], M.date_format); if (pd == null || !isFinite(pd)) return null;
  if (rbBalType(M)) { let bal = ci(M.solde_col) >= 0 ? rbNum(r[ci(M.solde_col)]) : null; if (bal == null) return null; if (M.flip) bal = -bal; return { pd, bal, a: null, l: 'Solde du jour', ops: ci(M.ops_col) >= 0 ? rbOpsCell(r[ci(M.ops_col)]) : null }; }
  let a = ci(M.montant_col) >= 0 ? rbNum(r[ci(M.montant_col)]) : null;
  if (a == null && (ci(M.debit_col) >= 0 || ci(M.credit_col) >= 0)) { const db = ci(M.debit_col) >= 0 ? rbNum(r[ci(M.debit_col)]) : null, cr = ci(M.credit_col) >= 0 ? rbNum(r[ci(M.credit_col)]) : null; a = db ? -Math.abs(db) : cr ? Math.abs(cr) : null; }
  if (!a) return null; if (M.flip) a = -a;
  const l = (M.libelle_cols || []).map(c => r[ci(c)] || '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Opération';
  return { pd, a, l: l.slice(0, 80), bal: ci(M.solde_col) >= 0 ? rbNum(r[ci(M.solde_col)]) : null };
}
function rbOps(F) {
  const M = F.map; if (!M) return []; const out = [];
  F.R.rows.slice(Number(M.entete) || 0).forEach(r => { const x = rbRow(M, r); if (x) out.push(Object.assign(x, { d: rbBalType(M) ? x.pd : rbLabelDay(x.l, x.pd, M.date_dans_libelle) })); });
  return out;
}
/* comparaison avec les exemples lus par Claude : corrige le sens des montants ou l'ordre jour/mois si c'est la seule différence */
function rbVerify(F) {
  const M = F.map, X = (M.exemples || []).filter(e => e && e.ligne != null), res = () => X.map(e => { const x = rbRow(M, F.R.rows[ci(e.ligne)]), ea = Math.round(Number(rbBalType(M) ? e.solde != null ? e.solde : e.montant : e.montant) * 100), v = x && (rbBalType(M) ? x.bal : x.a); return { e, x, okD: x && E.iso(x.pd) === String(e.date).slice(0, 10), okA: x && v === ea, inv: x && v === -ea }; });
  if (!X.length) return { ok: true, R: [] }; let R = res();
  if (R.every(r => r.inv && !r.okA)) { M.flip = !M.flip; R = res(); }
  if (R.some(r => r.x && !r.okD) && M.date_format !== 'AAAA-MM-JJ') { const was = M.date_format; M.date_format = was === 'MM/JJ/AAAA' ? 'JJ/MM/AAAA' : 'MM/JJ/AAAA'; const R2 = res(); if (R2.filter(r => r.okD).length > R.filter(r => r.okD).length) R = R2; else M.date_format = was; }
  return { ok: R.every(r => r.okD && r.okA), R };
}
function rbDiag(F) {
  const v = rbVerify(F), n = rbOps(F).length; F.n = n; F.vok = v.ok;
  if (n && v.ok) return ''; return `Fichier ${F.name} : avec votre description, l'app lit ${n} ${rbBalType(F.map) ? 'solde' : 'opération'}${n > 1 ? 's' : ''}.` + v.R.filter(r => !(r.okD && r.okA)).slice(0, 3).map(r => ` Ligne ${r.e.ligne} : attendu ${r.e.date} ${r.e.montant} ; lu ${r.x ? E.iso(r.x.pd) + ' ' + ((rbBalType(F.map) ? r.x.bal : r.x.a) / 100) : 'rien (date ou ' + (rbBalType(F.map) ? 'solde' : 'montant') + ' illisible)'}, cellules ${JSON.stringify((F.R.rows[ci(r.e.ligne)] || []).slice(0, 12))}.`).join('');
}
/* opération qui ressemble à une opération mensuelle déclarée (même sens, nom proche, montant à 20 % près) */
function rbIsMonthly(o) {
  const n = norm(o.l), day = o.d != null ? E.parts(o.d).d : null;
  return (S.monthly || []).some(r => { if (Math.sign(r.amount) !== Math.sign(o.a)) return false; const ra = Math.abs(r.amount), oa = Math.abs(o.a), W = String(r.label || '').split(/[\s'’-]+/).map(norm).filter(w => w.length >= 4);
    return (W.some(w => n.includes(w)) && Math.abs(oa - ra) <= ra * .2) || (Math.abs(oa - ra) <= Math.max(100, ra * .02) && day != null && Math.abs(day - r.day) <= 5); });
}
const rbAnchor = () => (S.log || []).filter(l => l.after != null && !l.err && !l.rec).sort((a, b) => hTs(a) - hTs(b))[0] || null;
function rbCompute() {
  const R = ui.rb, A = rbAnchor(); if (!A) return { err: 'Faites d\'abord une mise à jour de vos soldes : l\'historique se calcule à rebours depuis elle.' };
  const ad = A.i, by = {};
  const kind = {}; R.files.forEach(F => { if (!F.map || !F.bank) return; const t = rbBalType(F.map) ? 'soldes' : 'ops'; if (kind[F.bank] && kind[F.bank] !== t) return; kind[F.bank] = t; (by[F.bank] = by[F.bank] || []).push(...rbOps(F)); });
  if (R.files.some(F => F.map && F.bank && kind[F.bank] !== (rbBalType(F.map) ? 'soldes' : 'ops'))) return { err: 'Pour un même compte, utilisez soit des opérations, soit des soldes du jour, pas les deux.' };
  const names = (A.banks || []).map(b => b.name); if (!names.length) return { err: 'Votre première saisie ne détaille pas les comptes.' };
  const B = names.map(n => { const seen = new Set(), ops = (by[n] || []).filter(o => { const k = o.d + '|' + o.a + '|' + o.l + '|' + o.bal; if (seen.has(k)) return false; seen.add(k); return true; }); return { n, bal: kind[n] === 'soldes', csv: !!by[n], all: ops, bal0: (A.banks.find(b => b.name === n) || {}).after || 0 }; });
  const firsts = B.filter(b => b.csv && b.all.length).map(b => Math.min(...b.all.map(o => o.pd)));
  if (!firsts.length) return { err: 'Aucune opération lue dans les fichiers.' };
  const start = Math.max(ad - RB_MAX, ...B.filter(b => b.csv && b.all.length).map(b => Math.min(...b.all.map(o => o.pd)) + (kind[b.n] === 'soldes' ? 1 : 0))), hour = A.at > 1e11 ? new Date(A.at).getHours() : 12;
  B.forEach(b => {
    if (b.bal) { /* soldes du jour : lus tels quels (dernier de la journée), jusqu'à la fin du relevé ; les opérations du jour (si le fichier les donne) expliquent la variation */
      const byDay = {}; b.all.forEach(o => { if (o.pd < ad) byDay[o.pd] = o; }); const ks = Object.keys(byDay).map(Number).sort((x, y) => x - y); b.cov = ks.length ? ks[ks.length - 1] : start - 1;
      const end = {}; let cur = null, prevV = null; b.ops = []; b.anchorOps = [];
      for (let d = start - 1; d <= b.cov; d++) { const o = byDay[d]; if (o) cur = o.bal; else if (cur == null) { const before = ks.filter(x => x < d).pop(); cur = before != null ? byDay[before].bal : null; } end[d] = cur;
        if (prevV != null && cur != null && d >= start && (cur !== prevV || (o && o.ops && o.ops.length))) { const L2 = o && o.ops ? o.ops : [], sum = L2.reduce((t, x) => t + x.a, 0), diff = cur - prevV; L2.forEach(x => b.ops.push({ d, pd: d, a: x.a, l: x.l })); if (Math.abs(diff - sum) > 1) b.ops.push({ d, pd: d, a: diff - sum, l: L2.length ? 'Écart non détaillé' : 'Variation du solde' }); }
        if (cur != null) prevV = cur; }
      b.end = end; b.first = end[start - 1]; b.last = end[b.cov]; b.ctrl = null; b.gap0 = b.cov >= ad - 1 && b.last != null ? b.bal0 - b.last : null; return; }
    /* date de passage (pd) : décide si l'opération était déjà dans le solde saisi ; date d'achat (d) : jour où elle compte dans la courbe */
    b.sameDay = R.same[b.n] != null ? R.same[b.n] : hour >= 12; b.anchorOps = b.all.filter(o => o.pd === ad);
    const inc = b.all.filter(o => o.pd >= start && (o.pd < ad || (o.pd === ad && b.sameDay))).map(o => Object.assign({}, o, { d: Math.max(o.d, start) }));
    b.ops = inc.filter(o => o.d < ad).sort((x, y) => x.d - y.d);
    const end = {}, endP = {}; let run = b.bal0 - inc.filter(o => o.d === ad).reduce((t, o) => t + o.a, 0), runP = b.bal0 - inc.filter(o => o.pd === ad).reduce((t, o) => t + o.a, 0);
    for (let d = ad - 1; d >= start - 1; d--) { end[d] = run; endP[d] = runP; run -= inc.filter(o => o.d === d).reduce((t, o) => t + o.a, 0); runP -= inc.filter(o => o.pd === d).reduce((t, o) => t + o.a, 0); }
    b.end = end; b.first = end[start - 1]; b.last = end[ad - 1]; const lastPd = b.all.length ? Math.max(...b.all.map(o => o.pd)) : start; b.cov = ad - 1; b.short = lastPd < ad - 1 ? lastPd : null;
    const withBal = inc.filter(o => o.bal != null), varies = new Set(withBal.map(o => o.bal)).size > 2;
    if (varies) { const days = [...new Set(withBal.filter(o => o.pd < ad).map(o => o.pd))]; b.ctrl = { n: days.length, ok: days.filter(d => withBal.some(o => o.pd === d && Math.abs(o.bal - endP[d]) <= 1)).length }; } else b.ctrl = null;
  });
  /* zone déclarée à la main : à partir de la première saisie, rien n'est ajouté (points strictement avant, à 22 h la veille au plus tard) */
  /* virements entre vos comptes : une sortie d'un compte et la même rentrée sur un autre à 3 jours près, comme pour les saisies */
  B.forEach(b => b.ops.forEach(o => { if (o.a >= 0 || o.mv) return; for (const c of B) { if (c === b) continue; const m = c.ops.find(x => !x.mv && x.a === -o.a && Math.abs(x.d - o.d) <= 3); if (m) { o.mv = m.mv = true; break; } } }));
  const cov = Math.min(...B.filter(b => b.csv).map(b => b.cov)), lim = hTs(A), days = [...new Set(B.flatMap(b => b.ops.map(o => o.d)))].filter(d => d <= cov && d < ad && new Date(E.iso(d) + 'T22:00:00').getTime() < lim).sort((a, b) => a - b), pts = [start - 1].concat(days);
  const val = (b, d) => { if (b.end[d] != null) return b.end[d]; const ks = Object.keys(b.end).map(Number).filter(x => x <= d && b.end[x] != null); return ks.length ? b.end[Math.max(...ks)] : b.bal0; };
  const points = pts.map(d => ({ d, bal: Object.fromEntries(B.map(b => [b.n, val(b, d)])), ops: B.flatMap(b => b.ops.filter(o => o.d === d).map(o => Object.assign({ l: o.l, a: o.a, b: b.n }, o.mv ? { mv: 1 } : {}))) }));
  return { A, ad, start, cov, B, points, short: B.filter(b => b.short != null), nMan: (S.log || []).filter(l => !l.rec && l.after != null).length };
}
const rbTodo = () => ui.rb.files.filter(F => aiReady() || !F.known);
function rbEstimate() { const txt = rbTodo().map(F => F.R.lines.slice(0, 25).concat(F.R.lines.slice(-3)).map(x => x.slice(0, 300)).join('\n')).join('\n'); return Math.round((txt.length * 1.6) / 3.2 + 1100 + 600 * ui.rb.files.length); }
/* Avis de Claude Sonnet sur la reconstitution, avant validation : du recul sur la cohérence, sans rien classer */
function rbAvisText(X) {
  const e = c => c == null ? '–' : (c / 100).toFixed(2), A = X.A, tot = X.points.length ? X.points[X.points.length - 1] : null, days = Math.max(1, X.cov - X.start + 1);
  const spend = X.points.reduce((t, p) => t + p.ops.filter(o => o.a < 0 && !o.mv && !rbIsMonthly(Object.assign({ d: p.d }, o))).reduce((x, o) => x - o.a, 0), 0);
  const L = ['Première saisie à la main : ' + E.iso(A.i) + ' ' + (hHm(A) || '') + ', total ' + e(A.after) + ' € (' + (A.banks || []).map(b => b.name + ' ' + e(b.after)).join(', ') + ').',
    'Période reconstituée : du ' + E.iso(X.start) + ' au ' + E.iso(X.cov) + ', ' + X.points.length + ' soldes de fin de journée.' + (X.cov < X.ad - 1 ? ' Trou sans relevé du ' + E.iso(X.cov + 1) + ' au ' + E.iso(X.ad) + '.' : ''),
    'Réglages de l\'app : dépenses du quotidien prévues ' + e(S.daily.amount) + ' €/jour ; salaire ' + e(hPayIn(X.ad - 40, X.ad + 40) || S.pay.salary) + ' € vers le ' + (S.pay.day || '?') + ' ; opérations mensuelles : ' + ((S.monthly || []).filter(r => r.on).map(r => r.label + ' ' + e(r.amount) + ' le ' + r.day).join(', ') || 'aucune') + '.',
    'Sorties hors opérations mensuelles déclarées et virements entre comptes sur la période : ' + e(spend) + ' €, soit ' + e(Math.round(spend / days)) + ' € par jour.'];
  X.B.forEach(b => {
    const wk = []; for (let d = X.start - 1; d <= X.cov; d += 7) if (b.end[d] != null) wk.push(E.iso(d).slice(5) + ' ' + e(b.end[d]));
    L.push('', '### ' + b.n + (b.csv ? b.bal ? ' (relevé de soldes du jour' + (b.ops.some(o => o.l !== 'Variation du solde') ? ', avec opérations' : '') + ')' : ' (relevé d\'opérations, soldes calculés à rebours)' : ' (pas de relevé, gardé constant)'),
      'Début ' + e(b.first) + ' €, fin du relevé ' + e(b.last) + ' € ; première saisie ' + e(b.bal0) + ' €.' + (b.gap0 != null ? ' Écart veille / première saisie : ' + e(b.gap0) + ' €.' : '') + (b.short != null ? ' Le relevé s\'arrête le ' + E.iso(b.short) + '.' : '') + (b.ctrl ? ' Contrôle par les soldes du relevé : ' + b.ctrl.ok + '/' + b.ctrl.n + ' jours.' : ''),
      'Solde chaque semaine : ' + wk.join(' ; '),
      'Plus gros mouvements : ' + b.ops.slice().sort((x, y) => Math.abs(y.a) - Math.abs(x.a)).slice(0, 10).map(o => E.iso(o.d).slice(5) + ' ' + o.l + ' ' + e(o.a)).join(' ; '));
  });
  return L.join('\n');
}
async function rbAvis() {
  const R = ui.rb, X = rbCompute(); if (X.err) return; R.avisBusy = true; R.avisErr = ''; render();
  const schema = { type: 'object', properties: { verdict: { type: 'string', enum: ['coherent', 'a_verifier', 'incoherent'] }, resume: { type: 'string', description: '2 à 3 phrases' }, points: { type: 'array', items: { type: 'object', properties: { niveau: { type: 'string', enum: ['ok', 'attention'] }, texte: { type: 'string', description: 'Une phrase, chiffrée' } }, required: ['niveau', 'texte'] } } }, required: ['verdict', 'resume', 'points'] };
  try {
    const j = await aiTool('Vous relisez, avec du recul, des soldes bancaires passés reconstitués par l\'app Solde à partir de relevés CSV, juste avant que l\'utilisateur les ajoute à son historique. Dites si l\'ensemble est cohérent et signalez précisément ce qui paraît faux ou à vérifier : trous de couverture, sauts inexpliqués, écart avec la première saisie, mouvements qui se compensent entre comptes, salaire, solde négatif. Puis, en une phrase, ce que ces relevés disent du rythme de dépense comparé aux réglages. Ne classez pas les opérations en catégories. Français, vouvoiement, chiffres en euros, sans détour.', rbAvisText(X), 'avis_reconstitution', schema, 3000, AI_SONNET);
    R.avis = { v: j.verdict, r: j.resume || '', p: arrOf(j, 'points') };
  } catch (e) { R.avisErr = e.code ? aiErrText(e) : e.message || 'Avis impossible.'; }
  R.avisBusy = false; render();
}
function rbAvisCard(X) {
  if (!aiReady()) return ''; const R = ui.rb, est = Math.round(rbAvisText(X).length / 3.2 + 900);
  const head2 = `<div style="display:flex;align-items:center;gap:8px">${aiMark(16, '#C96442')}<strong class="grow" style="font-family:var(--cl-serif)">Prendre du recul</strong><span class="sub">Claude Sonnet</span></div>`;
  if (R.avisBusy) return `<div class="rb-f">${head2}${aiLoading('Claude Sonnet relit la reconstitution…')}</div>`;
  if (R.avis) { const V = { coherent: ['Cohérent', 'up'], a_verifier: ['À vérifier', 'warn-t'], incoherent: ['Incohérent', 'down'] }[R.avis.v] || ['Avis', '']; return `<div class="rb-f">${head2}<div class="${V[1]}" style="font-weight:700">${V[0]}</div><div style="font-size:14px;line-height:1.45">${esc(R.avis.r)}</div>${R.avis.p.map(x => `<div class="chk"><span class="chk-i ${x.niveau === 'ok' ? 'ok' : 'ko'}" aria-hidden="true">${x.niveau === 'ok' ? '✓' : '!'}</span><span>${esc(x.texte)}</span></div>`).join('')}<button class="link" data-a="rbAvisAsk" style="align-self:flex-start;font-size:13px">Redemander</button></div>`; }
  if (R.avisConfirm) return `<div class="rb-tok"><strong>Attention à la consommation de jetons</strong><div style="margin-top:4px">Claude Sonnet reçoit un résumé de la reconstitution (soldes par semaine, plus gros mouvements, réglages) : environ ${num(est, 0)} jetons envoyés, quelques centimes. Il ne reçoit pas tout le relevé.</div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px"><button class="link" data-a="rbAvisNo">Annuler</button><button class="btn pri" data-a="rbAvisGo">Envoyer à Claude Sonnet</button></div></div>`;
  return `<button class="row" data-a="rbAvisAsk" style="min-height:58px;gap:10px"><span class="ai-dot">${aiMark(16, '#fff')}</span><span class="grow">Prendre du recul avec Claude Sonnet<span class="sub">Un avis sur la cohérence de la reconstitution avant de valider${R.avisErr ? ' · ' + esc(R.avisErr) : ''}</span></span><span class="mut">›</span></button>`;
}
function rbSheet() {
  const R = ui.rb, bankOpt = v => `<option value="">Quel compte ?</option>${(S.banks || []).map(b => `<option value="${esc(b.name)}"${b.name === v ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}`;
  let body = '';
  if (R.step === 'files') {
    const need = R.files.filter(F => !F.known).length;
    body = `<div class="mut">Exportez le relevé de chaque compte en CSV depuis l'app ou le site de la banque, sur les 3 derniers mois au plus. L'app calcule vos soldes passés à rebours depuis votre première mise à jour (${(() => { const A = rbAnchor(); return A ? dm(A.i) + ' ' + E.parts(A.i).y + (hHm(A) ? ' ' + hHm(A) : '') : 'aucune pour l\'instant'; })()}). Rien n'est ajouté à partir de là : la période saisie à la main est exclue.</div>
${R.loading ? '<div class="mut">Lecture des fichiers…</div>' : `<label class="btn" style="display:inline-flex;align-items:center;align-self:flex-start">${R.files.length ? 'Ajouter un autre fichier' : 'Choisir les fichiers CSV'}<input class="vh" type="file" multiple accept=".csv,text/csv,text/comma-separated-values,text/plain,application/vnd.ms-excel" data-ch="rbfile"></label>`}
${R.files.map((F, k) => rbFileCard(F, k)).join('')}
${R.err ? `<div class="warn">${esc(R.err)}</div>` : ''}${aiDetails()}
${R.files.length ? (R.confirm ? `<div class="rb-tok"><strong>Attention à la consommation de jetons</strong><div style="margin-top:4px">${AI_NAME} va lire l'en-tête et une vingtaine de lignes de ${rbTodo().length > 1 ? 'chacun des ' + rbTodo().length + ' fichiers' : 'ce fichier'} pour comprendre les colonnes : environ ${num(rbEstimate(), 0)} jetons envoyés, le double si l'app doit lui redemander une fois parce que sa lecture ne colle pas. Les opérations elles-mêmes sont lues sur le téléphone. Ces lignes contiennent des opérations réelles (libellés, montants) et partent chez Anthropic avec votre clé.</div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px"><button class="link" data-a="rbNo">Annuler</button><button class="btn pri" data-a="rbGo">Envoyer à ${AI_NAME}</button></div></div>`
  : `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">${aiReady() ? `<button class="${rbReady() ? 'link' : 'btn pri'}" data-a="rbRead">${R.read ? 'Relire avec ' + AI_NAME : 'Lire les colonnes avec ' + AI_NAME}</button>` : R.files.some(F => !F.map) ? '<button class="btn" data-a="rbManual">Choisir les colonnes à la main</button>' : '<span></span>'}${rbReady() ? '<button class="btn pri" data-a="rbNext">Continuer</button>' : ''}</div>${!aiReady() && R.files.some(F => !F.known) ? `<div class="mut" style="font-size:12px">Sans clé API Claude, choisissez les colonnes vous-même.</div>` : ''}`) : ''}`;
  } else if (R.step === 'busy') body = aiLoading(AI_NAME + ' lit les colonnes…');
  else {
    const X = rbCompute(); if (X.err) body = `<div class="warn">${esc(X.err)}</div><button class="link" data-a="rbBack" style="align-self:flex-start">‹ Fichiers</button>`;
    else {
      const n = X.points.length, ok = X.B.every(b => R.ok[b.n] && b.short == null), tot = X.points.map(p => Object.values(p.bal).reduce((a, b) => a + b, 0));
      const W = 320, H = 70, mn = Math.min(...tot), mx = Math.max(...tot), xs = i => i / Math.max(1, tot.length - 1) * W, ys = v => H - 4 - (v - mn) / (mx - mn || 1) * (H - 10);
      const card = b => `<div class="rb-f"><div style="display:flex;align-items:center;gap:8px">${bankBadge(b.n, 22)}<strong class="grow">${esc(b.n)}</strong><span class="sub">${b.csv ? b.bal ? 'soldes du jour' : b.ops.length + ' opérations' : 'pas de relevé'}</span></div>
${b.csv && b.bal ? `<div class="sub">Soldes du jour : ${dm(X.start - 1)} : ${money(b.first)} → ${dm(b.cov)} : ${money(b.last)}${b.ops.some(o => o.l !== 'Variation du solde' && o.l !== 'Écart non détaillé') ? ' · opérations du jour lues' : ''}</div><div class="sub ${b.gap0 != null && Math.abs(b.gap0) <= 100 ? 'up' : 'warn-t'}">Contrôle : votre première saisie (${money(b.bal0)}, le ${dm(X.ad)}${hHm(X.A) ? ' ' + hHm(X.A) : ''}) ${b.gap0 == null ? (b.cov < X.ad - 1 ? 'ne peut pas être comparée : le relevé s\'arrête le ' + dm(b.cov) : 'sans solde la veille pour comparer') : Math.abs(b.gap0) <= 100 ? 'concorde avec le solde de la veille' : 'diffère de ' + signed(b.gap0) + ' du solde de la veille'}</div>
<details><summary class="mut" style="font-size:13px">Voir les variations</summary>${b.ops.slice().reverse().map(o => `<div class="row" style="min-height:30px;font-size:13px"><span class="mut" style="width:48px;flex:none">${dm(o.d)}</span><span class="grow">${money(b.end[o.d])}</span><span class="${tone(o.a)}">${signed(o.a)}</span></div>`).join('')}</details>` : b.csv ? `<div class="sub">${dm(X.start - 1)} : ${money(b.first)} → ${dm(X.ad - 1)} : ${money(b.last)} · première saisie ${money(b.bal0)}</div>
${b.short != null ? `<div class="warn" style="font-size:13px">Le relevé s'arrête le ${dm(b.short)} : il manque les opérations jusqu'au ${dm(X.ad)}, et le calcul à rebours depuis votre première saisie serait faux. Exportez-le jusqu'au ${dm(X.ad)}, ou utilisez un relevé avec le solde du jour.</div>` : ''}${b.ctrl ? `<div class="sub ${b.ctrl.ok === b.ctrl.n ? 'up' : 'warn-t'}">Contrôle avec les soldes du relevé : ${b.ctrl.ok} jour${b.ctrl.ok > 1 ? 's' : ''} sur ${b.ctrl.n} concordent</div>` : '<div class="sub">Le relevé n\'a pas de solde jour par jour : pas de contrôle automatique, vérifiez le solde de départ.</div>'}
${b.anchorOps.length ? `<label class="row" style="gap:10px;min-height:48px"><span class="grow" style="font-size:13.5px">${b.anchorOps.length > 1 ? 'Les ' + b.anchorOps.length + ' opérations' : 'L\'opération'} passée${b.anchorOps.length > 1 ? 's' : ''} le ${dm(X.ad)} (${b.anchorOps.map(o => signed(o.a)).join(', ')}) ${b.anchorOps.length > 1 ? 'étaient' : 'était'} déjà dans votre saisie de ${hHm(X.A) || 'ce jour-là'}</span><input class="sw" type="checkbox" role="switch" data-ch="rbSame" data-v="${esc(b.n)}" ${b.sameDay ? 'checked' : ''}></label>` : ''}
<details><summary class="mut" style="font-size:13px">Voir les opérations</summary>${b.ops.slice().reverse().map(o => `<div class="row" style="min-height:30px;font-size:13px"><span class="mut" style="width:48px;flex:none">${dm(o.d)}</span><span class="grow" style="word-break:break-word">${esc(o.l)}</span><span class="${tone(o.a)}">${signed(o.a)}</span></div>`).join('')}</details>` : `<div class="sub">Gardé à ${money(b.bal0)} sur toute la période, faute de relevé.</div>`}
<label class="row" style="gap:10px;min-height:48px"><span class="grow" style="font-size:13.5px;font-weight:600">${b.csv ? 'J\'ai vérifié ces montants' : 'J\'accepte un solde constant'}</span><input type="checkbox" data-ch="rbOk" data-v="${esc(b.n)}" ${R.ok[b.n] && b.short == null ? 'checked' : ''} ${b.short != null ? 'disabled' : ''} style="width:22px;height:22px"></label></div>`;
      body = `<div class="mut">Du ${dm(X.start - 1)} ${E.parts(X.start - 1).y} au ${dm(Math.min(X.cov, X.ad - 1))} : <strong>${n} soldes</strong> à ajouter, un par jour où un compte bouge, en fin de journée.</div>${X.cov < X.ad - 1 ? `<div class="rb-man" style="border-color:#B4560A">Les relevés s'arrêtent le ${dm(X.cov)} : du ${dm(X.cov + 1)} à votre première saisie (${dm(X.ad)}), rien n'est connu. Cet intervalle ne sera pas analysé dans l'historique.</div>` : ''}
<div class="rb-man">Exclu : à partir du ${dm(X.ad)}${hHm(X.A) ? ' ' + hHm(X.A) : ''}, vos ${X.nMan} saisie${X.nMan > 1 ? 's' : ''} à la main restent seules. Les relevés ne servent qu'avant.</div>
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde total reconstitué"><path d="${tot.map((v, i) => (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(v).toFixed(1)).join('')}" fill="none" stroke="#2236D9" stroke-width="2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/></svg>
${X.B.map(card).join('')}
${rbAvisCard(X)}
<div class="mut" style="font-size:12.5px">Avant d'ajouter, l'app enregistre une sauvegarde complète dans Téléchargements. Vous pourrez aussi tout retirer depuis cet écran.</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><button class="link" data-a="rbBack">‹ Fichiers</button><button class="btn pri" data-a="rbSave" ${ok ? '' : 'disabled'}>Sauvegarder puis ajouter</button></div>${ok ? '' : '<div class="mut" style="font-size:12px;text-align:right">Cochez chaque compte une fois vérifié.</div>'}`;
    }
  }
  const nRec = (S.log || []).filter(l => l.rec).length;
  return head('Reconstituer l\'historique') + `<div style="display:flex;gap:6px;align-items:center"><span class="hl-ex">test</span><span class="mut" style="font-size:12.5px">3 mois au plus · relevés CSV</span></div>${body}${nRec && R.step === 'files' ? `<button class="link" data-a="rbRemove" style="color:#C8261B;align-self:flex-start">${ui.rbArm ? 'Confirmer : retirer ' + nRec + ' soldes reconstitués' : 'Retirer l\'historique reconstitué (' + nRec + ' soldes)'}</button>` : ''}`;
}
/* lecture lancée tout de suite, champ vidé seulement après : sous Android, vider le champ avant peut couper l'accès aux fichiers */
const rbRead = f => new Promise((ok, ko) => { const rd = new FileReader(); rd.onload = () => ok(rd.result); rd.onerror = () => ko(rd.error || new Error('lecture impossible')); rd.readAsArrayBuffer(f); });
const rbReady = () => { const R = ui.rb; return R.files.length && R.files.every(F => F.map && F.bank && F.n > 0); };
function rbFileCard(F, k) {
  const ops = F.map ? rbOps(F) : [], n = ops.length, ds = ops.map(o => o.pd), M = F.map || {}, W = Math.max(...F.R.rows.slice(0, 30).map(r => r.length)), hdr = F.R.rows[Math.max(0, (Number(M.entete) || 1) - 1)] || [], ex = F.R.rows[Number(M.entete) || 1] || [];
  const opt = (v, none) => (none ? `<option value="-1"${ci(v) < 0 ? ' selected' : ''}>aucune</option>` : '') + Array.from({ length: W }, (_, j) => `<option value="${j}"${ci(v) === j ? ' selected' : ''}>${j + 1}${hdr[j] && Number(M.entete) ? ' · ' + esc(hdr[j].slice(0, 18)) : ''}${ex[j] ? ' « ' + esc(ex[j].slice(0, 16)) + ' »' : ''}</option>`).join('');
  const sel = (lab, f, none) => `<label class="lab" style="font-size:13px">${lab}<select class="in" style="max-width:62%" data-ch="rbCol" data-v="${k}|${f}">${opt(f === 'libelle' ? (M.libelle_cols || [])[0] : M[f], none)}</select></label>`;
  const bt = rbBalType(M), what = bt ? 'soldes du jour' : 'opérations';
  const status = !F.map ? '<span class="mut">colonnes pas encore lues</span>' : n ? `<span class="up">✓ ${n} ${what} ${bt ? 'lus' : 'lues'}</span>, du ${dm(Math.min(...ds))} au ${dm(Math.max(...ds))} ${E.parts(Math.max(...ds)).y}` : `<span class="warn-t">${bt ? 'Aucun solde lu' : 'Aucune opération lue'} : vérifiez les colonnes ci-dessous</span>`;
  return `<div class="rb-f"><div style="display:flex;justify-content:space-between;gap:8px"><span style="font-weight:600;word-break:break-all">${esc(F.name)}</span><button class="link" data-a="rbDrop" data-v="${k}" aria-label="Retirer">×</button></div>
<div class="sub">${F.R.lines.length} lignes · ${status}${F.ai ? ' · colonnes lues par ' + AI_NAME : F.known ? ' · format reconnu' : F.map ? ' · colonnes choisies à la main' : ''}${F.ai && F.vok === false ? ' · <span class="warn-t">ses exemples ne collent pas, vérifiez</span>' : ''}</div>
${n ? `<div class="rb-prev">${ops.slice(0, 3).map(o => `<div><span class="mut">${dm(o.pd)}</span> <span class="grow">${bt ? 'Solde du jour' : esc(o.l.slice(0, 34))}</span> <span class="${bt ? '' : tone(o.a)}">${bt ? money(o.bal) : signed(o.a)}</span></div>`).join('')}</div>` : ''}
<label class="lab" style="margin-top:2px">Compte<select class="in" data-ch="rbBank" data-v="${k}">${`<option value="">Quel compte ?</option>${(S.banks || []).map(b => `<option value="${esc(b.name)}"${b.name === F.bank ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}`}</select></label>
${F.map ? `<details${n ? '' : ' open'}><summary class="mut" style="font-size:13px">Colonnes</summary>
<label class="lab" style="font-size:13px">Le fichier contient<select class="in" data-ch="rbCol" data-v="${k}|type"><option value="operations"${bt ? '' : ' selected'}>Des opérations</option><option value="soldes"${bt ? ' selected' : ''}>Des soldes du jour</option></select></label>
<label class="lab" style="font-size:13px">Première ligne ${bt ? 'de solde' : 'd\'opération'}<input class="in" style="max-width:70px" inputmode="numeric" value="${(Number(M.entete) || 0) + 1}" data-ch="rbCol" data-v="${k}|entete"></label>
${sel(bt ? 'Date' : 'Date d\'opération', 'date_col')}<label class="lab" style="font-size:13px">Format<select class="in" data-ch="rbCol" data-v="${k}|date_format">${['JJ/MM/AAAA', 'AAAA-MM-JJ', 'MM/JJ/AAAA'].map(f => `<option${M.date_format === f ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
${bt ? sel('Solde', 'solde_col') : sel('Libellé', 'libelle') + sel('Montant', 'montant_col', true) + (ci(M.montant_col) < 0 ? sel('Débit', 'debit_col', true) + sel('Crédit', 'credit_col', true) : '')}
<label class="row" style="gap:10px;min-height:44px;font-size:13px"><span class="grow">Inverser les signes</span><input type="checkbox" data-ch="rbCol" data-v="${k}|flip" ${M.flip ? 'checked' : ''}></label></details>` : ''}</div>`;
}
async function rbFiles(el) {
  const list = Array.from(el.files || []), reads = list.map(f => rbRead(f).then(buf => ({ f, buf }), e => ({ f, e })));
  if (!list.length) { ui.rb.err = 'Aucun fichier reçu. Réessayez, ou choisissez les fichiers un par un.'; return render(); }
  ui.rb.loading = true; render(); const got = await Promise.all(reads); try { el.value = ''; } catch (e) {} ui.rb.loading = false; ui.rb.err = '';
  for (const { f, buf, e } of got) {
    if (e) { ui.rb.err = f.name + ' : ' + (e.message || 'lecture impossible'); continue; }
    let txt = new TextDecoder('utf-8').decode(buf); if (txt.includes('�')) txt = new TextDecoder('windows-1252').decode(buf);
    const R = csvRows(txt); if (R.lines.length < 2) { ui.rb.err = f.name + ' : fichier vide ou illisible.'; continue; }
    const kn = rbKnown(R), F = { name: f.name, R, map: kn, known: !!kn, bank: kn ? kn.banque : '' }; if (kn) F.n = rbOps(F).length; ui.rb.files.push(F);
  }
  render();
}
function rbPrompt(F, k) {
  const L = F.R.lines, idx = F.R.rows.slice(0, 8).map((r, n) => `L${n} : ` + r.map((c, j) => `[${j}]«${c.slice(0, 40)}»`).join(' ')).join('\n');
  return `### Fichier ${k} : ${F.name} (${L.length} lignes, séparateur « ${F.R.d === '\t' ? 'tabulation' : F.R.d} »)\nLignes brutes :\n` + L.slice(0, 20).map((x, n) => n + ' | ' + x.slice(0, 300)).join('\n') + (L.length > 20 ? '\n…\n' + L.slice(-2).map((x, n) => (L.length - 2 + n) + ' | ' + x.slice(0, 300)).join('\n') : '') + `\nCellules numérotées (les ${Math.min(8, L.length)} premières lignes) :\n` + idx;
}
async function rbAsk() {
  const R = ui.rb, todo = R.files.map((F, k) => ({ F, k })).filter(x => aiReady() || !x.F.known); R.step = 'busy'; ui.aiErr = ''; ui.aiRaw = ''; render();
  const item = { type: 'object', properties: { index: { type: 'integer' }, type: { type: 'string', enum: ['operations', 'soldes'], description: 'operations : une ligne par opération (date, libellé, montant) ; soldes : une ligne par jour avec le solde du compte' }, banque: { type: 'string', description: 'Un des comptes listés, ou vide' }, entete: { type: 'integer', description: 'Numéro de la première ligne d\'opération (lignes numérotées à partir de 0)' }, date_col: { type: 'integer', description: 'Colonne de la date d\'opération' }, date_format: { type: 'string', enum: ['JJ/MM/AAAA', 'AAAA-MM-JJ', 'MM/JJ/AAAA'] }, libelle_cols: { type: 'array', items: { type: 'integer' } }, montant_col: { type: 'integer', description: 'Colonne du montant signé ; -1 si débit et crédit sont dans deux colonnes' }, debit_col: { type: 'integer', description: '-1 si absent' }, credit_col: { type: 'integer', description: '-1 si absent' }, solde_col: { type: 'integer', description: 'Solde après chaque opération (ou solde du jour), -1 si absent ou toujours le même' }, ops_col: { type: 'integer', description: 'Type soldes : colonne listant les opérations du jour (« LIBELLÉ -12.34 | … »), -1 si absente' }, date_dans_libelle: { type: 'string', enum: ['aucune', 'JJ/MM', 'JJMMAA', 'JJ/MM/AA'] }, exemples: { type: 'array', description: 'Trois lignes d\'opération lues par vous, pour contrôle', items: { type: 'object', properties: { ligne: { type: 'integer' }, date: { type: 'string', description: 'AAAA-MM-JJ, date de la colonne date_col' }, montant: { type: 'number', description: 'Type operations : en euros, négatif pour un débit' }, solde: { type: 'number', description: 'Type soldes : solde du jour en euros' }, libelle: { type: 'string' } }, required: ['ligne', 'date'] } } }, required: ['index', 'type', 'entete', 'date_col', 'date_format', 'libelle_cols', 'montant_col', 'debit_col', 'credit_col', 'exemples'] };
  const schema = { type: 'object', properties: { fichiers: { type: 'array', items: item } }, required: ['fichiers'] };
  const sys = 'Vous décrivez la structure de relevés bancaires français exportés en CSV (LCL, Boursorama, etc.), pour qu\'une app les lise elle-même ligne à ligne. Certains fichiers listent des opérations (type operations), d\'autres donnent un solde par jour (type soldes : indiquez alors date_col et solde_col, montant_col = -1, et le solde dans les exemples). Une colonne de solde à côté des opérations reste un fichier d\'opérations. Les lignes et les colonnes sont numérotées à partir de 0, exactement comme dans « Cellules numérotées ». Prenez la date d\'opération, pas la date de valeur. Si les débits et crédits sont dans deux colonnes, montant_col = -1. Si le libellé contient la date réelle d\'achat par carte (« CB LECLERC 27/11 », « CARTE 271125 »), indiquez son format dans date_dans_libelle. Donnez trois exemples de lignes d\'opération lues par vous (de préférence un débit et un crédit). Pour banque, choisissez le compte de l\'utilisateur qui correspond, d\'après le nom du fichier ou le contenu.';
  const head0 = 'Comptes de l\'utilisateur : ' + (S.banks || []).map(b => b.name).join(', ') + '.\n\n';
  const apply = (j, list) => { const A2 = arrOf(j, 'fichiers'); list.forEach(({ F, k }, z) => { const m = A2.find(x => Number(x.index) === k) || A2[z]; if (!m) return; F.map = Object.assign({ debit_col: -1, credit_col: -1, solde_col: -1, ops_col: -1, date_dans_libelle: 'aucune', libelle_cols: [] }, m); if (m.type !== 'soldes') F.map.type = 'operations'; F.known = false; F.ai = true; if (m.banque && (S.banks || []).some(b => b.name === m.banque) && !F.userBank) F.bank = m.banque; }); };
  try {
    let j = await aiTool(sys, head0 + todo.map(({ F, k }) => rbPrompt(F, k)).join('\n\n'), 'lecture_csv', schema, 3000, AI_MODEL); apply(j, todo); let raw = JSON.stringify(j, null, 1);
    /* contrôle par l'app ; une seule relance de Claude avec ce qui ne colle pas */
    const bad = todo.map(x => Object.assign(x, { diag: x.F.map ? rbDiag(x.F) : 'Fichier ' + x.F.name + ' : non décrit.' })).filter(x => x.diag);
    if (bad.length) { j = await aiTool(sys, head0 + bad.map(({ F, k }) => rbPrompt(F, k) + '\nVotre première description : ' + JSON.stringify(F.map) + '\nRésultat : ' + bad.find(b => b.k === k).diag + '\nCorrigez la description.').join('\n\n'), 'lecture_csv', schema, 3000, AI_MODEL); apply(j, bad); bad.forEach(({ F }) => rbDiag(F)); raw += '\n--- relance ---\n' + JSON.stringify(j, null, 1); }
    ui.aiRaw = raw.slice(0, 6000); R.read = true;
  } catch (e) { R.err = e.code ? aiErrText(e) : e.message || 'Lecture impossible.'; }
  R.step = 'files'; render();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* désactivée (3.26.5) : ne fonctionne pas comme voulu ; RB_ON à true pour la réactiver */
  rbOpen: () => { if (!RB_ON) { ui.flash = 'Fonction désactivée pour l\'instant'; return; } ui.rb = { step: 'files', files: [], same: {}, ok: {}, err: '', confirm: false }; ui.rbArm = false; ui.aiRaw = ''; ui.sheet = 'rb'; },
  rbDrop: v => { ui.rb.files.splice(+v, 1); ui.rb.confirm = false; },
  rbRead: () => { const R = ui.rb; if (aiReady()) { R.confirm = true; return; } },
  rbManual: () => { ui.rb.files.forEach(F => { if (!F.map) { F.map = { type: 'operations', entete: 1, date_col: 0, date_format: rbFmt((F.R.rows[1] || [])[0] || ''), libelle_cols: [2], montant_col: 1, debit_col: -1, credit_col: -1, solde_col: -1, date_dans_libelle: 'aucune' }; F.n = rbOps(F).length; } }); },
  rbNext: () => { const R = ui.rb; if (!rbReady()) { R.err = 'Chaque fichier doit avoir un compte et des opérations lues.'; return; } R.err = ''; R.step = 'check'; },
  rbNo: () => { ui.rb.confirm = false; },
  rbAvisAsk: () => { ui.rb.avisConfirm = true; ui.rb.avis = null; },
  rbAvisNo: () => { ui.rb.avisConfirm = false; },
  rbAvisGo: () => { ui.rb.avisConfirm = false; rbAvis(); return true; },
  rbGo: () => { ui.rb.confirm = false; rbAsk(); return true; },
  rbBack: () => { ui.rb.step = 'files'; ui.rb.ok = {}; },
  rbSave: () => { const X = rbCompute(); if (X.err || !X.B.every(b => ui.rb.ok[b.n] && b.short == null)) return;
    const name = 'solde-sauvegarde-avant-reconstitution-' + E.iso(T()) + '.json', txt = JSON.stringify(S, null, 1); let where = '';
    try { if (BR && BR.saveFile) where = BR.saveFile(name, txt); else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); where = 'Téléchargements'; } } catch (e) { ui.rb.err = 'Sauvegarde impossible : rien n\'a été ajouté.'; ui.rb.step = 'files'; return; }
    const n = E.copy(S), batch = 'rb' + Date.now(), dly = X.A.dly != null ? X.A.dly : S.daily.amount;
    const add = X.points.map((p, z) => ({ i: p.d, at: new Date(E.iso(p.d) + 'T22:00:00').getTime(), est: 0, after: Object.values(p.bal).reduce((a, b) => a + b, 0), dly, rec: batch, ops: p.ops, banks: X.B.map(b => ({ name: b.n, before: z ? X.points[z - 1].bal[b.n] : p.bal[b.n], after: p.bal[b.n] })), done: [], late: [], early: [], pass: [] }));
    add.forEach(l => { l.est = l.after; });
    n.log = n.log.filter(l => !l.rec).concat(add).sort((a, b) => hTs(a) - hTs(b));
    auditSrc = 'Historique reconstitué'; ui.rb = null; commit(n, add.length + ' soldes ajoutés · sauvegarde dans ' + (where || 'Téléchargements')); return true; },
  rbRemove: () => { if (!ui.rbArm) { ui.rbArm = true; return; } ui.rbArm = false; const n = E.copy(S), k = n.log.filter(l => l.rec).length; n.log = n.log.filter(l => !l.rec); commit(n, k + ' soldes reconstitués retirés'); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  rbBank: (el, k) => { const F = ui.rb.files[+el.dataset.v]; F.bank = el.value; F.userBank = true; ui.rb.err = ''; return render(); },
  rbCol: (el, k) => { const [i, f] = el.dataset.v.split('|'), F = ui.rb.files[+i], M = F.map; if (f === 'flip') M.flip = el.checked; else if (f === 'entete') M.entete = Math.max(0, (parseInt(el.value, 10) || 1) - 1); else if (f === 'libelle') M.libelle_cols = [Number(el.value)]; else if (f === 'date_format' || f === 'type') M[f] = el.value; else M[f] = Number(el.value); if (f === 'type' && el.value === 'soldes' && ci(M.solde_col) < 0) M.solde_col = 1; F.known = false; F.ai = false; F.vok = null; F.n = rbOps(F).length; return render(); },
  rbSame: (el, k) => { ui.rb.same[el.dataset.v] = el.checked; ui.rb.ok[el.dataset.v] = false; ui.rb.avis = null; return render(); },
  rbOk: (el, k) => { ui.rb.ok[el.dataset.v] = el.checked; return render(); }
});
