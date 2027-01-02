# Hexcrawl Worldbuilder for Atlas VTT

*A community extension. It is not made, endorsed or supported by Atlas VTT or Atlas Online.*

Make a whole fantasy world of hexes with one button, and let your party travel it: hex by hex, with a clock, weather, rests, fog of war, random encounters and your own notes on the hexes. The world is a scene in [Atlas VTT](https://atlas-vtt.dev), so your players can see it and move their token on it, and one press turns it into a 3D map.

![The party on the road in 3D, with the way to a town](docs/images/map-3d.jpg)

## What it does

- **Makes worlds.** Small, medium or large, from 44 by 52 to 88 by 104 hexes, with coasts, mountains, rivers, roads, realms, towns, villages and dungeons, all named. Not the one you wanted? Roll another.
- **Worlds that grow.** Begin with one shard of a large world, and add the next in the direction your party is heading.
- **Pointy or flat tops.** You choose how the hexes stand in step 2 of making a world, and it keeps them: to have the other kind, make a new world. Maps of your own can have either, but all maps of one world need the same.
- **2D and 3D.** The world opens as a flat Atlas scene. Over it the GM has a dial with the day, the weather and the party's stamina, and a bar to rest, let hours pass or find a place. A move of the token can be counted as a journey, with terrain, roads, weather and encounters. "3D" lays a map with real mountains, trees, day, night and weather over it, for the GM. Without Atlas, both maps are in a tab of Obsidian. If you do not want 3D, or your computer is too weak for it, [choose **2D only**](docs/GUIDE.md#2d-only) for a world, and change that whenever you like.
- **Weather on both maps.** Storms, rain, snow, dust, fog and firestorms of every size and shape travel over the land, and a deep freeze turns lakes to ice the party can walk on as the party's clock runs. In 2D their hexes are tinted in the same colors as in 3D, so your players see a storm cross the land they have explored, and the dial tells you what is over the party or on its way.
- **Travel by the rules.** Pace, terrain, roads, stamina, forced marches and rests, for D&D 2024, D&D 2014 or a generic system, with every number yours to change. The party goes on foot, by ship or flying, or by [any means of travel you add](docs/GUIDE.md#means-of-travel), such as a giant turtle that covers 6 miles in 8 hours. Or free travel, without any of it.
- **Food and water**, if you want them counted: the party uses them up day by day, and you are [warned before they run out](docs/GUIDE.md#food-and-water).
- **A calendar of your own**, if you want one: your weekdays, months, moons and seasons, with [the date on the sky dial](docs/GUIDE.md#the-calendar).
- **Fog of war** that lifts as the party explores.
- **Parties as notes.** Each party is a note with its members and its hex. Bands of monsters can stand on the map too.
- **Rests and Exhaustion on the character sheets.** With [Fifth Edition Vault](https://github.com/gabrielegarulli/fifth-edition-vault), the party's rests and failed saves [go to its sheets](docs/GUIDE.md#character-sheets) once you say so, and Undo can take them back.
- **Notes on hexes.** Any note with the number of a hex belongs to it. Only what stands in a `> [!players]` callout is for the players.
- **Random encounters** from your own tables, or from encounters made in Atlas.
- **A travel log.** Each day of a journey is written into a note, with links to your places. What you add to it stays.
- **Dungeons ready to play.** Make any dungeon on the map with Atlas's own generator, as [a scene with walls, doors and lights](docs/GUIDE.md#dungeons), or open Watabou's drawing of it.
- **Towns in 3D.** Save two files of a village, town or city from Watabou's website, add them to the plugin, and walk through the place in 3D.
- **Maps of your own**, drawn in Watabou's Perilous Shores, with wild land grown around them.

## Install

You need Obsidian 1.7.2 or newer, on a computer. Atlas VTT 0.25 or newer is needed for scenes, tokens and online play; without it, you play in a tab, [in 2D or 3D](docs/GUIDE.md#without-atlas).

1. In Obsidian, open **Settings → Community plugins → Browse** and search for *Hexcrawl Worldbuilder for Atlas VTT*.
2. Press **Install**, then **Enable**.

If it is not listed there yet: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/Garull-Corp/hexcrawl-worldbuilder-for-atlas/releases/latest), put them in the folder `.obsidian/plugins/hexcrawl-worldbuilder-for-atlas` of your vault, restart Obsidian, and switch the plugin on under **Settings → Community plugins**.

## First steps

1. Press the snowy mountain in the ribbon on the left, or run the command **Generate a world**.
2. Look at the world it proposes. **Yes** keeps it, **No** makes another.
3. Choose hexes with a **pointy top** or a **flat top**, choose whether to play in **2D and 3D** or **2D only**, and press **Begin the journey**. The world opens as an Atlas scene, with a token for your party, or in a tab if you have no Atlas.
4. Drag the token to put the party somewhere, or press **3D** at the top and click a hex to see how long the way there takes, and to travel it. The tent at the bottom left lets time pass.
5. Choose your game system under **Settings → Hexcrawl Worldbuilder for Atlas VTT**.

![Choosing a world](docs/images/choose-world.jpg)

![The world as an Atlas scene, with the land the party has explored and the time its last step takes](docs/images/map-2d.jpg)

The [guide](docs/GUIDE.md) has everything else: [parties](docs/GUIDE.md#parties-as-notes), [notes on hexes](docs/GUIDE.md#notes-on-hexes), [encounters](docs/GUIDE.md#random-encounters), [travel](docs/GUIDE.md#travel-and-stamina), [weather](docs/GUIDE.md#weather) and [maps of your own](docs/GUIDE.md#your-own-maps).

## What it reads and writes

- **It looks through the whole vault** for notes with the number of a hex or a party among their properties, for the notes that can be members of a party, for tables of encounters, and for the PDF of a book an encounter names. Of the other notes it reads names and properties only, since any of these may lie in any folder.
- **It writes** the notes of your parties (their properties only), the three properties `hex`, `marker` and `marker-shown` of notes you link to a hex, new notes when you ask for them, a [travel log](docs/GUIDE.md#the-travel-log) for each journey unless you switch it off, and its own scenes and pictures in Atlas. It never touches other scenes. With Fifth Edition Vault it can ask that plugin to write [rests and Exhaustion](docs/GUIDE.md#character-sheets) to the sheets of your characters, each time only after you have agreed. The scene of a dungeon is made by Atlas itself, when you ask for it.
- **It keeps** worlds, journeys and settings in its own `data.json`, inside your vault.
- **It can keep villages, towns and cities** that you add files of, to open them in 3D. It first tells how much room each takes, 20 to 170 KB in those measured, and saves nothing until you agree. They lie in the folder `places` of the plugin's own folder, inside your vault, and the settings list and remove them.
- **It can keep the finished land** of the 3D map, so that it opens faster. It asks first. The land then lies in Obsidian's own storage on your computer, outside the vault, and the settings show how much it is and remove it.
- **It steps into Atlas VTT and into how Obsidian opens a scene**, where neither has a call for it: to lay the 3D map over a scene, to open scenes in the map tab that is there already, and to open Atlas's dungeon generator. It undoes this when it is switched off.

## Network

The plugin sends nothing and loads nothing: worlds are made on your computer, there is no account, no telemetry and no advertising. Atlas VTT 0.25 or newer lists the plugin in its updates window and looks for new versions of it on GitHub, unless you switch that off in Atlas's own settings. The plugin has links that open in your browser when you press them:

- `watabou.github.io` and `watabou.itch.io`: Watabou's drawings of the towns, villages and dungeons on your map, and the tool for drawing maps of your own. Such a link holds the name of the place, its size and a seed. For a 3D map of a place you save two files there yourself. The plugin only reads the files you choose, on your computer.
- `azgaar.github.io` and `github.com`: the generator the worlds come from, and its licence.

`json-schema.org` stands in the code as the name of a format, in a library, and is never opened.

## Help

Something wrong, or an idea? [Open an issue](https://github.com/Garull-Corp/hexcrawl-worldbuilder-for-atlas/issues), and say which versions of Obsidian, Atlas VTT and this plugin you have.

To work on the plugin itself, see [docs/DEVELOPING.md](docs/DEVELOPING.md).

## Credits

- [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) by Max Haniyeu (Azgaar), MIT licence: every generated world begins there. Its licence is in `src/azgaar/LICENSE.txt`.
- [Perilous Shores](https://watabou.itch.io/perilous-shores) by Watabou (Oleg Dolya): the style in which all hexes are filled in, and the maps of your own. Towns, villages and dungeons link to Watabou's [Medieval Fantasy City Generator](https://watabou.itch.io/medieval-fantasy-city-generator), [Village Generator](https://watabou.itch.io/village-generator) and [One Page Dungeon](https://watabou.itch.io/one-page-dungeon).
- [three.js](https://threejs.org), [D3](https://d3js.org), [Zod](https://zod.dev), Alea, Delaunator, Lineclip and Polylabel, under their open licences.
- The typefaces Alegreya Sans, Neucha and Share Tech Mono, under the [SIL Open Font License](https://openfontlicense.org).

MIT licence, see [LICENSE](LICENSE).
