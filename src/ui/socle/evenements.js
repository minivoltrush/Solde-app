/* Socle · événements : clic (data-a), saisie (data-in), changement (data-ch), clavier ; points d'entrée appelés par Android (window.solde*).
   Dépend de : A et tous les domaines.
   Règle : MainActivity.runAction n'envoie à soldeAction que les actions de sa liste blanche. */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const f = A[el.dataset.a]; if (!f) return; ev.preventDefault(); ui.lastAct = el.dataset.a; ui.navAt = window.scrollY; /* pour y revenir (navigation.js) */
  if (f(el.dataset.v, el) !== true) render();
});
document.addEventListener('input', ev => {
  const el = ev.target, k = el.dataset.in; if (el.inputMode === 'decimal') clTidy(el); if (!k) return;
  if (k === 'pickq') { ui.picker.q = el.value; pickFilter(); return; }
  if (k === 'so') { soIn(el.value); return; }
  if (k === 'again') { raIn(el); return; }
  if (k === 'etal') { etLive(el); return; }
  if (k === 'car') { caLive(el); return; }
  if (k === 'syq') { if (ui.sy) { ui.sy.q = el.value; syFilter(); } return; }
  if (k === 'ebApp') { ebForm.app = el.value; return; }
  if (k === 'riText') { ui.ri.text = el.value; const b = document.querySelector('[data-a=riGo]'), ok = ui.ri.files.length || el.value.trim().length > 20; if (b) { b.disabled = !ok; b.innerHTML = 'Lire avec Claude' + (ok ? ' · ' + riEur(riCost()) : ''); } return; }
  if (k === 'wizv') { ui.wiz.vals[el.dataset.v] = el.value; return; }
  if (k === 'tlq') { tlFilter(el.value); return; }
  if (k === 'rc') { ui.form.txt = el.value; const r = document.getElementById('rc-res'); if (r) r.innerHTML = rcRes(); return; }
  if (k === 'wif') { const [i, f] = el.dataset.v.split(':'), x = ui.wif && ui.wif.items[+i]; if (x) { x[f] = el.value; wifLive(); } return; }
  if (k === 'tgm') { tgIn(el.value); return; }
  if (k === 'hq') { ui.hq = el.value; helpLive(); return; }
  if (k === 'fq') { ui.fq = el.value; featLive(); return; }
  if (k === 'bg') { ui.bg[el.dataset.v] = el.value; return; }
  if (k === 'av') { const v = el.dataset.v, W = ui.av; if (v.startsWith('uc:')) { const [, i, f] = v.split(':'); W.uc[Number(i)][f] = el.value; } else W[v] = el.value; avLive(); return; }
  if (k === 'bw') { bwIn(el.dataset.v, el.value); return; }
  if (k === 'tm') { if (ui.tm) tmIn(el.dataset.v, el); return; }
  if (k === 'pw') { const v = el.dataset.v, W = ui.pw; if (v.startsWith('lot:')) { const [, i, f] = v.split(':'); W.lots[Number(i)][f] = el.value; } else if (v.startsWith('rate:')) W.rates[v.slice(5)] = el.value; else W[v] = el.value; pwTotal(); return; }
  if (k === 'form') { ui.form[el.dataset.v] = el.value; if (ui.sheet === 'sop' && el.dataset.v === 'amount') ui.form.own = true; if (ui.sheet === 'week' && el.dataset.v === 'a') wkLive(); if (ui.sheet === 'potnew') potLive(el.dataset.v); if (ui.sheet === 'move') mvLive(el.dataset.v); if (ui.sheet === 'achat') el.dataset.v === 'label' ? buyGuess() : buyLive(); if (ui.sheet === 'trip' && el.dataset.v === 'name') tripModeLive(); if (ui.sheet === 'tripop' && el.dataset.v !== 'label') tripOpLive(); if (ui.sheet === 'potbuy' && el.dataset.v === 'a') potBuyLive(); if (ui.sheet === 'bdev') { const w = document.getElementById('bd-eff'); if (w) w.innerHTML = bdEvEff(); } if ((ui.sheet === 'order' || ui.sheet === 'holding') && ui.form.nat) cfLive(); if (ui.sheet === 'ord') ordLive(); if (ui.sheet === 'order' && !ui.form.id) { const w = document.getElementById('ord-cash'); if (w) w.innerHTML = ordCashHTML(); } }
  else if (k === 'bal') {
    ui.form.bal[el.dataset.v] = el.value;
    updLines();
  }
  else if (k === 'q') ui.search.q = el.value;
  else if (k === 'np') { ui.form.np[el.dataset.v] = el.value; updLines(); }
  else if (k === 'sep') { ui.form.sep[el.dataset.v] = el.value; updLines(); }
  else if (k === 'ob') ui.ob[el.dataset.v] = el.value;
  else if (k === 'obBank') ui.ob.banks[Number(el.dataset.k)][el.dataset.v] = el.value;
});
document.addEventListener('focusin', ev => { const el = ev.target; if (!ui.refocus && el.matches && el.matches('input[inputmode=decimal]')) setTimeout(() => { if (document.activeElement !== el) return; /* select() reprendrait le curseur à un autre champ */ try { el.select(); } catch (e) {} }, 0); });
document.addEventListener('keydown', ev => { if (ev.key !== 'Enter') return; if (ev.target.id === 'q') { ev.preventDefault(); search(); } else if (['hq', 'fq'].includes(ev.target.id)) ev.target.blur(); });
/* Gestionnaire « change » (data-ch) : chaque écran déclare ses cas dans la table CHG (socle/actions.js), clé exacte ou préfixe « xxx: ».
   Un cas qui renvoie false (valeur refusée) laisse l'écran se redessiner ; une clé inconnue aussi. */
