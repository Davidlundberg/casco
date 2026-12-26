# Design: run the Revolution on a map

Status: approved; step 1 is built in src/war (contract: src/war/types.ts) and published as war.html in v0.4.0, opened from the first button on the title. The earlier game stays beside it until this is clearly better. It would replace the villager-and-stockade core described in RTS.md.

## The idea
You lead the Patriot cause in New England. You build up towns, win other towns over, raise a few armies and decide where they go. The pressures are the real ones. What comes of them is yours.

## First version (the proof)
Autumn 1774 to spring 1776, eastern Massachusetts and its neighbours. Seven seasons. About an hour, and different on a second play.

- **Thirteen places.** Boston, Charlestown, Cambridge, Concord, Salem, Gloucester, Newburyport, Worcester, Plymouth, Providence, Portsmouth, Springfield, Ticonderoga. All are named and visible from the first second. What the British are doing in them is not.
- **One big battle, fought or avoided.** The fight for Boston in 1775.

## A season
1. **News.** One or two cards from real events, each brought by a person.
2. **Orders.** Three kinds, all by tap: build in a town, send a person, move an army. You have a few orders each season, so choosing is the game. Time stands still.
3. **The season plays.** Press one button. Riders go out, walls go up, armies march, the British move too. About twenty seconds.
4. **Battles.** (Step 1 uses a plain version: up to five rounds, one order each.) Where armies meet, the view goes down to the field and the fight is live, with the orders that already work: volley, charge, fall back, dig in. You may also refuse and withdraw.

One line at the top always suggests something worth doing. It never forces it.

## Towns
Each town leans to the Crown, to you, or sits between. You move it by sending someone, by trade, by protecting it, or by force, which other towns remember.

A town on your side gives what it really had: Gloucester seamen, Concord stores, Salem ships, Worcester a road west.

**Building.** Boston is a full city with its own close view: wharves, press, foundry, meeting houses, drill ground. It starts large and is joined to the land by the Neck. Any wall crosses the Neck and never rings the houses. Other towns have two or three building places each.

**When the regulars hold Boston** you lose its streets but keep its people. What you built there decides how much help comes out. Winning the city back, and in what state, is what the first version is about.

## People
Eight, with faces, skills and opinions. Each can do one thing a season.

- Samuel Adams: turns a town, and makes enemies doing it.
- John Hancock: money and ships.
- Paul Revere: news travels at once.
- Joseph Warren: keeps the cause together. He can die on a field.
- Henry Knox: guns, and moving them.
- George Washington: arrives in summer 1775 and wants an army, not a crowd.
- Thomas Gage: commands the regulars. You see what he is told to do, and his doubts.
- Thomas Hutchinson: sailed in June 1774. His letters show the other side.

They remember. Refuse Adams twice and he goes round you.

## Armies
At most four, each under a named commander, from a few hundred men to several thousand. You improve and supply them. You never add a fifth. Militia go home for harvest unless you have earned their staying.

On the field one figure stands for about ten men, so the largest fight shows several hundred figures. This must be proved on a phone before anything is built on it.

## Leaving the history
**Fixed whatever you do:** acts of Parliament, the winter, when fleets sail from England.

**Yours:** who holds which town, when and where the fighting starts, who lives, whether Ticonderoga's guns are taken, whether Boston is stormed, starved or left.

**How the British answer.** General Gage, then Howe, always has one aim, taken from the state of the map: seize stores, hold Boston, break an army, or open another port. Each aim has a plain rule, and rumours tell you which it is about to be.

After each great moment a card shows two short columns: *Your war* and *What happened*. The second comes only from HISTORY.md. The first is always marked as invented.

Example. In 1775 Washington wished to attack Boston and his council of war advised against it. Attack over the ice, and win: the regulars leave early, and strong, and come back at another port. Lose: towns begin to waver and enlistments fall.

**Endings.** Boston freed with the cause strong; Boston freed at a heavy price; the siege goes on; the cause broken. Each says where the war goes next. That is also where the next release starts.

## What stays
The painted art, live battles and their orders, trade routes, envoys and nations as a base, saving, history notes.

## What goes
Villagers sent to trees, the ring stockade, invented robbers, chapter checklists, clearing dark map by marching, soldiers sent to open trade.

## Native nations
The Stockbridge Mohicans, the Oneida and the Mohawk have their own aims and answer an envoy accordingly. They are never targets, and never land to be gained.

## Risks, and how each is tested first
1. *The British look foolish off script.* Play thousands of games without a screen. No one plan may win more than two in three.
2. *The big battle stutters.* Put 400 figures on a phone before building the campaign around it.
3. *Seasons feel like a spreadsheet.* A season must take under two minutes, and the map must visibly change every time.

## Order of work
1. The map, seasons, towns and people, playable with plain battles. Judge it here.
2. The battle for Boston at full size.
3. Boston's own city view and building.

Stop after step 1 if it is not clearly better than v0.3.1.

## Facts still to source before they appear on screen
Washington's councils of war on attacking Boston; Hutchinson's sailing date; Warren's part and death; what each of the thirteen towns was known for; militia leaving at harvest.
