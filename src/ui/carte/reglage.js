/* Carte à débit différé · l'activer, la régler, l'arrêter (feuille ui.sheet = 'cdset') : quand la banque débite, jusqu'à quel jour elle compte les
   achats, ce qui est déjà sur la carte. Une phrase dit ce que ces choix donnent, avec de vraies dates : c'est elle qu'on vérifie.
   form : { on : déjà active, m : 'e' fin du mois | 'x' un jour, day, c : 's' jusqu'au débit | 'e' fin du mois d'avant | 'x' un jour, cut, bank,
   stop : '1' demande d'arrêt, '2' venue de l'interrupteur (Annuler ferme), 'init:<mois>' : déjà sur la carte }.
   Dépend de : E.cardStart, cardSet, cardStop, cardWait (calc/carte.js), field (socle/formulaires.js).
   Règle : arrêter ne perd rien. Ce qui n'est pas encore débité reste prévu à sa date. */
const cdJ = d => d === 1 ? '1er' : String(d);
const cdRule = C => (C.day > 30 ? 'Débitée à la fin du mois' : 'Débitée le ' + cdJ(C.day) + ' du mois') + (C.cut && C.cut !== C.day ? C.cut > 30 ? ', achats du mois d\'avant' : ', achats jusqu\'au ' + cdJ(C.cut) : '');
/* le formulaire en réglages ; null si un jour manque */
function cdForm(f) {
  const n = v => { const d = parseInt(v, 10); return d >= 1 && d <= 31 ? d : 0; }, day = f.m === 'e' ? 31 : n(f.day), cut = f.c === 's' ? 0 : f.c === 'e' ? 31 : n(f.cut); if (!day || (f.c === 'x' && !cut)) return null;
  return { day, cut: cut === day ? 0 : cut, bank: f.bank };
}
/* l'état que ces réglages donneraient, pour dire leurs dates */
function cdTry(f) { const o = cdForm(f); return !o ? null : f.on ? E.cardSet(S, o) : E.cardStart(S, T(), Date.now(), o); }
function cdSay(st) {
  if (!st) return 'Indiquez un jour entre 1 et 31.'; const p = E.cardPer(st, T()), n = E.cardK(st, p.k + 1);
  return `Vos achats du ${dm(p.c0)} au ${dm(p.c1)} seront débités le ${dm(p.d)}, ceux d'après le ${blDot(dm(n.d))}`;
}
const cdBanks = () => S.banks.filter(b => !isWallet(b) && E.counted(b));
function cdStopHTML(f) {
  const L = cdWait().filter(p => p.a + p.next), way = f.stop === '2' ? 'data-a="close"' : 'data-a="formSet" data-k="stop" data-v=""';
  return head('Ne plus utiliser la carte') + `<p class="cd-s">${L.length ? `Vos achats notés restent prévus : ${blDot(L.map(p => money(p.a + p.next) + ' le ' + dm(p.d)).join(', '))}` : 'Aucun achat n\'attend d\'être débité.'} L'app reprend son calcul habituel, d'après les soldes que vous saisissez.</p><div class="cd-go"><button class="link" ${way}>Annuler</button><button class="btn danger" data-a="cardOff">Arrêter</button></div>`;
}
function cdSetSheet() {
  const f = ui.form; if (f.stop) return cdStopHTML(f);
  const st = cdTry(f), t = T(), B = cdBanks(), seg = (k, L) => `<div class="segs">${L.map(([v, l]) => `<button class="seg${f[k] === v ? ' on' : ''}" data-a="formSet" data-k="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}</button>`).join('')}</div>`;
  return head(f.on ? 'Réglages de la carte' : 'Carte à débit différé') + (f.on ? '' : '<p class="cd-s">Votre banque prélève vos achats par carte en une fois, chaque mois. Notez-les au fil des jours : le reste à vivre est juste tout de suite.</p>') +
    `<div class="rv-l">Votre banque prélève</div>${seg('m', [['e', 'À la fin du mois'], ['x', 'Un autre jour']])}${f.m === 'x' ? field('Jour du mois', 'cd-day', 'day', 'text', 'inputmode="numeric" maxlength="2"') : ''}
<div class="rv-l">Elle compte les achats faits</div>${seg('c', [['s', 'Jusqu\'à ce jour'], ['e', 'Le mois d\'avant'], ['x', 'Jusqu\'au…']].filter(x => x[0] !== 'e' || f.m === 'x'))}${f.c === 'x' ? field('Dernier jour compté', 'cd-cut', 'cut', 'text', 'inputmode="numeric" maxlength="2"') : ''}
<div class="cd-say" aria-live="polite">${cdSay(st)}</div>` +
    (B.length > 1 ? `<label class="lab" for="cd-bk">Compte débité<select id="cd-bk" class="in" data-in="form" data-v="bank" style="text-align:right">${B.map(b => `<option value="${esc(b.id)}" ${f.bank === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>` : '') +
    (f.on || !st ? '' : `<div class="rv-l">Déjà dépensé avec la carte</div>${E.cardWait(st, t).map(p => field('Débité le ' + dm(p.d), 'cd-i' + p.k, 'init:' + p.k, 'text', 'inputmode="decimal" placeholder="0,00 €"')).join('')}<div class="mut">Le montant en cours affiché par votre banque. Laissez vide si vous n'avez rien acheté.</div>`) +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div class="cd-go">${f.on ? '<button class="link cd-x" data-a="formSet" data-k="stop" data-v="1">Ne plus utiliser</button>' : '<span></span>'}<button class="btn pri big" data-a="cardGo">${f.on ? 'Enregistrer' : 'Activer'}</button></div>`;
}
/* les dates suivent le jour tapé, sans perdre le champ (render() rend le curseur) */
const cdSetLive = k => { if (k === 'day' || k === 'cut') render(); };
/* actions de cet écran (data-a) */
Object.assign(A, {
  cardSetOpen: () => {
    const C = S.card, d = C && C.day || 31, u = C && C.cut || 0, B = cdBanks()[0] || S.banks[0];
    ui.form = Object.assign(nf(), { on: cdOn(), m: d > 30 ? 'e' : 'x', day: String(d > 30 ? 5 : d), c: !u ? 's' : u > 30 ? 'e' : 'x', cut: String(u && u < 31 ? u : 25), bank: C && C.bank || (B ? B.id : ''), stop: '' }); ui.sheet = 'cdset'; ui.flash = '';
  },
  cardGo: () => {
    const f = ui.form, o = cdForm(f), t = T(); if (f.m === 'e' && f.c === 'e') f.c = 's'; if (!o) { f.error = 'Indiquez un jour entre 1 et 31.'; return; } if (f.on) { commit(E.cardSet(S, o), 'Carte réglée'); return true; }
    const init = {}; for (const p of E.cardWait(cdTry(f), t)) { const v = String(f['init:' + p.k] || '').trim(); if (!v) continue; const m = parse(v); if (!(m >= 0)) { f.error = 'Vérifiez le montant déjà dépensé.'; return; } if (m) init[p.k] = m; }
    ui.tab = 'home'; ui.view = null; ui.nav = null; commit(E.cardStart(S, t, Date.now(), Object.assign(o, { init })), 'Carte à débit différé activée'); window.scrollTo(0, 0); return true;
  },
  cardOff: () => { if (ui.view === 'carte') ui.view = null; commit(E.cardStop(S, T(), true), 'Carte à débit différé arrêtée'); return true; }
});
/* changements de cet écran (data-ch) : l'interrupteur de Fonctions optionnelles ouvre la feuille, il n'enregistre rien */
Object.assign(CHG, { carte: el => { A.cardSetOpen(); if (!el.checked) ui.form.stop = '2'; return render(); } });
