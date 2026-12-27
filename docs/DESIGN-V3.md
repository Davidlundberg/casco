# Design v3: the map is the game

2026-12-27. The owner approved this design and its first proof. Built so far: the 1774 slice only (roads.html, src/roads), beside the v0.6 game. The rest waits for his verdict on the slice.

## Why v0.6 failed
Measured on v0.6.2, Fair:
- 98% of orders are picks from lists; 1.3% are marches and 0.5% attacks. Position decides almost nothing.
- The Crown's garrison never moves. About 1.6 Crown piece moves in a whole game.
- Two of the three victories (purse, union) are meters with no map component.
- Powder taxes every army action. A player who raises and drills sits at 0 powder for nine game-years.
- The attack forecast reads headcount only. 4,000 men at average drill with 3 powder or fewer lose every time against 1,800 regulars, and the game calls it "a fair chance".
- Balance was tuned on a test player that wins by writing letters and building. Its win rate described a different game from the owner's.

Verdict: not fixable by tuning. The skeleton (buy effects with three currencies from menus) is wrong for "a strategy game of moving troops, people, and influence".

## The model
Firelock's Book 7, "The whole war", which the owner loves: few pieces, one order each per season, free movement along roads, position as the weapon (standing on a road shuts it), enemy intent shown beforehand, an honest preview before every fight, shortages that weaken but never forbid. Board games add the politics: Washington's War and Twilight Struggle (influence as markers that spread by adjacency), 1775 (men muster where you have support), Into the Breach (the enemy's next move is drawn on the board).

## Rules in one page
**Board.** About 18 places joined by real roads and sea lanes: Boston and its ring (Charlestown, Cambridge, Roxbury, Dorchester Heights, the harbour islands), Concord, Salem, Newburyport, Portsmouth, Worcester, Springfield, Plymouth, Providence, Hartford, Albany, Ticonderoga, and a road south to New York and Philadelphia. London sits at the sea edge.

**Pieces.** Yours: named leaders (Samuel Adams, John Adams, Hancock, Revere, Warren, later Knox, Washington, Greene, Putnam, Arnold), up to four armies, Knox's guns. The Crown's: regiments in Boston and at the Castle, columns that march out, warships that land men, officials (the governor, the customs men). Every piece stands in a place and is tapped to be moved.

**A turn.** Each of your pieces gets one order: move along a road, or do one thing where it stands. That is 5 to 9 orders, each "tap the piece, tap the place". No coin, no powder count, no influence count. Then "End the season": everything moves at once and fights resolve.
- Leader, where he stands: win the town (adds support), found a committee (the town then spreads support and musters men by itself), carry news (Revere reveals Crown plans and lets armies march one road further).
- Army, where it stands: muster (men come from friendly towns nearby), drill, dig in, hold a road (shuts it to the Crown), strike.
- One road a turn is free. Two roads leaves the army tired. Nothing else is spent.

**Influence is territory.** Every town shows support as pips, yours or the Crown's. Leaders add pips where they stand; a town with a committee passes one to a neighbour each turn; a garrison holds its own town down and angers the towns next to it. Friendly towns muster militia; hostile ones feed the Crown news.

**Powder is a place.** Stores sit on the map (Concord, the Powder House, Portsmouth's fort, Ticonderoga's guns). An army with an open road to a store fights at full strength, otherwise at two thirds, and the screen says so. Nothing is ever refused for lack of it. The Crown marches for stores, as it did; you move them, guard them or seize them first.

**The Crown plays on the same roads.** Before you move, its intentions are drawn as arrows ("700 men, Boston to Concord, for the stores"). Arrows are sometimes wrong unless Revere or a watch in Boston confirms them. Columns can be met, blocked on a road, or cut off from Boston and forced to give up.

**Fights are previewed honestly.** Every army that can reach the place may join. Before you commit: "You 4,000, them 1,800. You will win. You lose 300 to 450; they fall back to Boston. For you: numbers, friendly town. Against: none." At two to one in real strength the winner is certain; only losses vary. Closer fights show a chance and what would raise it.

**Three ways to win, all on the map.**
- Arms: close the ring. Hold Roxbury and Cambridge with armies and put Knox's guns on Dorchester Heights; the regulars sail.
- Purse: London's quay fills with a bill for every regiment beaten or left cut off, and every port town closed to its trade. When it is full, Parliament lets go.
- Union: leaders travel the road south and win New York, Philadelphia and the colonies beyond. Nine of thirteen with you wins.
They compete because pieces are few: Adams in Philadelphia is not holding Worcester. You lose if support collapses or the leaders are taken.

**Time.** About 30 turns for 1765 to March 1776: years at first, seasons from 1773, months in the war. Troops from turn one. A second start at 1774 for a 20-minute game.

**History.** The 46 real events stay, placed on the map as situations (the stamp master lands at Boston; the Powder House is emptied), and the "what you did, what really happened" cards stay. Tentative items in the research are sourced before they reach the screen.

## What is kept and what goes
Kept: the painted map and town art, pan and zoom, piece tapping, the turn film, the calendar and mirror cards, saving, the portraits.
Replaced: all menu orders, the three currencies, the meters, the Crown's dice, the hint that names an order, the test players.

## Proof before the rest
One slice first, plain art allowed: autumn 1774 to spring 1775, eight places around Boston, three leaders, two companies, one Crown column with its arrow, one fight card. Playable on the phone link. If moving those pieces is not fun, the design is wrong and we stop there.

## Tests that match the owner
- A test player who plays army first and ignores advice wins a fair share on Fair.
- A random player never meets a turn with fewer than three moves that change the map.
- Every fight preview is checked against 1,000 runs of the fight.
- No order is ever refused for a missing resource.

## What the slice settled, and what it left open
- The levels are set by a plain player who raises men and marches, not by a test player that tries every order: 87% on Easy, 59% on Fair, 33% on Hard. That is why the April march is 1,200, 1,500 and 2,000 men; the real one was about 1,700 (docs/HISTORY.md).
- The April march is the same size in every game of a level and is shown from the first month. When its size was drawn at random, that draw decided the game.
- The first month is always arrest warrants. A landing in the first month settled the game before the player could act.
- Open: both companies massed at Cambridge turn April back almost every time. In the full game the Crown needs a way round a strong place, or more roads out of Boston.
- Open: a second arrow in the same month is rare, so splitting the companies is seldom a real question.
