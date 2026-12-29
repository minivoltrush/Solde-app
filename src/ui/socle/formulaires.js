/* Socle · briques de formulaires et de feuilles : champ de montant, table des feuilles (sheetHTML), en-tête, champ, signe, formulaire vide.
   Dépend de : ui.form, ui.sheet, les fonctions xxxSheet de chaque domaine. */
function amountBox(id, value, attrs, cls, pre) {
  return `<div class="amount ${cls || ''}">${pre ? `<span class="num" style="font-size:36px">${pre}</span>` : ''}<input id="${id}" class="big" inputmode="decimal" autocomplete="off" ${/placeholder=/.test(attrs) ? '' : 'placeholder="0,00" '}value="${esc(value)}" ${attrs}><span class="num" style="font-size:24px">€</span></div>`;
}

function sheetHTML() {
  if (!ui.sheet) { shownSheet = null; return ''; }
  const enter = shownSheet !== ui.sheet ? ' enter' : ''; shownSheet = ui.sheet;
  const inner = { film: filmSheet, etal: etSheet, etvu: etVuSheet, vgif: vpSheet, mark: markSheet, again: againSheet, achat: buySheet, cdtot: cdTotSheet, cdset: cdSetSheet, bk: dvSheet, bkopen: dvOpenSheet, sit: sitSheet, bdest: bdEstSheet, bdev: bdEvSheet, bdpay: bdPaySheet, bdrules: bdRulesSheet, bdlink: bdLinkSheet, loset: loSetSheet, lorent: loRentSheet, lowk: loWkSheet, loend: loEndSheet, loco: loCoSheet, lodef: loDefSheet, carpl: caPlSheet, carsign: caSignSheet, carkm: caKmSheet, carval: caValSheet, carend: caEndSheet, pot: potSheet, potnew: potNewSheet, potbuy: potBuySheet, pend: pendSheet, week: weekSheet, rb: rbSheet, chk: chkSheet, aud: audSheet, rc: rcSheet, wif: wifSheet, proj: projSheet, pjkind: pjKindSheet, yrPop: yrPopSheet, move: moveSheet, histedit: histEditSheet, acct: acctSheet, sdetail: savingDetail, zbpick: zbPickSheet, patri: patriSheet, order: orderSheet, badd: bourseAddSheet, recv: recvSheet, trip: tripSheet, tripadj: tmSheet, tripop: tripOpSheet, sop: sopSheet, srate: srateSheet, saving: savingSheet, pay: paySheet, detail: detailSheet, prevenir: soSheet, mesure: mesureSheet, op: opSheet, update: updateSheet, bank: bankSheet, hbank: hBankSheet, rav: ravSheet, mix: mixSheet, abo: aboSheet, prog: progSheet, wrapPop: wrapPopSheet, div: divSheet, holding: holdingSheet, import: importSheet, appMaj: appMajSheet, news: newsSheet, ord: ordSheet, syLink: syLinkSheet }[ui.sheet]();
  return `<div class="scrim${enter}" data-a="close"></div><div class="sheet${enter}" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div>`;
}
const head = t => `<div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:18px">${t}</strong><button class="link" data-a="close">Fermer</button></div>`;
const field = (label, id, key, type, extra) => `<label class="lab" for="${id}">${label}<input id="${id}" class="in" type="${type || 'text'}" value="${esc(ui.form[key])}" data-in="form" data-v="${key}" ${extra || ''}></label>`;
/* un jour du mois, d'un toucher : la grille de 1 à 31, qui remplit ui.form[key] ; aujourd'hui est cerclé. Le 31 vaut le dernier jour d'un mois court */
function dayGrid(key, sel, label) { const now = E.parts(T()).d; return `<div class="dg" role="group" aria-label="${label}">${Array.from({ length: 31 }, (_, k) => k + 1).map(d => `<button class="dg-d${d === sel ? ' on' : d === now ? ' now' : ''}" data-a="formSet" data-k="${key}" data-v="${d}" aria-pressed="${d === sel}">${d}</button>`).join('')}</div>`; }
function signChips() { const f = ui.form; return `<div class="segs">${[['out', 'Dépense', 'r'], ['in', 'Rentrée', 'g']].map(([k, l, c]) => `<button class="seg ${c}${f.sign === k ? ' on' : ''}" data-a="formSet" data-k="sign" data-v="${k}" aria-pressed="${f.sign === k}">${l}</button>`).join('')}</div>`; }

const nf = () => ({ error: '' });