document.addEventListener('change', ev => {
  if (/^mv-(date|from|to)$/.test(ev.target.id)) { const f = ui.form, k = ev.target.dataset.v; f[k] = ev.target.value; if (k !== 'date') f[k === 'to' ? 'pot' : 'potF'] = ''; return render(); } /* virement : un compte ou un jour changé, la feuille suit ; le montant et le libellé suivent la frappe (mvLive) */
  const el = ev.target, k = el.dataset.ch; if (!k) return;
  if (k === 'file' || k === 'rbfile' || k === 'riFile' || k === 'bwFile') { if (!el._done) onFilePick(ev); return; }
  const f = CHG[k] || (k.includes(':') && CHG[k.slice(0, k.indexOf(':') + 1)]);
  if (f && f(el, k) !== false) return;
  render();
});

/* Barres système et clavier transmis par Android (le clavier ne réduit pas la vue en plein écran) */
window.soldeInsets = (top, bot, kb) => {
  const r = document.documentElement.style;
  r.setProperty('--top', top + 'px'); r.setProperty('--bot', (kb ? 0 : bot) + 'px'); r.setProperty('--kb', kb + 'px');
  document.documentElement.classList.toggle('kb', kb > 0); clShow();
  if (ui.guide) { setTimeout(guideAgain, 60); return; }
  if (kb > 0) setTimeout(() => { const el = document.activeElement; if (el && el.matches('input')) el.scrollIntoView({ block: el.matches('.hq input') ? 'start' : 'center', behavior: 'smooth' }); /* l'Aide, les fonctions : les résultats restent visibles sous la recherche */ }, 80);
};
window.soldeAction = a => { if (demo) { ui.flash = 'Mode test : quittez-le pour retrouver vos données.'; return render(); } vgLater(); ui.nav = null; /* venu de l'extérieur : le chemin repart d'ici */ if (S && a === 'bilan') { if (featOn('bilan')) A.bilanOpen(String(E.lastPay(S, T()))); else { ui.tab = 'home'; ui.view = null; ui.sheet = null; } render(); return; } if (S && a === 'invest') { ui.tab = 'invest'; ui.view = null; ui.sheet = null; render(); return; } if (S && a === 'wrap') { ui.tab = 'invest'; ui.view = null; ui.sheet = null; render(); if (featOn('wrap')) wrapOpen(null); return; } if (S && a === 'savings') { ui.tab = 'savings'; ui.view = null; ui.sheet = null; render(); return; } if (S && a === 'patri') { ui.tab = 'home'; ui.sheet = null; ui.view = 'patri'; render(); return; } if (S && a && a.startsWith('line:')) { const k = S.invest.holdings.findIndex(h => h.sym === a.slice(5)); ui.tab = 'invest'; ui.view = null; render(); if (k >= 0) { A.openDetail(String(k)); render(); } return; } if (S && a === 'achat') { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.coach = null; if (cdOn()) A.buyNew(); else A.openUpdate(); render(); return; } if (S && a === 'depense') { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.coach = null; if (cdOn()) A.buyNew(); else A.newExtra(); render(); return; } if (S && a === 'update') { ui.tab = 'home'; ui.view = null; ui.coach = null; A.openUpdate(); render(); } if (S && a === 'week') { const t = T(), mon = E.weekMon(t); ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.coach = null; A.weekOpen(t - mon >= 4 ? mon + 7 : mon); render(); return; } if (S && a === 'recap') { ui.tab = 'home'; ui.sheet = null; ui.coach = null; ui.view = S.settings.ticket ? 'recap' : null; render(); } };
window.soldeBack = () => { if (ui.guide) { A.guideEnd(); render(); return true; } if (ui.wrap) { A.wrapClose(); return true; } if (ui.bg) { ui.bg = null; render(); return true; } if (ui.bw) { ui.bw = null; render(); return true; } if (ui.av) { ui.av = null; render(); return true; } if (ui.pw) { ui.pw = null; render(); return true; } if (ui.picker) { ui.picker = null; render(); return true; } if (ui.wiz) { ui.wiz = null; render(); return true; } if (ui.sheet === 'prevenir') { ui.sheet = 'detail'; render(); return true; } if (ui.sheet) { ui.sheet = null; render(); return true; } if (ui.bd && ui.tab === 'savings') { A.bdBack(); render(); return true; } if (ui.ri && ui.tab === 'settings' && ui.sub === 'data') { ui.ri = null; render(); return true; } if (S && navBack()) { render(); return true; } return false; };
window.soldeResume = () => { if (ui.picking && Date.now() - ui.picking < 300000) return; if (S) { demoTick(); S = tripLive(S); /* rouverte un autre jour : la vraie dépense des projets, relue (carte : achats prévus arrivés à leur jour) */ try { replyPull(); } catch (e) {} try { soPull(); } catch (e) {} try { dvAuto(); } catch (e) {} syncNotif(); syncShare(); try { sharePull(); } catch (e) {} if (colOn() && S.collect && S.collect.src === 'ZebraDex' && S.collect.ctx && Date.now() - (S.collect.t || 0) > 864e5 && BR && BR.zbRefresh && !ui.zbBusy && netOk('zebra')) { ui.zbBusy = true; BR.zbRefresh(); } try { vgCheck(); } catch (e) {} render(); if (ui.tab === 'invest' || ordToday().length) refresh(false); else if (qtOld()) refresh(false, false, true); wrapCheck(); } };
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'wz-in' && ui.wiz) { ev.preventDefault(); A.wizNext(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) window.soldeResume(); });
