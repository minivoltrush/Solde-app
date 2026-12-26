/* Budget · l'onglet Budget (ui.tab === 'budget') : ce que devient la paie en cours. En tête, ce qui en reste libre ; une bande par poste, haute comme
   son montant, pleine pour ce qui est parti, hachurée pour ce qui doit encore partir ; dessous, tout ce qui règle le budget et de quoi regarder
   de plus près (budget/apercus.js), puis des raccourcis vers les outils de l'app (budget/raccourcis.js). En haut, l'entrée des Réglages de toute l'app (tabTop, socle/navigation.js).
   Dépend de : E.budget (calc/budget.js), fxDay, fxReal (solde/flux.js), ravNow (solde/composer.js), pgName (epargne/programme.js), budRows, budTiles.
   Règle : l'app calcule tout, rien ne se saisit ici. Mêmes montants que « Ce cycle » du Cash flow et que l'accueil, au centime. Les premières
   semaines, sans solde d'avant la paie, un mois ordinaire : ni parti ni à venir. Pas de catégories : les postes viennent de la nature des opérations. */
const BU = { fixe: ['Échéances', '#575A63'], abo: ['Abonnements', '#7B4FD6'], side: ['Mis de côté', '#12907A'], trip: ['Projets', '#E0602B'], exc: ['Exceptionnel', '#E0A100'], vie: ['Quotidien', '#2236D9'] };
const budData = () => { const t = T(); return E.budget(S, t, { abos: featOn('abos'), day: fxDay(t), real: fxReal(t) }); };
const budAnd = L => L.length > 2 ? L.slice(0, 2).join(', ') + '…' : L.join(' et ');
/* sous le nom d'un poste : où il en est, une ligne ou deux (trois pour un quotidien qui s'écarte du prévu) */
function budSub(b, B) {
  const names = budAnd([...new Set(b.items.map(x => x.dest && b.k === 'side' ? pgName(x.dest) || x.label : x.label))]), left = b.a - b.g;
  if (B.mode === 'type') return [b.k === 'vie' ? money(B.daily) + ' par jour' : b.k === 'side' || b.items.length < 2 ? names : b.items.length + (b.k === 'abo' ? ' abonnements, ramenés' : ' échéances, ramenées') + ' au mois'];
  if (b.k === 'vie') { const d = b.g - b.plan; return [b.g > 0 ? money(b.g) + ' partis' : 'Rien de dépensé encore', left > 0 ? money(left) + ' pour ' + days(b.left) : '', S.daily.on && Math.abs(d) > 1000 ? `<span class="${d > 0 ? 'down' : 'up'}">${money(Math.abs(d))} de ${d > 0 ? 'plus' : 'moins'} que prévu</span>` : ''].filter(Boolean); }
  const N = b.items.filter(x => x.nx != null).map(x => x.nx), when = b.items.some(x => x.late) ? 'en retard' : N.length ? (new Set(N).size > 1 ? 'dès ' : '') + dWhen(Math.min(...N)) : '';
  const own = b.k === 'fixe' || b.k === 'abo', st = left > 0 ? (b.g > 0 ? 'encore ' + money(left) : own || !when ? 'à venir' : '') + (when ? (b.g > 0 || own ? ', ' : '') + when : '') : { side: 'c\'est fait', exc: 'c\'est payé' }[b.k] || 'tout est parti';
  return own ? [st] : names.length + st.length < (Math.min(480, innerWidth) - 182) / 6.4 - 2 ? [names + ', ' + st] : [names, st];
}
/* Les bandes : hauteur = montant, à l'échelle de ce qui rentre (de ce qui sort, si c'est plus). Le nom d'un poste est en haut de sa bande, au
   milieu si elle est basse ; trop serrés, les noms s'écartent et un filet les relie. Une bande haute donne ses plus grosses lignes. */
