import { ref, update } from 'firebase/database';
import { db } from '../../lib/firebase';
import { useMeta } from '../../lib/hooks';

export function TimerSettings() {
  const meta = useMeta() as { timer?: { enabled?: boolean; minutes?: number } } | null | undefined;
  const enabled = !!meta?.timer?.enabled;
  const minutes = meta?.timer?.minutes ?? 7;

  function save(next: { enabled: boolean; minutes: number }) {
    update(ref(db, 'meta/timer'), next).catch(console.error);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-5 text-sm text-ink">
      <label className="flex items-center gap-2 font-semibold">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => save({ enabled: e.target.checked, minutes })}
          className="accent-primary"
        />
        Presentation timer
      </label>
      <label className="flex items-center gap-2 text-muted">
        Beep at
        <input
          key={minutes}
          type="number"
          inputMode="numeric"
          min={1}
          defaultValue={minutes}
          onBlur={(e) => {
            const value = Math.floor(Number(e.target.value));
            if (value >= 1) save({ enabled, minutes: value });
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="w-16 rounded-lg border border-line-strong bg-surface-2 px-2 py-1 text-center text-ink"
        />
        min
      </label>
    </div>
  );
}