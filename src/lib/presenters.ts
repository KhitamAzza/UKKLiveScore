import { get, push, ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter, Result } from './types';

function rosterEntryFromPresenter(p: Presenter, orderOverride?: number) {
  return {
    name: p.name,
    class: p.class,
    order: orderOverride ?? p.order,
    type: p.type,
    members: p.members ?? [],
    title: p.title ?? '',
    productLinks: p.productLinks ?? '',
    hasSlides: p.hasSlides || p.slidesData ? true : null,
    slidesSizeMB:
      p.slidesSizeMB ??
      (p.slidesData
        ? Math.round(((p.slidesData.length * 0.75) / (1024 * 1024)) * 10) / 10
        : null),
  };
}

export async function addPresenter(data: Omit<Presenter, 'order'>) {
  const snap = await get(ref(db, 'presenters'));
  const existing = (snap.val() ?? {}) as Record<string, Presenter>;
  const maxOrder = Math.max(0, ...Object.values(existing).map((p) => p.order ?? 0));
  const order = maxOrder + 1;

  const newRef = push(ref(db, 'presenters'));
  const pid = newRef.key!;
  const full = { ...data, order };

  await update(ref(db), {
    [`presenters/${pid}`]: full,
    [`roster/${pid}`]: rosterEntryFromPresenter(full),
  });
  return pid;
}

export async function removePresenter(pid: string) {
  await update(ref(db), {
    [`presenters/${pid}`]: null,
    [`roster/${pid}`]: null,
    [`slideFiles/${pid}`]: null,
  });
}

export async function updatePresenter(pid: string, patch: Partial<Presenter>) {
  const updates: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    updates[`presenters/${pid}/${k}`] = v;
    if (
      k === 'name' ||
      k === 'class' ||
      k === 'order' ||
      k === 'type' ||
      k === 'title' ||
      k === 'productLinks'
    ) {
      updates[`roster/${pid}/${k}`] = v;
    }
    if (k === 'members') {
      updates[`roster/${pid}/members`] = v ?? [];
    }
  }
  await update(ref(db), updates);
}

export async function syncAllRoster(presenters: Record<string, Presenter>) {
  const updates: Record<string, unknown> = {};
  for (const [pid, p] of Object.entries(presenters)) {
    updates[`roster/${pid}`] = rosterEntryFromPresenter(p);
  }
  await update(ref(db), updates);
}

export async function addPresentersBulk(items: Array<Omit<Presenter, 'order'>>) {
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
    const full = { ...data, order: maxOrder };
    updates[`presenters/${pid}`] = full;
    updates[`roster/${pid}`] = rosterEntryFromPresenter(full);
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