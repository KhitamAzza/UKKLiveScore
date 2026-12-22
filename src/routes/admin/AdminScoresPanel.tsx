import { useEffect, useState } from 'react';
import { useCriteria, useExaminers, usePresenters, useSession } from '../../lib/hooks';
import { adminSetScore } from '../../lib/scoring';
import type { Criterion, ScoreEntry } from '../../lib/types';

type CriterionWithId = Criterion & { id: string };

export function AdminScoresPanel() {
  const session = useSession();
  const presenters = usePresenters();
  const examiners = useExaminers();
  const criteria = useCriteria();

  const pid = session?.currentPresenterId ?? null;
  const presenter = pid ? presenters[pid] : undefined;

  if (session?.screen !== 'scoring' || !pid || !presenter) return null;

  const criteriaList: CriterionWithId[] = Object.entries(criteria)
    .map(([id, c]) => ({ id, ...c }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const examinerList = Object.entries(examiners)
    .filter(([, e]) => e.active)
    .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0));

  if (criteriaList.length === 0) {
    return (
      <div className="rounded-xl border border-warn/50 bg-warn/15 p-5 text-sm text-warn">
        Add criteria on the Criteria tab first — admin score entry needs at least one.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <h3 className="text-sm font-semibold text-ink">
        Examiner scores — {presenter.name}
      </h3>
      <p className="mt-1 text-xs text-muted">
        Enter scores on behalf of an examiner (e.g. paper scoring), or override a
        submitted score. Changes update every screen live.
      </p>

      <div className="mt-4 space-y-3">
        {examinerList.length === 0 && (
          <p className="text-sm text-faint">
            No active examiners — add some on the Examiners tab.
          </p>
        )}

        {examinerList.map(([code, examiner]) => (
          <ExaminerRow
            key={`${pid}-${code}`}
            pid={pid}
            code={code}
            examinerName={examiner.name}
            criteria={criteriaList}
            existing={presenter.scores?.[code]}
          />
        ))}
      </div>
    </div>
  );
}

function ExaminerRow({
  pid,
  code,
  examinerName,
  criteria,
  existing,
}: {
  pid: string;
  code: string;
  examinerName: string;
  criteria: CriterionWithId[];
  existing?: ScoreEntry;
}) {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync from existing unless the admin has started typing
  useEffect(() => {
    if (dirty) return;
    const next: Record<string, string> = {};
    for (const c of criteria) {
      next[c.id] =
        existing?.values?.[c.id] !== undefined
          ? String(existing.values[c.id])
          : '';
    }
    setInputs(next);
  }, [existing, criteria, dirty]);

  const submitted = !!existing;

  const total = criteria.reduce((sum, c) => {
    const v = parseFloat(inputs[c.id] ?? '');
    return sum + (Number.isFinite(v) ? v : 0);
  }, 0);

  const isValid = criteria.every((c) => {
    const v = parseFloat(inputs[c.id] ?? '');
    return Number.isFinite(v) && v >= 0 && v <= c.max;
  });

  const displayTotal = total % 1 === 0 ? String(total) : total.toFixed(1);

  async function handleSave() {
    setError(null);
    if (!isValid) {
      setError('Fill every criterion within its range');
      return;
    }
    setBusy(true);
    try {
      const values: Record<string, number> = {};
      for (const c of criteria) values[c.id] = parseFloat(inputs[c.id]);
      await adminSetScore(pid, code, values);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-primary px-2 py-0.5 font-mono text-xs font-bold text-white">
            {code}
          </span>
          <span className="text-sm font-medium text-ink">{examinerName}</span>
          {submitted ? (
            <span className="rounded bg-success/15 px-2 py-0.5 text-xs text-success">
              submitted
            </span>
          ) : (
            <span className="rounded bg-surface-3 px-2 py-0.5 text-xs text-muted">
              not submitted
            </span>
          )}
        </div>
        <button
          onClick={handleSave}
          disabled={busy || !isValid}
          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-40"
        >
          {busy ? 'Saving…' : submitted ? 'Update' : 'Submit'}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {criteria.map((c) => (
          <div key={c.id}>
            <label className="mb-1 block text-xs text-muted">{c.label}</label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                inputMode="decimal"
                value={inputs[c.id] ?? ''}
                onChange={(e) => {
                  setDirty(true);
                  const raw = e.target.value;
                  if (raw === '') {
                    setInputs((prev) => ({ ...prev, [c.id]: '' }));
                    return;
                  }
                  const num = parseFloat(raw);
                  if (!Number.isFinite(num)) return;
                  let clamped = num;
                  if (clamped < 0) clamped = 0;
                  if (clamped > c.max) clamped = c.max;
                  const nextValue = clamped === num ? raw : String(clamped);
                  setInputs((prev) => ({ ...prev, [c.id]: nextValue }));
                }}
                placeholder="0"
                className="w-full rounded border border-line-strong bg-surface-3 px-2 py-1 text-center font-mono text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
              />
              <span className="text-xs text-faint">/{c.max}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-muted">Total</span>
        <span className="font-mono font-semibold text-ink">
          {displayTotal} <span className="text-xs font-normal text-faint">/ 100</span>
        </span>
      </div>

      {error && (
        <p className="mt-2 rounded bg-danger/15 px-2 py-1.5 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}