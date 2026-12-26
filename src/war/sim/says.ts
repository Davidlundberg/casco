/** What a person says as they offer to go. Invented, ordinary speech, never a quotation. */
import type { PersonId, TownId, War } from '../types';
import { away } from './terms';

const TOWN: Partial<Record<PersonId, Partial<Record<TownId, string>>>> = {
  adams: {
    boston: 'Every man here has seen a redcoat at his door. I need only remind them.',
    charlestown: 'They can see Boston from their windows. That does half my work.',
    cambridge: 'Thousands came here over the powder. I will ask them to come again.',
    concord: 'The Congress has sat at Concord. Now let the town act.',
    worcester: 'They have closed one court already. They will not stop at that.',
    salem: 'Salem has merchants who fear for their ships. I will tell them what fear costs.',
    gloucester: 'Men who live by the water feel a shut port. I will start there.',
    plymouth: 'The King has friends near there. I shall have to be louder.',
    springfield: 'They kept the judges from the court. I can use that.',
    portsmouth: 'New Hampshire men like to be asked, not told. I will try to ask.',
    providence: 'They argue it in their own newspaper already. I will give them more.',
    newburyport: 'A river town hears things late. I mean it to hear them from me.',
  },
  hancock: {
    salem: 'Salem captains know every cove the navy does not. That is worth money.',
    gloucester: 'A fair price for their catch will do more than any speech.',
    newburyport: 'Ships go out from that river. Some could come home with what we lack.',
    plymouth: 'Fishing harbours want buyers. I am a buyer.',
    providence: 'Their merchants drive a hard bargain. So do I.',
    portsmouth: 'They have taken powder from the King once. Let us talk trade.',
    charlestown: 'My own warehouses look across at it. Let us put the ferry to use.',
    worcester: 'No harbour, but good farms and sound credit.',
    cambridge: 'An army eats money. Somebody must go asking for it.',
    springfield: 'Teams and drivers can be had there, at a price.',
  },
  revere: {
    concord: 'I know that road in the dark. The barrels can be in the fields by morning.',
    salem: 'Give me a fresh horse on the way and I am there by supper.',
    portsmouth: 'It is a long cold ride north, and worth it.',
    worcester: 'Their printers and their blacksmiths should both hear this.',
    charlestown: 'A boat by night. They will know before the soldiers land.',
    cambridge: 'I can be across and back before the sentries change.',
    providence: 'The road south is good. My news will not be.',
    newburyport: 'The river towns pass word quickly once one man has it.',
  },
  warren: {
    boston: 'My patients here tell me more than any spy.',
    charlestown: 'Many of them are families I know. They trust me.',
    cambridge: 'The committees sit close by. I will keep them from quarrelling.',
    concord: 'They are steady people. They only want to hear why.',
    worcester: 'I would rather persuade them than shame them.',
    plymouth: 'There is sickness on the shore. I can do good there and talk after.',
    salem: 'Salem has had its fright. It wants calm counsel now.',
  },
};

const TERM: Record<string, string> = {
  'adams:push': 'Give me one hot evening. Some will never forgive either of us.',
  'adams:slow': 'No noise this time. A friend made slowly stays made.',
  'adams:meeting': 'Let every freeholder speak. When it is their own vote, they keep it.',
  'adams:regiment': 'I can get you men. Do not ask me to be gentle about it.',
  'adams:powder': 'Their powder is safer with us. They may not see it so tonight.',
  'adams:letter': 'I cannot leave Congress. Read them this, and read it loudly.',
  'adams:congress': 'The gentlemen here in Philadelphia are slow with their purses. I will press.',
  'adams:every': 'One letter, copied fair, to every committee in the province.',
  'hancock:route': 'Their merchants will deal, if they are asked as merchants.',
  'hancock:cargo': 'We have a hold full and buyers waiting. Say the word.',
  'hancock:loan': 'They will lend. They will also remember that they lent.',
  'hancock:ship': 'My own vessel, my own risk. Her captain knows how to stay unseen.',
  'hancock:arms': 'There is a gun in half the houses. Pay fairly and it comes down.',
  'hancock:wages': 'Men fight better paid. I will not be thought mean.',
  'hancock:write': 'From Philadelphia I can only write. My name still carries a little.',
  'hancock:askpowder': 'Every colony wants powder. I shall see that you are heard.',
  'hancock:pledge': 'Pledge my credit, then. I hope to see some of it again.',
  'revere:warn': 'If the regulars come, they will find empty barns.',
  'revere:news': 'Men fight for what they have heard. Let them hear it right.',
  'revere:riders': 'Give me a few good riders and nothing will move without our knowing.',
  'warren:speak': 'I will make the case plainly and let them weigh it.',
  'warren:doctor': 'I will see their sick first. The rest follows.',
  'warren:case': 'Let me lay it all before them, and their neighbours too.',
  'warren:heal': 'More men are lost to fever than to lead. Let me see them.',
  'warren:heart': 'They should hear why they are lying in the mud.',
  'warren:beside': 'I will not ask them to stand where I will not.',
  'knox:sleds': 'Give me teams and hard frost and I will bring every gun worth having.',
  'knox:light': 'The small ones I can bring now. It is something.',
  'knox:teams': 'Fresh drivers along the way. Dear, but no one turns for home.',
  'knox:mend': 'There is old iron here that will shoot again.',
  'knox:crews': 'A gun is only as good as the men who serve it.',
  'knox:battery': 'I have read how it is done. Let me mark out the ground.',
  'washington:hard': 'They must learn to obey before they learn to die.',
  'washington:feed': 'Hungry men go home. See that they are fed.',
  'washington:regular': 'Grant me the means and I will give you soldiers.',
};

export const COMMANDER_SAYS: Record<string, string> = {
  ward: 'I am not a well man, but I will command from my bed if I must.',
  stark: 'I farm at Derryfield and I have fought before. Call, and New Hampshire comes.',
  greene: 'Rhode Island will send men. I have run a foundry; I can run a camp.',
  arnold: 'I came up from New Haven to do something, not to wait. Give me men.',
};

export function says(w: War, town: TownId, who: PersonId, term: string, first: boolean): string {
  const local = first && !away(w, who) ? TOWN[who]?.[town] : undefined;
  const line = local ?? TERM[`${who}:${term}`] ?? '';
  const trust = w.people[who].trust;
  if (trust < 45) return `You have not always heeded me. ${line}`;
  if (first && w.season.name === 'Winter' && (who === 'revere' || who === 'knox')) return `The roads are bad. ${line}`;
  if (w.war && who === 'warren' && w.towns[town].lean < 34) return `The shooting has frightened them. ${line}`;
  return line;
}
