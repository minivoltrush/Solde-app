/* Solde · les alertes de l'accueil : passage sous zéro, soldes pas mis à jour, sauvegarde impossible. Des blocs de la page, avec leur dessin
   et leur geste, pas des bandeaux.
   Dépend de : E.summary (s), E.savingAt, E.savingOps, moveNew (patrimoine/virements.js), blE et blDot (solde/bilan.js).
   Règle : un fait, un chiffre, un geste ; le bloc s'en va de lui-même quand la cause disparaît. */
/* passage sous zéro : le plus bas de ce passage, et la courbe qui traverse la ligne ; bleu au-dessus, rouge dessous */
function alNeg(s) {
  const t = s.today, P = s.P.v; let e = s.neg; while (e < s.x2 && P[e] < 0) e++; const back = P[e] >= 0 ? e : null; let lo = s.neg; for (let i = s.neg; i < e; i++) if (P[i] < P[lo]) lo = i;
  const x0 = Math.max(t, s.neg - 9), x1 = Math.min(s.x2, Math.max(e + 2, x0 + 10)), W = 132, H = 64, V = []; for (let i = x0; i <= x1; i++) V.push(P[i]);
  /* une paie juste après ne doit pas écraser le creux */
  const cap = Math.max(1, Math.min(Math.max(...V), Math.max(-P[lo] * 1.6, ...V.slice(0, Math.max(1, s.neg - x0))))), mn = Math.min(P[lo], -cap * .25), Y = v => 4 + (cap - Math.min(v, cap)) / (cap - mn) * (H - 8), X = i => (i - x0) / (x1 - x0 + 1) * W, z = Y(0).toFixed(1);
  const st = V.map((v, k) => (k ? 'V' : 'M0 ') + Y(v).toFixed(1) + 'H' + X(x0 + k + 1).toFixed(1)).join(''), area = st + 'V' + z + 'H0Z';
  const inD = s.neg - t, when = inD <= 0 ? 'dès aujourd\'hui' : inD === 1 ? 'demain' : 'dans ' + days(inD), need = Math.ceil(-P[lo] / 1000) * 1000, L = alFrom(need, s.neg);
  const say = [inD > 0 ? 'Prévu le ' + dm(s.neg) : '', lo !== s.neg || inD <= 0 ? 'au plus bas le ' + dm(lo) : ''].filter(Boolean).join(', ');
  return `<section class="al low" role="status"><div class="al-r"><div class="grow"><div class="al-k">Sous zéro ${when}</div><div class="num al-n">${money(P[lo])}</div></div><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><defs><clipPath id="al-u"><rect width="${W}" height="${z}"/></clipPath><clipPath id="al-d"><rect y="${z}" width="${W}" height="${H}"/></clipPath></defs><path d="${area}" fill="#2236D9" fill-opacity=".28" clip-path="url(#al-u)"/><path d="${area}" fill="#C8261B" clip-path="url(#al-d)"/><path d="M0 ${z}H${W}" stroke="#101114" stroke-width="1.5"/></svg></div>
<p class="al-t">${blDot(say[0].toUpperCase() + say.slice(1))}${back != null ? ' ' + blDot('Retour au-dessus de zéro le ' + dm(back)) : ''}</p>
<div class="al-b">${L ? `<button class="btn" data-a="alMove" data-v="${esc(L.id)}" data-k="${need}">Virer ${blE(need)} depuis ${esc(L.l)}</button>` : ''}<button class="link" data-a="alSee" data-v="${s.neg}">Voir le jour</button></div></section>`;
}
/* livret disponible qui peut couvrir le creux : le moins bien rémunéré d'abord */
function alFrom(need, i) {
  const L = (S.savings || []).filter(a => ['livretA', 'ldds', 'lep', 'jeune', 'livret'].includes(a.type) && a.start).map(a => ({ id: a.id, r: E.rateAt(a, T()), v: E.savingAt(a, T(), E.savingOps(S, a, T())), l: a.name || (E.SAVING_TYPES[a.type] || {}).label })).filter(x => x.v >= need).sort((a, b) => a.r - b.r);
  return L[0] || null;
}
/* soldes anciens : une barre par jour depuis la dernière saisie, de plus en plus pâle (21 au plus) */
function alStale(s) {
  const n = Math.min(21, s.age);
  return `<section class="al old" role="status"><div class="al-r"><div class="grow"><div class="al-k">Sans mise à jour depuis</div><div class="num al-n">${days(s.age)}</div></div><div class="al-d" aria-hidden="true"><i class="on"></i>${[...Array(n)].map((_, k) => `<i style="opacity:${(1 - (k + 1) / (n + 1) * .82).toFixed(2)}"></i>`).join('')}</div></div>
<p class="al-t">${blDot('Dernière saisie le ' + dm(S.anchor))} Depuis, l'app compte vos opérations prévues, pas vos vraies dépenses.</p><div class="al-b"><button class="btn pri" data-a="openUpdate">Mettre à jour</button></div></section>`;
}
const alStore = () => '<section class="al low" role="alert"><div class="al-k">Sauvegarde impossible</div><p class="al-t" style="margin-top:4px">Le téléphone refuse d\'enregistrer. Exportez vos données avant de fermer l\'app.</p><div class="al-b"><button class="btn" data-a="sub" data-v="data" data-k="settings">Exporter</button></div></section>';
/* actions de cet écran (data-a) */
Object.assign(A, {
  alSee: v => { const i = Number(v), s = E.summary(S, T()); ui.range = i >= (s.card ? s.x1 + 1 : s.pay.i) ? 'deux' : 'cycle'; ui.pan = 0; ui.hover = i; setTimeout(() => { const c = document.getElementById('chart'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30); },
  alMove: (v, el) => { A.moveNew('s:' + v); ui.form.to = 'cc:' + S.banks[0].id; ui.form.amount = plain(Number(el.dataset.k)); }
});
