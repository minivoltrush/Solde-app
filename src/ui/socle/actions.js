/* Socle · actions de l'interface (A) : déclenchées par data-a (clic) ; elles modifient S puis demandent le rendu.
   Dépend de : tous les domaines.
   Règle : une action qui renvoie true gère son rendu elle-même ; sinon le gestionnaire de clic appelle render(). */
const A = {
  /* une page de Budget ou de Réglages, d'où qu'on l'ouvre */
  sub: v => { ui.tab = 'settings'; ui.view = null; ui.sheet = null; ui.sub = v; ui.hp = ui.hq = ui.fq = ''; ui.resetArm = false; ui.dvArm = false; ui.ri = null; if (v === 'hist') ui.hview = ''; if (v === 'help') helpSeen(); window.scrollTo(0, 0); },
  view: v => { ui.view = v || null; if (v) ui.tab = 'home'; window.scrollTo(0, 0); },
  tab: v => { ui.view = null; ui.drT = ui.rlT = false; ui.bd = null; ui.pan = 0; ui.upAll = false; if (v === 'settings') ui.sub = ''; ui.tab = v; ui.flash = ''; ui.resetArm = false; window.scrollTo(0, 0); if (v === 'invest') refresh(false); },
  hide: () => { S.settings.hidden = !S.settings.hidden; save(); },
  undo: () => { if (prev) { S = prev; prev = null; save(); ui.flash = 'Annulé'; } },
  noflash: () => { ui.flash = ''; },
  close: () => { ui.sheet = null; },
  formSet: (v, el) => { if (ui.sheet === 'saving' && el.dataset.k === 'type' && v === 'parts' && ui.form.k === undefined) { openParts(null); return; } if (ui.sheet === 'saving' && el.dataset.k === 'type' && v === 'av' && ui.form.k === undefined) { openAv(null); return; } ui.form[el.dataset.k] = v; ui.form.error = ''; guidePick(el.dataset.k); },
  openPicker: v => { ui.picker = { key: v, q: '' }; },
  closePicker: () => { ui.picker = null; },
  pickBank: v => { ui.form[ui.picker.key] = v; ui.picker = null; },
  flip: v => { const el = document.getElementById(v); el.value = el.value.startsWith('-') ? el.value.slice(1) : '-' + el.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); return true; }
};
/* cas du gestionnaire « change » (data-ch), remplis par chaque écran ; voir socle/evenements.js */
const CHG = {};
