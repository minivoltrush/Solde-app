/* Socle · formats : aujourd'hui (T), montants (centimes → texte), dates courtes, saisie des montants, noms des mois.
   Dépend de : E (jours), S.settings.hidden (montants masqués).
   Règle : montants en centimes partout ; T() est le jour local de l'appareil, en jours depuis 1970. */
function T() { const d = new Date(); return E.toDay(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
/* opération attendue un jour passé, pas encore passée : jours de retard (le calcul la compte au plus tôt demain) */
const lateTxt = (e, t) => { const n = Math.max(0, t - e.late); return n ? n + ' j de retard' : 'attendue aujourd\'hui'; };
function fmt(c) { const n = (Math.abs(c) / 100).toFixed(2).split('.'); return (c < 0 ? '−' : '') + n[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + n[1] + ' €'; }
const money = c => S.settings.hidden ? '•••• €' : fmt(c);
const signed = c => (c > 0 ? '+' : '') + money(c);
/* un gain de Bourse (en euros, pas en centimes), avec son signe ; masqué avec les autres montants */
const gnE = v => (v < 0 ? '−' : '+') + (S.settings.hidden ? '••\u00a0€' : fmt(Math.abs(Math.round(v * 100))));
const tone = c => c > 0 ? 'up' : c < 0 ? 'down' : '';
const plain = c => (c / 100).toFixed(2).replace('.', ',');
function dm(i) { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS[p.m]; }
/* un jour dans une phrase : « demain », « hier », « le 25 nov. » */
const dWhen = i => { const t = T(); return i === t ? 'aujourd\'hui' : i === t + 1 ? 'demain' : i === t - 1 ? 'hier' : 'le ' + dm(i); };
/* un montant tapé, en centimes ; un petit calcul y est permis : « 42,60 + 18,35 » (E.calcul) */
function parse(s) { return Math.round(E.calcul(s) * 100); }
const days = n => n + (n > 1 ? ' jours' : ' jour');
const num = (v, d) => v.toFixed(d === undefined ? 2 : d).replace('.', ',');
/* Bourse « en chiffres » : frais, plus-values réalisées, argent investi, rythme mensuel (tout en euros) */
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
