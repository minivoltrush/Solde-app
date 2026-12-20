/* Solde : synchronisation bancaire d'un livret (Enable Banking, 4.3, en pré-release). Pur, testé sous Node (test/synchro.js).
   Lecture des réponses de l'API (comptes d'une session, soldes, opérations) et fusion dans un livret, qui garde ses saisies à la main.
   Règles de la fusion (syncMerge) :
   - une opération importée porte src 'eb' et ext (sa référence à la banque) ; elle n'est jamais importée deux fois, ni recréée si vous
     l'avez supprimée (sync.del), ni réécrite si vous l'avez modifiée (ed) ;
   - une opération de la banque qui ressemble à une saisie (même montant, à 4 jours près, la plus proche) la confirme au lieu de s'ajouter :
     une saisie à la main prend sa référence (ext), une opération venue de Chaque mois ou d'un virement est notée dans sync.m ;
   - avant vos derniers chiffres (solde de départ, dernier relevé saisi à la main), rien n'est importé : ils font foi ;
   - le solde donné par la banque est comparé au calcul ce jour-là : un écart ajoute un relevé de la banque (src 'eb'), un seul par jour.
   Dépend de E (toDay, savingOps, savingAt, copy). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeSynchro(E) {
const { toDay } = E;
const NEAR = 4; // jours d'écart tolérés entre une opération de la banque et la saisie qu'elle confirme
const cents = s => { if (s == null || s === '') return null; const v = Number(String(s).replace(',', '.')); return isFinite(v) ? Math.round(v * 100) : null; };
const dayOf = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? toDay(s.slice(0, 10)) : null;
const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 80);
const eur = c => !c || c === 'EUR';
/* empreinte courte et stable d'une référence (identifiants des opérations importées) */
const hash = s => { let h = 5381; for (let k = 0; k < s.length; k++) h = ((h << 5) + h + s.charCodeAt(k)) >>> 0; return h.toString(36); };

/* Comptes d'une session (réponse de POST /sessions ou GET /sessions/{id}) : uid, nom, fin de l'IBAN, type, épargne ou pas */
function ebAccounts(j) {
  const L = (j && (j.accounts_data || j.accounts)) || [];
  return L.map(a => typeof a === 'string' ? { uid: a } : a).filter(a => a && a.uid).map(a => {
    const iban = String((a.account_id && (a.account_id.iban || a.account_id.other && a.account_id.other.identification)) || ''), name = clean(a.name || a.product || a.details || ''), type = String(a.cash_account_type || '');
    return { uid: String(a.uid), name, iban: iban ? '…' + iban.replace(/\s/g, '').slice(-4) : '', type, cur: a.currency || '',
      savings: type === 'SVGS' || /livret|[ée]pargne|ldds?\b|\blep\b|\bpel\b|\bcel\b|savings?/i.test(name + ' ' + (a.product || '') + ' ' + (a.details || '')) };
  });
}
/* Type de livret deviné d'après le nom donné par la banque (modifiable ensuite) */
function syncGuessType(name) {
  const s = String(name || '').toLowerCase();
  if (/livret\s*a\b/.test(s)) return 'livretA';
  if (/ldds?\b|d[ée]veloppement durable/.test(s)) return 'ldds';
  if (/\blep\b|[ée]pargne populaire/.test(s)) return 'lep';
  if (/jeune/.test(s)) return 'jeune';
  if (/\bcel\b|compte [ée]pargne logement/.test(s)) return 'cel';
  if (/\bpel\b|plan [ée]pargne logement/.test(s)) return 'pel';
  return 'livret';
}
/* Solde (réponse de GET /accounts/{uid}/balances) : le solde comptable de préférence, au jour de référence (au plus aujourd'hui) */
const BAL_PREF = ['CLBD', 'ITBD', 'XPCD', 'CLAV', 'ITAV', 'OPBD', 'PRCD', 'OTHR'];
function ebBalance(j, t) {
  const B = ((j && j.balances) || []).map(b => {
    const v = cents(b.balance_amount && b.balance_amount.amount), cur = b.balance_amount && b.balance_amount.currency, i = dayOf(b.reference_date) ?? dayOf(b.last_change_date_time) ?? t;
    return { v: v == null ? null : b.credit_debit_indicator === 'DBIT' ? -Math.abs(v) : v, cur, ty: String(b.balance_type || ''), i: Math.min(i, t) };
  }).filter(b => b.v != null && eur(b.cur));
  const rank = b => { const r = BAL_PREF.indexOf(b.ty); return r < 0 ? BAL_PREF.length : r; };
  B.sort((a, b) => rank(a) - rank(b));
  return B.length ? { v: B[0].v, i: B[0].i, ty: B[0].ty } : null;
}
/* Opérations (réponse de GET /accounts/{uid}/transactions, pages mises bout à bout) : seules celles comptabilisées (BOOK) sont gardées.
   Rend { txs: [{ ext, i, amount, label }], pend } (pend : opérations en attente, ignorées). La référence vient de la banque, sinon
   d'une empreinte du jour, du montant, du libellé et du rang parmi les opérations identiques. */
