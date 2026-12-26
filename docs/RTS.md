# Boston: a real-time strategy game, 1630 to 1777

Read with HISTORY.md (the only source for on-screen history). This replaces the single village and everything that was built around one screen.

## The promise
Start with a handful of settlers on an empty shore and build Boston: huts, town, city. Fish the bay, hunt inland, trade with the native nations and up the Hudson, fight for forts and passes, send a spy, take the cannon at Ticonderoga, haul them home and drive the British out of Boston.
It should feel like Age of Empires from the first look to the last.

## The map (160 x 160 tiles, one world, no loading)
2:1 isometric, painted sprites. sx = (x - y) * 48, sy = (x + y) * 24 at art scale. x runs to the lower right, y to the lower left. Geography is condensed and says so on the title screen.
- **Boston** (home) on the shore at about (112, 92), sea to the east and south-east, islands in the harbor, Castle Island at (134, 100).
- **Charlestown** hill (112, 74) north over the river mouth; **Dorchester Heights** (120, 106) south, looking over the harbor.
- **Charles river** from the west into the harbor. **Connecticut river** at x about 62, north to south, with **Springfield** (62, 96). **Hudson** at x about 24, with **Albany** (24, 70).
- **Fort Ticonderoga** at (28, 18), by the lake in the north-west. A trail runs from Albany north to it, and the post road from Boston to Springfield to Albany.
- **Native towns**: Massachusett at (92, 108), Nipmuc at (78, 84), Mohican at (36, 88), Mohawk at (14, 52). They are nations with people, goods and a will of their own, not enemies by default.
- Deep forest with deer, meadows, hills, swamp by the shore, fishing grounds, granite, clay.
- Everything outside home starts as unexplored parchment. Exploring is part of the game: the scout and every company lift it.

## Ages
1. **Settlement, 1630.** Huts, corn, fish, palisade. First trade with the Massachusett.
2. **Town, 1690.** Clapboard, wharves, garrison, smithy, shipyard. Road west, beaver trade, war on the frontier; the French forts.
3. **City, 1765.** Brick, market hall, Long Wharf, lighthouse. Stamps, troops in the streets, tea. The British hold Castle Island.
4. **Revolution, 1775.** Minutemen and Continentals, the spy's best work, Ticonderoga, Knox's train, the Heights, the evacuation.
Each age changes the look of the town, opens buildings, tech and places, and raises the stakes. A full game takes 6 to 8 hours, about 90 to 120 minutes an age, saved all the time, and every 5 minutes must bring something decided, won or found. The length comes from more to do, never from slower gathering, longer waits or bigger prices. A sitting of 20 minutes always reaches a goal worth reaching.

## Length: what fills the hours
Each age is a campaign of its own with 5 or 6 chapters. A chapter is 15 to 25 minutes, has its own aim, place on the map, new thing to use and a fight or a hard choice, and ends at a good place to stop. Chapters in an age can mostly be taken in the player's own order.
1. **Settlement:** first winter, the palisade, the fishing fleet, the neighbours, the road inland, the first war and what it cost.
2. **Town:** the wharves, the Connecticut valley, the frontier war, privateers, the expedition by sea, the French forts and Ticonderoga.
3. **City:** the great works, the Hudson trade, stamps and troops, the spy network, tea, the closed port, arming in secret.
4. **Revolution:** Lexington Road, the siege and Charlestown, Ticonderoga and the gun train, Dorchester Heights and the evacuation, then **1777**: the British come back down from Canada by the lake and the Hudson. Lose or hold Ticonderoga, delay them in the woods, stop them at **Saratoga**.
After the end: go on building in the same world, or start again with another difficulty, another first landing place and other neighbours' moods, so no two games open the same.
Places change hands and come back into play in later ages, and the city built in one age is the one defended in the next.

## Economy
Stores: food, timber, coin, and from age 2 **powder** (every volley and gun uses it; made at the powder mill, bought, or taken).
Villagers work in sight, carry 10, walk to the nearest drop. Berries, corn, fish, deer (a hunter needs no order beyond "hunt"), timber, clay is not a store.
**Trade routes** are the city's wealth: pick a partner once, and a wagon or sloop goes back and forth by itself for as long as the road is safe. Partners: Massachusett, Nipmuc, Springfield, Albany, Mohican, Mohawk, and by sea the Banks and the West Indies as fishing and carrying voyages. The way out is visible on the map and can be raided.
Start: 6 villagers, stores that pay for the palisade, a house and more. Population 15 to 80. No farming loops, no waiting walls: stores never pile up for want of something to do.

