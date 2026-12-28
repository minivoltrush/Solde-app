/* Aide · visite guidée de l'accueil, bulle par bulle, depuis l'Aide (TOUR, coach). Le premier lancement, lui, ouvre le guide « echeance » (guides.js).
   Dépend de : ui.coach, l'écran d'accueil (sélecteurs des éléments montrés). */
const TOUR = [
  ['#c-rav', 'Votre reste à vivre', 'Ce qu\'il reste d\'ici la paie, une fois vos opérations prévues déduites. Touchez-le pour voir le calcul pas à pas.'],
  ['#c-day', 'Par jour', 'Le même montant réparti sur les jours restants. La règle le compare à votre dépense prévue et à votre rythme réel.'],
  ['#chart', 'La courbe', 'Glissez le doigt dessus pour lire votre solde prévu à chaque date.'],
  ['[data-a=openUpdate]', 'Mettez à jour', 'Quand vous consultez vos banques, recopiez les soldes ici : le calcul repart de vrais chiffres.'],
  ['.fab', 'Un imprévu ?', 'Une grosse dépense ou une rentrée à venir s\'ajoute avec +. Pas les petits achats.'],
  ['.tab[data-v=savings]', 'Épargne', 'Vos livrets : plafonds, taux et intérêts de l\'année. Ils n\'entrent pas dans le reste à vivre.'],
  ['.tab[data-v=invest]', 'Bourse', 'Vos ETF et actions : cours, courbe, alertes. Facultatif.'],
  ['.tab[data-v=budget]', 'Ce qui revient chaque mois', 'Loyer, abonnements, remboursements : ils s\'ajoutent avec +, et se retrouvent dans Budget. On en ajoute un ?']];
function coach() {
  let el = document.getElementById('coach');
  if (ui.coach === null || !S || ui.tab !== 'home' || ui.sheet) { if (el) el.remove(); return; }
  const [sel, title, text] = TOUR[ui.coach], target = document.querySelector(sel);
  if (!target) { ui.coach = null; return; }
  if (!el) { el = document.createElement('div'); el.id = 'coach'; document.body.appendChild(el); }
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
  requestAnimationFrame(() => {
    const r = target.getBoundingClientRect(), pad = 6, below = r.top < innerHeight / 2, last = ui.coach === TOUR.length - 1;
    el.innerHTML = `<div class="hole" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div>
<div class="tip glass" role="dialog" aria-live="polite" style="${below ? 'top:' + Math.min(r.bottom + 14, innerHeight - 190) : 'bottom:' + Math.max(innerHeight - r.top + 14, 20)}px"><div class="mut" style="font-size:12px">${ui.coach + 1} sur ${TOUR.length}</div><div style="font-size:17px;font-weight:700;margin:2px 0 4px">${title}</div><div style="font-size:14px;line-height:1.4">${text}</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px"><button class="link" data-a="tourEnd">Passer</button><button class="btn pri" data-a="${last ? 'tourGo' : 'tourNext'}">${last ? 'Montrez-moi' : 'Suivant'}</button></div></div>`;
  });
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  tourNext: () => { ui.coach++; },
  tourEnd: () => { ui.coach = null; S.settings.toured = true; save(); },
  tourGo: () => { ui.coach = null; S.settings.toured = true; save(); A.guideStart('echeance'); },
  replayTour: () => { ui.tab = 'home'; ui.sub = ''; ui.coach = 0; window.scrollTo(0, 0); },
  showGuide: () => { S.settings.guide = true; save(); ui.tab = 'home'; ui.sub = ''; },
  guideOff: () => { S.settings.guide = false; save(); }
});
