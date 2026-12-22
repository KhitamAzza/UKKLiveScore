import { get, ref, update } from 'firebase/database';
import { db } from './firebase';
import type { Presenter, Examiner, Result, Criterion, CriterionAverage, ScoreEntry } from './types';
import { isCriteriaValid } from './Criteria';

export const MAX_SCORE = 100;

export function validateScore(value: number): string | null {
  if (!Number.isFinite(value)) return 'Score must be a number';
  if (value < 0 || value > MAX_SCORE) return `Score must be 0–${MAX_SCORE}`;
  return null;
}

export async function submitScore(
  presenterId: string,
  code: string,
  values: Record<string, number>
) {
  const criteriaSnap = await get(ref(db, 'criteria'));
  const criteria = (criteriaSnap.val() ?? {}) as Record<string, Criterion>;

  if (!isCriteriaValid(criteria)) {
    throw new Error('Criteria not configured — max values must sum to 100');
  }

  let total = 0;
  for (const [cid, crit] of Object.entries(criteria)) {
    const v = values[cid];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(`Missing score for "${crit.label}"`);
    }
    if (v < 0 || v > crit.max) {
      throw new Error(`"${crit.label}" must be 0–${crit.max}`);
    }
    total += v;
  }

  await update(ref(db, `presenters/${presenterId}/scores/${code}`), {
    values,
    total,
    submittedAt: Date.now(),
  });
}

export async function adminSetScore(
  presenterId: string,
  code: string,
  values: Record<string, number>
) {
  const [criteriaSnap, scoresSnap, resultsSnap, examinersSnap] = await Promise.all([
    get(ref(db, 'criteria')),
    get(ref(db, `presenters/${presenterId}/scores`)),
    get(ref(db, `results/${presenterId}`)),
    get(ref(db, 'examiners')),
  ]);

  const criteria = (criteriaSnap.val() ?? {}) as Record<string, Criterion>;
  const existingScores = (scoresSnap.val() ?? {}) as Record<string, ScoreEntry>;
  const examiners = (examinersSnap.val() ?? {}) as Record<string, Examiner>;

  let total = 0;
  for (const [cid, crit] of Object.entries(criteria)) {
    const v = values[cid];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(`Missing score for "${crit.label}"`);
    }
    if (v < 0 || v > crit.max) {
      throw new Error(`"${crit.label}" must be 0–${crit.max}`);
    }
    total += v;
  }

  const newEntry: ScoreEntry = {
    values,
    total,
    submittedAt: Date.now(),
  };

  const nextScores = { ...existingScores, [code]: newEntry };

  const updates: Record<string, unknown> = {
    [`presenters/${presenterId}/scores/${code}`]: newEntry,
  };

  // If the presenter was already revealed, recompute averages and criteriaAverages
  if (resultsSnap.exists()) {
    const activeCodes = Object.entries(examiners)
      .filter(([, e]) => e.active)
      .map(([c]) => c);

    const scoresList = activeCodes
      .map((c) => nextScores[c])
      .filter((s): s is ScoreEntry => !!s && typeof s.total === 'number');

    if (scoresList.length > 0) {
      const average = scoresList.reduce((a, s) => a + s.total, 0) / scoresList.length;

      const criteriaAverages: Record<string, CriterionAverage> = {};
      for (const [cid, crit] of Object.entries(criteria)) {
        const vals = scoresList
          .map((s) => s.values?.[cid])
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

      updates[`results/${presenterId}/average`] = Math.round(average * 10) / 10;
      updates[`results/${presenterId}/submittedCount`] = scoresList.length;
      updates[`results/${presenterId}/criteriaAverages`] = criteriaAverages;
    }
  }

  await update(ref(db), updates);
}

export function averageFor(
  presenter: Presenter | undefined,
  examiners: Record<string, Examiner>
): { average: number | null; submitted: number; total: number } {
  const activeCodes = Object.entries(examiners)
    .filter(([, e]) => e.active)
    .map(([code]) => code);

  const scores = presenter?.scores ?? {};
  const values = activeCodes
    .map((code) => scores[code]?.total)          // ← was .value
    .filter((v): v is number => typeof v === 'number');

  if (values.length === 0) {
    return { average: null, submitted: 0, total: activeCodes.length };
  }

  return {
    average: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10,
    submitted: values.length,
    total: activeCodes.length,
  };
}

export async function getPurgePreview(): Promise<{ scoreCount: number; resultCount: number }> {
  const [presentersSnap, resultsSnap] = await Promise.all([
    get(ref(db, 'presenters')),
    get(ref(db, 'results')),
  ]);
  const presenters = (presentersSnap.val() ?? {}) as Record<string, Presenter>;
  let scoreCount = 0;
  for (const p of Object.values(presenters)) {
    scoreCount += Object.keys(p.scores ?? {}).length;
  }
  const resultCount = resultsSnap.exists() ? Object.keys(resultsSnap.val()).length : 0;
  return { scoreCount, resultCount };
}

export async function purgeAllScores() {
  const [presentersSnap, resultsSnap, sessionSnap] = await Promise.all([
    get(ref(db, 'presenters')),
    get(ref(db, 'results')),
    get(ref(db, 'session')),
  ]);

  const presenters = (presentersSnap.val() ?? {}) as Record<string, Presenter>;
  const session = sessionSnap.val() as { screen?: string } | null;

  const updates: Record<string, unknown> = {};

  for (const pid of Object.keys(presenters)) {
    if (presenters[pid].scores) {
      updates[`presenters/${pid}/scores`] = null;
    }
  }

  if (resultsSnap.exists()) {
    updates['results'] = null;
  }

  // If we were mid-scoring, send everything back to idle so screens don't get stuck
  if (session?.screen === 'scoring') {
    updates['session/screen'] = 'idle';
    updates['session/scoringPhase'] = null;
    updates['session/revealAt'] = null;
    updates['session/currentPresenterId'] = null;
    updates['session/currentPresenterName'] = null;
    updates['session/currentPresenterClass'] = null;
    updates['session/allowScoreEdits'] = false;
  }

  await update(ref(db), updates);
}