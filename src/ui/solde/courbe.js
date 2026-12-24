/* Solde · l'apparence de l'accueil : option « Accueil détaillé » (Fonctions optionnelles) et la transition après un changement.
   settings.names : les plus grosses marches à venir portent leur nom, dans le blanc au-dessus de la courbe ;
   settings.crop : la paie sort du cadre quand elle écrase la courbe ; settings.frais : le grand chiffre dit l'âge des soldes.
   Dépend de : E.summary (calc/engine.js), ravNow (solde/composer.js), chartHTML (solde/accueil.js), commit (socle/etat.js).
   Règle : aucun montant nouveau ; on ne change que la façon de montrer ceux de l'accueil. */
/* un montant à l'euro près */
const eur0 = v => fmt(Math.round(v / 100) * 100).replace(',00', '');
/* o : la courbe en cours de dessin (a dernière saisie, x0 à x1, X, Y, val, byDay, k points par centime, lens [gauche, droite] de la bulle
   au repos, pay {i, amount} si la paie sort du cadre). Un nom se pose au ras de sa marche, sans toucher la courbe, la bulle ni un autre nom. */
function stepNames(o) {
  const R = [], hid = S.settings.hidden, out = [], N = [];
  const free = (l, r, y) => l >= 4 && r <= 386 && y >= 4 && !(y < 58 && r > o.lens[0] && l < o.lens[1]) && !R.some(b => l < b[1] + 6 && r > b[0] - 6 && y < b[2] + 28 && y + 28 > b[2]);
  const roof = (l, r) => { let m = 1e9; for (let i = o.x0; i <= o.x1; i++) if (o.X(i + 1) > l && o.X(i) < r && o.val(i) != null) m = Math.min(m, o.Y(o.val(i))); return m; };
  const put = (n, amt, l, w, y, right, more) => { R.push([l, l + w, y]); out.push(`<span class="sn${right ? ' r' : ''}" aria-hidden="true" style="${right ? 'right:' + (100 - (l + w) / 3.9).toFixed(2) : 'left:' + (l / 3.9).toFixed(2)}%;top:${y.toFixed(1)}px"><b>${esc(n)}${more ? ` <small>(+${more})</small>` : ''}</b>${amt}</span>`); };
  const eur = v => (v < 0 ? '−' : '+') + (hid ? '••' : eur0(Math.abs(v))), wide = (n, a) => Math.max(n.length * 6.3, a.length * 6.2) + 2;
  if (o.pay) { const a = eur(o.pay.amount), w = wide('Paie', a), r = o.X(o.pay.i) - 10; if (roof(r - w, r) > 88 && free(r - w, r, 60)) put('Paie', a, r - w, w, 60, true); }
  if (!o.names) return out.join('');
  for (let i = Math.max(o.x0, o.a + 1); i <= o.x1; i++) {
    const L = (o.byDay[i] || []).filter(e => e.kind !== 'paie'); if (!L.length) continue;
    const v = L.reduce((t, e) => t + e.amount, 0); if (Math.abs(v) * o.k < 1.2) continue;
    /* l'opération nommée : la plus grosse dans le sens de la marche. Le montant écrit est le sien, jamais le total du jour ; (+n) : les autres */
    const same = L.filter(e => e.amount * v > 0), big = (same.length ? same : L).slice().sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount))[0], s = big.label.split(' : ')[0];
    N.push({ i, v, own: big.amount, more: L.length - 1, n: s.length > 15 ? s.slice(0, 14).trim() + '…' : s });
  }
  N.sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 3).forEach(c => {
    const a = eur(c.own), w = wide(c.n + (c.more ? ' (+' + c.more + ')' : ''), a), at = Math.min(o.Y(o.val(c.i)), c.i > o.x0 && o.val(c.i - 1) != null ? o.Y(o.val(c.i - 1)) : 1e9);
    /* à droite de sa marche, sinon à gauche ; la place la plus proche de la courbe */
    const P = [[o.X(c.i) + 4, false], [o.X(c.i + 1) - 4 - w, true]].map(([l, r]) => ({ l, r, y: roof(l, l + w) - 32 })).filter(p => free(p.l, p.l + w, p.y) && at - p.y < 62).sort((p, q) => q.y - p.y);
    if (P.length) put(c.n, a, P[0].l, w, P[0].y, P[0].r, c.more);
  });
  return out.join('');
}
/* la paie sort du cadre (option) : seulement si elle dépasse d'au moins moitié le reste de la courbe ; rend la nouvelle échelle, sinon null */
function cropTop(o) {
  if (!S.settings.crop || cdOn() || ui.range !== 'cycle' || o.pan) return null;
  let m = 0; for (let i = o.x0; i < o.pay.i; i++) { const v = o.val(i); if (v != null && v > m) m = v; }
  const p = o.val(o.pay.i); return m > 0 && p != null && p > m * 1.5 ? m * 1.12 : null;
}
/* le trait de coupe, en travers de la paie */
const cropCut = x => `<path d="M${(x - 7).toFixed(1)} 78L392 66V73L${(x - 7).toFixed(1)} 85Z" class="cut-f"/><path d="M${(x - 7).toFixed(1)} 78L392 66M${(x - 7).toFixed(1)} 85L392 73" class="cut-l" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/>`;

