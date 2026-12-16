"""Polices du bilan PDF : trois instances figées d'Archivo (la police variable de l'app), réduites aux caractères WinAnsi
   et au signe moins, chiffres tabulaires. À relancer seulement si archivo.woff2 change.
   Besoin : pip install fonttools brotli. Sortie : src/pdf/*.ttf et src/pdf/polices.json (métriques lues par src/calc/pdf.js)."""
import json, io
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
from fontTools.agl import UV2AGL

SRC = 'src/archivo.woff2'
STYLES = {'r': {'wght': 400, 'wdth': 100}, 'sb': {'wght': 600, 'wdth': 100}, 'num': {'wght': 750, 'wdth': 66}}
# WinAnsi : 0x80-0x9F (le reste suit Latin-1) ; codes libres réutilisés par /Differences pour les signes hors WinAnsi
W80 = [0x20AC, None, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, None, 0x017D, None,
       None, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, None, 0x017E, 0x0178]
EXTRA = {0x81: 0x2212}  # − (signe moins), absent de WinAnsi
def codes():
  m = {c: c for c in range(0x20, 0x7F)}
  for k, u in enumerate(W80):
    if u: m[0x80 + k] = u
  m.update(EXTRA)
  for c in range(0xA0, 0x100): m[c] = c
  return m

def build(key, loc):
  f = TTFont(SRC)
  inst = instantiateVariableFont(f, loc, inplace=False)
  # chiffres tabulaires : la table cmap des chiffres pointe sur les glyphes « tnum »
  gs = inst['GSUB'].table; tn = None
  for fr in gs.FeatureList.FeatureRecord:
    if fr.FeatureTag == 'tnum':
      for li in fr.Feature.LookupListIndex:
        for st in gs.LookupList.Lookup[li].SubTable:
          if hasattr(st, 'mapping'): tn = st.mapping
  M = codes(); uni = set(M.values())
  if tn:
    for t in inst['cmap'].tables:
      for d in '0123456789':
        g = t.cmap.get(ord(d))
        if g in tn: t.cmap[ord(d)] = tn[g]
  o = subset.Options(); o.layout_features = []; o.name_IDs = ['*']; o.glyph_names = True; o.notdef_outline = True; o.hinting = False; o.desubroutinize = True
  s = subset.Subsetter(o); s.populate(unicodes=uni); s.subset(inst)
  for tb in ['GSUB', 'GPOS', 'GDEF', 'STAT', 'HVAR']:
    if tb in inst: del inst[tb]
  buf = io.BytesIO(); inst.flavor = None; inst.save(buf); data = buf.getvalue()
  open(f'src/pdf/archivo-{key}.ttf', 'wb').write(data)
  cm = inst.getBestCmap(); hm = inst['hmtx'].metrics; upm = inst['head'].unitsPerEm; k = 1000 / upm
  W = [round(hm[cm[M[c]]][0] * k) if c in M and M[c] in cm else 0 for c in range(32, 256)]
  os2 = inst['OS/2']; hd = inst['head']
  return {'w': W, 'asc': round(os2.sTypoAscender * k), 'desc': round(os2.sTypoDescender * k), 'cap': round(getattr(os2, 'sCapHeight', 700) * k),
          'xh': round(getattr(os2, 'sxHeight', 500) * k), 'bbox': [round(v * k) for v in (hd.xMin, hd.yMin, hd.xMax, hd.yMax)], 'name': 'Archivo-' + {'r': 'Regular', 'sb': 'SemiBold', 'num': 'CondensedBold'}[key], 'size': len(data)}

out = {'enc': {('%d' % c): u for c, u in codes().items()}, 'diff': {('%d' % c): UV2AGL.get(u, 'uni%04X' % u) for c, u in EXTRA.items()}, 'fonts': {k: build(k, v) for k, v in STYLES.items()}}
json.dump(out, open('src/pdf/polices.json', 'w'), separators=(',', ':'))
print({k: v['size'] for k, v in out['fonts'].items()}, out['diff'])
