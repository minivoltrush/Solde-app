/* Carte à débit différé · sur l'accueil (le compte, « Noter un achat », la ligne du prochain débit, les alertes, « À venir ») et la page de la carte
   (ui.view = 'carte') : ce qui sera débité et quand, les achats jour par jour, prévus en tête, les débits passés, les réglages. Option
   settings.carte, coupée d'office.
   Dépend de : calc/carte.js (E.card…), achat.js (noter, corriger, le total de la banque), reglage.js (activer, régler, arrêter), cardIco
   (socle/banques.js), dmw (solde/quotidien.js), FREQ (solde/operations.js).
   Règle : une seule chose à faire, noter ses achats. Tout le reste se calcule, le solde du compte compris. */
/* les débits qui attendent : celui d'aujourd'hui, et avant lui celui dont les achats sont clos mais pas encore prélevés ; a, n, next, items (E.cardSum) */
function cdWait() { const t = T(), L = E.cardWait(S, t).map(p => Object.assign({}, p, E.cardSum(S, p.k, t))); return L.filter((p, j) => j === L.length - 1 || p.a || p.next); }
/* ce qui est déjà acheté et pas encore prélevé : le solde du compte ne le montre pas (Patrimoine) */
const cdDue = () => cdOn() ? cdWait().reduce((x, p) => x + p.a, 0) : 0;
const cdN = n => n + ' achat' + (n > 1 ? 's' : ''), cdSub = p => [p.n ? cdN(p.n) : 'aucun achat noté', p.next > 0 ? money(p.next) + ' prévus' : ''].filter(Boolean).join(', ');
/* achats déjà notés pour après la fin de la période p (« dans 5 jours », quand elle finit dans 2) : ils seront dans le débit suivant ; leur total */
const cdNext = p => (S.card.ops || []).filter(o => o.k > p.k && !o.init), cdLate = p => { const a = cdNext(p).reduce((x, o) => x + o.a, 0); return a > 0 ? `, ${p.next > 0 ? 'puis ' + money(a) : money(a) + ' prévus'} après le ${dm(p.c1)}` : ''; };
/* ce que la courbe retire du compte le jour d'un débit en plus de ce qui est noté : les achats attendus d'ici là (P : E.project) */
const cdExpAt = (P, i) => (P.exp || []).reduce((x, e) => x + (e.d === i ? e.a : 0), 0);
/* ---------- l'accueil ---------- */
/* à la place de « Solde estimé · Mettre à jour » */
function cdHome(s) {
  const L = cdWait(), p = L[0], q = L[1];
  return `<div class="cd-t"><span class="mut">Sur le compte ${money(s.nowOk)}<br><button class="link" data-a="openUpdate">Mettre à jour</button></span><button class="btn pri big" data-a="buyNew">Noter un achat</button></div>
<button class="row cd-l" data-a="view" data-v="carte">${cardIco(22)}<span class="grow">Carte, débitée ${dWhen(p.d)}<span class="sub">${q ? 'puis ' + money(q.a) + ' le ' + dm(q.d) : cdSub(p) + cdLate(p)}</span></span><b>${money(p.a)}</b><span class="mut" aria-hidden="true">›</span></button>`;
}
/* « À venir » : les opérations du compte et ses débits, même sans achat encore ; à leur jour, les achats prévus et les échéances payées avec la carte :
   déjà dans un débit, ils ne changent pas le compte ; un retrait prévu, lui, est une opération du compte (E.ops) */
