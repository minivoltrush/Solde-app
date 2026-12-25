/* Socle · calculer dans un montant (option calcBar, coupée d'office : sans elle, pas de bande ; un calcul tapé au clavier se résout quand même) : au-dessus du clavier, une bande avec + − × ÷ et le résultat, pour tous les champs inputmode="decimal".
   Dépend de : E.calcul, E.calcOps, E.calcTidy, E.calcPut (calc/calcul.js) ; soldeInsets (socle/evenements.js) dit quand le clavier s'ouvre.
   Règle : la bande vit hors de #app (render() ne l'efface pas), n'est créée qu'à la première fois, et ne prend jamais le curseur au champ. Le calcul
   reste dans le champ tant qu'on tape ; son résultat le remplace dès qu'on en sort. parse() et dec() le comprennent aussi, au cas où. */
let clEl = null; /* le champ de montant en cours */
const clIs = el => !!(el && el.matches && el.matches('input[inputmode=decimal]'));
/* le résultat écrit comme on le taperait : deux décimales pour une somme, sinon celles qu'il faut (4 au plus) */
function clTxt(el, v) {
  if (el.closest('.amount')) return plain(Math.round(v * 100)); const r = Math.round(v * 1e4) / 1e4;
  return Number.isInteger(r) ? String(r) : Math.abs(r * 100 - Math.round(r * 100)) < 1e-6 ? num(r) : num(r, 4).replace(/0+$/, '');
}
/* la bande : clavier ouvert, ou un calcul en cours (clavier d'ordinateur) */
function clShow() {
  const el = clEl && clEl.isConnected && document.activeElement === clEl ? clEl : null, n = el ? E.calcOps(el.value) : 0, on = !!el && !!S && S.settings.calcBar === true && (n > 0 || document.documentElement.classList.contains('kb')); let b = document.getElementById('calc');
  document.documentElement.classList.toggle('calc', on); document.querySelectorAll('.cl').forEach(x => x.classList.remove('cl'));
  if (n) (el.closest('.amount') || el).classList.add('cl'); /* « − 42 + 18 » se lirait 24 en moins : le signe du sens s'efface pendant le calcul */
  if (!on) return;
  if (!b) {
    b = document.createElement('div'); b.id = 'calc'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Calculer dans ce montant');
    b.innerHTML = [['+', 'plus'], ['−', 'moins'], ['×', 'fois'], ['÷', 'divisé par']].map(([o, l]) => `<button class="cl-k" data-cl="${o}" aria-label="${l}">${o}</button>`).join('') + '<button class="cl-r" data-cl="=" aria-live="polite"></button>';
    b.addEventListener('mousedown', ev => ev.preventDefault()); /* le champ garde le curseur, le clavier reste ouvert */
    b.addEventListener('click', ev => { const k = ev.target.closest('[data-cl]'); if (k) clKey(k.dataset.cl); });
    document.body.appendChild(b);
  }
  const r = b.querySelector('.cl-r'), v = n ? E.calcul(el.value) : NaN; r.classList.toggle('no', !!n && !isFinite(v));
  r.innerHTML = !n ? 'ex. 96 ÷ 3' : isFinite(v) ? `<b>= ${esc(clTxt(el, v))}${el.closest('.amount') ? ' €' : ''}</b>` : '<b>impossible</b>';
}
/* pendant la frappe : vrais signes, virgule, rien d'autre ; le curseur ne bouge pas */
function clTidy(el) { const r = E.calcTidy(el.value, el.selectionStart); if (r.s !== el.value) { el.value = r.s; try { el.setSelectionRange(r.p, r.p); } catch (e) {} } clShow(); }
const clSet = (el, s, p) => { el.value = s; try { el.setSelectionRange(p, p); if (p === s.length) el.scrollLeft = el.scrollWidth; } catch (e) {} el.dispatchEvent(new Event('input', { bubbles: true })); };
function clKey(op) {
  const el = clEl; if (!el || !el.isConnected) return; if (document.activeElement !== el) { ui.refocus = true; el.focus({ preventScroll: true }); ui.refocus = false; }
  if (op === '=') { clEnd(el); return; } const r = E.calcPut(el.value, el.selectionStart, el.selectionEnd, op); clSet(el, r.s, r.p);
}
/* le calcul laisse la place à son résultat ; un signe en suspens s'efface ; un calcul impossible reste, pour être corrigé */
function clEnd(el) {
  if (!el.isConnected) return; const n = E.calcOps(el.value), v = n ? E.calcul(el.value) : NaN, s = n ? isFinite(v) ? clTxt(el, v) : el.value : el.value.replace(/\s*[+×÷−]\s*$/, '');
  if (s !== el.value) clSet(el, s, s.length);
}
document.addEventListener('focusin', ev => { clEl = clIs(ev.target) ? ev.target : null; clShow(); });
document.addEventListener('focusout', ev => { const el = ev.target; if (!clIs(el)) return; clEnd(el); if (clEl === el) clEl = null; setTimeout(clShow, 0); });
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && clIs(ev.target)) clEnd(ev.target); });
