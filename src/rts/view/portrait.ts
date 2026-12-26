import type { Age, BuildingType, PlaceId, TroopKind } from '../types';
import { put, type Art } from './atlas';
import { bettered } from './levels';
import { spriteName } from './buildings';
import { SHEET } from './companies';
import { context } from './math';

export type Face = BuildingType | TroopKind | PlaceId | 'man' | 'woman' | 'spy' | 'wagon';

const PLACE: Record<PlaceId, string> = {
  saratoga: 'earthwork', charlestown: 'camp', dorchester: 'earthwork', castle: 'castle', lexington: 'tavern', springfield: 'blockhouse', albany: 'dutch', ticonderoga: 'ticon', frenchpost: 'frfort',
  massachusett: 'wetu', nipmuc: 'wetu', mohican: 'council', mohawk: 'longhouse', oneida: 'longhouse', banks: 'fisher', indies: 'brig',
};

/** A small still for the panels, on the canvas as sized by the caller. */
export function portrait(art: Art, canvas: HTMLCanvasElement, what: Face, age: Age, level?: number): void {
  const g = context(canvas), W = canvas.width, H = canvas.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  g.imageSmoothingQuality = 'high';
  const person = what === 'man' ? (age === 1 ? 'settler' : 'man') : what === 'woman' ? what : what === 'gun' ? null : what in SHEET ? SHEET[what as TroopKind] : null;
  if (person) {
    // to the knees: any closer and the painted figure goes soft
    const s = art.get(person + '_0_0'), k = (H * 1.15) / s.h;
    g.drawImage(s.img, s.x, s.y, s.w, s.h, W / 2 - (s.w * k) / 2, H * 0.06, s.w * k, s.h * k);
    return;
  }
  // a level asks for the building as it would look when improved that far
  const raised = level === undefined || what in PLACE ? null : bettered(what as BuildingType, age, level, 1);
  const s = art.get(raised ? raised[0] : what === 'gun' ? 'cannon' : what === 'spy' ? 'rider_1_0' : what === 'wagon' ? 'wagon' : what in PLACE ? PLACE[what as PlaceId] : spriteName(what as BuildingType, age, 1));
  const k = Math.min((W * 0.96) / s.w, (H * 0.96) / s.h);
  put(g, s, W / 2 - (s.w * k) / 2 + s.ax * k, H / 2 - (s.h * k) / 2 + s.ay * k, k * s.d);
}
