/* IA · l'avis de Claude sur les abonnements et échéances (section de la vue « Abonnements et échéances »), à la demande.
   Dépend de : aiTool, aiF, aiErrText, aiTag, aiLoading, aiDetails (ia/ia.js), AI_SONNET, dayOf (ia/bourse.js), aboData (solde/abonnements.js).
   Règle : l'app calcule les montants, Claude les commente ; réponse gardée dans S.aboAI avec la signature des échéances. Activable à part
   (AI_FEATS 'abos'), et seulement si l'analyse des abonnements est active. */
const aboSig = D => D.L.map(a => a.id + ':' + a.year).join(',');
function aboAIHTML(D) {
  if (!featOn('abos') || !aiF('abos')) return '';
  const C = S.aboAI, sig = aboSig(D);
  let body;
  if (ui.aiAbo) body = aiLoading('Claude lit vos abonnements…');
  else if (C && C.points) body = `${C.resume ? `<p class="bl-s">${esc(C.resume)}</p>` : ''}${(e => e > 0 ? `<div class="ab-ecot">Jusqu'à <b>${blE(Math.round(e * 100))} par an</b> d'économies possibles, à vérifier.</div>` : '')(C.points.reduce((v, p) => v + p.economie_an, 0))}${C.points.map(p => { const a = p.echeance && D.L.find(x => x.label.toLowerCase() === p.echeance.toLowerCase()), tag = a ? `button class="ab-ai" data-a="aboOpen" data-v="${esc(a.id)}"` : 'div class="ab-ai"';
      return `<${tag}><span class="grow"><strong>${esc(p.titre)}</strong><span>${esc(p.texte)}</span></span>${p.economie_an > 0 ? `<span class="ab-eco">${blE(Math.round(p.economie_an * 100))}<small>par an possibles</small></span>` : ''}</${a ? 'button' : 'div'}>`; }).join('')}
<div class="ab-aif">${aiTag('Claude Sonnet')}<span>le ${dm(E.toDay(dayOf(C.t)))}${C.sig !== sig ? ', avant vos derniers changements' : ''}</span><button class="link" data-a="aboAI">Relancer</button></div>`;
  else body = `<p class="bl-s">Claude repère les doublons, les prix au-dessus des offres courantes, les hausses et les échéances qu'on oublie, et chiffre ce que vous pourriez économiser.</p><button class="btn ab-ask" data-a="aboAI">${aiMark(15)}Demander l'avis de Claude</button><div class="bl-sub">Envoie à Anthropic les libellés, montants et fréquences de vos abonnements, vos rentrées régulières et votre quotidien. Quelques centimes par avis.</div>`;
  return blW('L\'avis de Claude', body + (ui.aiAboErr ? `<div class="warn" style="margin-top:8px">${esc(ui.aiAboErr)}</div>${aiDetails()}` : ''));
}
async function aiAbos() {
  const D = aboData(); if (!D || ui.aiAbo) return; ui.aiAbo = true; ui.aiAboErr = ''; render();
  const FQ = { 1: 'mensuelle', 3: 'trimestrielle', 6: 'semestrielle', 12: 'annuelle' }, eur = c => Math.round(c) / 100;
  const sys = 'Vous analysez les abonnements d\'un particulier en France (musique, vidéo, forfait mobile, box internet, stockage en ligne, salle de sport, presse, logiciels…), dans son application de budget ; le loyer, les charges, les assurances et les crédits en sont écartés. L\'app a déjà calculé les montants : servez-vous-en, ne les recalculez pas. '
    + 'Cherchez ce qui peut vraiment lui servir : deux abonnements qui font doublon (deux services de musique ou de vidéo, deux forfaits, un stockage en ligne déjà inclus dans un autre abonnement), '
    + 'un prix nettement au-dessus des offres courantes en France aujourd\'hui, une hausse de prix récente, un abonnement annuel qui pèse sans qu\'on y pense, '
    + 'et les leviers concrets (offre annuelle ou familiale moins chère, forfait sans engagement, résiliation en trois clics obligatoire en France depuis 2023). '
    + 'Chiffrez une économie annuelle plausible et prudente quand c\'est possible, 0 sinon : ce sont des ordres de grandeur, et vous ne connaissez pas le détail des contrats, dites « à vérifier » quand il le faut. '
    + 'Écrivez en français, au vouvoiement, sobrement, sans morale ni emoji. Trois à six points, du plus utile au moins utile ; si tout semble raisonnable, dites-le en un seul point.';
  const usr = JSON.stringify({ date: E.iso(D.t), rentrees_regulieres_par_an_eur: eur(D.inc), quotidien_par_jour_eur: S.daily.on ? eur(S.daily.amount) : null,
    abonnements: D.L.map(a => ({ libelle: a.label, frequence: FQ[a.every] || 'tous les ' + a.every + ' mois', montant_eur: eur(a.next ? a.next.a : a.month), par_an_eur: eur(a.year), depuis: a.since != null ? E.iso(a.since) : null,
      prix: a.steps.length > 1 ? a.steps.map(s => ({ depuis: s.i ? E.iso(s.i) : 'début', montant_eur: eur(s.a) })) : undefined })) });
  const schema = { type: 'object', properties: { resume: { type: 'string', description: 'une phrase de synthèse, 160 caractères maximum' },
    points: { type: 'array', items: { type: 'object', properties: { echeance: { type: 'string', description: 'libellé exact de l\'abonnement concerné, tel que reçu ; vide si le point en concerne plusieurs ou aucune' }, titre: { type: 'string', description: '50 caractères maximum' }, texte: { type: 'string', description: 'deux phrases au plus, 240 caractères maximum' }, economie_an: { type: 'number', description: 'économie annuelle possible en euros, 0 si aucune' } }, required: ['titre', 'texte', 'economie_an'] } } }, required: ['resume', 'points'] };
  try {
    const j = await aiTool(sys, usr, 'avis', schema, 3000, AI_SONNET);
    const P = arrOf(j, 'points').filter(p => p && p.titre).slice(0, 6).map(p => ({ echeance: String(p.echeance || ''), titre: String(p.titre), texte: String(p.texte || ''), economie_an: Math.max(0, Number(p.economie_an) || 0) }));
    if (!P.length) throw new Error('Réponse vide');
    S.aboAI = { t: Date.now(), sig: aboSig(D), resume: String(j.resume || ''), points: P }; save();
  } catch (e) { ui.aiAboErr = aiErrText(e); }
  ui.aiAbo = false; render();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aboAI: () => { aiAbos(); return true; }
});
