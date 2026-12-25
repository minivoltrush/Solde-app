/* Prévisionnel · sommes à recevoir : montant sûr, environ ou fourchette, échéance floue ; « C'était… ? » sur une hausse inexpliquée ; feuille.
   Dépend de : historique (hSpend, hChain), formats.
   Règle : jamais dans le reste à vivre ; une fois reçue, la somme compte comme opération passée dans l'historique. */
/* À recevoir : sommes dues (remboursement, prime décalée), montant sûr, approximatif ou en fourchette, échéance floue.
   Les règles de calcul sont dans calc/previsionnel.js (PV) ; ici, les mêmes noms appliqués à S et à aujourd'hui, et le texte affiché. */
const rvPend = () => PV.rvPend(S);
const rvMid = PV.rvMid;
const rvAmt = r => r.mode === 'range' ? money(r.lo) + ' à ' + money(r.hi) : (r.mode === 'about' ? '≈ ' : '') + money(r.a);
const rvLate = r => PV.rvLate(r, T());
const rvDueTxt = r => { if (r.due === 'none' || r.dueI == null) return 'Échéance inconnue'; const p = E.parts(r.dueI), y = p.y !== E.parts(T()).y ? ' ' + p.y : ''; return r.due === 'year' ? 'D\'ici la fin de l\'année' + y : 'D\'ici fin ' + MOIS_L[p.m] + y; };
const rvTot = () => PV.rvTot(S, T());
const rvFit = PV.rvFit, rvMatch = PV.rvMatch;
/* hausse inexpliquée : le solde a monté sans opération prévue, ou un écart positif proche d'une somme attendue */
const rvRise = c => !!c && c.tot != null && !c.err && !c.rec && !c.gap && !!c.prev && rvPend().length > 0 && (hSpend(c) < -500 || (c.ord >= 1000 && rvPend().some(r => rvMatch(r, c.ord))));
function rvAsk(c, home) {
  if (!rvRise(c)) return ''; const x = Math.max(0, Math.round(c.ord)), P = rvPend().slice().sort((a, b) => (rvMatch(b, x) - rvMatch(a, x)) || Math.abs(rvMid(a) - x) - Math.abs(rvMid(b) - x));
  return `<div class="rv-ask${home ? ' home' : ''}"><div class="rv-q">${home ? `<strong>${money(x)} de plus que prévu</strong> depuis la saisie du ${dm(c.prev.l.i)}${hHm(c.prev.l) ? ' ' + hHm(c.prev.l) : ''}. C'était…` : 'Une somme attendue ? C\'était…'}</div><div class="rv-chips">${P.map(r => `<button class="rv-chip${rvMatch(r, x) ? ' fit' : ''}" data-a="rvGot" data-v="${esc(r.id)}:${c.k}"><span>${esc(r.name)}</span><span class="rv-chip-a">${rvAmt(r)}</span></button>`).join('')}${home ? `<button class="rv-chip no" data-a="rvNo" data-v="${c.k}">Rien de tout ça</button>` : ''}</div></div>`;
}
function recvSheet() {
  const f = ui.form, r = f.id ? (S.recv || []).find(x => x.id === f.id) : null, P = E.parts(T());
  const seg = (k, L) => `<div class="segs">${L.map(([v, l]) => `<button class="seg${f[k] === v ? ' on' : ''}" data-a="formSet" data-k="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}</button>`).join('')}</div>`;
  const months = Array.from({ length: 12 }, (_, k) => { const y = P.y + Math.floor((P.m + k) / 12), m = (P.m + k) % 12; return [y + '-' + String(m + 1).padStart(2, '0'), MOIS[m] + (y !== P.y && (m === 0 || k === 0) ? ' ' + y : '')]; });
  const chip = (k, v, l, extra) => `<button class="rv-pick${f[k] === v ? ' on' : ''}" data-a="formSet" data-k="${k}" data-v="${esc(v)}" aria-pressed="${f[k] === v}">${extra || ''}${l}</button>`;
  const amt = f.mode === 'range' ? `<div class="rv-range"><div><div class="mut">Au moins</div>${amountBox('r-lo', f.lo, 'data-in="form" data-v="lo" aria-label="Au moins"', 'slim plus', '+')}</div><div><div class="mut">Au plus</div>${amountBox('r-hi', f.hi, 'data-in="form" data-v="hi" aria-label="Au plus"', 'slim plus', '+')}</div></div>` : amountBox('r-a', f.a, 'data-in="form" data-v="a" aria-label="Montant"', 'plus', f.mode === 'about' ? '≈' : '+');
  const got = !r ? '' : r.got ? `<div class="rv-done"><div><strong>Reçue le ${dm(r.got.i)}</strong><span class="sub">Comptée comme opération passée dans l'historique des soldes.</span></div>${amountBox('r-ga', f.ga, 'data-in="form" data-v="ga" aria-label="Montant reçu"', 'slim plus', '+')}<button class="link" data-a="recvUndo" style="align-self:flex-start">Pas encore reçue, finalement</button></div>`
    : f.gotOpen ? `<div class="rv-done"><strong>Marquer comme reçue</strong>${amountBox('r-ga', f.ga, 'data-in="form" data-v="ga" aria-label="Montant reçu"', 'slim plus', '+')}${field('Arrivée le', 'r-gd', 'gd', 'date', `max="${E.iso(T())}"`)}<button class="btn pri" data-a="recvGot" style="align-self:flex-start">Valider la réception</button></div>`
    : `<button class="row" data-a="formSet" data-k="gotOpen" data-v="1" style="min-height:48px"><span class="grow">Elle est arrivée ?<span class="sub">À défaut, l'app vous le proposera quand votre solde montera sans raison.</span></span><span class="mut">›</span></button>`;
  return head(f.id ? 'À recevoir' : 'Une somme à recevoir') + field('Pour quoi', 'r-name', 'name', 'text', 'placeholder="Remboursement TCO" maxlength="40"') +
    `<div class="rv-blk"><div class="rv-l">Montant</div>${seg('mode', [['sure', 'Sûr'], ['about', 'Environ'], ['range', 'Fourchette']])}${amt}</div>` +
    `<div class="rv-blk"><div class="rv-l">Échéance</div>${seg('due', [['month', 'Ce mois-ci'], ['by', 'D\'ici…'], ['year', 'Fin d\'année'], ['none', 'Inconnue']])}${f.due === 'by' ? `<div class="rv-picks">${months.map(([v, l]) => chip('dueM', v, l)).join('')}</div>` : ''}<div class="sub">${f.due === 'none' ? 'Aucune relance.' : 'Une relance dans la notification du jour si rien n\'est arrivé à l\'échéance.'}</div></div>` +
    (S.banks.length > 1 ? `<div class="rv-blk"><div class="rv-l">Sur quel compte</div><div class="rv-picks">${chip('bank', '', 'Peu importe')}${S.banks.map(b => chip('bank', b.name, esc(b.name), bankBadge(b.name, 18))).join('')}</div></div>` : '') +
    got + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
    `<div class="mut" style="font-size:12.5px">Rien n'est compté dans votre reste à vivre avant l'arrivée de la somme.</div><div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteRecv">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveRecv">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newRecv: () => { const P = E.parts(T()), y = P.y + Math.floor((P.m + 1) / 12), m = (P.m + 1) % 12; ui.form = Object.assign(nf(), { name: '', mode: 'about', a: '', lo: '', hi: '', due: 'none', dueM: y + '-' + String(m + 1).padStart(2, '0'), bank: '' }); ui.sheet = 'recv'; },
  openRecv: v => { const r = (S.recv || []).find(x => x.id === v); if (!r) return; const p = r.dueI != null ? E.parts(r.dueI) : E.parts(T() + 31); ui.form = Object.assign(nf(), { id: r.id, name: r.name, mode: r.mode, a: r.a ? plain(r.a) : '', lo: r.lo ? plain(r.lo) : '', hi: r.hi ? plain(r.hi) : '', due: r.due, dueM: p.y + '-' + String(p.m + 1).padStart(2, '0'), bank: r.bank || '', ga: plain(r.got ? r.got.a : rvMid(r)), gd: E.iso(T()) }); ui.sheet = 'recv'; },
  goRecv: () => { ui.tab = 'settings'; ui.sub = 'trips'; ui.view = null; window.scrollTo(0, 0); },
  saveRecv: () => {
    const f = ui.form, a = parse(f.a), lo = parse(f.lo), hi = parse(f.hi), P = E.parts(T()), name = (f.name || '').trim();
    if (!name) { f.error = 'Dites à quoi correspond cette somme.'; return; }
    if (f.mode === 'range') { if (!(lo > 0) || !(hi > lo)) { f.error = 'Indiquez une fourchette : au moins, puis au plus.'; return; } } else if (!(a > 0)) { f.error = 'Indiquez un montant.'; return; }
    const end = (y, m) => E.monthDay(y, m + 1, 1) - 1, [dy, dmo] = String(f.dueM || '').split('-').map(Number);
    const dueI = f.due === 'month' ? end(P.y, P.m) : f.due === 'year' ? end(P.y, 11) : f.due === 'by' && dy ? end(dy, dmo - 1) : null;
    const n = E.copy(S); n.recv = n.recv || []; const old = f.id ? n.recv.find(x => x.id === f.id) : null;
    const r = { id: f.id || 'r' + Date.now(), name, mode: f.mode, a: f.mode === 'range' ? null : a, lo: f.mode === 'range' ? lo : null, hi: f.mode === 'range' ? hi : null, due: f.due, dueI, bank: f.bank || '', got: old ? old.got : null };
    if (r.got && parse(f.ga) > 0) r.got = Object.assign({}, r.got, { a: parse(f.ga) });
    if (old) Object.assign(old, r); else n.recv.push(r); commit(n, f.id ? 'Somme à recevoir modifiée' : 'Ajoutée à recevoir : hors reste à vivre'); return true;
  },
  deleteRecv: () => { const n = E.copy(S), id = ui.form.id; n.recv = (n.recv || []).filter(x => x.id !== id); commit(n, 'Somme à recevoir supprimée'); return true; },
  recvGot: () => { const f = ui.form, a = parse(f.ga), i = f.gd ? E.toDay(f.gd) : NaN; if (!(a > 0)) { f.error = 'Indiquez le montant reçu.'; return; } if (!(i <= T())) { f.error = 'Indiquez une date passée.'; return; }
    const n = E.copy(S), r = n.recv.find(x => x.id === f.id); r.got = { t: i === T() ? Date.now() : new Date(E.iso(i) + 'T12:00:00').getTime(), a, i }; commit(n, r.name + ' reçue : ' + fmt(a)); return true; },
  recvUndo: () => { const n = E.copy(S), r = n.recv.find(x => x.id === ui.form.id); r.got = null; commit(n, r.name + ' : de nouveau attendue'); return true; },
  rvGot: v => { const [id, k] = String(v).split(':'), c = hChain().find(z => String(z.k) === k), n = E.copy(S), r = (n.recv || []).find(x => x.id === id); if (!c || !r) return; const a = rvFit(r, Math.max(0, Math.round(c.ord)));
    r.got = { t: hTs(c.l) - 60000, a, i: c.l.i }; commit(n, r.name + ' reçue : ' + fmt(a) + ', comptée dans l\'historique'); return true; },
  rvNo: v => { const n = E.copy(S); if (n.log[+v]) n.log[+v].rq = 1; commit(n, ''); return true; }
});