function cdList(s) {
  const t = s.today, P = E.cardWait(S, t).concat(E.cardK(S, s.card.k + 1)).filter(p => p.d <= s.x2), O = E.ops(S, S.anchor, s.x2, false, t), have = new Set(O.map(o => o.id));
  P.forEach(p => { const id = 'card@' + p.k; if (!have.has(id)) O.push({ id, i: p.d, origin: p.d, amount: 0, label: E.CARD_LABEL, kind: 'carte', card: p.k, n: 0 }); });
  P.forEach(p => E.cardItems(S, p.k).forEach(o => { if (o.i > t) O.push({ id: o.id, i: o.i, origin: o.i, amount: -o.a, label: o.l || 'Achat', kind: 'achat', rule: o.auto ? o.rule : '' }); }));
  return O.sort((a, b) => a.i - b.i || (a.kind === 'achat' ? 1 : 0) - (b.kind === 'achat' ? 1 : 0));
}
/* une de ses lignes : un débit ouvre la carte, un achat prévu ou un retrait sa feuille ; same : même jour que la ligne d'avant */
function cdUp(e, same, s) {
  const day = `<span class="d">${same ? '' : dm(e.i)}</span>`;
  if (e.kind === 'retrait') return `<button class="row" data-a="buyEdit" data-v="${esc(e.id)}">${e.late != null ? `<span class="d">${dm(e.late)}</span>` : day}<span class="grow">${esc(e.label)}<span class="sub">${/^retrait/i.test(e.label) ? '' : 'retrait, '}sorti du compte${e.i > T() ? ' ce jour-là' : ''}</span></span><span style="text-align:right"><span class="${tone(e.amount)}">${signed(e.amount)}</span><span class="sub">reste ${money(s.P.v[e.i])}</span></span></button>`;
  if (e.kind === 'achat') return `<button class="row" data-a="${e.rule ? 'editRule' : 'buyEdit'}" data-v="${esc(e.rule || e.id)}">${day}<span class="grow">${esc(e.label)}<span class="sub">sur la carte${e.rule ? ', ' + (FREQ[(S.monthly.find(r => r.id === e.rule) || {}).every] || 'chaque mois') : ''}</span></span><span class="mut">${signed(e.amount)}</span></button>`;
  const x = cdExpAt(s.P, e.i); return `<button class="row" data-a="view" data-v="carte">${day}<span class="grow">Carte<span class="sub">${e.n ? cdN(e.n) + ' noté' + (e.n > 1 ? 's' : '') : 'aucun achat noté'}${x ? ', ' + money(x) + ' attendus' : ''}</span></span><span style="text-align:right"><span class="${tone(e.amount)}">${signed(e.amount)}</span><span class="sub">reste ${money(s.P.v[e.i])}</span></span></button>`;
}
/* le compte n'a pas été comparé à la banque depuis plus de cinq semaines (un débit au moins est passé) : lui seul montre un achat oublié */
function cdCheck(s) {
  const n = T() - E.cardChecked(S); if (n <= 35) return '';
  return `<section class="al old" role="status"><div class="al-k">Votre compte, d'après l'app</div><div class="num al-n">${money(s.nowOk)}</div><p class="al-t">Pas comparé à votre banque depuis ${days(n)}. Un solde différent montrerait un achat oublié.</p><div class="al-b"><button class="btn pri" data-a="openUpdate" data-v="solde">Vérifier</button></div></section>`;
}
/* ---------- la page ---------- */
/* ro : un débit passé se relit, il ne se corrige plus */
const cdRow = (o, ro) => { const sub = o.auto ? 'revient chaque mois' : o.x && !o.init ? 'pas du quotidien' : '', tx = `<span class="grow">${esc(o.l || 'Achat')}${sub ? `<span class="sub">${sub}</span>` : ''}</span><span>${money(o.a)}</span>`; return ro ? `<div class="row cd-r">${tx}</div>` : `<button class="row cd-r" data-a="${o.auto ? 'editRule' : 'buyEdit'}" data-v="${esc(o.auto ? o.rule : o.id)}">${tx}</button>`; };
/* par jour : les prévus d'abord (title : leur titre), du plus proche au plus loin, puis les achats faits, du plus récent au plus ancien */
function cdDays(L, ro, title) {
  const t = T(), by = {}; L.forEach(o => { (by[o.i] = by[o.i] || []).push(o); }); const D = Object.keys(by).map(Number), nx = D.filter(i => i > t).sort((a, b) => a - b), old = D.filter(i => i <= t).sort((a, b) => b - a);
  const name = i => i === t ? 'Aujourd\'hui' : i === t - 1 ? 'Hier' : i === t + 1 ? 'Demain' : (w => w[0].toUpperCase() + w.slice(1))(dmw(i)), day = i => `<div class="cd-d"><span>${name(i)}</span><span>${by[i].length > 1 ? money(by[i].reduce((x, o) => x + o.a, 0)) : ''}</span></div>${by[i].slice().reverse().map(o => cdRow(o, ro)).join('')}`;
  return (nx.length ? `<section class="cd-p"><h2>${title || 'Prévus'}</h2>${nx.map(day).join('')}</section>` : '') + (old.length ? `<section>${nx.length ? '<h2>Achats faits</h2>' : ''}${old.map(day).join('')}</section>` : '');
}
/* les retraits de la période, et ceux qui viennent : sortis du compte le jour même, ils ne sont dans aucun débit. Passé dans une mise à jour, un
   retrait se relit, il ne se corrige plus */
