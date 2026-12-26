# Casco: first version (age one and one battle)

A village-to-city game anchored in history, played upright on an iPhone, muted, in 20-minute sittings.
Setting: a fictional English village on Casco Bay, Maine (then Massachusetts), 1754 to 1758.

## What this game is for, and what it rules out
- Simple: improve a village, town, city and its troops, with less free movement than a classic real-time strategy game.
- 20 minutes or hours. Good graphics. Nothing depends on sound (v1 has none).
- No farming and no packs: no collecting taps, no real-time timers, no daily rewards, no currency for sale. Town time only runs while the game is open and visible.
- No troop spam: never more than 4 companies (3 in this age), no unit spawning, no dragging.

## Loop
Season = 60 s at 1x. Spring 1754 to late summer 1758 = 18 seasons. Time runs or is paused.
Food, timber and coin flow in by themselves up to a storage cap. About every 40 s the player can afford something and must choose.
Ten fixed plots: 5 green, 2 field, 1 stream, 2 shore. Green plots are the squeeze: the first homestead and the required meetinghouse leave 3 for homesteads 2 and 3, smithy, muster ground, garrison house, truckhouse. Pulling down refunds half.
| building | max | does |
|---|---|---|
| homestead | 3 | each one musters ONE company (start with 1); L2 bigger company; small coin |
| meetinghouse | 1 | required to call the muster; resolve in battle |
| smithy | 1 | better-kept locks: accuracy, faster loading |
| muster ground | 1 | drill: loading speed, resolve |
| garrison house | 1 | strong cover for the rear line; L2 swivel gun |
| truckhouse | 1 | fair trade with the Wabanaki: coin, and a smaller raid |
| corn / cattle | 2 / 1 | food / less food plus coin |
| sawmill | 1 | timber |
| wharf / flakes / cooperage | 1 each | coin / food / coin from timber staves, plus more storage |
Stockade 1 and 2: reduces breach damage, covers the rear line.
About 6 event cards, each with two real choices whose effects are stated before choosing, no trick options.
The player calls the muster when ready (needs: meetinghouse, stockade 1, 2 companies). Waiting makes the town richer but the raid larger. In late summer 1758 it comes regardless.

## Battle, 3.5 to 5.5 minutes
Same map, camera moves north. Three lanes: stone wall, road, woods. Player first places each company in a lane (tap company, tap lane; two may share). Bands come down the lanes cover to cover in 3 waves. Companies load and fire by themselves. Four orders, big buttons:
- **Hold fire**: keep loaded guns until told, or until the enemy is on top of them. Toggles.
- **Volley**: all loaded guns at once. Deadly close, wasted far away; breaks resolve.
- **Charge**: with hatchets and clubbed guns. Wins against a shaken or reloading band, loses against a loaded, steady one.
- **Fall back / Advance**: move to the rear line, recover resolve, get garrison cover. Leaves the lane open to the village edge.
The skill is patience: hold, volley at close range, charge what wavers, fall back before breaking.
A company at 0 resolve breaks, runs behind the stockade and is out for the battle; nobody is ever deleted, men return.
Bands that get through burn a building. The raid ends when raidWill hits 0. Loss = all companies broken or 3 buildings burned: damage stays, play goes on, a new muster can be called a season later (raid the same size or smaller).
Pause is always available and orders can be given while paused.
Balance targets (bot-tested, average town): no orders at all wins under 25%; sensible orders 65 to 85%; excellent timing over 90%. A beginner who builds only what the goals ask for, musters when told, and follows the battle hints wins at least 85%.

## End
Victory card: what was built, companies and captains by name, what each choice led to, then "1765: the port" as next age, honestly marked not built yet. Offer keep building or start over.

## Look and interface, second direction (the first was rejected in review)
First direction failed because: faceted low-poly reads as a generic mobile game; ball trees and bare lawns; the town is far away and small; app-like slabs cover 20 to 50% of the screen; choices are text lists.

**Bar: a still should pass for a frame of a modern Age of Empires on a phone.** Dense, textured, weathered, lived-in.

