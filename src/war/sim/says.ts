/** What a person says as they offer to go. Invented, ordinary speech, never a quotation. */
import type { PersonId, War } from '../types';

const LINES: Record<string, string> = {
  'adams:rouse': 'Give me one hot evening. Some will never forgive either of us.',
  'adams:colony': 'I will write until their committees cannot ignore me.',
  'adams:congress': 'Let me speak plainly to the gentlemen. They can bear it.',
  'jadams:law': 'No mobs. Keep it lawful and they cannot call us rebels.',
  'jadams:colony': 'A careful letter will carry further than a hot one.',
  'jadams:congress': 'I will argue it point by point until they see it.',
  'hancock:route': 'Their merchants will deal, if they are asked as merchants.',
  'hancock:money': 'They will lend. They will also remember that they lent.',
  'hancock:refuse': 'If they will not buy, London\'s merchants will shout for us.',
  'hancock:powder': 'My own vessel, my own risk. Her captain knows how to stay unseen.',
  'revere:ride': 'If anyone comes, they will find the barns empty.',
  'revere:secret': 'I know the back ways. Better you do not ask which.',
  'warren:speak': 'I will make the case plainly and let them weigh it.',
  'warren:tend': 'More men are lost to fever than to lead. Let me see them.',
  'warren:colony': 'I will tell them what is happening to their neighbours.',
  'warren:secret': 'My patients tell me a great deal. I will listen.',
  'church:tend': 'Trust me with the sick. And tell me what you plan.',
  'knox:guns': 'There is old iron here that will shoot again.',
  'knox:train': 'A gun is only as good as the men who serve it.',
  'knox:haul': 'Give me teams and hard frost and I will bring the guns.',
  'washington:drill': 'They must learn to obey before they learn to fight.',
  'washington:feed': 'Hungry men go home. See that they are fed.',
  'franklin:argue': 'I will keep knocking at their doors. Some of them are listening.',
  'franklin:letters': 'I have come by some letters. They will not like to see them read.',
  'hancock:envoy': 'I will go as a trader and listen first.',
  'warren:envoy': 'I will go and hear what they want before I ask anything.',
};

export function says(w: War, who: PersonId, what: string): string {
  const line = LINES[`${who}:${what}`] ?? '';
  return w.people[who].trust < 45 ? `You have not always heeded me. ${line}` : line;
}
