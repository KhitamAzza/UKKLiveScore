import { useState } from 'react';
import { usePresenters, useSession } from '../../lib/hooks';
import { removePresenter, updatePresenter } from '../../lib/presenters';
import { uploadSlides, deleteSlides, slidesSizeMB } from '../../lib/slidesUpload';
import { startSlides } from '../../lib/session';
import { PresenterForm } from './PresenterForm';
import type { Presenter } from '../../lib/types';
import { useEffect, useRef } from 'react';
import { useRoster } from '../../lib/hooks';
import { syncAllRoster } from '../../lib/presenters';

export function PresenterList() {
  const presenters = usePresenters();
  const session = useSession();
  const [adding, setAdding] = useState(false);

  const list = Object.entries(presenters).sort(
    ([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0)
  );
  const roster = useRoster();
  const syncingRef = useRef(false);
  
  useEffect(() => {
  if (syncingRef.current) return;
  const rosterPids = new Set(Object.keys(roster));
  const missing = Object.keys(presenters).filter((pid) => !rosterPids.has(pid));
  if (missing.length === 0) return;
  syncingRef.current = true;
  syncAllRoster(presenters)
    .catch(console.error)
    .finally(() => { syncingRef.current = false; });
}, [presenters, roster]);

  async function handleRemove(pid: string, name: string) {
    if (!confirm(`Remove "${name}"? This cannot be undone.`)) return;
    await removePresenter(pid);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink">
          Presenters ({list.length})
        </h2>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover"
          >
            + Add presenter
          </button>
        )}
      </div>

      {adding && <PresenterForm onDone={() => setAdding(false)} />}

      {list.length === 0 && !adding && (
        <p className="text-sm text-faint">No presenters yet.</p>
      )}

      <ul className="space-y-2">
        {list.map(([pid, p]) => (
          <PresenterCard
            key={pid}
            pid={pid}
            presenter={p}
            isCurrent={
              session?.currentPresenterId === pid && session.screen === 'slides'
            }
            onRemove={() => handleRemove(pid, p.name)}
          />
        ))}
      </ul>
    </div>
  );
}

function PresenterCard({
  pid,
  presenter: p,
  isCurrent,
  onRemove,
  
}: {
  pid: string;
  presenter: Presenter;
  isCurrent: boolean;
  onRemove: () => void;
  
}) 

{
  const [uploading, setUploading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasSlides = !!p.slidesData;
  const isDone = !!p.donePresenting;

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      await uploadSlides(pid, file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleRemoveSlides() {
    if (!confirm('Remove the uploaded slides?')) return;
    setError(null);
    try {
      await deleteSlides(pid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove');
    }
  }

  async function handleStart() {
    setError(null);
    setStarting(true);
    try {
      await startSlides(pid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start');
    } finally {
      setStarting(false);
    }
  }

  async function handleToggleDone(checked: boolean) {
    try {
      await updatePresenter(pid, { donePresenting: checked });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    }
  }

  return (
    <li
      className={`rounded-xl border bg-surface p-4 ${
        isCurrent
          ? 'border-success ring-2 ring-emerald-100'
          : 'border-line'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
            {p.title && (
          <p className="mt-1 truncate text-sm text-muted">{p.title}</p>
            )}
            <span>{p.name}</span>
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">
              {p.type}
            </span>
            {isCurrent && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success/150" />
                Now presenting
              </span>
            )}
            {isDone && !isCurrent && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">
                ✓ Presented
              </span>
            )}
          </p>
          {p.members?.length > 0 && (
            <p className="mt-1 truncate text-xs text-muted">
              {p.members.join(' · ')}
            </p>
          )}
          {p.class && (
            <p className="mt-1 text-xs text-muted">{p.class}</p>
          )}
        </div>

        <div className="flex flex-col items-end gap-2">
          <button
            onClick={onRemove}
            className="rounded-lg border border-danger/40 px-2.5 py-1 text-xs text-danger hover:bg-danger/15"
          >
            Remove
          </button>

          <div className="flex items-center gap-2">
            {hasSlides ? (
              <>
                <span className="rounded bg-success/15 px-2 py-0.5 text-xs text-success">
                  Slides {slidesSizeMB(p.slidesData!).toFixed(1)} MB
                </span>
                <button
                  onClick={handleRemoveSlides}
                  className="text-xs text-muted hover:text-danger"
                >
                  Remove slides
                </button>
              </>
            ) : (
              <span className="text-xs text-faint">No slides</span>
            )}

            <label
              className={`cursor-pointer rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted hover:bg-surface-2 ${
                uploading ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              {uploading
                ? 'Uploading…'
                : hasSlides
                ? 'Replace PDF'
                : 'Upload PDF'}
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  handleUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={isDone}
                onChange={(e) => handleToggleDone(e.target.checked)}
              />
              Presented
            </label>

            <button
              onClick={handleStart}
              disabled={!hasSlides || starting}
              className="rounded-lg bg-primary px-2.5 py-1 text-xs text-white hover:bg-primary-hover disabled:opacity-40"
            >
              {starting ? 'Starting…' : 'Start slides'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg bg-danger/15 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}