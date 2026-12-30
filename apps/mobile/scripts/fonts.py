"""Cuts the still fonts the app embeds out of the variable Playpen Sans (OFL): Latin only, with its alternate letters,
so that two equal ones in a word are not drawn the same.

https://github.com/google/fonts/tree/main/ofl/playpensans
python scripts/fonts.py "PlaypenSans[wght].ttf"
"""
import sys
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FAMILY = 'Playpen Sans'
NEEDED = 'áéíóúüñÁÉÍÓÚÜÑ¿¡°ª«»–’“”…·×½'
out = Path(__file__).parent.parent / 'assets/fonts'
for weight in (400, 600, 700, 800):
    f = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': weight})
    options = Options(name_IDs=['*'], notdef_outline=True)
    cut = Subsetter(options)
    cut.populate(unicodes=[*range(0x20, 0x180), *range(0x2010, 0x2040), 0x20AC, 0x2212, 0x2190, 0x2192, *map(ord, NEEDED)])
    cut.subset(f)
    ps = f'{FAMILY.replace(" ", "")}-{weight}'
    f['OS/2'].usWeightClass = weight
    for n, text in {1: f'{FAMILY} {weight}', 2: 'Regular', 4: f'{FAMILY} {weight}', 6: ps, 16: FAMILY, 17: str(weight)}.items():
        f['name'].setName(text, n, 3, 1, 0x409)
    f.save(out / f'{ps}.ttf')
    missing = [c for c in NEEDED if ord(c) not in f.getBestCmap()]
    print(ps, 'missing:', missing,)
