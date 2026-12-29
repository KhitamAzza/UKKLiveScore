import { usePresenters } from '../../lib/hooks';
import { getQueue } from '../../lib/queue';

export function NextUp() {
  const next = getQueue(usePresenters())[0]?.[1];
  if (!next) return null;
  return (
    <p className="mt-4 text-2xl text-muted">
      Berikutnya: <span className="font-bold text-ink">{next.name}</span>
    </p>
  );
}