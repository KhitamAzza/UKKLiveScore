import { useEffect, useMemo, useRef, useState } from 'react';
import {
  usePresenters,
  useSession,
  useRoster,
} from '../../lib/hooks';
import {
  removePresenter,
  updatePresenter,
  syncAllRoster,
  deleteAllPresenters,
} from '../../lib/presenters';
import {
  uploadSlides,
  deleteSlides,
  getPresenterSlidesMB,
} from '../../lib/slidesUpload';
import { startPresentation, toggleSlides } from '../../lib/session';
import type { Presenter, ScreenMode } from '../../lib/types';
import { PresenterForm } from './PresenterForm';
import { ImportPresentersForm } from './ImportPresentersForm';

// Splits only where a new link starts, so commas inside a URL are kept
function splitLinks(text?: string): string[] {
  return (text ?? '')
    .split(/[\s,]+(?=https?:\/\/|data:image\/)/i)
    .map((s) => s.trim().replace(/,+$/, ''))
    .filter(Boolean);
}

function csvCell(value: string | number): string {
  let text = String(value);
  // Stops spreadsheet apps from running a value as a formula
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function exportCsv(presenters: Record<string, Presenter>) {
  const sorted = Object.values(presenters).sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );
  const links = sorted.map((p) => splitLinks(p.productLinks));
  const maxLinks = Math.max(1, ...links.map((l) => l.length));

  const rows: (string | number)[][] = [
    [
      'No', 'Name', 'Type', 'Class', 'Members', 'Title', 'Presented',
      'Presentation link',
      ...Array.from({ length: maxLinks }, (_, i) => `Product link ${i + 1}`),
    ],
    ...sorted.map((p, i) => [
      i + 1,
      p.name ?? '',
      p.type ?? '',
      p.class ?? '',
      (p.members ?? []).join('; '),
      p.title ?? '',
      p.donePresenting ? 'Yes' : 'No',
      p.presentationLink ?? '',
      ...Array.from({ length: maxLinks }, (_, j) => links[i][j] ?? ''),
    ]),
  ];

  // The BOM makes Excel read the file as UTF-8
  const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `presenter-links-${new Date().toLocaleDateString('en-CA')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PresenterList() {
  const presenters = usePresenters();
  const session = useSession();
  const roster = useRoster();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [search, setSearch] = useState('');

  // Sync missing roster entries (runs once per mount if needed)
  const syncingRef = useRef(false);
  useEffect(() => {
    if (syncingRef.current) return;
    const rosterPids = new Set(Object.keys(roster));
    const missing = Object.keys(presenters).filter((pid) => !rosterPids.has(pid));
    if (missing.length === 0) return;
    syncingRef.current = true;
    syncAllRoster(presenters)
      .catch(console.error)
      .finally(() => {
        syncingRef.current = false;
      });
  }, [presenters, roster]);

  const list = useMemo(() => {
    const entries = Object.entries(presenters);

    entries.sort(([pa, a], [pb, b]) => {
      const aCurrent = pa === session?.currentPresenterId;
      const bCurrent = pb === session?.currentPresenterId;
      if (aCurrent !== bCurrent) return aCurrent ? -1 : 1;

      const aDone = !!a.donePresenting;
      const bDone = !!b.donePresenting;
      if (aDone !== bDone) return aDone ? 1 : -1;

      return (a.order ?? 0) - (b.order ?? 0);
    });

    return entries;
  }, [presenters, session?.currentPresenterId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(([, p]) => {
      return (
        p.name?.toLowerCase().includes(q) ||
        p.class?.toLowerCase().includes(q) ||
        p.title?.toLowerCase().includes(q) ||
        (p.members ?? []).some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [list, search]);

  async function handleRemove(pid: string, name: string) {
    if (!confirm(`Remove "${name}"? This cannot be undone.`)) return;
    await removePresenter(pid);
  }

  async function handleDeleteAll() {
    if (list.length === 0) return;

    if (
      !confirm(
        `Delete ALL ${list.length} presenter(s)?\n\nThis also deletes their slides, scores, and revealed results. This cannot be undone.`
      )
    )
      return;

    const typed = prompt('Type DELETE to confirm:');
    if (typed !== 'DELETE') return;

    await deleteAllPresenters().catch((err) => {
      alert(err instanceof Error ? err.message : 'Failed to delete');
    });
  }

  return (
    <div className="space-y-4">
      {/* Top bar: heading + actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">
          Presenters ({list.length})
        </h2>
        {!adding && !importing && (
          <div className="flex flex-wrap gap-2">
            {list.length > 0 && (
              <button
                onClick={handleDeleteAll}
                className="rounded-lg border border-danger/40 px-3 py-1.5 text-sm text-danger transition-colors hover:bg-danger/25"
              >
                Delete all
              </button>
            )}
            {list.length > 0 && (
              <button
                onClick={() => exportCsv(presenters)}
                className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-muted transition-colors hover:border-ink/40 hover:text-ink"
              >
                Export CSV
              </button>
            )}
            <button
              onClick={() => setImporting(true)}
              className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-muted transition-colors hover:border-ink/40 hover:text-ink"
            >
              Import Excel
            </button>
            <button
              onClick={() => setAdding(true)}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
            >
              + Add presenter
            </button>
          </div>
        )}
      </div>

      {/* Search bar */}
      {list.length > 0 && (
        <div className="relative">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, class, title, or member…"
            className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-0.5 text-xs text-muted hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {adding && <PresenterForm onDone={() => setAdding(false)} />}
      {importing && (
        <ImportPresentersForm
          existing={presenters}
          onDone={() => setImporting(false)}
        />
      )}

      {list.length === 0 && !adding && !importing && (
        <p className="text-sm text-faint">No presenters yet.</p>
      )}

      {list.length > 0 && filtered.length === 0 && (
        <p className="text-sm text-faint">
          No presenters match “{search}”.
        </p>
      )}

      <ul className="space-y-2">
        {filtered.map(([pid, p]) => (
          <PresenterCard
            key={pid}
            pid={pid}
            presenter={p}
            isCurrent={session?.currentPresenterId === pid}
            screen={session?.screen ?? 'idle'}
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
  screen,
  onRemove,
}: {
  pid: string;
  presenter: Presenter;
  isCurrent: boolean;
  screen: ScreenMode;
  onRemove: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasSlides = !!p.hasSlides || !!p.slidesData;
  const sizeMB = getPresenterSlidesMB(p);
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
      await startPresentation(pid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start');
    } finally {
      setStarting(false);
    }
  }

  async function handleToggleSlides() {
    setError(null);
    setToggling(true);
    try {
      await toggleSlides();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle slides');
    } finally {
      setToggling(false);
    }
  }

  async function handleToggleDone(checked: boolean) {
    try {
      await updatePresenter(pid, { donePresenting: checked });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    }
  }

  const canToggleSlides = isCurrent && (screen === 'standby' || screen === 'slides');

  return (
    <li
      className={`rounded-xl border bg-surface p-4 ${
        isCurrent
          ? 'border-success ring-2 ring-success/20'
          : 'border-line'
      }`}
    >
      {/* Header: name + badges / remove */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-medium text-ink">
            <span className="break-words">{p.name}</span>
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">
              {p.type}
            </span>
            {isCurrent && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                Now presenting
              </span>
            )}
            {isDone && !isCurrent && (
              <span className="inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">
                ✓ Presented
              </span>
            )}
          </div>

          {p.title && (
            <p className="mt-1 text-sm text-muted break-words">{p.title}</p>
          )}
          {p.members && p.members.length > 0 && (
            <p className="mt-0.5 text-xs text-faint break-words">
              {p.members.join(' · ')}
            </p>
          )}
          {p.class && (
            <p className="mt-1 text-xs text-faint">{p.class}</p>
          )}
        </div>

        <button
          onClick={onRemove}
          className="shrink-0 rounded-lg border border-danger/40 px-2.5 py-1 text-xs text-danger transition-colors hover:bg-danger/25"
        >
          Remove
        </button>
      </div>

      {/* Actions footer — stacks vertically on mobile */}
      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Slide file controls */}
        <div className="flex flex-wrap items-center gap-2">
          {hasSlides ? (
            <>
              <span className="rounded bg-success/15 px-2 py-0.5 text-xs text-success">
                Slides {sizeMB.toFixed(1)} MB
              </span>

              <label
                className={`cursor-pointer rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink ${
                  uploading ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                {uploading ? 'Uploading…' : 'Replace PDF'}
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

              <button
                onClick={handleRemoveSlides}
                className="text-xs text-faint transition-colors hover:text-danger"
              >
                Remove slides
              </button>
            </>
          ) : (
            <>
              <span className="text-xs text-faint">No slides</span>
              <label
                className={`cursor-pointer rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink ${
                  uploading ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                {uploading ? 'Uploading…' : 'Upload PDF'}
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
            </>
          )}
        </div>

        {/* Present controls */}
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <label className="flex items-center gap-1.5 text-xs text-muted">
            <input
              type="checkbox"
              checked={isDone}
              onChange={(e) => handleToggleDone(e.target.checked)}
              className="accent-primary"
            />
            Presented
          </label>

          <button
            onClick={handleStart}
            disabled={starting || screen === 'scoring'}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-40"
          >
            {starting ? 'Starting…' : isCurrent ? 'Restart' : 'Start'}
          </button>

          {canToggleSlides && (
            <button
              onClick={handleToggleSlides}
              disabled={toggling}
              className="rounded-lg border border-line-strong px-3 py-1.5 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink disabled:opacity-40"
            >
              {toggling
                ? 'Toggling…'
                : screen === 'slides'
                ? 'Hide slides'
                : 'Show slides'}
            </button>
          )}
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