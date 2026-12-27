/* Historique · mode inspection (option) : écart par compte, journal des modifications, cohérence, rapprochement d'un compte.
   Dépend de : hChain, journal d'audit (socle/etat.js), virements. */
/* comptes d'une saisie : ceux non saisis gardent leur dernière valeur connue (saisies d'avant la 3.28.1, qui ne les enregistraient pas) */
function lBanks(l) {
  const out = (l.banks || []).slice(), L = (S.log || []).filter(x => !x.err && hTs(x) <= hTs(l)).sort((a, b) => hTs(b) - hTs(a));
  (S.banks || []).forEach(b => { if (out.some(x => x.name === b.name)) return; const p = L.find(x => (x.banks || []).some(y => y.name === b.name && !y.same)); const v = p ? p.banks.find(y => y.name === b.name).after : null; if (v != null) out.push({ name: b.name, before: v, after: v, same: 1 }); });
  return out;
}
const insOn = () => !!(S && S.settings && S.settings.inspect);
const bankIdOf = name => { const b = (S.banks || []).find(x => x.name === name); return b ? 'cc:' + b.id : null; };
/* virements connus entre deux saisies, rattachés à leurs comptes (immédiats par horodatage, programmés par date et libellé) */
function insMoves(c) {
  const t0 = hTs(c.prev.l), t1 = hTs(c.l), labs = (c.pass || []).filter(o => o.k === 'move').map(o => o.l);
  return (S.moves || []).filter(m => m.prog ? m.i >= c.prev.l.i && m.i <= c.l.i && labs.includes(m.lab || 'Virement') : m.t > t0 && m.t <= t1);
}
/* par compte : solde à la saisie précédente + virements connus = attendu. Les opérations passées et le quotidien n'ont pas de compte :
   ils sont comptés sur le compte saisi qui a le plus bougé (le plus souvent le seul). Ainsi la somme des écarts par compte égale l'écart
   de la saisie : un virement de 120 € prévu ne fait plus paraître 120 € d'écart sur le compte qui l'a payé. */
