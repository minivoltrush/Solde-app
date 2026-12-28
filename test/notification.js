/* La notification du jour : l'ordre, le titre, ce qui tient (calc/notification.js), et les soixante soirs du plan (E.plan). */
module.exports = (E, eq) => {
  const J = JSON.stringify, H = () => ({ a: '46 €', m: 'par jour', u: 'jusqu\'au 28 déc.', v: '922 €', vl: 'reste à vivre', t: '46 € par jour', y: '46 € par jour jusqu\'au 28 déc.', z: 'Reste à vivre 922 €' }), f = v => v + ' c';
  const op = (w, v) => ({ w, a: f(v), v }), dem = L => ({ o: 4, l: 'Demain', list: L, f, say: 'Demain : ' + L.map(x => x.w).join() }), todo = (w, x) => Object.assign({ o: 2, l: 'À faire', w, c: 'F', say: 'À faire : ' + w }, x);
  const sem = { o: 6, l: 'Semaine', w: 'Disponible', a: '39 €', say: 'Semaine : 39 €' }, rien = { o: 4, l: 'Demain', w: 'Rien de prévu', say: 'Rien de prévu demain', weak: 2 }, al = { o: 0, l: 'Alerte', w: 'Sous zéro', c: 'A', sub: [{ w: 'au plus bas', a: '−1', c: '-' }], say: 'Sous zéro le 24', top: true };
  const lab = r => r.map(x => (x.l || '·') + ' ' + x.w + (x.a ? ' ' + x.a : '')).join(' | ');
  let r = E.notifLay(H(), [sem, dem([op('Loyer', -740)]), todo('virement', { sub: [{ w: 'puis 2 parts' }] })]);
  eq('notification : toujours le même ordre', lab(r.r), 'À faire virement | · puis 2 parts | Demain Loyer -740 c | Semaine Disponible 39 €'); eq('notification : le montant par jour en titre, ce qui est à faire dessous', r.t + ' / ' + r.b, '46 € par jour / À faire : virement');
  eq('notification : le chiffre de tête', J(r.g), '{"a":"46 €","m":"par jour","u":"jusqu\'au 28 déc.","v":"922 €","vl":"reste à vivre","c":""}');
  r = E.notifLay(H(), [dem([op('Loyer', -740)]), al]); eq('notification : sous zéro passe devant tout', r.t + ' / ' + r.b + ' / ' + lab(r.r), 'Sous zéro le 24 / 46 € par jour jusqu\'au 28 déc. / Alerte Sous zéro | · au plus bas −1 | Demain Loyer -740 c');
  eq('notification : rien de spécial', [r = E.notifLay(H(), [rien]), r.b + ' / ' + lab(r.r)][1], 'Rien de prévu demain / Demain Rien de prévu'); eq('notification : un chiffre et rien d\'autre', E.notifLay(H(), []).b, 'Reste à vivre 922 €');
  eq('notification : des soldes anciens ne cachent pas ce qui tombe demain', E.notifLay(H(), [todo('mettre à jour', { weak: 1 }), dem([op('Loyer', -740)])]).b, 'Demain : Loyer'); eq('notification : mais passent devant « rien »', E.notifLay(H(), [todo('mettre à jour', { weak: 1 }), rien]).b, 'À faire : mettre à jour');
  eq('notification : deux choses à faire, un seul libellé', lab(E.notifLay(H(), [todo('a'), todo('b')]).r), 'À faire a | · b');
  const bt = todo('fixer', { opt: true, weak: 1, t: 'Fixer ?', sub: [{ w: 'du 7 au 13' }] }); eq('notification : ce qu\'un bouton dit déjà n\'est pas répété', lab(E.notifLay(H(), [bt, sem]).r), 'Semaine Disponible 39 €'); r = E.notifLay(null, [bt]); eq('notification : seul, il a sa ligne et son titre', r.t + ' / ' + r.b + ' / ' + lab(r.r) + ' / ' + r.g, 'Fixer ? / du 7 au 13 / À faire fixer | · du 7 au 13 / null');
  eq('notification : rien à signaler, rien d\'envoyé', J(E.notifLay(null, [])), '{"t":"","b":"","g":null,"r":[]}');
  /* la place : cinq lignes, jamais plus, et aucune somme perdue */
  const O = [op('A', -10), op('B', -500), op('C', 30), op('D', -200)];
  eq('notification : trois opérations tiennent', lab(E.notifLay(H(), [dem(O.slice(0, 3))]).r), 'Demain A -10 c | · B -500 c | · C 30 c');
  eq('notification : quatre avec la semaine, encore', E.notifLay(H(), [dem(O), sem]).r.length, 5); eq('notification : moins de place, les plus grosses et le reste compté', lab(E.notifLay(H(), [todo('a'), dem(O), sem]).r), 'À faire a | Demain B -500 c | · D -200 c | · et 2 autres 20 c | Semaine Disponible 39 €');
  eq('notification : une seule ligne, leur nombre et leur somme', lab(E.notifLay(H(), [todo('a'), todo('b'), todo('c'), dem(O), sem]).r), 'À faire a | · b | · c | Demain 4 opérations -680 c | Semaine Disponible 39 €');
  eq('notification : trop de sujets, « rien » part d\'abord', lab(E.notifLay(H(), [todo('a'), todo('b'), todo('c'), todo('d'), rien, sem]).r), 'À faire a | · b | · c | · d | Semaine Disponible 39 €');
  eq('notification : et le surplus est dit', lab(E.notifLay(H(), [todo('a'), todo('b'), todo('c'), todo('d'), dem(O), sem]).r), 'À faire a | · b | · c | · d | · et 2 autres, dans Solde');
  const st = { savings: [{ id: 'l1', name: 'Livret A' }, { id: 'l2', name: 'Vacances' }], invest: { accounts: [{ id: 'p', name: 'PEA' }] } }; eq('notification : où va le virement', ['l1', 'l2', 'i:p', 'bourse', 'zz'].map(d => E.notifTo(st, d)).join(), 'le Livret A,Vacances,le PEA,la Bourse,');
  /* les soixante soirs des données fictives, de plusieurs jours de départ : le titre dit vrai, rien de ce qui tombe demain ne manque */
  const m = c => (c / 100).toFixed(2), bad = []; let nb = 0;
  for (let k = 0; k < 24; k += 3) { const t = E.toDay('2026-12-04') + k, S = E.demo(t); S.notif.hour = 19; E.plan(S, t, m, i => 'j' + i).forEach((p, j) => {
    nb++; const d = t + j, s = E.summary(S, d + 1), X = E.ravMix(S, s, {}), pay = E.paydays(S, d + 1).find(x => x.i === d + 1), say = x => bad.push(p.d + ' ' + x), T = E.ops(S, Math.max(d, S.anchor), d + 1).filter(x => x.i === d + 1 && E.tripOpens(S, x));
    if (p.r.length > 5) say('plus de cinq lignes'); if (!p.g || !p.t || !p.b) say('incomplète'); if (new Set(p.r.map(x => x.l).filter(Boolean)).size !== p.r.filter(x => x.l).length) say('libellé en double');
    const neg = s.neg !== null && s.neg <= s.to; if (!neg && !pay && p.t !== m(X.perDay) + ' par jour' || p.g && !pay && !neg && p.g.u !== 'jusqu\'au j' + s.last) say('titre ' + p.t); if (!neg && pay && p.t !== 'Paie demain : +' + m(pay.amount)) say('titre de paie ' + p.t);
    if (!pay && (p.g.a !== m(X.perDay) || p.g.v !== m(X.v))) say('chiffre de tête'); if (p.s !== (d > S.anchor ? 'soldes du j' + S.anchor : 'soldes à jour')) say('âge ' + p.s);
    const i = p.r.findIndex(x => x.l === 'Demain'), D = i < 0 ? [] : p.r.slice(i).filter((x, q, A) => A.slice(0, q + 1).every((y, z) => !z || !y.l)), sum = D.reduce((a, x) => a + (x.a ? Math.round(Number(x.a) * 100) : 0), 0), want = T.filter(x => !(pay && x.kind === 'paie')).reduce((a, x) => a + x.amount, 0);
    if (sum !== want) say('demain ' + sum + ' au lieu de ' + want);
  }); }
  eq('notification : ' + nb + ' soirs, titre, tête, âge des soldes et opérations du lendemain', bad.slice(0, 3).join(' ; '), '');
};
