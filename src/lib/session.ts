import { get, ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter, Examiner, Criterion, CriterionAverage } from './types';


export async function startSlides(presenterId: string) {
  const [sessionSnap, presenterSnap] = await Promise.all([
    get(ref(db, 'session')),
    get(ref(db, `presenters/${presenterId}`)),
  ]);

  const session = sessionSnap.val() as { currentPresenterId?: string | null } | null;
  const presenter = presenterSnap.val() as Presenter | null;

  if (!presenter) throw new Error('Presenter not found');
  if (!presenter.hasSlides && !presenter.slidesData) {
  throw new Error('Presenter has no slides uploaded');
}

  const updates: Record<string, unknown> = {
    'session/screen': 'slides',
    'session/currentPresenterId': presenterId,
    'session/currentPresenterName': presenter.name,
    'session/currentPresenterClass': presenter.class,
    'session/scoringPhase': null,
    'session/revealAt': null,
    slides: {
      presenterId,
      name: presenter.name,
      members: presenter.members ?? [],
      page: 1,
      total: 0,
      updatedAt: Date.now(),
    },
    // Presenter is now active — clear any old "done" mark
    [`presenters/${presenterId}/donePresenting`]: null,
  };

  // Switching from another presenter → mark them done
  const prevPid = session?.currentPresenterId;
  if (prevPid && prevPid !== presenterId) {
    updates[`presenters/${prevPid}/donePresenting`] = true;
  }

  await update(ref(db), updates);
}

export async function advanceToIdle() {
  await update(ref(db), {
    'session/screen': 'idle',
    'session/currentPresenterId': null,
    'session/currentPresenterName': null,
    'session/currentPresenterClass': null,
    'session/scoringPhase': null,
    'session/revealAt': null,
  });
}
export async function startScoring() {
  const snap = await get(ref(db, 'session'));
  const session = snap.val();
  if (!session?.currentPresenterId) throw new Error('No presenter selected');

  await update(ref(db), {
    'session/screen': 'scoring',
    'session/scoringPhase': 'presenting',
    'session/revealAt': null,
    'session/allowScoreEdits': false,
  });
}

export async function setAllowScoreEdits(allow: boolean) {
  await update(ref(db), { 'session/allowScoreEdits': allow });
}
export async function revealScores() {
  const [sessionSnap, presentersSnap, examinersSnap, criteriaSnap] = await Promise.all([
    get(ref(db, 'session')),
    get(ref(db, 'presenters')),
    get(ref(db, 'examiners')),
    get(ref(db, 'criteria')),
  ]);

  const session = sessionSnap.val();
  const pid = session?.currentPresenterId;
  if (!pid) throw new Error('No presenter selected');
  if (session.scoringPhase === 'revealed') return;

  const presenter = (presentersSnap.val() ?? {})[pid] as Presenter | undefined;
  const examiners = (examinersSnap.val() ?? {}) as Record<string, Examiner>;
  const criteria = (criteriaSnap.val() ?? {}) as Record<string, Criterion>;

  const activeCodes = Object.entries(examiners)
    .filter(([, e]) => e.active)
    .map(([code]) => code);

  const scores = presenter?.scores ?? {};
  const values = activeCodes
    .map((code) => scores[code]?.total)
    .filter((v): v is number => typeof v === 'number');

  if (values.length === 0) throw new Error('No scores submitted yet');
  if (values.length !== activeCodes.length) {
    throw new Error(`Waiting for ${activeCodes.length - values.length} examiner(s)`);
  }

  const average = values.reduce((a, b) => a + b, 0) / values.length;
  const now = Date.now();

  // Snapshot per-criterion averages into the result
  const criteriaAverages: Record<string, CriterionAverage> = {};
  for (const [cid, crit] of Object.entries(criteria)) {
    const vals = activeCodes
      .map((code) => scores[code]?.values?.[cid])
      .filter((v): v is number => typeof v === 'number');
    if (vals.length > 0) {
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      criteriaAverages[cid] = {
        label: crit.label,
        max: crit.max,
        average: Math.round(avg * 10) / 10,
      };
    }
  }

  await update(ref(db), {
    'session/scoringPhase': 'revealed',
    'session/revealAt': now,
    [`results/${pid}`]: {
      name: presenter!.name,
      class: presenter!.class,
      average: Math.round(average * 10) / 10,
      submittedCount: values.length,
      activeExaminerCount: activeCodes.length,
      revealedAt: now,
      criteriaAverages,
    },
    [`presenters/${pid}/donePresenting`]: true,
  });
}