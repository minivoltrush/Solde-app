/* Bourse · dividendes : ceux détachés par les titres détenus, proposés avec leur montant ; reçus d'un toucher, ils rejoignent les espèces du
   compte et comptent dans le gain et le rendement annuel.
   Dépend de : E.divDue, E.divTax (calc/bourse.js), clôtures gardées (clotures.js : v, les dividendes de Yahoo), envOf, shortName, fx.
   Règle : rien n'est compté sans un toucher. Montant proposé : quantité détenue la veille du détachement × dividende × change, brut dans un
   PEA ou un PER, net du prélèvement forfaitaire ailleurs ; corrigeable. S.invest.divs, écartés : S.invest.divNo. */
const divAll = () => S.invest.divs || [];
const divOf = h => divAll().filter(d => d.sym === h.sym && (d.acc || '') === (h.acc || ''));
const divDue = () => E.divDue(S.invest, T(), { divs: s => (clOf(s) || {}).v, cur: s => (clOf(s) || S.invest.cache[s] || {}).cur, fx, env: envOf });
const divH = d => S.invest.holdings.find(h => h.sym === d.sym && (h.acc || '') === (d.acc || '')) || S.invest.holdings.find(h => h.sym === d.sym) || { sym: d.sym, name: d.sym };
/* jour où il entre dans les espèces : aujourd'hui ; déjà compris si les espèces du compte ont été saisies après le détachement */
const divAcc = id => (S.invest.accounts || []).find(a => a.id === id);
const divIn = d => { const a = divAcc(d.acc); return a && a.cash != null && a.cashI >= d.ex ? d.ex : T(); };
const divQ = d => `${num(d.q, d.q % 1 ? 3 : 0)} × ${num(d.u, d.u < .1 ? 4 : 2)} ${esc(d.cur === 'EUR' ? '€' : d.cur)}`;
const divRow = d => `<button class="row" data-a="divOpen" data-v="${esc(d.key)}" style="min-height:52px"><span class="grow">${envTag(envOf(divH(d)))}${esc(shortName(divH(d)))}<span class="sub">détaché le ${dm(d.ex)} · ${divQ(d)}${d.a !== d.g ? ' · net estimé' : ''}</span></span><strong class="up">+${money(d.a)}</strong><span class="mut" aria-hidden="true">›</span></button>`;
/* en tête de Bourse, dès qu'un titre détenu a détaché un dividende */
function divCard() {
  if (ui.divHide) return ''; const L = divDue(); if (!L.length) return '';
  return `<section class="in-c"><div class="in-h"><span class="grow"><span class="in-k">Dividende${L.length > 1 ? 's' : ''} à recevoir</span><span class="num">+${money(L.reduce((s, d) => s + d.a, 0))}</span></span></div>${L.map(divRow).join('')}
<div class="pg-db"><button class="btn pri" data-a="divAll">${L.length > 1 ? 'Tous reçus' : 'Reçu'}</button><button class="link" data-a="divLater">Plus tard</button></div><div class="mut" style="font-size:12px">Reçu, il rejoint les espèces du compte. Un montant diffère ? Touchez sa ligne.</div></section>`;
}
/* dans la fiche d'une ligne */
function divPart(h, k) {
  if (h.avId) return ''; const L = divOf(h).slice().sort((a, b) => b.i - a.i), W = divDue().filter(d => d.sym === h.sym && (d.acc || '') === (h.acc || '')), y = T() - 365, tot = L.reduce((s, d) => s + d.a, 0), yr = L.filter(d => d.i > y).reduce((s, d) => s + d.a, 0);
  if (!L.length && !W.length) return `<button class="link" data-a="divNew" data-v="${k}" style="align-self:flex-start;font-size:13px">Ajouter un dividende</button>`;
  return `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><h2 style="margin:0">Dividendes</h2><button class="link" data-a="divNew" data-v="${k}">Ajouter</button></div>${L.length ? `<div class="mut">${money(tot)} reçus${yr !== tot ? `, dont ${money(yr)} sur un an` : ''}</div>` : ''}<div>${W.map(divRow).join('')}${L.map(d => `<button class="row" data-a="divEdit" data-v="${esc(d.id)}" style="min-height:44px"><span class="d">${dm(d.i)}</span><span class="grow">Reçu<span class="sub">${d.ex ? 'détaché le ' + dmy(d.ex) : 'saisi par vous'}${d.q && d.u ? ' · ' + divQ(d) : ''}</span></span><span class="up">+${money(d.a)}</span></button>`).join('')}</div>`;
}
function divSheet() {
  const f = ui.form, a = divAcc(f.acc), i = f.date ? E.toDay(f.date) : NaN, inside = a && a.cash != null && (i < a.cashI || (i === a.cashI && f.id && !((f.at || 0) > (a.cashT || 0))));
  return head('Dividende') + `<div class="mut">${esc(shortName(divH(f)))}${f.ex ? ` · détaché le ${dmy(f.ex)} · ${divQ(f)}` : ''}</div>` + amountBox('dv-amt', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant reçu"', 'plus', '+') +
    (f.g && f.g !== f.a0 ? `<div class="mut" style="font-size:12.5px">${money(f.g)} bruts, moins ${num(E.divTax(envOf(divH(f)), f.ex) * 100, 1)} % de prélèvement forfaitaire.</div>` : '') + field('Reçu le', 'dv-date', 'date', 'date', `max="${E.iso(T())}"`) +
    (inside ? `<div class="mut" style="font-size:12.5px">Vos espèces saisies le ${dm(a.cashI)} le contiennent déjà : elles ne bougent pas.</div>` : a ? '<div class="mut" style="font-size:12.5px">Il s\'ajoute aux espèces du compte.</div>' : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="divDel">Supprimer</button>' : f.key ? '<button class="btn" data-a="divNo">Pas reçu</button>' : '<span></span>'}<button class="btn pri" data-a="divSave">Enregistrer</button></div>`;
}
const divPut = (n, d, a, i) => { (n.invest.divs = n.invest.divs || []).push({ id: 'd' + Date.now() + n.invest.divs.length, sym: d.sym, acc: d.acc || '', i, ex: d.ex || undefined, a, g: d.g || undefined, q: d.q || undefined, u: d.u || undefined, cur: d.cur || undefined, at: Date.now() }); };
/* actions de cet écran (data-a) */
Object.assign(A, {
  divAll: () => { const L = divDue(), n = E.copy(S); L.forEach(d => divPut(n, d, d.a, divIn(d))); commit(n, `Dividende${L.length > 1 ? 's' : ''} : +` + money(L.reduce((s, d) => s + d.a, 0))); return true; },
  divLater: () => { ui.divHide = true; },
  divOpen: v => { const d = divDue().find(x => x.key === v); if (!d) return; ui.form = Object.assign(nf(), d, { a0: d.a, amount: plain(d.a), date: E.iso(divIn(d)) }); ui.sheet = 'div'; },
  divNew: v => { const h = S.invest.holdings[Number(v)]; ui.form = Object.assign(nf(), { sym: h.sym, acc: h.acc || '', amount: '', date: E.iso(T()) }); ui.sheet = 'div'; },
  divEdit: v => { const d = divAll().find(x => x.id === v); if (!d) return; ui.form = Object.assign(nf(), d, { a0: d.a, g: 0, amount: plain(d.a), date: E.iso(d.i) }); ui.sheet = 'div'; },
  divSave: () => {
    const f = ui.form, m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN; if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= T())) { f.error = 'Indiquez une date passée.'; return; }
    const n = E.copy(S); if (f.id) Object.assign(n.invest.divs.find(x => x.id === f.id), { a: m, i }); else divPut(n, f, m, i); commit(n, 'Dividende enregistré'); return true;
  },
  divDel: () => { const n = E.copy(S), d = n.invest.divs.find(x => x.id === ui.form.id); n.invest.divs = n.invest.divs.filter(x => x !== d); if (d.ex) (n.invest.divNo = n.invest.divNo || []).push([d.sym, d.acc || '', d.ex].join('|')); commit(n, 'Dividende supprimé'); return true; },
  divNo: () => { const n = E.copy(S); (n.invest.divNo = n.invest.divNo || []).push(ui.form.key); commit(n, 'Dividende écarté'); return true; }
});
