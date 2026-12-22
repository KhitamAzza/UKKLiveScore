import { get, push, ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter } from './types';

export async function addPresenter(data: Omit<Presenter, 'order'>) {
  const snap = await get(ref(db, 'presenters'));
  const existing = (snap.val() ?? {}) as Record<string, Presenter>;
  const maxOrder = Math.max(0, ...Object.values(existing).map((p) => p.order ?? 0));
  const order = maxOrder + 1;

  const newRef = push(ref(db, 'presenters'));
  const pid = newRef.key!;

  await update(ref(db), {
    [`presenters/${pid}`]: { ...data, order },
    [`roster/${pid}`]: { name: data.name, class: data.class, order },
  });
  return pid;
}

export async function removePresenter(pid: string) {
  await update(ref(db), {
    [`presenters/${pid}`]: null,
    [`roster/${pid}`]: null,
  });
}

export async function updatePresenter(pid: string, patch: Partial<Presenter>) {
  const updates: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    updates[`presenters/${pid}/${k}`] = v;
    if (k === 'name' || k === 'class' || k === 'order') {
      updates[`roster/${pid}/${k}`] = v;
    }
  }
  await update(ref(db), updates);
}

export async function syncAllRoster(presenters: Record<string, Presenter>) {
  const updates: Record<string, unknown> = {};
  for (const [pid, p] of Object.entries(presenters)) {
    updates[`roster/${pid}`] = {
      name: p.name,
      class: p.class,
      order: p.order,
    };
  }
  await update(ref(db), updates);
}