# Build spec for design v4

Read DESIGN-V4.md first: it says what the game is. This page holds the numbers and the parts. The contract is `src/cause/types.ts` (rules) and `src/cause/ui/parts.ts` (screens). Page: `cause.html`, code `src/cause`, save key `casco.cause.v1`, test hook `cause.html?test=1&seed=N` -> `window.__cause = { g, sim, speed(n) }`. Working title on screen: **The Cause, 1773**. All numbers live in `src/cause/sim/data.ts` so balance can be tuned in one file; starting values below.

House rules for code: TypeScript strict, no new packages, small files (under about 350 lines), no dead code, comments only where the reason is not plain. The CSP forbids inline style attributes: set styles from script or CSS files. Words on screen: short plain sentences, no jargon, no dashes used as punctuation, American spelling as in the rest of the game. History only from docs/HISTORY.md. Never a scalp bounty. Native nations are never a target, never land to win.

## Places
Start support (3 = heart and soul): Boston 2, Concord 3, Worcester 2, Cambridge 1, Charlestown 0, Salem 0, Providence 0, Newburyport -1, Springfield -1, Portsmouth -2, Gloucester -2, Plymouth -2, Ticonderoga -3 (fort, a small Crown post of 240 men behind walls, cannon). Held at the start: Boston, Concord, Worcester.
Roads: as in `src/war/sim/data.ts` (including the three edge places: Portsmouth-Newburyport, Springfield-Worcester, Ticonderoga-Springfield). Ports: Boston, Charlestown, Salem, Gloucester, Newburyport, Plymouth, Providence, Portsmouth.
Stores (powder and arms) at the start: Concord ours, Worcester ours, Portsmouth the Crown's (Fort William and Mary, guarded by a handful of men), Ticonderoga the Crown's.
Plots: Boston 6; Salem, Cambridge, Providence, Worcester 5; Charlestown, Newburyport, Portsmouth, Springfield, Concord 4; Gloucester, Plymouth 3; Ticonderoga 2 (battery and fur post only). Boston starts with wharf 2, market 1, press 1, meeting house 1; Salem wharf 1; Gloucester fishery 1; Concord cellars 1; Providence wharf 1.
**Held** = no Crown men there, and (support 2 or more, or a company of ours there). **Win** = 9 or more of 13 held after the last season (summer 1776, turn 12). There is no early loss and no early win.

## Coin and building
Start 24 coin. Each held town gives 1. Trade buildings, coin a season by level: market 2/4/6 (any town; a company in it enlists men for 3/6/9 coin less), wharf 3/5/8 (ports; nothing while its port is shut or, in war, half rounded down, except level 3 which always works), fishery 2/4/6 (Gloucester, Plymouth, Salem, Newburyport; the town no longer falls a step from pressure at level 3), fur post 3/5/7 (Springfield, and Ticonderoga once taken), shipyard 1/2/3 (ports; and each trade route by sea from this town gives 1 more a level). Income only from held towns. Boston's port shut: Boston's wharf, shipyard and route give nothing below level 3.
Price 12 / 18 / 24 by level. Two builds a season in all. Only in held towns (Boston may still build cause and war kinds that can be hidden: press, meeting, committee, cellars, while regulars hold it, if support is 2 or more). It stands at once in the picture; it works from the end of this season. It can be taken back the same season.
Cause: **press** 1/2/3 = that many neighbouring towns below two steps come one step nearer at the season's end, never past two (choose the ones nearest two, then alphabetical; not towns with Crown men; a town hears one press a season, however many print around it). **meeting** 1 = saves a step the Crown would take, then needs a season to recover; 2 = saves the first step every season; 3 = and this town comes a step nearer each season. **committee** 1 = the Crown's numbers are always true, and all its plans in a fight here or next door are seen; 2 = calls 100 more militia from this town; 3 = neighbours call 100 more too.
War: **drill** 1/2/3 = a company here gains one drill a season (to 3) and 50/100/150 more men. **armory** 1/2/3 = a company here is armed (worth 1.3 a man); the level is how many companies it can arm in all. **battery** 1/2/3 = whoever defends here loses 10/20/30 in a hundred fewer. **cellars** 1/2/3 = a store here is safe from a column that takes the town; secret work here is caught half as often at 2; 150 more militia at 3.
Trade routes: Hancock opens one from a held port (3 coin a season, one a port; cut while that port is shut; in war half). Envoys open one with each nation (3 coin a season).

