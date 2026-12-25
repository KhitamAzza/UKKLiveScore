import { useEffect, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { db } from '../../lib/firebase';
import { useMeta, useSession } from '../../lib/hooks';

let audio: AudioContext | null = null;

// Three short beeps
function beep() {
  if (!audio) return;
  for (let i = 0; i < 3; i++) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const at = audio.currentTime + i * 0.4;
    osc.frequency.value = 880;
    gain.gain.value = 0.3;
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.2);
  }
}

export function PresentTimer() {
  const session = useSession() as { startedAt?: number } | null | undefined;
  const meta = useMeta() as { timer?: { enabled?: boolean; minutes?: number } } | null | undefined;
  const [now, setNow] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const [soundOn, setSoundOn] = useState(audio?.state === 'running');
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
      beep();
    }
  }, [elapsed, limit, enabled]);

  if (!enabled || !startedAt) return null;

  async function enableSound() {
    audio ??= new AudioContext();
    await audio.resume();
    setSoundOn(true);
    beep();
  }

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const over = limit > 0 && elapsed >= limit;

  return (
    <div className="fixed right-4 top-4 z-50 flex items-center gap-2">
      {!soundOn && (
        <button
          onClick={enableSound}
          className="rounded-lg bg-black/70 px-3 py-2 text-xs text-white"
        >
          Enable sound
        </button>
      )}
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