/* IA · dépense du quotidien : l'app calcule les jours complets et une fourchette, Claude Haiku choisit dedans.
   Dépend de : dailyStats (calc/history.js), aiTool.
   Règle : au plus un calcul par jour, température 0, montant borné par la fourchette. */
/* Dépense du quotidien : l'app fait le calcul (jours complets, règles fixes), Claude Haiku ne fait que choisir dans une fourchette et expliquer.
   Les jours retenus et la fourchette viennent de dailyStats (calc/history.js). */
async function aiDaily(force) {
  if (!aiF('daily') || !S.daily.on || ui.aiBusy) return null; const I = dailyStats(); if (!I) return null;
  const C = S.daily.ai; if (!force && C && C.sig && C.sig.slice(0, 10) === E.iso(T())) return null;
  ui.aiBusy = true; ui.aiErr = ''; render();
  const e = c => Math.round(c) / 100, J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const sys = 'Vous fixez le montant par jour des dépenses courantes d\'une personne (courses, repas, sorties). Les calculs sont déjà faits par l\'app, ne les refaites pas : vous recevez la dépense de chaque jour complet (hors loyer, abonnements et autres opérations prévues), la médiane, la moyenne réduite (10 % extrêmes retirés), la moyenne des 7 derniers jours et une proposition calculée. Choisissez un montant entre ' + e(I.lo) + ' et ' + e(I.hi) + ' euros. Gardez la proposition sauf raison nette visible dans les jours (tendance récente, semaine inhabituelle) et dites-le. Vouvoyez, une phrase.';
  const usr = JSON.stringify({ montant_actuel: e(S.daily.amount), proposition_calculee: e(I.prop), mediane: e(I.med), moyenne_reduite: e(I.trim), moyenne_7_derniers_jours: e(I.rec), jours: I.ok.map(d => ({ jour: E.iso(d.i) + ' ' + J[(d.i + 4) % 7], depense: e(d.v) })), jours_ecartes_hausse_inexpliquee: I.ex });
  try {
    const j = await aiTool(sys, usr, 'estimation', { type: 'object', properties: { par_jour: { type: 'number', description: 'euros par jour' }, confiance: { type: 'string', enum: ['faible', 'moyenne', 'bonne'] }, explication: { type: 'string', description: 'une phrase, vouvoiement, 150 caractères maximum' } }, required: ['par_jour', 'confiance', 'explication'] }, 400, null, { temperature: 0 });
    let v = Math.round(Number(j.par_jour) * 2) * 50; if (!(v >= 0)) throw new Error('Montant illisible'); v = Math.min(I.hi, Math.max(I.lo, v));
    S.daily.ai = { v, conf: ['faible', 'moyenne', 'bonne'].includes(j.confiance) ? j.confiance : 'moyenne', why: String(j.explication || '').slice(0, 200), ex: I.ex.slice(0, 6), t: Date.now(), sig: I.sig, days: I.days, n: I.n, prop: I.prop };
    ui.aiBusy = false;
    if (S.daily.auto !== false && Math.abs(v - S.daily.amount) >= 50) { S.daily.amount = v; ui.flash = 'AI:' + AI_NAME + ' a ajusté vos dépenses du quotidien à ' + fmt(v) + ' par jour'; }
    save(); render(); return S.daily.ai;
  } catch (e2) { ui.aiBusy = false; ui.aiErr = aiErrText(e2); render(); return null; }
}
/* Après une mise à jour de soldes : Haiku si l'IA est active, sinon le calcul simple */
function dailyAfterUpdate(msg) {
  if (aiF('daily') && S.daily.on && S.daily.auto !== false && dailyStats()) { aiDaily(false).then(r => { if (!r && ui.aiErr) { const ad = autoDaily(); if (ad) { ui.flash = 'Dépenses du quotidien ajustées à ' + fmt(ad.v) + ' par jour (calcul simple, IA indisponible)'; render(); } } }); return null; }
  const ad = autoDaily(); if (ad) { msg = [msg, ui.etSaid].filter(Boolean).join(' · '); ui.flash = (msg ? msg + ' · d' : 'D') + 'épenses du quotidien ajustées à ' + fmt(ad.v) + ' par jour'; render(); } return ad;
}
function dailyAiCard(local) {
  if (!aiAvail()) return '';
  if (!aiF('daily')) return aiHint() || netAll() ? '' : `<button class="row" data-a="sub" data-v="ai" style="min-height:52px;gap:10px"><span class="ai-invite" style="display:grid">${aiIco(22)}</span><span class="grow" style="font-family:var(--cl-serif);font-size:15.5px">Confier ce calcul à ${AI_NAME}<span class="sub">Avec votre clé API, gardée sur ce téléphone</span></span><span class="mut">›</span></button>`;
  const A = S.daily.ai, I = dailyStats();
  let inner;
  if (ui.aiBusy) inner = aiLoading(AI_NAME + ' lit vos mises à jour…');
  else if (A) inner = `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:30px">${fmt(A.v)}</span><span class="mut">par jour · confiance ${A.conf}</span>${A.v !== S.daily.amount ? `<button class="btn" data-a="useDailyEst" data-v="${A.v}" style="margin-left:auto">Utiliser</button>` : '<span class="up" style="margin-left:auto">✓ appliqué</span>'}</div>${A.why ? `<div class="ai-why">${esc(A.why)}</div>` : ''}<div class="mut" style="font-size:12px">${A.n} jours complets sur ${A.days}${A.ex.length ? ' · ' + A.ex.length + ' jour' + (A.ex.length > 1 ? 's' : '') + ' de rentrée probable écarté' + (A.ex.length > 1 ? 's' : '') : ''}${A.prop != null && A.prop !== A.v ? ' · calcul : ' + fmt(A.prop) : ''}${local ? ' · calcul simple : ' + fmt(local.v) : ''}</div>`;
  else inner = I ? `<div class="mut">Pas encore d'estimation.</div>` : `<div class="mut">Mettez vos soldes à jour 2 ou 3 fois par semaine pendant une à deux semaines.</div>`;
  return `<div class="ai-card"><div style="display:flex;align-items:center;gap:8px">${aiTag()}<span class="grow"></span>${I && !ui.aiBusy ? '<button class="link" data-a="aiDaily" style="font-size:13px">Recalculer</button>' : ''}</div>${inner}${ui.aiErr ? `<div class="warn" style="font-size:13px">${esc(ui.aiErr)}</div>${aiDetails()}` : ''}</div>`;
}