## People (five seats; Franklin, Samuel Adams, John Adams, Revere sit at the start)
Hancock and Warren have offered from the first season and one can take the fifth seat at once. Knox offers from spring 1775 or when war begins. Washington offers from summer 1775. Changing the table is free, once a season; whoever leaves can come back later. A person travels anywhere and acts in the same season. All targets need no Crown men in the town, except Boston, where anyone can still work.
- Everyone: `speak` at a town (not a fort): one step nearer, never past 2. The third step takes an Adams (`rouse`, `steady`), a level 3 meeting house or a card. `envoy` to Stockbridge or the Oneida: opens trade the first time; the second time puts their question to you as a card.
- Franklin sits in London until his recall or spring 1775: `calm`, half a step of patience a season (a whole one while `double`, a third... use a quarter after the letters are printed); `letters`: next season's Crown marches come a third weaker and their plan is certain. Then in Philadelphia. He cannot speak in towns before he is home.
- Samuel Adams `rouse`: two steps, London loses one. (`speak` is his quiet one.)
- John Adams `steady`: one step, and this town cannot lose any step this season or next. He has no plain `speak`: this is his.
- From autumn 1774 John Adams, Samuel Adams, Hancock, Franklin can go to `congress` in Philadelphia: 10 coin a season in peace; in war 200 men to the company nearest the Crown. Franklin counts double.
- Revere: secret work at half the risk; `warn`: the town the Crown marches on calls out double militia. - Hancock `route`. - Warren `raise`: 300 men to the company in that town, or 300 new men as a company if there are fewer than four. - Knox `guns`: once Ticonderoga is held, brings its cannon to a company in any held town: that company has guns (worth 1.5). `fortify`: battery one level up here, free. - Washington `command`: companies in that town fight a quarter better, and all of ours gain a drill step the season he first sits.
Caught: held by the Crown for three seasons, then exchanged. Warren standing in a town where a battle is lost: one chance in three he falls.

## Secret work (rows in a town's Secret tab; given to a person, shown with the chance of being caught; base chance halved for Revere and by cellars 2)
`watch` Boston (safe): the arrows are certain, and this season's marches meet double militia. `spike` Boston while regulars hold it (1 in 2): next season's Crown men are worth a fifth less. `burn` at a port while patience is 3 or less, or war (2 in 3): trade by sea is safe for four seasons, London -1. `hide` a store of ours (safe): the column finds nothing. `steal` the Crown's store at Portsmouth or Ticonderoga (1 in 2): it becomes ours at the nearest held town, London -1. `sway` a town at 0 or below (safe, any person): two steps where people are against you, one where they waver.

## Companies (at most four; two at the start: Concord militia 500 at Concord, Worcester militia 500 at Worcester)
Every season a company in a held town gains 100 men (cap 1,500). Orders: `march` up to two roads (a fight if Crown men are there); `stay` (default, gathers men; the town comes a step nearer, up to two); `dig` earthworks (2 at most, each 15 in a hundred fewer losses defending); `seize` a Crown store in a town where it stands (Portsmouth: a bold act, London -1; Ticonderoga falls with the fort, London -1). Army tab also has `raise`: a new company of 300 in a held town without one, once a season, free, while there are fewer than four. `enlist`: 300 men join a company at once for 15 coin, less with a market in its town.
Attacking regulars (not the fort) is war at once.
Word of a fight won brings the town and every neighbor below two a step nearer. If you gave the Mohicans your word, 50 volunteers join a company of ours, once, when it is war. Break the word to the Oneida and their trade ends for good.
Each store of ours makes all our men worth 10 in a hundred more (30 at most).

