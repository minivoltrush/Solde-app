/* Solde · « D'où vient ce chiffre ? » : le reste à vivre en cascade, feuille ui.sheet = 'rav', ouverte en touchant le grand chiffre de l'accueil.
   Dépend de : E.ravSteps (calc/engine.js), money, signed, dm, days, esc.
   Règle : rien n'est recalculé ici. Chaque ligne est une étape de E.summary, et ses deux égalités sont testées au centime (test/run.js) ;
   les parts choisies dans Composer (E.ravMix) viennent ensuite, jusqu'au chiffre affiché.
   Dessin : une barre par étape sur un axe commun ; le gris est ce qui reste, la couleur ce que l'étape retire (rouge) ou ajoute (vert).
   Dessous, une case par jour jusqu'à la paie : le reste à vivre divisé par les jours comptés (un jour de voyage n'en prend pas). */
function ravSheet() {
  const t = T(), R = E.ravSteps(S, t), rows = [], ago = i => i === t ? 'auj.' : i === t - 1 ? 'hier' : dm(i);
  let run = R.saisi;
  const step = (d, label, when, c, late) => { rows.push({ d, prev: run, v: run + d, label, when: when || '', c: c || (d < 0 ? 'o' : 'n'), late }); run += d; };
  const op = e => step(e.amount, (e.kind === 'voyage' ? tripIco(tripOf(e.trip)) + ' ' : '') + esc(e.label), dm(e.late != null ? e.late : e.i), '', e.late != null);
  if (R.first - 1 > R.anchor) {
    rows.push({ hd: 'Depuis la saisie' }, { tot: 's', v: run, label: 'Solde saisi', when: ago(R.anchor) });
    R.before.forEach(op);
    if (R.dly) step(-R.dly, (Object.keys(E.tripEst(S, R.first)).length ? 'Dépenses estimées' : 'Quotidien estimé') + '<em>' + days(R.first - 1 - R.anchor) + '</em>', '', 'q');
    rows.push({ tot: 's', v: R.base, label: 'Solde estimé', when: 'ce matin' });
  } else rows.push({ tot: 's', v: R.base, label: R.card ? 'Sur le compte' : 'Solde saisi', when: ago(R.anchor) });
  run = R.base; rows.push({ hd: R.card ? 'Jusqu\'au plus bas, le ' + dm(R.to) : 'D\'ici la paie du ' + dm(R.pay.i) + (R.pay.assumed ? ' (supposée)' : '') });
  if (R.ops.length) R.ops.forEach(op); else rows.push({ none: 'Aucune opération prévue d\'ici là.' });
  if (R.saving) step(-R.saving, 'Mis de côté<em>fin du cycle</em>', '', 'm');
  if (R.res) step(-R.res, 'Mis de côté<em>vos envies</em>', '', 'm');
  if (R.later) step(-R.later, 'Noté d\'avance<em>pour après le ' + dm(R.pay.i - 1) + '</em>', '', 'm');
  /* les parts choisies dans Composer (E.ravMix) : le chiffre affiché, pas seulement celui du moteur */
  const X = ravNow(), Q = X.parts;
  if (X.any) { rows.push({ tot: 's', v: R.rav, label: 'Reste à vivre de base' }, { hd: 'Retiré au choix' });
    if (Q.q.on) step(-Q.q.a, cdW('Quotidien<em>d\'ici la paie</em>', 'Quotidien<em>à venir</em>'), '', 'q'); if (Q.pd.on) step(-Q.pd.a, 'À débiter<em>' + Q.pd.n + '</em>', '', 'o'); if (Q.mat.on) step(-Q.mat.a, 'Matelas', '', 'm'); }
  rows.push({ tot: 'r', v: X.v, label: 'Reste à vivre' });
  /* axe commun : de min(0, valeurs) à max(0, valeurs) */
  const vals = rows.filter(r => r.v != null).flatMap(r => [r.v, r.prev == null ? r.v : r.prev]), lo = Math.min(0, ...vals), sp = (Math.max(0, ...vals) - lo) || 1;
  const x = v => (v - lo) / sp * 100, pc = n => n.toFixed(2) + '%', seg = (a, b, c) => b > a ? `<i class="${c}" style="left:${pc(x(a))};width:${pc(x(b) - x(a))}"></i>` : '';
  const zl = lo < 0 ? `<i class="zl" style="left:${pc(x(0))}"></i>` : '';
  const bar = r => { if (r.tot) return r.v >= 0 ? seg(0, r.v, r.tot) : seg(r.v, 0, 'z'); const a = Math.min(r.prev, r.v), b = Math.max(r.prev, r.v); return (a >= 0 ? seg(0, a, 'c') : b <= 0 ? seg(b, 0, 'c') : '') + seg(a, b, r.c); };
  let k = 0;
  const cascade = rows.map(r => r.hd ? `<div class="cs-h">${r.hd}</div>` : r.none ? `<div class="cs-none">${r.none}</div>`
    : `<div class="cs-r${r.tot ? ' tot ' + r.tot : ''}" style="--k:${Math.min(k++, 14)}"><div class="cs-t"><span class="cs-d${r.late ? ' late' : ''}">${r.when || ''}</span><span class="cs-l">${r.label}</span><b${r.tot === 'r' ? ` class="num${r.v < 0 ? ' neg' : ''}"` : ''}>${r.tot ? money(r.v) : signed(r.d)}</b></div><div class="cs-b">${zl}${bar(r)}</div></div>`).join('');
  /* par jour : une case par jour compté, hachurée pour un jour de voyage ; aujourd'hui en creux s'il est déjà saisi */
  const D = R.days, nd = D.filter(d => !d.trip).length, off = R.first > t;
  const cells = (off ? '<i class="off"></i>' : '') + D.map((d, n) => `<i class="${d.trip ? 'tr' : 'on'}${(n || off) && !E.parts(d.i).wd ? ' wk' : ''}"></i>`).join('') + (R.card ? '' : '<i class="pay"></i>');
  const key = [D.some(d => d.trip) ? '<span><i class="tr"></i>projet, budget à part</span>' : '', off ? '<span><i class="off"></i>aujourd\'hui, déjà saisi</span>' : ''].filter(Boolean);
  const perDay = !D.length ? '<p class="cs-eq">La paie arrive demain : rien à partager par jour.</p>'
    : `<div class="cs-days${X.perDay < 0 ? ' neg' : ''}" aria-hidden="true">${cells}</div><div class="cs-dx"><span>${off ? 'auj.' : 'aujourd\'hui'}</span><span>${R.card ? dm(R.pay.i - 1) : 'paie, ' + dm(R.pay.i)}</span></div>
<p class="cs-eq">${money(X.v)} ÷ ${days(Math.max(1, nd))} = <b>${money(X.perDay)}</b> par jour${Q.q.on ? ' en plus du quotidien' : ''}</p>${key.length ? `<div class="cs-k${X.perDay < 0 ? ' neg' : ''}"><span><i class="on"></i>un jour compté</span>${key.join('')}</div>` : ''}`;
  return head('D\'où vient ce chiffre ?') + `<div class="cs">${cascade}</div><div class="cs-h">Par jour</div>${perDay}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  ravOpen: () => { if (!featOn('cascade')) return; ui.form = nf(); ui.sheet = 'rav'; }
});
