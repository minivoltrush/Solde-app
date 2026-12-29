/* Historique · détail d'une saisie : calcul de l'écart, virements internes probables, ponctualité, note et dépense exceptionnelle.
   Dépend de : hChain (calc/history.js), inspection.
   Règle : écart = variation réelle − opérations passées − quotidien attendu. */
/* W, H : la taille ; step : en marches, sans le point final (la tête d'un cycle du journal) */
function hSpark(P, col, W = 120, H = 30, step = false) {
  if (P.length < 2) return '<span class="mut" style="font-size:12px">une seule lecture</span>';
  const vs = P.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs) || 1, Y = v => H - 3 - (mx === mn ? .5 : (v - mn) / (mx - mn)) * (H - 6), X = k => k / (P.length - 1) * W;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" style="display:block"><path d="${P.map((p, k) => (!k ? 'M' + X(k).toFixed(1) + ' ' : step ? 'H' + X(k).toFixed(1) + 'V' : 'L' + X(k).toFixed(1) + ' ') + Y(p.v).toFixed(1)).join('')}" fill="none" stroke="${col}" stroke-width="${step ? 1.5 : 1.8}" stroke-linejoin="round"/>${step ? '' : `<circle cx="${W}" cy="${Y(vs[vs.length - 1]).toFixed(1)}" r="2.6" fill="${col}"/>`}</svg>`;
}
const hHm = l => l.at > 1e11 ? new Date(l.at).getHours() + ' h ' + String(new Date(l.at).getMinutes()).padStart(2, '0') : '';
const hHours = H => H >= hActLen() * 2 ? num(H / hActLen(), 1).replace(',0', '') + ' journées actives' : (() => { let h = Math.floor(H), m = Math.round((H - h) * 60); if (m === 60) { h++; m = 0; } return h + ' h ' + String(m).padStart(2, '0') + ' actives'; })();
/* l'attendu de ces jours : le quotidien, ou le projet qui le remplace du début à la fin */
const expLab = (a, b) => { const tr = E.tripAt(S, b); return 'Attendu · ' + (tr && E.tripAt(S, a) === tr ? tripIco(tr) + ' ' + esc(tr.name) : 'quotidien'); };
/* dépenses notées prises sur leur jour : des opérations, leur montant sort de la part du jour (nx, calc/history.js) */
const nxNote = v => v >= 1 ? ' − ' + money(Math.round(v)) + ' déjà notés' : '';
/* une opération passée : son libellé, précédé de l'émoji de son projet, et son montant */
const passL = o => { const e = o.x && (S.extras || []).find(x => x.id === o.x), tr = e && tripOf(e.trip); return (tr ? tripIco(tr) + ' ' : '') + esc(o.l) + ' ' + signed(o.a); };
const PEN = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
function hDetail(c) {
  const l = c.l, tr = hTransfers(l), edit = `<button class="ed-btn" data-a="histEdit" data-v="${c.k}" aria-label="Modifier : note, dépense exceptionnelle, erreur de saisie">${PEN}<span>Modifier</span></button>`;
  const banks = (l.banks || []).length ? `<div>${l.banks.map(b => `<div class="row" style="min-height:32px;font-size:13.5px"><span class="grow" style="display:flex;align-items:center;gap:8px">${bankBadge(b.name, 20)}${esc(b.name)}</span>${b.same ? `<span class="mut">${money(b.after)} · non saisi</span>` : `<span class="mut">${money(b.before)} → </span><span class="${tone(b.after - b.before)}" style="margin-left:4px">${money(b.after)}</span>`}</div>`).join('')}</div>` : '';
  const note = l.note ? `<div class="hl-note">« ${esc(l.note)} »</div>` : '';
  if (l.rec) return `<div class="hl-detail"><div class="sub" style="font-size:13px">Reconstitué depuis vos relevés : solde en fin de journée.</div>${(l.ops || []).map(o => `<div class="row" style="min-height:30px;font-size:13.5px"><span class="grow">${esc(o.l)}<span class="sub">${esc(o.b)}${o.mv ? ' · virement entre vos comptes' : rbIsMonthly(Object.assign({ d: l.i }, o)) ? ' · opération mensuelle' : ''}</span></span><span class="${tone(o.a)}">${signed(o.a)}</span></div>`).join('')}${note}${banks}</div>`;
  if (c.gap) return `<div class="hl-detail"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="sub" style="font-size:13px">Après un trou de ${c.gap} jours entre la fin des relevés et cette saisie : rien n'est comparé (variation ${signed(c.real)}).</span>${edit}</div>${note}${banks}</div>`;
  if (c.err || c.first) return `<div class="hl-detail"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="sub" style="font-size:13px">${c.first ? 'Première saisie : point de départ, rien à comparer.' : 'Erreur de saisie : ignorée dans les calculs ; ses opérations validées comptent à la saisie suivante.'}</span>${edit}</div>${note}${banks}</div>`;
  const line = (lab, v, sub, strong) => `<div class="hl-calc${strong ? ' tot' : ''}"><span class="grow">${lab}${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="${strong ? tone(v) : ''}">${v ? signed(v) : '0,00 €'}</span></div>`;
  const lateNow = (l.late || []).map(s => hOp(s).l), oddNow = hOdd(hChain().filter(z => !z.err)).has(c.k) || (c.l.ok && Math.abs(c.ord) > 3000);
  return `<div class="hl-detail">
<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="mut" style="font-size:12.5px">Depuis la saisie du ${dm(c.prev.l.i)}${hHm(c.prev.l) ? ' à ' + hHm(c.prev.l) : ''}</span>${edit}</div>
<div class="hl-calc-box">
${line('Variation réelle', c.real, 'de ' + money(c.prev.l.after) + ' à ' + money(l.after))}
${line('Attendu · opérations passées', c.ops, c.pass.length ? c.pass.map(passL).join(' · ') : 'aucune')}
${etLine(c, line)}${line(expLab(c.prev.l.i, c.l.i), c.daily, hHours(c.H) + ' × ' + (c.dlyVar ? 'le montant de chaque jour' : money(c.dly) + ' / jour') + nxNote(c.nx))}
${line((Math.abs(c.ord) <= 1000 ? 'Écart' : c.ord < 0 ? 'Dépassement' : 'Marge') + ' = réel − attendu', c.tot, Math.abs(c.ord) <= 1000 ? 'dans le prévu, à moins de 10 € près' : c.ord < 0 ? 'vous avez dépensé plus que prévu' : 'vous avez dépensé moins que prévu, ou reçu un peu plus', true)}
${c.exc ? line('dont dépense exceptionnelle', -c.exc, 'hors calcul de la dépense quotidienne') : ''}
</div>
${note}
${oddNow ? (l.ok ? `<div class="sub" style="display:flex;justify-content:space-between;align-items:center;gap:8px">Marqué comme normal.<button class="link" data-a="histOk" data-v="${c.k}" style="font-size:13px">Annuler</button></div>` : `<div class="odd-box"><span class="grow">Bien plus grand que vos écarts habituels. Rien à justifier.</span><span style="display:flex;flex-direction:column;gap:6px"><button class="btn" data-a="histOk" data-v="${c.k}" style="min-height:34px;font-size:13px">C'était normal</button>${c.ord < 0 ? `<button class="btn" data-a="histMove" data-v="${c.k}" style="min-height:34px;font-size:13px">C'était un virement</button>` : ''}</span></div>`) : ''}
${lateNow.length ? `<div class="sub">Pas encore passées : ${esc(lateNow.join(', '))}. Elles compteront à la saisie où elles passent.</div>` : ''}
${etHist(c)}${rvAsk(c)}${insOn() ? insBlock(c) : banks}${tr.map(t => `<div class="sub">Virement interne probable : ${money(t.v)} de ${esc(t.from)} vers ${esc(t.to)}, sans effet sur le calcul.</div>`).join('')}
</div>`;
}
/* les opérations comptées par la saisie l, dont le jour réel peut se corriger (calc/passees.js) ; une dépense de projet a le sien dans son projet.
   Leur champ est ui.form.d<rang> ; ui.form.ids garde l'ordre pris à l'ouverture */
const heOps = l => { const ids = ui.form.ids || []; return l.pass ? hPassed(l.i).filter(o => o.c && o.c.l === l && o.id && !o.trip && o.i != null).map((o, k) => Object.assign(o, { key: 'd' + (ui.form.ids ? ids.indexOf(o.id) : k) })).filter(o => o.key !== 'd-1') : []; };
function histEditSheet() {
  const f = ui.form, l = (S.log || [])[f.k]; if (!l) { ui.sheet = null; return ''; } const O = heOps(l);
  return head('Saisie du ' + dm(l.i) + (hHm(l) ? ' à ' + hHm(l) : '')) + `<div class="mut">Solde saisi : ${money(l.after)}</div>
