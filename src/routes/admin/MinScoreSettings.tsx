import { ref, update } from 'firebase/database';
import { db } from '../../lib/firebase';
import { useMeta } from '../../lib/hooks';

export function MinScoreSettings() {
  const meta = useMeta() as { minScore?: { enabled?: boolean; value?: number } } | null | undefined;
  const enabled = !!meta?.minScore?.enabled;
  const value = meta?.minScore?.value ?? 75;

  function save(next: { enabled: boolean; value: number }) {
    update(ref(db, 'meta/minScore'), next).catch(console.error);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-5 text-sm text-ink">
      <label className="flex items-center gap-2 font-semibold">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => save({ enabled: e.target.checked, value })}
          className="accent-primary"
        />
        Minimum total score
      </label>
      <input
        key={value}
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        defaultValue={value}
        onBlur={(e) => {
          const n = Math.floor(Number(e.target.value));
          if (e.target.value && n >= 0 && n <= 100) save({ enabled, value: n });
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="w-20 rounded-lg border border-line-strong bg-surface-2 px-2 py-1 text-center"
      />
    </div>
  );
}