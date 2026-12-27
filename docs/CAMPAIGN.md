# Design: run the Revolution on a map

Status: version 2 of the design ("the long road"). Version 1 (autumn 1774 to spring 1776, seven seasons, one way to win) was published as v0.5.0 and judged: right track, but the goal was never stated, there was one way to win, the war came whatever the player did, and there was too little building and moving. This document replaces it. Contract: src/war/types.ts.

## The idea
You lead the Patriot cause in New England from the Stamp Act to independence. You build towns up, save money, win people and colonies over, place spies, wreck what the Crown depends on, raise a few armies and decide where they go. Building and moving are the game. Decisions sit on top of them. The pressures are the real ones. What comes of them is yours.

## The goal, always on screen
From the first second a plate under the date shows three roads, each with its own bar. Finishing any one wins.

1. **By arms.** Drive the regulars out of Boston.
2. **By the purse.** Break London's will to hold on (a number from 100 down to 0). Boycotts, wrecked revenue, lost cargoes, Franklin's work in London and the cost of a garrison all wear it down. Outrages against people restore it.
3. **By union.** Bring all thirteen colonies to stand together, and London's will under half. A united continent gets terms.

You lose if the cause is broken: three towns or fewer still with you, or Samuel Adams and John Hancock both taken, or, once fighting has begun, fewer than 500 men under arms. If December 1776 comes with no road finished the war goes on, and the last card says how far each road got.

## War is your doing
One number, the Crown's temper (0 to 100), is always visible, with a line saying what the Crown will do at the present level.

- Under 35: customs men and letters only.
- 35 and over: regulars are sent to garrison Boston. Until then Boston is yours to build in freely.
- 60 and over: the general seizes stores and tries to arrest leaders.
- 85 and over, or the moment you order an attack on regulars: open war.

Temper rises with riots, sabotage that is found out, open drilling, smuggling and armed musters. It falls with time, with lawful protest, and when John Adams keeps things within the law. Acts of Parliament arrive on their real dates whatever you do. Troops, arrests and fighting answer what you did. A player who keeps the temper low can win by the purse or by union without a shot. A player who wants a war can have one in 1768.

## Time
The game starts in autumn 1765 and can run to December 1776. In peace a turn is a season. Once there is war a turn is a month. A whole game is an hour or two, saved after every turn, so twenty minutes is a fine sitting.

## A turn
1. **News.** A card from a real event on its real date, brought by a person, with two or three answers. One answer is marked as what was really done.
2. **Orders.** Time stands still. There is no fixed number of orders. Each person may act once, each army may act once, each town may start one building, and everything costs coin, powder or influence. So a rich, well-staffed cause does more in a turn than a poor one.
3. **The turn plays.** One button. Riders go out, walls go up, armies march, the Crown moves too. About twenty seconds.
4. **Battles**, where armies meet. Plain rounds for now (volley, charge, dig in, fall back); the live field is the next step of work.

One line at the top always suggests something worth doing and says which road it serves. It never forces it.

## Three stores
- **Coin.** From trade: wharves, fisheries, routes, the fur trade. Spent on building, pay, spies and bribes. Armies are paid every turn, so an army you cannot pay shrinks. Saving for something large is a real choice.
- **Powder.** From mills, raids and purchase. Needed to raise, drill and fight.
- **Influence.** From presses, meeting houses, committees of correspondence and good answers to the news. Spent to persuade towns and colonies, to move Congress, and to keep a leader out of jail.

## Standing choices
Three switches, changed at any time, each with a price:
- **Boycott British goods.** London's will falls every turn; coin from trade falls; merchants cool.
- **Run goods past the customs.** More coin; temper rises; a cargo may be seized.
- **Drill in the open.** Armies learn faster; temper rises.

## Towns
The same thirteen places. Each leans to the Crown, to you, or sits between. Each has a size (village, town, port town, city) that grows as you build and trade there, and the painted map shows it: more roofs, wharves, ships at anchor. A bigger town gives more coin and more men.