function insBanks(c) {
  const M = insMoves(c), other = (c.pass || []).filter(o => o.k !== 'move'), daily = c.daily || 0, spr = c.spr || 0, U = other.reduce((t, o) => t + o.a, 0) + daily + spr;
  const rows = lBanks(c.l).map(b => { const pb = lBanks(c.prev.l).find(x => x.name === b.name), id = bankIdOf(b.name), mv = M.filter(m => id && (m.from === id || m.to === id)).map(m => ({ l: m.lab || 'Virement', a: m.to === id ? m.amount : -m.amount })), known = mv.reduce((t, x) => t + x.a, 0), base = pb ? pb.after : null;
    return { n: b.name, base, mv, known, after: b.after, same: !!b.same, gap: base == null ? null : b.after - base - known }; });
  const G = rows.filter(r => r.gap != null), moved = G.filter(r => !r.same), tgt = (other.length || daily || spr) ? moved.slice().sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0] || G[0] || null : null;
  rows.forEach(r => { const u = r === tgt ? U : 0; r.own = r === tgt ? { ops: other, daily, spr } : null; r.exp = r.base == null ? null : r.base + r.known + u; if (r.gap != null) r.gap -= u; });
  const sumAbs = G.reduce((t, r) => t + Math.abs(r.gap), 0), top = G.slice().sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  const main = top && rows.length > 1 && Math.abs(top.gap) >= 500 && Math.abs(top.gap) >= sumAbs * .6 ? top : null;
  return { rows, other, tgt, several: moved.length > 1, main };
}
function insBlock(c) {
  const X = insBanks(c), t0 = hTs(c.prev.l), t1 = hTs(c.l), AU = audLoad().filter(a => a.t > t0 + 5000 && a.t <= t1 + 60000);
  const row = r => `<div class="ins-r"><div style="display:flex;align-items:center;gap:8px">${bankBadge(r.n, 20)}<span class="grow">${esc(r.n)}${r.same ? ' <span class="mut" style="font-size:12px">· non saisi, inchangé</span>' : ''}</span>${r.gap == null ? '<span class="mut" style="font-size:12px">nouveau compte</span>' : `<strong class="${Math.abs(r.gap) <= 100 ? '' : tone(r.gap)}">${signed(r.gap)}</strong>`}</div>
<div class="sub">${r.same && !r.own ? 'Non saisi cette fois : gardé à ' + money(r.after) + (r.mv.length ? r.mv.map(x => ' · ' + esc(x.l) + ' ' + signed(x.a)).join('') : '') : r.base == null ? 'Saisi ' + money(r.after) : money(r.base) + ' à la saisie précédente' + r.mv.concat(r.own ? r.own.ops : []).map(x => ' · ' + esc(x.l) + ' ' + signed(x.a)).join('') + (r.own && r.own.spr ? ' · dépense étalée ' + signed(r.own.spr) : '') + (r.own && r.own.daily ? ' · quotidien ' + signed(r.own.daily) : '') + ' → attendu ' + money(r.exp) + ' · saisi ' + money(r.after)}</div>${r.gap != null && !r.same ? `<button class="link" data-a="rcOpen" data-v="${c.k}|${esc(r.n)}" style="font-size:12.5px;align-self:flex-start">Rapprocher avec la banque</button>` : ''}</div>`;
  return `<div class="ins"><div class="ins-h">Inspection · écart par compte</div>${X.rows.map(row).join('')}
${X.tgt ? `<div class="sub">Opérations et quotidien n'ont pas de compte : ils sont comptés sur ${esc(X.tgt.n)}${X.several ? ', le compte qui a le plus bougé' : ''}. Le total des écarts est celui de la saisie.</div>` : ''}
${X.main ? `<div class="ins-main">L'écart vient surtout de ${esc(X.main.n)} (${signed(X.main.gap)}).</div>` : ''}
${AU.length ? `<div class="ins-h" style="margin-top:4px">Soldes modifiés entre les deux saisies</div>${AU.map(audRow).join('')}` : ''}</div>`;
}
const audRow = a => `<div class="aud"><span class="mut" style="font-size:12px">${dm(Math.floor((a.t - new Date(a.t).getTimezoneOffset() * 60000) / 864e5))} ${new Date(a.t).getHours()} h ${String(new Date(a.t).getMinutes()).padStart(2, '0')} · ${esc(a.s)}</span>${a.c.map(x => `<span style="font-size:13px">${esc(x.n)} ${money(x.a)} → ${money(x.z)} <span class="${tone(x.z - x.a)}">(${signed(x.z - x.a)})</span></span>`).join('')}</div>`;
function audSheet() {
  const A2 = audLoad().slice().reverse();
  return head('Journal des modifications') + `<div class="mut">Chaque changement d'un solde bancaire dans l'app : mise à jour, virement, annulation, import, crayon… Gardé sur ce téléphone, hors sauvegarde.</div>${A2.length ? A2.slice(0, 120).map(audRow).join('') : '<div class="mut">Rien pour l\'instant : le journal commence avec cette version.</div>'}`;
}
/* Vérifier la cohérence */
function insCheck() {
  const out = [], ok = (x, l) => out.push({ ok: x, l }), L = S.log || [], last = L.filter(l => l.after != null && !l.err).slice(-1)[0], t = T();
  if (last) {
    const LB = lBanks(last);
    const sum = LB.reduce((a, b) => a + b.after, 0);
    ok(!LB.length || Math.abs(sum - last.after) <= 1, LB.length && Math.abs(sum - last.after) > 1 ? `Dernière saisie : le total (${money(last.after)}) ne correspond pas à la somme des comptes (${money(sum)}).` : 'Dernière saisie : total égal à la somme des comptes.');
    const lastAt = hTs(last), bad = [];
    (S.banks || []).forEach(b => { const lb = LB.find(x => x.name === b.name); if (!lb) return; const id = 'cc:' + b.id, mv = (S.moves || []).filter(m => m.applied && !m.hist && !m.prog && m.t > lastAt && (m.from === id || m.to === id)).reduce((a, m) => a + (m.to === id ? m.amount : -m.amount), 0), exp = lb.after + mv; if (Math.abs(exp - b.balance) > 1) bad.push(`${b.name} : ${money(b.balance)} dans l'app, ${money(exp)} attendu (saisie ${money(lb.after)}${mv ? ' ' + signed(mv) + ' de virements' : ''})`); });
    ok(!bad.length, bad.length ? 'Soldes actuels : ' + bad.join(' ; ') + '. Voir le journal des modifications.' : 'Soldes actuels : égaux à la dernière saisie plus les virements faits depuis.');
    const miss = (S.banks || []).filter(b => !LB.some(x => x.name === b.name)).map(b => b.name);
    if (miss.length) ok(false, 'Absent de la dernière saisie : ' + miss.join(', ') + '.');
  } else ok(true, 'Aucune saisie à vérifier pour l\'instant.');
  const M = S.moves || [], dup = [];
  M.forEach((a, x) => M.forEach((b, y) => { if (y <= x || a.from !== b.from || a.to !== b.to || a.amount !== b.amount) return; if (a.i === b.i || (a.t && b.t && Math.abs(a.t - b.t) < 600000)) dup.push(`${money(a.amount)} ${addrName(a.from)} → ${addrName(a.to)} le ${dm(a.i)}`); }));
  ok(!dup.length, dup.length ? 'Virement peut-être en double : ' + dup.join(' ; ') + '.' : 'Aucun virement en double.');
  const both = []; L.forEach(l => { const late = (l.late || []).map(x => hOp(x).l); (l.done || []).forEach(d => { const n = String(d).replace(' (date supposée)', ''); if (late.includes(n)) both.push(n + ' le ' + dm(l.i)); }); });
  ok(!both.length, both.length ? 'Opération à la fois passée et en retard dans une même saisie : ' + both.join(' ; ') + '.' : 'Aucune opération comptée à la fois passée et en retard.');
  const X = S.extras || [], dx = []; X.forEach((a, x) => { if (X.some((b, y) => y > x && b.i === a.i && b.amount === a.amount && b.label === a.label)) dx.push(a.label + ' le ' + dm(a.i)); const r = (S.monthly || []).find(r => ruleOn(r) && r.amount === a.amount && r.label === a.label && E.parts(a.i).d === r.day); if (r) dx.push(a.label + ' le ' + dm(a.i) + ' (aussi en mensuel)'); });
  ok(!dx.length, dx.length ? 'Opération peut-être en double : ' + dx.join(' ; ') + '.' : 'Aucune opération en double.');
  return out;
}
function chkSheet() {
  const R = insCheck(), bad = R.filter(r => !r.ok).length;
  return head('Vérifier la cohérence') + `<div class="ins-main" style="${bad ? '' : 'color:#0F7A36'}">${bad ? bad + ' point' + (bad > 1 ? 's' : '') + ' à regarder' : 'Tout est cohérent'}</div>${R.map(r => `<div class="chk"><span class="chk-i ${r.ok ? 'ok' : 'ko'}" aria-hidden="true">${r.ok ? '✓' : '!'}</span><span>${esc(r.l)}</span></div>`).join('')}<div class="mut" style="font-size:12px">Ces contrôles relisent vos données ; ils ne changent rien.</div>`;
}
/* Rapprocher un compte : opérations de la banque tapées → reste inexpliqué */
function rcAmounts(txt) { return (String(txt || '').replace(/−/g, '-').match(/[+-]?\s*\d[\d\s ]*(?:[.,]\d{1,2})?/g) || []).map(x => { const pos = /^\+/.test(x.trim()), v = Math.round(Number(x.replace(/[+\-\s ]/g, '').replace(',', '.')) * 100); return v ? (pos ? v : -v) : 0; }).filter(Boolean); }
function rcCtx() { const f = ui.form, c = hChain().find(z => z.k === f.k); if (!c || !c.prev) return null; const r = insBanks(c).rows.find(x => x.n === f.bank); return r && r.base != null ? { c, r } : null; }
function rcRes() {
  const x = rcCtx(); if (!x) return ''; const { c, r } = x, A2 = rcAmounts(ui.form.txt), real = r.after - r.base, typed = A2.reduce((a, b) => a + b, 0), left = real - typed;
  return `<div class="hl-calc-box">
<div class="hl-calc"><span class="grow">Variation de ${esc(r.n)}<span class="sub">de ${money(r.base)} à ${money(r.after)}</span></span><span>${signed(real)}</span></div>
<div class="hl-calc"><span class="grow">Opérations de la banque<span class="sub">${A2.length ? A2.length + ' montant' + (A2.length > 1 ? 's' : '') + ' : ' + A2.map(signed).join(' · ') : 'aucune pour l\'instant'}</span></span><span>${signed(typed)}</span></div>
<div class="hl-calc tot"><span class="grow">Inexpliqué<span class="sub">${Math.abs(left) <= 1 ? 'tout est expliqué' : left > 0 ? esc(r.n) + ' a ' + money(left) + ' de plus que ces opérations : une rentrée, une opération annulée, ou un solde lu différemment (comptable / à venir)' : esc(r.n) + ' a ' + money(-left) + ' de moins : une opération manque à la liste'}</span></span><span class="${Math.abs(left) <= 1 ? '' : tone(left)}">${signed(left)}</span></div></div>`;
}
function rcSheet() {
  const x = rcCtx(); if (!x) { ui.sheet = null; return ''; } const { c, r } = x;
  return head('Rapprocher ' + esc(r.n)) + `<div class="mut">Du ${dm(c.prev.l.i)}${hHm(c.prev.l) ? ' ' + hHm(c.prev.l) : ''} au ${dm(c.l.i)}${hHm(c.l) ? ' ' + hHm(c.l) : ''}. Tapez les montants que la banque affiche sur cette période, séparés par des espaces ou des retours à la ligne. Sans signe, c'est un débit ; « + » pour une rentrée.</div>
${r.mv.length || (r.own && r.own.ops.length) ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${r.mv.concat(r.own ? r.own.ops : []).map(m => `<button class="btn" style="min-height:32px;font-size:12.5px" data-a="rcAdd" data-v="${m.a}">${esc(m.l)} ${signed(m.a)}</button>`).join('')}</div>` : ''}
<textarea class="in" id="rc-txt" rows="3" style="text-align:left;resize:vertical;font-size:16px" placeholder="ex. -105  -12,50  +20" data-in="rc" aria-label="Montants de la banque">${esc(ui.form.txt || '')}</textarea>
<div id="rc-res">${rcRes()}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  chkOpen: () => { ui.sheet = 'chk'; },
  audOpen: () => { ui.sheet = 'aud'; },
  rcOpen: v => { const i = String(v).indexOf('|'); ui.form = Object.assign(nf(), { k: +String(v).slice(0, i), bank: String(v).slice(i + 1), txt: '' }); ui.sheet = 'rc'; },
  rcAdd: v => { const f = ui.form, a = Number(v); f.txt = ((f.txt || '').trim() + ' ' + (a > 0 ? '+' : '-') + (Math.abs(a) / 100).toFixed(2).replace('.', ',')).trim(); }
});
