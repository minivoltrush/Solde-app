/* Bourse · comptes (enveloppe + banque) : liste, rattachement des lignes, espèces, versements nets, fiche d'un compte.
   Dépend de : lignes, virements (invFlow, depOf), graphe du portefeuille (loadPf). */
/* Fiche d'un compte : valeur, courbe, règles de l'enveloppe, lignes */
function acctSheet() {
  const a = (S.invest.accounts || []).find(x => x.id === ui.acc); if (!a) { ui.sheet = null; return ''; }
  const H = S.invest.holdings, R = H.map((h, k) => ({ h, k })).filter(x => x.h.acc === a.id), live = R.filter(x => E.position(x.h, T()).qty > 0);
  let v = 0, c = 0, ok = true; live.forEach(({ h }) => { const L = lineEur(h, S.invest.cache[h.sym]); if (!L) { ok = false; return; } v += L.ve; if (L.ce != null) c += L.ce; }); const cs = acctCash(a); v += cs; if (c) c += cs;
  const col = ENVCOL[a.env] || '#9A9CA3', g = v - c, rg = ui.pfRange || '6mo', d = loadPf(rg);
  let chart = '';
  if (d && d.pts && d.pts.length > 1) { let P = d.pts.map(q => ({ t: E.toDay(q[0]), v: (q[5] || {})[a.id] || 0, b: (q[6] || {})[a.id] })); const k0 = P.findIndex(q => q.v > 0); if (k0 >= 0) P = P.slice(k0); if (P.length > 1) chart = scrubChart('ac', P, { H: 140, label: S.settings.pfPct ? 'Gain du compte en pourcentage' : 'Évolution du compte', rel: !!S.settings.pfPct, ms: pfMs(P) }) + msCard('ac'); }
  const W = { env: a.env, open: a.open ? E.iso(a.open) : '', dep: a.dep ? plain(a.dep) : '', depY: a.depY ? plain(a.depY) : '', retire: a.retire ? String(a.retire) : '', abroad: a.abroad, step: 'done', net: netDep(a.id) };
  return head(esc(envName(a.env))) + `<div class="mut" style="display:flex;align-items:center;gap:8px;margin-top:-4px">${bankBadge(a.bank, 24)}${esc(a.bank || 'Banque non renseignée')}</div>
<div style="height:4px;background:${col};border-radius:2px"></div>
<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:44px">${money(Math.round(v * 100))}</span>${c ? `<span class="${tone(g)}">${gnE(g)} · ${num(Math.abs(g / (c - cs) * 100), 1)} %</span>` : ''}</div>
${!ok ? '<div class="mut" style="font-size:12px">Certains cours ne sont pas chargés.</div>' : ''}
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div class="segs" style="border:0">${[['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1A'], ['5y', '5A']].map(([k, l]) => `<button class="seg${rg === k ? ' on' : ''}" data-a="pfRange" data-v="${k}" style="padding:0 8px">${l}</button>`).join('')}</div>${unitPill('pfPct', !!S.settings.pfPct, 'Courbes de la Bourse en pourcentage')}</div>${chart || (d && d.busy ? '<div class="mut" style="height:140px">Chargement…</div>' : '')}
<label class="row" style="min-height:52px;gap:10px" for="cash-${esc(a.id)}"><span class="grow">Espèces<span class="sub">${a.cash != null ? 'saisies le ' + dm(a.cashI) + ', plus virements et dividendes, moins ordres depuis' : a.dep ? 'versements moins achats nets' : acctCashC(a) != null ? 'virements validés, moins vos ordres' : 'suivies dès le premier virement validé'}</span></span><input id="cash-${esc(a.id)}" class="in" style="max-width:110px;text-align:right" inputmode="decimal" placeholder="${cs ? num(cs) : '0,00'}" value="${a.cash != null ? num(cs) : ''}" data-ch="acctCash:${esc(a.id)}"><span class="mut">€</span></label>${a.env === 'Assurance vie' ? '' : ordMinRow(a.id)}
${a.env !== 'Autre' ? `<div style="margin-top:6px">${bgFacts(W)}</div>` : ''}${moveJournal('i:' + a.id, 4) || `<button class="link" data-a="moveNew" data-dir="to" data-v="i:${esc(a.id)}" style="align-self:flex-start">Verser sur ce compte</button>`}
<h2 style="margin:8px 0 0">Lignes</h2><div>${live.length ? live.map(({ h, k }) => { const L = lineEur(h, S.invest.cache[h.sym]); return `<button class="row" data-a="openDetail" data-v="${k}"><span class="grow">${esc(shortName(h))}<span class="sub">${isUnlisted(h) ? 'non coté' : esc(h.sym)} · ${lnQty(E.position(h, T()).qty)} parts</span></span><span style="text-align:right"><strong>${L ? money(Math.round(L.ve * 100)) : '–'}</strong>${L && L.ge != null ? `<span class="sub ${tone(L.ge)}">${gnE(L.ge)}</span>` : ''}</span></button>`; }).join('') : '<div class="mut">Aucune ligne pour l\'instant.</div>'}</div>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-a="envAdd" data-v="${esc(a.env)}" data-k="${esc(a.bank || '')}">Ajouter une ligne</button>${live.length ? '<button class="btn" data-a="newOrder" data-v="">Passer un ordre</button>' : ''}<button class="btn" data-a="bgEdit" data-v="${esc(a.env)}" data-k="${esc(a.bank || '')}">Modifier</button>${R.length ? '' : '<button class="btn danger" data-a="delAcct">Supprimer</button>'}</div>`;
}
/* le plus petit ordre que ce compte accepte (E.ordMin) : l'usage de la banque d'office, changé ici ; suivi par les ordres programmés et la cible */
function ordMinRow(id) {
  const a = (S.invest.accounts || []).find(x => x.id === id); if (!a) return ''; const v = E.ordMin(S, id), d = E.ordMin({ invest: { accounts: [{ id, bank: a.bank }] } }, id);
  return `<label class="row" style="min-height:52px;gap:10px" for="omin-${esc(id)}"><span class="grow">Minimum par ordre<span class="sub">${a.min == null && d ? 'd\'office pour ' + esc(a.bank) + ', à changer si besoin' : 'le plus petit achat que votre banque accepte'}</span></span><input id="omin-${esc(id)}" class="in" style="max-width:110px;text-align:right" inputmode="decimal" placeholder="aucun" value="${v ? plain(v).replace(/,00$/, '') : ''}" data-ch="acctMin:${esc(id)}"><span class="mut">€</span></label>`;
}
const envKey = (e, b) => e + '|' + (b || '');
/* Tous les comptes connus : guides, lignes existantes, contrats d'assurance vie */
function accountsList() {
  const ks = new Set((S.invest.accounts || []).map(a => envKey(a.env, a.bank)));
  S.invest.holdings.forEach(h => { const e = envOf(h); if (e) ks.add(envKey(e, h.bank)); });
  (S.savings || []).filter(a => a.type === 'av').forEach(a => ks.add(envKey('Assurance vie', a.bank)));
  return [...ks].map(k => { const [env, bank] = k.split('|'); return { k, env, bank }; }).sort((a, b) => ENVS.indexOf(a.env) - ENVS.indexOf(b.env) || a.bank.localeCompare(b.bank));
}
const envMeta = (e, b) => (S.invest.accounts || []).find(a => a.env === e && (a.bank || '') === (b || '')) || null;
/* Les comptes existent par eux-mêmes : chaque ligne pointe vers son compte (acc), et le compte donne l'enveloppe et la banque.
   Renommer la banque d'un compte renomme donc toutes ses lignes. */
