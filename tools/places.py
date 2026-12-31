"""Fetches villages, towns and cities from Watabou's generators and makes them open in 3D.

    python tools/places.py                         what is on the maps, and what opens in 3D already
    python tools/places.py Stormforge "Raven Road" fetches and converts these
    python tools/places.py --all                   the same for every place that is new, or whose link has changed
    python tools/places.py --prune                 forgets the places that are on no map any more

The links are those on the maps named in src/maps.ts, so run this after tools/extract.py when a map changes. A link holds the seed and
the settings, and always draws the same place. The exports are kept in sources/, and tools/village.py and tools/city.py turn them into data.
It works in Edge or Chrome, without a window, by way of Playwright: pip install playwright
"""
import argparse, asyncio, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA, SOURCES = os.path.join(ROOT, 'src', 'data'), os.path.join(ROOT, 'sources')
FOLDER = {'village': 'villages', 'city': 'cities'}
KEPT = {'Timbermill', 'Bright Mill'}                         # on Bano Fjord, which is no longer here; the plugin opens them for vaults that have it
slug = lambda name: re.sub(r"[ ']", '_', name.lower())       # as in src/maps.ts
load = lambda path: json.load(open(path, encoding='utf8'))


def on_the_maps():
    """Every settlement by name, with its link and the script that converts it."""
    found = {}
    for file in re.findall(r"from '\./data/([\w-]+\.json)'", open(os.path.join(ROOT, 'src', 'maps.ts'), encoding='utf8').read()):
        for town in (h['town'] for h in load(os.path.join(DATA, file)).get('hexes', []) if 'town' in h):
            name, link = town['name'], town.get('link', '')
            kind = re.match(r'https://watabou\.github\.io/(village|city)-generator/\?', link)
            if not kind or re.search(r'[<>:"/\\|?*]', name):
                print(f'{name}: left out, its link is not one of the Village or City Generator')
            elif name in found and found[name]['link'] != link:
                print(f'{name}: there are two places of this name, and only the first can open in 3D')
            else:
                found[name] = {'name': name, 'link': link, 'kind': kind.group(1), 'type': town.get('type', kind.group(1))}
    return found


def made():
    """The places that have data, by the path of their file."""
    return {os.path.join(DATA, f, n): load(os.path.join(DATA, f, n)) for f in FOLDER.values() if os.path.isdir(os.path.join(DATA, f)) for n in sorted(os.listdir(os.path.join(DATA, f)))}


# Both generators hand a finished export to window.saveAs; this keeps it instead of saving it.
CATCH = "window.__out=[];Object.defineProperty(window,'saveAs',{get(){return (b,n)=>{b.text().then(t=>window.__out.push([n,t]))}},set(){}});"
# The Village Generator exports only from its menu, so its script is given two handles on the way in: its classes and the open village.
HANDLES = [(r'(\w+)\["com\.watabou\.village\.JSONExporter"\]=(\w+);', r'\g<0>window.__classes=\1;'), (r'this\.view=new (\w+)\(this\.village\);', r'window.__scene=this;\g<0>')]
EXPORT = "()=>{__classes['com.watabou.village.JSONExporter'].export(__scene.village);__scene.view.exportSVG();__scene.loadPresetStyle('night');__scene.view.exportSVG()}"


