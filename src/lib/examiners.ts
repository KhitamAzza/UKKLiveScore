import { get, ref, remove, set, update } from 'firebase/database';
import { db } from './firebase';
import { ensureExaminerAuth } from './auth';
import type { Examiner, Presenter, Result } from './types';

function generateUniqueCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    if (!existing.has(code)) return code;
  }
  throw new Error('Could not generate a unique code — try again');
}

export async function addExaminer(name: string): Promise<string> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Name is required');

  const snap = await get(ref(db, 'examiners'));
  const existing = (snap.val() ?? {}) as Record<string, Examiner>;

  const used = new Set(Object.keys(existing));
  const code = generateUniqueCode(used);

  const maxOrder = Math.max(0, ...Object.values(existing).map((e) => e.order ?? 0));

  await set(ref(db, `examiners/${code}`), {
    name: trimmed,
    order: maxOrder + 1,
    active: true,
    joinedBy: null,
    joinedAt: null,
  });

  return code;
}

export async function joinWithCode(code: string): Promise<{ code: string; name: string }> {
  // Pad short input: "42" → "0042", "423" → "0423"
  const normalized = code.trim().padStart(4, '0');
  if (!/^[0-9]{4}$/.test(normalized)) {
    throw new Error('Code must be 4 digits');
  }

  const snap = await get(ref(db, `examiners/${normalized}`));
  if (!snap.exists()) throw new Error('Invalid code — no examiner with that number');

  const slot = snap.val() as Examiner;
  if (!slot.active) throw new Error('This examiner slot is inactive');

  const user = await ensureExaminerAuth();

  await update(ref(db, `examiners/${normalized}`), {
    joinedBy: user.uid,
    joinedAt: Date.now(),
  });

  return { code: normalized, name: slot.name };
}

export async function removeExaminer(code: string) {
  const [presentersSnap, resultsSnap] = await Promise.all([
    get(ref(db, 'presenters')),
    get(ref(db, 'results')),
  ]);

  const presenters = (presentersSnap.val() ?? {}) as Record<string, Presenter>;
  const results = (resultsSnap.val() ?? {}) as Record<string, Result>;

  const updates: Record<string, unknown> = {
    [`examiners/${code}`]: null,
  };

  for (const pid of Object.keys(presenters)) {
    if (!presenters[pid].scores?.[code]) continue;

    updates[`presenters/${pid}/scores/${code}`] = null;

    // If this presenter was already revealed, recompute the average without this examiner
    if (results[pid]) {
      const remaining = Object.entries(presenters[pid].scores ?? {})
        .filter(([c]) => c !== code)
        .map(([, s]) => s.total);

      if (remaining.length > 0) {
        const avg = remaining.reduce((a, b) => a + b, 0) / remaining.length;
        updates[`results/${pid}/average`] = Math.round(avg * 10) / 10;
        updates[`results/${pid}/submittedCount`] = remaining.length;
      } else {
        updates[`results/${pid}`] = null;
      }
    }
  }

  await update(ref(db), updates);
}

export async function renameExaminer(code: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Name is required');
  await update(ref(db, `examiners/${code}`), { name: trimmed });
}

export async function setExaminerActive(code: string, active: boolean) {
  await update(ref(db, `examiners/${code}`), { active });
}

export async function releaseSlot(code: string) {
  await update(ref(db, `examiners/${code}`), { joinedBy: null, joinedAt: null });
}