import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useCriteria, useSession, useMyScore } from '../../lib/hooks';
import { submitScore } from '../../lib/scoring';
import { criteriaTotal } from '../../lib/Criteria';

export function ScoringForm({ code, name }: { code: string; name: string }) {
  const session = useSession();
  const criteria = useCriteria();
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pid = session?.screen === 'scoring' ? session.currentPresenterId : null;
  const myScore = useMyScore(pid, code);

  const revealed = session?.scoringPhase === 'revealed';
  const submitted = !!myScore;
  const canEdit = !revealed && (submitted ? !!session?.allowScoreEdits : true);

  const criteriaList = useMemo(
    () =>
      Object.entries(criteria)
        .map(([id, c]) => ({ id, ...c }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [criteria]
  );

  useEffect(() => {
    if (submitted && canEdit && myScore?.values) {
      const next: Record<string, string> = {};
      for (const c of criteriaList) {
        next[c.id] = String(myScore.values[c.id] ?? '');
      }
      setInputs(next);
    } else if (!submitted) {
      setInputs({});
    }
  }, [pid, submitted, canEdit, criteriaList.length]);

  if (!session || session.screen !== 'scoring' || !pid) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-2 p-4">
        <div className="w-full max-w-sm rounded-xl bg-surface p-6 text-center shadow-lg">
          <p className="text-sm text-muted">You are joined as</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{name}</p>
          <p className="mt-1 text-xs text-faint">Code: {code}</p>
          <p className="mt-6 text-sm text-faint">
            Waiting for the next presentation to begin…
          </p>
        </div>
      </div>
    );
  }

  const criteriaSum = criteriaTotal(criteria);
  const criteriaInvalid = criteriaList.length === 0 || criteriaSum !== 100;

  const total = criteriaList.reduce((sum, c) => {
    const v = parseFloat(inputs[c.id] ?? '');
    return sum + (Number.isFinite(v) ? v : 0);
  }, 0);

  const displayTotal = total % 1 === 0 ? String(total) : total.toFixed(1);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed: Record<string, number> = {};
    for (const c of criteriaList) {
      const v = parseFloat(inputs[c.id] ?? '');
      if (!Number.isFinite(v)) {
        setError(`Enter a score for "${c.label}"`);
        return;
      }
      if (v < 0 || v > c.max) {
        setError(`"${c.label}" must be 0–${c.max}`);
        return;
      }
      parsed[c.id] = v;
    }

    setBusy(true);
    try {
      await submitScore(pid!, code, parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-2 p-4">
      <div className="w-full max-w-sm space-y-4 rounded-xl bg-surface p-6 shadow-lg">
        <div className="text-center">
          <p className="text-xs text-muted">Scoring</p>
          <h1 className="mt-1 text-xl font-semibold text-ink">
            {session.currentPresenterName ?? 'Presenter'}
          </h1>
          <p className="mt-1 text-xs text-faint">You: {name}</p>
        </div>

        {criteriaInvalid && (
          <p className="rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">
            Criteria not configured. Max values must sum to 100 (currently {criteriaSum}).
            Wait for the admin.
          </p>
        )}

        {revealed ? (
          <div className="rounded-lg bg-surface-2 p-4 text-center">
            <p className="text-sm text-muted">Scores revealed</p>
            {myScore && (
              <p className="mt-2 text-3xl font-bold text-ink">{myScore.total}</p>
            )}
            <p className="mt-3 text-xs text-faint">Waiting for next presentation…</p>
          </div>
        ) : submitted && !canEdit ? (
          <div className="rounded-lg bg-success/15 p-4 text-center">
            <p className="text-sm text-success">Score submitted</p>
            <p className="mt-2 text-4xl font-bold text-success">{myScore.total}</p>
            <p className="mt-3 text-xs text-success">
              Waiting for admin to reveal…
            </p>
          </div>
        ) : !criteriaInvalid && (
          <form onSubmit={handleSubmit} className="space-y-3">
            {criteriaList.map((c) => (
              <div key={c.id}>
                <label className="mb-1 block text-sm text-muted">
                  {c.label}{' '}
                  <span className="text-xs text-faint">(max {c.max})</span>
                </label>
                <input
  type="number"
  inputMode="decimal"
  min={0}
  max={c.max}
  value={inputs[c.id] ?? ''}
  onChange={(e) => {
    const raw = e.target.value;
    if (raw === '') {
      setInputs((prev) => ({ ...prev, [c.id]: '' }));
      return;
    }
    const num = parseFloat(raw);
    if (!Number.isFinite(num)) return; // ignore garbage like "-" alone

    let clamped = num;
    if (clamped < 0) clamped = 0;
    if (clamped > c.max) clamped = c.max;

    // Preserve the raw string if no clamping happened, so partial inputs like "1." still work
    const nextValue = clamped === num ? raw : String(clamped);
    setInputs((prev) => ({ ...prev, [c.id]: nextValue }));
  }}
  placeholder={`0–${c.max}`}
  className="w-full rounded-lg border border-line-strong px-3 py-2 text-center font-mono text-lg outline-none focus:border-ink/50"
/>
              </div>
            ))}

            <div className="rounded-lg bg-surface-2 p-3 text-center">
              <p className="text-xs text-muted">Your total</p>
              <p className="font-mono text-2xl font-bold text-ink">
                {displayTotal}{' '}
                <span className="text-base font-normal text-faint">/ 100</span>
              </p>
            </div>

            {error && (
              <p className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-50"
            >
              {busy ? 'Submitting…' : submitted ? 'Update score' : 'Submit score'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}