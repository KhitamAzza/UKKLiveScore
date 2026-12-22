import { useState, type FormEvent } from 'react';
import { useCriteria } from '../../lib/hooks';
import {
  addCriterion,
  removeCriterion,
  updateCriterion,
  criteriaTotal,
  TARGET_TOTAL,
} from '../../lib/Criteria';

export function CriteriaList() {
  const criteria = useCriteria();
  const [label, setLabel] = useState('');
  const [max, setMax] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = Object.entries(criteria)
    .map(([id, c]) => ({ id, ...c }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const sum = criteriaTotal(criteria);
  const valid = list.length > 0 && sum === TARGET_TOTAL;

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await addCriterion(label, parseInt(max, 10));
      setLabel('');
      setMax('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add');
    } finally {
      setBusy(false);
    }
  }

  async function handleMaxChange(id: string, value: string) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return;
    try {
      await updateCriterion(id, { max: n });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    }
  }

  return (
    <div className="space-y-6">
      <div
        className={`rounded-xl border p-5 ${
          valid ? 'border-line bg-surface' : 'border-warn/50 bg-warn/15'
        }`}
      >
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-ink">Criteria</h3>
          <p
            className={`text-sm font-medium ${
              valid ? 'text-success' : 'text-warn'
            }`}
          >
            Total: {sum} / {TARGET_TOTAL}
            {valid ? ' ✓' : ' (must equal 100)'}
          </p>
        </div>
        <p className="mt-1 text-xs text-muted">
          Each examiner grades every criterion. Their sub-scores add up to their
          total (max 100).
        </p>

        {list.length > 0 && (
          <ul className="mt-4 space-y-2">
            {list.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3"
              >
                <span className="flex-1 font-medium text-ink">
                  {c.label}
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={c.max}
                  onChange={(e) => handleMaxChange(c.id, e.target.value)}
                  className="w-20 rounded border border-line-strong bg-surface-3 px-2 py-1 text-center font-mono text-sm text-ink outline-none focus:border-ink/50"
                />
                <span className="text-xs text-faint">max</span>
                <button
                  onClick={() => {
                    if (confirm(`Remove "${c.label}"?`)) removeCriterion(c.id);
                  }}
                  className="rounded border border-danger/40 px-2 py-1 text-xs text-danger transition-colors hover:bg-danger/25"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAdd} className="mt-4 flex gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Criterion name (e.g. Content)"
            className="flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
          />
          <input
            type="number"
            min={1}
            max={100}
            value={max}
            onChange={(e) => setMax(e.target.value)}
            placeholder="Max"
            className="w-20 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-center text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {busy ? 'Adding…' : 'Add'}
          </button>
        </form>

        {error && (
          <p className="mt-3 rounded-lg bg-danger/15 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}