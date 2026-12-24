/* Socle · briques de formulaires et de feuilles : champ de montant, table des feuilles (sheetHTML), en-tête, champ, signe, formulaire vide.
   Dépend de : ui.form, ui.sheet, les fonctions xxxSheet de chaque domaine. */
function amountBox(id, value, attrs, cls, pre) {
  return `<div class="amount ${cls || ''}">${pre ? `<span class="num" style="font-size:36px">${pre}</span>` : ''}<input id="${id}" class="big" inputmode="decimal" autocomplete="off" ${/placeholder=/.test(attrs) ? '' : 'placeholder="0,00" '}value="${esc(value)}" ${attrs}><span class="num" style="font-size:24px">€</span></div>`;
}

function sheetHTML() {
  if (!ui.sheet) { shownSheet = null; return ''; }
  const enter = shownSheet !== ui.sheet ? ' enter' : ''; shownSheet = ui.sheet;
  const inner = { achat: buySheet, cdtot: cdTotSheet, cdset: cdSetSheet, bk: dvSheet, bkopen: dvOpenSheet, sit: sitSheet, bdest: bdEstSheet, bdev: bdEvSheet, bdpay: bdPaySheet, bdrules: bdRulesSheet, bdlink: bdLinkSheet, envie: wishSheet, envieachat: wiBuySheet, pend: pendSheet, week: weekSheet, rb: rbSheet, chk: chkSheet, aud: audSheet, rc: rcSheet, wif: wifSheet, proj: projSheet, yrPop: yrPopSheet, move: moveSheet, histedit: histEditSheet, acct: acctSheet, sdetail: savingDetail, zbpick: zbPickSheet, patri: patriSheet, order: orderSheet, badd: bourseAddSheet, recv: recvSheet, trip: tripSheet, tripadj: tmSheet, tripop: tripOpSheet, sop: sopSheet, srate: srateSheet, saving: savingSheet, pay: paySheet, detail: detailSheet, prevenir: soSheet, mesure: mesureSheet, op: opSheet, update: updateSheet, bank: bankSheet, hbank: hBankSheet, rav: ravSheet, mix: mixSheet, abo: aboSheet, prog: progSheet, wrapPop: wrapPopSheet, div: divSheet, holding: holdingSheet, import: importSheet, appMaj: appMajSheet, news: newsSheet, ord: ordSheet, syLink: syLinkSheet }[ui.sheet]();
  return `<div class="scrim${enter}" data-a="close"></div><div class="sheet${enter}" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div>`;
}
const head = t => `<div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:18px">${t}</strong><button class="link" data-a="close">Fermer</button></div>`;
const field = (label, id, key, type, extra) => `<label class="lab" for="${id}">${label}<input id="${id}" class="in" type="${type || 'text'}" value="${esc(ui.form[key])}" data-in="form" data-v="${key}" ${extra || ''}></label>`;
function signChips() { const f = ui.form; return `<div class="segs">${[['out', 'Dépense', 'r'], ['in', 'Rentrée', 'g']].map(([k, l, c]) => `<button class="seg ${c}${f.sign === k ? ' on' : ''}" data-a="formSet" data-k="sign" data-v="${k}" aria-pressed="${f.sign === k}">${l}</button>`).join('')}</div>`; }

const nf = () => ({ error: '' });
