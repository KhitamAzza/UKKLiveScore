import { get, push, ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter, Result, RosterEntry } from './types';

function rosterEntryFromPresenter(p: Presenter, orderOverride?: number): RosterEntry {
  return {
    name: p.name,
    class: p.class,
    order: orderOverride ?? p.order,
    type: p.type,
    members: p.members ?? [],
    title: p.title ?? '',
    presentationLink: p.presentationLink ?? '',
    productLinks: p.productLinks ?? '',
    linksSubmittedAt: p.linksSubmittedAt ?? 0,
  };
}

export async function addPresenter(data: Omit<Presenter, 'order'>) {
  const snap = await get(ref(db, 'presenters'));
  const existing = (snap.val() ?? {}) as Record<string, Presenter>;
  const maxOrder = Math.max(0, ...Object.values(existing).map((p) => p.order ?? 0));
  const order = maxOrder + 1;

  const newRef = push(ref(db, 'presenters'));
  const pid = newRef.key!;
  const full: Presenter = { ...data, order };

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
  const rosterKeys = new Set([
    'name',
    'class',
    'order',
    'type',
    'title',
    'productLinks',
    'presentationLink',
    'linksSubmittedAt',
  ]);

  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    updates[`presenters/${pid}/${k}`] = v;
    if (rosterKeys.has(k)) {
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
    const full: Presenter = { ...data, order: maxOrder };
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
    updates[`slideFiles/${pid}`] = null;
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

/**
 * Student upload portal writes here (anonymous auth allowed by rules).
 * Only touches link fields — no PDF/base64 writes.
 */
export async function submitPresenterLinks(
  pid: string,
  presentationLink: string,
  productLinks: string,
  title = ''
) {
  const now = Date.now();
  const pres = presentationLink.trim();
  const prod = productLinks.trim();

  const name = title.trim();

  await update(ref(db), {
    // An empty box keeps any title the admin already set
    ...(name && {
      [`presenters/${pid}/title`]: name,
      [`roster/${pid}/title`]: name,
    }),
    [`presenters/${pid}/presentationLink`]: pres,
    [`presenters/${pid}/productLinks`]: prod,
    [`presenters/${pid}/linksSubmittedAt`]: now,
    [`roster/${pid}/presentationLink`]: pres,
    [`roster/${pid}/productLinks`]: prod,
    [`roster/${pid}/linksSubmittedAt`]: now,
  });
}

/**
 * Admin cleanup: removes old PDF chunks and legacy slidesData fields,
 * freeing Realtime Database quota. Links are untouched.
 */
export async function cleanupLegacySlides(): Promise<number> {
  const [presentersSnap, rosterSnap] = await Promise.all([
    get(ref(db, 'presenters')),
    get(ref(db, 'roster')),
  ]);
  const presenters = (presentersSnap.val() ?? {}) as Record<string, Presenter>;
  const roster = (rosterSnap.val() ?? {}) as Record<string, RosterEntry>;

  const updates: Record<string, unknown> = {
    slideFiles: null,
  };

  for (const pid of Object.keys(presenters)) {
    updates[`presenters/${pid}/slidesData`] = null;
    updates[`presenters/${pid}/slidesTotal`] = null;
    updates[`presenters/${pid}/hasSlides`] = null;
    updates[`presenters/${pid}/slidesSizeMB`] = null;
    updates[`presenters/${pid}/slidesChunkCount`] = null;
  }

  for (const pid of Object.keys(roster)) {
    updates[`roster/${pid}/hasSlides`] = null;
    updates[`roster/${pid}/slidesSizeMB`] = null;
    updates[`roster/${pid}/slidesUploadedAt`] = null;
  }

  await update(ref(db), updates);
  return Object.keys(presenters).length;
}