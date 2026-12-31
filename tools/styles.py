"""Turns the Perilous Shores style files in sources/styles/ into src/data/styles.json, the palettes the wild lands are painted with.
Usage: python tools/styles.py"""
import glob, json, os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = {}
for f in sorted(glob.glob(os.path.join(here, 'sources', 'styles', 'realm_*.json'))):
    d = json.load(open(f, encoding='utf8')); c = lambda k: d['color' + k]
    out[os.path.basename(f)[6:-5]] = dict(ground=c('Background'), light=c('LightWood'), dark=c('DarkWood'), rock=c('Mountain'), shallow=c('Shallow'), water=c('Water'), roof=c('Roofs'), wall=c('Walls'), flag=c('Flags'), regular=float(d['treesRegularity']))
with open(os.path.join(here, 'src', 'data', 'styles.json'), 'w', encoding='utf8', newline='\n') as o:
    o.write(json.dumps(out, separators=(',', ':')) + '\n')
print(len(out), 'styles')
