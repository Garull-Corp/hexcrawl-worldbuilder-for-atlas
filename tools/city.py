"""Turns a Watabou city export into 3D city data for the map.

    python tools/city.py sources/timbermill.json ["Timbermill"] [link]

tools/places.py fetches the exports and runs this by itself.

Reads timbermill.json and timbermill.svg beside it, both exported from the City Generator. The JSON has the houses, streets and water. Only
the drawing tells where the wall really stands (it stops at gates and at the water), where its towers and gates are, and which buildings
are the castle and the churches. The city goes into src/data/cities/, under the name of the settlement on the hex map.
"""
import json, math, os, re, sys
import xml.etree.ElementTree as ET

src = sys.argv[1]
base = os.path.splitext(src)[0]
name = sys.argv[2] if len(sys.argv) > 2 else os.path.basename(base).replace('_', ' ').title()
F = {f['id']: f for f in json.load(open(src, encoding='utf8'))['features']}
SCALE, MARGIN = 4, 170                                  # the JSON is this much larger than the drawing; land kept round the outermost houses

flip = lambda pts: [(x, -y) for x, y in pts]            # the JSON's y points north, the drawing's and ours south
mid = lambda p: (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
geo = lambda k: F.get(k, {}).get('coordinates', [])
lines = lambda k: F.get(k, {}).get('geometries', [])


def inside(p, poly):
    hit = False
    for i in range(len(poly)):
        (ax, ay), (bx, by) = poly[i], poly[i - 1]
        if (ay > p[1]) != (by > p[1]) and p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def simplify(pts, tol):
    """The same line with fewer points, nowhere further than tol from the first."""
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    L = math.hypot(bx - ax, by - ay)
    d = [abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L if L > 1e-6 else math.hypot(x - ax, y - ay) for x, y in pts]
    k = max(range(len(pts)), key=d.__getitem__)
    return simplify(pts[:k + 1], tol)[:-1] + simplify(pts[k:], tol) if d[k] > tol else [pts[0], pts[-1]]


def ring(pts, tol):
    if pts[0] == pts[-1]:
        pts = pts[:-1]
    k = max(range(len(pts)), key=lambda i: math.dist(pts[0], pts[i]))
    return simplify(pts[:k + 1], tol)[:-1] + simplify(pts[k:] + pts[:1], tol)[:-1]


# ---- the drawing: walls, towers, gates, and the solid dark buildings
def turned(m, text):
    """The matrix m followed by an SVG transform."""
    for kind, args in re.findall(r'(\w+)\(([^)]*)\)', text or ''):
        v = [float(n) for n in re.split(r'[ ,]+', args.strip())]
        if kind == 'translate':
            t = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif kind == 'scale':
            t = (v[0], 0, 0, v[-1], 0, 0)
        elif kind == 'rotate':
            c, s = math.cos(math.radians(v[0])), math.sin(math.radians(v[0]))
            t = (c, s, -s, c, 0, 0)
        elif kind == 'matrix':
            t = v
        else:
            sys.exit(f'{base}.svg uses a transform this script does not know: {kind}')
        a, b, c, d, e, f = m
        m = (a * t[0] + c * t[1], b * t[0] + d * t[1], a * t[2] + c * t[3], b * t[2] + d * t[3], a * t[4] + c * t[5] + e, b * t[4] + d * t[5] + f)
    return m


def shapes(e, m):
    for k in e:
        if k.tag.endswith('}g'):
            yield from shapes(k, turned(m, k.get('transform')))
        elif k.tag.endswith('}path') and (k.get('fill') or k.get('stroke')):
            pts = [(float(x), float(y)) for x, y in re.findall(r'(-?[\d.]+)[ ,](-?[\d.]+)', k.get('d', ''))]
            yield [((m[0] * x + m[2] * y + m[4]) * SCALE, (m[1] * x + m[3] * y + m[5]) * SCALE) for x, y in pts], k


page = next(g for g in ET.parse(base + '.svg').getroot() if g.tag.endswith('}g'))
drawing = max(page, key=lambda g: len(list(g.iter())) if 'scale(' in g.get('transform', '') else 0)
drawn = list(shapes(drawing, (1, 0, 0, 1, 0, 0)))
houses = [flip(b[0][:-1] if b[0][0] == b[0][-1] else b[0]) for b in geo('buildings')]
wells = [flip(p[0]) for p in geo('prisms')]
# The wall is a thick stroke with a thinner one of the wall's colour over it; what is filled with that colour is solid.
strokes = [(p, k.get('stroke')) for p, k in drawn if len(p) == 2 and k.get('stroke-width') == '1.6' and not k.get('fill')]
ink = strokes[0][1] if strokes else None
walls = [p for p, c in strokes if c == ink]
towers, gates, solid = [], [], set()
centres = [mid(h) for h in houses]
dark = ink or min((k.get('fill') for _, k in drawn if (k.get('fill') or '')[:1] == '#'), key=lambda c: sum(int(c[i:i + 2], 16) for i in (1, 3, 5)))
for p, k in drawn:
    if k.get('fill') != dark:
        continue
    q = p[:-1] if p[0] == p[-1] else p
    if 'Q' in k.get('d'):                               # a round tower; those of the castle are wider
        towers.append((*mid(q), max(math.dist(a, b) for a in q for b in q) / 2))
        continue
    x, y = mid(q)                                       # solid buildings are drawn up to 5 m too far north, to look tall
    same = [i for i, (a, b) in enumerate(centres) if abs(a - x) < .3 and -.3 < b - y < 5.5 and len(houses[i]) == len(q)]
    if same:
        solid.add(same[0])
    elif len(q) == 4 and walls and all(abs(math.dist(q[i - 1], q[i]) - 16) < 1 for i in range(4)):  # one of the two square towers of a gate; what is smaller is a monument
        gates.append(q)
pairs = []
while len(gates) > 1:                                            # the towers of a gate stand closest to each other
    a = gates.pop(0)
    b = min(gates, key=lambda g: math.dist(mid(g), mid(a)))
    gates.remove(b)
    pairs.append((a, b))
rings = [flip(w['coordinates'][0]) for w in lines('walls')]
keeps = [w for w in rings if sum(inside(c, w) for c in centres) < 10]  # the castle has a wall of its own round it alone, also where the city has none
town = next((w for w in rings if w not in keeps), [])
kind = lambda i: 0 if i not in solid else 2 if any(inside(centres[i], k) for k in keeps) else 1

# ---- the piece of country that is shown: a square round the houses, leaving out farms that lie far off
cells = {}                                              # houses by squares of 60 m, so that each is compared with its neighbours only
for c in centres:
    cells.setdefault((c[0] // 60, c[1] // 60), []).append(c)
beside = lambda c: (o for i in (-1, 0, 1) for j in (-1, 0, 1) for o in cells.get((c[0] // 60 + i, c[1] // 60 + j), ()) if o is not c)
near = [h for h, c in zip(houses, centres) if any(math.dist(o, c) < 60 for o in beside(c))]
xs, ys = [q[0] for h in near for q in h], [q[1] for h in near for q in h]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
half = math.ceil(max(max(xs) - min(xs), max(ys) - min(ys)) / 2 + MARGIN)
r1 = lambda v: round(v + 0.0, 1)
flat = lambda pts: [r1(v) for x, y in pts for v in (x - cx, y - cy)]
shown = lambda pts: any(abs(x - cx) < half and abs(y - cy) < half for x, y in pts)
whole = lambda pts: all(abs(x - cx) < half - 5 and abs(y - cy) < half - 5 for x, y in pts)

districts = [{'name': g['name'], 'p': flip(g['coordinates'][0])} for g in lines('districts')]
where = lambda c: next((i for i, d in enumerate(districts) if inside(c, d['p'])), -1)
city = {
    'name': name, **({'link': sys.argv[3]} if len(sys.argv) > 3 else {}), 'half': half,
    'houses': [[kind(i), where(centres[i]), *flat(h)] for i, h in enumerate(houses) if whole(h)],
    'ring': flat(town), 'walls': [flat(w) for w in walls], 'towers': [[*flat([t[:2]]), r1(t[2])] for t in towers], 'gates': [[flat(a), flat(b)] for a, b in pairs],
    'roads': [{'w': g['width'], 'p': flat(simplify(flip(g['coordinates']), .4))} for g in lines('roads')],
    'rivers': [{'w': r1(g['width']), 'p': flat(simplify(flip(g['coordinates']), .4))} for g in lines('rivers')],
    'planks': [{'w': g['width'], 'p': flat(flip(g['coordinates']))} for g in lines('planks')],
    'water': [flat(ring(flip(w[0]), .3)) for w in geo('water')], 'squares': [flat(ring(flip(s[0]), .1)) for s in geo('squares')],
    'greens': [flat(ring(flip(g[0]), .3)) for g in geo('greens')], 'wells': [flat(w) for w in wells], 'trees': flat(flip(geo('trees'))),
    'fields': [flat(ring(flip(f[0]), .8)) for f in geo('fields') if shown(flip(f[0]))],
    'districts': [{'name': d['name'], 'p': flat(ring(d['p'], 1))} for d in districts],
}
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'data', 'cities', re.sub(r"[ ']", '_', name.lower()) + '.json')
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w', encoding='utf8', newline='\n').write(json.dumps(city, separators=(',', ':'), ensure_ascii=False) + '\n')
kinds = [h[0] for h in city['houses']]
print(f"{name}: {len(kinds)} of {len(houses)} buildings ({kinds.count(1)} churches, {kinds.count(2)} castle), {len(walls)} stretches of wall, {len(towers)} towers, {len(pairs)} gates, "
      f"{len(city['fields'])} fields, {len(city['planks'])} bridges and piers, {len(districts)} districts, {half * 2} m across, {os.path.getsize(out) // 1024} KB")
