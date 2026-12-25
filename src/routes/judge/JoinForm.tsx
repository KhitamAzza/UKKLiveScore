import { useEffect, useState, type FormEvent } from 'react';
import { joinWithCode } from '../../lib/examiners';

export function JoinForm({
  potentialName,
  potentialCode,
}: {
  potentialName?: string;
  potentialCode?: string | null;
}) {
  const [code, setCode] = useState(potentialCode ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoJoining, setAutoJoining] = useState(false);

  useEffect(() => {
    if (!potentialCode) return;
    setAutoJoining(true);
    joinWithCode(potentialCode)
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Join failed');
        setAutoJoining(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function attemptJoin(c: string) {
    setError(null);
    setBusy(true);
    try {
      await joinWithCode(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Join failed');
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{1,4}$/.test(code)) {
      setError('Enter 1–4 digits');
      return;
    }
    attemptJoin(code);
  }

  if (autoJoining) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-2 p-4">
        <div className="w-full max-w-sm rounded-xl bg-surface p-6 text-center shadow-lg">
          <p className="text-sm text-muted">Joining as</p>
          {potentialName && (
            <p className="mt-1 text-2xl font-semibold text-ink">
              {potentialName}
            </p>
          )}
          <p className="mt-2 text-xs text-faint">Code: {code}</p>
          <p className="mt-4 text-xs text-faint">Connecting…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-2 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-xl bg-surface p-6 shadow-lg"
      >
        <div>
          <h1 className="text-xl font-semibold text-ink">Masuk sebagai penguji</h1>
          <p className="mt-1 text-sm text-muted">
            Masukkan kode 4 digit dari admin.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm text-muted">Kode anda</label>
          <input
            value={code}
            onChange={(e) =>
              setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
            }
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            placeholder="0042"
            autoFocus
            autoComplete="off"
            className="w-full rounded-lg border border-line-strong px-3 py-3 text-center font-mono text-2xl tracking-widest outline-none focus:border-ink/50"
          />
        </div>

        {error && (
          <p className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-50"
        >
          {busy ? 'Joining…' : 'Join'}
        </button>
      </form>
    </div>
  );
}