## London's patience: 4 steps
Starts at 4. **At 2 or less**: London means to shut Boston's port two seasons later, never before spring 1774, and `g.warning` says so until then. Win patience back to 3 before that and nothing happens. When it shuts, the garrison crosses. If patience is won back to 3 later, the port opens and they leave. **At 0**: war, for good; the garrison is larger, and ships bring more each season up to a limit. War cannot come until the port has been shut for some seasons (`grace` in the table below): until then patience stops at 1, and the words say so. The one exception is attacking the regulars. A season with no bold act never costs a step. Evacuation: if in war a company with guns stands in Cambridge or Charlestown with earthworks at season's end the regulars sail at once. Guns without earthworks, or men around Boston (Cambridge + Charlestown) worth 1.5 times the garrison, take two seasons running.
Crown moves each season, chosen and shown before the player acts:
- `pressure` always: the governor's friends take a step from some towns, more the more you hold (table below; it counts the mean of the towns held now and a season ago). With many held, each of those towns falls two steps. In the first year (turns 0 to 2) it is two towns and one step, whatever you hold. Two fewer towns once the regulars have sailed. Never the same town twice running unless there are too few others; prefers towns at two steps without a meeting house. A company in the town stops it, and so does John Adams with `steady`.
- `march` when regulars hold a base, never in winter, and only with a reason: it is war, London lost a step last season, or you hold 8 or more. One column, two with 8 towns held, three with 10, never more than the level allows. It picks a store or a held town and takes the men it needs for a fair chance there (`dares`), at least the smallest column in the table. At most 60 in 100 of the base can be out at once, and it keeps enough back to hold out against the two strongest companies near it. If nothing suits, a raid still comes out in war against the weakest town. A true column is up to a fifth larger than the number shown. A column that meets nobody takes the store and costs the town two steps in all. In war it can stay as a post.
- `fleet` once Boston is free: seen two seasons before it lands (three on Easy, sooner if July 1776 is near), at Boston or a port of ours. Its men are the first number in the table, or 70 in 100 (20 on Easy) of what your army is worth if that is more, plus the next number for each fleet before it, plus the last for each season gone. No fleet lands after spring 1776 (turn 11).

| Level | smallest column, peace, war, each season of war | base: port shut, war, each season, most | fleet: men, each after, each season gone, fleets | towns pressed with under 7, 7, 9 held: no regulars / regulars there | two steps from, no regulars / regulars | columns | a post stays | grace |
|---|---|---|---|---|---|---|---|---|
| Easy | 450, 600, +30 | 1,200, 1,500, +100, 2,400 | 800, 200, 50, one fleet | 3, 5, 9 / 1, 2, 6 | 8 / never | 1 | 1 season | 4 |
| Fair | 600, 950, +60 | 1,600, 2,200, +250, 4,500 | 1,600, 450, 90, no limit | 4, 7, 10 / 1, 3, 9 | 5 / 11 | 2 | 1 season | 3 |
| Hard | 700, 1,100, +80 | 1,700, 2,500, +350, 6,000 | 2,000, 700, 150, no limit | 5, 8, 11 / 2, 5, 10 | 5 / 10 | 3 | 2 seasons | 2 |

One town more is pressed for every 9 seasons after the first year on Easy, 10 on Fair, 5 on Hard. One post at most on every level.

### Balance, measured with the plain players in tests/sim/cause-bots.ts
Wins in 100 over 300 games each, on the rules as they stand:

| Player | Easy | Fair | Hard |
|---|---|---|---|
| careful | 96 | 63 | 47 |
| troops | 90 | 57 | 28 |
| careless | 80 | 48 | 18 |
| hinter | 98 | 80 | 62 |
| mixer | 92 | 64 | 54 |
| secret | 91 | 57 | 25 |
| talker | 73 | 61 | 26 |
| builder | 68 | 54 | 35 |
| press | 7 | 2 | 0 |
| random | 12 | 5 | 1 |
| idle | 0 | 0 | 0 |