${field('Note', 'he-note', 'note', 'text', 'maxlength="80" placeholder="ex. carburant, cadeau, courses du mois"')}
<div><div class="mut">Dont dépense exceptionnelle</div>${amountBox('he-exc', f.exc, 'data-in="form" data-v="exc" aria-label="Dépense exceptionnelle"', 'slim')}<div class="sub">Une dépense hors habitudes (cadeau, réparation…). Elle reste visible dans l'historique mais n'apprend rien à votre dépense quotidienne${aiF('daily') ? ', ni à Claude Haiku' : ''}.</div></div>
<div><div class="mut" style="margin-bottom:6px">Cette saisie</div><div class="segs">${[['', 'Est correcte'], ['1', 'Était une erreur']].map(([v, t]) => `<button class="seg${(f.err ? '1' : '') === v ? ' on' : ''}" data-a="formSet" data-k="err" data-v="${v}" aria-pressed="${(f.err ? '1' : '') === v}">${t}</button>`).join('')}</div><div class="sub" style="margin-top:6px">Une erreur est ignorée dans les calculs ; ses opérations validées comptent à la saisie suivante.</div></div>
${O.length ? `<div class="he-d"><div class="mut">Date réelle des opérations</div>${O.map(o => field(`<span class="grow">${esc(o.l)}<span class="sub">${signed(o.a)} · prévue le ${dm(o.p)}</span></span>`, 'he-' + o.key, o.key, 'date', `min="${E.iso(l.i - E.REAL_BACK)}" max="${E.iso(l.i)}"`)).join('')}<div class="sub" style="margin-top:6px">Le jour où l'opération a été faite, si c'était avant cette saisie. Les budgets et les totaux du cycle le suivent.</div></div>` : ''}
${ui.error ? `<div class="warn" role="alert">${esc(ui.error)}</div>` : ''}
<button class="btn pri end" data-a="histEditSave">Enregistrer</button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  histMove: v => { const l = (S.log || [])[+v]; if (!l) return; const c = hChain().find(x => x.k === +v), drop = (l.banks || []).slice().sort((a, b) => (a.after - a.before) - (b.after - b.before))[0], bk = drop ? (S.banks || []).find(b => b.name === drop.name) : (S.banks || [])[0]; ui.form = Object.assign(nf(), { mode: 'hist', from: bk ? 'cc:' + bk.id : '', to: '', amount: c ? plain(Math.round(Math.abs(c.ord) / 100) * 100) : '', lab: '', hi: l.i, ht: hTs(l) - 1 }); ui.sheet = 'move'; },
  histOk: v => { const l = (S.log || [])[+v]; if (!l) return; if (l.ok) delete l.ok; else l.ok = true; save(); },
  histEdit: v => { const l = (S.log || [])[+v]; if (!l) return; ui.form = Object.assign(nf(), { k: +v, note: l.note || '', exc: l.exc ? plain(l.exc) : '', err: !!l.err }); const O = heOps(l); O.forEach(o => { ui.form[o.key] = E.iso(o.i); }); ui.form.ids = O.map(o => o.id); ui.error = ''; ui.sheet = 'histedit'; },
  histEditSave: () => {
    const f = ui.form; let l = (S.log || [])[f.k], st = S; if (!l) { ui.sheet = null; return; }
    for (const o of heOps(l)) { const i = E.toDay(String(f[o.key])); if (i === o.i) continue; const s2 = E.realSet(st, o.id, i, l.i); if (!s2) { ui.error = `${o.l} : choisissez un jour entre le ${dm(l.i - E.REAL_BACK)} et le ${dm(l.i)}.`; return; } st = s2; }
    S = st; l = S.log[f.k]; ui.error = ''; const n = String(f.note || '').trim().slice(0, 80), x = Math.abs(parse(String(f.exc || '').trim() || '0') || 0); if (n) l.note = n; else delete l.note; if (x > 0) l.exc = x; else delete l.exc; delete l.ex; if (f.err) l.err = true; else delete l.err; save(); ui.sheet = null; ui.hsel = f.k; ui.flash = 'Saisie modifiée'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  'histNote:': (el, k) => { const l = (S.log || [])[+k.slice(9)]; if (l) { const v = el.value.trim().slice(0, 80); if (v) l.note = v; else delete l.note; save(); } return render(); },
  'histExc:': (el, k) => { const l = (S.log || [])[+k.slice(8)]; if (l) { const v = parse(el.value.trim() || '0') || 0; if (v > 0) l.exc = Math.abs(v); else delete l.exc; delete l.ex; save(); } return render(); },
  'histErr:': (el, k) => { const l = (S.log || [])[+k.slice(8)]; if (l) { if (el.checked) l.err = true; else delete l.err; save(); } return render(); }
});
