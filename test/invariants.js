/* Invariants de la logique (docs/refonte/logique.md) : chaque règle de CLAUDE.md et de l'Aide, vérifiée sur l'état de test,
   sur des états aléatoires (suite fixe) et sur les cas limites (fin de mois, 29 février, première utilisation, solde négatif,
   deux saisies le même jour, changement d'heure). Un invariant connu en échec est marqué CONNU : il est compté à part, sans faire échouer. */
module.exports = function (E, eq) {
  const fs = require('fs'), path = require('path'), D = require('./fixture.json'), T = E.toDay('2026-11-27'), S0 = E.fromLegacy(D, T);
  const known = (n, a, b) => { if (a === b) eq(n, a, b); else { console.log('CONNU', n, a, b); known.n = (known.n || 0) + 1; } };
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const randomState = () => {
    const t = E.toDay('2026-01-01') + ri(0, 700), S = E.blank(t);
    S.banks = [{ id: 'b1', name: 'A', balance: ri(-50000, 300000) }, { id: 'b2', name: 'B', balance: ri(0, 80000) }];
    S.pay = { day: ri(1, 31), salary: ri(100000, 300000), list: [] }; S.daily = { on: rnd() < .8, amount: ri(500, 3000) };
    for (let k = 0; k < ri(0, 8); k++) S.monthly.push({ id: 'm' + k, day: ri(1, 31), amount: ri(-90000, 60000), label: 'M' + k, on: rnd() < .9, every: [1, 1, 1, 3, 12][ri(0, 4)], mk: E.mkey(t) - ri(0, 11) });
    for (let k = 0; k < ri(0, 5); k++) S.extras.push({ id: 'x' + k, i: t + ri(1, 70), amount: ri(-50000, 30000), label: 'X' + k });
    S.settings.workdays = rnd() < .3; S.saving = rnd() < .2 ? ri(0, 20000) : 0;
    return S;
  };
  const rav = S => E.summary(S, Math.max(S.anchor, S.anchor + 0)).rav;

  /* 1. Le reste à vivre ne dépend ni des dépenses à débiter, ni des sommes à recevoir non reçues, ni du retard affiché, ni du budget de la semaine */
  for (let n = 0; n < 200; n++) {
    const S = randomState(), base = rav(S), X = E.copy(S);
    X.pend = [{ id: 'p', name: 'p', a: ri(100, 90000), i: S.anchor, done: null }];
    X.recv = [{ id: 'r', name: 'r', mode: 'sure', a: ri(100, 90000), due: 'month', dueI: S.anchor + 5, got: null }, { id: 'q', name: 'q', mode: 'range', lo: 100, hi: 900, due: 'none', dueI: null, got: null }];
    X.daily.carry = true;
    E.ops(X, X.anchor, X.anchor + 40).forEach(o => { X.over[o.id] = Object.assign({}, X.over[o.id], { late: X.anchor - 3 }); });
    if (rav(X) !== base) { eq('rav indépendant de pend/recv/late/budget (état ' + n + ')', rav(X), base); break; }
    if (n === 199) eq('rav indépendant de pend, recv, retard et budget (200 états)', true, true);
  }
  /* 2. Ce qui doit sortir est mis de côté tout de suite : une dépense prévue avant la paie baisse le reste à vivre d'autant ;
        ce qui doit rentrer ne compte qu'une fois arrivé : une somme à recevoir n'y entre jamais, même échue. */
  let bad = null;
  for (let n = 0; n < 200 && !bad; n++) {
    const S = randomState(), s = E.summary(S, S.anchor), X = E.copy(S), a = ri(100, 50000), i = S.anchor + 1 + Math.floor(rnd() * Math.max(1, s.pay.i - S.anchor - 1));
    if (i >= s.pay.i) continue;
    X.extras.push({ id: 'z', i, amount: -a, label: 'Z' });
    if (E.summary(X, X.anchor).rav !== s.rav - a) bad = ['dépense prévue retirée tout de suite', E.summary(X, X.anchor).rav, s.rav - a];
    const Y = E.copy(S); Y.recv = [{ id: 'r', mode: 'sure', a, due: 'month', dueI: S.anchor - 10, got: null }];
    if (E.summary(Y, Y.anchor).rav !== s.rav) bad = ['somme à recevoir jamais comptée', E.summary(Y, Y.anchor).rav, s.rav];
  }
  eq('prévisionnel : sortir tout de suite, rentrer une fois arrivé (200 états)', bad ? bad.join(' ') : 'ok', 'ok');
  /* voyage : son budget est réservé dès maintenant s'il commence avant la paie */
  { const S = E.copy(S0), s = E.summary(S, T), X = E.copy(S); X.trips = [{ id: 't', name: 'V', start: T + 5, end: T + 8, budget: 30000 }];
    eq('voyage avant la paie : budget réservé', E.summary(X, T).rav, s.rav - 30000);
    const Y = E.copy(S); Y.trips = [{ id: 't', name: 'V', start: s.pay.i + 3, end: s.pay.i + 6, budget: 30000 }];
    eq('voyage après la paie : budget mis de côté dans son propre cycle (décision de l\'auteur, attente/01 A)', E.summary(Y, T).rav, s.rav);
    eq('voyage : quotidien suspendu', E.dailyOf(X, T + 6), 0); eq('voyage : quotidien hors séjour', E.dailyOf(X, T + 9), S.daily.amount);
    eq('voyage : jours de voyage hors par jour', E.summary(X, T).tripD, 4); }
  /* 3. Reste à vivre = solde estimé + opérations jusqu'à la veille de la paie − mise de côté (état aléatoire) */
  bad = null;
  for (let n = 0; n < 200 && !bad; n++) { const S = randomState(), s = E.summary(S, S.anchor), o = E.ops(S, S.anchor, s.pay.i - 1).reduce((t, x) => t + x.amount, 0);
    if (s.rav !== E.total(S) + o - (S.saving || 0)) bad = [s.rav, E.total(S) + o - (S.saving || 0)]; }
  eq('reste à vivre = soldes + opérations jusqu\'à la veille de paie − mise de côté (200 états)', bad ? bad.join(' ') : 'ok', 'ok');
  /* 4. Opération reportée : comptée au lendemain ; son retard ne s'affiche qu'après un décochage */
  { const d = E.toDay('2026-12-08'), due = E.due(S0, d).filter(x => x.i <= d), id = due[0].id, U = E.update(S0, d, { b1: 100000 }, [id], [], null);
    const o = E.ops(U, d, d + 1).find(x => x.id === id);
    eq('reportée : comptée le lendemain', o && o.i, d + 1); eq('reportée : retard affiché', o && o.late, due[0].i);
    const V = E.update(S0, d, { b1: 100000 }, [], [], null); eq('non décochée : aucun retard', E.ops(V, d, d + 60).filter(x => x.late != null).length, 0); }
  /* 5. Paie : la paie réelle saisie est retenue ; au-delà, paie supposée au jour habituel après la dernière saisie */
  { const S = E.copy(S0), P = E.paydays(S, T + 120);
    eq('paie connue retenue', P.some(p => p.i === E.toDay('2026-12-22') && !p.assumed), true);
    eq('paies supposées après la dernière connue', P.filter(p => p.assumed).every(p => p.i > E.toDay('2027-01-27')), true);
    /* fin de mois : jour 31 → dernier jour du mois, 29 février */
    const F = E.copy(S); F.pay = { day: 31, salary: 1000, list: [] }; F.anchor = E.toDay('2028-01-15');
    eq('paie le 31 : 29 février 2028', E.paydays(F, E.toDay('2028-03-31')).map(p => E.iso(p.i)).includes('2028-02-29'), true);
    eq('paie le 31 : 30 avril', E.paydays(F, E.toDay('2028-05-31')).map(p => E.iso(p.i)).includes('2028-04-30'), true);
    /* jours ouvrés : une paie un dimanche est avancée au vendredi */
    const W = E.copy(F); W.settings.workdays = true; W.pay.day = 7; W.anchor = E.toDay('2027-02-01');
    eq('paie un dimanche avancée au vendredi', E.paydays(W, E.toDay('2027-03-31')).map(p => E.iso(p.i)).includes('2027-03-05'), true); }
  /* 6. Solde négatif : le passage sous zéro est signalé */
  { const S = E.copy(S0); S.banks[0].balance = -50000; const s = E.summary(S, T); eq('solde négatif : passage sous zéro', s.neg !== null && s.neg <= T + 1, true); }
  /* 7. Deux saisies le même jour : la seconde repart du jour même, sans compter deux fois le quotidien */
  { const d = E.toDay('2026-11-28'), U1 = E.update(S0, d, { b1: 150000 }, [], [], null, 1), U2 = E.update(U1, d, { b1: 149000 }, [], [], null, 2);
    eq('deux saisies le même jour : estimation = solde saisi', U2.log[1].est, U1.log[0].after); eq('deux saisies : ancre inchangée', U2.anchor, d); }
  /* 8. Première utilisation (aucune saisie) : un état vide se calcule sans erreur */
  { const B = E.blank(T); B.banks = [{ id: 'b', name: 'B', balance: 0 }]; B.pay.salary = 100000; let ok = true; try { E.summary(B, T); E.plan(B, T, String, String); } catch (e) { ok = String(e); }
    eq('première utilisation : calcul sans erreur', ok, true); }
  /* 9. Plan des notifications : 60 jours, montants masqués nulle part dans le moteur (le masquage est fait par l'interface) */
  eq('plan : 60 jours', E.plan(E.copy(S0), T, String, String).length, 60);
  /* 10. Sécurité Android (lecture du code Java) : la clé ne revient jamais au WebView, toute action passe par la liste blanche */
  { const J = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'io', 'github', 'minivoltrush', 'solde', 'MainActivity.java'), 'utf8');
    const ifaces = J.split('@JavascriptInterface').slice(1).map(x => x.slice(0, x.indexOf('{')));
    /* deux écrans qui donnent le même nom à une action ou à une fonction : le second écrase le premier sans un mot (4.3.25, bkPick) */
    const vus = {}, bis = [], ui = path.join(__dirname, '../src/ui');
    for (const d of fs.readdirSync(ui)) for (const f of fs.readdirSync(path.join(ui, d))) {
      const src = fs.readFileSync(path.join(ui, d, f), 'utf8'), pose = k => { if (vus[k]) bis.push(k + ' (' + vus[k] + ', ' + f + ')'); vus[k] = f; };
      for (const m of src.matchAll(/^Object\.assign\((A|CHG), \{\n([\s\S]*?)^\}\);/gm)) for (const k of m[2].matchAll(/^  (?:async )?'?([\w-]+)'?(?=:|\()/gm)) pose(m[1] + '.' + k[1]);
      for (const m of src.matchAll(/^(?:async )?function (\w+)/gm)) pose(m[1]);
    }
    eq('interface : pas deux actions ni deux fonctions du même nom', bis.join(', '), '');
    eq('clé : aucune méthode du pont ne renvoie la clé', ifaces.filter(x => /String\s+\w+\(/.test(x)).map(x => x.match(/String\s+(\w+)\(/)[1]).sort().join(','), 'aiKeyHint,aiSetKey,alertsHit,bkState,bkTake,canal,ebHint,ebSet,mirrorForget,mirrorPair,mirrorSet,mirrorState,mirrorTake,netState,replyPull,saveFile,sharePull,signer'); // alertsHit : les alertes de cours qui ont sonné ; signer : l'empreinte publique du certificat de signature ; replyPull : soldes tapés dans la notification ; canal : « pre » ou rien (ReplyReceiver), jamais la clé ; mirror* : l'état du miroir (Miroir.etat) ; mirrorTake : les données envoyées par le PC (Miroir.prendre), jamais la clé ; sharePull : l'image partagée à Solde, rien d'autre
    { const M = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'io', 'github', 'minivoltrush', 'solde', 'Miroir.java'), 'utf8'), et = M.slice(M.indexOf('synchronized String etat('), M.indexOf('/* ---------- serveur'));
      eq('clé : l\'état du miroir ne dit que s\'il y a une clé, jamais laquelle', /cle != null/.test(et) && !/hex\(cle|cle\)|cle\s*\+|\+\s*cle\b/.test(et), true); }
    /* capture partagée : seulement une adresse content://, jamais un chemin de fichier ; l'alias coupé d'office */
    eq('capture : adresse content:// seulement, option active', /!"content"\.equals\(u\.getScheme\(\)\) \|\| getPackageManager\(\)\.getComponentEnabledSetting\(shareAlias\(\)\) != PackageManager\.COMPONENT_ENABLED_STATE_ENABLED\) return;/.test(J), true);
    eq('capture : alias coupé d\'office', /<activity-alias android:name="\.Partage"[^>]*android:enabled="false"/.test(fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8')), true);
    eq('clé : aiKeyHint et aiSetKey ne rendent que les 4 derniers caractères', /return hint\(aiKey\(\)\)/.test(J) && /return hint\(k\)/.test(J) && /"…" \+ k\.substring\(Math\.max\(0, k\.length\(\) - 4\)\)/.test(J), true);
    eq('clé : ebHint et ebSet ne rendent que la fin de l\'identifiant Enable Banking, jamais la clé', /return c == null \? "" : hint\(c\[0\]\)/.test(J) && /return hint\(a\)/.test(J) && (J.match(/ebCreds\(\)/g) || []).length === 3, true);
    { const B = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'io', 'github', 'minivoltrush', 'solde', 'EnableBanking.java'), 'utf8');
      eq('synchro : un seul hôte, Enable Banking, et aucun chemin de paiement', /static final String API = "https:\/\/api\.enablebanking\.com";/.test(B) && !/payment/i.test(B.slice(B.indexOf('PATHS'), B.indexOf('static boolean allowed'))), true); }
    eq('actions : liste blanche avant evaluateJavascript', /if \(!a\.matches\("update\|achat\|depense\|recap\|week\|bilan\|invest\|savings\|patri\|wrap\|line:\[A-Za-z0-9\.=\^_-\]\{1,30\}"\)\) return;/.test(J), true);
    const ev = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'socle', 'evenements.js'), 'utf8'), acts = [...new Set((ev.match(/a === '([a-z]+)'/g) || []).map(x => x.slice(7, -1)))].sort();
    eq('actions : soldeAction ne traite que des actions de la liste blanche', acts.every(a => ['update', 'achat', 'depense', 'recap', 'week', 'bilan', 'invest', 'savings', 'patri', 'wrap'].includes(a)), true); }
  if (known.n) console.log(known.n + ' invariant(s) connu(s) en échec, à traiter à l\'étape 7 (notes.md)');
};
