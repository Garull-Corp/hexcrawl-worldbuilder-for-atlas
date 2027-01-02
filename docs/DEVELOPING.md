# Working on the plugin

Vite, TypeScript and three.js. The same map runs in two places: in the Obsidian plugin, and on a web page that has no vault and is only for trying the map quickly.

```
npm install
npm run dev                  # the web page, at http://localhost:5173
npm run build                # the plugin: main.js, styles.css and manifest.json in dist/
npm run deploy -- <vault>    # builds, and copies them into a vault; or set OBSIDIAN_VAULT_PATH
npm run build:web            # the web page, in dist-web/
```

After a deploy, switch the plugin off and on under Settings → Community plugins, or restart Obsidian.

## Checks

```
npm run typecheck
npm run lint         # the rules of Obsidian's community directory, its warnings as errors too
npm test             # the generated land is the same as ever
npm run preflight    # after a build: the manifest, the versions and the bundle, as the directory checks them
```

`.github/workflows/plugin-ci.yml` runs them all for each pull request.

## A release

1. Set the version in `manifest.json`, `package.json` and `package-lock.json`, and add it to `versions.json` with the oldest Obsidian it runs on.
2. Write `docs/releases/<version>.md`. Its pictures lie in `docs/images/` and are linked as `../images/<name>`.
3. `npm run changelog` writes `CHANGELOG.md` from those notes, with today's date for the new release; correct it by hand if it comes out on another day. It goes into the plugin, and Atlas's updates window shows it. Preflight fails when it is not up to date.
4. On GitHub, run "Prepare Plugin Release" with that version, from `release-<version>`, which must hold all of `main`. It makes a draft with the three files and those notes.
5. Read the draft and publish it. The tag is the version alone, without a `v`: Obsidian looks it up that way.
6. Only then merge the release branch into `main`. Obsidian and Atlas look there for the newest version, and would offer one that cannot be installed yet.

## Where things are

