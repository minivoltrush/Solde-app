/* Patrimoine · net : quand des biens ou des dettes sont suivis (option « biens »), ce qu'on a d'un côté, à qui c'est de l'autre.
   Deux colonnes de même hauteur : à gauche les biens, l'épargne, la Bourse et les comptes ; à droite ce qui est dû (hachures), puis ce qui est à vous (bleu).
   « Sans biens ni dettes » rend l'écran habituel (patrimoine.js) ; le choix est gardé (S.settings.patri.noBd) et vaut aussi pour l'accueil et le widget.
   Dépend de : patriData, pset (patrimoine.js), bdNow, bdHas, bdName, bdLName (epargne/biens.js), blE.
   Règle : les paliers, le bilan annuel et la courbe restent sur l'épargne et la Bourse : un indice trimestriel n'est pas un gain. */
const NT_C = { home: '#35506B', car: '#7F95AB', other: '#9C8A6B' };
const ntOn = () => bdHas() && !pset().noBd;
const ntFin = D => D.cpt + D.liv.reduce((t, x) => t + x.v, 0) + D.pea.v + D.col;
/* le total montré partout : net quand « Tout » est choisi, sinon l'épargne, la Bourse et les comptes */
const ntTotal = D => ntFin(D) + (ntOn() ? bdNow().net : 0);
/* { have, owe : [{ l, v, c, go }], H, O, net } ; un compte à découvert est une dette */
function ntData(D) {
  const B = bdNow(), livT = D.liv.reduce((t, x) => t + x.v, 0), tab = v => ['tab', v];
  const have = B.goods.map(x => ({ l: bdName(x.g), v: x.v, c: NT_C[x.g.kind], go: ['bdOpen', 'g:' + x.g.id] })).sort((a, b) => b.v - a.v).concat([{ l: 'Livrets', v: livT, c: '#0F7A36', go: tab('savings') }, { l: 'Bourse', v: D.pea.v, c: PAMBER, ink: true, go: tab('invest') }, { l: 'Collection', v: D.col, c: '#C2428A' }, { l: 'Comptes', v: D.cpt, c: '#7D89EC' }]).filter(x => x.v > 0);
  const owe = B.all.filter(y => y.x.due > 0).map(({ l, x }) => ({ l: bdLName(l), v: x.due, go: ['bdOpen', 'l:' + l.id] })).concat(D.cpt < 0 ? [{ l: 'Comptes à découvert', v: -D.cpt }] : []).sort((a, b) => b.v - a.v), H = have.reduce((t, x) => t + x.v, 0), O = owe.reduce((t, x) => t + x.v, 0);
  return { have, owe, H, O, net: H - O };
}
const ntPills = () => { const all = !pset().noBd; return `<div class="nt-p" role="group" aria-label="Ce qui est compté">${[['', 'Tout', all], ['1', 'Sans biens ni dettes', !all]].map(([v, l, on]) => `<button class="hf${on ? ' on' : ''}" data-a="ntSet" data-v="${v}" aria-pressed="${on}">${l}</button>`).join('')}</div>`; };
function ntPage(D) {
  const N = ntData(D), Hp = 330, top = Math.max(1, N.H, N.O), px = v => v / top * Hp;
  /* une part de colonne : son nom dedans si elle est assez haute */
  const seg = (x, cl, st) => { const h = px(x.v); return `<div class="nt-s ${cl}" style="height:${h.toFixed(1)}px;${st || ''}">${h >= 46 ? `<span><b>${esc(x.l)}</b><span class="num">${blE(x.v)}</span></span>` : ''}</div>`; };
  const col = L => `<div class="nt-col">${L.join('')}</div>`, L1 = N.have.slice().reverse().map(x => seg(x, x.ink ? 'ink' : '', `background:${x.c}`)), L2 = N.owe.slice().reverse().map(x => seg(x, 'due'));
  if (N.net > 0) L2.unshift(seg({ l: 'À vous', v: N.net }, 'mine')); else if (N.net < 0) L1.unshift(seg({ l: 'Il manque', v: -N.net }, 'gap'));
  const row = (x, neg) => `<${x.go ? 'button' : 'div'} class="bd-l nt-r"${x.go ? ` data-a="${x.go[0]}" data-v="${esc(x.go[1])}"` : ''}><i class="${neg ? 'due' : ''}"${neg ? '' : ` style="background:${x.c}"`}></i><span class="grow"><b>${esc(x.l)}</b></span><strong class="${neg ? 'down' : ''}">${blE(neg ? -x.v : x.v)}</strong>${x.go ? '<span class="mut" aria-hidden="true">›</span>' : ''}</${x.go ? 'button' : 'div'}>`;
  return `<main class="page bd"><div class="bd-t"><button class="link" data-a="view" data-v="">‹ Solde</button><button class="btn" data-a="rpOpen" style="min-height:40px">Bilan PDF</button></div>
<div><h1>Patrimoine</h1><div class="mut" style="margin-top:12px;display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span>${N.net < 0 ? 'Vos dettes dépassent ce que vous avez' : 'Ce qui est vraiment à vous'}</span><span style="font-size:12px;text-align:right">${qtAge()}</span></div><div class="num bd-big${N.net < 0 ? ' down' : ''}">${blE(N.net)}</div>${qtMiss()}</div>${ntPills()}
<div class="nt-g" role="img" aria-label="À gauche ce que vous avez, à droite ce qui est dû puis ce qui est à vous">${col(L1)}${col(L2)}<div class="nt-t"><div><p>À gauche, ce que vous avez.</p><p>À droite, à qui c'est${N.O ? ' : ceux qui vous ont prêté, puis vous' : ''}.</p></div><div><b class="num">${blE(N.H)}</b><span>au total</span></div></div></div>
<section><div class="dt-k">Ce que vous avez</div>${N.have.map(x => row(x)).join('')}</section>${N.owe.length ? `<section><div class="dt-k">Ce que vous devez</div>${N.owe.map(x => row(x, true)).join('')}</section>` : ''}
<div class="mut" style="font-size:12px">${D.p.noCpt ? 'Comptes courants masqués. ' : ''}La courbe, les livrets un par un et la répartition sont dans « Sans biens ni dettes ».</div></main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  ntSet: v => { S.settings.patri = Object.assign(pset(), { noBd: !!v }); save(); syncWidgets(); }
});
