/* Réglages · Changer de situation : le mois type d'aujourd'hui et celui d'après, côte à côte. Ouvert depuis Réglages › Avancé et le cash flow.
   Dépend de : E.situation (calc/situation.js), FX (solde/flux.js, couleurs des familles), blE, blD (solde/bilan.js), amountBox, field.
   Règle : une simulation, gardée dans S.sit pour y revenir ; ni les opérations ni le reste à vivre ne changent. */
const SI_N = { fixe: 'Échéances', abo: 'Abonnements', vie: 'Quotidien', sav: 'Épargne', inv: 'Bourse' };
const siSit = n => n.sit = Object.assign({ ch: {}, add: [], cost: 0 }, n.sit);
/* une colonne : les sorties empilées, le libre au-dessus (hachuré), ou un trait rouge sur ce que les rentrées ne couvrent pas ; même échelle pour les deux */
function siCol(X, top) {
  const H = 250, h = v => v / top * H, seg = (v, c, l, cls) => v > 0 ? `<div class="si-s ${cls || ''}" style="height:${h(v).toFixed(1)}px;${c ? 'background:' + c : ''}">${h(v) >= 38 ? `<span>${l}</span><b class="num">${blE(v)}</b>` : h(v) >= 19 ? `<span>${l}</span>` : ''}</div>` : '';
  const under = X.free < 0;
  return `<div class="si-c"><div class="si-b" style="height:${H}px">${under ? `<div class="si-n">Il manque ${blE(-X.free)}</div><div class="si-m" style="bottom:${h(X.in).toFixed(1)}px;height:${h(-X.free).toFixed(1)}px"></div>` : ''}${X.free > 0 ? `<div class="si-s free" style="height:${h(X.free).toFixed(1)}px">${h(X.free) >= 19 ? '<span>Libre</span>' : ''}</div>` : ''}${E.SIT_FAM.slice().reverse().map(f => seg(X.fam[f], FX[f][2], SI_N[f])).join('')}</div></div>`;
}
function sitPage() {
  const X = E.situation(S, T(), S.sit), top = Math.max(X.now.in, X.now.out, X.next.in, X.next.out, 1) * (X.now.free < 0 || X.next.free < 0 ? 1.1 : 1), d = X.d, ch = X.n > 0;
  const big = (l, v) => `<div><div class="mut">${l}</div><div class="num si-v${v < 0 ? ' down' : ''}">${blE(v)}</div></div>`;
  const row = x => `<button class="bd-l${x.ch ? ' on' : ''}" data-a="sitEdit" data-v="${esc(x.id)}">${x.in ? '' : `<span class="si-d" style="background:${FX[x.f][2]}" title="${SI_N[x.f]}"></span>`}<span class="grow"><b>${esc(x.l)}</b><span class="sub">${x.add ? 'nouveau' : x.ch ? 'aujourd\'hui ' + (x.dayA != null ? blD(x.dayA) + ' par jour' : blE(x.a)) : x.dayA != null ? blD(x.dayB) + ' par jour' : ''}</span></span><strong>${x.b ? blE(x.b) : 'plus rien'}</strong><span class="mut">›</span></button>`;
  const sec = (k, L, v, l) => `<section><div class="dt-k">${k}</div>${L.map(row).join('')}<button class="link si-a" data-a="sitAdd" data-v="${v}">+ ${l}</button></section>`;
  const pay = X.cost ? X.months ? `payée en ${X.months} mois avec le libre d'après` : 'le libre d\'après ne permet pas de la payer' : 'dépôt de garantie, déménagement, matériel';
  return `<p class="mut" style="margin:0">Changez ce qui bougerait. Votre mois d'aujourd'hui et le nouveau se comparent, rien d'autre ne change dans l'app.</p>
<section class="si"><div class="dt-k">Libre chaque mois</div><div class="si-h">${big('Aujourd\'hui', X.now.free)}${big('Après', X.next.free)}</div>
<p class="si-t">${!ch ? 'Rien n\'est changé pour l\'instant.' : !d ? 'Au total, rien ne change.' : `<b class="${d > 0 ? 'up' : 'down'}">${blE(Math.abs(d))} de ${d > 0 ? 'plus' : 'moins'}</b> chaque mois, ${blE(Math.abs(d) * 12)} sur un an.`}${X.next.free < 0 ? ' Vous dépenseriez plus que ce qui rentre.' : ''}</p>
<div class="si-g">${siCol(X.now, top)}${siCol(X.next, top)}</div></section>
${sec('Ce qui rentre', X.lines.filter(x => x.in), 'in', 'Une rentrée')}${sec('Ce qui sort', X.lines.filter(x => !x.in), 'out', 'Une charge')}
<section><div class="dt-k">Une seule fois</div><button class="bd-l${X.cost ? ' on' : ''}" data-a="sitEdit" data-v="$cost"><span class="grow"><b>Dépense de départ</b><span class="sub">${pay}</span></span><strong>${X.cost ? blE(X.cost) : '–'}</strong><span class="mut">›</span></button></section>
${ch || X.cost ? `<button class="link" data-a="sitClear" style="align-self:flex-start">Tout remettre comme aujourd'hui</button>` : ''}`;
}
function sitSheet() {
  const f = ui.form, x = f.line, vie = f.id === 'vie', cost = f.id === '$cost';
  return head(f.isNew ? (f.sign === 'in' ? 'Une rentrée en plus' : 'Une charge en plus') : esc(cost ? 'Dépense de départ' : x ? x.l : f.l)) + (f.edit ? field('Nom', 'si-l', 'l', 'text', `maxlength="40" placeholder="${f.sign === 'in' ? 'ex. Loyer perçu' : 'ex. Assurance auto'}"`) : '')
    + `<div class="mut">${cost ? 'Payée une seule fois' : vie ? 'Par jour, une fois la situation changée' : 'Par mois, une fois la situation changée'}</div>` + amountBox('si-a', f.a, `data-in="form" data-v="a" ${f.edit && !f.l ? '' : 'data-auto'} aria-label="Montant"`, 'slim')
    + (x && !f.edit ? `<div class="mut">Aujourd'hui : ${vie ? blD(x.dayA) + ' par jour' : money(x.a) + ' par mois'}.</div>` : '') + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '')
    + `<div class="si-f">${f.isNew ? '<span></span>' : f.edit || cost ? '<button class="link" data-a="sitDrop">Retirer</button>' : `<span class="si-f2">${x && x.b ? '<button class="link" data-a="sitGone">Plus rien</button>' : ''}${x && x.ch ? '<button class="link" data-a="sitDrop">Comme aujourd\'hui</button>' : ''}</span>`}<button class="btn pri" data-a="sitSave">Enregistrer</button></div>`;
}
/* enregistre la simulation changée par fn */
const siPut = fn => { const n = E.copy(S), s = siSit(n); fn(s); if (!Object.keys(s.ch).length && !s.add.length && !s.cost) delete n.sit; commit(n, ''); return true; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  sitOpen: () => { ui.tab = 'settings'; ui.view = ''; ui.sub = 'sit'; window.scrollTo(0, 0); },
  sitEdit: v => {
    if (v === '$cost') { ui.form = { error: '', id: v, a: S.sit && S.sit.cost ? plain(S.sit.cost) : '' }; ui.sheet = 'sit'; return; }
    const x = E.situation(S, T(), S.sit).lines.find(y => y.id === v); if (!x) return;
    ui.form = { error: '', id: v, line: x, l: x.l, edit: !!x.add, sign: x.in ? 'in' : 'out', a: plain(x.dayB != null ? x.dayB : x.b) }; ui.sheet = 'sit';
  },
  sitAdd: v => { ui.form = { error: '', id: 'n' + Date.now().toString(36), isNew: true, edit: true, sign: v, l: '', a: '' }; ui.sheet = 'sit'; },
  sitSave: () => {
    const f = ui.form, a = f.a === '' ? NaN : parse(f.a), l = (f.l || '').trim(); if (!(a >= 0) || (f.edit && !a)) { f.error = 'Indiquez un montant.'; return; } if (f.edit && !l) { f.error = 'Donnez-lui un nom.'; return; }
    return siPut(s => { if (f.id === '$cost') s.cost = a; else if (f.edit) { const o = { id: f.id, l, a: f.sign === 'in' ? a : -a }, k = s.add.findIndex(x => x.id === f.id); if (k < 0) s.add.push(o); else s.add[k] = o; } else if (a === (f.line.dayA != null ? f.line.dayA : f.line.a)) delete s.ch[f.id]; else s.ch[f.id] = a; });
  },
  sitGone: () => siPut(s => { s.ch[ui.form.id] = 0; }),
  sitDrop: () => siPut(s => { const f = ui.form; if (f.id === '$cost') s.cost = 0; else { delete s.ch[f.id]; s.add = s.add.filter(x => x.id !== f.id); } }),
  sitClear: () => siPut(s => { s.ch = {}; s.add = []; s.cost = 0; })
});