| Where | What |
| --- | --- |
| `src/index.ts` | `mountHexcrawl(element, { maps, name, rules, village, city })` puts the map in any page; `dispose()` takes it out again. Only `maps` is needed. With a last argument of `{ player: true }`, or `?player` in the address, the settings leave out what only the GM needs, and dungeons have no link to their map; that hides controls and guards nothing |
| `src/generator/` | the land: hexes, sheets, terrain, canyons, trees and houses. No DOM and no three.js, so it also runs in a worker |
| `src/generator/hex.ts` | the sums with hexes, for both kinds. See [Pointy and flat tops](#pointy-and-flat-tops) |
| `src/generator/keeper.ts`, `src/generator/book.ts` | [kept land](#kept-land): finished sheets packed and brought back, and the database they lie in |
| `src/generator/extract.ts` | reads a map from Watabou's two exports, for the plugin. It gives the same as `tools/extract.py`, which makes the maps the tests use: change both together, `npm test` compares them |
| `src/generator/settle.ts`, `src/generator/settle-worker.ts` | read a village or city from Watabou's two exports, for the plugin, off the page's thread. They give the same as `tools/village.py` and `tools/city.py`: change both together, `npm test` compares them |
| `src/obsidian/added.ts` | the places a GM added to open in 3D: their files in the vault, and the window that adds one |
| `src/start/` | the web page's start: the button, the worlds kept in this browser, and the steps a new one is built in |
| `src/generator/chart.ts` | turns a world of Azgaar's into hexes |
| `src/maps.ts` | two drawn maps, Galadran Shore and Strand Of Illusions. No page shows them: the tests grow land around them |
| `src/map/` | the drawing: scene, camera, travel, panels, and the places that open in 3D: `village.ts` and `city.ts`, with their rivers and seas from `water.ts` |
| `src/map/art.ts` | the art styles (`classic`, `parchment`, `shadow`), their 2D/3D palettes and daylight curves. Changing them touches nothing in `src/generator/`, so kept land and journeys stay intact. No DOM and no three.js |
| `src/map/flat.ts` | a generated world drawn flat, whole, small or in pieces: the second step of a new world, its Atlas scene, and the 2D map without Atlas |
| `src/map/viewer.ts`, `src/map/plates.ts` | the 2D map where there is no Atlas: pan, zoom, the party's flag, fog, weather and tools. See [2D without Atlas](#2d-without-atlas). The second has the sums of what is looked at and which pieces are drawn for it |
| `src/map/flatmap.ts`, `src/map/clockbar.ts` | a journey on the flat map without any 3D land, and the GM's dial and bar over it, in Atlas and without |
| `src/map/sides.ts` | a world in 2D or in 3D, with the two buttons between them: in the plugin's tab and on the website |
| `src/map/overcast.ts`, `src/map/tint.ts`, `src/map/fog.ts` | the weather over the flat map as drawings, and the fog as Atlas takes it |
| `src/map/over.css` | how "2D" and "3D", the dial, the bar and the cards lie over a flat map. Imported before `hexcrawl.css`, which has the last word |
| `src/map/tone.ts` | mixes colours as three.js does, for the dial, which has to do without it |
| `src/map/detail.ts` | what two switches turn on. "Fine detail": surfaces with relief, made when the page loads. Off at first on phones. "Soft shadows": ambient occlusion, the soft shade where things meet the ground. On at first everywhere |
| `src/map/quality.ts` | [automatic quality](#speed): when to draw less sharply, and when sharply again. No DOM and no three.js |
| `src/map/readout.ts` | the hidden [performance readout](#speed) |
| `src/map/idle.ts` | [drawing less at rest](#speed): when a frame may be left out. No DOM and no three.js |
| `src/map/slices.ts` | long work done [a little at a time](#speed), and waiting for the graphics card without stopping the page. No three.js |
| `src/map/dial.ts` | the sky dial: sun, moon, the number of the day and the weather over the party, coloured from the same light as the land. `clock.ts` does its sums, and those of travel and rest |
| `src/map/daylight.ts` | the light of each hour. The 3D map lights the land with it, and the dial of either map takes its colours from it. No DOM |
| `src/map/dungeons.ts` | what a dungeon can be opened with, Atlas's generator or Watabou's map, for the card of either map. No DOM |
| `src/map/places.ts` | the list of places the party has explored, for the bar of either map, and the middle of a region. No three.js |
| `src/map/rules.ts` | the rules of travel, the list of what a party can travel by, and what the map says of them, what each may be, and the [game systems](GUIDE.md#game-systems). The 2024 ones count where nobody sets any. Also miles and kilometres |
| `src/map/travelbar.ts` | what the travel bar shows of how the party travels: its button, the rows of its menu, and where the arrow keys lead in one. No three.js |
| `src/map/rings.ts` | in what order the sheets are made, and how many rings round the party they are enough for. No DOM and no three.js |
| `src/map/charting.ts` | makes the sheets one after another, and takes what is asked for later. A sheet that fails keeps its place and holds up the rest until it is tried again |
| `src/map/ribbon.ts` | the banner under it, which names the city, town, village, point of interest or region the party is in, and grows for a long name |
| `src/map/strip.ts` | the stamina bar: a strip under the banner, along its lower edge |
| `src/map/perch.ts` | where the tag and the card of a hex stand: beside their hex, and clear of the panels |
| `src/map/weather.ts` | the weather: where fronts form, their outlines, how they travel and when they die, and what the party sees and feels of them. See [Weather](#weather). No DOM and no three.js |
| `src/map/omen.ts` | the weather of one journey, the land as it feels it, the ice, and the words for all of it. The 3D map and the flat one both ask here, so that they always agree |
| `src/map/travel.ts` | a journey: the hours into a hex, the quickest way, what is told of it, and what stops it. The 3D map and the flat one both travel by it, and each only says what it does meanwhile. No DOM and no three.js |
| `src/map/passing.ts` | how the hours go by on the 3D map, watched or skipped. It only shows them; `travel.ts` and `clock.ts` say what they bring. No DOM and no three.js |
| `src/map/sky.ts` | its looks: clouds with depth, rain, snow, dust, fog, lightning, and the shade they cast. `smoke.ts` does chimneys and molten rock |
| `src/data/` | made by the scripts in `tools/` from the exports in `sources/`; not edited by hand |
| `src/map/markup.ts` | the only place that puts markup into the page. It lets through a fixed list of elements, and `esc` is for every name that comes from a map or a note |
| `src/azgaar/` | Azgaar's generator, in a worker of its own. `generator.worker.js` is made by `tools/azgaar/build.mjs`, not edited by hand |
| `src/party/` | the parties, their journeys, the notes on hexes and the encounters, as far as the map knows of them, and their panels |
| `src/obsidian/` | the plugin: its tab, settings and typefaces, what undoes Obsidian's own styles, and the ties to the vault and to Atlas |
| `src/web/` | what the web page needs in place of Obsidian, and `both.ts`, which shows a world in `sides.ts` and fetches the 3D map when it is first asked for |

Obsidian styles common class names such as `.card`, so the map's own should be uncommon.

## How the plugin is tied to Atlas

`src/map/bridge.ts` is what the map offers to whoever mounts it, and `src/obsidian/atlas.ts` ties it to Atlas. `src/obsidian/dungeons.ts` opens Atlas's dungeon generator through the store of its view, for which Atlas has no call yet, and remembers the scenes. `src/map/flatmap.ts` answers in place of the 3D map while a generated world is in 2D, and `src/map/clockbar.ts` is the GM's dial and bar over it. They are the 3D map's own, with the same ids and styles, and `over.css` only says where they stand between Atlas's controls, which `below` in `atlas.ts` measures. `src/map/fog.ts` makes its fog. Rests, waits and journeys come from the same sums on both maps, in `src/map/clock.ts`, `src/map/travel.ts` and `src/party/encounters.ts`; keep them there. A world can be played in 2D only: its id is then in `plain` in `data.json`, and not in its chart, for the land is the same. `show`, `raise` and `bare` in `atlas.ts` ask `plain` before any 3D map, and so does `tab` in `plugin.ts`, so ask there too before you start one from a new place. `src/obsidian/skies.ts` puts the weather into the scene, as drawings that `src/map/tint.ts` makes of the hexes: what lies on unexplored land is drawn apart and hidden, because Atlas sends online players the whole of a drawing that is only partly under fog. Where Atlas's plugin API has no call for something (which scene is in front, changing its picture, its camera), that file reaches into Atlas itself, so check it after a large Atlas update. `src/obsidian/onetab.ts` steps into Obsidian's own way of opening a file, so check it after a large Obsidian update.

| Files | What |
| --- | --- |
| `src/party/roster.ts`, `src/obsidian/notes.ts`, `src/party/roster-panel.ts` | parties as notes: what the map needs to know of them, how they are kept, and their window |
| `src/party/hexnotes.ts`, `src/obsidian/hexes.ts`, `src/party/hexnotes-panel.ts` | notes on hexes. The first holds the two functions that give anything out to players: `shownOn` for markers and `halves` for text |
| `src/party/encounters.ts`, `src/obsidian/encounters.ts`, `src/party/encounters-panel.ts` | random encounters: the checks and the tables, where they lie in the vault, and the card |
| `src/party/log.ts`, `src/obsidian/logs.ts` | the travel log. What happens is kept in `State.log`, which only grows, so a step of Undo holds no more than its length. `update` brings a note in line with it: every box ends in a comment with its day, until when it goes (the computer's clock) and a sum of its text, by which a box the GM has changed is told apart. The second file finds and writes the notes |
| `src/party/supplies.ts`, `src/map/larder.ts` | food and water. Whatever moves the party's clock on calls `consume` first, in both maps. The second file is the menu, the same in both |
| `src/party/calendar.ts`, `src/map/almanac.ts` | the calendar. The journey only counts days; the first file says which date that is, and the second is the menu, the same in both maps. It belongs to the world: whoever mounts a map hands it an `Almanac`, which keeps it in `calendars` in `data.json` or in the browser. Wherever a day is told to somebody, use `dayTold` or `dayNamed` |
| `src/party/sheets.ts`, `src/obsidian/sheets.ts` | rests and failed saves for the character sheets. Both maps note them in a `Tally`, which offers them once when the party stops, and keeps the way back by the step of Undo. The second file finds the plugin that keeps the sheets, `fifth-edition-vault` or `my-dnd-vault`, by its `api` of version 1, and holds the two windows. That api is described in the `SheetApi` of that plugin; what a rest does is decided there, never here |
| `src/obsidian/updates.ts` | signs in to Atlas's updates window, with the release notes from `CHANGELOG.md` |
| `src/obsidian/vault.ts` | the only file that lists the whole vault, which the directory remarks on |

## 2D without Atlas

`mountFlat` in `src/map/viewer.ts` fills any element with the 2D map of a chart. The website and the plugin's tab both use it, through `src/map/sides.ts`, and it knows nothing of either. It takes the same `Bridge` as the 3D map, so encounters, the travel log, character sheets and the followed party come to it as they come there.

- **In the plugin** its home is `'sheet'` in `atlas.ts`. Only one map is alive at a time, for all of them write the same journey: `leave` puts the scene's own flat map away when the tab shows a map, and `claim` closes the tab once the GM is in the scene. `flats` in `data.json` has the worlds that were last seen in 2D there.

- **No three.js on the website's 2D page.** Nothing that `src/main.ts` imports may lead to it but the `import()` in `src/web/both.ts`; `test/viewer.test.ts` follows the imports. So `daylight.ts` gives plain numbers, and `sunlit` in `sky.ts` makes three.js's own of them.
- **Pieces.** The whole picture of a large world takes 320 MB, so it is never made there. A small one of at most 4 million pixels (2.5 on a phone) shows all of it, and `platesOf` in `flat.ts` draws sharp pieces of 512 by 512 pixels of what is on screen, in about 3 ms each. `draw` leaves out what lies outside the piece: whatever you add to it has to say how far it reaches from its hex, or it is cut off at the edge of a piece.
- **The layers** over it are paths drawn anew for each frame that changes: the weather of `overcast.ts`, the fog along `ringsOf` the explored hexes, and the flag.

## Making a world

1. `src/azgaar/make.ts` has Azgaar's generator make coasts, heights, climate, rivers, peoples, realms, towns and roads. It chooses the shape of the land and tries again if most of it would be sea.
2. `chartOf` in `src/generator/chart.ts` reads from that what every hex is. Climate decides the ground, the woods and which kinds of country there may be; the highest land becomes mountains; rivers are laid along hex edges near their course, roads from hex to hex by Azgaar's own where there are any. Dungeons are Azgaar's ruins, caves and the like, and more of our own where there are few. In a smaller world some of Azgaar's are left out.
3. The 3D map draws the sheets with the same code as every other land, and shows them [in rings](#rings) from the party outward.

The chart itself is saved, so a later change to `chart.ts` or a newer Azgaar leaves worlds already made as they are.

`node tools/azgaar/build.mjs` fetches Azgaar's source at the commit it names and makes `src/azgaar/generator.worker.js` again: only the part that makes worlds, without its page. The packages it stands on are in `package.json`, at the versions Azgaar uses. To take a newer version, change the commit there, run it, then `npm test`.

## The size of a world

A continent is 2, 3 or 4 sheets each way. Its size is part of its `Lattice`, beside the kind of its hexes, so there are six of them and no size that is switched: Obsidian can have worlds of different sizes open at once.

- `latticeOf(chart or map)` gives the right one. `L.frame` has its first and last sheet, `L.onContinent` and `L.limit` tell which sheets there are, and `L.offshore` how far out a place lies. Never take a number of sheets or hexes for granted: ask `L`.
- The large frame lies round the sheet 0,0, for the first drawn map lies there. The smaller ones begin at it.
- Textures with a texel for every hex are `SPAN` wide, and `cornerOf(L)` in `src/map/rings.ts` says where the hex 0,0 lies in them, in the shaders too.
- A world of shards is a large chart with two more fields: `realms`, one letter for each hex, and `open`, the letters of the realms that are open. `src/generator/shards.ts` holds all its rules. Charts without them are open everywhere, and nothing saved before changes.
  - The chart is always whole, and so are the sheets made from it: what is not open is left out only where hexes are shown. Ask `openIn(chart)`, or `lies` in the 3D map's `Land`, the plugin and `Ways`, before you show, count or enter a hex. Leave closed hexes in whatever makes land, or what is there would change when a shard is added.
  - `sheetsOpen` in `src/map/rings.ts` says which sheets to make. It takes the land beside an open coast too, for a coast is matched to what was made before it.
- The size is saved as `size: 'small'` or `'medium'` with the chart. Where there is none it is large, so nothing saved before changes. `endingOf` puts it into the id of a world and of its kept land.
- Azgaar is asked for 10,000 points in every size. With fewer, his shapes of land fill the whole map and there is hardly any sea. Towns, realms, cities and the limit of dungeons follow the area (`shareOf`). Weather does so by itself, for every square of the sky has the same chance.
- `test/sizes.test.ts` holds what a large world was before there was a choice.

## Pointy and flat tops

Land is grown in one frame, whose hexes have a pointy top, and everything in the generator and in the scene counts in that. A world with flat tops is the same kind of land, turned a quarter on its way out.

- `latticeOf(chart or map)` in `src/generator/hex.ts` gives the `Lattice` of a world. `POINTY` and `FLATTOP` are the large ones, which drawn maps use. Whatever goes from a place to a hex, or to a neighbor or a number, asks it. A function that needs one takes it first, as `L`.
- `L.toMap(x, z)` turns a place or a direction of the land to the map, where x runs east and y south, and `L.fromMap(x, y)` turns it back. Anything that says north, or is laid out on the picture, goes through them. Nothing is mirrored.
- With flat tops it is the even rows of the land that lie half a hex further on, not the odd ones (`odd`), and the numbers are turned too: the column is counted along the land's rows.
- `flatOf(L)` in `src/map/bridge.ts` is where a place lies on the picture of a scene. Its first hex is flush with the corner, as in Atlas's grid, which is why the type of that grid must not change.
- The kind is saved as `tops: 'flat'` with the chart or the map. Where there is none, it is pointy, so nothing saved before changes. The id of a generated world with flat tops ends in `-flat`.

`test/maps/` has a map of each kind, made by `tools/extract.py` from the exports in `sources/`, and `test/hex.test.ts` holds the sums to both.

## Journeys

A journey is saved as a seed and a list of charted sheets, and the land is grown again from them. Changing the generator therefore changes the land under journeys already begun, which is what `npm test` watches for. So does growing the sheets in another order: `inOrder` in `src/map/rings.ts` sees to it that the saved ones come first, as they were saved. The continent of a generated world is the exception: its chart says what every hex is, so its sheets come in the order the rings need, and only its coasts keep theirs. When a sheet fails, the map says so and offers to try again. The journey keeps it, later sheets wait for it, and the generator first goes back to the world as it was (`mark` in `src/generator/world.ts`), or the names and roads the failed try had taken would make it other land.

Of the weather nothing is saved but the party's `sky` seed: it follows from that and the clock. Changing `weather.ts` changes the weather of journeys already begun.

## Weather

Everything about a front is a sum over its age, from numbers drawn at its birth. Nothing is worked out step by step, and nothing knows where the party is: undo, reloads and other devices depend on the first, and the game on the second.

- `bear` draws what one square of the world brings forth in three hours. Size, shape, path, speed and duration are drawn apart. A storm in its rain, and the two halves of a split, are fronts of their own with the same path and the same `kin`. What they will do is settled at birth.
- **One sum for the outline.** `deep` says how deep a spot lies in a front, 0 in its middle and 1 on its outline. The tint, the dial, the forecast and the culling all ask it. The shader in `sky.ts` has the same sum under the same name: change both, or clouds and tinted hexes drift apart.
- A front is always felt in the whole hex its middle is in, so one of a single hex never falls between three. `reach` and `feltAt` both see to it, and must agree hex for hex.
- **The land** (`groundOf` in `omen.ts`) is only what is known from the start: all of a generated world, and the drawn maps of the others. Never use land as it is charted, or the weather would change with it.
- **How much there is** hangs on the chances in `bear`. `test/weather-amount.test.ts` holds the average for a party that stays put at 5 to 12 hours in a hundred.
- `LONGEST` is how far back births are looked for. Nothing may live longer.
- **Ice** is water under a front of the kind `frost` (`frozen`, `iceOver`), whatever else is felt there. `wet()` in `hexcrawl.ts` is false for it, so to travel it is land. `State.ice` says that the party walked onto it; without that, a map that is opened again would take a party on thawed water for one whose land has changed, and put it ashore.
- `State.braved` has the `kin` of the storms that have already stopped the journey.

## Rings

Land is made a sheet of 22 by 26 hexes at a time, and shown a ring of hexes at a time round the place where the party stood when the map opened.

- `src/map/rings.ts` has the sums: how many hexes away each sheet begins, in what order to make them, and how many rings are complete while some are still to come. A coast is matched to the land beside it, so it waits for the sheets of the continent that it touches.
- In `hexcrawl.ts`, `LAND` has every hex that is made and `HEXES` only those that are shown. `exists()` asks `HEXES`, so travel, labels, markers and the cut edge know nothing of land that is still waiting. `spread` shows the next ring; `arrived` refreshes the lists and labels once the rings have come as far as they can.
- The green channel of the fog texture says which hexes are on the map, and how far each has come up: 0 is not there, 1 to 255 is the second in which it rises and fades in from the color of the table (`rising`, `up` and `below`). The shaders leave out the ground, water and roads of hexes that are not there, and put away what stands on them. The sea does not rise, for one sheet of it lies under many hexes.
- `complete` is set once all rings are up, or a sheet has failed. Until then `extra()` keeps fine detail, soft shadows, weather and automatic quality off, whatever `S` says. What is saved does not change. Where the weather is follows from the clock, so the rules and the dial ask it at any time.
- A phone asks only for the sheets around the party, and for more as it travels.

## Kept land

Once somebody has agreed to it, finished sheets are kept in IndexedDB (`hexcrawl-land`), which in Obsidian is in the app's data folder and outside the vault. The seed stays the truth: whatever cannot be used is made again.

- `src/generator/keeper.ts` stands between the worker and the workshop. `freeze` packs a sheet with the rims that later ones are matched to, `thaw` unpacks it. A kept sheet is not built again but still planned again (`take` in `workshop.ts`), because that is what takes names and carries on roads. If the plan comes to other hexes, the sheet is thrown away.
- Sheets are matched to those before them, so they come back in the order they were made in, whatever the page asks for first. In a generated world that order depends on where the party stood. Where the log and the journey disagree on the order of grown sheets, the log is cut there, and so it is at a damaged sheet: what came after was matched to it.
- `src/generator/book.ts` has the database. A journey's row (`trips`) says whether its land is kept and in what order; `sheets` has the land. Both are written in one transaction, and only if the row is still as the writer knows it, so a second window or a removal in the settings stops the writing and spoils nothing.
- `LAND` from `virtual:land` is a fingerprint of the generator's source, made by `tools/land.mjs` at build time. With the maps and the seed it says what land was made from, and land of another mark is thrown away. Nobody has to raise a number, and even a changed comment in `src/generator/` has everybody's land made once more. A new file that decides how land looks and lies elsewhere must be added there.
- The larger pictures stay packed until someone looks closely: open them with `opened()`.
- A sheet takes the whole thread of the worker, so the next one waits until the last is written.

## Speed

- A village or city is built when it is first opened, behind the mist. `village.ts` and `city.ts` do it in slices of about 16 ms and have the ground painted in portions, so that the page goes on meanwhile. Longer loops there need an `await breath()`, and more painting an `await settle()`. The order in which they draw random numbers decides how a place looks, so keep it.
- At rest `frame()` leaves out most frames (`idle.ts`). Whatever moves of itself has to keep it awake, or it moves at 20 frames a second, 30 where rain falls close by: add it to `astir()`, or call `idle.wake()`, as `light()` does for everything that runs with the clock. Water, clouds, smoke, rain and lightning do not count. Frames at rest are not told to the automatic quality, which would take them for a slow device.
- Shift+P shows the performance readout; on the web page `?perf` opens it at once. The card's times are a guide: at rest it runs slower to save power, and then every part seems to take longer. Compare them within one view.

## Villages, towns and cities in 3D

A settlement on the maps that has data here gets a button that opens it in 3D. One command fetches and converts them, by the links the maps
already hold:

```
pip install playwright                          # once; it works in the Edge or Chrome you have
python tools/places.py                          # what is on the maps, and what opens in 3D already
python tools/places.py Stormforge "Raven Road"  # these
python tools/places.py --all                    # every place that is new, or whose link has changed
python tools/places.py --prune                  # forgets the places that are on no map any more
```

After changing a map, run `tools/extract.py` for it, then `--prune` and `--all`. `--prune` leaves Timbermill and Bright Mill alone, though their map is no longer here.

- A link holds a seed and settings and always draws the same place. The exports are kept in `sources/`, and `tools/village.py` and `tools/city.py`
  turn them into `src/data/villages/` and `src/data/cities/`. Each place is fetched by the page only when somebody opens it.
- Both the JSON and the drawing are needed. The JSON has the houses, roads and water. Only the drawing tells the roofs, doors and lamps of a village, and
  where a city's wall stands, where its towers and gates are, and which buildings are the castle and the churches.
- Heights, windows, trees, boats and market stalls are ours, grown from the name, so a place looks the same each time.
- Dungeons have no 3D view.
- In the plugin a GM adds places without any of these tools: `adds` of `Land` puts "Add 3D map" on the card of a hex, and `added.ts` has the rest. A place is known by its world and its link, and lies in `places/` in the plugin's folder, with `list.json` beside it. It is not in `data.json`, which is written whole at every step of a party.
- `settle.ts` refuses a `.json` and `.svg` that do not belong together: too few roofs are found in a village's drawing, or too few corners of houses in a city's. In those tried, 87% of a city's houses are found in its own drawing and under 9% in another's.
- A change to `settle.ts` does not have kept land made again: `tools/land.mjs` leaves it out.

The Village Generator can only export from its menu, so the command reaches into its script. Should a new version of it stop that from working, export by
hand: `raven_road.json`, `raven_road.svg` and, in the night style, `raven_road (night).svg` into `sources/`, then
`python tools/village.py sources/raven_road.json "Raven Road" "<its link>"`. For towns and cities, add `&export=json` and `&export=svg` to the link and use `tools/city.py`.
