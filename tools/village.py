"""Turns a Watabou village export into 3D village data for the map.

    python tools/village.py sources/bright_mill.json ["Bright Mill"] [link]

tools/places.py fetches the exports and runs this by itself.

Reads bright_mill.json, plus bright_mill.svg and "bright_mill (night).svg" beside it when they are there: the drawings
add roof colours, doors, tree sizes, plough lines and which houses are lit at night. The village goes into src/data/villages/
under its name, which has to be the name of the settlement on the hex map.
"""
import json, math, os, re, sys

src = sys.argv[1]
base = os.path.splitext(src)[0]
name = sys.argv[2] if len(sys.argv) > 2 else os.path.basename(base).replace('_', ' ').title()
F = {f['id']: f for f in json.load(open(src, encoding='utf8'))['features']}
read = lambda p: open(p, encoding='utf8').read() if os.path.exists(p) else ''
day, night = read(base + '.svg'), read(base + ' (night).svg')
half = max(abs(v) for p in F['earth']['coordinates'][0] for v in p) if 'earth' in F else 200
m = re.search(r'id="shading" transform="translate\(-([\d.]+)', day or night)
K = half / float(m.group(1)) if m else .7              # the drawing is larger than the JSON by this much
r1 = lambda v: round(v + 0.0, 1)
flat = lambda pts: [r1(v) for p in pts for v in p]
flip = lambda pts: [(x, -y) for x, y in pts]            # the JSON's y points north, the drawing's and ours south
mid = lambda p: (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
rgb = lambda c: [int(c[i:i + 2], 16) for i in (1, 3, 5)]


def inside(p, poly):
    hit = False
    for i in range(len(poly)):
        (ax, ay), (bx, by) = poly[i], poly[i - 1]
        if (ay > p[1]) != (by > p[1]) and p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def paths(svg):
    """Every drawn path as (points, attributes); gradients for the trees are kept apart."""
    svg = svg[svg.find('</defs>'):]
    a, b = svg.find('<g id="shading"'), svg.find('mix-blend-mode: multiply">')
    for a in re.finditer(r'<path ([^>]*)/>', svg[:a] + svg[b:] if 0 < a < b else svg):
        d = re.search(r'd="([^"]*)"', a.group(1)).group(1)
        yield [tuple(float(v) * K for v in p.split(',')) for p in re.findall(r'-?[\d.]+,-?[\d.]+', d)], dict(re.findall(r'([\w-]+)="([^"]*)"', a.group(1))), d


def grads(svg):
    for x, y, r, stops in re.findall(r'<radialGradient [^>]*cx="([-\d.]+)" cy="([-\d.]+)" r="([-\d.]+)">(.*?)</radialGradient>', svg):
        yield float(x) * K, float(y) * K, float(r) * K, re.findall(r'stop-color="(#\w+)"', stops)


geo = lambda k: F.get(k, {}).get('coordinates', [])
houses = [{'p': flip(b[0])} for b in geo('buildings')]
fields = [flip(f[0]) for f in geo('fields')]
trees = [(x, -y) for x, y in geo('trees')]
drawn = list(paths(day)) if day else []

# roofs: each house has a lit and a shaded slope; take the lit one
for h in houses:
    c, size, best = mid(h['p']), math.dist(h['p'][0], h['p'][2]), None
    for p, a, _ in drawn:
        if len(p) != 5 or a.get('fill', ' ')[0] != '#' or math.dist(mid(p[:4]), c) > size * .6:
            continue
        area = abs(sum(p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1] for i in range(4))) / 2
        if area > 8 and all(inside((v[0] + (c[0] - v[0]) * .1, v[1] + (c[1] - v[1]) * .1), h['p']) for v in p[:4]) and (best is None or sum(rgb(a['fill'])) > sum(rgb(best))):
            best = a['fill']
    h['roof'] = best or '#BD9D87'