World
- Smooth-shaded, textured PBR materials. Textures drawn in code to canvas at load (albedo + normal + roughness): cedar shingle courses, clapboard, squared logs with chinking, planks, brick, fieldstone, thatch, packed mud, meadow, tilled soil, sand. No visible facets on ground, foliage or people.
- Trees: branching trunks with alpha-tested leaf-cluster cards and dome normals; tall ragged white pines; dense undergrowth. Meadow of instanced grass blades and flowers, thinning into worn paths.
- Terrain blended by noise masks between grass, dirt, mud and sand; ruts, puddles, leaf litter. Baked contact shadow under everything.
- Water with depth colour, fresnel sky, moving normals, sun glint and soft foam. No drawn white dashes.
- Buildings 1.35x larger with real construction: rafters, window reveals, door frames, sagging ridge, chimney caps, moss, wood piles. Yards full of the work done there.
- People with human proportions and clothing silhouettes, doing jobs: sawing, hauling, hoeing, mending nets.
- Low golden sun, soft shadow, cool sky fill, gentle distance haze, light colour grade.
- Camera closer and lower with a long lens. Nothing the player needs may be found only by moving the camera: the game frames the ground it is talking about. Panning and pinching are there for looking, never for playing.
- Budget: under 160 draw calls, under 450k triangles including shadows, texture memory under 60 MB, 30 fps floor on recent iPhones, with an automatic quality step-down.

Interface
- The world owns the screen: the interface covers at most 20% of the village view and 25% of battle. No full-width slabs.
- Objects, not cards: carved dark walnut, wrought iron and worn brass, drawn with layered CSS/SVG textures, lit from the same side as the world. Illustrated icons (sheaf, squared log, silver dollar), not line icons.
- Nothing may need hunting or dragging. The whole village is played by tapping what is on screen.
- Village: slim resource plaque at top (icon + number; tap for rates), date medallion with a season ring that fills, pause as one button under it (the ribbon says when time stands), and the goal ribbon.
- Command bar along the foot, within the bottom 112 px: four round medallions with name tags, like the battle orders, at least 56 px. **Build**, **Improve**, **Troops**, **Muster**. Build and Improve carry a small brass count of what can be afforded now; Muster glows when ready. On the first launch Build has a pulsing ring.
- Goal ribbon: never folds away. It says the next thing to do in plain words, with the cost still missing ("Build the stockade. 12 more timber."). Tapping it opens the right tray with the right tile picked, or the muster when all is ready.
- Tray: along the bottom, at most 38% high, one row of picture tiles rendered from the real 3D models (the stockade is drawn), with arrow keys to reach tiles beyond the edge. Tap a tile for its one-line effect, cost in icons, wait and one button. History line behind a small "i".
  - Build: every building still to be had, plus the stockade. What the muster needs comes first with a red "Needed" flag, then what can be paid for. The game picks the free ground and the camera frames it. Build never refuses for want of stores: what cannot be paid for yet is ordered and starts by itself, and the first stores pay for the stockade at once. With no ground of that kind the tile is greyed: "No open ground. Pull something down." Once work starts the tray closes and the whole village shows it going up.
  - Improve: everything standing. Burned first (Repair), then improvements that can be paid for, other improvements, work in hand with its progress, and the finished. Upgrade, Repair, Pull down.
  - Troops: one tile per company with captain and men, and up to three keys for what makes it better (its house, the smithy, the muster ground), each leading to its Build or Improve tile; plus a tile for the next company while there is room for one.
  - Tapping a plot or building in the world still opens the tray for that ground.
- Muster list: each unfinished need has a key that leads to the tile that meets it.
- Battle: each company has a small standard floating above it on the field (men, resolve, loaded). Tapping it brings up four round order medallions in the thumb zone. Range is shown on the field as an arc that warms as the enemy closes, plus one word. The raid's will is a slim bar.
- Title: a composed low shot of the bay at golden hour, engraved lettering, no dark gradient bands.
- Kept rules: portrait, safe areas, 44 px targets, 16 px body text (14 px allowed for small numerals labels), 4.5:1 contrast, Libre Caslon, plain short words, offline, no external requests, no emoji.

## History rules
docs/HISTORY.md is the only source for on-screen history. The Wabanaki are named as peoples with reasons (land taken past agreed lines, scalp bounties) and never as "savages", "hostiles" or faceless enemies.

## Later
Ages 1765, 1775, 1781; sound; native wrapper. Do not build hooks for them beyond what types.ts has.
