/**
 * The other story text: building lore and a line for each place. History comes only from docs/HISTORY.md.
 */
import type { BuildingType, PlaceId } from '../types';

export const LORE: Record<BuildingType, string> = {
  centre: 'In 1713 merchants traded downstairs in the Town House while the General Court sat above.',
  house: 'Mr Coddington had a brick house finished at Shawmut by September 1630.',
  field: 'The Massachusett grew corn, beans and squash in large fields and stored the harvest.',
  mill: 'John Gore was sawing at a Roxbury mill in 1654.',
  wharf: 'Long Wharf ran some 1,586 feet and could take fifty vessels.',
  stockade: 'About 1631 settlers closed the Neck with a gate and an earth wall.',
  garrison: 'Garrison houses were built of thick squared logs.',
  smithy: 'At Saugus, bog ore became iron a blacksmith could work.',
  post: 'William Pynchon\'s warehouse shipped thousands of beaver pelts a year.',
  tower: 'An overhanging top floor let defenders fire down at the walls.',
  shipyard: 'Winthrop\'s Blessing of the Bay was launched at Mistick on 4 July 1631.',
  battery: 'Boston fortified Castle Island in 1634 and called it the Castle.',
  liberty: 'In August 1765 crowds hanged an effigy on the elm later called the Liberty Tree.',
  market: 'Faneuil Hall, 1742, was a market with a meeting hall.',
  lighthouse: 'Boston Light was first lit in September 1716.',
  longwharf: 'Long Wharf, built about 1710 to 1721, docked up to fifty vessels.',
  powdermill: 'Powder for the companies is made here.',
  breastwork: 'On the night of 16 June 1775 a redoubt was dug on Breed\'s Hill.',
  meetinghouse: 'Where the town comes together.',
  tavern: 'Where the talk of the road is heard.',
  printshop: 'Where the town prints its news.',
  ropewalk: 'Where rope is laid for the ships.',
  warehouse: 'A stout store for the town\'s goods.',
  well: 'Water for the houses round about.',
};

export const ABOUT: Record<PlaceId, string> = {
  charlestown: 'Across the river from Boston.',
  dorchester: 'The hills that command town and harbour.',
  castle: 'Boston fortified Castle Island in 1634 and called it the Castle.',
  lexington: 'On 18 April 1775 riders carried word toward Lexington by night.',
  springfield: 'William Pynchon founded Springfield in 1636 and traded beaver there.',
  albany: 'Fort Orange, on this river, was the Dutch beaver post.',
  ticonderoga: 'The French called it Carillon. Amherst took it in 1759.',
  frenchpost: 'An old post in the woods.',
  saratoga: 'High ground above the Hudson.',
  massachusett: 'The Massachusett grew large fields of corn, squash and beans.',
  nipmuc: 'A Nipmuc town.',
  mohican: 'Mohican homeland ran from near Albany to the Berkshires.',
  mohawk: 'The Mohawk are one of the Six Nations.',
  banks: 'Fishing grounds far out to sea.',
  oneida: 'The Oneida are one of the Six Nations.',
  indies: 'Islands far to the south.',
};

/**
 * Text still waiting for a source: none. Lines that are not in docs/HISTORY.md are written as plain game text, saying
 * what a thing does or where it lies and claiming nothing about the past. The nations' wants, trade, tasks, studies,
 * town needs and the second acts of the chapters are the game's own and name no recorded event.
 */
export const PLACEHOLDERS: string[] = [];
