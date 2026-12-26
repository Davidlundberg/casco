import type { BuildingType } from '../types';

/** tiles a side that each picture was painted to fill */
export const SIZES: Record<BuildingType, number> = {
  centre: 4, house: 2, field: 3, mill: 2, wharf: 3, garrison: 3, smithy: 2, post: 2, tower: 1, shipyard: 3, powdermill: 2, market: 3,
  lighthouse: 2, longwharf: 4, battery: 2, liberty: 1, stockade: 0, breastwork: 2,
  meetinghouse: 3.1, tavern: 2, printshop: 2.3, ropewalk: 3.4, warehouse: 2.3, well: 1.15,
};