# lamps: the night drawing puts a pool of light at each lit door
lamps = [(x, y, r) for x, y, r, c in grads(night) if c[0] == '#FFFFFF' and 6 < r < 40]
for x, y, r in lamps:
    min(houses, key=lambda h: math.dist(mid(h['p']), (x, y)))['lit'] = 1

# trees: the drawing gives a size and a colour to those it shows; the deep wood gets an ordinary tree
sizes = [(x, y, r, c) for x, y, r, c in grads(day) if len(c) == 2 and r < 16]
wood = []
for x, y in trees:
    g = min(sizes, key=lambda s: (s[0] - x) ** 2 + (s[1] - y) ** 2, default=None)
    near = g and math.hypot(g[0] - x, g[1] - y) < 5     # a drawn tree leans away from its trunk
    wood.append([r1(x), r1(y), r1(g[2]) if near else 0])

# plough lines: one long broken stroke for each field
rows = [[] for _ in fields]
for p, a, d in drawn:
    if 'fill' in a or len(p) < 60 or a.get('stroke-width') != '0.5' or d.count('M') < 5:
        continue
    k = max(range(len(fields)), key=lambda i: sum(inside(q, fields[i]) for q in p[::9]), default=None)
    if k is None or sum(inside(q, fields[k]) for q in p[::9]) < len(p[::9]) * .7:
        continue
    line = [p[0]]
    for q in p[1:] + [(1e9, 1e9)]:
        if math.dist(q, line[-1]) > 5:                  # a longer hop means the plough turned round
            keep = line[:1] + [v for n, v in enumerate(line[1:-1]) if n % 4 == 3] + line[-1:]
            if math.dist(keep[0], keep[-1]) > 3:
                rows[k].append(flat(keep))
            line = []
        line.append(q)

# doors: a small wedge of path widens from each front door to the road
doors = [p[1] for p, a, d in drawn if 'fill' in a and len(p) == 6 and a.get('stroke-width') == '2' and a['fill'] == a.get('stroke')]
for h in houses:
    ring = h['p'] + h['p'][:1]
    side = lambda q: min(math.dist(q, ((u[0] + v[0]) / 2, (u[1] + v[1]) / 2)) for u, v in zip(ring, ring[1:]))
    near = min(doors + [l[:2] for l in lamps], key=side, default=None)
    if near and side(near) < 2.5:
        h['door'] = flat([near])

pop = re.search(r'>Pop\. ?(\d+)<', day)
village = {
    'name': name, **({'link': sys.argv[3]} if len(sys.argv) > 3 else {}), 'pop': int(pop.group(1)) if pop else None, 'half': half,
    'houses': [{**h, 'p': flat(h['p'])} for h in houses], 'wells': [flat(flip(p[0])) for p in geo('prisms')],
    'squares': [flat(flip(s[0])) for s in geo('squares')], 'roads': [{'w': g.get('width', 1.4), 'p': flat(flip(g['coordinates']))} for g in F['roads']['geometries']],
    'fields': [{'p': flat(f), 'rows': r} for f, r in zip(fields, rows)], 'trees': [v for t in wood for v in t], 'lamps': [[r1(v) for v in l] for l in lamps],
    'water': [flat(flip(w[0])) for w in geo('water')], 'planks': [{'w': g['width'], 'p': flat(flip(g['coordinates']))} for g in F.get('planks', {}).get('geometries', [])],
}
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'data', 'villages', re.sub(r"[ ']", '_', name.lower()) + '.json')
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w', encoding='utf8', newline='\n').write(json.dumps(village, separators=(',', ':'), ensure_ascii=False) + '\n')
print(f"{name}: {len(houses)} houses ({sum('lit' in h for h in houses)} lit, {sum('door' in h for h in houses)} doors), {len(wood)} trees ({sum(t[2] > 0 for t in wood)} drawn), "
      f"{len(fields)} fields with {[len(r) for r in rows]} plough lines, {len(village['roads'])} roads, {len(lamps)} lamps, pop {village['pop']}")