function ebTx(j) {
  const L = (j && j.transactions) || [], seen = {}, txs = []; let pend = 0;
  L.forEach(x => {
    const ta = x.transaction_amount || {}, a0 = cents(ta.amount), i = dayOf(x.booking_date) ?? dayOf(x.value_date) ?? dayOf(x.transaction_date);
    if (a0 == null || i == null || !eur(ta.currency)) return;
    if (x.status && x.status !== 'BOOK') { pend++; return; }
    const amount = x.credit_debit_indicator === 'DBIT' ? -Math.abs(a0) : x.credit_debit_indicator === 'CRDT' ? Math.abs(a0) : a0;
    const ri = x.remittance_information, label = clean(Array.isArray(ri) ? ri.join(' ') : ri || (amount < 0 ? x.creditor && x.creditor.name : x.debtor && x.debtor.name) || x.note || '');
    let ext = x.entry_reference || x.transaction_id;
    if (!ext) { const key = i + '|' + amount + '|' + label; seen[key] = (seen[key] || 0) + 1; ext = 'h' + hash(key + '|' + seen[key]); }
    txs.push({ ext: String(ext), i, amount, label });
  });
  return { txs, pend };
}
/* Derniers chiffres qui font foi : solde de départ ou dernier relevé saisi à la main. Rien de la banque n'est importé avant. */
function syncCut(acc) {
  return Math.max(acc.start ? acc.start.i : 0, ...(acc.ops || []).filter(o => o.bal != null && o.src !== 'eb').map(o => o.i));
}
const newId = (acc, base) => { const ids = new Set((acc.ops || []).map(o => o.id)); let id = base, n = 1; while (ids.has(id)) id = base + '-' + n++; return id; };
/* Fusion d'une synchro dans le livret acc (rendu copié, jamais modifié en place). st : l'état, pour les opérations venues de Chaque mois
   et des virements ; data = { txs, pend, bal: { v, i } | null } (ebTx, ebBalance) ; t : aujourd'hui.
   Rend { acc, rep: { add, match, same, old, pend, bal, gap } } : importées, rapprochées, déjà connues, avant vos chiffres, en attente,
   solde de la banque et écart avec le calcul (0 : le calcul suit la banque ; sinon un relevé de la banque a été ajouté). */
