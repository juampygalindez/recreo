"""Cuts the still fonts the app embeds out of the variable Archivo (OFL), because React Native cannot set a width.

npm pack @fontsource-variable/archivo && tar xzf *.tgz
python scripts/fonts.py package/files/archivo-latin-standard-normal.woff2
"""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

CUTS = [('Archivo', 100, w) for w in (400, 500, 600, 700, 800)] + [
    ('Archivo Expanded', 122, 800),
    ('Archivo Condensed', 78, 600),
]
out = Path(__file__).parent.parent / 'assets/fonts'
for family, width, weight in CUTS:
    f = instantiateVariableFont(TTFont(sys.argv[1]), {'wdth': width, 'wght': weight})
    ps = f'{family.replace(" ", "")}-{weight}'
    f['OS/2'].usWeightClass = weight
    for n, text in {1: f'{family} {weight}', 2: 'Regular', 4: f'{family} {weight}', 6: ps, 16: family, 17: str(weight)}.items():
        f['name'].setName(text, n, 3, 1, 0x409)
        f['name'].setName(text, n, 1, 0, 0)
    f.flavor = None
    f.save(out / f'{ps}.ttf')
    print(ps, 'ñ' and all(ord(c) in f.getBestCmap() for c in 'áéíóúüñÑ¿¡°«»–’“”…·×'))