function budBands(B) {
  const type = B.mode === 'type', over = B.free < 0, top = Math.max(B.tin, B.tin - B.free), GAP = 4;
  const P = B.B.map(b => ({ k: b.k, b, a: b.a, n: BU[b.k][0], c: BU[b.k][1], sub: budSub(b, B) })); if (B.free > 0) P.push({ k: 'free', a: B.free, n: 'Libre', c: '#101114', sub: ['pour l\'imprévu ou l\'épargne'] });
  const lh = p => 19 + 15 * p.sub.length, H = Math.max(372 + 22 * Math.max(0, P.length - 5), P.reduce((s, p) => s + lh(p) + 8, -8)), k = (H - GAP * (P.length - 1)) / top;
  let y = 0; P.forEach(p => { p.h = Math.max(2, p.a * k); p.y = y; y += p.h + GAP; }); const HT = Math.max(H, y - GAP);
  /* les lignes d'un poste : ce que sa bande laisse de place, sans pousser les noms des autres hors de la colonne */
  const rows = (p, room) => { const L = p.b && p.k !== 'vie' ? p.b.items : [], n = L.length <= room ? L.length : room - 1; p.list = L.length > 1 && n > 1 ? L.slice(0, n) : []; p.more = p.list.length ? L.length - n : 0; p.lh = lh(p) + (p.list.length ? 13 + 17 * (p.list.length + (p.more ? 1 : 0)) : 0); };
  let free = HT - P.reduce((s, p) => s + lh(p) + 8, -8); P.forEach(p => { rows(p, Math.floor((Math.min(p.h - lh(p), free) - 14) / 17)); free -= p.lh - lh(p); });
  P.forEach((p, j) => { p.ly = Math.max(p.h >= Math.max(58, p.lh) ? p.y : p.y + (p.h - p.lh) / 2, j ? P[j - 1].ly + P[j - 1].lh + 8 : 0); });
  for (let j = P.length - 1, m = HT; j >= 0; j--) { P[j].ly = Math.min(P[j].ly, m - P[j].lh); m = P[j].ly - 8; }
  const px = v => v.toFixed(1) + 'px';
  /* un filet entre deux lignes d'un poste, si elles se voient */
  const cuts = p => { let c = 0; return !p.b || p.k === 'vie' ? '' : p.b.items.slice(0, -1).map(x => { c += x.a * k; return x.a * k >= 4 ? `<u style="top:${px(c)}"></u>` : ''; }).join(''); };
  const band = p => p.k === 'free' ? `<i class="bu-b free" style="top:${px(p.y)};height:${px(p.h)}"></i>` : `<button class="bu-b" style="top:${px(p.y)};height:${px(p.h)};color:${p.c}" data-a="buGo" data-v="${p.k}" tabindex="-1" aria-hidden="true"><i style="width:${type ? 100 : (p.b.g / p.a * 100).toFixed(1)}%"></i>${cuts(p)}</button>`;
  const link = p => { const a = p.y + p.h / 2, b = p.ly + 9; return b >= p.y - 1 && b <= p.y + p.h + 1 ? '' : `<svg class="bu-x" style="top:${px(Math.min(a, b) - 1)}" width="13" height="${(Math.abs(a - b) + 2).toFixed(1)}" aria-hidden="true"><path d="M0 ${(a - Math.min(a, b) + 1).toFixed(1)}C7 ${(a - Math.min(a, b) + 1).toFixed(1)} 6 ${(b - Math.min(a, b) + 1).toFixed(1)} 12 ${(b - Math.min(a, b) + 1).toFixed(1)}" fill="none" stroke="${p.c}" stroke-width="1.2"/></svg>`; };
  const lab = p => { const tg = p.k === 'free' ? 'div' : 'button'; return `<${tg} class="bu-l" style="top:${px(p.ly)};height:${px(p.lh)}"${p.k === 'free' ? '' : ` data-a="buGo" data-v="${p.k}"`}><span class="bu-t"><b>${p.n}</b><b>${money(p.a)}</b></span>${p.sub.map(x => `<span class="bu-s">${/^<span/.test(x) ? x : esc(x)}</span>`).join('')}${p.list.length ? `<span class="bu-i">${p.list.map(x => `<span${type || x.nx == null ? '' : ' class="nx"'}><span>${esc(x.label)}</span><span>${money(x.a)}</span></span>`).join('')}${p.more ? `<span><span>et ${p.more} autre${p.more > 1 ? 's' : ''}</span></span>` : ''}</span>` : ''}</${tg}>`; };
  /* plus de sorties que de rentrées : l'endroit où la paie s'arrête */
  let end = ''; if (over) { let r = B.tin; for (const p of P) { if (r <= p.a) { end = `<i class="bu-end" style="top:${px(p.y + r * k)}"><b>fin de ${B.more.a ? 'ce qui rentre' : 'la paie'}</b></i>`; break; } r -= p.a; } }
  return `<div class="bu-g" style="height:${px(HT)}">${P.map(band).join('')}${end}${P.map(link).join('')}${P.map(lab).join('')}</div>${type ? '' : `<div class="bu-lg" aria-hidden="true"><span><i></i>parti</span>${P.some(p => p.b && p.b.a > p.b.g) ? '<span><i class="nx"></i>à venir</span>' : ''}</div>`}`;
}
/* Le lien avec l'accueil, au centime : le reste à vivre compte aussi ce qui restait avant cette paie et le quotidien à venir (retirés ou non selon
   Composer). Sans montants si le solde d'avant la paie ne colle pas, ou s'ils sont masqués. */
