/* Épargne · projets : un objectif suivi sur plusieurs livrets et comptes de Bourse, notification une fois atteint ; meilleur livret pour un surplus.
   Dépend de : E.savingOps, E.savingAt, E.ops, E.potRun, E.potRestOps (calc/poches.js) ; potOn, potE, potWishes (poches.js) : sous les projets, les achats gardés dans les livrets ; lineEur, acctCash (Bourse).
   Un livret compte en entier, ses poches comprises ; noPots : sans l'argent qu'elles contiennent. */
/* S.projects = [{ id, name, goal (centimes), accts: [id de livret | 'i:' + id de compte de Bourse], date: jour cible | null, hit: jour où l'objectif a été atteint, noPots }] */
const projBourse = () => (S.invest.accounts || []).filter(a => a.env !== 'Assurance vie');
const projBName = a => envName(a.env) + (a.bank ? ' ' + a.bank : '');
/* valeur d'un compte de Bourse, en centimes : ses lignes au dernier cours (rattachées, sinon même enveloppe et même banque) et ses espèces */
function projBVal(a) { if (qtCut()) return 0; const t = T(); return Math.round(((S.invest.holdings || []).filter(h => (h.acc ? h.acc === a.id : envOf(h) === a.env && (h.bank || '') === (a.bank || '')) && !h.avId && E.position(h, t).qty > 0).reduce((v, h) => { const L = lineEur(h, S.invest.cache[h.sym]); return v + (L ? L.ve : 0); }, 0) + acctCash(a)) * 100); }
function projInfo(p, quick) {
  const t = T(), ids = p.accts || [], L = (S.savings || []).filter(a => ids.includes(a.id)), B = projBourse().filter(a => ids.includes('i:' + a.id)), H = quick ? t : t + 1826; /* quick : la valeur d'aujourd'hui seule */
  const lists = L.map(a => E.savingOps(S, a, H)), bv = B.reduce((s, a) => s + projBVal(a), 0), out = !!p.noPots && potOn();
  /* Bourse : la valeur du jour, plus les versements programmés vers ces comptes ; jamais de rendement supposé */
  const bIn = B.length && !quick ? E.ops(S, t + 1, H).filter(o => B.some(a => o.dest === 'i:' + a.id)) : [];
  const cur = L.reduce((s, a, k) => s + (out ? E.potRun(S, a, t, lists[k]).rest : E.savingAt(a, t, lists[k])), 0) + bv, left = Math.max(0, p.goal - cur), P = E.parts(t);
  /* à ce rythme : versements déjà prévus (opérations mensuelles, virements programmés), hors intérêts */
  let reach = cur >= p.goal ? t : null; if (quick) return { cur }; const by = reach == null ? E.reachBy(cur, p.goal, [].concat(...lists.map((l, k) => out ? E.potRestOps(E.potRun(S, L[k], H, l), l, t) : l.filter(o => o.i > t && o.bal == null))).concat(bIn.map(o => ({ i: o.i, amount: -o.amount })))) : null; if (by) reach = by.i;
  let need = null, months = null;
  if (p.date && left) { months = Math.max(1, (E.parts(p.date).y - P.y) * 12 + E.parts(p.date).m - P.m); const gain = L.reduce((s, a, k) => s + E.savingAt(a, t, lists[k]) * E.rateAt(a, t) / 100 * months / 12, 0); need = Math.max(0, Math.ceil((left - gain) / months / 100) * 100); }
  /* une part en Bourse peut baisser : la baisse qu'elle supporte avant de repasser sous l'objectif */
  const drop = bv > 0 && cur >= p.goal ? Math.min(100, (cur - p.goal) / bv * 100) : null;
  return { L, B, out, cur, bv, lv: cur - bv, left, reach, steps: by ? by.steps : [], need, months, drop, pct: p.goal ? Math.min(100, cur / p.goal * 100) : 0 };
}
const projAccts = p => (S.savings || []).filter(a => (p.accts || []).includes(a.id)).map(a => a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret').concat(projBourse().filter(a => (p.accts || []).includes('i:' + a.id)).map(projBName));
const monthYear = i => MOIS_L[E.parts(i).m] + ' ' + E.parts(i).y;
function projSection() {
  const P = S.projects || [], W = potWishes();
  if (!(S.savings || []).length && !projBourse().length) return '';
  if (!P.length && !W) return `<button class="row" data-a="projNew" style="min-height:52px"><span class="grow">${potOn() ? 'Nouveau projet' : 'Créer un projet d\'épargne'}<span class="sub">${potOn() ? 'Un objectif d\'épargne, ou un achat à préparer' : `Un objectif, des livrets${projBourse().length ? ' ou des comptes de Bourse' : ''}, une date si vous voulez`}</span></span><span class="mut">›</span></button>`;
  const card = (p, k) => { const x = projInfo(p), ok = x.cur >= p.goal, late = p.date && x.reach && x.reach > p.date;
    const line = ok ? 'Objectif atteint' + (x.drop != null && x.drop < 100 ? ' · tient jusqu\'à −' + num(Math.floor(x.drop), 0) + ' % en Bourse' : p.hit ? ' le ' + dm(p.hit) + ' ' + E.parts(p.hit).y : '') : p.date ? (x.reach && !late ? '' : 'Pour le ' + dm(p.date) + ' ' + E.parts(p.date).y + ' : environ ' + money(x.need) + ' par mois, intérêts compris') : x.reach ? '' : 'Aucun versement prévu vers ' + (x.L.length + x.B.length > 1 ? 'ces comptes' : x.B.length ? 'ce compte' : 'ce livret');
    /* ce qui reste, un segment par versement prévu, et le jour où l'objectif tombe */
    const N = x.steps.length, same = N && x.steps.every(s => s.a === x.steps[0].a), dd = p.date && x.reach ? p.date - x.reach : 0, lag = n => n < 60 ? n + ' jour' + (n > 1 ? 's' : '') : Math.round(n / 30.4) + ' mois';
    const when = !ok && x.reach ? `<span class="prj-w">Atteint le ${dm(x.reach)} ${E.parts(x.reach).y}${p.date ? ` <span class="${dd < 0 ? 'warn-t' : 'up'}">${dd ? lag(Math.abs(dd)) + (dd > 0 ? ' d\'avance' : ' de retard') : 'à la date visée'}</span>` : ''}</span>` : '';
    const rest = ok ? '' : ' · reste ' + money(x.left) + (N ? ', ' + N + ' versement' + (N > 1 ? 's' : '') + (same ? ' de ' + money(x.steps[0].a) : ' prévus') : '');
    return `<button class="row prj" data-a="projEdit" data-v="${k}"><span class="grow"><span style="display:flex;justify-content:space-between;gap:8px"><span>${esc(p.name || 'Projet')}</span><strong>${money(x.cur)}<span class="mut" style="font-weight:400"> / ${money(p.goal)}</span></strong></span><span class="prj-bar">${(() => { const c = ok ? '#0F7A36' : '#2236D9', lw = p.goal ? Math.max(0, Math.min(100, x.lv / p.goal * 100)) : 0, bw = p.goal ? Math.max(0, Math.min(100 - lw, x.bv / p.goal * 100)) : 0; return `<span style="width:${lw.toFixed(1)}%;background:${c}"></span>${bw ? `<span class="prj-bv" style="width:${bw.toFixed(1)}%;background:${c}"></span>` : ''}${N ? `<span class="prj-n">${N > 24 ? '<i style="flex:1"></i>' : x.steps.map(s => `<i style="flex:${s.part.toFixed(4)}"></i>`).join('')}</span>` : ''}`; })()}</span>${when}${line ? `<span class="sub">${esc(line)}</span>` : ''}${x.B.length && qtCut() ? '<span class="sub">Bourse pas comptée : accès aux cours coupé</span>' : ''}<span class="sub">${esc(projAccts(p).join(' + ') || 'Aucun compte')}${x.out && x.L.some(a => (S.pots || []).some(q => q.sav === a.id && !q.done)) ? ', sans les poches' : ''}${x.bv && x.L.length ? ' · dont ' + money(x.bv) + ' en Bourse' : ''}${rest}</span></span></button>`; };
  return `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Projets</h2><button class="link" data-a="projNew" style="font-size:13px">Nouveau projet</button></div>${P.map(card).join('')}${W}${P.length ? `<div class="mut" style="font-size:12px">Chaque projet suit la somme des livrets et comptes de Bourse choisis (Bourse au dernier cours, en clair dans la barre). Un compte peut servir à plusieurs projets : il compte alors dans chacun.${W ? ' Un achat ne compte que la part gardée pour lui.' : ''}</div>` : ''}</section>`;
}
/* les poches des livrets choisis : comptées d'office, écartées d'un toucher ; sans poche remplie, rien ne s'affiche */
function projPots(f) {
  const s = potOn() ? (S.savings || []).filter(a => (f.accts || []).includes(a.id)).reduce((v, a) => v + E.potRun(S, a, T()).sum, 0) : 0;
  return s ? `<label class="row" style="min-height:52px"><span class="grow">Sans l'argent des poches<span class="sub">${potE(s)} de poches, ${f.noPots ? 'pas comptés ici' : 'comptés dans ce projet'}</span></span><input class="sw" type="checkbox" role="switch" data-ch="pjPots" ${f.noPots ? 'checked' : ''}></label>` : '';
}
function projSheet() {
  const f = ui.form, L = S.savings || [], isNew = f.k === undefined;
  return head(isNew ? 'Nouveau projet' : 'Projet') + pjSwitch() + field('Nom', 'pj-name', 'name', 'text', 'maxlength="40" placeholder="ex. Voiture, apport, voyage"') +
    `<div><div class="mut">Objectif</div>${amountBox('pj-goal', f.goal, 'data-in="form" data-v="goal" aria-label="Objectif"', 'slim')}</div>
${(() => { const chip = (id, n, v) => { const on = (f.accts || []).includes(id); return `<button class="btn" style="min-height:32px;font-size:12.5px;${on ? 'background:#101114;color:#fff' : ''}" data-a="projAcc" data-v="${esc(id)}" aria-pressed="${on}">${esc(n)} · ${money(v)}</button>`; }, B = projBourse();
  return (L.length ? `<div class="mut">Livrets comptés</div><div style="display:flex;flex-wrap:wrap;gap:6px">${L.map(a => chip(a.id, a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret', f.noPots && potOn() ? E.potRun(S, a, T()).rest : accInfo(a).v)).join('')}</div>${projPots(f)}` : '') +
    (B.length ? `<div class="mut">Comptes de Bourse comptés</div><div style="display:flex;flex-wrap:wrap;gap:6px">${B.map(a => chip('i:' + a.id, projBName(a), projBVal(a))).join('')}</div><div class="mut" style="font-size:12px">${qtCut() ? 'Pas comptés tant que l\'accès aux cours est coupé.' : 'Comptés au dernier cours, espèces comprises : leur part peut baisser.'}</div>` : ''); })()}
${field('Date cible (facultatif)', 'pj-date', 'date', 'date', `min="${E.iso(T() + 1)}"`)}<div class="mut" style="font-size:12px">Avec une date, l'app calcule ce qu'il faut verser chaque mois. Sans date, elle dit quand vos versements prévus l'atteindront.</div>
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}<div style="display:flex;justify-content:space-between;align-items:center">${isNew ? '<span></span>' : `<button class="btn danger" data-a="projDel">${ui.projArm ? 'Confirmer' : 'Supprimer'}</button>`}<button class="btn pri" data-a="projSave">Enregistrer</button></div>`;
}
/* notification quand un projet atteint son objectif (une seule fois) */
function checkProjects() {
  if (!S || !(S.projects || []).length) return; let msg = null;
  S.projects.forEach(p => { if (p.hit || !p.goal) return; const x = projInfo(p, true); if (x.cur >= p.goal) { p.hit = T(); msg = p; } });
  if (!msg) return; try { keep(); } catch (e) {}
  const t = 'Projet « ' + (msg.name || 'Projet') + ' » atteint', b = 'Objectif de ' + fmt(msg.goal).replace(',00', '') + ' atteint.'; ui.flash = t; if (BR && BR.test && S.settings.caps !== false) try { BR.test(t, b); } catch (e) {}
}
function bestLivret(m) { const t = T(), L = (S.savings || []).filter(a => !['pel', 'cat', 'parts', 'av'].includes(a.type)).map(a => { const x = accInfo(a), ty = E.SAVING_TYPES[a.type] || {}; return { id: a.id, r: x.r, room: ty.cap ? ty.cap - x.v : Infinity }; }).filter(x => x.room > 0).sort((a, b) => (b.room >= m) - (a.room >= m) || b.r - a.r); return L[0] || null; }
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* objectif ou achat : la question d'abord (nouveau-projet.js) ; sans les poches, il n'y a que des objectifs */
  projNew: () => { const L = S.savings || []; ui.form = pjForm({ accts: L.length === 1 ? [L[0].id] : [] }); ui.projArm = false; ui.flash = ''; if (potOn()) ui.sheet = 'pjkind'; else A.pjTo('sav'); },
  projEdit: v => { const p = (S.projects || [])[+v]; if (!p) return; ui.form = pjForm({ kind: 'sav', k: +v, name: p.name || '', goal: plain(p.goal), accts: (p.accts || []).slice(), date: p.date ? E.iso(p.date) : '', noPots: !!p.noPots }); ui.projArm = false; ui.sheet = 'proj'; ui.flash = ''; },
  projAcc: v => { const f = ui.form, A = f.accts || (f.accts = []), k = A.indexOf(v); if (k >= 0) A.splice(k, 1); else A.push(v); },
  projSave: () => { const f = ui.form, g = parse(f.goal || ''); f.error = ''; if (!(g > 0)) { if (!guideMiss('pj-goal', 'Il manque la somme à atteindre.')) f.error = 'Indiquez un objectif.'; return; } if (!(f.accts || []).length) { if (!guideMiss('pj-accts', 'Choisissez au moins un livret.')) f.error = 'Choisissez au moins un livret ou un compte.'; return; } const d = f.date ? E.toDay(f.date) : null; if (d != null && !(d > T())) { if (!guideMiss('pj-date', 'La date doit être à venir.')) f.error = 'La date cible doit être à venir.'; return; }
    const n = E.copy(S); n.projects = n.projects || []; const p = { id: f.k !== undefined ? n.projects[f.k].id : 'p' + Date.now(), name: (f.name || '').trim() || 'Projet', goal: g, accts: f.accts.slice(), date: d }; if (f.noPots) p.noPots = true;
    if (f.k !== undefined) { const o = n.projects[f.k]; if (o.hit && o.goal === g && !o.noPots === !p.noPots) p.hit = o.hit; n.projects[f.k] = p; } else n.projects.push(p);
    if (f.id) E.potDrop(n, f.id); /* une poche devenue projet : il la remplace */
    commit(n, f.k !== undefined ? 'Projet modifié' : f.id ? 'La poche est devenue un projet' : 'Projet créé'); return true; },
  projDel: () => { if (!ui.projArm) { ui.projArm = true; return; } ui.projArm = false; const n = E.copy(S); n.projects.splice(ui.form.k, 1); commit(n, 'Projet supprimé'); return true; }
});
Object.assign(CHG, { pjPots: el => { ui.form.noPots = el.checked; return render(); } });
