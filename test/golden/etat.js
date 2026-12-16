/* État fixe du golden : construit avec le moteur à partir de test/fixture.json, puis enrichi pour toucher chaque écran.
   node test/golden/etat.js > test/golden/etat.json   (à ne relancer que pour changer volontairement l'état de référence) */
const E = require('../../src/calc/engine.js'), D = require('../fixture.json');
const d = s => E.toDay(s), ts = (s, h, m) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), h - 1, m || 0); // heure de Paris (hiver, UTC+1)
let S = E.fromLegacy(D, d('2026-11-27'));
S.banks[0].name = 'LCL'; S.banks[1].name = 'BoursoBank';
S.daily = { on: true, amount: 1400, auto: false, ai: false };
S.dailyHist = [{ i: d('2026-11-20'), a: 1300 }, { i: d('2026-11-29'), a: 1400 }];
S.settings = { hidden: false, tour: 1, guide: false, hAct: [8, 22], inspect: true, rulesOn: true, passbook: true, surplus: true, featCol: true, live: false, workdays: false };
S.notif = { on: true, hour: 20, minute: 0, weekly: false, low: 30000, staleDays: 7, wkDay: 6, kinds: Object.assign({}, E.KINDS) };
S.monthly.push({ id: 'mq', day: 15, amount: -9000, label: 'Assurance auto', on: true, every: 3, mk: E.mkey(d('2026-12-15')), from: d('2026-01-01') });
S.monthly.push({ id: 'mv', day: 10, amount: -5000, label: 'Épargne LEP', on: true, dest: 'l2', destFrom: d('2026-01-01'), from: d('2026-01-01') });
S.extras.push({ id: 'x9', i: d('2026-12-12'), amount: -12000, label: 'Cadeau', dest: '' });
/* saisies successives, chacune par E.update (comme l'app) */
const U = (day, h, bal, late, early) => { const i = d(day), due = E.due(S, i), id = lab => (due.find(o => o.label === lab) || {}).id; S = E.update(S, i, bal, (late || []).map(id).filter(Boolean), (early || []).map(id).filter(Boolean), null, ts(day, h)); };
U('2026-11-29', 21, { b1: 163000, b2: 36000 });
U('2026-12-01', 20, { b1: 141500, b2: 35600 });
U('2026-12-03', 9, { b1: 139000 });
U('2026-12-03', 21, { b1: 137200 });
U('2026-12-05', 19, { b1: 192000, b2: 35000 }, ['Remboursement Hugo']);
S.log[2].note = 'Courses de la semaine'; S.log[4].exc = 4000;
S.weekDly = { [E.weekMon(d('2026-12-08'))]: { m: 'perso', a: 1500, at: d('2026-12-07') }, [E.weekMon(d('2026-11-30'))]: { m: 'auto', a: 1650, at: d('2026-11-30') } };
S.trips = [{ id: 't1', name: 'Lisbonne', start: d('2026-12-18'), end: d('2026-12-21'), budget: 40000 }];
S.extras.push({ id: 'x10', i: d('2026-12-18'), amount: -15000, label: 'Hôtel', trip: 't1', dest: '' });
S.recv = [{ id: 'r1', name: 'Remboursement mutuelle', mode: 'about', a: 4500, due: 'month', dueI: d('2026-11-30'), bank: 'b1', got: null },
  { id: 'r2', name: 'Prime', mode: 'range', a: 0, lo: 30000, hi: 50000, due: 'year', dueI: d('2026-12-31'), bank: '', got: null },
  { id: 'r3', name: 'Caution', mode: 'sure', a: 60000, due: 'none', dueI: null, bank: 'b1', got: { t: ts('2026-12-05', 12), a: 60000, i: d('2026-12-05') } }];
S.pend = [{ id: 'p1', name: 'Restaurant', a: 3800, i: d('2026-12-06'), bank: 'b1', done: null }, { id: 'p2', name: 'Billet de train', a: 6400, i: d('2026-12-01'), bank: 'b2', done: { i: d('2026-12-03') } }];
S.savings = [
  { id: 'l1', type: 'livretA', name: 'Livret A', bank: 'LCL', start: { i: d('2025-01-01'), v: 800000 }, ops: [{ id: 's1', i: d('2025-06-10'), amount: 50000, label: 'Versement' }, { id: 's2', i: d('2026-03-02'), amount: -20000, label: 'Retrait' }, { id: 's3', i: d('2026-09-01'), bal: 845000, label: 'Relevé' }] },
  { id: 'l2', type: 'lep', name: 'LEP', bank: 'BoursoBank', start: { i: d('2026-01-01'), v: 500000 }, ops: [{ id: 's4', i: d('2026-04-04'), amount: 30000, label: '' }] },
  { id: 'l3', type: 'pel', name: '', bank: 'LCL', open: d('2024-03-15'), start: { i: d('2024-03-15'), v: 100000 }, ops: [{ id: 's5', i: d('2025-03-15'), amount: 54000 }, { id: 's6', i: d('2026-03-15'), amount: 30000 }] },
  { id: 'l4', type: 'livret', name: 'Livret boosté', bank: 'BoursoBank', start: { i: d('2026-06-01'), v: 300000 }, ops: [], rates: [{ i: d('2026-06-01'), r: 3.5 }, { i: d('2026-10-01'), r: 2 }] }];
const ord = (id, day, side, qty, price, fees, fx) => Object.assign({ id, i: d(day), side, qty, price, fees }, fx != null ? { fx } : {});
S.invest = { remindDay: 10, fx: { USD: { r: 0.92, t: ts('2026-12-08', 14), src: 'BCE' } },
  holdings: [
    { sym: 'CW8.PA', name: 'Amundi MSCI World UCITS ETF', env: 'PEA', bank: 'BoursoBank', above: 650, below: 0, qty: 3, pru: 0, ter: 0.38, orders: [ord('o1', '2025-02-03', 'buy', 2, 480, 1.5), ord('o2', '2026-05-12', 'buy', 2, 540, 1.9), ord('o3', '2026-10-01', 'sell', 1, 600, 1.2)] },
    { sym: 'PAEEM.PA', name: 'Amundi PEA Emergent ESG Transition', env: 'PEA', bank: 'BoursoBank', qty: 40, pru: 0, orders: [ord('o4', '2026-02-10', 'buy', 40, 24.1, 2)] },
    { sym: 'AAPL', name: 'Apple Inc.', env: 'CTO', bank: 'BoursoBank', qty: 5, pru: 0, orders: [ord('o5', '2026-04-20', 'buy', 5, 190, 1, 0.93)] }],
  cache: {}, accounts: [] };
S.rules = [{ kind: 'maxw', v: 50 }, { kind: 'free', text: 'Jamais d\'achat sous le coup de l\'émotion' }];
S.moves = [{ id: 'v1', from: 'cc:b1', to: 's:l1', amount: 20000, i: d('2026-12-02'), lab: 'Virement vers Livret A', t: ts('2026-12-02', 10) },
  { id: 'v2', from: 'cc:b2', to: 's:l2', amount: 10000, i: d('2026-12-20'), lab: 'Virement vers LEP', prog: true }];
S.projects = [{ name: 'Voiture', goal: 1200000, accts: ['l1', 'l2'], date: d('2027-12-31') }];
S.collect = { v: 125000, t: ts('2026-12-01', 10), hist: [{ i: d('2026-10-01'), v: 110000 }, { i: d('2026-12-01'), v: 125000 }], ctx: '', on: true, src: 'manuel', cat: '' };
S.saving = 5000;
process.stdout.write(JSON.stringify(S, null, 1) + '\n');