function cdCash(p) {
  const t = T(), L = S.card.ops.filter(o => o.c && (o.i >= p.c0 || E.cardOpen(S, o))).sort((a, b) => b.i - a.i || (b.at || 0) - (a.at || 0)); if (!L.length) return '';
  return `<section><h2>Retraits d'espèces</h2><div class="mut" style="font-size:13px">Sortis du compte le jour même, pas avec la carte.</div>${L.map(o => { const w = o.i > t ? 'prévu ' + (o.i === t + 1 ? 'demain' : dmw(o.i)) : o.i === t ? 'aujourd\'hui' : dmw(o.i), tx = `<span class="grow">${esc(o.l || 'Retrait')}<span class="sub">${w}${o.x ? '' : ', du quotidien'}</span></span><span>${money(o.a)}</span>`; return E.cardOpen(S, o) ? `<button class="row cd-r" data-a="buyEdit" data-v="${esc(o.id)}">${tx}</button>` : `<div class="row cd-r">${tx}</div>`; }).join('')}</section>`;
}
function cdView() {
  const t = T(), L = cdWait(), p = L[L.length - 1], b = L.length > 1 ? L[0] : null, C = S.card, past = Object.keys(C.paid || {}).map(Number).sort((x, y) => y - x).slice(0, 12);
  const box = (l, body) => `<details class="pv-got"><summary>${l}</summary>${body}</details>`, items = k => E.cardItems(S, k), tot = q => `<button class="link" data-a="cardTot" data-v="${q.k}">Un autre total à la banque ?</button>`;
  return `<main class="page">${backLink()}<h1 style="margin-top:-12px">Votre carte</h1>
<section><div class="mut">Débitée ${dWhen(p.d)}${p.c1 !== p.d ? ', achats jusqu\'au ' + dm(p.c1) : ''}</div><div class="num cd-n">${money(p.a)}</div><div class="mut">${cdSub(p)}</div>
<div class="cd-b"><button class="btn pri big" data-a="buyNew">Noter un achat</button>${tot(p)}</div></section>
${b ? box(`${money(b.a)} débités ${dWhen(b.d)}`, cdDays(b.items) + tot(b)) : ''}
${p.items.length ? cdDays(p.items) : `<div class="mut">Rien de noté pour ce débit. À chaque paiement par carte, touchez « Noter un achat ».</div>`}
${cdDays(cdNext(p), false, 'Prévus après le ' + dm(p.c1))}${cdCash(p)}
${past.length ? `<section><h2>Débits passés</h2>${past.map(k => box(`${money(C.paid[k].a)} le ${dmy(C.paid[k].d != null ? C.paid[k].d : C.paid[k].i)}`, items(k).length ? cdDays(items(k), true) : '<div class="mut">Aucun achat noté.</div>')).join('')}</section>` : ''}
<button class="row" data-a="cardSetOpen" style="min-height:56px"><span class="grow">Réglages de la carte<span class="sub">${esc(cdRule(C))}</span></span><span class="mut" aria-hidden="true">›</span></button></main>`;
}