function syncMerge(st, acc0, data, t) {
  const acc = E.copy(acc0); acc.ops = acc.ops || [];
  const sy = acc.sync = Object.assign({}, acc.sync); sy.del = (sy.del || []).slice(); sy.m = Object.assign({}, sy.m);
  const cut = syncCut(acc), known = new Set(acc.ops.filter(o => o.ext).map(o => o.ext).concat(sy.del, Object.keys(sy.m)));
  const rep = { add: 0, match: 0, same: 0, old: 0, pend: data.pend || 0, bal: null, gap: 0 };
  const auto = E.savingOps(st, acc, t + NEAR).filter(o => o.auto), used = new Set(Object.values(sy.m));
  const near = (L, x) => L.filter(o => o.amount === x.amount && Math.abs(o.i - x.i) <= NEAR).sort((a, b) => Math.abs(a.i - x.i) - Math.abs(b.i - x.i))[0];
  (data.txs || []).slice().sort((a, b) => a.i - b.i).forEach(x => {
    if (known.has(x.ext)) { rep.same++; return; }
    known.add(x.ext);
    if (x.i <= cut) { rep.old++; return; }
    const own = near(acc.ops.filter(o => o.bal == null && !o.ext && o.src !== 'eb'), x);
    if (own) { own.ext = x.ext; rep.match++; return; }
    const au = near(auto.filter(o => !used.has(o.id)), x);
    if (au) { sy.m[x.ext] = au.id; used.add(au.id); rep.match++; return; }
    acc.ops.push({ id: newId(acc, 'y' + hash(x.ext)), i: x.i, amount: x.amount, label: x.label, src: 'eb', ext: x.ext }); rep.add++;
  });
  const b = data.bal;
  if (b && acc.start && b.i >= acc.start.i) {
    acc.ops = acc.ops.filter(o => !(o.src === 'eb' && o.bal != null && o.i === b.i && !o.ed)); // le relevé de la banque du même jour est recalculé
    const gap = b.v - E.savingAt(acc, b.i, E.savingOps(st, acc, b.i));
    if (gap) acc.ops.push({ id: newId(acc, 'yb' + b.i), i: b.i, bal: b.v, label: 'Solde à la banque', src: 'eb' });
    rep.bal = b.v; rep.gap = gap; sy.bi = b.i; sy.bv = b.v;
  }
  acc.ops.sort((a, b2) => a.i - b2.i);
  return { acc, rep };
}
/* Livret créé depuis la banque : solde de départ la veille de la première opération reçue (au plus tôt from), tel que les opérations
   comptabilisées jusqu'au jour du solde y mènent. Rend { i, v } ou null sans solde. */
function syncStart(data, from) {
  const b = data.bal; if (!b) return null;
  const L = (data.txs || []).filter(x => x.i >= from && x.i <= b.i), i0 = L.length ? Math.min(...L.map(x => x.i)) : b.i;
  return { i: Math.min(i0 - 1, b.i), v: b.v - L.reduce((s, x) => s + x.amount, 0) };
}
/* Après une modification ou une suppression par l'utilisateur : une opération importée modifiée n'est plus réécrite (ed),
   une opération supprimée qui venait de la banque (ou qu'elle confirmait) n'est plus importée (sync.del). Rend une copie du livret. */
function syncEdited(acc0, id, o) {
  const acc = E.copy(acc0), old = (acc.ops || []).find(x => x.id === id); if (!old) return acc;
  if (o) { const keep = { src: old.src, ext: old.ext }; Object.keys(old).forEach(k => delete old[k]); Object.assign(old, o); if (keep.ext) old.ext = keep.ext; if (keep.src) { old.src = keep.src; old.ed = 1; } }
  else { acc.ops = acc.ops.filter(x => x.id !== id); if (old.ext && acc.sync) acc.sync = Object.assign({}, acc.sync, { del: (acc.sync.del || []).concat(old.ext) }); }
  return acc;
}
/* État d'un livret relié, pour l'affichage : jamais, à jour, ancien (plus de 2 jours), en échec, autorisation expirée */
function syncState(acc, now, t) {
  const s = acc.sync; if (!s || !s.uid) return null;
  if (s.until != null && s.until < t) return 'exp';
  if (s.err && (!s.at || s.err.at > s.at)) return 'err';
  if (!s.at) return 'new';
  return now - s.at > 2 * 864e5 ? 'old' : 'ok';
}
return { ebAccounts, ebBalance, ebTx, syncGuessType, syncCut, syncMerge, syncStart, syncEdited, syncState, SYNC_NEAR: NEAR };
}
if (typeof module !== 'undefined') module.exports = makeSynchro; else Object.assign(root.Engine, makeSynchro(root.Engine));
})(this);
