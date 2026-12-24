/* Patrimoine · dates marquantes (option « marks », coupée au départ) : un point discret sur la courbe au jour d'un changement (nouveau
   travail, déménagement, gros achat), une ligne grise dessous, et une feuille qui compare votre rythme avant et depuis.
   Dépend de : E.markPace, E.markSpot (calc/dates-marquantes.js), E.yearLiv, E.yearInv, E.trackDay, E.stepAt, patriData, avUcAt, head, field, blE.
   Règle : sur la courbe du patrimoine et nulle part ailleurs ; aucun nom écrit dessus, il se lit sous le doigt ou sur la ligne grise. */
const dqOn = () => !!S.settings.marks;
const dqList = () => (Array.isArray(S.marks) ? S.marks : []).filter(m => m && Number.isInteger(m.i)).sort((a, b) => a.i - b.i);
const dqD = i => { const y = E.parts(i).y; return dm(i) + (y === E.parts(T()).y ? '' : ' ' + y); };
const dqE = v => (v < 0 ? '−' : '+') + blE(Math.abs(v)) + ' par mois';
/* le patrimoine au soir de chaque jour d'une liste croissante, compté comme la courbe ; null tant que des cours manquent */
function dqVals(D) {
  const t = T(), cache = S.invest.cache || {}, inv = S.invest.holdings.length > 0, CH = (S.collect && S.collect.hist) || [];
  return L => {
    if (inv && !clSyms().every(s => clOf(s))) return null;
    const B = E.yearLiv(S, L, t, avUcAt).concat(inv ? E.yearInv(S, L, clLoad(), c => fx(c), envOf, h => (cache[h.sym] || {}).price || 0).items : []);
    return L.map((d, k) => (D.p.noCpt ? 0 : d >= t ? D.cpt : E.stepAt(S.history, d)) + B.reduce((s, x) => s + x.v[k], 0) + (D.col ? E.stepAt(CH, d) : 0));
  };
}
/* le premier jour où tout ce qui compte est suivi : la règle de la zone hachurée de la courbe ; null tant que des cours manquent */
function dqBase(D, vals) {
  const t = T(), F = (D.p.noCpt || !S.history.length ? [] : [{ l: 'cpt', from: S.history[0].i, sure: true }]).concat(D.liv.filter(x => x.a.start).map(x => ({ l: 's:' + x.a.id, from: x.a.start.i })));
  if (!F.length) return Math.min(t, ...S.invest.holdings.flatMap(h => (h.orders || []).map(o => o.i)));
  const days = [...new Set(F.flatMap(b => [b.from - 1, b.from]).concat(t))].sort((a, b) => a - b), tot = vals(days); if (!tot) return null;
  const liv = E.yearLiv(S, days, t, avUcAt); F.forEach(b => { b.V = b.sure ? days.map(d => d >= t ? D.cpt : E.stepAt(S.history, d)) : (liv.find(x => x.id === b.l) || { v: [] }).v; });
  return days[E.trackDay(days, tot, F).k || 1];
}
function dqPace(D, m) { const vals = dqVals(D), b = dqBase(D, vals); return b == null ? null : E.markPace(m.i, b, T(), vals); }
/* les points de la courbe : { k : rang, v, l } pour les dates montrées, jamais dans la zone pas encore suivie */
const dqSpots = (Z, tot, K) => dqOn() ? dqList().map(m => { const s = E.markSpot(Z.days, tot, m.i); return s && s.k >= (K && K.k || 0) ? Object.assign(s, { l: m.l }) : null; }).filter(Boolean) : [];
const dqDots = (P, n, Y) => P.map(p => `<i class="dq-d" style="left:${(p.k / (n - 1) * 100).toFixed(2)}%;top:${Y(p.v).toFixed(1)}px"></i>`).join('');
/* la ligne grise sous la courbe : la dernière date, et ce qu'elle a changé */
function dqLine(D) {
  if (!dqOn()) return ''; const L = dqList(), m = L[L.length - 1], b = (v, x) => `<button class="dq-l" data-a="dqOpen" data-v="${esc(v)}"><span class="grow">${x}</span><span aria-hidden="true">›</span></button>`;
  if (!m) return b('', 'Noter une date marquante');
  const R = dqPace(D, m), d = dqD(m.i), x = S.settings.hidden || !R || R.late || !(R.before || R.after) ? 'le ' + d : R.after ? `${dqE(R.after.m)} depuis${R.before ? ', ' + dqE(R.before.m).replace(' par mois', '') + ' avant' : ''}` : `le ${d}, comparaison dès le ${dqD(R.ready)}`;
  return b(m.id, `<b>${esc(m.l)}</b> · ${x}`);
}
/* avant et depuis, en deux barres à la même échelle */
function dqCompare(D, m) {
  const R = dqPace(D, m), say = x => `<p class="mut dq-s">${x}</p>`;
  if (!R) return say('La comparaison s\'affiche une fois vos cours de Bourse chargés.');
  if (R.late) return say(`Le suivi complet de votre patrimoine commence le ${dqD(R.base)}, après cette date : rien à comparer.`);
  const top = Math.max(1, ...[R.before, R.after].filter(Boolean).map(x => Math.abs(x.m))), bar = (x, c) => `<i class="${x.m < 0 ? 'neg' : c}" style="width:${Math.max(1.5, Math.abs(x.m) / top * 100).toFixed(1)}%"></i>`;
  const row = (l, sub, x, c, no) => `<div class="dq-r"><div><span>${l}<span class="sub">${sub}</span></span><b>${x ? dqE(x.m) : no}</b></div>${x ? bar(x, c) : ''}</div>`;
  return `<div class="dq-c">${row('Avant', R.before ? `du ${dqD(R.before.from)} au ${dqD(R.before.to)}` : 'moins de deux mois de suivi', R.before, '', 'inconnu')}${row('Depuis le ' + dqD(m.i), R.after ? `moyenne du premier mois et du dernier${info('Un compte monte à la paie, puis redescend. L\'app compare donc des moyennes d\'un mois, pas deux jours pris au hasard.\nTout le patrimoine compte, hausses et baisses de la Bourse comprises.')}` : 'il faut deux mois de recul', R.after, 'now', 'dès le ' + dqD(R.ready))}</div>`;
}
const DQ_IDEAS = ['Nouveau travail', 'Déménagement', 'Gros achat'];
function markSheet() {
  const f = ui.form, L = dqList(), m = f.id && L.find(x => x.id === f.id);
  return head('Dates marquantes') + (L.length ? `<div class="hf-row dq-p">${L.map(x => `<button class="hf${x.id === f.id ? ' on' : ''}" data-a="dqOpen" data-v="${esc(x.id)}" aria-pressed="${x.id === f.id}">${esc(x.l)}</button>`).join('')}<button class="hf${f.id ? '' : ' on'}" data-a="dqOpen" data-v="" aria-pressed="${!f.id}">+ Une autre</button></div>` : '') +
    (m ? dqCompare(patriData(), m) : `<div class="mut">Ce qui a changé votre budget un jour précis. La courbe du patrimoine en garde un point, et l'app compare votre rythme avant et depuis.</div>`) +
    field('Nom', 'dq-n', 'name', 'text', 'maxlength="30" autocomplete="off" placeholder="Nouveau travail"') + (m ? '' : `<div class="dq-i">${DQ_IDEAS.map(l => `<button class="btn" data-a="formSet" data-k="name" data-v="${l}">${l}</button>`).join('')}</div>`) +
    field('Date', 'dq-d', 'date', 'date', `max="${E.iso(T())}"`) + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
    `<div style="display:flex;justify-content:space-between;align-items:center">${m ? '<button class="btn danger" data-a="dqDrop">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="dqSave">Enregistrer</button></div>`;
}
Object.assign(A, {
  dqOpen: v => { const m = dqList().find(x => x.id === v); ui.form = { id: m ? m.id : '', name: m ? m.l : '', date: E.iso(m ? m.i : T()), error: '' }; ui.sheet = 'mark'; },
  dqSave: () => {
    const f = ui.form, l = String(f.name || '').trim().slice(0, 30), i = f.date ? E.toDay(f.date) : NaN;
    if (!l) { f.error = 'Donnez-lui un nom.'; return; } if (!(i <= T())) { f.error = 'Choisissez une date passée.'; return; }
    const n = E.copy(S), id = f.id || 'k' + Date.now(); n.marks = (n.marks || []).filter(x => x.id !== id).concat({ id, i, l }); commit(n, 'Date marquante enregistrée'); return true;
  },
  dqDrop: () => { const n = E.copy(S); n.marks = (n.marks || []).filter(x => x.id !== ui.form.id); if (!n.marks.length) delete n.marks; commit(n, 'Date marquante supprimée'); return true; }
});
