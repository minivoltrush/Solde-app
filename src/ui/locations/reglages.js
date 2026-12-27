/* Locations · leurs réglages (ui.loc = 'set') : tout ce que le guide a demandé et qui vaut pour l'ensemble, la tranche, la façon de déclarer, le comptable, les
   sociétés, les déficits d'avant ; et, logement par logement, le chemin vers les siens. Feuilles : une société ('loco'), les déficits ('lodef').
   Dépend de : E.rentals, coOf (calc/locations.js), loTmi, loRegs, loTop, loFollow (locations.js), lwCard, LW_CO (guide-locations.js), bwNum, bwTxt, bdForm.
   Règles : S.loc = { y0, v, m, cpt, cos, def } ; la tranche est commune à toute l'app (S.settings.tmi) ; la part d'une société est celle de ses logements et de
   leurs prêts ; une société qui a encore des logements ne se retire pas. */
const loCfg = n => (n.loc = Object.assign({ y0: YEAR(), cpt: 0, cos: [] }, n.loc));
function loSet(N) {
  const c = S.loc || {}, G = E.rentals(S), cos = c.cos || [], own = G.filter(g => !E.coOf(S, g.loc.co)), has = ty => own.some(g => g.loc.ty === ty || (g.loc.hist || []).some(h => h.ty === ty)), V = has('vide'), M = has('meu'), d = c.def || {}, def = [[d.v, 'vides'], [d.m, 'meublés'], [d.am, 'usure']].filter(q => q[0] > 0);
  const reg = (k, v, h) => `<section><div class="dt-k">${h}</div><div class="bw-rs lw-r0">${loRegs(v).map(([q, a, b]) => lwCard('', q, (c[k] || 'auto') === q, a, b).replace('data-a="lwSet" data-k=""', `data-a="locReg" data-k="${k}"`)).join('')}</div><p class="fi-no">${v ? 'Au-delà de 15 000 € de loyers vides par an, c\'est au réel d\'office. Le réel, une fois choisi, engage pour trois ans.' : `Au-delà de ${blE(E.LOC.capM(YEAR()))} de loyers meublés par an, c'est au réel d'office.`}</p></section>`;
  const ty = q => ({ ir: 'chaque associé paie sur sa part', is: 'elle paie l\'impôt elle-même', fam: 'SARL de famille' })[q.ty];
  return `<main class="page bd">${loTop('Réglages des locations')}
<section><div class="dt-k">Votre tranche d'imposition</div>${loTmi(S.settings.tmi == null ? null : S.settings.tmi, 'locTmi')}</section>
${V ? reg('v', true, 'Déclarer vos locations vides') : ''}${M ? reg('m', false, 'Déclarer vos locations meublées') : ''}
${M ? `<section><div class="dt-k">Votre comptable</div><div class="bw-f half"><label for="lo-cpt">Son prix par an</label><span class="bw-i"><input id="lo-cpt" inputmode="decimal" autocomplete="off" placeholder="0" value="${c.cpt ? esc(bwTxt(c.cpt)) : ''}" data-ch="loCpt"><span class="num">€</span></span></div><p class="fi-no">Réparti entre vos logements meublés, et déduit des loyers au réel.</p></section>` : ''}
<section><div class="dt-k">Vos sociétés</div>${cos.map(q => `<button class="bd-l" data-a="locCo" data-v="${esc(q.id)}"><span class="grow"><b>${esc(q.name)}</b><span class="sub">votre part : ${bwNum(q.part || 100)}\u00a0%, ${ty(q)}</span></span><span class="mut" aria-hidden="true">›</span></button>`).join('')}<button class="link" data-a="locCo" data-v="">Ajouter une société</button></section>
<section><div class="dt-k">Déficits des années passées</div><button class="bd-l" data-a="locDef"><span class="grow"><b>${def.length ? def.map(([v, l]) => `${l} : ${blE(v)}`).join(', ') : 'Aucun'}</b><span class="sub">au 1<sup>er</sup> janvier ${d.y || c.y0 || YEAR()} : ils baissent l'impôt des années suivantes</span></span><span class="mut" aria-hidden="true">›</span></button></section>
<section><div class="dt-k">Logement par logement</div>${G.map(g => loGo('g:' + g.id, esc(bdName(g)), `loué ${loHow(E.tyAt(g.loc, T()))}${g.loc.to && g.loc.to < T() ? ', arrêté' : ''}`)).join('')}<button class="link" data-a="lwOpen" data-v="">Ajouter un logement</button></section></main>`;
}
/* ---------- feuilles ---------- */
function loCoSheet() {
  const f = ui.form, n = f.id ? E.rentals(S).filter(g => g.loc.co === f.id).length : 0;
  return head(f.id ? 'Modifier la société' : 'Une société') + `${field('Son nom', 'lo-n', 'name', 'text', 'maxlength="40" placeholder="SCI"')}<label class="lab" for="lo-p">Votre part (%)<input id="lo-p" class="in" inputmode="decimal" value="${esc(f.part)}" data-in="form" data-v="part"></label><div><div class="mut lo-lq">Qui paie l'impôt ?</div><div class="bw-rs lw-r0">${LW_CO.map(([k, a, b]) => lwCard('', k, f.ty === k, a, b).replace('data-a="lwSet" data-k=""', 'data-a="formSet" data-k="ty"')).join('')}</div></div>
<label class="lab" for="lo-k">Son comptable, par an (€)<input id="lo-k" class="in" inputmode="decimal" placeholder="0" value="${esc(f.cpt)}" data-in="form" data-v="cpt"></label>${bdErr(f)}<button class="btn pri end" data-a="locCoSave">Enregistrer</button>${f.id && !n ? '<button class="link bw-c" data-a="locCoDel">Retirer</button>' : ''}`;
}
function loDefSheet() {
  const f = ui.form, F = (k, l, s) => `<label class="lab lo-lb" for="lo-${k}"><span class="grow">${l}<span class="sub">${s}</span></span><input id="lo-${k}" class="in" inputmode="decimal" placeholder="0" value="${esc(f[k])}" data-in="form" data-v="${k}" aria-label="${l}, en euros"><span aria-hidden="true">€</span></label>`;
  return head('Déficits des années passées') + `<div class="mut">Ce qui restait à déduire au 1<sup>er</sup> janvier ${f.y}, avant que l'app ne prenne la suite.</div>${F('v', 'Locations vides', 'case 4BD de votre dernière déclaration')}${F('m', 'Locations meublées', 'cases 5GA à 5GJ, additionnées')}${F('am', 'Usure pas encore déduite', 'chez votre comptable : amortissements différés')}${bdErr(f)}<button class="btn pri end" data-a="locDefSave">Enregistrer</button>`;
}
/* actions de cette page (data-a) */
Object.assign(A, {
  locTmi: v => { const n = E.copy(S); n.settings.tmi = Number(v); prev = null; S = n; save(); },
  locReg: (v, el) => { const n = E.copy(S); loCfg(n)[el.dataset.k] = v; prev = null; S = n; save(); },
  locCo: v => { const c = v ? E.coOf(S, v) : null; bdForm('loco', { id: v || '', name: c ? c.name : '', part: c ? bwNum(c.part || 100) : '50', ty: c ? c.ty : 'ir', cpt: c && c.cpt ? bwTxt(c.cpt) : '' }); },
  locCoSave: () => {
    const f = ui.form, p = dec(f.part), k = String(f.cpt).trim() ? parse(f.cpt) : 0; if (!(p > 0 && p <= 100)) { f.error = 'Votre part : entre 1 et 100 %.'; return; } if (!(k >= 0)) { f.error = 'Comptable : un montant, ou rien.'; return; } if (f.ty === 'fam' && f.id && E.rentals(S).some(g => g.loc.co === f.id && g.loc.ty !== 'meu')) { f.error = 'Une SARL de famille ne loue que du meublé.'; return; }
    const n = E.copy(S), c = loCfg(n); let o = c.cos.find(x => x.id === f.id); if (!o) { o = { id: 'c' + Date.now().toString(36) }; c.cos.push(o); }
    /* sa part est celle de ses logements, et de leurs prêts qui la suivaient ; un loyer relié à Chaque mois suit */
    const old = o.part || 100; Object.assign(o, { name: f.name.trim() || 'Société', ty: f.ty, part: p, cpt: k }); if (f.id && old !== p) E.rentals(n).filter(g => g.loc.co === o.id).forEach(g => { const was = E.rentIn(bdGood(g.id), T()); g.part = p; n.loans.forEach(l => { if (l.good === g.id && (l.part || 100) === old) l.part = p; }); loFollow(n, g, was, S.anchor + 1); }); commit(n, 'Société enregistrée'); return true;
  },
  locCoDel: () => { const n = E.copy(S), c = loCfg(n); c.cos = c.cos.filter(x => x.id !== ui.form.id); commit(n, 'Société retirée'); return true; },
  locDef: () => { const c = S.loc || {}, d = c.def || {}, v = x => x ? bwTxt(x) : ''; bdForm('lodef', { y: d.y || c.y0 || YEAR(), v: v(d.v), m: v(d.m), am: v(d.am) }); },
  locDefSave: () => { const f = ui.form, q = s => String(s).trim() ? parse(s) : 0, v = q(f.v), m = q(f.m), am = q(f.am); if (!(v >= 0 && m >= 0 && am >= 0)) { f.error = 'Des montants, ou rien.'; return; } const n = E.copy(S), c = loCfg(n); if (v || m || am) c.def = { y: f.y, v, m, am }; else delete c.def; commit(n, 'Déficits enregistrés'); return true; }
});
/* changements de cette page (data-ch) */
Object.assign(CHG, {
  loCpt: el => { const v = el.value.trim() ? parse(el.value) : 0; if (!(v >= 0)) return false; const n = E.copy(S); loCfg(n).cpt = v; return commit(n, v ? 'Comptable : ' + money(v) + ' par an' : 'Sans comptable'); }
});
