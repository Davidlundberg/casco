# Casco roadmap
The Revolution run from a map of New England. Spec: docs/SPEC.md.

## Now
- v0.1 (2026-12-25): age one (1754 to 1758) and one battle, playable from a link on iPhone. Built and tested in browsers at iPhone sizes; not yet tried on a real iPhone.
- v0.2 (2026-12-25), village interface redesigned after the first playtest: a command bar (Build, Improve, Troops, Muster) replaces searching the map; the game chooses and shows the ground, and the goal ribbon always leads to the next step, so nothing needs hunting or dragging. All ten plots fit on one screen. An early muster now meets a small raid: following the goals and hints alone used to lose more than nine times in ten.

- v0.2.1 (2026-12-25): Build never refuses. The first stores pay for the stockade; anything dearer is ordered and starts by itself. A stopped clock says so, and an open game takes a new version by itself. Passing messages leave on time on slow phones too.

- v0.3.0 (2026-12-26): a new game. Boston on one large map, 1765 to 1777: build the town, trade by road and sea, deal with five Native nations, spy, and fight the war in fourteen chapters from the stamped paper to Saratoga. Real-time strategy by taps, painted isometric look, three difficulties, battles that can be lost. It replaces the Casco Bay village of v0.1 and v0.2. Played from start to end by taps in browsers at iPhone sizes; not yet tried on a real iPhone.
- v0.3.1 (2026-12-26): a phone that has an older version now takes the new one by itself. Before, the new one was fetched but waited until every old page was closed.

- v0.4.0 (2026-12-26): a second game beside the first, opened from the top button on the title: The Revolution, 1774. You lead the cause across New England by seasons, autumn 1774 to spring 1776: thirteen named towns on one painted map that changes with the season, six real people to send (Adams, Hancock, Revere, Warren, Knox, Washington), with Gage and Hutchinson against you, at most four armies, envoys who open trade and win towns over, building in any town, and battles at Concord, the hill above Charlestown, Ticonderoga and Boston that can be fought, avoided or lost. After each one a card sets what you did beside what really happened. Design: docs/CAMPAIGN.md. Played to the end by taps and by random tapping in browsers at iPhone sizes, and a phone holding v0.3.1 was rehearsed taking this version; not yet tried on a real iPhone.

- v0.5.0 (2026-12-26): the campaign is the game. The main page opens straight into The Revolution, 1774; the 1765 town game and its code are removed, and the address the campaign was first tried at forwards to the main page. A saved war carries over. The title shows the version. A phone holding v0.4.0 was rehearsed taking this version in both browser engines; not yet tried on a real iPhone.

- v0.6.0 (2026-12-27): the long road. The game is now Boston, 1765: it starts in autumn 1765 and can run to December 1776, by seasons in peace and months in war. The goal is always on screen, with three roads to win: arms, the purse, union. War comes only by your doing, through the Crown's temper; in peace the Crown still sends detachments and columns. Coin, powder and influence pay for orders, with no cap on their number, and standing choices are switched at any time. Buildings have three levels and towns grow. Eleven people, now with John Adams, Franklin and Church. Spies and sabotage. People and armies are pieces moved on the map, with two militia companies from the first turn. A calendar of 46 real events on their real dates, with mirror cards. Balance tested with five kinds of test player on three levels. A war saved by an older version does not carry over. Design: docs/CAMPAIGN.md. Not yet tried on a real iPhone.
- v0.6.1 (2026-12-27): fixes from a second stranger playtest. A war now always ends: a garrison shut in by enough men starves, the number needed to storm no longer climbs, and every war closes by December 1776. Storm and attack cards state the real odds in numbers and ask first only when the odds are bad. Each road shows its target and a short next step. A piece picked up from the map is walked to the suggested town. Too-far moves say why. Forecasts match what arrives.
- v0.6.2 (2026-12-27): fixes from one whole game played by taps. The suggestions no longer send Samuel Adams or John Hancock on secret work once being caught means arrest, and never anyone on worse than one chance in three; before, following them could lose the game with a siege half won. A risky order now names who would be taken. A suggested town that lay under the piece's bar is brought into view. A company standing guard can be sent where the suggestion says. The ending says how far each road got, without a next step.

## Next
1. Judge this version by play.
2. The battle for Boston, live, at full size. First prove 400 figures on a phone.
3. Boston's own city view.

### Known weak spots
- Battles are still plain rounds.
- Powder piles up late in a peaceful game.
- A calm, lawful game stays quiet until 1774.
- Arms is the surest road on the fair level now that sieges work. Purse and union may need easing.
- No real iPhone test: there is no Xcode on the build machine.

## Later
- Yorktown, 1781. Sound. Native iPhone wrapper.