What a game on Fair is like, same runs. "Sure" is the share of fights that read 97 percent or more. "Nothing happened" is seasons a game with no change, fight or march.

| Player | fights a game | lost | sure | nothing happened | coin unspent at the end |
|---|---|---|---|---|---|
| careful | 5.3 | 1.1 | 41 | 0.5 | 25 |
| troops | 5.9 | 1.5 | 34 | 0.1 | 29 |
| careless | 6.4 | 2.3 | 18 | 0.0 | 31 |
| hinter | 3.6 | 0.6 | 45 | 0.5 | 140 |
| mixer | 5.0 | 1.5 | 19 | 0.1 | 25 |
| secret | 7.2 | 2.7 | 19 | 0.1 | 21 |
| talker | 0.1 | 0.0 | 0 | 0.2 | 28 |
| builder | 0.1 | 0.1 | 0 | 0.2 | 144 |

On Fair, after Boston is freed with four seasons or more to go, a fleet landed in every one of those games, and the towns held fell by two or more in 99 in 100 of them. No game had more than two seasons of war in a row without a fight or a threat of one. `careless` had less income than at the start in the first year in 7 games in 100. The real losses of a fight are inside the range shown 94 to 97 times in 100.

Known misses: `idle` is not quite 0 on Fair, it wins 6 or 7 games in 1,500 by the luck of the cards; `hinter` stands a third of a point above its aim on Fair (80) and Easy (98); `careful` and `hinter` read 97 percent or more in slightly more than 40 fights in 100 (stronger fleets lower that and cost `troops` his wins); on Hard `hinter` wins 62 and `mixer` 54, though both fight in three games of four or more; on Easy only one fleet comes, so quiet stretches in war are common there.

`troops` plays like the owner and sets the difficulty, with `careless` for someone in a hurry. Short check: `npx vitest run tests/sim/cause-`, about 20 seconds. Long runs: `SLOW=1 npx vitest run tests/sim/cause-slow-fair` (also `-easy`, `-hard`, `-forecast`, `-cards`; add `--reporter=verbose` to see the numbers).

## Fighting
A regular is worth 1.5 militia; drill adds 12 in a hundred a step; armed 1.3; guns 1.5; stores as above; Washington 1.25. Militia of the attacked town and its neighbours turn out for a defence: 40 men a step of support above 0 in each (double with `warn` or `watch`). The battle (`battle.ts`, pure functions): three wings, up to five rounds, each wing an order. Damage a side deals = men x worth x 0.09 x table[mine][theirs] x (0.85..1.15) x (1 - cover for the defender), spread by wing. Table rows mine, columns theirs (volley, hold, charge): volley 1, .6, 1.2; hold .5, .2, 1.6; charge 1.6, .7, 1.1. So holding beats a charge, a charge beats a volley, a volley beats holding. The enemy's plan for two wings of three is shown before you choose, all three where we have eyes (Round 3, point 5), and what is shown is what he does. A wing that has lost 35 in a hundred, or is outnumbered three to one in worth, gives way; whoever broke it turns half its men on the neighbour wing next round. Two wings broken loses the field. After five rounds the defender keeps it unless he lost more wings. Fall back: lose 5 in a hundred and go to the nearest safe town. `leave` plays our side with fair sense (hold against a charge, charge a volley if stronger, else volley). `preview` = 200 such games on one fixed run of luck; its chance is the honest one (within 8 points in every band of ten, measured). A beaten column goes back to Boston with what is left; a beaten company goes to the nearest town without Crown men.

