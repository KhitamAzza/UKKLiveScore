import { useEffect, useMemo, useState } from 'react';
import { useRoster, useMeta } from '../../lib/hooks';
import { ensureExaminerAuth } from '../../lib/auth';
import { uploadSlides, MAX_RAW_MB } from '../../lib/slidesUpload';

type Filter = 'all' | 'waiting' | 'uploaded';

export function UploadPortal() {
  const roster = useRoster();
  const meta = useMeta();

  const [authReady, setAuthReady] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedPid, setSelectedPid] = useState<string | null>(null);

  useEffect(() => {
    ensureExaminerAuth()
      .catch(console.error)
      .finally(() => setAuthReady(true));
  }, []);

  const entries = useMemo(
    () =>
      Object.entries(roster).sort(
        ([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0)
      ),
    [roster]
  );

  const uploadedCount = entries.filter(([, r]) => r.hasSlides).length;
  const totalCount = entries.length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(([, r]) => {
      if (filter === 'uploaded' && !r.hasSlides) return false;
      if (filter === 'waiting' && r.hasSlides) return false;
      if (!q) return true;
      return (
        r.name?.toLowerCase().includes(q) ||
        r.class?.toLowerCase().includes(q) ||
        (r.members ?? []).some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [entries, search, filter]);

  const selected = selectedPid ? roster[selectedPid] : null;

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="border-b border-line bg-surface px-4 py-4 sm:px-6">
        <h1 className="text-lg font-semibold text-ink">
          {meta?.eventName ?? 'Live Score'}
        </h1>
        <p className="mt-0.5 text-xs text-muted">
          Upload presentation slides (PDF, max {MAX_RAW_MB} MB)
        </p>
        <div className="mt-3 flex items-center gap-3 text-xs text-muted">
          <span>
            <span className="font-semibold text-ink">{uploadedCount}</span> of{' '}
            {totalCount} uploaded
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{
                width: totalCount ? `${(uploadedCount / totalCount) * 100}%` : '0%',
              }}
            />
          </div>
        </div>
      </header>

      {!authReady ? (
        <div className="p-8 text-center text-sm text-muted">Preparing…</div>
      ) : (
        <main className="mx-auto max-w-3xl space-y-4 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your name, group, or class…"
              className="flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
            />
            <div className="flex gap-1 rounded-lg border border-line bg-surface p-1">
              {(['all', 'waiting', 'uploaded'] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    filter === f
                      ? 'bg-primary text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {entries.length === 0 && (
            <p className="py-12 text-center text-sm text-faint">
              No presenters added yet. Ask the admin to add your name/group first.
            </p>
          )}

          {entries.length > 0 && filtered.length === 0 && (
            <p className="py-12 text-center text-sm text-faint">
              No matching presenter.
            </p>
          )}

          <ul className="space-y-2">
            {filtered.map(([pid, r]) => (
              <li key={pid}>
                <button
                  onClick={() => setSelectedPid(pid)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-ink/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink break-words">
                        {r.name}
                      </span>
                      {r.type && (
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">
                          {r.type}
                        </span>
                      )}
                    </div>
                    {r.members && r.members.length > 0 && (
                      <p className="mt-0.5 text-xs text-faint">
                        {r.members.join(' · ')}
                      </p>
                    )}
                    {r.class && (
                      <p className="mt-0.5 text-xs text-faint">{r.class}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    {r.hasSlides ? (
                      <span className="rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
                        ✓ Uploaded {r.slidesSizeMB ? `${r.slidesSizeMB} MB` : ''}
                      </span>
                    ) : (
                      <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted">
                        Waiting
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </main>
      )}

      {selectedPid && selected && (
        <UploadDialog
          pid={selectedPid}
          entry={selected}
          onClose={() => setSelectedPid(null)}
        />
      )}
    </div>
  );
}

function UploadDialog({
  pid,
  entry,
  onClose,
}: {
  pid: string;
  entry: {
    name: string;
    class: string;
    type?: string;
    members?: string[];
    hasSlides?: boolean;
    slidesSizeMB?: number;
  };
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleUpload() {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await uploadSlides(pid, file);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-line bg-surface p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-faint">
              Uploading for
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-ink">{entry.name}</h2>
            {entry.members && entry.members.length > 0 && (
              <p className="mt-0.5 text-xs text-muted">{entry.members.join(' · ')}</p>
            )}
            {entry.class && (
              <p className="mt-0.5 text-xs text-faint">{entry.class}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        {success ? (
          <div className="rounded-lg bg-success/15 p-4 text-center">
            <p className="font-semibold text-success">Upload complete ✓</p>
            <p className="mt-1 text-xs text-success/80">
              Your slides are ready for the presentation.
            </p>
            <button
              onClick={onClose}
              className="mt-4 rounded-lg bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-primary-hover"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            {entry.hasSlides && (
              <p className="rounded-lg bg-warn/15 px-3 py-2 text-xs text-warn">
                Already uploaded ({entry.slidesSizeMB ?? '?'} MB). Selecting a new file will replace it.
              </p>
            )}

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface-2 p-6 text-center transition-colors hover:border-ink/40">
              <span className="text-sm font-medium text-ink">
                {file ? file.name : 'Tap to choose PDF'}
              </span>
              <span className="mt-1 text-xs text-muted">
                {file
                  ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                  : `PDF only, max ${MAX_RAW_MB} MB`}
              </span>
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError(null);
                  e.target.value = '';
                }}
              />
            </label>

            {error && (
              <p className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                disabled={busy}
                className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                onClick={handleUpload}
                disabled={!file || busy}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-40"
              >
                {busy ? 'Uploading…' : 'Upload slides'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}