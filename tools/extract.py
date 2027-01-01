"""Turn a Watabou Perilous Shores export (.json + .svg) into map data for the 3D map.
Usage: python tools/extract.py sources/galadran_shore.json sources/galadran_shore.svg src/data/galadran-shore.json
   or: python tools/extract.py sources/bottom-left.json sources/bottom-left.svg src/data/strand-of-illusions.json -2 0
The two numbers place a further map on the continent, counted in whole maps east and south of the first one.
The continent is 4 maps by 4, from -2 to 1 east and from -3 to 0 south (FRAME in src/generator/hex.ts); outside it the land closes into sea.
The corners are -2 -3, 1 -3, -2 0 and 1 0. Leave one free between two maps where you can, and add the new file to src/maps.ts.
World units are the SVG's own: origin at the map centre, x east, y south, one hex 86.6 wide = 6 miles.
A map with flat tops (hexes=2 in the address, 26 columns of 22) is turned a quarter, as src/generator/hex.ts has it: x south, y west, and the columns are rows."""
import sys, json, re, math
import xml.etree.ElementTree as ET

src, svg, out = sys.argv[1:4]
place = [int(v) for v in sys.argv[4:6]]
D = json.load(open(src, encoding='utf8'))
root = [g for g in ET.parse(svg).getroot() if g.get('transform')][0]
tag = lambda e: e.tag.split('}')[-1]
NUM = re.compile(r'-?\d+(?:\.\d+)?(?:e-?\d+)?')
layers = list(root)
# The roads and the drawings lie right below the hexes. Counted from the other end they do not: later maps have one layer more.
top = max((i for i, l in enumerate(layers) if sum(1 for g in l if g.get('transform')) == len(D['hexes'])), default=7)
SIGNS = top - 1 if top > 5 else 6
FLAT = D.get('layout') == 'odd-q'
turn = lambda x, y: (y, -x) if FLAT else (x, y)
own = lambda s: re.sub(r'q(\d+)_r(\d+)', lambda m: f'q{m[2]}_r{25 - int(m[1])}', s) if FLAT else s
if FLAT:
    for h in D['hexes'].values(): h['q'], h['r'] = h['r'], 25 - h['q']
    for f in D['features']: f['hexes'] = [own(k) for k in f['hexes']]

def subpaths(d):
    """Straight-segment outlines; a curve contributes its end point only."""
    res = []
    for cmd, args in re.findall(r'([MLQCZz])([^MLQCZz]*)', d):
        n = [float(v) for v in NUM.findall(args)]
        if cmd == 'M': res.append([])
        if n: res[-1].append(turn(n[-2], n[-1]))
    return [s for s in res if len(s) > 1]

def simplify(pts, tol):
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop(); (ax, ay), (bx, by) = pts[a], pts[b]
        L = math.hypot(bx - ax, by - ay); best = 0; bi = -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs((bx-ax)*(ay-py)-(ax-px)*(by-ay))/L if L > 1e-6 else math.hypot(px-ax, py-ay)
            if d > best: best, bi = d, i
        if best > tol: keep[bi] = True; st += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]

def ring(pts, tol):
    k = max(range(len(pts)), key=lambda i: math.dist(pts[0], pts[i]))
    return simplify(pts[:k+1], tol)[:-1] + simplify(pts[k:], tol)

flat = lambda pts: [round(v, 1) for p in pts for v in p]
area = lambda p: sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)))/2

land = next(p for p in layers[2] if p.get('fill') == '#A5A16A')
coast = [flat(ring(s, .7)) for s in subpaths(land.get('d')) if abs(area(s)) > 30]

def inside(p, rings):
    c = False
    for s in rings:
        for (ax, ay), (bx, by) in zip(s, s[1:] + s[:1]):
            if (ay > p[1]) != (by > p[1]) and p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax: c = not c
    return c
centre = lambda h: (math.sqrt(3) * 50 * (h['q'] + .5 * (h['r'] + FLAT & 1)) - 930.977, 75 * h['r'] - 937.5)
rocky = [centre(h) for h in D['hexes'].values() if h.get('terrain') == 'rocks']

forest, leafy, leafRings, rivers = [], [], [], []
for p in layers[4]:
    d, f = p.get('d', ''), p.get('fill')
    if f == '#585E50':
        # rings that wind the other way are clearings round a village
        forest += [flat(ring(s, 1)) for s in subpaths(d) if abs(area(s)) > 60]
    if f == '#878053':               # the round-crowned woods; only the drawing tells them from the pines
        r = [s for s in subpaths(d) if abs(area(s)) > 60]; leafRings += r; leafy += [flat(ring(s, 1)) for s in r]
    if f == '#8E8858':               # rocks in the sea are small shores of their own
        for s in subpaths(d):
            m = [sum(v[i] for v in s) / len(s) for i in (0, 1)]
            if any(math.dist(m, c) < 60 for c in rocky) and abs(area(s)) > 30: coast.append(flat(ring(s, .4)))
    if f == '#A9BCC8' and len(d) > 3000: rivers.append(subpaths(d))