## The nations
Each has **standing** from -100 to 100 and a mood in one word. Gifts, trade and kept promises raise it; taking their land (building or felling near their towns), broken words and war lower it. High standing: better trade, guides who lift the map, warnings of raids, a company of allies who come when asked. Low: they close the road, or fight for their land. They can be made peace with. Never a target for bounty or plunder; no reward for attacking a town.

## Fighting, from the first ten minutes to the end
- **You go to them.** Places to take: French post on the Connecticut (age 2), Fort at the lake (age 2 to 3, French), Castle Island, British camp at Charlestown, Ticonderoga (age 4). Each has walls, defenders, sight and a prize: guns, powder, stores, road safety. A place once taken is held with a garrison and can be fought for again.
- **They come to you.** Raids by land from about minute 6, every 4 to 7 minutes, never the same place twice; privateers against the wharves; British landings in age 4.
- Companies: at most 4 of foot, improved and never multiplied, 12 to 16 men; plus the **gun train** (up to 3 guns, captured or cast), and one **ranger company** as scouts from age 2 if standing allows allies. No soldier-spam.
- Orders by tap: march, attack, take the place, hold, volley, charge, fall back, build a breastwork here. Terrain counts: hills see and shoot farther, woods hide and cover, rivers are crossed at fords and bridges, walls stop men until guns or fire open them.
- Guns are slow, need powder, break walls and drive off ships.

## The spy
From age 3: one agent. Send to a place: after a while brings back what is there, and shows the enemy's next move and time on the map; or steals powder, or spreads a false report that sends a landing to the wrong shore. Risk shown in plain words before you send. If caught, gone for a while and the enemy is warned.

## The end
Age 4 runs: the powder alarm, Lexington Road (hold the road), the British shut in Boston harbor's south side and Castle Island. Take Ticonderoga; the guns must be hauled 80 tiles by ox sledge over rivers while raiders strike at them; set them on Dorchester Heights; hold the Heights through one great counter attack. Then the fleet sails: Boston is free, the great turning point. The war moves to the lake and the Hudson, and the surrender at Saratoga in October 1777 is the **win**. The player's own city is the American lines and town, and the British hold the harbor, the Castle and Charlestown from 1775. **Lose:** the town house burns. Then carry on from before the last attack.

## What keeps it a phone game
Portrait, one thumb, tap only; one finger pans, two pinch, buttons jump. Forgiving taps (28 css px). Work by numbers from the store plaque. Villagers never stand idle for long. Build never refuses: a ghost stands on good ground already, short stores means it is staked out and starts by itself. The palisade is one tap. One goal line leads to the next thing to tap. A second line of open aims (up to three) in the big map lets the player choose: trade, explore, fight. Pause with orders allowed. The large map is one tap away, and tapping a place there offers what can be done with it: go, trade, gift, scout, attack.

## Buildings
Town house (centre), house, corn field, lumber yard, wharf, palisade, garrison house, trading post, smithy, blockhouse, shipyard, powder mill, market hall, lighthouse, shore battery, liberty tree, meeting house. Long Wharf and Faneuil Hall are the two great works of age 3. Outside home: breastwork, and garrisons in taken places.

## Look
The bar is `art/src/iso/concept.png`. Everything painted, warm light from the upper left, soft shadows, smoke, waves, flags, powder smoke that hangs. Unexplored land is old parchment with ink coast; seen land out of sight is a little dim. The city must look full and thriving by age 3: people in the streets, carts, boats, smoke, no bare lawns. At least 30 frames a second on a recent iPhone.

## Tests that decide
Bots with a goal-following, unhurried player finish each age in 80 to 130 minutes and win 60% or more; no two chapters ask for the same thing; no stretch over 60 s without something the player can do; at least one fight every 7 minutes after minute 6; the palisade in the first two taps; every place on the map can be reached; nobody gets stuck.

## Order of publishing
The Revolution comes first, because that is the game asked for.
1. **First release: 1765 to 1777** (ages 3 and 4). It opens in a small, shabby port of 1765 with 6 villagers' worth of work to do and lots of empty ground; the player builds it into the city. Redcoats are in the streets from 1768: before April 1775 the conflict with them is smuggling, spying, hidden powder, hauling guns out of sight and standoffs that can go wrong, with raids and privateers elsewhere on the map. From April 1775 it is open war, for well over half of the release.
2. **Then 1630 and 1690** as the earlier ages. From then on a new game can start in any age, and a city grown from 1630 carries into the Revolution.
Before 1775 the British army is never shown as an enemy to be shot at: it is the town's own government, and saying otherwise would be false.
