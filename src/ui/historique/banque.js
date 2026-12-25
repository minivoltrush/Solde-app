/* Historique · fiche d'une banque (feuille ouverte en touchant une banque) : son solde jour par jour, au doigt, puis toutes ses mises à jour.
   Ouverte depuis l'historique (Par banque) ou la fiche du compte (Réglages › Comptes, bankHistRow), avec un retour vers celle-ci.
   Dépend de : S.log (les saisies gardent le nom de chaque banque, pas son id), scrubChart (socle/graphe-doigt.js), histPick (historique.js).
   Règle : un jour sans saisie garde le dernier solde connu ; une banque « non saisie » dans une mise à jour n'en est pas une ; une saisie en erreur est montrée, barrée. */
const HB_R = [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['1y', '1 an', 366], ['all', 'Tout', 1e9]];
/* les mises à jour d'une banque : [{ k (index dans S.log), l, i, before, after, err }], dans l'ordre */
const hbUpd = n => (S.log || []).map((l, k) => { const b = (l.banks || []).find(x => x.name === n); return b && !b.same && l.after != null ? { k, l, i: l.i, before: b.before, after: b.after, err: !!l.err } : null; }).filter(Boolean);
function hBankSheet() {
  const n = ui.form.bank, r = ui.form.r || '3m', t = T(), U = hbUpd(n), ok = U.filter(u => !u.err), d0 = t - HB_R.find(x => x[0] === r)[2];
  const first = ok.find(u => u.i >= d0), base = ok.filter(u => u.i < d0).pop(), x0 = base ? d0 : first ? first.i : t;
  /* jour par jour : le dernier solde saisi à la fin de chaque jour (un point par jour, jusqu'à aujourd'hui) */
  const P = []; let k = 0, cur = base ? base.after : null, at = {}; ok.forEach(u => { at[u.i] = (at[u.i] || 0) + 1; });
  for (let i = x0; i <= t; i++) { while (k < ok.length && ok[k].i <= i) { cur = ok[k].after; k++; } if (cur != null) P.push({ t: i, v: cur / 100 }); }
  const head2 = `<div style="display:flex;align-items:center;gap:10px">${bankBadge(n, 30)}<h2 style="margin:0;font-size:20px">${esc(n)}</h2></div>`;
  if (!ok.length) return (ui.form.back ? '<button class="link" data-a="hbBack" style="align-self:flex-start;font-size:13px">‹ Fiche du compte</button>' : '') + head(esc(n)) + '<div class="mut">Aucune mise à jour de cette banque pour l\'instant.</div>';
  const last = ok[ok.length - 1], R = ok.filter(u => u.i >= x0), vals = P.map(p => p.v * 100), hi = P.length ? P.reduce((m, p) => p.v > m.v ? p : m) : null, lo = P.length ? P.reduce((m, p) => p.v < m.v ? p : m) : null, ch = P.length > 1 ? Math.round((P[P.length - 1].v - P[0].v) * 100) : null;
  const segs = `<div class="segs">${HB_R.map(([v, l]) => `<button class="seg${r === v ? ' on' : ''}" data-a="hbRange" data-v="${v}" aria-pressed="${r === v}">${l}</button>`).join('')}</div>`;
  const chart = P.length < 2 ? '<div class="mut" style="padding:10px 0">Une seule mise à jour sur la période.</div>' : scrubChart('hbank', P, { H: 150, label: 'Solde de ' + n + ' jour par jour', up: ch == null || ch >= 0, ms: { val: msEur(P), body: (a, b) => { const D = P.slice(a + 1, b + 1).map((p, j) => Math.round((p.v - P[a + j].v) * 100)), sum = f => Math.abs(D.filter(f).reduce((x, y) => x + y, 0)), up = sum(d => d > 0), dn = sum(d => d < 0); return up && dn ? `<div class="ms-say">Monté de <b>${money(up)}</b>, baissé de <b>${money(dn)}</b>, d'une mise à jour à l'autre.</div>` : ''; } } });
  if (SC.hbank && P.length > 1) SC.hbank.tip = (p, j) => { const prev = j ? P[j - 1].v : null, dv = prev == null ? 0 : Math.round((p.v - prev) * 100), nb = at[p.t] || 0; return `<strong>${money(Math.round(p.v * 100))}</strong> <span style="opacity:.75">${dm(p.t)}</span><br><span style="opacity:.75">${nb ? nb + ' mise' + (nb > 1 ? 's' : '') + ' à jour' : 'pas de mise à jour, dernier solde connu'}</span>${dv ? ` · <span style="color:${dv < 0 ? '#FF9A8F' : '#9FE0B4'}">${signed(dv)}</span>` : ''}`; };
  const stat = (l, v, sub, cls) => `<div class="hs"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cls || ''}" style="font-size:22px;margin-top:2px">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const stats = `<div class="hs-grid">${stat('Variation', ch == null ? '–' : signed(ch), 'sur la période', ch == null ? '' : ch < 0 ? 'down' : 'up')}${stat('Mises à jour', String(R.length), R.length > 1 ? 'une tous les ' + num((t - R[0].i) / Math.max(1, R.length - 1), 1).replace(',0', '') + ' j' : 'sur la période')}${hi ? stat('Plus haut', money(Math.round(hi.v * 100)), 'le ' + dm(hi.t)) : ''}${lo ? stat('Plus bas', money(Math.round(lo.v * 100)), 'le ' + dm(lo.t), lo.v < 0 ? 'down' : '') : ''}</div>`;
  /* toutes les mises à jour de la période, la plus récente d'abord ; toucher ouvre la saisie dans le journal */
  const L = U.filter(u => u.i >= x0).reverse(), row = u => { const dv = u.after - u.before, tag = cdOn() && hTs(u.l) > S.card.at ? 'div' : 'button'; /* avec la carte, le journal s'arrête à son départ */ return `<${tag} class="row hb-r${u.err ? ' err' : ''}"${tag === 'div' ? '' : ` data-a="hbPick" data-v="${u.k}"`} style="min-height:54px;gap:12px"><span class="hl-date"><strong>${E.parts(u.i).d}</strong><span>${MOIS[E.parts(u.i).m]}</span></span><span class="grow">${money(u.after)}<span class="sub">${hHm(u.l) ? hHm(u.l) + ' · ' : ''}${u.err ? 'erreur de saisie, ignorée' : (u.l.calc ? 'calculé · ' : '') + 'avant ' + money(u.before)}${u.l.note ? ' · ' + esc(u.l.note) : ''}</span></span>${dv && !u.err ? `<span class="badge ${dv < 0 ? 'down' : 'up'}">${signed(dv)}</span>` : '<span class="badge" style="background:#EEEFF2;color:#575A63">=</span>'}</${tag}>`; };
  return `${ui.form.back ? '<button class="link" data-a="hbBack" style="align-self:flex-start;font-size:13px">‹ Fiche du compte</button>' : ''}<div style="display:flex;justify-content:space-between;align-items:center">${head2}<button class="link" data-a="close">Fermer</button></div>
<div><div class="num" style="font-size:40px;line-height:1.05">${money(last.after)}</div><div class="mut" style="font-size:13px">saisi le ${dm(last.i)}${hHm(last.l) ? ' à ' + hHm(last.l) : ''}</div></div>
${segs}${chart}${msCard('hbank')}${stats}
<div class="hb-t">Mises à jour · ${L.length}</div>${L.map(row).join('') || '<div class="mut">Aucune sur la période.</div>'}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  hbRange: v => { ui.form.r = v; },
  hbBack: () => { ui.form = ui.form.back; ui.sheet = 'bank'; },
  /* une mise à jour touchée s'ouvre dans le journal de l'historique, d'où qu'on vienne */
  hbPick: v => { ui.sheet = null; ui.tab = 'settings'; ui.sub = 'hist'; ui.hview = ''; A.histPick(v); return true; }
});