**Building.** Every town has four to six building places, and each building has three levels. Level one is cheap; level three is what a year's saving buys. Kinds: wharf, fishery, shipyard, meeting house, press, committee room, powder mill, smithy, drill ground, storehouse, battery, hospital, hidden cellars, watch house, fur post (inland). Boston has the most places and, until regulars are sent, is where building pays best. Once regulars hold it, what you built there still works in secret at half strength, and a spy ring there matters more than anything.

**Fishing, hunting, the river road.** Gloucester and Plymouth fish. Springfield and the road to Ticonderoga carry furs and the trade up the Hudson to Albany. These are buildings and routes, never chores.

## People
Eleven, with faces. Each acts once a turn.

- Samuel Adams: rouses a town or a colony. Quick, and raises the temper.
- John Adams: keeps things lawful, wins moderate colonies, speaks in Congress. Slow, and lowers the temper.
- John Hancock: money, ships and smuggling.
- Paul Revere: rider. Runs the spy ring, carries warnings, leads night work.
- Joseph Warren: keeps the cause together; can die on a field.
- Henry Knox: guns, and moving them.
- Benjamin Franklin: in London. Wears down London's will; can obtain letters.
- Benjamin Church: trusted doctor of the committee. (He is Gage's informer. While he is unsuspected, the Crown learns one of your secret orders each turn. A spy ring in Boston can unmask him.)
- George Washington: comes when there is a war and Congress has an army to give.
- Thomas Gage and Thomas Hutchinson: the other side, seen through rumour, spies and letters.

They remember refusals. A leader with low trust acts on their own.

## Secret work
Two kinds of order, both risky. Every one states its chance of being found out before you give it.

- **Spies.** Set a ring of eyes in a town. In a Crown town it shows the regulars' true numbers and next aim, and warns of arrests. Read the mail. Unmask an informer.
- **Sabotage.** Spike guns, carry off powder from a fort, burn hay and forage, turn back or destroy a taxed cargo, burn a revenue ship. Success hurts the Crown's purse or its army. Being caught raises the temper and can cost the person their freedom.

## Armies
At most four, each under a named commander, improved and never multiplied. Before any war they are militia companies: raise them, arm them, drill them, move them, all at a cost in coin, powder and temper. Every army may do one thing each turn without limit from anything else: march (two roads in a season, one in a month), drill, dig in, guard a town, or, in war, raid and attack. Unpaid or idle militia go home at harvest.

## Neighbours
- **Twelve other colonies**, shown with Massachusetts as a row of thirteen seals. Each leans. Letters, committees, envoys and what happens in Boston move them. Congress meets when enough are with you.
- **Native nations.** The Stockbridge Mohicans, the Oneida and the Mohawk have their own aims and answer an envoy accordingly: trade, scouts, or to be left alone. They are never targets, and never land to be gained.

## Leaving the history
**Fixed:** acts of Parliament and their dates, winters, sailing times from England.
**Yours:** whether troops ever come to Boston, whether there is a massacre, what happens to the tea, when and whether the fighting starts, who lives, who is taken, which road wins.

After each great moment a card shows two columns, *Your war* and *What happened*. The second comes only from HISTORY.md. The first is always marked as invented.

## The British
The general has one aim at a time, chosen from the temper and the map: watch, garrison, seize stores, arrest leaders, break an army, open another port. Each aim has a plain rule. Rumour tells you roughly; a spy tells you for sure.

## Risks, and how each is tested first
1. *One road is always best.* Bots that each follow one road play thousands of games. Every road must be winnable on the middle setting, and none may win more than two games in three on the hardest.
2. *A beginner is lost.* A bot that only follows the hint line must win most games on the easy setting and about half on the middle one.
3. *Forty turns of peace drag.* Every turn must offer at least three affordable orders, and the map must visibly change at least every other turn.
4. *The big battle stutters.* Unchanged: prove 400 figures on a phone before the live field is built.

## Order of work
1. This design: the long road with plain battles. Judge it here.
2. The battle for Boston at full size, live.
3. Boston's own city view.

## Facts to source before they appear on screen
Every news card from 1765 to 1774; Franklin in London and the Hutchinson letters; Benjamin Church; John Adams and the soldiers' trial; the Gaspee; each colony's part in the Stamp Act Congress and the Continental Congress.
