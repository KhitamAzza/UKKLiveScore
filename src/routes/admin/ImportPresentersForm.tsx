import { useMemo, useState } from 'react';
import {
  parsePresenterFile,
  downloadPresenterTemplate,
  type ImportedPresenter,
} from '../../lib/presenterImport';
import { addPresentersBulk } from '../../lib/presenters';
import type { Presenter } from '../../lib/types';

export function ImportPresentersForm({
  existing,
  onDone,
}: {
  existing: Record<string, Presenter>;
  onDone: () => void;
}) {
  const [items, setItems] = useState<ImportedPresenter[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingNames = useMemo(
    () => new Set(Object.values(existing).map((p) => p.name.trim().toLowerCase())),
    [existing]
  );

  const marked = useMemo(() => {
    if (!items) return null;
    return items.map((it) => ({
      ...it,
      duplicate: existingNames.has(it.name.trim().toLowerCase()),
    }));
  }, [items, existingNames]);

  const toImport = useMemo(() => {
    if (!marked) return [];
    return skipDuplicates ? marked.filter((m) => !m.duplicate) : marked;
  }, [marked, skipDuplicates]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setItems(null);
    setFileName(file.name);
    setParsing(true);
    try {
      const parsed = await parsePresenterFile(file);
      if (parsed.length === 0) throw new Error('No valid presenters found in the file');
      setItems(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read file');
    } finally {
      setParsing(false);
    }
  }

  async function handleImport() {
    if (toImport.length === 0) return;
    setError(null);
    setImporting(true);
    try {
      await addPresentersBulk(
        toImport.map(({ duplicate: _d, ...rest }) => rest)
      );
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  const singleCount = (marked ?? []).filter((m) => m.type === 'single').length;
  const groupCount = (marked ?? []).filter((m) => m.type === 'group').length;
  const duplicateCount = (marked ?? []).filter((m) => m.duplicate).length;

  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">Bulk import from Excel</h3>
          <p className="mt-1 text-xs text-muted">
            Rows with the same <code className="font-mono">name</code> are merged into a group.
            Put members in <code className="font-mono">members</code> (comma-separated) or repeat rows.
          </p>
        </div>
        <button
          onClick={onDone}
          className="shrink-0 rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted hover:text-ink"
        >
          Close
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => downloadPresenterTemplate().catch(console.error)}
          className="rounded-lg border border-line-strong px-3 py-1.5 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink"
        >
          Download Excel template
        </button>

        <label className="cursor-pointer rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-hover">
          {parsing ? 'Reading…' : 'Choose .xlsx / .csv'}
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>

        {fileName && <span className="text-xs text-faint">{fileName}</span>}
      </div>

      {error && (
        <p className="rounded-lg bg-danger/15 px-3 py-2 text-xs text-danger">{error}</p>
      )}

      {marked && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded bg-surface-2 px-2 py-0.5 text-ink">
              {marked.length} presentation{marked.length === 1 ? '' : 's'}
            </span>
            <span className="rounded bg-surface-2 px-2 py-0.5 text-muted">
              {singleCount} single · {groupCount} group
            </span>
            {duplicateCount > 0 && (
              <span className="rounded bg-warn/15 px-2 py-0.5 text-warn">
                {duplicateCount} duplicate name{duplicateCount === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {duplicateCount > 0 && (
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="accent-primary"
              />
              Skip presenters with duplicate names
            </label>
          )}

          <ul className="max-h-64 space-y-2 overflow-auto rounded-lg border border-line bg-surface-2 p-2">
            {marked.map((m, idx) => (
              <li
                key={`${m.name}-${idx}`}
                className="rounded-lg border border-line bg-surface p-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{m.name}</span>
                  <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">
                    {m.type}
                  </span>
                  {m.duplicate && (
                    <span className="rounded bg-warn/15 px-1.5 py-0.5 text-xs text-warn">
                      duplicate
                    </span>
                  )}
                </div>
                {m.members.length > 0 && (
                  <p className="mt-1 text-xs text-muted">{m.members.join(' · ')}</p>
                )}
                {(m.class || m.title) && (
                  <p className="mt-0.5 text-xs text-faint">
                    {[m.class, m.title].filter(Boolean).join(' — ')}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">
              Will import <span className="font-semibold text-ink">{toImport.length}</span>
            </p>
            <div className="flex gap-2">
              <button
                onClick={onDone}
                className="rounded-lg border border-line-strong px-3 py-1.5 text-xs text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                onClick={handleImport}
                disabled={importing || toImport.length === 0}
                className="rounded-lg bg-primary px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-40"
              >
                {importing ? 'Importing…' : `Import ${toImport.length}`}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}