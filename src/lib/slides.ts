import { ref, runTransaction, update } from 'firebase/database';
import { db } from './firebase';

export async function bumpPage(delta: number) {
  await runTransaction(ref(db, 'slides'), (current) => {
    if (!current) return current;
    const max = current.total > 0 ? current.total : Number.MAX_SAFE_INTEGER;
    const page = Math.max(1, Math.min(max, current.page + delta));
    if (page === current.page) return current;
    return { ...current, page, updatedAt: Date.now() };
  });
}

export async function setSlidePage(page: number) {
  await update(ref(db, 'slides'), { page, updatedAt: Date.now() });
}

export async function setSlideTotal(total: number) {
  await update(ref(db, 'slides'), { total });
}