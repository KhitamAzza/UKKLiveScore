import { useEffect, useMemo, useRef, useState } from 'react';
import { usePresenters, useSession, useRoster } from '../../lib/hooks';
import {
  removePresenter,
  updatePresenter,
  syncAllRoster,
  deleteAllPresenters,
} from '../../lib/presenters';
import { startPresentation, toggleSlides } from '../../lib/session';
import { parseProductLinks } from '../../lib/productLinks';
import type { Presenter, ScreenMode } from '../../lib/types';
import { PresenterForm } from './PresenterForm';
import { ImportPresentersForm } from './ImportPresentersForm';

type LinkStatus = 'ready' | 'fix' | 'missing';
type Filter = 'all' | LinkStatus;

const FILTER_LABELS: Record<Filter, string> = {
  all: 'All',
  ready: 'Ready',
  fix: 'Needs fix',
  missing: 'No link',
};

// "fix" = the present screen cannot embed it (short link, folder, homepage)
function linkStatus(p: Presenter): LinkStatus {
  const items = parseProductLinks(p.presentationLink);
  if (items.length === 0) return 'missing';
  return items.some((i) => !i.embeddable) ? 'fix' : 'ready';
}

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function exportCsv(presenters: Record<string, Presenter>) {
  const sorted = Object.values(presenters).sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );
  const links = sorted.map((p) =>
    (p.productLinks ?? '')
      .split(/[\s,]+(?=https?:\/\/|data:image\/)/i)
      .map((s) => s.trim().replace(/,+$/, ''))
      .filter(Boolean)
  );
  const max = Math.max(1, ...links.map((l) => l.length));
  const columns = Array.from({ length: max }, (_, i) => i);
  const rows: (string | number)[][] = [
    ['No', 'Name', 'Type', 'Class', 'Members', 'Title', 'Presented', 'Presentation link',
      ...columns.map((i) => `Product link ${i + 1}`)],
    ...sorted.map((p, i) => [
      i + 1, p.name ?? '', p.type ?? '', p.class ?? '',
      (p.members ?? []).join('; '), p.title ?? '',
      p.donePresenting ? 'Yes' : 'No', p.presentationLink ?? '',
      ...columns.map((j) => links[i][j] ?? ''),
    ]),
  ];
  const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `presenter-links-${new Date().toLocaleDateString('en-CA')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const outlineButton =
  'rounded-lg border border-line-strong px-3 py-1.5 text-sm text-muted transition-colors hover:border-ink/40 hover:text-ink';

export function PresenterList() {
  const presenters = usePresenters();
  const session = useSession();
  const roster = useRoster();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const syncingRef = useRef(false);
  useEffect(() => {
    if (syncingRef.current) return;
    const needsSync = Object.entries(presenters).some(([pid, p]) => {
      const r = roster[pid];
      if (!r) return true;
      return (
        (r.name ?? '') !== (p.name ?? '') ||
        (r.class ?? '') !== (p.class ?? '') ||
        (r.title ?? '') !== (p.title ?? '') ||
        (r.productLinks ?? '') !== (p.productLinks ?? '') ||
        (r.presentationLink ?? '') !== (p.presentationLink ?? '') ||
        (r.members ?? []).join('|') !== (p.members ?? []).join('|')
      );
    });
    if (!needsSync) return;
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

  const counts: Record<Filter, number> = { all: list.length, ready: 0, fix: 0, missing: 0 };
  for (const [, p] of list) counts[linkStatus(p)]++;

  const q = search.trim().toLowerCase();
  const filtered = list.filter(([, p]) => {
    if (filter !== 'all' && linkStatus(p) !== filter) return false;
    if (!q) return true;
    return [p.name, p.class, p.title, ...(p.members ?? [])].some((v) =>
      v?.toLowerCase().includes(q)
    );
  });

  async function handleRemove(pid: string, name: string) {
    if (!confirm(`Remove "${name}"? This cannot be undone.`)) return;
    await removePresenter(pid);
  }

  async function handleDeleteAll() {
    if (
      !confirm(
        `Delete ALL ${list.length} presenter(s)?\n\nThis also deletes their links, scores, and revealed results. This cannot be undone.`
      )
    )
      return;
    if (prompt('Type DELETE to confirm:') !== 'DELETE') return;
    await deleteAllPresenters().catch((err) => {
      alert(err instanceof Error ? err.message : 'Failed to delete');
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">Presenters ({list.length})</h2>
        {!adding && !importing && (
          <div className="flex flex-wrap gap-2">
            {list.length > 0 && (
              <>
                <button
                  onClick={handleDeleteAll}
                  className="rounded-lg border border-danger/40 px-3 py-1.5 text-sm text-danger hover:bg-danger/25"
                >
                  Delete all
                </button>
                <button onClick={() => exportCsv(presenters)} className={outlineButton}>
                  Export CSV
                </button>
              </>
            )}
            <button onClick={() => setImporting(true)} className={outlineButton}>
              Import Excel
            </button>
            <button
              onClick={() => setAdding(true)}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover"
            >
              + Add presenter
            </button>
          </div>
        )}
      </div>

      {list.length > 0 && (
        <>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, class, title, or member…"
            className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
          />
          <div className="flex flex-wrap gap-2">
            {(Object.keys(FILTER_LABELS) as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  filter === f
                    ? 'bg-primary text-white'
                    : f === 'fix' && counts.fix > 0
                    ? 'bg-warn/15 text-warn'
                    : 'bg-surface-2 text-muted'
                }`}
              >
                {FILTER_LABELS[f]} {counts[f]}
              </button>
            ))}
          </div>
        </>
      )}

      {adding && <PresenterForm onDone={() => setAdding(false)} />}
      {importing && (
        <ImportPresentersForm existing={presenters} onDone={() => setImporting(false)} />
      )}

      {filtered.length === 0 && !adding && !importing && (
        <p className="text-sm text-faint">
          {list.length === 0 ? 'No presenters yet.' : 'No presenters match.'}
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

// Collapsible panel: opens the saved link and lets the admin paste the full one
function LinkFixer({ pid, link, status }: { pid: string; link: string; status: LinkStatus }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    const next = value.trim();
    const items = parseProductLinks(next);
    if (items.length !== 1 || !/^https?:\/\/\S+$/i.test(next) || !items[0].embeddable) {
      setMessage('Paste one full link, such as canva.com/design/…, starting with https://');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await updatePresenter(pid, { presentationLink: next });
      setValue('');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className={`mt-3 rounded-lg px-3 py-2 text-xs ${
        status === 'fix' ? 'bg-warn/15' : 'bg-surface-2'
      }`}
    >
      <summary className={`cursor-pointer font-medium ${status === 'fix' ? 'text-warn' : 'text-muted'}`}>
        {status === 'fix'
          ? '⚠ This link cannot show on screen. Fix it'
          : status === 'missing'
          ? 'Add presentation link'
          : 'Edit presentation link'}
      </summary>
      <div className="mt-2 space-y-2">
        {link && (
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 break-all text-muted">{link}</span>
            <a
              href={link.split(/[\s,]+/)[0]}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 rounded-lg border border-line-strong px-2.5 py-1 text-ink"
            >
              Open ↗
            </a>
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="url"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            placeholder="Paste the full link here"
            className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-ink outline-none focus:border-ink/50"
          />
          <button
            onClick={save}
            disabled={busy || !value.trim()}
            className="rounded-lg bg-primary px-3 py-1.5 font-medium text-white disabled:opacity-40"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
        {message && <p className="text-danger">{message}</p>}
      </div>
    </details>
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const status = linkStatus(p);
  const productCount = parseProductLinks(p.productLinks).length;
  const canToggle = isCurrent && (screen === 'standby' || screen === 'slides');

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      className={`rounded-xl border bg-surface p-4 ${
        isCurrent ? 'border-success ring-2 ring-success/20' : 'border-line'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-medium text-ink">
            <span className="break-words">{p.name}</span>
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">{p.type}</span>
            {isCurrent && (
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">
                Now presenting
              </span>
            )}
            {p.donePresenting && !isCurrent && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">✓ Presented</span>
            )}
          </div>
          {p.title && <p className="mt-1 break-words text-sm text-muted">{p.title}</p>}
          {!!p.members?.length && (
            <p className="mt-0.5 break-words text-xs text-faint">{p.members.join(' · ')}</p>
          )}
          {p.class && <p className="mt-1 text-xs text-faint">{p.class}</p>}
        </div>
        <button
          onClick={onRemove}
          className="shrink-0 rounded-lg border border-danger/40 px-2.5 py-1 text-xs text-danger hover:bg-danger/25"
        >
          Remove
        </button>
      </div>

      <LinkFixer pid={pid} link={p.presentationLink ?? ''} status={status} />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <span className="text-xs text-muted">
          {status === 'ready' ? 'Link ready ✓' : status === 'fix' ? 'Link needs fix' : 'No link'}
          {productCount > 0 && ` · Product links ${productCount}`}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-muted">
            <input
              type="checkbox"
              checked={!!p.donePresenting}
              onChange={(e) =>
                run(() => updatePresenter(pid, { donePresenting: e.target.checked }))
              }
              className="accent-primary"
            />
            Presented
          </label>
          <button
            onClick={() => run(() => startPresentation(pid))}
            disabled={busy || screen === 'scoring'}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-40"
          >
            {isCurrent ? 'Restart' : 'Start'}
          </button>
          {canToggle && (
            <button
              onClick={() => run(toggleSlides)}
              disabled={busy}
              className="rounded-lg border border-line-strong px-3 py-1.5 text-xs text-muted disabled:opacity-40"
            >
              {screen === 'slides' ? 'Hide slides' : 'Show slides'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg bg-danger/15 px-3 py-2 text-xs text-danger">{error}</p>
      )}
    </li>
  );
}