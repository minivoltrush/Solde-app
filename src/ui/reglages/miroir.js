/* Réglages · Miroir vers le PC (développement) : tant que l'app est ouverte, la version PC connectée au partage de connexion
   du téléphone (Wi-Fi ou câble USB) reçoit les données. Option dans Fonctions optionnelles, appairage dans Sauvegarde et export.
   En retour, le PC peut envoyer ses données (Envoyer au téléphone) : mirIn les propose dans la feuille d'import (reglages/donnees.js).
   Dépend de : BR.mirrorState, mirrorSet, mirrorPut, mirrorPair, mirrorForget, mirrorTake (MainActivity, Miroir.java), mirLive et keep() (socle/etat.js).
   Règle : réglage propre au téléphone, gardé côté Android, jamais dans S ; ce qui vient du PC ne remplace rien sans un toucher. */
const mirAvail = () => !!(BR && BR.mirrorState) && !demo; /* mode test : le Miroir reste celui des vraies données */
function mirState() { try { return JSON.parse(BR.mirrorState()); } catch (e) { return { on: false }; } }
/* au démarrage : le serveur peut tourner avant que l'app lui ait donné ses données */
function mirInit() { if (!mirAvail()) return; const s = mirState(); mirLive = !!s.on; if (mirLive && S) try { BR.mirrorPut(JSON.stringify(S)); } catch (e) {} if (s.in) mirIn(true); }
/* ce que ce téléphone a et que les données du PC n'ont pas : ses saisies et ses virements, effacés si on remplace */
function mirLost(a, b) {
  if (!a) return { log: [], mv: [] };
  const k = e => e.i + ':' + (e.at || 0), hl = new Set((b.log || []).map(k)), hm = new Set((b.moves || []).map(m => m.id));
  return { log: (a.log || []).filter(e => !hl.has(k(e))), mv: (a.moves || []).filter(m => !hm.has(m.id)) };
}
/* données envoyées par le PC (Préférences › Miroir du téléphone › Envoyer au téléphone) : proposées, jamais appliquées d'office.
   Appelée par MainActivity (window.soldeMirrorIn) dès la réception, ou au démarrage si un envoi attend. */
function mirIn(quiet) {
  if (!mirAvail() || !BR.mirrorTake) return;
  let o = null; try { o = JSON.parse(BR.mirrorTake() || 'null'); } catch (e) {}
  if (!o) return;
  const n = o.s && impParse(o.s, false);
  if (!n) { ui.flash = 'Données du PC non reconnues'; if (!quiet) render(); return; }
  Object.assign(ui, { importing: n, impPC: { at: o.at || Date.now(), lost: mirLost(S, n) }, sheet: 'import', error: '' });
  if (!quiet) render();
}
window.soldeMirrorIn = () => mirIn(false);
const mirClock = ms => { const d = new Date(ms); return d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0'); };
const mirLeft = s => Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s';
/* ligne de Réglages › Fonctions optionnelles */
function mirOption(opt) { return mirAvail() ? `<section><h2>Développement</h2>${opt('mirror', 'Miroir vers le PC · dev', 'Pour la version PC de Solde : tant que l\'app est ouverte, le PC connecté au partage de connexion du téléphone (Wi-Fi ou câble USB) reçoit vos données, chiffrées, et peut vous envoyer les siennes. Appairage dans Réglages › Sauvegarde et export.', mirState().on)}</section>` : ''; }
/* section de Réglages › Sauvegarde et export, l'option active */
function mirSection() {
  if (!mirAvail()) return '';
  const s = mirState(); if (!s.on) return '';
  const today = s.last && new Date(s.last).toDateString() === new Date().toDateString();
  const where = s.last ? `Dernier envoi ${today ? 'à ' + mirClock(s.last) : 'le ' + new Date(s.last).toLocaleDateString('fr-FR')}, vers ${esc(s.pc)}.` : s.paired ? 'PC appairé, rien envoyé pour l\'instant.' : 'Aucun PC appairé.';
  if (s.code) mirWatch(s.n);
  const act = s.code
    ? `<div class="mir-code num" aria-label="Code d'appairage">${s.code.slice(0, 3)} ${s.code.slice(3)}</div><div class="mut">Sur le PC : Préférences › Miroir du téléphone, puis tapez ce code. Encore <span id="mir-left">${mirLeft(s.left)}</span>.</div><button class="btn" data-a="mirPair" data-v="0" style="align-self:flex-start">Annuler</button>`
    : `<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" data-a="mirPair" data-v="1">${s.paired ? 'Appairer un autre PC' : 'Appairer un PC'}</button>${s.paired ? '<button class="btn" data-a="mirForget">Oublier ce PC</button>' : ''}</div>`;
  return `<section style="display:flex;flex-direction:column;gap:10px;margin-top:6px"><h2>Miroir vers le PC</h2><div>${where}</div>${act}<div class="mut">Le PC se connecte au partage de connexion du téléphone, en Wi-Fi ou par câble USB. Le téléphone ne répond que quand Solde est ouverte ; chaque modification part aussitôt, chiffrée. Le PC peut aussi envoyer ses données : elles ne remplacent les vôtres que si vous acceptez.</div></section>`;
}
/* appairage en cours : décompte chaque seconde, puis réussite ou fin du délai ; quitter la page arrête l'appairage */
let mirTick = null;
function mirWatch(n0) {
  if (mirTick) return;
  mirTick = setInterval(() => {
    const s = mirState(), here = ui.tab === 'settings' && ui.sub === 'data';
    if (s.code && here) { const el = document.getElementById('mir-left'); if (el) el.textContent = mirLeft(s.left); return; }
    clearInterval(mirTick); mirTick = null;
    if (s.code) { try { BR.mirrorPair(false); } catch (e) {} return; }
    ui.flash = s.n > n0 ? 'PC appairé' : 'Code expiré, recommencez'; render();
  }, 1000);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  mirPair: v => { if (v !== '1') { clearInterval(mirTick); mirTick = null; } try { BR.mirrorPair(v === '1'); } catch (e) {} },
  mirForget: () => { try { BR.mirrorForget(); } catch (e) {} ui.flash = 'PC oublié'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  mirror: el => {
    let s = { on: false }; try { s = JSON.parse(BR.mirrorSet(el.checked)); } catch (e) {}
    mirLive = !!s.on; if (mirLive && S) try { BR.mirrorPut(JSON.stringify(S)); } catch (e) {}
    ui.flash = mirLive ? 'Miroir vers le PC activé' : 'Miroir vers le PC coupé'; return render();
  }
});
