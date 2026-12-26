/* Les règles du budget de la semaine, sur des situations tirées au hasard, toujours les mêmes (une graine chacune) : projets de tous les modes, dépenses
   notées puis débitées plus tard, remboursements, deux projets qui se touchent, report d'une semaine à l'autre, dépense étalée, saisies à toute heure,
   la nuit comprise. Un échec donne la première situation qui casse la règle. Données fictives.
   Seul (node test/regles-semaine.js <combien> <première graine>), il écrit des situations en JSON pour test/browser.py, qui compare dans le navigateur ce
   que l'accueil et le widget annoncent avec ce que l'app affiche le jour venu. */
const makeHistory = require('../src/calc/history.js');
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* null : « Je pars » ; real : la vraie dépense compte, sinon seulement ce qui est noté */
const MODES = { pars: null, partJour: { life: 'share', big: 'day', real: 1 }, partApart: { life: 'share', big: 'apart', real: 1 }, partRep: { life: 'share', big: 'split', real: 1 }, partMarge: { life: 'share', big: 'day', real: 1, keep: 2000 },
  montant: { life: 'own', big: 'day', real: 1 }, montantRep: { life: 'own', big: 'split', real: 1 }, montantReport: { life: 'own', big: 'day', real: 1, carry: 1 }, montantNote: { life: 'own', big: 'day' }, partNote: { life: 'share', big: 'day' } };

function kit(E) {
  const D0 = E.toDay('2026-11-30'); /* un lundi */
  const ts = (i, h) => { const p = E.parts(i); return new Date(p.y, p.m, p.d, Math.floor(h), Math.round((h % 1) * 60)).getTime(); };
  /* 14 € par jour sur 8 h - 22 h, un compte, pas d'opération mensuelle : tout écart vient de la semaine et des projets */
  const base = (day, tr) => { const S = E.blank(day); S.settings.workdays = false; S.settings.hAct = [8, 22]; S.banks = [{ id: 'b', name: 'Banque', balance: 300000 }]; S.anchor = day; S.daily = { on: true, amount: 1400 };
    S.pay = { day: 25, salary: 200000, status: '', list: ['2026-11-25', '2027-01-25'].map(d => ({ i: E.toDay(d), amount: 200000 })) }; S.log = [{ i: day, at: ts(day, 22), after: 300000, dly: 1400, banks: [], done: [], pass: [] }]; S.trips = tr ? [tr] : []; S.tripV = 1; return S; };
  /* un téléphone : l'état, l'heure, le solde du compte ; upd, une mise à jour (dep : dépensé depuis la précédente ; deb : dépenses notées débitées
     depuis) ; note, une dépense notée ; fork, pour essayer une suite puis revenir */
  function phone(S0) {
    let S = S0, t, now, bal = S.banks[0].balance; const H = makeHistory(E, () => S, () => t, { now: () => now }), live = () => { H.clear(); E.tripUsed(S, H.tripUse()); H.clear(); };
    const W = { H, get S() { return S; }, set S(v) { S = v; live(); }, get t() { return t; }, clock(i, h) { t = i; now = ts(i, h); H.clear(); }, note(e) { S = E.tripPut(S, e, null); live(); },
      upd(i, h, dep, deb) { W.clock(i, h); const D = deb || []; bal -= dep; S.extras.forEach(e => { if (D.includes(e.id)) bal += e.amount; }); const L = E.due(S, t), has = e => D.includes(e.id);
        S = E.update(S, t, { b: bal }, L.filter(e => e.i <= t && !has(e)).map(e => e.id), L.filter(e => e.i > t && has(e)).map(e => e.id), null, now); live(); },
      fork() { const c = E.copy(S), k = [bal, t, now]; return () => { S = c; [bal, t, now] = k; live(); }; } };
    live(); return W;
  }
  return { D0, ts, base, phone };
}

/* des situations pour le navigateur : l'état et l'heure, puis l'état de chaque jour suivant de la semaine si rien n'est dépensé (une saisie chaque soir). Une
   sur trois avec la carte à débit différé et des achats prévus ; une sur deux avec un compte presque vide ; la paie tombe n'importe quand */
