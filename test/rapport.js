/* Tests du bilan de patrimoine : moteur PDF (calc/pdf.js), statistiques (calc/rapport.js), risque et horloge fiscale (calc/bourse.js), mouvements d'un livret (calc/epargne.js). */
module.exports = function (E, eq) {
  const fs = require('fs'), path = require('path'), { pdfDoc } = require('../src/calc/pdf.js'), F = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/pdf/polices.json'), 'utf8'));
  F.data = {}; ['r', 'sb', 'num'].forEach(k => { F.data[k] = fs.readFileSync(path.join(__dirname, '../src/pdf/archivo-' + k + '.ttf')).toString('base64'); });
  const D = pdfDoc(F);
  /* mesure : somme des chasses, espace fine et insécable ramenées à l'insécable */
  eq('pdf : largeur', Math.round(D.width('10', 'r', 10) * 100), Math.round(F.fonts.r.w[0x31 - 32] * 2 / 10 * 100 / 10));
  eq('pdf : espace fine = insécable', D.width('1 000', 'r', 10), D.width('1 000', 'r', 10));
  eq('pdf : coupe', D.wrap('un deux trois quatre cinq six', 'r', 10, D.width('un deux trois', 'r', 10) + .1).join('|'), 'un deux trois|quatre cinq|six');
  eq('pdf : ellipse', /…$/.test(D.fit('Livret de développement durable et solidaire', 'r', 10, 60)) && D.width(D.fit('Livret de développement durable et solidaire', 'r', 10, 60), 'r', 10) <= 60, true);
  const p1 = D.page(); p1.text(40, 60, 'Épargne : −12,50 € (test)', { f: 'sb', s: 12 }); p1.mark('Synthèse', 60); p1.rect(40, 80, 100, 20, { fill: '#2236D9', op: .2, r: 4 });
  const p2 = D.page(); p2.text(555, 60, 'droite', { a: 'r' }); p2.line(40, 70, 555, 70, { c: '#E3E4E8', dash: [2, 2] });
  eq('pdf : alignement à droite', Math.round(p2.ops[0].x + p2.ops[0].w), 555);
  const out = D.toPDF({ title: 'Bilan de patrimoine', date: '20261214' });
  eq('pdf : en-tête', out.slice(0, 8), '%PDF-1.4');
  eq('pdf : pages', (out.match(/\/Type \/Page /g) || []).length, 2);
  const xr = Number(out.match(/startxref\n(\d+)/)[1]); eq('pdf : startxref', out.slice(xr, xr + 4), 'xref');
  const offs = out.slice(xr).split('\n').slice(3).filter(l => / 00000 n $/.test(l)).map(l => Number(l.slice(0, 10)));
  eq('pdf : table xref juste', offs.every((o, k) => out.slice(o, o + String(k + 1).length + 6) === (k + 1) + ' 0 obj'), true);
  eq('pdf : signe moins et accent', /\(\\311pargne : \\20112,50 \\200 \\\(test\\\)\) Tj/.test(out), true);
  eq('pdf : transparence', /\/ca 0\.2/.test(out), true);
  eq('pdf : signet', /\/Outlines/.test(out) && /\/Title <FEFF00530079006E0074006800E80073[0-9A-F]*>/.test(out), true);
  eq('pdf : trois polices', (out.match(/\/Subtype \/TrueType/g) || []).length, 3);
  eq('pdf : aperçu svg', /<text [^>]*>Épargne : −12,50 € \(test\)<\/text>/.test(D.toSVG(0)), true);
  /* statistiques */
  const st = E.seriesStats([100, 200, 300, null]);
  eq('stats', JSON.stringify([st.n, st.min, st.max, st.mean, st.sd, st.ch]), JSON.stringify([3, 100, 300, 200, 100, 200]));
  eq('stats : vide', E.seriesStats([]), null);
  const d = x => E.toDay(x), days = [d('2026-10-05'), d('2026-10-31'), d('2026-11-15'), d('2026-11-30'), d('2026-12-14')], ms = E.monthSteps(days, [1000, 1500, 1200, 1100, 1900], E.mkey);
  eq('mois : variations', ms.M.map(x => x.ch).join(','), '-400,800');
  eq('mois : meilleur, pire', [ms.best.ch, ms.worst.ch, ms.up].join(','), '800,-400,1');
  eq('palier : valeur au jour', [E.stepAt([{ i: 10, v: 5 }, { i: 20, v: 8 }], 9), E.stepAt([{ i: 10, v: 5 }, { i: 20, v: 8 }], 15), E.stepAt([{ i: 10, v: 5 }, { i: 20, v: 8 }], 25)].join(','), '0,5,8');
  /* risque : un versement n'est pas un gain */
  const pts = []; for (let k = 0; k < 15; k++) pts.push([E.iso(d('2026-11-01') + k), 1000 + (k >= 5 ? 500 : 0) + k * 10, 1000 + (k >= 5 ? 500 : 0)]);
  const R = E.pfRisk(pts, E.toDay);
  eq('risque : versement neutre', R.R[4].r.toFixed(4), (10 / 1040).toFixed(4));
  eq('risque : jamais de baisse', R.dd, 0);
  eq('risque : peu de points', E.pfRisk(pts.slice(0, 8), E.toDay), null);
  const dn = pts.map((p, k) => [p[0], k === 7 ? p[1] - 300 : p[1], p[2]]), R2 = E.pfRisk(dn, E.toDay);
  eq('risque : pire baisse datée', E.iso(R2.ddT) + ' ' + (R2.dd < -0.15), '2026-11-08 true');
  eq('risque : pire jour', E.iso(R2.worst.t), '2026-11-08');
  /* pas hebdomadaire : volatilité sur √52, « semaine » */
  { const wk = []; for (let k = 0; k < 20; k++) wk.push([E.iso(d('2026-01-05') + 7 * k), 1000 * (1 + (k % 2 ? .02 : -.02)), 1000]); const Rw = E.pfRisk(wk, E.toDay), Rd = E.pfRisk(wk.map((p, k) => [E.iso(d('2026-01-05') + k), p[1], p[2]]), E.toDay);
    eq('risque : pas de la semaine', Rw.per + ' ' + Rd.per, 'semaine jour'); eq('risque : annualisation', (Rd.vol / Rw.vol).toFixed(3), Math.sqrt(252 / 52).toFixed(3)); }
  /* horloge fiscale */
  const ck = E.envClock('PEA', d('2023-03-15'), d('2026-12-14'), E.parts, E.monthDay);
  eq('PEA : 5 ans', E.iso(ck.at) + ' ' + ck.done, '2028-03-15 false');
  eq('AV : 8 ans passés', E.envClock('Assurance vie', d('2016-01-10'), d('2026-12-14'), E.parts, E.monthDay).done, true);
  eq('CTO : pas d\'horloge', E.envClock('Compte-titres', d('2020-01-01'), d('2026-12-14'), E.parts, E.monthDay), null);
  /* point de départ d'un gain : tout ce qui vaut quelque chose aujourd'hui déjà suivi */
  eq('gain : un compte suivi plus tard', E.baseDay([{ v: 50, V: [0, 0, 40, 50] }, { v: 10, V: [9, 9, 9, 10] }]), 2);
  eq('gain : un bloc vide aujourd\'hui ne compte pas', E.baseDay([{ v: 0, V: [0, 0, 0, 0] }, { v: 10, V: [9, 9, 9, 10] }]), 0);
  eq('gain : cours pas chargés', E.baseDay([{ v: 50, V: [0, 0, 0, 50] }, { v: 10, V: [9, 9, 9, 10] }]), null);
  eq('gain : rien', E.baseDay([]), null);
  /* début du suivi : « pas suivi » n'est pas « 0 € » */
  { const D7 = [10, 20, 30, 40, 50], T = (...a) => { const r = E.trackDay(D7, ...a); return r.k + ' ' + r.who.join(); };
    eq('suivi : comptes saisis plus tard', T([500, 500, 700, 710, 720], [{ l: 'cpt', from: 25, V: [0, 0, 200, 210, 220], sure: true }]), '2 cpt');
    eq('suivi : depuis le début', T([500, 500, 700, 710, 720], [{ l: 'cpt', from: 10, V: [1, 1, 1, 1, 1], sure: true }]), '0 ');
    eq('suivi : livret ajouté, le total saute', T([500, 500, 500, 900, 900], [{ l: 'liv:0', from: 40, V: [0, 0, 0, 400, 400] }]), '3 liv:0');
    eq('suivi : livret ouvert avec l\'argent du compte, rien de caché', T([500, 500, 500, 505, 505], [{ l: 'liv:0', from: 40, V: [0, 0, 0, 400, 400] }]), '0 ');
    eq('suivi : petit livret, sans effet sur la courbe', T([50000, 50000, 50000, 50400, 50400], [{ l: 'liv:0', from: 40, V: [0, 0, 0, 400, 400] }]), '0 ');
    eq('suivi : le plus tardif donne la limite', T([0, 300, 300, 700, 700], [{ l: 'cpt', from: 20, V: [0, 300, 300, 300, 300], sure: true }, { l: 'liv:0', from: 35, V: [0, 0, 0, 400, 400] }]), '3 cpt,liv:0');
    eq('suivi : première saisie aujourd\'hui', T([0, 0, 0, 0, 90], [{ l: 'cpt', from: 50, V: [0, 0, 0, 0, 90], sure: true }]), '4 cpt');
    eq('suivi : aucune date', T([1, 1, 1, 1, 1], [{ l: 'liv:0', from: null, V: [0, 0, 0, 0, 0] }]), '0 '); }
  /* mouvements d'un livret : un relevé n'est pas un versement */
  const fl = E.savFlows([{ i: 10, amount: 5000 }, { i: 12, amount: -2000 }, { i: 13, bal: 90000 }, { i: 30, amount: 1000 }], 10, 20);
  eq('livret : mouvements', JSON.stringify(fl), JSON.stringify({ in: 5000, out: 2000, net: 3000, n: 2, int: 0 }));
};
