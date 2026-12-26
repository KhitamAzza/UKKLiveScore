import { useEffect, useMemo, useState } from 'react';
import { useRoster, useMeta } from '../../lib/hooks';
import { ensureExaminerAuth } from '../../lib/auth';
import { submitPresenterLinks } from '../../lib/presenters';
import { parseProductLinks } from '../../lib/productLinks';
import { DriveUpload } from './DriveUpload';
import type { RosterEntry } from '../../lib/types';

type Filter = 'all' | 'waiting' | 'submitted';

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

  const submittedCount = entries.filter(([, r]) => !!r.presentationLink).length;
  const totalCount = entries.length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(([, r]) => {
      if (filter === 'submitted' && !r.presentationLink) return false;
      if (filter === 'waiting' && r.presentationLink) return false;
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
          Submit link presentasi dan hasil akhir produk untuk setiap siswa.
        </p>
        <div className="mt-3 flex items-center gap-3 text-xs text-muted">
          <span>
            <span className="font-semibold text-ink">{submittedCount}</span> of{' '}
            {totalCount} sudah mengumpulkan
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{
                width: totalCount
                  ? `${(submittedCount / totalCount) * 100}%`
                  : '0%',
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
              placeholder="Cari nama, anggota kelompok, atau kelas…"
              className="flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
            />
            <div className="flex gap-1 rounded-lg border border-line bg-surface p-1">
              {(['all', 'waiting', 'submitted'] as Filter[]).map((f) => (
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
              No presenters added yet. Ask the admin to add your name/group
              first.
            </p>
          )}

          {entries.length > 0 && filtered.length === 0 && (
            <p className="py-12 text-center text-sm text-faint">
              Tidak ada presenter yang cocok.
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
                      <span className="break-words font-medium text-ink">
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
                    {r.presentationLink ? (
                      <span className="rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
                        ✓ Link submitted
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

function isProbablyUrl(line: string): boolean {
  const t = line.trim();
  return /^https?:\/\//i.test(t) || t.startsWith('data:image/');
}

function UploadDialog({
  pid,
  entry,
  onClose,
}: {
  pid: string;
  entry: RosterEntry;
  onClose: () => void;
}) {
  const [presentationLink, setPresentationLink] = useState(
    entry.presentationLink ?? ''
  );
  // One input per final product link
  const [productFields, setProductFields] = useState<string[]>(() => {
    const saved = (entry.productLinks ?? '')
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return saved.length ? saved : [''];
  });
  const productLinks = productFields
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(entry.title ?? '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const presentationItems = useMemo(
    () => parseProductLinks(presentationLink),
    [presentationLink]
  );
  const productItems = useMemo(
    () => parseProductLinks(productLinks),
    [productLinks]
  );

  async function handleSave() {
    setError(null);
    const link = presentationLink.trim();
    if (!link) {
      setError('Presentation link is required.');
      return;
    }
    if (!isProbablyUrl(link)) {
      setError('The presentation link must start with http:// or https://');
      return;
    }
    if (/[\s,]+https?:\/\//i.test(link)) {
      setError('Only one presentation link is allowed. Remove the extra links.');
      return;
    }

    const prodLines = productLinks
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (prodLines.some((l) => !isProbablyUrl(l))) {
      setError('Every final product link must start with http:// or https://');
      return;
    }

    setBusy(true);
    try {
      await submitPresenterLinks(pid, link, productLinks, title);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-faint">
              Pengumpulan untuk {entry.type ?? 'presenter'}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-ink">
              {entry.name}
            </h2>
            {entry.members && entry.members.length > 0 && (
              <p className="mt-0.5 text-xs text-muted">
                {entry.members.join(' · ')}
              </p>
            )}
            {entry.class && (
              <p className="mt-0.5 text-xs text-faint">{entry.class}</p>
            )}
          </div>
          <button
            onClick={onClose}
            disabled={uploading}
            className="rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted hover:text-ink"
          >
            Tutup
          </button>
        </div>

        {success ? (
          <div className="rounded-lg bg-success/15 p-4 text-center">
            <p className="font-semibold text-success">Links saved ✓</p>
            <p className="mt-1 text-xs text-success/80">
              Your presentation and product links are ready.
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
            <div>
              <label className="mb-1 block text-sm text-muted">Judul Presentasi</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="Sistem Informasi Perpustakaan"
                className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-muted">
                Link Presentasi <span className="text-danger">*</span>
              </label>
              <input
                type="url"
                value={presentationLink}
                onChange={(e) => setPresentationLink(e.target.value)}
                placeholder="One link: Canva, Google Slides, Drive, or YouTube"
                className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
              />
              {presentationLink.trim() && (
                <p className="mt-1 text-xs text-muted">
                  Terdeteksi:{' '}
                  {presentationItems.length === 0
                    ? 'none'
                    : presentationItems.map((i) => i.kind).join(', ')}
                </p>
              )}
            </div>

            <div>
              <p className="text-sm text-muted">Hasil Akhir produk</p>
              <p className="mb-2 text-xs text-faint">
                Khusus untuk file gambar berupa JPEG, PNG, atau WEBP. jika video harap upload di youtube dan berikan linknya dibawah.
              </p>

              <DriveUpload
                owner={entry.name}
                onBusy={setUploading}
                onUploaded={(url) =>
                  setProductFields((prev) => [...prev.filter((v) => v.trim()), url])
                }
              />

              <div className="space-y-2">
                {productFields.map((value, index) => (
                  <div key={index} className="flex gap-2">
                    <input
                      type="url"
                      value={value}
                      onChange={(e) =>
                        setProductFields((prev) =>
                          prev.map((v, i) => (i === index ? e.target.value : v))
                        )
                      }
                      aria-label={`Final product link ${index + 1}`}
                      placeholder={`Link ${index + 1}`}
                      className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
                    />
                    {productFields.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setProductFields((prev) =>
                            prev.filter((_, i) => i !== index)
                          )
                        }
                        aria-label={`Remove link ${index + 1}`}
                        className="rounded-lg border border-line-strong px-3 text-muted hover:text-danger"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setProductFields((prev) => [...prev, ''])}
                className="mt-2 w-full rounded-lg border border-dashed border-line-strong py-2 text-sm text-muted hover:border-ink/40 hover:text-ink"
              >
                + Tambah link produk (jika ada lebih dari satu)
              </button>

              {productLinks.trim() && (
                <p className="mt-1 text-xs text-muted">
                  Terdeteksi:{' '}
                  {productItems.length === 0
                    ? 'none'
                    : productItems.map((i) => i.kind).join(', ')}
                </p>
              )}
            </div>

            <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
              Gunakan Canva, Google Slides, Google Drive, YouTube, atau URL gambar/video langsung. Beberapa situs web memblokir upload — jika itu terjadi,
              gunakan salah satu host yang didukung di atas.
            </p>

            {error && (
              <p className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                disabled={busy || uploading}
                className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={busy || uploading}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-40"
              >
                {busy ? 'Saving…' : 'Simpan link'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}