/* Réglages · PC : le lien avec Solde sur ordinateur (Miroir.java). Menu à part, visible d'office (4.2.14) : on appaire un PC une fois,
   le petit serveur du téléphone ne s'ouvre qu'à partir de là (avant, rien n'écoute) ; ensuite le PC garde le lien ouvert tant que
   Solde est ouverte ici, et la page dit où il en est : Relié, Hors de portée, À réappairer, En pause.
   En retour, le PC peut envoyer ses données (Envoyer au téléphone) : mirIn les propose dans la feuille d'import (reglages/donnees.js).
   Dépend de : BR.mirrorState, mirrorSet, mirrorPut, mirrorPair, mirrorForget, mirrorTake (MainActivity, Miroir.java), mirLive et keep() (socle/etat.js).
   Règle : réglage propre au téléphone, gardé côté Android, jamais dans S ; ce qui vient du PC ne remplace rien sans un toucher. */
const mirAvail = () => !!(BR && BR.mirrorState) && !demo; /* mode test : le Miroir reste celui des vraies données */
function mirState() { try { return JSON.parse(BR.mirrorState()); } catch (e) { return { on: false }; } }
/* au démarrage : le serveur peut tourner avant que l'app lui ait donné ses données */
function mirInit() { if (!mirAvail()) return; const s = mirState(); mirLive = !!s.on; if (mirLive && S) try { BR.mirrorPut(JSON.stringify(S)); } catch (e) {} if (s.in) mirIn(true); }
/* un PC vient d'être appairé (MainActivity, window.soldeMirrorPaired) : le lien s'ouvre, l'app lui donne ses données */
window.soldeMirrorPaired = () => { if (!mirAvail()) return; mirInit(); ui.flash = 'PC appairé'; render(); };
/* ce que ce téléphone a et que les données du PC n'ont pas : ses saisies et ses virements, effacés si on remplace */
function mirLost(a, b) {
  if (!a) return { log: [], mv: [] };
  const k = e => e.i + ':' + (e.at || 0), hl = new Set((b.log || []).map(k)), hm = new Set((b.moves || []).map(m => m.id));
  return { log: (a.log || []).filter(e => !hl.has(k(e))), mv: (a.moves || []).filter(m => !hm.has(m.id)) };
}
/* données envoyées par le PC (Préférences › Téléphone › Envoyer au téléphone) : proposées, jamais appliquées d'office.
   Appelée par MainActivity (window.soldeMirrorIn) dès la réception, ou au démarrage si un envoi attend. */