function situations(E, n, from) {
  const { D0, ts, base, phone } = kit(E), out = [];
  for (let seed = from; seed < from + n; seed++) {
    const r = rng(seed * 31 + 7), card = r() < .3, mk = Object.keys(MODES)[Math.floor(r() * 10)], A = MODES[mk], s0 = D0 - 1 + Math.floor(r() * 7), trip = r() < .75, p0 = s0 + 1 + Math.floor(r() * 5), len = 1 + Math.floor(r() * 6), per = 1000 + Math.floor(r() * 60) * 100;
    const S0 = base(s0, trip ? Object.assign({ id: 't', name: 'Projet', ico: '🎁', start: p0, end: p0 + len - 1, budget: per * len + (A && A.keep || 0) }, A ? { adv: Object.assign({}, A, A.life === 'own' ? { per } : {}) } : {}) : null);
    S0.daily.carry = r() < .35; const low = r() < .5, pay = s0 + 4 + Math.floor(r() * 24); if (low) S0.banks[0].balance = S0.log[0].after = 8000 + Math.floor(r() * 400) * 100;
    S0.pay = { day: E.parts(pay).d, salary: 200000, status: '', list: [{ i: s0 - 20, amount: 200000 }, { i: pay, amount: 200000 }] }; if (r() < .25) S0.daily.wd = { on: true, P: [{ i: 0, w: [.8, .8, .8, .8, 1, 1.6, 1.2] }] };
    const stop = s0 + 1 + Math.floor(r() * 9), hh = 9 + Math.floor(r() * 12), end = E.weekMon(stop) + 13, lab = [card && 'carte', low && 'compte presque vide', S0.daily.carry && 'report', trip ? `${mk} du ${E.iso(p0)} (${len} j)` : 'sans projet', 'paie le ' + E.iso(pay)].filter(Boolean).join(', ');
    if (card) { let S = E.cardStart(E.copy(S0), s0, ts(s0, 9), { day: 31, cut: 0, bank: 'b' }), k = 0; const buy = (i, a, t) => { S = E.cardPut(S, { i, a, l: 'Achat' + k }, ts(t, 12) + k++); };
      for (let i = s0; i <= stop; i++) for (let z = 0; z < 2; z++) if (r() < .7) buy(i, Math.round(r() * 20) * 100, i);
      for (let i = stop + 1; i <= end; i++) if (r() < .25) buy(i, Math.round(r() * 40) * 100, stop);
      out.push({ seed, lab, S, now: ts(stop, hh), later: [] }); continue; }
    /* une dépense du projet sur deux est notée à l'avance, une sur deux le jour même */
    const q = rng(seed * 53 + 11), notes = trip && q() < .5 ? [0, 1].map(z => { const i = p0 + Math.floor(q() * len); return { id: 'n' + z, i, k: q() < .5 ? i : p0, amount: -Math.round(per * (.1 + q()) / 10) * 10, label: 'Achat ' + z, trip: 't', dest: '' }; }) : [];
    const w = phone(S0), upd = (i, h, dep) => { w.clock(i, h); const P = E.due(w.S, i).filter(e => e.kind === 'paie' && e.i <= i), n = notes.filter(x => x.i <= i && !x.ok && x.k <= i); w.upd(i, h, dep - P.reduce((x, e) => x + e.amount, 0), P.concat(n).map(e => e.id)); n.forEach(x => { x.ok = 1; }); }, et = r() < .3 && !trip ? s0 + 1 : null; if (et) w.S = Object.assign(E.copy(w.S), { settings: Object.assign({}, w.S.settings, { etale: true }) });
    for (let i = s0 + 1; i <= stop; i++) { notes.filter(x => x.k === i).forEach(x => { w.clock(i, 7); const { k, ok, ...e } = x; w.note(e); }); if (r() < .15 && i < stop) continue; const h = i === stop ? hh : 22, on = trip && i >= p0 && i < p0 + len; upd(i, h, Math.round((on ? per : 1400) * r() * 1.6 / 10) * 10 + (i === et ? 4200 : 0)); if (i === et) w.S = Object.assign(E.copy(w.S), { spr: [{ id: 's', i, a: 4200, n: 7, at: ts(i, h) }] }); }
    const c = { seed, lab, S: E.copy(w.S), now: ts(stop, hh), later: [] }; for (let i = stop + 1; i <= E.weekMon(stop) + 6; i++) { upd(i - 1, i - 1 === stop ? Math.min(23, hh + 1) : 22, 0); c.later.push({ i, S: E.copy(w.S), now: ts(i, 9) }); }
    out.push(c);
  }
  return out;
}

