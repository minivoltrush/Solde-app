/* Intérêts versés sur un livret (calc/epargne.js) : période, calcul, à compter, versements sans intérêts. Lancé par test/run.js. */
module.exports = (E, eq) => {
  const ok = (v, n) => eq(n, v, true);
  const D = E.toDay, st = E.blank(D('2026-12-22'));
  const A = (o) => Object.assign({ id: 'a', type: 'livretA', start: { i: D('2025-01-01'), v: 1000000 }, ops: [], rates: [] }, o);
  /* 2025 : 10 000 € à 3 % (janvier), 2,4 % (février à juillet), 1,7 % (août à décembre) */
  const calc = Math.round(1000000 * (3 * 1 + 2.4 * 6 + 1.7 * 5) / 100 / 12), y25 = [D('2025-01-01'), D('2025-12-31')];
  const a = A(), due = E.intDue(st, a, D('2026-12-22'));
  ok(due.length === 1 && due[0].per.join() === y25.join() && due[0].i === D('2025-12-31') && due[0].net === calc, 'intérêts : ceux de 2025 manquent, ' + (due[0] || {}).net + ' = ' + calc);
  ok(E.intDue(st, a, D('2027-01-01')).length === 2, 'intérêts : le 1er janvier, ceux de 2026 aussi');
  ok(E.intDue(st, a, D('2025-12-31')).length === 0, 'intérêts : rien avant la fin de l\'année');
  const b = A({ ops: [{ id: 'i', i: y25[1], amount: calc, label: 'Intérêts 2025', int: y25 }, { id: 'v', i: D('2025-06-10'), amount: 5000, label: '' }] });
  ok(E.intDue(st, b, D('2026-06-01')).length === 0, 'intérêts : comptés, plus proposés');
  ok(E.savFlows(b.ops, y25[0], y25[1]).in === 5000 && E.savFlows(b.ops, y25[0], y25[1]).int === calc, 'intérêts : hors des versements');
  ok(E.intPaid(b, y25[0], y25[1], b.ops).full && E.intPaid(b, y25[0], y25[1], b.ops).a === calc, 'intérêts : l\'année est couverte');
  ok(E.savingAt(b, y25[1], b.ops) === 1005000 + calc, 'intérêts : dans le solde');
  ok(Math.abs(E.intCalc(b, y25, b.ops).gross - E.intCalc(A({ ops: [b.ops[1]] }), y25, [b.ops[1]]).gross) < 1, 'intérêts : leur propre versement ne change pas le calcul');
  ok(E.interest(b, 2026, D('2027-01-01'), b.ops).rows[0].bal === 1005000 + calc, 'intérêts : ils rapportent dès la 1re quinzaine de janvier');
  ok(E.intDue(st, A({ ops: [{ id: 'r', i: D('2026-01-10'), bal: 1100000 }] }), D('2026-12-22')).length === 0, 'intérêts : un relevé postérieur les contient déjà');
  ok(E.intDue(st, A({ ops: [{ id: 'r', i: D('2025-11-10'), bal: 1100000 }] }), D('2026-12-22')).length === 1, 'intérêts : un relevé d\'avant ne les contient pas');
  ok(E.intDue(st, A({ ops: [{ id: 'r', i: D('2026-01-02'), amount: 900, label: 'INTERETS 2025' }] }), D('2026-12-22')).length === 0, 'intérêts : libellé reconnu, versés le 2 janvier');
  ok(E.intDue(st, A({ start: { i: D('2026-01-01'), v: 1000 } }), D('2026-12-22')).length === 0, 'intérêts : rien avant l\'ouverture');
  /* livret bancaire : au trimestre, au mois, ailleurs ; net de 31,4 % */
  const L = o => A(Object.assign({ type: 'livret', start: { i: D('2026-01-01'), v: 1200000 }, rates: [{ i: D('2026-01-01'), r: 2 }] }, o));
  const q = E.intDue(st, L({ ip: 'q' }), D('2026-12-22'));
  ok(q.length === 3 && q[0].per[0] === D('2026-07-01') && q[0].per[1] === D('2026-09-30') && q[0].gross === 6000 && q[0].net === 4116, 'intérêts : trimestre, 60 € bruts, 41,16 € nets');
  ok(E.intDue(st, L({ ip: 'm' }), D('2026-12-22'))[0].gross === 2000, 'intérêts : mois de novembre, 20 € bruts');
  ok(E.intDue(st, L({ ip: 'n' }), D('2027-12-22')).length === 0 && E.intDue(st, L({}), D('2026-12-22')).length === 0, 'intérêts : versés ailleurs, ou année en cours : rien');
  const c = E.intDue(st, A({ type: 'cat', end: D('2026-06-30'), start: { i: D('2026-01-01'), v: 1000000 }, rates: [{ i: D('2026-01-01'), r: 3 }] }), D('2026-07-01'));
  ok(c.length === 1 && c[0].gross === Math.round(1000000 * .03 * 181 / 365), 'intérêts : compte à terme, à l\'échéance');
  const P = r => A({ type: 'parts', start: { i: D('2025-01-01'), v: 200000 }, rates: [{ i: D('2025-01-01'), r: 3 }], parts: { nominal: 2000, lots: [], pay: 4, reinvest: r } });
  ok(E.intDue(st, P(true), D('2026-04-30')).length === 0 && E.intDue(st, P(true), D('2026-05-01'))[0].i === D('2026-05-01') && E.intDue(st, P(false), D('2026-12-01')).length === 0, 'intérêts : parts sociales, au mois de l\'assemblée, si réinvesties');
};