# A river is drawn as an outline tapering from spring to mouth; its centreline is the mean of the two banks.
def centreline(sub):
    p = max(sub, key=len)
    if math.dist(p[0], p[-1]) < .01: p = p[:-1]
    n = len(p)
    best = None
    for s in range(n):               # the split that best pairs opposite banks
        h = n // 2
        err = sum(math.dist(p[(s+i) % n], p[(s-1-i) % n]) for i in range(0, h, max(1, h//40)))
        if best is None or err < best[0]: best = (err, s)
    s = best[1]
    c = [((p[(s+i)%n][0]+p[(s-1-i)%n][0])/2, (p[(s+i)%n][1]+p[(s-1-i)%n][1])/2,
          math.dist(p[(s+i)%n], p[(s-1-i)%n])) for i in range(n//2)]
    return c
riv = []
for sub in rivers:
    c = centreline(sub)
    if c[0][2] > c[-1][2]: c.reverse()
    xy = simplify([(a, b) for a, b, _ in c], .6)
    w = {(a, b): wd for a, b, wd in c}
    riv.append([round(v, 1) for p in xy for v in (*p, w[p])])

roads = []
for p in layers[SIGNS - 1].iter():
    if tag(p) == 'path' and p.get('fill') == '#981D0F':
        dots = [(sum(x for x, _ in s)/len(s), sum(y for _, y in s)/len(s)) for s in subpaths(p.get('d'))]
        roads.append(flat(dots))

peaks, dunes, tufts, icons = [], [], [], []
for g in layers[SIGNS]:
    if not g.get('transform'): continue
    tx, ty = turn(*map(float, NUM.findall(g.get('transform'))))
    fills = {x.get('fill') for x in g.iter() if x.get('fill')}
    n = []
    for x in g.iter():
        if len(x.get('d', '')) > 10: n += [float(v) for v in NUM.findall(x.get('d'))]
    if not n: continue
    w = max(n[0::2]) - min(n[0::2]); h = -min(n[1::2])
    if '#A1693F' in fills: icons.append([round(tx, 1), round(ty, 1), round(w), int('#981D0F' in fills)])
    elif '#56564C' in fills: peaks.append([round(tx, 1), round(ty, 1), round(w, 1), round(h, 1), round(n[0::2][n[1::2].index(-h)] , 1)])
    elif '#D6C9A4' in fills: dunes += [round(tx), round(ty), round(w)]
    elif fills == {'#42402A'}: tufts += [round(tx), round(ty)]

hexes = []
for h in D['hexes'].values():
    o = {'q': h['q'], 'r': h['r'], 't': h.get('terrain', 'plains')}
    if o['t'] == 'rocks': o.update(t='water', rocks=1)
    if o['t'].startswith('forest') and inside(centre(h), leafRings): o['leaf'] = 1
    for k in ('town', 'danger'):
        if k in h: o[k] = {a: b for a, b in h[k].items() if a != 'seed'}
    hexes.append(o)
sites = {x[k]['name'] for x in hexes for k in ('town', 'danger') if k in x}
regions = [f for f in D['features'] if f['name'] not in sites]
rivEdges = [own(e) for v in D['rivers'].values() for e in v['channel']]
extra = {**({'tops': 'flat'} if FLAT else {}), **({'leafy': leafy} if leafy else {}), **({'at': place} if place else {})}
json.dump({'name': D['name'], 'origin': D['origin'], 'seed': D['bp']['seed'], 'hexes': hexes, 'regions': regions,
  'roadHexes': [[own(k) for k in p] for p in D['roads'].values()], 'seaHexes': [[own(k) for k in p] for p in D['searoutes'].values()], 'riverEdges': rivEdges,
  'coast': coast, 'forest': forest, 'rivers': riv, 'roads': roads, 'peaks': peaks, 'dunes': dunes, 'tufts': tufts, 'icons': icons, **extra},
  open(out, 'w', encoding='utf8'), separators=(',', ':'))
print('icons', icons)
print('coast', [len(c)//2 for c in coast], 'forest', [len(c)//2 for c in forest], 'rivers', [(len(r)//3, r[:3], r[-3:]) for r in riv])
print('roads', [len(r)//2 for r in roads], 'peaks', len(peaks), 'w', min(p[2] for p in peaks), max(p[2] for p in peaks), 'h', min(p[3] for p in peaks), max(p[3] for p in peaks))
print('dunes', len(dunes)//3, 'tufts', len(tufts)//2, 'hexes', len(hexes))
print('river max width', [max(r[2::3]) for r in riv])
