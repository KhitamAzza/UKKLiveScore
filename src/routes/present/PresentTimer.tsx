import { useEffect, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { db } from '../../lib/firebase';
import { useMeta, useSession } from '../../lib/hooks';
import { playSound } from '../../lib/Sound';

export function PresentTimer() {
  const session = useSession() as { startedAt?: number } | null | undefined;
  const meta = useMeta() as { timer?: { enabled?: boolean; minutes?: number } } | null | undefined;
  const [now, setNow] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const previous = useRef<number | null>(null);

  // Corrects for a wrong clock on this computer
  useEffect(
    () => onValue(ref(db, '.info/serverTimeOffset'), (s) => setOffset(s.val() ?? 0)),
    []
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const startedAt = session?.startedAt;
  const enabled = !!meta?.timer?.enabled;
  const limit = (meta?.timer?.minutes ?? 0) * 60;
  const elapsed = startedAt ? Math.max(0, Math.floor((now + offset - startedAt) / 1000)) : 0;

  // Beeps only at the moment the limit is crossed, not after a page refresh
  useEffect(() => {
    const before = previous.current;
    previous.current = elapsed;
    if (enabled && limit > 0 && before !== null && before < limit && elapsed >= limit) {
      playSound('timer');
    }
  }, [elapsed, limit, enabled]);

  if (!enabled || !startedAt) return null;

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const over = limit > 0 && elapsed >= limit;

  return (
    <div className="fixed right-4 top-4 z-50 flex items-center gap-2">
      <div
        className={`pointer-events-none rounded-xl px-4 py-2 text-3xl font-bold tabular-nums text-white ${
          over ? 'bg-red-600' : 'bg-black/70'
        }`}
      >
        {mm}:{ss}
      </div>
    </div>
  );
}