## Cards: one a season, on its real date
0 Su73 the governor's letters. 1 Au73 committees in the towns (how to organize). 2 W73 the tea. 3 Sp74 Franklin before the Privy Council: stay or come home (only disgraced if printed). 4 Su74 the port is shut (if the tea was destroyed), else a softer card on the tea agents. 5 Au74 a congress in Philadelphia. 6 W74 powder at Portsmouth. 7 Sp75 word that the regulars mean to march (if they hold Boston); else fishing towns barred from the banks. 8 Su75 London's last offer. 9 Au75 the King refuses the petition. 10 W75 Knox and the guns, or Common Sense. 11 Sp76 Dorchester Heights in war, or a last Crown offer in peace. 12 Su76 independence. Each has two or three answers whose gains and costs are concrete numbers and true (the effect runs from the same data the words are made from). No answer may be best for every kind of player. Effects available: steps to named towns, all ports, all inland, towns with committee or press; three towns of your choice (`pick`); patience; coin; men to companies; a store; Franklin's weight; a person joins or goes; build at half price this season; regulars weaker. After answering: `did` and `happened` (docs/HISTORY.md only).

## Screens
Look: the pictures in .qa-screenshots/v4 (map, town, secret, tea, letters) are approved in style: carved wood and brass, painted map, linen cards, `src/ui/kit.css`, Libre Caslon Text. Widths 360 to 430, heights 640 to 932, no text under 12px, every key at least 44px, nothing cut off, nothing covering anything else.
Data attributes for tests: root `#cause[data-phase]` = title, card, pick, orders, film, battle, news, end. `[data-level]`, `[data-continue]`, `[data-new]`, `[data-answer="id"]`, `[data-goon]`, `[data-end]`, `[data-plate="piece"]`, `[data-act="act"]`, `[data-spot="id"]`, `[data-piece="id"]`, `[data-arrow="id"]`, `[data-tab="build"]`, `[data-build="kind"]`, `[data-unbuild="kind"]`, `[data-key="order key"]`, `[data-undo]`, `[data-close]`, `[data-table]`, `[data-seat="person"]`, `[data-goal]`, `[data-got]`, `[data-yes]`, `[data-no]`, `[data-command]`, `[data-leave]`, `[data-wing="0"]`, `[data-tactic="volley"]`, `[data-round]`, `[data-shift="0-1"]`, `[data-retreat]`, `[data-again]`, `[data-skip]`.
Flow: tap a piece (map or plate) -> the dock shows its acts, the first possible one already chosen and its places glowing -> tap a place: ordered. Tap a town with nothing in hand -> the town screen. A piece keeps last season's order when it still makes sense, marked "again".

## Round 3: what three test players found (this section wins over the text above)
Two strangers won 13 of 13 on Fair and said the same thing: a good first half, then nothing, because the Crown never came back after Boston was free and nearly every fight said 100%. A careless player was punished from the first turn: Boston full of regulars after one season, income from 11 to 4.
1. **The port is never shut before spring 1774 (turn 3), and never without a warning a full season ahead** (`g.warning`). Winning back a step in that season stops it. Before that patience may fall, but nothing is taken.
2. **A column that marches in unopposed costs a town two steps in all**, whatever else happens to it that season. The store goes as before.
3. **The Crown comes back.** When the regulars have left Boston, a new fleet is seen (`g.fleet`) at sea, and lands a season or more later at a port of ours, or at Boston, and holds it as its new base: columns march from there. Beat it and another comes later, larger, so that the last year is fought for and nine towns in 1775 are not yet a victory. The last one lands early enough to be fought before July 1776. The cards already tell what really happened; the fleet is the player's own story and is never called history.
4. **Danger.** Columns choose goals they have a fair chance to win, and grow through the war. Fewer townsmen turn out. On Fair fewer than four fights in ten that a fighting player takes should read 97% or more, and he should lose some.
5. **The enemy's plan is known only where we have eyes**: by default one wing of three is hidden (`Wing.seen`). All three are seen with a committee room in the town or next to it, Revere there, or a person who watches there.
6. **Something to buy late**: a company can pay for men (`enlist`): 300 more at once for coin.
7. The garrison number is true: men who march out are not in Boston that season, and what is lost stays lost until ships bring more, which is said.
8. New test players: `careful` (raises men, joins two companies, takes Boston as soon as it reads 75%, sends people to wavering towns, buys what helps; plays like the two strangers) and `careless` (two orders a season, the boldest answer, one building when there is coin, ends the season in a hurry, never looks at warnings; plays like someone in a hurry on a phone).
