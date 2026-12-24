/* Patrimoine · collections Pokémon (option cachée) : écran de la collection, plus-value, cartes. */
const colLabel = ctx => { const parts = String(ctx || '').split('€'), t = parts[parts.length - 1].replace(/^[\s\d,.  ]+/, '').trim(); return (t || String(ctx || '').trim()).slice(0, 60); };
function colSnap(list, pick) { const c = colOf(); c.snaps = (c.snaps || []).concat({ t: Date.now(), i: T(), items: list.filter(a => a !== pick).slice(0, 60).map(a => ({ k: colLabel(a.ctx), v: a.v })) }).slice(-60); }
/* Page de la collection : seulement ce qui sert au patrimoine (valeur, plus-value, dépenses et valeur dans le temps). Le détail reste le travail de ZebraDex. */
function collectView() {
  const c = S.collect || {}, t = T(), r = ui.colR || '3m', G = colGain(c), v = colVal(c), parts = fmt(v).split(',');
  const span = { '1m': 31, '3m': 92, '1y': 366 }[r], cut = L => (L || []).filter(h => !span || h.i >= t - span);
  const curve = (id, L, label, empty) => { const P = cut(L).map(h => ({ t: h.i, v: h.v / 100 })); if (P.length && P[P.length - 1].t < t) P.push({ t, v: P[P.length - 1].v }); return P.length > 1 ? scrubChart(id, P, { H: 150, label, ms: { val: msEur(P) } }) + msCard(id) : `<div class="mut" style="padding:14px 0">${empty}</div>`; };
  const costNow = G ? G.cost : null, cost0 = (() => { const L = cut(c.costHist); return L.length ? L[0].v : null; })();
  return `<main class="page" style="gap:0">
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="view" data-v="">‹ Solde</button><button class="btn" data-a="colSettings">Réglages</button></div>
<div style="margin-top:12px;border:1.5px solid #E3E4E8;border-left:4px solid #C2428A;border-radius:18px;padding:14px 16px">
<div class="mut" style="font-size:13px">Collection${c.src ? ' · ' + esc(c.src) : ''}</div>
<div class="num" style="white-space:nowrap;margin-top:2px">${S.settings.hidden ? '<span style="font-size:64px">••••</span>' : `<span style="font-size:64px">${parts[0]}</span><span style="font-size:30px">,${parts[1]}</span>`}</div>
${G ? `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:4px"><strong class="${tone(G.g)}" style="font-size:22px">${signed(G.g)}</strong><span class="badge ${G.g >= 0 ? 'up' : 'down'}">${G.p >= 0 ? '+' : '−'}${num(Math.abs(G.p), 1)} %</span></div><div class="sub" style="margin-top:4px">Plus-value sur ${money(G.cost)} d'achat${c.t ? ' · valeurs du ' + dm(E.toDay(new Date(c.t).toISOString().slice(0, 10))) : ''}</div>` : `<div class="sub" style="margin-top:6px">Prix d'achat inconnu : importez la page Statistiques de ZebraDex pour la plus-value.</div>`}
</div>
<div class="segs" style="margin-top:16px">${[['1m', '1 mois'], ['3m', '3 mois'], ['1y', '1 an'], ['all', 'Tout']].map(([k, l]) => `<button class="seg${r === k ? ' on' : ''}" data-a="colRange" data-v="${k}" aria-pressed="${r === k}">${l}</button>`).join('')}</div>
<section style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Vos dépenses</h2>${costNow != null ? `<span class="mut" style="font-size:13px">${money(costNow)}${cost0 != null && costNow !== cost0 ? ' · ' + signed(costNow - cost0) + ' sur la période' : ''}</span>` : ''}</div>${curve('colc', c.costHist, 'Total dépensé', 'La courbe apparaît après deux lectures du prix d\'achat ZebraDex.')}</section>
<section style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Valeur de la collection</h2><span class="mut" style="font-size:13px">${money(v)}</span></div>${curve('colv', c.hist, 'Valeur', 'La courbe apparaît dès le deuxième import (un par jour au plus).')}</section>
${BR && BR.zbOpen ? `<div style="display:flex;gap:8px;margin-top:18px"><button class="btn pri" data-a="zbOpen" style="flex:1">${c.src === 'ZebraDex' ? 'Ouvrir ZebraDex' : 'Connecter ZebraDex'}</button>${c.src === 'ZebraDex' ? `<button class="btn" data-a="zbRefresh" style="flex:1">${ui.zbBusy ? 'Lecture ' + Math.min(4, (ui.zbStep || 0) + 1) + '/4…' : 'Actualiser'}</button>` : ''}</div><div class="mut" style="font-size:12px;margin-top:6px">Le détail des cartes et scellés reste dans ZebraDex ; Solde n'en garde que les montants utiles au patrimoine.</div>` : ''}
</main>`;
}





/* La collection présentée comme une enveloppe de Bourse : valeur, plus-value sur le prix d'achat, puis ses lignes */
function colHead(c, open) {
  const G = colGain(c), v = colVal(c), nC = (c.items || []).length, nS = (c.sealedItems || []).length;
  return `<button data-a="openCollect" style="display:flex;width:100%;text-align:left;background:none;border:0;border-bottom:2px solid #C2428A;font:inherit;color:inherit;align-items:center;gap:10px;padding:8px 0;margin-top:${open ? 16 : 0}px"><span aria-hidden="true" style="flex:none;width:26px;height:26px;border-radius:7px;background:#C2428A;color:#fff;display:grid;place-items:center;font:800 11px Archivo,sans-serif">${esc((c.src || 'C')[0].toUpperCase())}</span><span class="grow"><strong>Collection</strong><span class="mut"> · ${esc(c.src || 'valeur saisie')}</span><span class="sub">${[nC ? nC + ' carte' + (nC > 1 ? 's' : '') : '', nS ? nS + ' scellé' + (nS > 1 ? 's' : '') : '', G ? money(G.cost) + ' d\'achat' : 'prix d\'achat non renseigné'].filter(Boolean).join(' · ')}</span></span><span style="text-align:right"><strong>${money(v)}</strong>${G ? `<span class="sub ${tone(G.g)}">${G.g >= 0 ? '+' : '−'}${fmt(Math.abs(G.g))} · ${num(G.p, 1)} %</span>` : ''}</span></button>`;
}
function colCard(c) { return `<div style="margin:4px 0 6px">${colHead(c)}</div>`; }
function zbPickSheet() {
  return head('Quel est le total ?') + '<div class="mut">Montants lus sur la page ZebraDex, avec le texte qui les précède. Choisissez la valeur totale de la collection : Solde reprendra le même à chaque import.</div>' +
    (ui.zb || []).map((a, k) => `<button class="row" data-a="zbPick" data-v="${k}" style="min-height:52px"><span class="grow" style="font-size:13px;color:#575A63">…${esc(a.ctx.slice(-48))}</span><strong>${money(a.v)}</strong></button>`).join('');
}
/* sous-page Réglages › Collections */
function pageCollect() {
  const sw = setSw;
  const c = S.collect || {}, can = BR && BR.zbOpen; return `<div><div class="mut">Valeur de la collection</div><div class="num" style="font-size:52px">${money(c.v || 0)}</div><div class="mut" style="font-size:13px">${c.t ? 'mise à jour le ' + dm(E.toDay(new Date(c.t).toISOString().slice(0, 10))) + (c.src ? ' · ' + esc(c.src) : '') + (c.cards ? ' · ' + c.cards + ' cartes' : '') : 'pas encore de valeur'}</div></div>
<button class="btn pri" data-a="openCollect" style="align-self:flex-start">Voir la collection</button>
<h2 style="margin-top:6px">ZebraDex <span class="beta">BETA</span></h2><div class="mut">La page ZebraDex s'ouvre dans l'app : connectez-vous vous-même (Solde ne voit pas le mot de passe), ouvrez la page de votre collection, puis touchez « Importer ». Solde lit l'aperçu (valeur, cartes, scellés, séries), puis la page « Mes cartes » pour le détail de chaque carte.</div>
${can ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-a="zbOpen">${c.src === 'ZebraDex' ? 'Ouvrir ZebraDex' : 'Connecter ZebraDex'}</button>${c.src === 'ZebraDex' ? '<button class="btn" data-a="zbRefresh">' + (ui.zbBusy ? 'Lecture ' + Math.min(4, (ui.zbStep || 0) + 1) + '/4…' : 'Actualiser') + '</button>' : ''}</div>${c.ctx ? '<button class="link" data-a="zbReset" style="align-self:flex-start">Choisir un autre montant au prochain import</button>' : ''}` : '<div class="warn">Disponible dans l\'app Android.</div>'}
<div class="mut" style="font-size:12px">Lecture de la page à la demande, ou au plus une fois par jour à l'ouverture de Solde. Si ZebraDex change sa page, l'import peut cesser de marcher : la saisie manuelle reste possible.</div>
<h2 style="margin-top:6px">À la main</h2><div style="display:flex;gap:8px;align-items:center">${amountBox('colv', ui.form.colv || '', 'data-in="form" data-v="colv" aria-label="Valeur de la collection"', 'slim')}<button class="btn" data-a="colManual">Enregistrer</button></div>
${sw('Compter dans le patrimoine', 'colOn', c.on !== false, '')}<div class="mut" style="margin-top:4px">Classer la collection dans</div><div class="segs">${[['', 'À part'], ['savings', 'Épargne'], ['invest', 'Bourse']].map(([k, l]) => `<button class="seg${(c.cat || '') === k ? ' on' : ''}" data-a="colCat" data-v="${k}" aria-pressed="${(c.cat || '') === k}">${l}</button>`).join('')}</div><div class="mut" style="font-size:12px">Épargne ou Bourse : elle s'ajoute au total de l'onglet et se range dans ce bloc du patrimoine.</div>
${(c.hist || []).length > 1 ? `<h2 style="margin-top:6px">Historique</h2>${c.hist.slice(-8).reverse().map(h => `<div class="row" style="min-height:36px"><span class="grow">${dm(h.i)} ${E.parts(h.i).y}</span><strong>${money(h.v)}</strong></div>`).join('')}` : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openCollect: () => { ui.tab = 'home'; ui.view = 'collect'; ui.sheet = null; window.scrollTo(0, 0); },
  colSettings: () => { ui.tab = 'settings'; ui.sub = 'collect'; ui.view = null; },
  colRange: v => { ui.colR = v; },
  colCat: v => { colOf().cat = v; save(); },
  colManual: () => { const m = parse(ui.form.colv || ''); if (!(m >= 0)) { ui.flash = 'Montant invalide'; return; } colSet(m, ''); ui.form.colv = ''; ui.flash = 'Valeur enregistrée'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  colOn: (el, k) => { colOf().on = el.checked; save(); return render(); }
});
