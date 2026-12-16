/* Épargne · projets : un objectif suivi sur plusieurs livrets, notification une fois atteint ; meilleur livret pour un surplus.
   Dépend de : E.savingOps, E.savingAt. */
/* S.projects = [{ id, name, goal (centimes), accts: [id de livret], date: jour cible | null, hit: jour où l'objectif a été atteint }] */
function projInfo(p, quick) {
  const t = T(), L = (S.savings || []).filter(a => (p.accts || []).includes(a.id)), H = t + 1826;
  const lists = L.map(a => E.savingOps(S, a, H)), at = i => L.reduce((s, a, k) => s + E.savingAt(a, i, lists[k]), 0);
  const cur = at(t), left = Math.max(0, p.goal - cur), P = E.parts(t);
  /* à ce rythme : versements déjà prévus (opérations mensuelles, virements programmés), hors intérêts */
  let reach = cur >= p.goal ? t : null; if (quick) return { cur }; if (reach == null) for (let m = 1; m <= 60; m++) { const i = E.monthDay(P.y, P.m + m, 1) - 1; if (at(i) >= p.goal) { reach = i; break; } }
  let need = null, months = null;
  if (p.date && left) { months = Math.max(1, (E.parts(p.date).y - P.y) * 12 + E.parts(p.date).m - P.m); const r = L.length ? L.reduce((s, a) => s + E.rateAt(a, t), 0) / L.length : 0, gain = cur * r / 100 * months / 12; need = Math.max(0, Math.ceil((left - gain) / months / 100) * 100); }
  return { L, cur, left, reach, need, months, pct: p.goal ? Math.min(100, cur / p.goal * 100) : 0 };
}
const projAccts = p => (S.savings || []).filter(a => (p.accts || []).includes(a.id)).map(a => a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret');
const monthYear = i => MOIS_L[E.parts(i).m] + ' ' + E.parts(i).y;
function projSection() {
  const P = S.projects || [];
  if (!(S.savings || []).length) return '';
  if (!P.length) return `<button class="row" data-a="projNew" style="min-height:52px"><span class="grow">Créer un projet d'épargne<span class="sub">Un objectif, un ou plusieurs livrets, une date si vous voulez</span></span><span class="mut">›</span></button>`;
  const card = (p, k) => { const x = projInfo(p), ok = x.cur >= p.goal, late = p.date && x.reach && x.reach > p.date;
    const line = ok ? 'Objectif atteint' + (p.hit ? ' le ' + dm(p.hit) + ' ' + E.parts(p.hit).y : '') : p.date ? (x.reach && x.reach <= p.date ? 'Vos versements prévus suffisent pour le ' + dm(p.date) + ' ' + E.parts(p.date).y : 'Environ ' + money(x.need) + ' par mois jusqu\'au ' + dm(p.date) + ' ' + E.parts(p.date).y + ', intérêts compris') : x.reach ? 'À ce rythme : atteint en ' + monthYear(x.reach) : 'Aucun versement prévu vers ' + (x.L.length > 1 ? 'ces livrets' : 'ce livret');
    return `<button class="row prj" data-a="projEdit" data-v="${k}"><span class="grow"><span style="display:flex;justify-content:space-between;gap:8px"><span>${esc(p.name || 'Projet')}</span><strong>${money(x.cur)}<span class="mut" style="font-weight:400"> / ${money(p.goal)}</span></strong></span><span class="prj-bar"><span style="width:${x.pct.toFixed(1)}%;background:${ok ? '#0F7A36' : '#2236D9'}"></span></span><span class="sub${late ? ' warn-t' : ''}">${esc(line)}</span><span class="sub">${esc(projAccts(p).join(' + ') || 'Aucun livret')}${ok ? '' : ' · reste ' + money(x.left)}</span></span></button>`; };
  return `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Projets</h2><button class="link" data-a="projNew" style="font-size:13px">Nouveau projet</button></div>${P.map(card).join('')}<div class="mut" style="font-size:12px">Chaque projet suit la somme des livrets choisis. Un livret peut servir à plusieurs projets : il compte alors dans chacun.</div></section>`;
}
function projSheet() {
  const f = ui.form, L = S.savings || [], isNew = f.k === undefined;
  return head(isNew ? 'Nouveau projet' : 'Projet') + field('Nom', 'pj-name', 'name', 'text', 'maxlength="40" placeholder="ex. Voiture, apport, voyage"') +
    `<div><div class="mut">Objectif</div>${amountBox('pj-goal', f.goal, 'data-in="form" data-v="goal" aria-label="Objectif"', 'slim')}</div>
<div class="mut">Livrets comptés</div><div style="display:flex;flex-wrap:wrap;gap:6px">${L.map(a => { const on = (f.accts || []).includes(a.id); return `<button class="btn" style="min-height:32px;font-size:12.5px;${on ? 'background:#101114;color:#fff' : ''}" data-a="projAcc" data-v="${esc(a.id)}" aria-pressed="${on}">${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret')} · ${money(accInfo(a).v)}</button>`; }).join('')}</div>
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
  projNew: () => { const L = S.savings || []; ui.form = Object.assign(nf(), { name: '', goal: '', accts: L.length === 1 ? [L[0].id] : [], date: '' }); ui.projArm = false; ui.sheet = 'proj'; ui.flash = ''; },
  projEdit: v => { const p = (S.projects || [])[+v]; if (!p) return; ui.form = Object.assign(nf(), { k: +v, name: p.name || '', goal: plain(p.goal), accts: (p.accts || []).slice(), date: p.date ? E.iso(p.date) : '' }); ui.projArm = false; ui.sheet = 'proj'; ui.flash = ''; },
  projAcc: v => { const f = ui.form, A = f.accts || (f.accts = []), k = A.indexOf(v); if (k >= 0) A.splice(k, 1); else A.push(v); },
  projSave: () => { const f = ui.form, g = parse(f.goal || ''); if (!(g > 0)) { f.error = 'Indiquez un objectif.'; return; } if (!(f.accts || []).length) { f.error = 'Choisissez au moins un livret.'; return; } const d = f.date ? E.toDay(f.date) : null; if (d != null && !(d > T())) { f.error = 'La date cible doit être à venir.'; return; }
    const n = E.copy(S); n.projects = n.projects || []; const p = { id: f.k !== undefined ? n.projects[f.k].id : 'p' + Date.now(), name: (f.name || '').trim() || 'Projet', goal: g, accts: f.accts.slice(), date: d };
    if (f.k !== undefined) { const o = n.projects[f.k]; if (o.hit && o.goal === g) p.hit = o.hit; n.projects[f.k] = p; } else n.projects.push(p);
    commit(n, f.k !== undefined ? 'Projet modifié' : 'Projet créé'); return true; },
  projDel: () => { if (!ui.projArm) { ui.projArm = true; return; } ui.projArm = false; const n = E.copy(S); n.projects.splice(ui.form.k, 1); commit(n, 'Projet supprimé'); return true; }
});
