/** The economy builder's modules, gathered so the rest of the rules call them in one place. */
import type { Aim, Goal, PlaceAct, PlaceId, Target } from '../types';
import { nationsAims, nationsActs, nationsDo, nationsGoal, nationsOrder, newNationsState, stepNations } from './nations';
import { newSpyState, spyActs, spyAims, spyDo, spyGoal, spyOrder, stepSpy } from './spy';
import type { G } from './state';
import { cityAims, cityGoal, newCityState, stepCity } from './city';
import { newStudyState, stepStudy, studyActs, studyAims, studyDo, studyGoal, studyOrder } from './study';
import { newTasksState, stepTasks, tasksActs, tasksAims, tasksDo, tasksGoal, tasksOrder } from './tasks';
import { newTradeState, stepTrade, tradeActs, tradeAims, tradeDo, tradeGoal, tradeOrder } from './trade';

export const newModuleState = () => ({ trade: newTradeState(), nations: newNationsState(), spy: newSpyState(), tasks: newTasksState(), study: newStudyState(), city: newCityState() });
export type ModuleState = ReturnType<typeof newModuleState>;

export function stepModules(g: G, dt: number): void {
  stepTrade(g, dt);
  stepNations(g, dt);
  stepSpy(g, dt);
  stepTasks(g, dt);
  stepStudy(g, dt);
  stepCity(g, dt);
}

export const moduleActs = (g: G, id: PlaceId): PlaceAct[] => [tradeActs, nationsActs, spyActs, tasksActs, studyActs].flatMap((f) => f(g, id));

function first<T>(list: (() => T | null)[]): T | null {
  for (const f of list) {
    const r = f();
    if (r !== null) return r;
  }
  return null;
}
export const moduleDo = (g: G, id: PlaceId, act: PlaceAct['id'], who?: number): string | null =>
  first([tradeDo, nationsDo, spyDo, tasksDo, studyDo].map((f) => () => f(g, id, act, who)));
export const moduleOrder = (g: G, who: { kind: string; id: number }, to: Target): string | null =>
  first([tradeOrder, nationsOrder, spyOrder, tasksOrder, studyOrder].map((f) => () => f(g, who, to)));
export const moduleGoal = (g: G): Goal | null => first([tradeGoal, nationsGoal, spyGoal, tasksGoal, studyGoal, cityGoal].map((f) => () => f(g)));
export const moduleAims = (g: G): Aim[] => [tradeAims, nationsAims, cityAims, spyAims, tasksAims, studyAims].flatMap((f) => f(g));