module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris'; const { D0, ts, base, phone } = kit(E), bad = {}, seen = new Set(), chk = (k, ok, say) => { seen.add(k); if (!ok && !bad[k]) bad[k] = say(); };

  /* une fête de 150 € partagée sur trois jours, dont un gros achat réparti et un restaurant noté le dernier jour : mêmes chiffres sur la page du projet et
     dans la semaine, et l'annonce de demain dit que le reste du dernier jour s'en va */
  { const M = E.toDay('2026-12-07'), P = M + 1, S0 = base(M - 1, { id: 'v', name: 'Fête', start: P, end: P + 2, budget: 15000, adv: { life: 'share', big: 'split', real: 1 } }); S0.daily.amount = 1600;
    S0.extras = [{ id: 't', i: P, amount: -9000, label: 'Gros achat', trip: 'v' }, { id: 'r', i: P + 2, amount: -1200, label: 'Restaurant', trip: 'v', sp: 'day' }]; const w = phone(S0), H = w.H;
    [[M, 22, 1850], [P, 22, 700, ['t']], [P + 1, 22, 2600], [P + 2, 14.5, 300, ['r']]].forEach(x => w.upd(...x)); w.clock(P + 2, 17); const p = H.pocket(M), R = E.tripRun(w.S, w.S.trips[0], P + 2);
    eq('semaine : le dernier jour d\'un projet, encore à dépenser = la page du projet, plus le reste des jours ordinaires', [p.now, R.left - 250].join(), '950,950');
    /* 26 € dépensés sur 26,50 € la veille, 7 € sur 20 € l'avant-veille : la courbe dit ce qu'il restait ces soirs-là, pas ce qui en reste une fois rendu au projet */
    eq('semaine : les soirs passés d\'un projet, ce qui restait alors, puis ce qui est rendu dans la nuit', p.days.slice(1, 3).map(d => [d.lv, d.ret].map(Math.round).join('/')).join(), '1050/1300,-200/50');
    eq('semaine : le dernier jour d\'un projet, dans le prévu', H.weekStat(M).ord, 146); eq('semaine : demain et dimanche soir, sans le reste du projet', [p.next.v, p.next.add, p.end].join(), '1350,false,4550');
    w.upd(P + 2, 22, 0, []); w.clock(P + 3, 9); eq('semaine : le lendemain, ce qui était annoncé', H.pocket(M).now, 1350); }

  /* 120 € dépensés un jour où le projet en ouvrait 50 : le surplus est pris tout de suite sur les jours suivants ; l'écart de la semaine et la dépense à
     confirmer avancent au rythme de la part du jour, pas des 120 € */
  { const M = E.toDay('2026-12-07'), P = M + 1, S0 = base(M - 1, { id: 'v', name: 'Fête', start: P, end: P + 3, budget: 18000, adv: { life: 'share', big: 'split', real: 1 } }), w = phone(S0), H = w.H;
    [[M, 22, 1100], [P, 22, 3000], [P + 1, 15, 12000]].forEach(x => w.upd(...x, [])); w.clock(P + 1, 18); const s = H.weekStat(M), p = H.pocket(M);
    eq('semaine : jour de projet dépassé', [p.now, s.ord, H.pkUnk(M).u, p.next.v].join(), '300,-2200,1071,1800');
    w.clock(P + 1, 23); eq('semaine : le même jour, une fois fini', H.pkUnk(M).u, 5000 / 2); }

  /* deux saisies dans la même nuit : la dépense compte dans la semaine et dans le projet, le jour qui s'achève */
  { const w = phone(base(D0 - 1, { id: 't', name: 'Fête', start: D0, end: D0 + 1, budget: 10000, adv: { life: 'share', big: 'day', real: 1 } })), H = w.H; w.upd(D0, 22, 1000, []); w.clock(D0 + 1, .5); const n0 = H.pocket(D0).now; w.upd(D0 + 1, 1, 4000, []);
    eq('nuit : ce qui reste du jour se dépense encore après minuit', [n0, H.pocket(D0).now].join(), '4000,0'); w.clock(D0 + 1, 9);
    eq('nuit : la dépense d\'après 22 h est dans la semaine, le jour même', [H.weekDays(D0, 7)[0].spent, H.weekStat(D0).spent].join(), '5000,5000'); eq('nuit : et dans le projet', [w.S.trips[0].use[D0], E.tripRest(w.S, w.S.trips[0])].join(), '5000,5000'); eq('nuit : et dans le rythme réel', Math.round(H.hRate(H.hChain().filter(c => c.tot != null), D0, D0).v), 5000); }

  for (let seed = 1; seed <= 150; seed++) {
    const r = rng(seed), pick = L => L[Math.floor(r() * L.length)], mk = pick(Object.keys(MODES)), A = MODES[mk], real = !A || A.real, s0 = D0 - 1 + Math.floor(r() * 7), p0 = s0 + 1 + Math.floor(r() * 5), len = 1 + Math.floor(r() * 6), per = 1000 + Math.floor(r() * 60) * 100, end = p0 + len + 2;
    const we = r() < .3 ? per + 1500 : null, sp = r() < .3 ? p0 + Math.floor(r() * len) : null, two = r() < .25 ? { id: 'u', name: 'Autre', ico: '🏕️', start: p0 + Math.floor(r() * len), budget: 3000 + Math.floor(r() * 90) * 100 } : null, first = r() < .5; if (two) two.end = two.start + Math.floor(r() * 2);
    const carry = r() < .35, et = r() < .35 ? s0 + 1 + Math.floor(r() * (end - 1 - s0)) : null, ea = 2000 + Math.floor(r() * 60) * 100, en = 2 + Math.floor(r() * 12);
    const start = () => { const S = base(s0, Object.assign({ id: 't', name: 'Projet', ico: '✈️', start: p0, end: p0 + len - 1, budget: per * len + (A && A.keep || 0) }, A ? { adv: Object.assign({}, A, A.life === 'own' ? Object.assign({ per }, we ? { we } : {}, sp ? { days: { [sp]: per * 2 } } : {}) : {}) } : {})); if (two) S.trips[first ? 'unshift' : 'push'](Object.assign({}, two)); S.daily.carry = carry; if (et != null) S.settings.etale = true; return phone(S); };
    const spread = (w, i, h) => { if (i === et && !(w.S.spr || []).length) w.S = Object.assign(E.copy(w.S), { spr: [{ id: 's', i, a: ea, n: en, at: ts(i, h) }] }); };
    /* ce que chaque jour coûte, et les dépenses notées du projet */
    const life = {}, notes = []; for (let i = s0 + 1; i <= end; i++) { const on = i >= p0 && i < p0 + len; life[i] = Math.round((on ? per : 1400) * r() * 1.7 / 10) * 10 + (i === et ? ea : 0);
      if (on && r() < .45) for (let k = 0; k < (r() < .3 ? 2 : 1); k++) notes.push(Object.assign({ id: 'n' + i + k, i, amount: -Math.round(per * (.1 + r() * 1.2) / 10) * 10, label: 'Achat ' + i + k, trip: 't', dest: '' }, A && r() < .2 ? { sp: pick(['day', 'split', 'apart']) } : {}, r() < .1 ? { amount: 1500 } : {}, { late: Math.floor(r() * 3) })); }
    const put = (w, i) => { w.clock(i, 7); return notes.filter(x => x.i === i).map(x => { const e = Object.assign({}, x); delete e.late; w.note(e); return x; }); }, lab = `graine ${seed}, ${mk} du ${E.iso(p0)} (${len} j à ${per / 100} €)${carry ? ', report' : ''}${et != null ? `, ${ea / 100} € étalés sur ${en} j le ${E.iso(et)}` : ''}`;

    /* toute dépense est comptée, sur un jour et un seul : saisies à toute heure */
    { const w = start(), q = rng(seed * 13 + 5), H = w.H; let t = ts(s0, 22), sum = 0; while (t < ts(end, 21)) { t += (.3 + q() * (q() < .4 ? 3 : 20)) * 36e5; const D = new Date(t), i = E.toDay(D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0')), h = D.getHours() + D.getMinutes() / 60; if (ts(i, h) <= w.S.log[w.S.log.length - 1].at) continue;
        const dep = Math.round(q() * q() * 60) * 100 + (i === et && !(w.S.spr || []).length ? ea : 0); w.upd(i, h, dep, []); spread(w, i, h); sum += dep; }
      H.clear(); const D = H.weekDays(s0, end + 3 - s0), tot = D.reduce((x, d) => x + d.spent, 0), left = (w.S.spr || []).reduce((x, y) => x + y.a - H.hSprTo(y, H.hTs(w.S.log[w.S.log.length - 1])), 0), use = Object.values((w.S.trips.find(x => x.id === 't') || {}).use || {}).reduce((x, v) => x + v, 0), wk = []; for (let a = E.weekMon(s0); a <= end + 1; a += 7) wk.push(H.weekStat(a).spent);
      if (real) { chk('toute la dépense est sur un jour', Math.abs(tot + left - sum) <= 5, () => `${lab} : ${sum / 100} dépensés, ${(tot + left) / 100} dans les jours`); chk('le projet compte ce que la semaine lui compte', Math.abs(use - D.reduce((x, d) => x + ((E.tripAt(w.S, d.i) || {}).id === 't' ? d.spent : 0), 0)) <= 3, () => lab); }
      chk('les semaines font le même total que les jours', Math.abs(wk.reduce((x, v) => x + v, 0) - tot) <= 6, () => `${lab} : semaines ${wk.join('+')}, jours ${tot}`); }

    /* l'écart d'une journée finie ne dépend ni du nombre de saisies, ni du jour où la banque débite ce qui est noté */
    { const run = many => { const w = start(), q = rng(seed * 7 + 1), by = {}; let wait = []; for (let i = s0 + 1; i <= end; i++) { wait = wait.concat(put(w, i).map(x => ({ id: x.id, d: many ? x.i + x.late : x.i }))); let left = life[i];
          (many ? [9 + q() * 5, 15 + q() * 5].slice(0, Math.floor(q() * 3)) : []).concat(22).forEach((h, z, L) => { const last = z === L.length - 1, dep = last ? left : Math.round(left * q()), deb = last || q() < .5 ? wait.filter(x => x.d <= i).map(x => x.id) : []; left -= dep; wait = wait.filter(x => !deb.includes(x.id)); w.upd(i, h, dep, deb); if (last) spread(w, i, h); }); }
        w.H.clear(); w.H.hChain().forEach(c => { if (c.tot != null) by[c.l.i] = (by[c.l.i] || 0) + c.tot; }); return by; }, a = run(false), b = run(true);
      Object.keys(life).forEach(i => chk('l\'écart d\'un jour ne dépend pas du nombre de saisies', Math.abs((a[i] || 0) - (b[i] || 0)) <= 3, () => `${lab}, le ${E.iso(Number(i))} : ${a[i] / 100} en une saisie, ${b[i] / 100} en plusieurs`)); }

    /* dépenser chaque jour exactement ce que l'app laisse : aucun écart */
    if (real) { const w = start(); for (let i = s0 + 1; i <= end; i++) { const n = put(w, i), tr = E.tripAt(w.S, i); w.upd(i, 22, tr ? Math.max(0, E.tripRun(w.S, tr, i).left) : 1400, n.map(x => x.id)); } w.H.clear(); w.H.hChain().forEach(c => { if (c.tot != null) chk('suivre le chiffre de l\'app ne fait aucun écart', Math.abs(c.tot) <= 2, () => `${lab}, le ${E.iso(c.l.i)} : ${c.tot / 100}`); }); }

    /* à une heure quelconque d'un jour quelconque */
    { const w = start(), stop = s0 + 1 + Math.floor(r() * (end - s0)), hh = 9 + Math.floor(r() * 12); const soir = {};
      for (let i = s0 + 1; i <= stop; i++) { const n = put(w, i), h = i === stop ? hh : 22, eb = i === et ? ea : 0; w.upd(i, h, i === stop ? eb + Math.round((life[i] - eb) * .5) : life[i], n.map(x => x.id)); spread(w, i, h);
        /* un soir passé garde le chiffre que l'app affichait ce soir-là, quel que soit le jour où on le relit */
        [0, 7].forEach(z => w.H.pocket(E.weekMon(i) - z).days.forEach(d => { if (soir[d.i] != null) chk('un soir passé garde le chiffre affiché ce soir-là', Math.abs(d.lv - soir[d.i]) <= 3, () => `${lab} : le ${E.iso(d.i)}, ${soir[d.i] / 100} affiché, ${Math.round(d.lv) / 100} relu le ${E.iso(i)}`); }));
        if (h === 22) { w.clock(i, 23); soir[i] = w.H.pocket(E.weekMon(i)).now; w.clock(i, h); } }
      const t = w.t, H = w.H, mon = E.weekMon(t), P = H.pocket(mon), W = H.weekStat(mon), tr = E.tripAt(w.S, t), at = `${lab}, vu le ${E.iso(t)} à ${hh} h`, sh = H.hShare(t);
      /* la part étalée des heures qui restent, plus grosse que leur budget, n'est pas encore dans la marge */
      chk('la marge ne dépasse pas ce qui est à dépenser', W.ord <= P.now - P.carry + 2 + (tr ? 0 : Math.max(0, sh - 1400 * (22 - hh) / 14)), () => `${at} : marge ${W.ord / 100}, à dépenser ${P.now / 100}`); chk('le prévu à ce jour ne dépasse pas le budget de la semaine', W.prev <= H.weekBudget(mon) + 2, () => at);
      if (real) { const O = H.weekDays(mon, 7).filter(d => d.i <= t && d.i >= s0 && !E.tripAt(w.S, d.i)).reduce((x, d) => x + 1400 - d.spent, 0), left = tr ? E.tripRun(w.S, tr, t).left : 0, want = P.carry + O - sh + (tr && (E.tripAdv(tr) || {}).carry ? left : Math.max(0, left)); chk('à dépenser = les jours ordinaires, plus ce que la page du projet laisse aujourd\'hui', Math.abs(P.now - want) <= 3, () => `${at} : ${P.now / 100}, attendu ${want / 100}`); }
      /* la nuit appartient au jour qui finit : à minuit, aucun chiffre ne bouge ; tout change à l'ouverture du jour suivant */
      const night = i => { const vu = (j, h) => { w.clock(j, h); const R = H.pkRav(), s = H.weekStat(mon); return [H.pocket(mon).now, H.pocket(mon).free, s.prev, s.ord, H.pkUnk(mon).u, H.weekBudget(mon), R.now.rav - R.now.F, R.stale, R.trip].join(); }, a = vu(i - 1, 23.9); [0.1, 7.9].forEach(h => { const b = vu(i, h); chk('à minuit, rien ne bouge', a === b, () => `${at} : la nuit du ${E.iso(i)}, ${a} puis ${b}`); }); };
      const back = w.fork(), next = P.next && P.next.v; P.days.filter(d => d.i > t).forEach((d, z, L) => { w.upd(d.i - 1, d.i - 1 === t ? Math.min(23, hh + 1) : 22, 0, []); night(d.i); w.clock(d.i, 9); const v = H.pocket(mon).now, say = x => () => `${at} : le ${E.iso(d.i)}, ${Math.round(x) / 100} annoncé, ${v / 100} affiché`;
        chk('chaque jour annoncé est celui qui s\'affiche', Math.abs(d.lv - v) <= 3, say(d.lv)); if (!z) chk('« demain » est ce qui s\'affiche demain', Math.abs(next - v) <= 3, say(next)); if (z === L.length - 1) chk('« dimanche soir » est ce qui s\'affiche dimanche', Math.abs(P.end - v) <= 3, say(P.end)); });
      back(); P.days.filter(d => d.i > t).forEach(d => { night(d.i); w.clock(d.i, 9); const v = H.pocket(mon).now; chk('sans nouvelle saisie, chaque jour annoncé tient aussi', Math.abs(d.lv - v) <= 3, () => `${at} : le ${E.iso(d.i)}, ${Math.round(d.lv) / 100} annoncé, ${v / 100} affiché`); }); }
  }
  seen.forEach(k => eq('semaine : ' + k, bad[k] || 'toujours', 'toujours')); if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ;
};
if (require.main === module) { process.env.TZ = 'Europe/Paris'; process.stdout.write(JSON.stringify(situations(require('../src/calc/engine.js'), Number(process.argv[2] || 60), Number(process.argv[3] || 1)))); }
