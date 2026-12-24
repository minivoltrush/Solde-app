/* Solde · composer le reste à vivre : feuille ui.sheet = 'mix', ouverte en touchant le grand chiffre de l'accueil (et depuis Réglages ›
   Calculs et budgets). Une addition posée : le reste à vivre de base (solde estimé, échéances d'ici la paie, mise de côté), puis ce qu'on
   choisit d'en retirer, chaque part avec son interrupteur : le quotidien d'ici la paie, les dépenses à débiter, un matelas, la part des envies (retirée d'office) ; les sommes à
   recevoir restent verrouillées (comptées à leur arrivée). Le total se refait à chaque toucher.
   Dépend de : E.ravMix, E.summary, E.matelas (calc/engine.js), ravWk, hSleep (calc/history.js), rvTot (previsionnel/recevoir.js).
   Règle : jamais un montant saisi. On choisit ce que le chiffre compte ; chaque part est calculée, et le même chiffre sert partout
   (accueil, par jour, cascade, notification, widgets, Et si, ticket, bilan). */
/* le matelas à garder : celui choisi dans L'argent qui dort, sinon le conseillé (le plus gros imprévu des derniers cycles) ; null avant deux cycles mesurables */
function matNow() { if (S.settings.mat != null) return S.settings.mat; const sl = hSleep(3); return sl ? E.matelas(sl.shock) : null; }
/* options de E.ravMix lues par l'interface : la semaine en cours (budget relié) et le matelas */
const mixO = CH => ({ wk: ravWk(CH), mat: matNow() });
/* le reste à vivre affiché : base du moteur moins les parts choisies (s : un E.summary déjà calculé, sinon aujourd'hui) */
const ravNow = s => E.ravMix(S, s || E.summary(S, T()), mixO());
function mixSheet() {
  const t = T(), s = E.summary(S, t), R = E.ravSteps(S, t), X = ravNow(s), { q, pd, mat } = X.parts, hid = S.settings.hidden, H = v => hid ? '••' : money(v), r = rvTot();
  const M = S.settings.mix || {}, dly = S.daily && S.daily.on, mv = matNow(), ops = R.ops.reduce((x, o) => x + o.amount, 0);
  /* la barre : le reste à vivre de base, les parts retirées à droite, ce qui reste en bleu */
  const env = wiOn() ? E.held(S, t, true) : 0, base0 = X.base + R.res, W = Math.max(1, base0, base0 - X.v), pc = v => (Math.max(0, v) / W * 100).toFixed(2) + '%', seg = (c, v) => v > 0 ? `<i class="${c}" style="width:${pc(v)}"></i>` : '';
  const bar = base0 > 0 ? `<div class="mx-bar${X.v < 0 ? ' neg' : ''}" role="img" aria-label="Reste à vivre : ${H(X.v)} sur ${H(base0)}">${seg('v', X.v)}${q.on ? seg('q', q.a) : ''}${pd.on ? seg('pd', pd.a) : ''}${mat.on ? seg('mat', mat.a) : ''}${R.res ? seg('env', R.res) : ''}</div>` : '';
  const line = (l, v, sub, c) => `<div class="mx-l${c ? ' ' + c : ''}"><span class="mx-op">${v < 0 ? '−' : '+'}</span><span class="mx-n">${l}${sub ? `<span class="sub">${sub}</span>` : ''}</span><b>${H(Math.abs(v))}</b></div>`;
  const nOps = R.ops.length, pay = dm(s.last) + (s.pay.assumed ? ' (supposée)' : '');
  const base = `<div class="mx-l first"><span class="mx-op"></span><span class="mx-n">Solde estimé<span class="sub">${s.card ? 'sur le compte aujourd\'hui' : s.age === 0 ? 'saisi aujourd\'hui' : 'ce matin, saisi il y a ' + days(s.age)}</span></span><b>${H(R.base)}</b></div>
${line(s.card ? 'Échéances et carte' : 'Échéances d\'ici la paie', ops, nOps ? nOps + ' opération' + (nOps > 1 ? 's' : '') + ', jusqu\'au ' + dm(s.to) : 'aucune d\'ici là')}${R.saving ? line('Mis de côté', -R.saving, 'pour la fin du cycle') : ''}${R.later ? line('Noté d\'avance', -R.later, 'pour après le ' + dm(R.pay.i - 1)) : ''}
<div class="mx-l sum"><span class="mx-op"></span><span class="mx-n">Reste à vivre de base</span><b>${H(base0)}</b></div>`;
  /* les parts au choix : interrupteur à gauche, montant dans la colonne des chiffres */
  const chip = c => `<i class="mx-c ${c}" aria-hidden="true"></i>`;
  const part = (k, c, on, dis, l, a, sub) => `<label class="mx-p${on ? ' on' : ''}${dis ? ' dis' : ''}"><input class="sw" type="checkbox" role="switch" data-ch="${k}" ${(c === 'env' ? on : M[c]) ? 'checked' : ''} ${dis ? 'disabled' : ''} aria-label="${l}"><span class="mx-n">${l}<span class="sub">${sub}</span></span><b>${a == null ? '' : chip(c) + '−' + H(a)}</b></label>`;
  const qSub = !dly ? 'Montant par jour non estimé' : q.wk > 0 ? `${H(q.wk)} de budget cette semaine, puis ${H(q.fut)} sur ${days(q.n)}` : q.n ? `${days(q.n)}, ${H(Math.round(q.fut / Math.max(1, q.n)))} par jour en moyenne` : 'Aucun jour d\'ici la paie';
  const parts = part('mixQ', 'q', q.on, !dly || !q.a, cdW('Le quotidien d\'ici la paie', 'Le quotidien à venir'), dly ? q.a : null, qSub)
    + part('mixPd', 'pd', pd.on, false, 'Les dépenses à débiter', pd.n ? pd.a : 0, pd.n ? pd.n + ' pas encore prélevée' + (pd.n > 1 ? 's' : '') : 'Aucune en ce moment')
    + part('mixMat', 'mat', mat.on, mv == null, 'Un matelas à garder', mv == null ? null : mv, mv == null ? 'Calculé après deux cycles mis à jour' : S.settings.mat != null ? 'Celui choisi dans L\'argent qui dort' : 'Le plus gros imprévu de vos derniers cycles')
    + (!env ? '' : part('mixEnv', 'env', wiEnv(), false, 'Vos envies', env, wiList().filter((e, k, L) => L.length < 3 || k < 2).map(e => esc(e.name)).join(', ') + (wiList().length > 2 ? '…' : '')))
    + `<div class="mx-p lock"><span class="mx-lk" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.3 7V5.2a2.7 2.7 0 0 1 5.4 0V7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span><span class="mx-n">Les sommes à recevoir<span class="sub">${r.n ? (r.approx ? '≈ ' : '') + H(r.v) + ' attendu' + (r.n > 1 ? 's' : '') + ', ' : ''}comptées à leur arrivée</span></span><b class="mut">jamais avant</b></div>`;
  const pd0 = X.perDay, tot = `<div class="mx-tot"><span>Reste à vivre<span class="sub">jusqu'au ${pay}</span></span><b class="num${X.v < 0 ? ' down' : ''}">${H(X.v)}</b></div>
<div class="mx-day">${pd0 === null ? 'La paie arrive demain.' : `Soit <b>${H(pd0)}</b> par jour${q.on ? ' en plus du quotidien' : ''}, ${days(Math.max(1, s.days - s.tripD))} compté${s.days - s.tripD > 1 ? 's' : ''}.`}</div>`;
  return head('Composer le reste à vivre') + `<div class="mut" style="font-size:13.5px;margin-top:-4px">Choisissez ce que le chiffre compte. Le calcul fait le reste.</div>${bar}
<div class="mx">${base}<div class="mx-h">Retirer aussi</div><div class="mx-ps">${parts}</div>${tot}</div>
${featOn('cascade') ? '<button class="link" data-a="ravOpen" style="align-self:flex-start;font-size:13px">Le calcul pas à pas</button>' : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  mixOpen: () => { ui.form = nf(); ui.sheet = 'mix'; }
});
/* changements de cet écran (data-ch) : chaque interrupteur règle S.settings.mix, la feuille reste ouverte */
const mixSet = (k, on) => { S.settings.mix = Object.assign({}, S.settings.mix, { [k]: on }); save(); return render(); };
Object.assign(CHG, {
  mixQ: el => mixSet('q', el.checked),
  mixPd: el => mixSet('pd', el.checked),
  mixMat: el => mixSet('mat', el.checked),
  mixEnv: el => mixSet('env', el.checked)
});
