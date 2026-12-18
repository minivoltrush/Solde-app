/* Tests de src/calc/xray.js : ce que vous possédez vraiment. Table cohérente (pays et secteurs à 100 %, entreprises connues),
   indice d'un fonds par symbole ou par nom, répartition d'une ligne, recouvrement entre fonds et action en direct, lignes inconnues. */
module.exports = function (E, eq) {
  const sum = o => Math.round(Object.values(o).reduce((s, v) => s + v, 0) * 10) / 10;
  eq('xray : pays et secteurs à 100 %', Object.values(E.XR_IDX).map(I => sum(I.pays) + '/' + sum(I.sect)).join(), '100/100,100/100,100/100,100/100,100/100,100/100');
  eq('xray : principales positions connues', Object.values(E.XR_IDX).every(I => Object.keys(I.top).every(id => E.XR_CO[id]) && sum(I.top) < 70), true);
  eq('xray : indice par symbole', ['CW8.PA', 'WPEA.PA', 'ESE.PA', 'PAEEM.PA', 'ETZ.PA', 'PUST.PA', 'AI.PA'].map(s => E.xrIndex(s)).join(), 'world,world,sp500,em,europe,ndx,');
  eq('xray : indice par nom', ['Amundi PEA Monde (MSCI World)', 'BNP Paribas Easy S&P 500', 'Amundi Nasdaq-100', 'Amundi PEA Emergent ESG Transition', 'Amundi CAC 40', 'Air Liquide', 'MSCI World Emerging'].map(n => E.xrIndex('X', n)).join(), 'world,sp500,ndx,em,cac,,em');
  eq('xray : action en direct', ['AAPL', 'AI.PA', 'GOOG', 'XYZ'].map(E.xrStock).join(), 'AAPL,AI,GOOGL,');

  const X = E.xray([{ sym: 'CW8.PA', name: 'Amundi MSCI World', v: 100000 }, { sym: 'AAPL', name: 'Apple Inc.', v: 50000 }, { sym: 'ESE.PA', name: 'BNP S&P 500', v: 50000 },
    { sym: 'ZZZ', name: 'Fonds inconnu', v: 10000 }, { sym: 'OLD', name: 'Vendue', v: 0 }]);
  const ap = X.cos.find(c => c.id === 'AAPL');
  eq('xray : total et part reconnue', [X.tot, X.known].join(), '210000,200000');
  eq('xray : Apple vue trois fois', [ap.v, ap.via.map(w => w.direct ? 'direct' : w.idx + ':' + w.v).join('/')].join(), '58100,MSCI World:4800/direct/S&P 500:3300');
  eq('xray : recouvrement', X.overlap.map(c => c.id).slice(0, 3).join(), 'AAPL,NVDA,MSFT');
  eq('xray : la plus grosse d\'abord', X.cos[0].id + ':' + X.cos[0].v + ',' + X.cos[1].id + ':' + X.cos[1].v, 'AAPL:58100,NVDA:9050');
  eq('xray : reste de l\'indice', X.rest.map(r => r.idx + ':' + r.v + ':' + r.n).join(), 'MSCI World:72600:1290,S&P 500:30350:490');
  eq('xray : pays', X.pays.slice(0, 2).map(p => p.l + ':' + p.v).join() + '|' + X.pays.slice(-2).map(p => p.l).join(), 'États-Unis:172000,Japon:5200|Autres,Non classé');
  eq('xray : pays et secteurs = total', [X.pays.reduce((s, p) => s + p.v, 0), X.sect.reduce((s, p) => s + p.v, 0)].join(), '210000,210000');
  eq('xray : secteur de l\'action en direct', X.sect[0].l + ':' + X.sect[0].v, 'Technologie:94000');
  eq('xray : lignes non reconnues', X.unknown.map(u => u.sym + ':' + u.v).join(), 'ZZZ:10000');
  eq('xray : indices suivis', X.idx.map(i => i.l + ':' + i.v).join(), 'MSCI World:100000,S&P 500:50000');
  eq('xray : rien', [E.xray([]).tot, E.xray([]).cos.length].join(), '0,0');
};