async def fetch(places, done):
    """Calls done with each place and its exports as (ending, text), or with what went wrong."""
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        sys.exit('This needs Playwright: pip install playwright')
    async with async_playwright() as p:
        browser = None
        for channel in ('msedge', 'chrome', None):
            try:
                browser = await p.chromium.launch(channel=channel, headless=True)
                break
            except Exception:
                pass
        if not browser:
            sys.exit('Found neither Edge nor Chrome. This gets a browser: python -m playwright install chromium')
        context = await browser.new_context(viewport={'width': 1200, 'height': 900})
        await context.add_init_script(CATCH)
        await context.route(re.compile('googletagmanager|google-analytics'), lambda r: r.abort())

        async def village_script(route):
            text = await (await route.fetch()).text()
            for find, put in HANDLES:
                text = re.sub(find, put, text)
            await route.fulfill(body=text, content_type='text/javascript')
        await context.route('**/Village.js', village_script)
        gate = asyncio.Semaphore(4)

        async def page_of(link, count, run=None):
            async with gate:
                page = await context.new_page()
                try:
                    await page.goto(link, wait_until='load', timeout=40000)
                    if run:
                        await page.wait_for_function('window.__scene&&window.__classes', timeout=20000)
                        await page.evaluate(run)
                    await page.wait_for_function(f'window.__out.length>={count}', timeout=30000)
                    return [text for _, text in await page.evaluate('window.__out')]
                finally:
                    await page.close()

        async def one(place):
            try:
                if place['kind'] == 'village':
                    texts = await page_of(place['link'], 3, EXPORT)
                    data = next(t for t in texts if t.lstrip()[:1] == '{')
                    day, night = [t for t in texts if t is not data]
                    files = [('.json', data), ('.svg', day), (' (night).svg', night)]
                else:
                    data, svg = await asyncio.gather(*(page_of(f"{place['link']}&export={e}", 1) for e in ('json', 'svg')))
                    files = [('.json', data[0]), ('.svg', svg[0])]
                if 'features' not in json.loads(files[0][1]) or not all('<svg' in t[:500] for _, t in files[1:]):
                    raise ValueError('what came back is no village or city')
                return place, files, None
            except Exception as e:
                return place, None, str(e).strip().split('\n')[0]
        jobs = [asyncio.ensure_future(one(p)) for p in places]
        try:
            for job in asyncio.as_completed(jobs):
                done(*await job)
        finally:                                         # also when something stops it halfway, or it would wait for the pages for ever
            for job in jobs:
                job.cancel()
            await asyncio.gather(*jobs, return_exceptions=True)
            await browser.close()


def add(places):
    failed = []

    def done(place, files, wrong):
        name, base = place['name'], os.path.join(SOURCES, slug(place['name']))
        if not wrong:
            for ending, text in files:
                open(base + ending, 'w', encoding='utf8', newline='\n').write(text)
            r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', place['kind'] + '.py'), base + '.json', name, place['link']], capture_output=True, text=True, encoding='utf8', env={**os.environ, 'PYTHONIOENCODING': 'utf8'})
            wrong = (r.stderr.strip().split('\n')[-1] or 'the conversion stopped') if r.returncode else None
        print(f'{name}: FAILED, {wrong}' if wrong else r.stdout.strip(), flush=True)
        if wrong:
            failed.append(name)
    asyncio.run(fetch(places, done))
    if failed:
        sys.exit(f"\nNot done: {', '.join(failed)}. Try again, or export by hand as README.md tells.")


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument('names', nargs='*', help='places on the maps')
    ask.add_argument('--all', action='store_true', help='every place that is new or has changed')
    ask.add_argument('--prune', action='store_true', help='forget places that are on no map any more')
    a = ask.parse_args()
    places, have = on_the_maps(), made()
    links = {d['name']: d.get('link') for d in have.values()}
    state = lambda p: 'no 3D yet' if p['name'] not in links else 'in 3D' if links[p['name']] == p['link'] else 'in 3D, but its link has changed'
    gone = {path: d['name'] for path, d in have.items() if d['name'] not in places and d['name'] not in KEPT}
    if a.prune:
        for path, name in gone.items():
            os.remove(path)
            print(f'{name}: forgotten (its exports stay in sources/)')
        gone = {}
    known = {n.lower(): p for n, p in places.items()}
    unknown = [n for n in a.names if n.lower() not in known]
    if unknown:
        sys.exit(f"On no map: {', '.join(unknown)}. The maps have {', '.join(sorted(places))}.")
    wanted = {known[n.lower()]['name']: known[n.lower()] for n in a.names}
    if a.all:
        wanted.update({n: p for n, p in places.items() if state(p) != 'in 3D'})
    if wanted:
        add(list(wanted.values()))
    elif a.all:
        print('Every place on the maps opens in 3D already.')
    elif not a.prune:
        for p in sorted(places.values(), key=lambda p: (p['type'], p['name'])):
            print(f"{p['type']:8} {p['name']:20} {state(p)}")
        for name in gone.values():
            print(f"{'':8} {name:20} on no map any more (--prune forgets it)")
