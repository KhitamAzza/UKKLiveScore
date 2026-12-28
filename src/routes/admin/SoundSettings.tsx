import { ref, update } from 'firebase/database';
import { db } from '../../lib/firebase';
import { useMeta } from '../../lib/hooks';

export function SoundSettings() {
  const meta = useMeta() as { sound?: { enabled?: boolean } } | null | undefined;
  return (
    <label className="flex items-center gap-2 rounded-xl border border-line bg-surface p-5 text-sm font-semibold text-ink">
      <input
        type="checkbox"
        checked={meta?.sound?.enabled !== false}
        onChange={(e) =>
          update(ref(db, 'meta/sound'), { enabled: e.target.checked }).catch(console.error)
        }
        className="accent-primary"
      />
      Score reveal sounds
    </label>
  );
}