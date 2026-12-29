import { ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter } from './types';

export type Entry = [string, Presenter];

export const sortByOrder = (presenters: Record<string, Presenter>): Entry[] =>
  Object.entries(presenters).sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0));

/** Who "Start next" will pick, in order */
export const getQueue = (presenters: Record<string, Presenter>, currentId?: string | null) =>
  sortByOrder(presenters).filter(([pid, p]) => !p.donePresenting && pid !== currentId);

/** Saves a new running order; "ids" must list every presenter */
export async function saveOrder(ids: string[]) {
  const updates: Record<string, number> = {};
  ids.forEach((pid, i) => {
    updates[`presenters/${pid}/order`] = i + 1;
    updates[`roster/${pid}/order`] = i + 1;
  });
  await update(ref(db), updates);
}