function budHome(B) {
  if (cdOn()) return 'L\'accueil part de votre compte et y retire chaque débit de la carte à sa date : son chiffre est différent.';
  const s = E.summary(S, T()), X = ravNow(s), { q, pd, mat } = X.parts, V = B.eve, H = v => `<b>${money(v)}</b>`, was = V.before - (s.res - V.env), next = s.raw - V.v, up = [], dn = [];
  const put = (v, l, l2) => { if (v > 0) up.push([v, l]); else if (v < 0) dn.push([-v, l2 || l]); };
  put(was, 'qui restaient avant cette paie', 'de découvert avant cette paie'); if (!q.on) put(next, 'de quotidien à venir'); put(-s.saving, 'mis de côté pour la fin du cycle'); if (pd.on) put(-pd.a, 'à débiter'); if (mat.on) put(-mat.a, 'de matelas');
  const sum = up.reduce((x, y) => x + y[0], 0) - dn.reduce((x, y) => x + y[0], 0), say = L => L.map(([v, l]) => H(v) + ' ' + l), and = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : L[0];
  if (!V.ok || S.settings.hidden || B.free + sum !== X.v) return `L'accueil compte en plus ce qui restait avant cette paie${q.on ? '' : ' et le quotidien à venir'}.`;
  return !up.length && !dn.length ? 'C\'est aussi le chiffre de l\'accueil.' : `L'accueil dit ${H(X.v)} : ${and((B.free > 0 ? ['ces ' + H(B.free)] : []).concat(say(up)))}${dn.length || B.free < 0 ? ', moins ' + and((B.free < 0 ? ['ces ' + H(-B.free)] : []).concat(say(dn))) : ''}.`;
}
const budBig = v => { const p = fmt(Math.abs(v)).split(','); return S.settings.hidden ? '<span>••••</span>' : `<span>${p[0]}</span><small>,${p[1]}</small>`; };
/* la période : la paie qui l'ouvre, les autres rentrées s'il y en a, le jour où l'on en est */
function budWhich(B) {
  const m = B.more, P = B.pay, late = m.items.filter(x => x.nx != null).reduce((s, x) => s + x.a, 0), oth = m.a ? `<br>Autres rentrées : ${money(m.a)}${late ? late === m.a ? ', à venir' : ', dont ' + money(late) + ' à venir' : ''}` : '';
  if (B.mode === 'type') return `Un mois ordinaire${P ? `, ${money(P.a)} de paie` : ''}${oth}`;
  if (cdOn()) return `Du ${dm(B.from)} au ${dm(B.to)} · jour ${B.n} sur ${B.days}<br>Paie ${P.nx != null ? 'attendue ' + dWhen(P.nx) : 'du ' + dm(P.i)}, ${money(P.a)}${oth}`;
  return `Paie ${P.nx != null ? 'attendue ' + dWhen(P.nx) : 'du ' + dm(P.i)}, ${money(P.a)} · jour ${B.n} sur ${B.days}${oth}`;
}
function budget() {
  const B = budData(), type = B.mode === 'type', top = tabTop('Budget', true);
  const head = !B.tin ? `<p class="bu-p">Indiquez votre paie et ce qui revient chaque mois : loyer, abonnements, remboursements. Cette page vous dira ce que devient chaque paie, et ce qui en reste libre.</p><div class="bu-ac"><button class="btn pri" data-a="sub" data-v="pay">Votre paie</button><button class="btn" data-a="newRule">Ajouter une échéance</button></div>`
    : `<div class="mut bu-w">${budWhich(B)}</div><div class="bu-k">${B.free < 0 ? 'Il manque' : 'Libre'} ${type ? 'chaque mois' : cdW('sur cette paie', 'sur cette période')}</div><div class="num bu-n${B.free < 0 ? ' down' : ''}">${budBig(B.free)}</div>${budBands(B)}<div class="mut bu-f">${type ? 'Chaque échéance est ramenée au mois. ' + cdW('Après votre prochaine paie, cette page suivra ce qui est parti et ce qui doit encore partir.', 'Aucune paie ne tombe dans la période de la carte.') : budHome(B)}</div>`;
  return `<main class="page bu">${top}${head}<div class="bu-rs">${budRows(B)}</div>${budTiles(B)}${budShort()}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* un poste ouvre la page qui le règle ; l'exceptionnel, son détail dans le Cash flow */
  buGo: v => {
    if (v === 'abo') return A.aboGo(); if (v === 'side' && !E.progPlans(S, T()).length) return A.tab('savings');
    if (v === 'exc') { if (!featOn('flux')) return A.tab('home'); A.fluxGo(); ui.fxMode = 'cycle'; ui.fxSel = 'exc'; return; }
    A.sub({ fixe: 'monthly', side: 'prog', trip: 'trips', vie: 'daily' }[v]);
  }
});
