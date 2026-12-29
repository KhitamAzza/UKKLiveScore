import { useState } from 'react';
import { usePresenters, useSession } from '../../lib/hooks';
import { getQueue, saveOrder, sortByOrder } from '../../lib/queue';
import { parseProductLinks } from '../../lib/productLinks';
import type { Presenter } from '../../lib/types';

function checks(p: Presenter) {
  const links = parseProductLinks(p.presentationLink);
  return [
    links.length === 0
      ? { ok: false, text: 'No presentation link' }
      : links.every((l) => l.embeddable)
      ? { ok: true, text: 'Presentation link ready' }
      : { ok: false, text: 'Presentation link needs fix' },
    parseProductLinks(p.productLinks).length > 0
      ? { ok: true, text: 'Final product added' }
      : { ok: false, text: 'No final product' },
  ];
}

export function UpNext() {
  const presenters = usePresenters();
  const session = useSession();
  const [error, setError] = useState('');
  const [movedId, setMovedId] = useState<string | null>(null);
  const queue = getQueue(presenters, session?.currentPresenterId);
  const next = queue[0]?.[1];

  // Moves a waiting presenter to another position in the queue
  function move(from: number, to: number) {
    const ids = sortByOrder(presenters).map(([pid]) => pid);
    const waiting = queue.map(([pid]) => pid);
    const slots = waiting.map((pid) => ids.indexOf(pid));
    setMovedId(waiting[from]);
    waiting.splice(to, 0, ...waiting.splice(from, 1));
    slots.forEach((slot, i) => (ids[slot] = waiting[i]));
    setError('');
    saveOrder(ids).catch(() => setError('Could not save the order'));
  }

  const button = 'rounded-lg border border-line-strong px-3 py-1.5 disabled:opacity-30';

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-5 text-sm text-ink">
      <h3 className="font-semibold">Up next</h3>
      {!next ? (
        <p className="text-faint">No one is waiting.</p>
      ) : (
        <>
          <div>
            <p className="text-lg font-semibold">{next.name}</p>
            <p className="text-xs text-faint">
              {[next.class, next.members?.join(', ')].filter(Boolean).join(' · ')}
            </p>
          </div>
          <ul className="space-y-1">
            {checks(next).map((c) => (
              <li key={c.text} className={c.ok ? 'text-success' : 'text-warn'}>
                {c.ok ? '✓' : '⚠'} {c.text}
              </li>
            ))}
          </ul>
          <details>
            <summary className="cursor-pointer text-muted">Running order ({queue.length})</summary>
            <ol className="mt-2 max-h-80 space-y-1 overflow-y-auto">
              {queue.map(([pid, p], i) => (
                <li
                  key={pid}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1 transition-colors ${
                    movedId === pid
                      ? 'border-primary bg-primary/15'
                      : 'border-transparent hover:border-primary/50 hover:bg-surface-2'
                  }`}
                >
                  <span className="w-7 shrink-0 rounded bg-surface-2 text-center font-mono font-bold">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {p.name}
                    {checks(p).some((c) => !c.ok) && <span className="text-warn"> ⚠</span>}
                  </span>
                  <button aria-label="Move up" className={button} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
                  <button aria-label="Move down" className={button} disabled={i === queue.length - 1} onClick={() => move(i, i + 1)}>↓</button>
                  <button aria-label="Move to end" className={button} disabled={i === queue.length - 1} onClick={() => move(i, queue.length - 1)}>⤓</button>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
      {error && <p className="text-danger">{error}</p>}
    </div>
  );
}