import { useEffect, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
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

/**
 * Loads ONE presenter's slides as a single base64 string, once.
 * Tries the chunked slideFiles/<pid> first, then the old presenters/<pid>/slidesData.
 * Unlike usePresenters(), it never downloads other presenters' PDFs.
 */
export function useSlidesBase64(pid: string | null): { base64: string | null; loading: boolean } {
  const [state, setState] = useState<{ pid: string | null; base64: string | null; done: boolean }>({
    pid: null,
    base64: null,
    done: false,
  });

  useEffect(() => {
    if (!pid) {
      setState({ pid: null, base64: null, done: true });
      return;
    }
    let cancelled = false;
    setState({ pid, base64: null, done: false });

    (async () => {
      let result: string | null = null;
      try {
        const f = (await get(ref(db, `slideFiles/${pid}`))).val() as SlideFile | null;
        if (f?.chunkCount && f.chunks) {
          const parts: string[] = [];
          for (let i = 0; i < f.chunkCount; i++) {
            const c = f.chunks[i] ?? f.chunks[String(i)];
            if (typeof c !== 'string') break;
            parts.push(c);
          }
          if (parts.length === f.chunkCount) result = parts.join('');
        }
        if (!result) {
          // backwards compatibility: single-string slides on the presenter
          const legacy = (await get(ref(db, `presenters/${pid}/slidesData`))).val();
          if (typeof legacy === 'string' && legacy) result = legacy;
        }
      } catch (err) {
        console.error('[useSlidesBase64]', err);
      }
      if (!cancelled) setState({ pid, base64: result, done: true });
    })();

    return () => {
      cancelled = true;
    };
  }, [pid]);

  const current = state.pid === pid;
  return {
    base64: current ? state.base64 : null,
    loading: !!pid && !(current && state.done),
  };
}