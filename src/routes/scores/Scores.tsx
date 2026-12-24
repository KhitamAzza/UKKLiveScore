import { useMemo, useState } from 'react';
import { useSession, useResults, useRoster, useMeta } from '../../lib/hooks';
import type { Result } from '../../lib/types';
import { ChevronDown } from 'lucide-react';

export function Scores() {
  const session = useSession();
  const results = useResults();
  const roster = useRoster();
  const meta = useMeta();
  const [classFilter, setClassFilter] = useState<string | null>(null);

  const isPresenting =
    session?.screen === 'slides' ||
    (session?.screen === 'scoring' && session.scoringPhase === 'presenting');
  const currentPid = isPresenting ? session?.currentPresenterId ?? null : null;

  const entries = useMemo(() => {
    const pids = new Set([...Object.keys(roster), ...Object.keys(results)]);
    return Array.from(pids)
      .map((pid) => {
        const r = results[pid];
        const ro = roster[pid];
        return {
          pid,
          name: r?.name ?? ro?.name ?? '—',
          class: r?.class ?? ro?.class ?? '',
          order: ro?.order ?? 999,
          result: r ?? null,
          isCurrent: pid === currentPid,
        };
      })
      .sort((a, b) => a.order - b.order);
  }, [roster, results, currentPid]);

  const classes = useMemo(() => {
    const s = new Set<string>();
    for (const e of entries) if (e.class) s.add(e.class);
    return Array.from(s).sort();
  }, [entries]);

  const visible = classFilter
    ? entries.filter((e) => e.class === classFilter)
    : entries;

  const presentedCount = Object.keys(results).length;
  const totalCount = entries.length;

  const nowName = currentPid
    ? session?.currentPresenterName ?? roster[currentPid]?.name ?? ''
    : '';

  return (
    <div className="min-h-screen bg-surface-2">
      <header className="border-b border-line bg-surface px-4 py-4">
        <h1 className="text-lg font-semibold text-ink">
          {meta?.eventName ?? 'Live Score'}
        </h1>
        <p className="mt-0.5 text-xs text-muted">
          {presentedCount} dari {totalCount} sudah presentasi
        </p>
      </header>

      {nowName && (
        <div className="sticky top-0 z-10 border-b border-success/40 bg-success/15 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-success/150" />
            <p className="text-sm font-medium text-success">
              Now presenting: {nowName}
            </p>
          </div>
        </div>
      )}

      {classes.length > 1 && (
        <div className="flex gap-2 overflow-x-auto border-b border-line bg-surface px-4 py-2">
          <FilterChip active={classFilter === null} onClick={() => setClassFilter(null)}>
            All
          </FilterChip>
          {classes.map((c) => (
            <FilterChip
              key={c}
              active={classFilter === c}
              onClick={() => setClassFilter(c)}
            >
              {c}
            </FilterChip>
          ))}
        </div>
      )}

      <main className="space-y-2 p-4">
        {visible.length === 0 && (
          <p className="py-16 text-center text-sm text-faint">
            No presenters yet.
          </p>
        )}

        {visible.map((e, i) => (
          <ScoreCard key={e.pid} index={i + 1} entry={e} />
        ))}
      </main>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors ${
        active
          ? 'bg-primary text-white'
          : 'bg-surface-2 text-muted hover:bg-surface-3'
      }`}
    >
      {children}
    </button>
  );
}

function ScoreCard({
  index,
  entry,
}: {
  index: number;
  entry: {
    pid: string;
    name: string;
    class: string;
    result: Result | null;
    isCurrent: boolean;
  };
}) {
  const { result, isCurrent } = entry;
  const [expanded, setExpanded] = useState(false);

  if (result) {
    const partial = result.submittedCount < result.activeExaminerCount;
    const breakdown = result.criteriaAverages
      ? Object.values(result.criteriaAverages)
      : [];
    const hasBreakdown = breakdown.length > 0;

    return (
      <div className="rounded-xl border border-line bg-surface">
        <button
          type="button"
          onClick={() => hasBreakdown && setExpanded((e) => !e)}
          disabled={!hasBreakdown}
          className="flex w-full items-baseline justify-between gap-3 p-4 text-left disabled:cursor-default"
        >
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <span className="shrink-0 text-xs text-faint">#{index}</span>
              <span className="truncate">{entry.name}</span>
            </p>
            {entry.class && (
              <p className="mt-0.5 text-xs text-muted">{entry.class}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <p className="font-mono text-2xl font-bold text-ink">
                {result.average.toFixed(1)}
              </p>
              <p className="mt-0.5 text-xs text-faint">
                {partial
                  ? `${result.submittedCount} dari ${result.activeExaminerCount}`
                  : `${result.activeExaminerCount} penguji`}
              </p>
            </div>
            {hasBreakdown && (
              <ChevronDown
                size={18}
                className={`text-faint transition-transform ${
                  expanded ? 'rotate-180' : ''
                }`}
              />
            )}
          </div>
        </button>

        {expanded && hasBreakdown && (
          <div className="space-y-2 border-t border-slate-100 px-4 py-3">
            {breakdown.map((c) => {
              const pct = c.max > 0 ? Math.min(100, (c.average / c.max) * 100) : 0;
              return (
                <div key={c.label} className="flex items-center gap-3 text-sm">
                  <span
                    className="w-24 shrink-0 truncate text-xs text-muted"
                    title={c.label}
                  >
                    {c.label}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-20 shrink-0 text-right font-mono text-xs text-ink">
                    {c.average.toFixed(1)}
                    <span className="text-faint"> / {c.max}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (isCurrent) {
    return (
      <div className="rounded-xl border-2 border-emerald-300 bg-success/15 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <span className="shrink-0 text-xs text-emerald-500">#{index}</span>
              <span className="truncate">{entry.name}</span>
            </p>
            {entry.class && (
              <p className="mt-0.5 text-xs text-success">{entry.class}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-success">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success/150" />
            Presenting
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-4 opacity-50">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium text-muted">
            <span className="shrink-0 text-xs text-faint">#{index}</span>
            <span className="truncate">{entry.name}</span>
          </p>
          {entry.class && (
            <p className="mt-0.5 text-xs text-faint">{entry.class}</p>
          )}
        </div>
        <p className="shrink-0 text-xs text-faint">Waiting…</p>
      </div>
    </div>
  );
}