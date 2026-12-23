import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { db } from './firebase';
import type { Criterion, ScoreEntry } from './types';
import type {
  Session,
  Meta,
  SlidesCursor,
  Examiner,
  Presenter,
  Result,
  RosterEntry,
} from './types';

function useRealtime<T>(path: string): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    const unsub = onValue(ref(db, path), (snap) => {
      setValue((snap.val() as T) ?? null);
    });
    return unsub;
  }, [path]);
  return value;
}

export const useMeta = () => useRealtime<Meta>('meta');
export const useSession = () => useRealtime<Session>('session');
export const useSlides = () => useRealtime<SlidesCursor>('slides');

export const useExaminers = () =>
  useRealtime<Record<string, Examiner>>('examiners') ?? {};

export const usePresenters = () =>
  useRealtime<Record<string, Presenter>>('presenters') ?? {};

export const useResults = () =>
  useRealtime<Record<string, Result>>('results') ?? {};

export function useExaminer(uid: string | null): Examiner | null {
  const [value, setValue] = useState<Examiner | null>(null);
  useEffect(() => {
    if (!uid) {
      setValue(null);
      return;
    }
    const unsub = onValue(ref(db, `examiners/${uid}`), (snap) => {
      setValue((snap.val() as Examiner) ?? null);
    });
    return unsub;
  }, [uid]);
  return value;
}
export const useCriteria = () =>
  useRealtime<Record<string, Criterion>>('criteria') ?? {};

export function useMyScore(pid: string | null, code: string | null) {
  const [value, setValue] = useState<ScoreEntry | null>(null);
  useEffect(() => {
    if (!pid || !code) { setValue(null); return; }
    const unsub = onValue(ref(db, `presenters/${pid}/scores/${code}`), (s) => {
      setValue((s.val() as ScoreEntry) ?? null);
    });
    return unsub;
  }, [pid, code]);
  return value;
}
export const useRoster = () =>
  useRealtime<Record<string, RosterEntry>>('roster') ?? {};
export interface SlideFile {
  chunkCount?: number;
  sizeMB?: number;
  updatedAt?: number;
  chunks?: Record<string, string>;
}

export function useSlideFile(pid: string | null) {
  const [value, setValue] = useState<SlideFile | null>(null);

  useEffect(() => {
    if (!pid) {
      setValue(null);
      return;
    }
    const unsub = onValue(ref(db, `slideFiles/${pid}`), (snap) => {
      setValue((snap.val() as SlideFile) ?? null);
    });
    return unsub;
  }, [pid]);

  return value;
}