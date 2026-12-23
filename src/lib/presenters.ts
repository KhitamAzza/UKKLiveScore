import { get, push, ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter, Result } from './types';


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
export async function addPresentersBulk(
  items: Array<Omit<Presenter, 'order'>>
): Promise<number> {
  if (items.length === 0) return 0;

  const snap = await get(ref(db, 'presenters'));
  const existing = (snap.val() ?? {}) as Record<string, Presenter>;
  let maxOrder = Math.max(0, ...Object.values(existing).map((p) => p.order ?? 0));

  const updates: Record<string, unknown> = {};
  let count = 0;

  for (const data of items) {
    maxOrder += 1;
    const newRef = push(ref(db, 'presenters'));
    const pid = newRef.key!;
    updates[`presenters/${pid}`] = { ...data, order: maxOrder };
    updates[`roster/${pid}`] = { name: data.name, class: data.class, order: maxOrder };
    count += 1;
  }

  await update(ref(db), updates);
  return count;
}
export async function deleteAllPresenters(): Promise<number> {
  const [presentersSnap, resultsSnap, sessionSnap] = await Promise.all([
    get(ref(db, 'presenters')),
    get(ref(db, 'results')),
    get(ref(db, 'session')),
  ]);

  const presenters = (presentersSnap.val() ?? {}) as Record<string, Presenter>;
  const results = (resultsSnap.val() ?? {}) as Record<string, Result>;
  const session = sessionSnap.val() as {
    screen?: string;
    currentPresenterId?: string | null;
  } | null;

  const pids = new Set([...Object.keys(presenters), ...Object.keys(results)]);
  if (pids.size === 0) return 0;

  const updates: Record<string, unknown> = {};

  for (const pid of pids) {
    updates[`presenters/${pid}`] = null;
    updates[`roster/${pid}`] = null;
    if (results[pid]) updates[`results/${pid}`] = null;
  }

  const current = session?.currentPresenterId ?? null;
  if (current && pids.has(current)) {
    updates['session/screen'] = 'idle';
    updates['session/currentPresenterId'] = null;
    updates['session/currentPresenterName'] = null;
    updates['session/currentPresenterClass'] = null;
    updates['session/scoringPhase'] = null;
    updates['session/revealAt'] = null;
    updates['session/allowScoreEdits'] = false;
    updates['slides'] = null;
  }

  await update(ref(db), updates);
  return pids.size;
}