function mirIn(quiet) {
  if (!mirAvail() || !BR.mirrorTake) return;
  let o = null; try { o = JSON.parse(BR.mirrorTake() || 'null'); } catch (e) {}
  if (!o) return;
  const n = o.s && impParse(o.s, false);
  if (!n) { ui.flash = 'Données du PC non reconnues'; if (!quiet) render(); return; }
  /* le PC coupe l'historique : les mises à jour plus anciennes que les siennes restent (E.keepOlder) */
  E.keepOlder(S, n);
  Object.assign(ui, { importing: n, impPC: { at: o.at || Date.now(), lost: mirLost(S, n) }, sheet: 'import', error: '' });
  if (!quiet) render();
}
window.soldeMirrorIn = () => mirIn(false);
const mirClock = ms => { const d = new Date(ms); return d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0'); };
const mirWhen = ms => { const d = new Date(ms).toDateString(), t = Date.now(); return d === new Date(t).toDateString() ? 'à ' + mirClock(ms) : d === new Date(t - 864e5).toDateString() ? 'hier à ' + mirClock(ms) : 'le ' + new Date(ms).toLocaleDateString('fr-FR'); };
const mirLeft = s => Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s';

/* l'état du lien. Le PC appairé garde une relève ouverte (wait) et la renouvelle au moins toutes les 25 s : vu depuis moins de 30 s, il est relié.
   off : aucun PC ; pair : appairage en cours ; pause : lien coupé ici ; ok : relié ; redo : un PC à l'ancien appairage frappe ; far : hors de portée */
const MIR_FRESH = 30000;
function mirStatus(s) {
  if (s.code) return 'pair';
  if (!s.paired) return 'off';
  if (!s.on) return 'pause';
  if (s.wait || Date.now() - (s.seen || 0) < MIR_FRESH) return 'ok';
  return s.no && s.no > (s.seen || 0) ? 'redo' : 'far';
}
const MIR_W = { off: 'Aucun PC appairé', pair: 'Appairage en cours', pause: 'En pause', ok: 'Relié', redo: 'À réappairer', far: 'Hors de portée' };
/* sous-titre de la ligne de Réglages */
function mirRowSub() {
  const s = mirState(), st = mirStatus(s);
  if (st === 'off') return 'Solde sur ordinateur : appairez un PC';
  if (st === 'far') return 'Hors de portée · ' + (s.seen ? 'dernier contact ' + mirWhen(s.seen) : 'pas encore connecté');
  return MIR_W[st];
}
/* le dessin : ce téléphone ⟷ le PC ; trait plein vert relié (deux points qui passent), pointillés sinon, rouge à réappairer */
function mirPic(st) {
  const col = { ok: '#0F7A36', redo: '#C8261B', pair: '#2236D9' }[st] || '#8A8D96', dash = st === 'ok' ? '' : ' stroke-dasharray="5 6"';
  const mid = st === 'ok' ? '<circle class="mir-flow" cx="84" cy="48" r="3.5" fill="#0F7A36"/><circle class="mir-flow d2" cx="84" cy="48" r="3.5" fill="#0F7A36"/>'
    : st === 'redo' ? '<path d="M147 41l14 14M161 41l-14 14" stroke="#C8261B" stroke-width="2.5" stroke-linecap="round"/>' : '';
  return `<svg class="mir-pic" viewBox="0 0 320 104" role="img" aria-label="Ce téléphone et le PC : ${MIR_W[st].toLowerCase()}">
<rect x="30" y="12" width="42" height="72" rx="8" fill="#fff" stroke="#101114" stroke-width="2"/><path d="M45 76h12" stroke="#101114" stroke-width="2" stroke-linecap="round"/>
<line x1="80" y1="48" x2="226" y2="48" stroke="${col}" stroke-width="2.5" stroke-linecap="round"${dash}/>${mid}
<rect x="238" y="20" width="62" height="44" rx="4" fill="#fff" stroke="#101114" stroke-width="2"/><path d="M228 70h82l-6 8h-70z" fill="#fff" stroke="#101114" stroke-width="2" stroke-linejoin="round"/>
<text x="51" y="100" text-anchor="middle">Ce téléphone</text><text x="269" y="100" text-anchor="middle">PC</text></svg>`;
}
/* sous-page Réglages › PC */
function pagePC() {
  if (demo) return '<div class="mut">Le mode test ne touche pas au lien avec le PC : il reste celui de vos vraies données, et le PC ne voit rien des données fictives. Quittez le mode test pour appairer un PC ou voir l\'état du lien.</div><button class="btn" data-a="demoQuit" style="align-self:flex-start">Quitter le mode test</button>';
  if (!mirAvail()) return '<div class="mut">Dans l\'app Android : la version PC de Solde se relie au téléphone par son partage de connexion.</div>';
  const s = mirState(), st = mirStatus(s);
  mirWatch(s);
  const say = {
    off: 'Pour Solde sur ordinateur : le PC connecté au partage de connexion du téléphone, en Wi-Fi ou par câble USB, affiche vos données en direct et peut vous envoyer les siennes. Rien n\'écoute sur le réseau avant l\'appairage.',
    pair: 'Sur le PC : Préférences › Téléphone (ou « Téléphone » en haut de la fenêtre), puis tapez ce code.',
    pause: 'Le téléphone ne répond plus au PC. L\'appairage est gardé : rallumez le lien quand vous voulez.',
    ok: 'Chaque modification part aussitôt vers le PC, chiffrée.' + (s.last ? ' Dernier envoi ' + mirWhen(s.last) + '.' : ''),
    redo: 'Un PC essaie de se connecter avec un ancien appairage. Appairez-le de nouveau.',
    far: (s.seen ? 'Dernier contact ' + mirWhen(s.seen) + '.' : 'Le PC ne s\'est pas encore connecté.') + ' Il doit être relié au partage de connexion du téléphone, Solde ouverte des deux côtés ; il réessaie de lui-même.'
  }[st];
  const code = st === 'pair' ? `<div class="mir-code num" aria-label="Code d'appairage">${s.code.slice(0, 3)} ${s.code.slice(3)}</div><div class="mut">Encore <span id="mir-left">${mirLeft(s.left)}</span>.</div>` : '';
  const btn = st === 'pair' ? '<button class="btn" data-a="mirPair" data-v="0">Annuler</button>'
    : !s.paired ? '<button class="btn pri" data-a="mirPair" data-v="1">Appairer un PC</button>'
    : `<button class="btn${st === 'redo' ? ' pri' : ''}" data-a="mirPair" data-v="1">Appairer un autre PC</button><button class="btn" data-a="mirForget">Oublier ce PC</button>`;
  return `<section class="mir-card">${mirPic(st)}<div class="mir-st st-${st}"><span class="mir-dot" aria-hidden="true"></span>${MIR_W[st]}</div><div class="mut">${say}</div>${code}<div class="mir-btns">${btn}</div></section>
${s.in ? '<button class="row" data-a="mirTake"><span class="grow" style="font-weight:650">Données reçues du PC<span class="sub" style="font-weight:400">À regarder avant de remplacer les vôtres.</span></span><span class="mut">›</span></button>' : ''}
${s.paired && st !== 'pair' ? setSw('Lien actif', 'mirror', s.on, 'Coupé, le téléphone ne répond plus au PC ; l\'appairage est gardé.') : ''}
<div class="mut">Le téléphone ne répond que quand Solde est ouverte et déverrouillée. Données chiffrées, réseau local seulement. Le PC peut aussi vous envoyer ses données\u00a0: elles ne remplacent les vôtres que si vous acceptez.</div>`;
}
/* la page ouverte : l'état relu chaque seconde, redessiné quand il change ; le décompte de l'appairage à jour.
   Quitter la page arrête un appairage en cours. */
let mirTick = null, mirKey = '';
const mirSig = s => mirStatus(s) + '|' + !!s.paired + '|' + !!s.in;
function mirWatch(s0) {
  mirKey = mirSig(s0);
  if (mirTick) return;
  mirTick = setInterval(() => {
    const s = mirState(), here = ui.tab === 'settings' && ui.sub === 'pc';
    if (!here) { clearInterval(mirTick); mirTick = null; if (s.code) try { BR.mirrorPair(false); } catch (e) {} return; }
    const k = mirSig(s);
    if (k !== mirKey) { if (mirKey.startsWith('pair|false') && k.startsWith('off|')) ui.flash = 'Code expiré, recommencez'; return render(); }
    const el = document.getElementById('mir-left'); if (el) el.textContent = mirLeft(s.left);
  }, 1000);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  mirPair: v => { if (mirAvail()) try { BR.mirrorPair(v === '1'); } catch (e) {} },
  mirForget: () => { if (!mirAvail()) return; try { BR.mirrorForget(); } catch (e) {} mirLive = false; ui.flash = 'PC oublié'; },
  mirTake: () => { mirIn(true); }
});
/* changements de cet écran (data-ch) : le lien en pause ou repris */
Object.assign(CHG, {
  mirror: el => {
    if (!mirAvail()) return false;
    let s = { on: false }; try { s = JSON.parse(BR.mirrorSet(el.checked)); } catch (e) {}
    mirLive = !!s.on; if (mirLive && S) try { BR.mirrorPut(JSON.stringify(S)); } catch (e) {}
    ui.flash = mirLive ? 'Lien avec le PC repris' : 'Lien avec le PC en pause'; return render();
  }
});
