import { get, push, ref, remove, set, update } from 'firebase/database';
import { db } from './firebase';
import type { Criterion } from './types';

export const TARGET_TOTAL = 100;

export async function addCriterion(label: string, max: number): Promise<string> {
  const trimmed = label.trim();
  if (!trimmed) throw new Error('Label is required');
  if (!Number.isInteger(max) || max <= 0) throw new Error('Max must be a positive integer');
  if (max > 100) throw new Error('Max cannot exceed 100');

  const snap = await get(ref(db, 'criteria'));
  const existing = (snap.val() ?? {}) as Record<string, Criterion>;
  const maxOrder = Math.max(0, ...Object.values(existing).map((c) => c.order ?? 0));

  const newRef = push(ref(db, 'criteria'));
  await set(newRef, { label: trimmed, max, order: maxOrder + 1 });
  return newRef.key!;
}

export async function removeCriterion(id: string) {
  await remove(ref(db, `criteria/${id}`));
}

export async function updateCriterion(id: string, patch: Partial<Criterion>) {
  await update(ref(db, `criteria/${id}`), patch);
}

export function criteriaTotal(criteria: Record<string, Criterion>): number {
  return Object.values(criteria).reduce((sum, c) => sum + (c.max ?? 0), 0);
}

export function isCriteriaValid(criteria: Record<string, Criterion>): boolean {
  if (Object.keys(criteria).length === 0) return false;
  return criteriaTotal(criteria) === TARGET_TOTAL;
}