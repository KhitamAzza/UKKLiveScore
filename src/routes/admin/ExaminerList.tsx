import { useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useExaminers } from '../../lib/hooks';
import { addExaminer, removeExaminer, releaseSlot } from '../../lib/examiners';
import { PrintSheet } from './PrintSheet';

export function ExaminerList() {
  const examiners = useExaminers();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPrint, setShowPrint] = useState(false);

  const list = Object.entries(examiners).sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0));

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) { setError('Name is required'); return; }
    setBusy(true);
    try {
      await addExaminer(name);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-line bg-surface p-4"
      >
        <div className="flex items-center justify-between">
  <h3 className="text-sm font-semibold text-ink">Add examiner</h3>
  <button
    type="button"
    onClick={() => setShowPrint(true)}
    disabled={list.length === 0}
    className="rounded-lg border border-line-strong px-3 py-1.5 text-xs text-muted hover:bg-surface-2 disabled:opacity-40"
  >
    Print QR sheet
  </button>
</div>
        <p className="mt-1 text-xs text-muted">
          Setiap orang mendapatkan kode unik 4 digit dari admin untuk masuk sebagai penguji.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dr. Sari"
            className="flex-1 rounded-lg border border-line-strong px-3 py-2 text-sm outline-none focus:border-slate-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-50"
          >
            {busy ? 'Adding…' : 'Add'}
          </button>
        </div>
        {error && (
          <p className="mt-2 rounded-lg bg-danger/15 px-3 py-2 text-xs text-red-700">{error}</p>
        )}
      </form>

      <div className="space-y-2">
        <h2 className="text-base font-semibold text-ink">
          Examiners ({list.length})
        </h2>

        {list.length === 0 && (
          <p className="text-sm text-faint">No examiners yet.</p>
        )}

        <ul className="space-y-3">
          {list.map(([code, e]) => {
            const base = import.meta.env.BASE_URL.replace(/\/$/, '');
            const joinUrl = `${window.location.origin}${base}/judge?code=${code}`;
            const joined = !!e.joinedBy;
            return (
              <li
                key={code}
                className="rounded-xl border border-line bg-surface p-4"
              >
                <div className="flex items-start gap-4">
                  <div className="rounded-lg border border-line bg-surface p-2">
                    <QRCodeSVG value={joinUrl} size={100} />
                  </div>

                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-primary px-2.5 py-1 font-mono text-xl font-bold text-white">
                        {code}
                    </span>
                      <span className="font-medium text-ink">{e.name}</span>
                      {joined ? (
                        <span className="rounded bg-success/15 px-2 py-0.5 text-xs text-success">
                          joined
                        </span>
                      ) : (
                        <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-muted">
                          not joined
                        </span>
                      )}
                    </div>
                    <p className="break-all text-xs text-muted">{joinUrl}</p>

                    <div className="mt-2 flex gap-2">
                      {joined && (
                        <button
                          onClick={() => {
                            if (confirm(`Release ${e.name}'s slot? They'll need to rejoin.`))
                              releaseSlot(code);
                          }}
                          className="rounded border border-amber-200 px-2 py-1 text-xs text-warn hover:bg-warn/15"
                        >
                          Release
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (confirm(`Remove ${e.name}?`)) removeExaminer(code);
                        }}
                        className="rounded border border-danger/40 px-2 py-1 text-xs text-danger hover:bg-danger/15"
                      >
                        Remove
                      </button>
                      {showPrint && <PrintSheet onClose={() => setShowPrint(false)} />}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}