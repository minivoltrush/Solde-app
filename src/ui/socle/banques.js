/* Socle · banques : liste fournie (banks.json) et ajoutées, logos téléchargés par le téléphone, pastille, sélecteur.
   Dépend de : window.BANKS, BR.logo. */




const BANKS = window.BANKS || [];
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
function bankFind(name) { const k = norm(name); if (!k) return null; return BANKS.find(b => norm(b.name) === k || (b.aliases || []).some(a => norm(a) === k)) || BANKS.find(b => k.startsWith(norm(b.name)) || (b.aliases || []).some(a => k.startsWith(norm(a)))) || (k.length >= 4 ? BANKS.find(b => norm(b.name).startsWith(k)) : null) || null; }
/* Logos (BETA) : téléchargés par le téléphone, gardés en cache ; désactivés, aucune pastille */
/* Les échecs ne sont pas gardés d'un lancement à l'autre : on réessaie à chaque ouverture de l'app */
const LOGOS = (() => { try { const o = JSON.parse(localStorage.getItem('solde.logos') || '{}'); Object.keys(o).forEach(k => { if (!o[k].d) delete o[k]; }); return o; } catch (e) { return {}; } })(), logoAsk = {};
window.soldeLogoDone = (domain, data) => { LOGOS[domain] = { d: data, t: Date.now() }; try { localStorage.setItem('solde.logos', JSON.stringify(LOGOS)); } catch (e) {} render(); };
function logoOf(b) {
  const c = LOGOS[b.domain];
  if (c && (c.d || Date.now() - c.t < 3 * 864e5)) return c.d || null;
  if (!netOk('logos')) return null;
  if (!logoAsk[b.domain]) { logoAsk[b.domain] = 1; if (BR && BR.logo) BR.logo(b.domain); else { const im = new Image(); im.onload = () => window.soldeLogoDone(b.domain, im.naturalWidth >= 32 ? im.src : ''); im.onerror = () => window.soldeLogoDone(b.domain, ''); im.src = 'https://www.google.com/s2/favicons?domain=' + b.domain + '&sz=128'; } }
  return null;
}
function bankBadge(name, size) {
  if (!S || !S.settings.logos) return '';
  const z = size || 28, b = bankFind(name);
  if (b) { const d = logoOf(b); if (d) return `<img src="${d}" alt="" aria-hidden="true" style="flex:none;width:${z}px;height:${z}px;border-radius:${Math.round(z * .26)}px;object-fit:contain;background:#fff;box-shadow:0 0 0 1px #E3E4E8">`; }
  const col = b ? b.color : '#575A63', txt = b ? b.short : (String(name || '?').trim()[0] || '?').toUpperCase();
  return `<span aria-hidden="true" style="flex:none;width:${z}px;height:${z}px;border-radius:${Math.round(z * .26)}px;background:${col};color:#fff;display:grid;place-items:center;font:800 ${txt.length > 2 ? Math.round(z * .3) : Math.round(z * .38)}px Archivo,sans-serif">${esc(txt)}</span>`;
}
function bankField(label, key) {
  const v = ui.form[key] || '';
  return `<button class="row" data-a="openPicker" data-v="${key}" style="gap:10px;min-height:52px"><span class="grow mut" style="font-size:14px;min-width:0">${label}</span>${v ? bankBadge(v, 26) + `<strong style="font-size:15px;min-width:0;max-width:55%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v)}</strong>` : '<span class="mut">Choisir</span>'}<span class="mut" aria-hidden="true">›</span></button>`;
}
function pickerHTML() {
  const P = ui.picker; if (!P) return '';
  const logos = S.settings.logos, cats = [...new Set(BANKS.map(b => b.cat))].map(c => [c, BANKS.filter(b => b.cat === c).map(b => b.name)]).concat((S.settings.myBanks || []).length ? [['Vos banques', S.settings.myBanks]] : []);
  const cell = n => `<button data-a="pickBank" data-v="${esc(n)}" data-pk="${esc(n)}" style="border:1.5px solid ${norm(ui.form[P.key]) === norm(n) ? '#101114' : '#E3E4E8'};background:#fff;border-radius:14px;min-height:${logos ? 84 : 48}px;display:flex;flex-direction:${logos ? 'column' : 'row'};align-items:center;justify-content:${logos ? 'center' : 'flex-start'};gap:6px;padding:8px 10px;font:600 13px Archivo,sans-serif;color:#101114;text-align:${logos ? 'center' : 'left'}">${logos ? `<div style="display:flex;justify-content:center;width:100%">${bankBadge(n, 40)}</div>` : ''}<span style="line-height:1.15;${logos ? 'width:100%;text-align:center' : ''}">${esc(n)}</span></button>`;
  return `<div role="dialog" aria-modal="true" aria-label="Choisir la banque" style="position:fixed;inset:0;z-index:70;background:#FDFDFC;display:flex;flex-direction:column;padding:calc(14px + var(--top,0px)) 18px calc(14px + var(--bot,0px) + var(--kb,0px))">
<div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:20px">Banque</strong><button class="link" data-a="closePicker">Fermer</button></div>
<input id="pk-q" class="in" enterkeyhint="search" style="margin-top:12px;border:1.5px solid #101114;border-radius:14px;padding:12px 14px;font-size:16px;text-align:left" placeholder="Rechercher ou taper un nom" value="${esc(P.q)}" data-in="pickq" autocomplete="off">
<button id="pk-use" class="row" data-a="pickBank" data-v="" style="gap:10px;margin-top:6px;display:none"><span id="pk-use-l" class="grow">Utiliser</span><span class="sub">ajoutée à vos banques</span></button>
<div style="flex:1;overflow-y:auto;margin-top:6px">${cats.map(([c, ns]) => `<div data-pkcat class="mut" style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin:14px 0 6px">${esc(c)}</div><div style="display:grid;grid-template-columns:repeat(${logos ? 3 : 2},minmax(0,1fr));gap:8px">${ns.map(cell).join('')}</div>`).join('')}</div></div>`;
}
function rememberBank(n, name) { const t = String(name || '').trim(); if (!t || bankFind(t)) return; n.settings.myBanks = (n.settings.myBanks || []).filter(x => norm(x) !== norm(t)).concat(t); }
function pickFilter() {
  const P = ui.picker; if (!P) return; const q = norm(P.q);
  document.querySelectorAll('[data-pk]').forEach(b => { const n = b.getAttribute('data-pk'), bk = bankFind(n), ok = !q || norm(n).includes(q) || (bk && (bk.aliases || []).some(a => norm(a).includes(q))); b.style.display = ok ? '' : 'none'; });
  document.querySelectorAll('[data-pkcat]').forEach(c => { c.style.display = q ? 'none' : ''; });
  const u = document.getElementById('pk-use'), t = P.q.trim(), exact = [...document.querySelectorAll('[data-pk]')].some(b => norm(b.getAttribute('data-pk')) === q);
  if (u) { u.style.display = t && !exact ? '' : 'none'; u.setAttribute('data-v', t); const l = document.getElementById('pk-use-l'); if (l) l.textContent = 'Utiliser « ' + t + ' »'; }
}
/* Carte prépayée (dite porte-monnaie dans le code) : un compte de paiement rechargé depuis une banque (carte de cantine, titres-resto…), compté comme un compte courant.
   Une recharge est un virement entre vos comptes, jamais une dépense ; la consommation compte quand son solde baisse. S.banks[].kind = 'wallet'.
   Son nom à l'écran tient dans WALLET (avec ses accords) : le changer ici le change partout. */
const WALLET = { l: 'Carte prépayée', un: 'une carte prépayée', nouveau: 'Nouvelle carte prépayée', ok: 'Carte prépayée enregistrée', ex: 'Agape, carte resto…' }, isWallet = b => !!b && b.kind === 'wallet';
/* icône d'une carte prépayée : une carte et sa bande, dessinée au trait (pas un logo de marque) */
const cardIco = z => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><path d="M7 15h3"/></svg>`;
