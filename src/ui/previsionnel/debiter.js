/* Prévisionnel · dépenses à débiter (faites, pas encore prélevées) et leur feuille.
   Règle : purement informatif, ni reste à vivre ni historique. */
/* À débiter : dépenses faites, pas encore prélevées. Purement informatif : ni reste à vivre, ni historique ; la prochaine saisie les verra une fois débitées.
   S.pend = [{ id, name, a, i (jour de la dépense), bank, done: { i } | null }] */
const pdPend = () => PV.pdPend(S), pdTot = () => PV.pdTot(S); /* calc/previsionnel.js */
function pendSheet() {
  const f = ui.form, x = f.id ? (S.pend || []).find(z => z.id === f.id) : null, chip = (v, l, extra) => `<button class="rv-pick${f.bank === v ? ' on' : ''}" data-a="formSet" data-k="bank" data-v="${esc(v)}" aria-pressed="${f.bank === v}">${extra || ''}${l}</button>`;
  return head(f.id ? 'À débiter' : 'Une dépense à débiter') + field('Pour quoi', 'p-name', 'name', 'text', 'placeholder="Restaurant, chèque" maxlength="40"') + amountBox('p-a', f.a, 'data-in="form" data-v="a" aria-label="Montant"', '', '−') + field('Payée le', 'p-i', 'i', 'date', `max="${E.iso(T())}"`) +
    (S.banks.length > 1 ? `<div class="rv-blk"><div class="rv-l">Sur quel compte</div><div class="rv-picks">${chip('', 'Peu importe')}${S.banks.map(b => chip(b.name, esc(b.name), bankBadge(b.name, 18))).join('')}</div></div>` : '') +
    (x ? x.done ? `<div class="rv-done"><strong>Débitée le ${dm(x.done.i)}</strong><button class="link" data-a="pendUndo" style="align-self:flex-start">Pas encore débitée, finalement</button></div>` : `<button class="btn" data-a="pendDone" style="align-self:flex-start">Elle est débitée</button>` : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div class="mut" style="font-size:12.5px">Simple rappel : rien n'est compté dans le reste à vivre. Une fois débitée, votre prochaine mise à jour des soldes l'inclut.</div><div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deletePend">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="savePend">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newPend: () => { ui.form = Object.assign(nf(), { name: '', a: '', i: E.iso(T()), bank: '' }); ui.sheet = 'pend'; },
  openPend: v => { const x = (S.pend || []).find(z => z.id === v); if (!x) return; ui.form = Object.assign(nf(), { id: x.id, name: x.name, a: plain(x.a), i: E.iso(x.i), bank: x.bank || '' }); ui.sheet = 'pend'; },
  savePend: () => { const f = ui.form, a = Math.abs(parse(f.a)), i = f.i ? E.toDay(f.i) : T(), name = (f.name || '').trim();
    if (!name) { f.error = 'Dites à quoi correspond cette dépense.'; return; } if (!(a > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= T())) { f.error = 'Indiquez une date passée.'; return; }
    const n = E.copy(S); n.pend = n.pend || []; const old = f.id ? n.pend.find(z => z.id === f.id) : null, x = { id: f.id || 'd' + Date.now(), name, a, i, bank: f.bank || '', done: old ? old.done : null };
    if (old) Object.assign(old, x); else n.pend.push(x); commit(n, f.id ? 'Dépense modifiée' : 'À débiter : hors reste à vivre'); return true; },
  pendDone: () => { const n = E.copy(S), x = (n.pend || []).find(z => z.id === ui.form.id); if (!x) return; x.done = { i: T() }; commit(n, x.name + ' débitée'); return true; },
  pendUndo: () => { const n = E.copy(S), x = (n.pend || []).find(z => z.id === ui.form.id); if (!x) return; x.done = null; commit(n, x.name + ' : de nouveau à débiter'); return true; },
  deletePend: () => { const n = E.copy(S), id = ui.form.id; n.pend = (n.pend || []).filter(z => z.id !== id); commit(n, 'Dépense supprimée'); return true; }
});