function syncAccounts(st) {
  if (!st || !st.invest) return; const I = st.invest, A = I.accounts = I.accounts || [];
  Object.entries(I.envs || {}).forEach(([k, m]) => { const [env, bank] = k.split('|'); if (!A.some(a => a.env === env && (a.bank || '') === bank)) A.push(Object.assign({ id: 'a' + Date.now().toString(36) + A.length, env, bank }, m)); });
  delete I.envs;
  I.holdings.forEach(h => {
    let a = h.acc && A.find(x => x.id === h.acc);
    if (a) { h.env = a.env; h.bank = a.bank || ''; return; }
    const e = envOf(h); if (!e) { delete h.acc; return; }
    a = A.find(x => x.env === e && (x.bank || '') === (h.bank || ''));
    if (!a) { a = { id: 'a' + Date.now().toString(36) + A.length, env: e, bank: h.bank || '' }; A.push(a); }
    h.acc = a.id;
  });
}
/* Espèces d'un compte-titres ou d'un PEA (en euros) : virements arrivés moins achats, plus ventes ; calcul E.invCash (calc/programme.js) */
const acctOrds = a => S.invest.holdings.filter(h => h.acc === a.id).reduce((L, h) => L.concat((h.orders || []).map(o => ({ i: o.i || 0, at: o.at || 0, a: Math.round((o.side === 'buy' ? -(o.qty * o.price + (o.fees || 0)) : o.qty * o.price - (o.fees || 0)) * ordK(h, o) * 100) }))), []);
const acctCashC = a => !a || a.env === 'Assurance vie' ? null : E.invCash(S, T(), a, acctOrds(a));
function acctCash(a) { const c = acctCashC(a); return c != null && c >= 50 ? c / 100 : 0; }
const cashOfEnv = (e, b) => acctCash((S.invest.accounts || []).find(a => a.env === e && (a.bank || '') === (b || '')));
const cashAll = () => (S.invest.accounts || []).reduce((t, a) => t + acctCash(a), 0);
/* les ordres d'un compte, achats moins ventes, frais compris (en euros) : ce qu'il a fallu d'argent, pas ce qui a été versé (invFlow, patrimoine/virements.js) */
const netDep = accId => S.invest.holdings.filter(h => h.acc === accId).reduce((t, h) => t + (h.orders || []).reduce((x, o) => x + (o.side === 'buy' ? o.qty * o.price + (o.fees || 0) : -(o.qty * o.price - (o.fees || 0))) * ordK(h, o), 0), 0);
/* actions de cet écran (data-a) */
Object.assign(A, {
  openAcct: v => { const a = (S.invest.accounts || []).find(x => x.id === v); if (a && a.env === 'Assurance vie') { const k = (S.savings || []).findIndex(x => x.type === 'av' && (x.bank || '') === (a.bank || '')); if (k >= 0) { ui.sk = k; ui.sheet = 'sdetail'; return; } } ui.acc = v; ui.sheet = 'acct'; },
  delAcct: () => { const n = E.copy(S); n.invest.accounts = (n.invest.accounts || []).filter(a => a.id !== ui.acc); commit(n, 'Compte supprimé'); },
  pickAcct: v => { const f = ui.form; if (!v) { f.acctOther = true; return; } const [e, b] = v.split('|'); f.env = e; f.bank = b; f.acctOther = false; },
  envAdd: (v, el) => { ui.preEnv = { env: v, bank: el.dataset.k || '' }; ui.form = Object.assign(nf(), ui.preEnv); ui.search = { q: '', results: [], busy: false, error: '' }; ui.sheet = 'holding'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  'acctMin:': (el, k) => { const a = (S.invest.accounts || []).find(x => x.id === k.slice(8)); if (a) { const v = el.value.trim() ? parse(el.value) : 0; if (!(v >= 0)) return false; delete a.min; if (v !== E.ordMin(S, a.id)) a.min = v; save(); } return render(); },
  'acctCash:': (el, k) => { const a = (S.invest.accounts || []).find(x => x.id === k.slice(9)); if (a) { const raw = el.value.trim(); if (!raw) { delete a.cash; delete a.cashI; delete a.cashT; } else { a.cash = parse(raw) || 0; a.cashI = T(); a.cashT = Date.now(); } save(); } return render(); }
});