/* âge des soldes (option) : 0 exact ; 1 après plus de 3 jours (au-delà, « Mettre de côté » ne conseille plus rien non plus) ; 2 à partir de 7 jours, comme l'alerte */
const fresh = age => !S.settings.frais ? 0 : age >= 7 ? 2 : age > 3 ? 1 : 0;
const moneyF = (v, f) => f && !S.settings.hidden ? '≈ ' + eur0(v) : money(v);
/* le grand chiffre de l'accueil */
function ravBig(v, f) {
  if (S.settings.hidden) return '<span style="font-size:86px">••••</span>';
  const p = fmt(v).split(',');
  if (!f) return `<span style="font-size:86px">${p[0]}</span><span style="font-size:38px">,${p[1]}</span>`;
  const e = eur0(v).replace(/\s?€$/, '');
  return `<span class="rv-a">≈</span><span class="rv-n${f > 1 ? ' old' : ''}"><span style="font-size:86px">${e}</span><span style="font-size:38px"> €</span></span>`;
}

/* Voir ce qui change : après une saisie ou une opération enregistrée depuis l'accueil, le grand chiffre va de l'ancien au nouveau et
   l'ancienne courbe s'efface. Rien si les montants sont masqués ou si le téléphone réduit les animations. */
const MV_N = 900, MV_C = 1700;
function mvArm() {
  try {
    if (!S || S.settings.hidden || ui.tab !== 'home' || ui.view || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const s = E.summary(S, T()); return { v: ravNow(s).v, P: s.P.v, a: S.anchor, H: S.history, t0: 0 };
  } catch (e) { return null; }
}
/* solde d'avant, un jour donné : prévu, ou saisi */
const mvVal = (m, i) => { if (i >= m.a) return m.P[i]; let v = null; for (const h of m.H) { if (h.i <= i) v = h.v; else break; } return v; };
/* l'ancienne courbe, sombre au-dessus de la nouvelle et blanche dedans ; un nouveau rendu reprend l'effacement où il en est */
const mvPath = d => { const c = `class="mv-old" style="animation-delay:-${ui.mv.t0 ? Date.now() - ui.mv.t0 : 0}ms" fill="none" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"`; return `<path d="${d}" stroke="var(--mv)" ${c}/><g clip-path="url(#c-in)"><path d="${d}" stroke="#fff" ${c}/></g>`; };
function mvRun() {
  const m = ui.mv; if (!m) return; let v; try { const s = E.summary(S, T()); v = ravNow(s).v; m.f = fresh(s.age); } catch (e) { ui.mv = null; return; }
  m.t0 = Date.now();
  const end = () => { if (ui.mv === m) { ui.mv = null; document.querySelectorAll('.mv-old').forEach(x => x.remove()); } };
  setTimeout(end, MV_C);
  if (Math.abs(v - m.v) < 100) return;
  const step = () => {
    if (ui.mv !== m) return; const p = Math.min(1, (Date.now() - m.t0) / MV_N), x = p < 1 ? Math.round(m.v + (v - m.v) * (1 - Math.pow(1 - p, 3))) : v, b = document.getElementById('c-rav'); if (!b) return;
    if (S.settings.hidden) return; b.innerHTML = ravBig(x, m.f); if (p < 1) requestAnimationFrame(step);
  };
  step();
}
