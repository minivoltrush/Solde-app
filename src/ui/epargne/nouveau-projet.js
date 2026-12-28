/* Épargne · objectif d'épargne ou achat ? La feuille du choix (ui.sheet = 'pjkind'), avec le même livret en exemple des deux côtés, et la bascule en tête des
   deux formulaires (pjSwitch : projSheet et potNewSheet), à la création comme en modifiant.
   ui.form sert aux deux : name, date, noPots communs ; objectif : k (projet modifié), goal, accts ; achat : id (poche modifiée), a, sav, in, ico ; kind : 'sav' ou
   'buy', le formulaire en cours ('' : pas encore choisi). Basculer recopie le montant et le livret, et ne perd rien de ce qui est écrit de l'autre côté.
   Dépend de : projSheet, projSave (projets.js) ; potNewSheet, potSave, potOn, potSav, potE (poches.js) ; guideFirst, guideOpen (aide/guides-pas-a-pas.js).
   Règle : rien ne change avant « Enregistrer ». Un projet devenu poche (k gardé) est remplacé par elle, une poche devenue projet (id gardé) aussi ; aucun
   solde ne bouge. Les poches coupées (option), il n'y a que des objectifs : ni choix, ni bascule. */
const pjForm = o => Object.assign(nf(), { kind: '', name: '', goal: '', accts: [], date: '', noPots: false, id: null, ico: '', a: '', sav: '', in: '', back: null }, o);
/* la bascule ; depuis un virement (« + Poche »), seule une poche a un sens */
function pjSwitch() {
  const f = ui.form; if (!potOn() || f.back) return ''; const buy = f.kind === 'buy', p = buy && f.k !== undefined ? S.projects[f.k] : null, q = !buy && f.id ? E.potFind(S, f.id) : null, v = q ? E.potIn(S, q.id, T()) : 0;
  const say = p ? `En enregistrant, le projet « ${esc(p.name || 'Projet')} » devient cette poche.` : q ? `En enregistrant, la poche « ${esc(q.name)} » devient ce projet${v > 0 ? ' ; ses ' + potE(v) + ' restent sur le livret' : ''}.` : buy ? 'Une part d\'un livret, gardée pour cet achat.' : 'Tout l\'argent des comptes choisis compte.';
  return `<div class="pk-s"><div class="segs" role="group" aria-label="Objectif ou achat">${[['sav', 'Objectif d\'épargne'], ['buy', 'Achat']].map(([k, l]) => `<button class="seg${(k === 'buy') === buy ? ' on' : ''}" data-a="pjTo" data-v="${k}" aria-pressed="${(k === 'buy') === buy}">${l}</button>`).join('')}</div><div class="pk-w"><span>${say}</span><button class="link" data-a="pjWhat">Quelle différence ?</button></div></div>`;
}
/* le choix : le même livret, compté en entier ou pour une part */
function pjKindSheet() {
  const f = ui.form, card = (k, t, x, bar, l, r, end) => `<button class="pk-c${f.kind === k ? ' on' : ''}" data-a="pjTo" data-v="${k}"${f.kind ? ` aria-pressed="${f.kind === k}"` : ''}><span class="pk-t">${t}<i aria-hidden="true">›</i></span><span class="pk-x">${x}</span><span class="pk-b" aria-hidden="true">${bar}</span><span class="pk-l"><b>${l}</b><span>${r}</span></span><span class="pk-e">${end}</span></button>`;
  return head(f.kind ? 'Objectif ou achat ?' : 'Nouveau projet') + `<div class="pk-h">Exemple avec un livret de 5 000 €</div>
${card('sav', 'Un objectif d\'épargne', 'Faire grandir une somme : un apport, une réserve, des études.', '<i style="width:100%"></i>', 'Apport : 5 000 € sur 20 000 €', 'tout le livret compte', 'Une fois atteint, l\'app vous prévient. L\'argent reste placé.')}
${card('buy', 'Un achat', 'Mettre de côté pour une chose : un PC, un vélo, un canapé.', '<i style="width:12%"></i>', '💻 PC : 600 € sur 900 €', 'le reste, 4 400 €, est à part', 'Le jour venu, « C\'est acheté » : l\'argent revient sur votre compte.')}
<p class="mut pk-n">${f.kind ? 'Ce que vous avez déjà écrit est gardé.' : 'Un doute ? Vous pourrez passer de l\'un à l\'autre, sans rien retaper.'}</p>`;
}
/* le guide de ce formulaire : à la première création, ou parce qu'un guide était ouvert et qu'on vient de basculer */
function pjGuide() {
  const f = ui.form, buy = f.kind === 'buy', id = buy ? 'poche' : 'projet', on = ui.guide && GUIDES[ui.guide.id].first; if (on && ui.guide.id === id) return;
  if (f.id || f.k !== undefined || !(buy ? f.sav : (S.savings || []).length)) return;
  if (on) { const k = GUIDES[id].steps.findIndex(x => x.first); guideOpen(id, k); guideEnter(k); } else if (buy || !(S.projects || []).length) guideFirst(id);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  pjWhat: () => { ui.sheet = 'pjkind'; },
  /* v : 'sav' ou 'buy' */
  pjTo: v => {
    const f = ui.form, buy = v === 'buy', L = f.accts || (f.accts = []);
    if (f.kind && f.kind !== v) {
      if (buy) { f.a = String(f.goal || '').replace(/[,.]00$/, ''); if (!L.includes(f.sav)) f.sav = L.find(potSav) || f.sav; } else { f.goal = f.a; if (L.length < 2 && f.sav) f.accts = [f.sav]; }
    }
    if (buy && !potSav(f.sav)) f.sav = E.potHome(S, T()) || '';
    f.kind = v; f.error = ''; ui.projArm = false; ui.sheet = buy ? 'potnew' : 'proj'; pjGuide();
  }
});
