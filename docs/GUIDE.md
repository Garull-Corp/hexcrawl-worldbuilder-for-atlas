# Guide

Everything the plugin does, in detail. To begin, the [README](../README.md) is enough.

## Generated worlds

"Generate a world" builds a continent from nothing but a random number, in [one of three sizes](#the-size-of-a-world). It goes in steps, and each waits to be agreed on:

1. **World**: a world is proposed as a map with its realms and capitals. A popup asks "Are you happy with this world?": yes goes on, no makes another. The size is chosen here too, or a [shard](#a-world-that-grows-by-shards) to begin with. The last six can be gone back to.
2. **Hexes**: the world is filled in with hexes, with a pointy or a [flat top](#pointy-and-flat-tops), and you choose its **art style** (**Classic**, **Parchment & Ink**, or **Shadow & Slate**) and whether to play it in 2D and 3D or in [2D only](#2d-only). From here you can still go back to the world.
3. **Journey**: only now is the world kept, and [its Atlas scene](#generated-worlds-in-2d-and-3d) opens in 2D.

It is made on your computer, by a part of [Azgaar's Fantasy Map Generator](https://azgaar.github.io/Fantasy-Map-Generator/) inside the plugin; nothing is sent anywhere. Past the edge of the continent one more ring of sheets grows, which closes the land off with sea. A world that was made stays as it is, whatever a later version of the plugin would make.

### The size of a world

| | Hexes, with a pointy top | Miles, at 6 to a hex | Towns and villages, about | Realms, up to | Picture in 2D, in pixels |
| --- | --- | --- | --- | --- | --- |
| Small | 44 by 52 | 265 by 270 | 33 | 2 | 4450 by 4533 |
| Medium | 66 by 78 | 400 by 405 | 73 | 5 | 6650 by 6784 |
| Large | 88 by 104 | 530 by 540 | 130 | 9 | 8850 by 9036 |

- Large is chosen at first. Choose another size in step 1, and a new world of that size is proposed. The map is drawn to its size, so the same world cannot be had in another one.
- A world keeps its size. Worlds made before there was a choice are large.
- Settlements, dungeons and weather are about as dense in each.
- In a small or a medium world the numbers of the hexes begin at 0000 in the north-west corner. In a large one they begin further in, and those to the north and west of that are below zero.
- A smaller world is there sooner in 3D: see [how the 3D map fills in](#how-the-3d-map-fills-in).
- Maps of your own always make a large continent.
- The fourth choice, **Shard**, is a large world that begins with one piece of it: see [a world that grows by shards](#a-world-that-grows-by-shards).

### A world that grows by shards

Choose **Shard** in step 1 to begin with one region and add the others as the campaign goes on. All of a large world is made at once, but only its first shard is on the map. The rest is blank paper in 2D and is not there at all in 3D.

- A shard is a realm with the sea around it. The first is the one where the journey begins. If that has fewer than 200 hexes of land, no city or fewer than two dungeons, neighboring realms are joined to it until it has them.
- **Add shard** opens one more. In 2D the button is in the bar at the bottom left, in 3D in the GM panel. Players do not have it.
- Choose a direction, seen from the realm the party is in. Only those with a shard to open are shown. If two lie the same way, the one with the longer border opens first, and the other after it.
- When every realm beside the party's own is open, the directions count from all the open land. That is also how land across the sea is reached, so in the end every shard can be opened. Then the button is gone.
- The plugin asks once more before it adds a shard, for it cannot be taken away again.
- Nothing that was there changes: land, hex numbers, notes, tokens, drawings, fog and the journey stay as they are. Rivers, roads and coasts run on across the join. In 2D the picture is drawn again, and in 3D the map fills in again from the party outward.
- It is the same world in whatever order you open the shards. Only the coast beyond the edge of the continent can come out a little differently in 3D, as it does in any world.
- The party cannot go to land that is not open, and neither its name nor its towns are shown anywhere. The start page tells only of the first shard too.
- A world that was made whole stays whole, and a world of shards cannot grow past a large one.

## Pointy and flat tops

The hexes of a world have a pointy top or a flat one, as with the two kinds of hex grid in Atlas. A generated world is asked for it in step 2, where both can be looked at; for maps of your own the files say it.

- It is the same land either way: the same coasts, realms and towns at the same places, as near as the other hexes allow.
- A world keeps the kind it was made with. To have the other one, generate a new world and choose it there.
- With a flat top the two numbers of hexes change places, so that a large continent is 104 by 88 instead of 88 by 104, and a column with an odd number lies half a hex lower than its neighbors. With a pointy top, a row with an odd number lies half a hex further right. The number of a hex is its column and then its row in both.
- The grid of its Atlas scene has the same type, and has to keep it. If you choose another type in Atlas, the plugin puts it back and tells you so: party, fog and numbers go by the hexes on the picture.

## Your own maps

The plugin starts with the page where a world is [generated](#generated-worlds). "Use maps of your own" there, "Maps of your own" in its settings or the command "Add or change maps" opens a window that takes from one to sixteen maps:

1. Open Perilous Shores at the right size, with hexes that have [a pointy top](https://watabou.github.io/perilous-shores/?w=1800&h=1800&hexes=1), 22 by 26 of them, or [a flat top](https://watabou.github.io/perilous-shores/?w=1800&h=1800&hexes=2), 26 by 22. Right-click the map and choose "New region" until there is one you like. Keep the default style.
2. Right-click again and choose "Save", which gives a `.json`, then "Export as", "SVG". Both are needed: only the drawing has the rivers, roads and forests as they are drawn.
3. Add the files of all maps at once. They are paired by name.

- All maps of one world need the same kind of hexes, [pointy or flat](#pointy-and-flat-tops). The first map decides, and one of the other kind is not taken in. Maps whose hexes stand at another angle are not supported.
- Each map gets a square on a continent of 4 by 4, from A1 in the north-west to D4 in the south-east. The first map is at C4, or at C3 with flat tops, and journeys begin there. Squares without a map become wild land.
- A map that is added, moved or removed changes the land around it, also where parties have been.
- Each first map has journeys of its own, one for every [party](#parties-as-notes) and one for no party. With another one first, the old journeys wait until their map is first again.
- The maps, the name of the world, the rules and the journeys are in the plugin's `data.json`, so they belong to the vault. Three maps are about 230 KB, and each generated world adds about 140 KB.
- Towns link to Watabou's drawing of them. That opens in your browser. With two files of it a place [opens in 3D](#villages-towns-and-cities-in-3d) too.

## Villages, towns and cities in 3D

Watabou's generators draw every village, town and city. "Open town map" on the card of its hex shows the drawing in your browser. With two files of that drawing the place opens in 3D in the plugin. This works in generated worlds and on maps of your own.

1. In the 3D map, choose the hex and press "Add 3D map". Only the GM has this button.
2. Save the two files, as the window tells you. For a town or city there is a link for each. For a village, open its drawing, right-click it and choose "Export as", "JSON", then the same with "SVG". Change nothing about the drawing first.
3. Press "Add files" and choose both.
4. The plugin reads them and tells how much room the place takes in your vault, where it is kept and how to remove it. Nothing is saved until you press "Add". Then the place opens, and "Open town map" opens it from then on.

- The plugin never goes online for this. The links open in your browser, and the files are read on your computer.
- Of the ones measured, villages take 20 to 40 KB and towns and cities 30 to 170 KB. The files you saved are much larger, and are not needed afterwards.
- The plugin notices files of another kind of place, damaged files, and a `.json` and `.svg` that do not belong together. It cannot tell one village from another: if you add the files of the wrong one, remove it in the settings and add the right ones.
- No lights burn in the houses of an added village after dark: the two files do not tell where they would.
- The places are in the folder `places` in the plugin's folder in your vault. The settings list them under "Places in 3D", with their size, and remove them. Deleting a world removes its places, and so does uninstalling the plugin.
- A copy of the vault has them too. Obsidian Sync takes only a plugin's own files along, and not these: add them again on the other device.
- Watabou allows use of the maps as you like. Credit is welcome, and selling the maps themselves is not.

## Dungeons

Every dungeon on the map can be opened in two ways, and you choose for each one:

- **Make Atlas dungeon** opens Atlas VTT's own dungeon generator with the name filled in. You choose the kind of place, its floors and its look there. "Create scene" makes it an Atlas scene with walls, doors and lights, and opens it. From then on the button says "Open Atlas dungeon".
- **Open Watabou's map** shows Watabou's One Page Dungeon in your browser.

In 3D both are on the card of the hex. In 2D, press the pin in [the bar at the bottom left](#time-in-2d) and then the name of the dungeon: its card opens on the left. Only the GM has them, and only for a dungeon the party has explored or you have revealed.

- The two are different dungeons of the same name, with other rooms. Choosing one does not take the other away.
- Each dungeon has one Atlas scene in each world. It opens again with all you have changed in it, also after you rename or move it. If you delete the scene, you can make a new one.
- Close the generator without "Create scene" and nothing is kept.
- From 3D the map goes over to 2D while the generator is open, and comes back if you close it.
- Atlas takes a while to draw a dungeon. A cave with three floors took about 25 seconds.
- Deleting a world leaves the scenes of its dungeons in Atlas.
- It needs Atlas VTT 0.25 or newer, turned on. Without it, and on the web page, there is only Watabou's map.

## Settings

Under Settings → Hexcrawl Worldbuilder for Atlas VTT. A map on screen starts again with the new ones when the settings are closed.

- The [game system](#game-systems), which fills in all the rules.
- The world: a generated one, or the one of your own maps. Each has journeys of its own. "Generate a world", also a command, opens the page for a new one, where those there are can be deleted too.
- Whether the generated world that is open is played in 2D and 3D or in [2D only](#2d-only).
- The **art style** of the world (**Classic**, **Parchment & Ink**, or **Shadow & Slate**), which transforms both the 2D flat map and the 3D scene without changing the land, kept sheets or journeys. It can also be switched live in the settings panel of the 3D map, and of the 2D map [without Atlas](#without-atlas) and [on the website](#on-the-website).
- The name of the world. Left empty, it is the name of the first map.
- Miles and feet, or kilometres and metres. That changes only what is shown: distances are kept in miles, so no journey and no travel time changes. It is no part of the game system.
- The size of a hex. An Atlas scene keeps the size it was made with.
- The way of travelling: by the rules, or free. In free travel the party goes straight to any charted hex, no time goes by and nobody tires.
- The [means of travel](#means-of-travel) the party can choose from, how fast Slow and Fast are, [what each pace does](#what-a-pace-does) besides, and whether storms stop the party.
- Terrain: whether it slows the party, and what a road does. The [terrain table](#the-terrain-table) has the rest.
- Weather: the text the sky dial adds for each kind, or none at all. Also whether [weather slows the party](#weather-that-slows-the-party), and the speed in each kind.
- When the party is worn out, and after how many hours of travel: a check for each further hour, a long rest before it goes on, or never. The check has a name ("Constitution save"), a word for its number ("DC"), a first number, what each further one adds, and what a failure costs.
- Rests: the name and length of the short and the long one, and the hours between two long ones.
- Parties: the folder of their notes, which properties make a note a character or a monster, and what is shown of each. These two are written as `ac, hp` and `{class} {level}, AC {ac}`. The folder is no part of the game system.
- Notes on hexes: whether [they](#notes-on-hexes) are shown, and the folder for new ones. No part of the game system.
- Character sheets: whether [rests and failed saves are offered to them](#character-sheets). Shown only with a plugin that keeps such sheets. It starts on with the 2024 rules and custom ones, and stays as you set it.
- Travel log: whether [it](#the-travel-log) is written, and the folder for new ones. No part of the game system.
- Encounters: whether [the party meets something](#random-encounters), how often that is rolled, and the tables for it. No part of the game system.
- Land on this device: the [finished land](#keeping-the-land-on-this-device) that is kept for each journey, and how much room it takes. No part of the game system.

## Game systems

| | D&D 2024 | D&D 2014 | Generic |
| --- | --- | --- | --- |
| Pace | Slow: Advantage on Perception and Survival. Normal: Disadvantage on Stealth. Fast: Disadvantage on all three | Slow: able to use Stealth. Fast: −5 to passive Perception | tells nothing |
| Hard terrain | a best pace for each | half speed at any pace, in dark forest, swamp, mountains and arctic land | as 2024 |
| Roads | Fast, or Normal through mountains and swamps | spare the party hard terrain, no more | as 2024 |
| Hex card | DCs for navigation, foraging and searching, and encounter distance | the same, without searching, and without encounters at sea | none of it |
| Weather | hinders Perception | hinders Perception by sight or by hearing | only its name |
| Worn out | Constitution saves from DC 11 | the same | the party must rest |
| Rests | Short rest, long rest, 16 hours between long ones | the same | Break, camp, at any time |
| Members | notes with `ac` and `hp`, shown with class, CR, AC, HP and passive Perception | the same | any note, only its name |

- The 2024 numbers are from the Dungeon Master's Guide, the table "Travel Terrain". Those of 2014 are from the Player's Handbook, chapter 8, and the Dungeon Master's Guide, chapter 5, with the encounter distances of the Dungeon Master's Screen. The 2014 book sets the foraging DC by how much food there is, not by terrain, so the numbers of 2024 stand there.
- The system is not saved. It is told from the rules, so with one thing changed it is Custom, and changed back it is the system again.
- The GM's own rules are put aside when a system is chosen, and choosing Custom brings them back. "Reset" goes back to D&D 2024 and forgets them.
- Rules saved before there were game systems keep their values. The rest is as in 2024.

## The terrain table

One row for each terrain: its best pace, and what the hex card says of navigation, foraging, searching and encounters. The texts stand on the card as they are written, so "DC 15" can as well be "Roll under 9". An empty one is not shown, and one switch takes all of them off the card.

- The best pace is Fast, Normal, Slow or "Half speed", which allows any pace and takes twice as long.
- Fast over arctic land takes skis or similar, and is Normal without. With any other pace there, the switch for skis is gone from the GM panel.
- Open water and molten rock have no pace: what goes by water or air crosses the one, and only what goes by air the other.
- Forests and mountains in the snow go by the row of their own terrain.

## In an Atlas VTT scene

A [generated world](#generated-worlds-in-2d-and-3d) gets its scene by itself. For maps of your own, with Atlas VTT 0.25 or newer turned on, press "Open as Atlas scene" in the map's settings, or run the command of that name. The first time, this makes a new scene in Atlas's default collection: the explored land from straight above, a hex grid that lies on the map's own hexes and measures by the size set for them, and a token for the party. The 3D map then lies over that scene, in the scene's own tab, and is what you see whenever you open it.

- The hex grid on the land is Atlas's own: its color, line, opacity and width. Change them in the GM panel under "Hex grid" or in Atlas, and the other follows. The size of the hexes is the map's and stays as it is, and so does [their type](#pointy-and-flat-tops).
- Atlas's scene tabs stay above the 3D map, so another scene is one press away. The rest of Atlas's controls are hidden while the map lies there.
- While the plugin is on, any Atlas scene opens in the map tab Atlas already has, whichever tab it is opened from. Atlas 0.25 itself goes back to the scene before when that tab stands to the left of the map.
- What only Atlas can do, such as showing a hidden token to the players, is done in the scene below. "2D" and "3D" at the top of the scene go there and back, and so does the command "Switch the Atlas scene between 2D and 3D". Each scene opens the way it was last looked at.
- Party and token move together. A token dragged to another hex takes the party there without any time going by. It keeps its [means of travel](#means-of-travel) where that can go there, as [Free](#free) always can, or else takes the first of the list that can: from on foot to a ship on water, and back on land on foot again.
- With maps of your own, unexplored land is blank paper in the scene. The picture is drawn again a few seconds after the party has seen something new.
- Players see the scene from straight above. The 3D map is only over the GM's view.
- Each players' party has its own scene, and opening a scene goes over to its party. What is in other scenes is never touched.

### Generated worlds in 2D and 3D

Atlas VTT and Atlas Online show flat maps only, so a generated world is one first. "Begin the journey" makes a scene of the whole world, and it opens in 2D, with all of Atlas at hand. At the table and online the players see that map and can move their token on it. "3D" lays the 3D map over it for the GM.

- What the party has not explored lies under Atlas's own fog: black for the players, see-through for the GM. The fog lifts as the party explores. Undo in [the bar at the bottom left](#time-in-2d) lays it back, Atlas's own undo does not. More of it can be laid or lifted with Atlas's fog tool.
- The whole world can be reached in 2D, and no 3D map runs meanwhile. "3D" takes a few seconds, and opens near the party. The rest of the world [follows in rings](#how-the-3d-map-fills-in).
- A token that is moved while the GM is in 3D, by a player online for instance, takes the party along there too. If it goes to land the 3D map has not charted yet, that map loads again around it.
- Each party has a scene of its own in each world. Opening one goes over to its world.
- The picture of a large world is a JPEG of 8850 by 9036 pixels, about 13 MB. That of a medium one has about 7 MB, and of a small one 3 or 4. A smaller copy lies beside it in Atlas's library. The picture is drawn again only when a [marker](#notes-on-hexes) that players may see or the art style changes.
- Without Atlas, a generated world is played in a tab, in 2D or 3D. See [Without Atlas](#without-atlas).

#### Without Atlas

With Atlas VTT missing or off, a generated world opens in a tab of Obsidian, and the plugin draws its 2D map itself. "2D" and "3D" at the top go from one map to the other. A world opens in 3D at first, and after that in whichever was used last for it. One in [2D only](#2d-only) opens in 2D and has no such buttons.

- **The 2D map** is the one of [the website](#on-the-website): look around, drag the flag to move the party, and use the dial and the bar.
- **The vault is there too.** [Encounters](#random-encounters), [the travel log](#the-travel-log) and [character sheets](#character-sheets) work as they do over an Atlas scene.
- **It shows the party you follow**, and its note keeps up with it. Other parties do not stand on this map. Parties are made and switched in 3D.
- **Going over to Atlas.** Turn Atlas on and the tab stays as it is. The next time you open the world it is an Atlas scene, and the journey goes on there. "Open as Atlas scene" in the map's settings does that at once. The tab closes when you are in the scene.
- **Turning Atlas off** works the same way: the tab goes on where the scene was.
- There is no screen for players, and the markers of [notes on hexes](#notes-on-hexes) do not show in 2D.

#### On the website

The website draws the 2D map of a generated world itself too. "2D" and "3D" at the top go from one map to the other. A world opens in 3D at first, and after that in whichever was used last for it. In 2D no 3D is started, or even downloaded, so it suits a computer or phone with weak graphics.

- **Look around.** Drag the map, and zoom with the wheel or two fingers. With the keyboard, the arrow keys or W, A, S and D move the map, and plus and minus zoom. The buttons at the bottom right zoom too, go to the party, and show the whole map.
- **Move the party** by dragging its flag. That takes no time until you have [the journey counted](#travel-in-2d).
- **The dial and the bar** work [as they do over an Atlas scene](#time-in-2d): rests, waits, food and water, the calendar, places, Undo and, in a world of shards, "Add shard".
- **Settings**, the last button at the bottom right, has the art style, the weather and the way back to your worlds. On a phone it opens the other buttons too.
- **Fog and weather** look as they do in an Atlas scene, but no rain or snow moves over the map.
- **Both maps share one journey**: place, hour, stamina and explored land stay when you switch. The steps that Undo could take back do not.
- **For the players**, add `&player` to the address of a world. In 2D that shows the map with unexplored land covered, without the bar, and the flag cannot be moved. While it is open beside yours in the same browser, it follows the party. It only hides things, so it is no protection against a player who wants to look.
- Encounters, notes on hexes and the travel log need a vault, so the website has none of them in 2D or 3D. The card of a hex is [only in 3D](#2d-only).

#### 2D only

For those who do not like the 3D look, or whose computer is too weak for it. "Play in" stands in step 2 of making a world, and in the settings for the world that is open. "2D and 3D" is chosen at first, and worlds made before there was a choice have both.

- A world in 2D only is its Atlas scene and nothing else, or [without Atlas](#without-atlas) the 2D map in a tab. "2D" and "3D" are gone from the top, so is the command that switches between them, and no 3D map is ever started, not even in the background. The clock, rests, journeys, weather, fog, encounters, tokens and players online work as they always do in 2D.
- You can change your mind at any time. The land, the journey, the parties and the notes stay as they are.
- It does not need Atlas. Tokens, players online and the markers of notes do.
- Maps of your own always have their 3D map, because their scenes are drawn from it.

These are only in 3D for now, and a world in 2D only does without them:

- **The route to a hex**, drawn on the map before the party sets out. In 2D the token is moved first, and [its journey counted](#travel-in-2d) after that.
- **The card of a hex**: its terrain and rules, how far it is, and the links to Watabou's towns. [Dungeons](#dungeons) have a card of their own in 2D.
- **Notes on hexes**: reading them on the map, and linking them or choosing a marker there. You can still write [the properties](#notes-on-hexes) into a note yourself, and its marker shows in an Atlas scene once it is set to be shown to players.
- **The window for parties**, where they are made, changed and switched. [Their notes](#parties-as-notes) and their tokens work, and opening the scene of another party goes over to it. Without Atlas, a world in 2D only has no way to switch parties: choose "2D and 3D" for it in the settings, switch in 3D, and change it back.
- **Villages, towns and cities in 3D.**
- The switch that turns the weather off or on, and "New wild lands".

#### How the 3D map fills in

The 3D map opens over the party, and grows from there in rings of hexes until all of the map is there, its coasts and sea too. This can take a few minutes, less on a faster computer and for [a smaller world](#the-size-of-a-world): where a large one took 120 seconds, a medium one took 83 and a small one 49. A bar at the top shows how far it is.

- Each ring comes up from the table in about a second.
- The land is made in large pieces, and a ring waits until all of it is ready. So the rings come in bursts, with a pause of some seconds between them. Where the party stands close to the edge of a piece, the first burst is small.
- "Fine detail", "Soft shadows", "Weather" and "Automatic quality" are off and cannot be chosen until all of the map is there, so that nothing slows it down. Then those that you have on come on by themselves, and the clouds gather. The dial shows the weather from the start, and travel reckons with it.
- The party can travel on all land that is shown, while the rest is still being made.
- If a piece of land cannot be made, the rings stop there and the bar says so. "Try again" goes on. The four settings above come on meanwhile.
- "Hide unexplored" in the GM panel is on for a new journey, so the rings come as blank paper except where the party has been. Turn it off to see the land itself. A journey begun before this keeps what it had.
- "See the whole map", the button after the zoom buttons at the end of the travel bar, draws back until everything is in view.
- With reduced motion set on your device the rings appear at once, without moving.
- A phone has less room, and makes only the land around the party. More is added when the party gets near its edge, or when you choose a place past it.

It is the same on a map of your own. The wild land around it is made too, all the way to the coast.

#### Keeping the land on this device

The first time the 3D map of a journey opens, it asks whether to keep the land on this device, and says about how much room that takes. A kept map fills in within seconds from then on.

- "Keep" writes each piece of land once it is made. If you close the map halfway, what was finished is there the next time and the rest is made then.
- "Not now" writes nothing, and that journey is not asked about again. Each party has land of its own, so each is asked about once.
- There is no limit. The plugin's settings list every journey under "Land on this device", with the room its land takes. "Remove" frees that room, and the next opening asks again. "Keep" turns it on after all, from the next opening. On the web page the same list is below your worlds.
- Kept land lies in Obsidian's own storage, or the browser's, and not in the vault. It is not synced: another device makes the land itself and asks for itself.
- It is only a copy. Without it the same land is made again, and worlds, journeys and notes are never touched. Deleting a world takes its kept land along.
- Land is made anew after an update that changes how it is made, and after you change the maps. The old copy is then replaced.
- If the device runs out of room, the map says so and goes on without keeping more.

#### Time in 2D

At the top left the GM has the same sky dial as in 3D: the day, the sun or the moon, the weather over the party, the name of the place, and the stamina left along the edge of the banner. Point at the dial for the exact hour and for what the weather does. At the bottom left is a bar with rests, [food and water](#food-and-water), [the calendar](#the-calendar), places and Undo, and "Add shard" in [a world of shards](#a-world-that-grows-by-shards). Players see none of this, at the table or online.

- The tent opens the choice of a short rest, a long rest, or a number of hours to wait. They follow [the same rules](#travel-and-stamina) as in 3D and come to the same hour and stamina, but the time passes at once. The weather and the party's note go along.
- A [random encounter](#random-encounters) breaks a rest or a wait off, and its card opens on the left.
- Moving the token takes no time and costs no stamina, unless you [have it counted](#travel-in-2d).
- The pin lists the cities, towns, villages, dungeons and regions the party has explored. A press on one moves the view there, and the party stays where it is. For a [dungeon](#dungeons) it also opens a card with its maps.
- The arrow is Undo. It takes back the last rest, wait, journey, change of the supplies or move of the token, one after the other: the time, the stamina, the supplies, the place, and the hexes explored with their fog. Going to 3D or back keeps the clock but forgets these steps. Atlas's own undo moves only the token.
- With free travel there is no stamina and nothing is met, but time can still pass.
- Scenes of maps of your own have neither the dial nor this bar. Time passes there in 3D.

#### Travel in 2D

Once the party's token was moved to another hex, by you or by a player, a card on the left tells you how long that journey would take, for example "5 hexes, 11 h 30 min". Players do not see it.

- **Count the time** makes it a journey from the hex where the move began. It follows [the same rules](#travel-and-stamina) as in 3D, by the quickest way: terrain, roads, stamina, ice, weather and encounters count, and all of the way is explored. The time passes at once.
- If it is too far for one day, **Count it with long rests** makes camp on the way. Without them the card asks for the saves when they are due.
- The button with the means of travel opens the same choice as in 3D, with the pace. The time changes with it. If there is no way there by these means, the card says why.
- A storm, an encounter or a worn out party stops the journey on its way. The token then goes back to the hex where that happened, and the fog closes again over what the party did not reach. Players may have seen that land for a moment. "Go on" on the card of an encounter takes the party the rest of the way, also when it was stopped in 3D.
- Close the card, and the move takes no time. It also goes when the token is moved again, when the party rests or waits, with Undo, and when you go to 3D. Of several moves only the last can be counted.
- Undo takes back a counted journey and its move in one step.
- By [Free](#free) at Fast the card only says that no time goes by, and has the button to choose another means of travel. At Slow it offers to count the time, never with long rests.
- With "Free travel" set in the settings there is no card, for no journey takes time.

## Parties as notes

In Obsidian a party is a note in the folder `parties/`, or another that is chosen in the settings. It is made from the first button in the GM panel, or by hand: a note there with a `side` is a party.

```
---
side: players                             # or monsters
members:
  - "[[Gibbs]]"
  - "[[goblin-warrior|Goblin Warrior ×3]]"  # three of them
hex: "1503"
---
```

- The plugin adds an `id`, by which it knows the party again after the note is renamed, and keeps `hex` and `place` up to date, for a party that has travelled also `day`, `date` with [a calendar](#the-calendar), `time`, `travel`, `pace` and `miles` (or `kilometres`). The text under the properties is never touched.
- `hex`, `side` and `members` can be changed in the note, on the map or, for the hex, by dragging the token. The others are only written.
- The map travels with one players' party. Every other party stands where it was set down, with a flag of its own: blue for players, black for monsters. Nothing moves them but the GM.
- Choosing another folder moves no note. Moved there in Obsidian, each party is known again by its `id`. A folder that is renamed in Obsidian is followed.
- Members are any notes with `ac` and `hp` among their properties, or with those set in the settings: characters and monsters. Their numbers are read from there each time. This plugin never writes to those notes itself. Rests and Exhaustion get there [through the plugin that keeps the sheets](#character-sheets), and only when you say so.
- In the Atlas scene each party has a token. A players' party is a player character with "Vision (party member)" on. Monsters are hidden from the players until the GM shows them. Both are set once, so the GM can change them there.
- The number of a hex may stand without quotes, also a negative one such as `-0412`. If the map has no such hex, a notice says so, the note is left as it is and the party stays where it was.
- A hex left empty takes a band of monsters off the map. Deleting the note does too.
- `hex` is where the party is in the world as it is now. With another first map, the notes are rewritten: each party is where it was in that world. In a world new to it, the party the map travels with begins a new journey, and any other is off the map, its `hex` empty, until it is set down. A hex written into a note counts for that world only.
- Among worlds of your own maps a party keeps its one Atlas scene: the scene is drawn again with the new land when the 3D map is opened over it.
- The journey itself (what is explored, which land is charted) is in the plugin's `data.json`. If the note of the party on screen is deleted, its journey goes on, and the note can be taken out of the trash.

## Character sheets

If the members of the players' party are characters of Fifth Edition Vault, the map can write their rests and their Exhaustion to their sheets. That plugin must be on, in a version newer than 0.8.0. Without it nothing of this shows.

When the party stops, a window lists what happened on the way, in the order it happened. Tick who failed each save and press "Update the sheets". Nothing is written before that, and "Not now" or Escape writes nothing at all.

- **Rests** are short and long ones, from the tent, on a journey with long rests, and the long rests that a wait or a voyage with a crew holds. What a rest gives back is for that plugin to say. Hit Dice are spent on the sheet, as before.
- A rest that an encounter broke off is not offered. Of a longer wait the long rests before it are.
- **Each failed save** adds one level of Exhaustion, whatever the settings say a failure costs. The window warns you when that would be a character's sixth, which is death.
- **Undo** on the map asks whether to undo it on the sheets too. A sheet whose hit points, rests or Exhaustion have changed since is left as it is, and you are told which. Like the steps of Undo, this is forgotten when the map closes, and when you go from 2D to 3D or back.
- It is asked for the players' party the map travels with, in 2D and 3D. Members that are no characters of that plugin, such as a wolf from a bestiary, are named in the window and left alone.
- If a note cannot be written, the others still are, and a notice names it until you click it away.
- "Update character sheets" in the settings, under "Parties", switches it off and on. It starts on with the 2024 rules and custom ones, and off with the 2014 and generic ones, whose tired travelers do not suffer the Exhaustion of 2024. Once you have set it, it stays that way.

## Notes on hexes

Any note in the vault with the number of a hex among its properties belongs to that hex. The hex card shows what it says, and the map a marker for it.

```
---
hex: "0412"
marker: ruins          # or none; without it, a plain note
marker-shown: true     # players see the marker
---
> [!players]
> Smoke rises from a ring of old stones.

The stones are a lich's.
```

- **All of a note is the GM's, except what stands in a `> [!players]` callout.** So a note can be linked as it is, without giving its secrets away. The card has the players' part first, to be read aloud, and the rest under "GM only", which is closed until you open it. A `> [!gm]` callout inside the players' one is the GM's, and so are comments.
- "Link a note" on the hex card finds a note, or makes a new one in the folder `hexes/`, or another that is chosen in the settings. There the marker is chosen and shown to players too, and the note unlinked. The map writes these three properties and nothing else.
- The markers are `note`, `settlement`, `camp`, `ruins`, `cave`, `lair`, `shrine`, `tower`, `treasure`, `quest`, `danger` and `secret`.
- A hex can have several notes. A note has one hex, and linked to another it moves there, with its marker hidden from players again.
- On the 3D map the GM sees every marker, those that are hidden from players paler and with a dashed edge. While "Hide unexplored" is on, unexplored hexes show neither markers nor notes. "Markers" in the GM panel takes them off the 3D map on this device, and off no other picture.
- Players see the markers that are shown, on explored hexes, in the picture of the Atlas scene: the drawing only, never the name. As the picture is drawn anew for each change, one that is hidden again is still there for about ten seconds. While no 3D map is open, it changes some time after the scene is next opened.
- They are part of the picture and no pins of Atlas's, because a pin that players may open gives them the whole note.
- Write the number as it stands on the map. In a generated world many have a minus in the middle: `"14-20"` and `"1420"` are two different hexes.
- `hex` counts for the world as it is now. With another first map, a note stays on the number it has.
- "Show them" in the settings switches all of it off, and leaves the notes as they are.

## The travel log

What a party does is written into a note, a heading for each day. It is made once the party first travels or rests, in the folder `travel-log/`, or another that is chosen in the settings. Each party has one in each world, and so does a journey without a party.

```
## Day 3

> [!travel] 24 miles, 4 hexes. Clear, rain
> - 08:00 [[Saltmarsh]] (1203) to Mirewood (1604) through 1303, 1403, 1504. 24 miles, on foot, normal pace, until 16:00. Rain.
> - 16:00 Encounter: 2d6 (7) wolves
> - 16:00 Long rest until 08:00 on day 4, at Mirewood (1604).

What you write here is yours.
```

- **It has** the way with its places and hexes, the miles, the weather, rests and waits, the checks a worn out party has made, and encounters. It is the same in 2D and 3D, and follows a moment after each journey or rest, so you can write in it while you play.
- **It is the GM's.** It names encounters, so do not share it with players as it is.
- **The plugin changes only its own box under each day.** Your text around it stays, also a longer heading such as `## Day 3: The marsh`. Once you change a box, it is yours and is never changed again: what happens later that day goes into a new box below it. A box or a day that you delete stays away. Only where a link leads does not count as a change, because Obsidian changes links itself when a note is renamed.
- **Undo** takes back what it undoes in the log too. A day that is undone goes, unless you wrote something under it: then the heading and your text stay.
- **Links.** A place is a link if a [note on its hex](#notes-on-hexes) or a note of its name exists. A link comes as soon as there is such a note and the map writes again.
- A move that takes no time is a line of its own, such as "Moved to Mirewood (1604), time not counted", once the log has begun.
- The note can have any name and lie anywhere: it is known by its property `travel-log`. If you delete it, it comes back whole when the journey goes on. To be rid of it, switch the log off.
- With [a calendar](#the-calendar), each box also has the date of its day. The headings stay "Day 3", because the plugin finds its place by them. After you change the calendar, the dates follow when the journey goes on.
- Days from before version 0.3, and those while the log was off, are not in it.

## Random encounters

While the party travels or rests, the map can roll whether it meets something, and then on a table of the GM's own. The plugin comes with no tables. It is off until "Random encounters" is switched on in the settings.

- **When.** Every 4 hours of the party's clock with a chance of 15 in 100, both of which can be changed. The checks fall at 0:00, 4:00, 8:00 and so on. Or once for each hex the party enters, and once in each long rest. The 2014 Dungeon Master's Guide has 18 or higher on a d20, which is 15 in 100, and every 4 to 8 hours among its suggestions. The 2024 one gives no number.
- **What happens.** On its way, the party finishes the hex it is in and stops there. A rest or a wait breaks off at that hour, and the hours it has rested still count. A card on the map says what was met. "Go on" takes up the journey or the rest again (a journey only in 3D), "Roll again" rolls anew on the same table, and "Show in Atlas" opens Atlas's asset manager on an encounter that was made there.
- Where it names a book and a page, as in "Heliana's Guide to Monster Hunting, p. 33", and that book's PDF is in the vault, "Book, p. 33" opens it there: in Atlas with the plugin Atlas VTT - Books, if the book is in its library, or else in Obsidian. The file has to have the book's name, and may end in a version. The page is the one with that number printed on it, if the PDF numbers its pages. If not, it is counted from the first.
- To put it on a battle map, open that scene first: Atlas places an encounter on the scene in front, which may be the world map.
- Undo takes the encounter back with the journey or rest that led to it. The same way again is rolled anew.
- Only the GM sees it. Nothing of it is in the Atlas scene.
- In free travel nothing is met. A hex with a town is as any other.

**The tables** are linked in the settings, for each terrain by day and by night, and for any terrain. By night one for the night comes first, then the terrain's own for the day, then those for any terrain. Where there is none at all, the party still stops, and the card says that no table is linked. Type a word in a field to find a table:

| Link | What is rolled on |
| --- | --- |
| `[[encounters#Arctic]]` | the first table under that heading; `[[encounters#Arctic#Night]]` for one heading under another |
| `[[encounters^cold]]` | the table with `^cold` on the line below it |
| `[[encounters]]` | the first table of the note |
| `atlas-vtt/collections/Default/encounters/Forest` | one of the Atlas encounters in that folder and those inside it, all as likely |

```
| d6  | Who               | Where        |
| --- | ----------------- | ------------ |
| 1-4 | 2d6 [[wolf]]      | at the ford  |
| 5-6 | an old [[mage]]   |              |
```

- With numbers in all of the first column, such as `1-4`, `5` or `96-00`, a row is as likely as it has numbers. Without, all rows are as likely.
- Dice in a row are rolled, and what comes up is written behind them: "2d6 (7) wolf". Those in links and code are left alone.
- "Names in Atlas folders" takes only encounters with these words in their name. With "APL 5", a folder that holds each encounter for every level gives only those for level 5.
- A row may link an encounter of Atlas's, which can then be shown there too.
- A link follows its note or folder when that is renamed in Obsidian. A heading or a `^name` that changes has to be linked again.

## Means of travel

The settings hold a list of what the party can travel by, and the travel bar on the map offers them in a menu. The first row of that menu is always [Free](#free), which is not on the list. Every game system begins with three, and you can change, add and remove them, so that the map suits any system:

| | Normal pace | Goes over | Slow and Fast | Tires the party |
| --- | --- | --- | --- | --- |
| On foot | 24 miles in 8 hours | land | yes | yes |
| By ship | 48 miles in 24 hours | water | no | no |
| Flying | 24 miles in 8 hours | air | yes | yes |

- **On the map** one button shows how the party travels and opens the menu above it. Each means of travel has a row: a click on its name is Normal pace, with Slow to its left and Fast to its right. The button then shows its icon. The three above have one while they keep their names; any other shows its name.
- **The speed** is a distance in a number of hours, at Normal pace. The hours belong to that means of travel alone. After how many hours the party is worn out is set further down, and changes no speed.
- **Slow and Fast** are worked out from it, and shown under it. They are 75% and 125% of Normal, as in D&D 2024, and "Slow pace" and "Fast pace" change that for the whole list. Riding a giant turtle at 6 miles in 8 hours, a party covers 4.5 miles at Slow and 7.5 at Fast in that time, so a hex of 6 miles takes 8 hours, 10 h 40 min at Slow and 6 h 24 min at Fast.
- **One speed**: without "Slow and Fast" its row has the name alone, and the speed is the Normal one. Over land, terrain and roads still change it.
- **Where it goes**: over land, water, both, or by air. Terrain and roads count only on land. What goes by water sails water hexes and lands at the shore. What goes by air crosses everything, molten rock too.
- **Stamina**: with "Tires the party", its hours cost stamina and lead to saves, wherever it goes. Without, it carries the party and costs none, as a ship does. Switch it off for a cart or a flying ship, or on for a boat that the party rows itself. The hours on a cart or a flying ship are still [no rest](#travel-and-stamina). Means of travel you had before there was this choice stay as they were: only what goes by water alone costs no stamina.
- Remove one that a party is using, and that party goes on by the first of the list that can be where it is. The last one cannot be removed.
- The note of a party names what it travels by.

Speeds you had set before there was a list are kept: they are the first three of it.

### Free

Free is the first row of the travel menu, in 2D and 3D and in every game system. Choose it to put the party somewhere without changing a setting. On foot stays what a new party begins with.

- **Fast**, or a click on the name: the party is in the hex you choose at once. No time goes by, it costs no stamina, nothing is met, and no miles are counted. Only that hex and those around it are explored, not the way there. It can be any charted hex.
- **Slow**: a journey straight over land, water and molten rock, at 24 miles in 8 hours. The days go by, but nobody tires, no saves are asked for, and neither storms nor slow weather matter. [Random encounters](#random-encounters) still happen if they are switched on. Like a cart, it is [no rest](#travel-and-stamina).
- Undo takes either back in one step.
- The party stays on Free until you choose something else, and the pace of the other means of travel stays as it was.
- Free cannot be changed or removed. While the way of travelling in the [settings](#settings) is "Free travel" it has no row, for everything is free then.

### What a pace does

The travel menu tells under its rows what each pace does besides the speed, with the one in use marked, and pointing at the button tells that one again. By the 2024 rules Slow gives Advantage on Wisdom (Perception or Survival) checks, for one.

- "Rules in the travel menu" in the settings switches it off, and "Pace texts" below it is where you write your own. An empty one is not shown.
- It goes by the pace you chose, also where a road or the terrain makes the party go at another speed.
- The map only tells it. Nothing is rolled, and what goes at one speed has no effect.

## Travel and stamina

Click a hex in 3D, and a small tag beside it says how far it is and when the party would arrive. "Travel here" sets off, and "Details" opens the whole card of the hex: the journey, its terrain and weather, the parties and notes there. The × folds the card to the tag again. Escape, or another click on the same hex, closes both. They follow their hex and keep clear of the panels. On a small screen the card is a sheet at the bottom instead.

These are the 2024 rules. [The settings](#settings) can change them.

- The tent in the travel bar opens the choice of a short or a long rest, the pouch the party's [food and water](#food-and-water), the sheet [the calendar](#the-calendar), the pin opens the list of places, and the arrow is Undo. On a computer each part of the bar tells its name when you point at it.
- The stamina bar, under the name on the sky dial, empties over 8 hours of travel, and a long rest fills it. A ship carries the party, so sailing costs none. For each [means of travel](#means-of-travel) you can set whether it tires the party.
- 8 hours in a row without travel are a long rest, and nobody has to ask for it. Waiting, short rests and sailing with a crew all add up; travel by land or air starts the count again, even in a cart that does not tire the party, and so does rowing a boat that does. A GM who wants a watch kept all night has to count that as a rest too.
- "A crew sails the ship" in the GM panel says whether the party can rest on board. It is on for a new party. Switched off, the party works the ship: hours at sea still cost no stamina, but are no rest, and start the count again. Whether good weather lets a party without a crew sleep in turns is the GM's to say, with the same switch. It belongs to the party.
- At 0 the party stops. Every further hour costs each player a Constitution save, at DC 11 and 1 higher each time, until the party takes a long rest. They are rolled before each hex, all those of that hex at once: a hex of 2 hours takes two, and one of 20 minutes only every third time. A hex once begun is finished, so a party can arrive a little past its eighth hour; the saves for that are rolled before it goes on. Closing the window with Escape leaves the party where it is.
- "Travel with long rests" makes camp whenever the bar is empty, and asks for no saves.
- A long rest can begin 16 hours after the last one ended. Asked for sooner, the party waits until then first. Hours it has already sat still since then are taken off: after 5 of them, a long rest takes 3 more. A short rest is an hour, and gives no stamina back by itself.
- On a road the party goes as if the pace were set to Fast, whatever it is set to. Through mountains and swamps that comes to Normal. Off the road the chosen pace counts. The party keeps to the road as it is drawn, and goes round the walls of a town.
- Arctic land, which is open ground in the snow, allows Fast only to a party with skis or similar, and Normal to any other. The GM switches "Skis or similar" on in the GM panel. It belongs to the party, and a new one begins without.
- By [Free](#free) the party travels without any of this: at once, or while the days go by.
- Whoever flies crosses water, mountains and molten rock alike, at the speed of the chosen pace.
- To let any other time pass, the GM types the hours in the GM panel, behind the last button of the travel bar.
- While time passes, a Skip button stands in place of Undo. It goes straight to the end of the wait, the rest or the whole journey, and so does the space bar. What happens is the same as when you watch: the party still explores every hex on its way, and still stops for a storm, an encounter or its saves. After the saves the journey is watched again, until you skip it once more.
- A wait or a rest takes 10 seconds to watch at the most, however many hours it has.
- A generated world has the clock, the rests, the waits and the journeys [in 2D too](#time-in-2d).

## Food and water

The pouch in the bar at the bottom, in 2D and in 3D, opens the party's supplies. Switch on "Track food and water" there, and the map counts what the party eats and drinks. It is off at first, and each party has its own.

- **Rations.** One feeds one person for a day: by both D&D books that is 1 lb of food, or 1 gallon of water. A number can be changed with − and +, or typed. Type `+7` to add 7, for example after foraging or a stop in a town, and `-7` to take 7 away. The map rolls nothing: the card of a hex shows the DC for foraging, and the players roll.
- **People to feed** begins as the number of members in [the party's note](#parties-as-notes), or 4 where there are none. Change it for guests and mounts, or when the party does. By the 2024 book a Large creature, such as a horse, needs as much as 4 people.
- **Each midnight takes a day's worth**, whether the party travels, rests, waits or sails, and also by [Free](#free) at Slow. Where no time goes by, nothing is used up.
- **The button tells how many days are left**, of whichever runs out first. It turns red at one day or less, and a message says so after the journey, rest or wait that brought the party there. Another comes when food or water has run out. On a phone in 2D, in [a world of shards](#a-world-that-grows-by-shards), there is only room for the color.
- **Before a journey**, its card says from which day on there will not be enough. Nothing stops the party. What hunger and thirst do to the characters is up to you.
- **Undo** takes the supplies back with the hour and the place. Your own changes are a step of Undo too, and several in a row are one.

Switched off, the numbers are kept for the next time.

## The calendar

The sky dial counts the days of the journey. To have the date of your own world there, open the calendar in the bar at the bottom, in 2D or in 3D, and switch on "Use a calendar". It begins as 12 months of 4 weeks of 7 days, with one moon and four seasons, and you can change all of it:

- **Day 1 of the journey**: its day, month, year and weekday, and what stands after the year, such as "DR". Every other date follows from the party's clock.
- **Shape of the year**: how many days a week has, how many weeks a month, and how many months a year. Months take their length from this, up to 20 days, 12 weeks and 30 months.
- **Names** of the days, the weeks and the months. Weeks are counted from the first of each month, and need no names. A month can have a length of its own, such as 31 days, and then keeps it when you change the shape of the year.
- **Moons**, up to four, each with a name, a color, its cycle in days and its phase on day 1. The dial draws the first one in its phase. New moon, full moon and the two quarters last one day each.
- **Seasons**, up to eight, each from its first day until the next one begins. They are only a name for now, and change neither the light nor the weather.

What you type counts as soon as you leave the field or press Enter.

- **Where the date shows.** The dial has the day and the month. Point at it for the whole date, the week, the season and the phase of every moon. The cards of journeys and encounters, the warning about supplies and the clock of a town in 3D tell dates in place of numbers, the [party's note](#parties-as-notes) has a `date`, and so has each day in [the travel log](#the-travel-log).
- **Each world has one calendar**, shared by all its parties. It is no part of a journey, so Undo does not touch it, and it goes when the world is deleted.
- Switched off, the days have their numbers again. The calendar is kept for the next time. The `date` goes from the party's note, and one you wrote there yourself stays as long as no calendar was ever used.
- There are no leap years, and no days outside the week. For a feast between two months, make a month of one day.

## Weather

Storms, rain, fog and deep freezes form somewhere by chance, and die out again. They move with the party's clock and wait when it does, so players can see a storm coming and decide whether to set out.

Everything about them is chance, and nothing looks at where the party is. A party may see no weather for days, or sit under one cloud for that cloud's whole life.

- **Size:** from a single hex to some 25 hexes across. Small ones are far more common.
- **Shape:** no two have the same outline, and it changes slowly as they age.
- **Duration:** from an hour or so to four days, whatever their size. A deep freeze lasts three to eight days.
- **Path:** about half travel on. The others wander: they stall, go in loops, or come back the way they went.
- **Storms** often have rain around them, so the party gets wet before it gets dangerous. Rain can also grow into a storm. Some storms are long, narrow lines: hard to go around, but soon over.
- **Splitting and merging:** one can become two, or two can become one.
- **Wind:** most weather comes from one side, which is different for each journey. Players can learn which.
- **Land:** rain is held up at mountains, and it is drier behind them. Storms are stronger over the sea. In a world made from your own maps, only the mountains on those maps count, not those of the wild land between them.
- **Spells:** there are days of calm, and then days of bad weather.

- The sky dial shows the weather over the party. Point at it to read what that does, or what is coming and about when. It goes by the front's present course: a front may still turn aside or die on the way. Of one that wanders it says just that, and gives no hours. A press shows it on the map.
- A firestorm of ash and embers is born only of volcanic land (the Burning lands). It circles that land for 8 to 26 hours, now over its heart and now along its rim, and its middle never strays as much as a hex beyond it. One burns at a time to a volcanic region. It counts as a storm.
- The hexes it affects are tinted and outlined, over the clouds: red for storms of every kind, blue for rain, light blue for snow, brown for dust, violet for fog, orange for firestorms, turquoise for a deep freeze. These are the very hexes where the dial would show it.
- A journey stops when a storm reaches the party, so that the GM can ask what they do. The same storm does not stop it again, even if it comes back or has split in two.
- The country changes what falls: snow in cold lands, dust in dry ones. Fog lingers on the moors, and storm crags breed more storms.
- Nothing is saved but the party's `sky` seed. The weather follows from it and the clock, so it is the same on every device, and Undo takes it back too.
- The "Weather" switch in the 3D map's GM panel turns all of it off, on the dial and in 2D too, and the stops included. It is off at first on phones. Those who ask their system for less motion get a still sky without lightning.

### Weather that slows the party

"Weather slows the party" in the settings is a house rule, and off in every game system. With it, each kind of weather has a speed, as a share of what it would be without. You can set each from 5% to 100%. To begin with:

| | Speed |
| --- | --- |
| Storm, blizzard, sandstorm, firestorm | 50% |
| Rain, snow, blowing dust, fog | 75% |
| Deep freeze | 100% |

- A hex takes as long as the weather over it says at the moment the party sets off into it, on foot, at sea and in the air alike. The longer hours cost stamina as any others do.
- The time shown before a journey counts the weather **as it lies now**, and the card of the hex says how much of it that is. Nobody can know what comes, so on a longer way it may take more or less. Afterwards the card says what the weather did cost. Into the next hex the two are always the same.
- The party takes the same way as ever, and does not go around weather.
- With "Weather" switched off on the map, in free travel, by [Free](#free), and for a token that is moved in 2D without [counting the time](#travel-in-2d), nothing is slowed.

### Deep freeze and ice

A deep freeze is rare, wide and slow. It lasts for days, and the sky over it is clear. The ground turns white, and **its water turns to ice that the party can walk on**, so it can cross a wide lake or a stretch of sea on foot.

- Any hex of water inside the freeze is ice. In 3D it looks like ice, and the card of the hex says "Frozen water". In 2D it is covered in white.
- On foot, ice counts as arctic land: for the pace, for the lines on the card of the hex and for encounters. Skis help.
- Ships cannot sail through ice. One that is caught in it stays there until the thaw, or the party goes on by foot.
- The ice goes from the rim inwards. A journey stops before a hex whose ice will not hold until the party gets there, and before a long rest on ice that will not last through it.
- The dial tells a party that stands on ice whether it holds, and so does the line in 2D on maps of your own. They warn when it will be gone within 8 hours.
- If the ice breaks up under a party that stayed, nothing is done to the party: what happens is the GM's to say. It can still step onto land or ice beside it, change to a ship, or be moved by its token.
- Storms and rain that cross a deep freeze bring snow. Molten rock never freezes, and burning and desert lands bring forth no freeze.
- With "Weather" switched off there is no ice either.

### Weather in 2D

The [Atlas scene](#in-an-atlas-vtt-scene) shows the same weather, for maps of your own as well:

- The same hexes are tinted and outlined in the same colors, on the floor below the grid and the tokens. Players see it only on hexes the party has explored, at the table and online. You see all of it.
- The sky dial shows it as in 3D. Point at it to read what is over the party, or what is coming and about when. A press goes to it on the map. Scenes of maps of your own have no dial: there a line under "2D" and "3D" says it.
- It moves with the party's clock, when you [rest, wait](#time-in-2d) or [count a journey](#travel-in-2d) in 2D, and while you travel in 3D. Players who watch the 2D scene see it move.
- "Moving weather in 2D", in the settings, is off at first. With it, Atlas lets its own rain, snow, sand, mist or embers move while the party stands in such weather. Atlas can only do that over the whole scene, not over a part of it. It leaves alone any weather you have set in Atlas yourself, and if you take its weather away, it stays away until other weather comes.
- The tint is made of Atlas drawings. They are locked, they do not enter Atlas's undo, and your own drawings are left alone. A click on a tinted hex selects the tint, which does nothing, and a box to select tokens with has to begin on a hex without one. Moving the map with the right mouse button works everywhere.

## Speed

- "Automatic quality", in the map's settings and on at first, draws the map less sharply while frames take longer than 26 ms, down to half the device's own resolution along each side. Once they come easily again it goes back up, a step at a time. Labels and panels stay sharp.
- If less sharpness is no help, because the browser or the script is what is slow, the map goes back to the sharpness it had and leaves it at that for a minute, then for longer each time.
- About a second after the last thing has moved, the 3D map is drawn about 20 times a second instead of as often as your screen can show, or 30 while rain, snow, dust or ash falls close by. That spares the battery and the graphics card. At the first touch, and whenever the party, the clock or the land moves, it is back at full speed.
- "Soft shadows" and "Fine detail" were one switch once. Where that was off, both begin switched off.
- Shift+P, after a click on the map, shows and hides the performance readout.
- "At rest" in the readout says whether the map is drawn less often just then. Keep the pointer moving over the map to see its full speed.
- The readout splits the graphics card's time by part: the land, soft shadows, clouds and the shade they cast. "Land, sun shade" are the frames in which the sun's shadows were drawn again too. "Script" is the page's own work. Some browsers do not let a page time the graphics card; there the readout says so.
