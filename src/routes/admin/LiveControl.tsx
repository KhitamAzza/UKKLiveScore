import { useEffect, useRef, useState } from 'react';
import { ref, update } from 'firebase/database';
import { db } from '../../lib/firebase';
import {
  useSession,
  usePresenters,
  useExaminers,
  useMeta,
  useSlides,
} from '../../lib/hooks';
import {
  startScoring,
  revealScores,
  advanceToIdle,
  setAllowScoreEdits,
  startNextPresentation,
  toggleSlides,
} from '../../lib/session';
import { averageFor, purgeAllScores, getPurgePreview } from '../../lib/scoring';
import { updatePresenter, cleanupLegacySlides } from '../../lib/presenters';
import { AdminScoresPanel } from './AdminScoresPanel';
import { bumpPage, setSlidePage } from '../../lib/slides';
import { TimerSettings } from './TimerSettings';
import { UpNext } from './UpNext';
import { MinScoreSettings } from './MinScoreSettings';
import { SoundSettings } from './SoundSettings';

export function LiveControl() {
  const session = useSession();
  const presenters = usePresenters();
  const examiners = useExaminers();
  const slides = useSlides();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(label: string, fn: () => Promise<unknown>) {
    setError(null);
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(null);
    }
  }

  async function handlePurge() {
    setError(null);
    const preview = await getPurgePreview();
    if (preview.scoreCount === 0 && preview.resultCount === 0) {
      setError('Nothing to purge — no scores or results exist.');
      return;
    }
    if (
      !confirm(
        `Delete ${preview.scoreCount} score(s) and ${preview.resultCount} revealed result(s)?\n\nThis cannot be undone.`
      )
    )
      return;
    const typed = prompt('Type PURGE to confirm:');
    if (typed !== 'PURGE') {
      setError('Purge cancelled — confirmation text did not match.');
      return;
    }
    await run('purge', purgeAllScores);
  }

  async function handleCleanupPdfs() {
    if (
      !confirm(
        'Delete old PDF data (slideFiles and legacy slidesData)? This frees Realtime Database quota. Presenters, links, and scores stay.'
      )
    )
      return;
    await run('cleanup', cleanupLegacySlides);
  }

  const screen = session?.screen ?? 'idle';
  const pid = session?.currentPresenterId ?? null;
  const presenter = pid ? presenters[pid] : undefined;
  const stats = averageFor(presenter, examiners);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-line bg-surface p-5">
        <h3 className="text-sm font-semibold text-ink">Event title</h3>
        <p className="mt-1 text-xs text-muted">
          Shown above the presenter info on the scoring screen.
        </p>
        <div className="mt-3">
          <EventTitleEditor />
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface p-5">
        <h3 className="text-sm font-semibold text-ink">Current state</h3>
        <div className="mt-3 space-y-1.5 text-sm text-ink/85">
          <p>
            Screen: <span className="font-mono font-semibold">{screen}</span>
          </p>
          {session?.currentPresenterName && (
            <p>
              Presenter:{' '}
              <span className="font-semibold">{session.currentPresenterName}</span>
            </p>
          )}
          {session?.scoringPhase && (
            <p>
              Phase:{' '}
              <span className="font-mono font-semibold">
                {session.scoringPhase}
              </span>
            </p>
          )}
          {screen === 'scoring' && (
            <p>
              Submitted:{' '}
              <span className="font-mono font-semibold">
                {stats.submitted} / {stats.total}
              </span>
            </p>
          )}
        </div>
      </div>

      {pid && presenter && (
        <>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink">Presentation title</h3>
            <p className="mt-1 text-xs text-muted">
              Shown under the presenter name on the scoring screen.
            </p>
            <div className="mt-3">
              <TitleEditor pid={pid} title={presenter.title} />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink">Presentation link</h3>
            <p className="mt-1 text-xs text-muted">
              Canva / Google Slides / Drive / YouTube / image URLs. One per line
              for multi-image slides.
            </p>
            <div className="mt-3">
              <PresentationLinkEditor
                pid={pid}
                link={presenter.presentationLink}
              />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink">Final product links</h3>
            <p className="mt-1 text-xs text-muted">
              Shown as “View final product” on the judge screen. Supports YouTube,
              direct images/videos, Google Drive, and Canva links.
            </p>
            <div className="mt-3">
              <ProductLinksEditor pid={pid} links={presenter.productLinks} />
            </div>
          </div>
        </>
      )}

      <UpNext />

      <TimerSettings />
      <SoundSettings />
      <MinScoreSettings />

      <div className="space-y-3 rounded-xl border border-line bg-surface p-5">
        <h3 className="text-sm font-semibold text-ink">Controls</h3>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => run('startNext', () => startNextPresentation())}
            disabled={screen !== 'idle' || busy !== null}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-40"
          >
            {busy === 'startNext' ? 'Starting…' : 'Start next'}
          </button>

          <button
            onClick={() => run('toggle', toggleSlides)}
            disabled={
              (screen !== 'standby' && screen !== 'slides') || busy !== null
            }
            className="rounded-lg border border-line-strong px-4 py-2 text-sm text-ink transition-colors hover:border-ink/40 disabled:opacity-40"
          >
            {busy === 'toggle'
              ? 'Toggling…'
              : screen === 'slides'
              ? 'Hide slides'
              : 'Show slides'}
          </button>
        </div>

        {screen === 'idle' && (
          <p className="text-sm text-faint">
            Pick a presenter on the{' '}
            <strong className="text-ink">Presenters</strong> tab, or press Start
            next.
          </p>
        )}

        {(screen === 'standby' || screen === 'slides') && (
          <>
            {screen === 'slides' &&
              slides &&
              (slides.total > 1 || slides.page > 1) && (
                <div className="space-y-2 rounded-lg border border-line bg-surface-2 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted">Slide control</span>
                    <span className="font-mono font-semibold text-ink">
                      {slides.page} / {slides.total || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => bumpPage(-1).catch(console.error)}
                      disabled={slides.page <= 1}
                      className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink transition-colors hover:bg-ink/5 disabled:opacity-40"
                    >
                      ← Previous
                    </button>
                    <button
                      onClick={() => bumpPage(1).catch(console.error)}
                      disabled={
                        slides.total > 0 && slides.page >= slides.total
                      }
                      className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink transition-colors hover:bg-ink/5 disabled:opacity-40"
                    >
                      Next →
                    </button>
                  </div>

                  <SlideJump total={slides.total} />
                </div>
              )}

            <button
              onClick={() => run('scoring', startScoring)}
              disabled={busy !== null}
              className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
            >
              {busy === 'scoring' ? 'Starting…' : 'Start scoring'}
            </button>

            <button
              onClick={() => run('idle', advanceToIdle)}
              disabled={busy !== null}
              className="w-full rounded-lg border border-line-strong px-4 py-2 text-sm text-muted transition-colors hover:border-ink/40 hover:text-ink disabled:opacity-50"
            >
              Cancel presentation
            </button>
          </>
        )}

        {screen === 'scoring' && session?.scoringPhase === 'presenting' && (
          <>
            <button
              onClick={() => run('reveal', revealScores)}
              disabled={
                stats.total === 0 ||
                stats.submitted !== stats.total ||
                busy === 'reveal'
              }
              className="w-full rounded-lg bg-success px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-success-hover disabled:opacity-40"
            >
              {busy === 'reveal' ? 'Revealing…' : 'Reveal scores'}
            </button>

            {stats.submitted < stats.total && (
              <p className="text-center text-xs text-muted">
                Waiting for {stats.total - stats.submitted} examiner(s)
              </p>
            )}

            <label className="flex items-center gap-2 text-sm text-ink/85">
              <input
                type="checkbox"
                checked={!!session?.allowScoreEdits}
                onChange={(e) => setAllowScoreEdits(e.target.checked)}
                className="accent-primary"
              />
              Allow examiners to edit their score
            </label>
          </>
        )}

        {screen === 'scoring' && session?.scoringPhase === 'revealed' && (
          <button
            onClick={() => run('idle', advanceToIdle)}
            disabled={busy === 'idle'}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {busy === 'idle' ? 'Advancing…' : 'Next presenter'}
          </button>
        )}
      </div>

      {screen === 'scoring' && <AdminScoresPanel />}

      <div className="space-y-3 rounded-xl border border-danger/40 bg-danger/15 p-5">
        <h3 className="text-sm font-semibold text-danger">Danger zone</h3>
        <p className="text-xs text-danger/85">
          Purge removes all scores and revealed results. Cleanup removes old PDF
          storage. Presenters, links, examiners, and criteria stay.
        </p>
        <div className="space-y-2">
          <button
            onClick={handleCleanupPdfs}
            disabled={busy === 'cleanup'}
            className="w-full rounded-lg border border-danger bg-surface px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger/25 disabled:opacity-50"
          >
            {busy === 'cleanup' ? 'Cleaning…' : 'Clean up old PDFs'}
          </button>
          <button
            onClick={handlePurge}
            disabled={busy === 'purge'}
            className="w-full rounded-lg border border-danger bg-surface px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger/25 disabled:opacity-50"
          >
            {busy === 'purge' ? 'Purging…' : 'Purge all scores'}
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function TitleEditor({ pid, title }: { pid: string; title?: string }) {
  const [value, setValue] = useState(title ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement === inputRef.current) return;
    setValue(title ?? '');
  }, [pid, title]);

  async function save() {
    const trimmed = value.trim();
    if (trimmed === (title ?? '').trim()) return;
    await updatePresenter(pid, { title: trimmed }).catch(console.error);
  }

  return (
    <input
      ref={inputRef}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      placeholder="Sistem Informasi Perpustakaan…"
      className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
    />
  );
}

function PresentationLinkEditor({
  pid,
  link,
}: {
  pid: string;
  link?: string;
}) {
  const [value, setValue] = useState(link ?? '');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (document.activeElement === inputRef.current) return;
    setValue(link ?? '');
  }, [pid, link]);

  async function save() {
    const trimmed = value.trim();
    if (trimmed === (link ?? '').trim()) return;
    await updatePresenter(pid, { presentationLink: trimmed }).catch(
      console.error
    );
  }

  return (
    <textarea
      ref={inputRef}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      rows={2}
      placeholder={
        'https://www.canva.com/design/.../view\nor Google Slides / Drive / YouTube / image URLs'
      }
      className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-xs text-ink outline-none placeholder:text-faint focus:border-ink/50"
    />
  );
}

function ProductLinksEditor({
  pid,
  links,
}: {
  pid: string;
  links?: string;
}) {
  const [value, setValue] = useState(links ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (document.activeElement === ref.current) return;
    setValue(links ?? '');
  }, [pid, links]);

  async function save() {
    const trimmed = value.trim();
    if (trimmed === (links ?? '').trim()) return;
    await updatePresenter(pid, { productLinks: trimmed }).catch(console.error);
  }

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      rows={3}
      placeholder={
        'One URL per line or comma separated:\nhttps://youtu.be/xxxx\nhttps://drive.google.com/file/d/xxxx/view\nhttps://example.com/img1.jpg'
      }
      className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-xs text-ink outline-none placeholder:text-faint focus:border-ink/50"
    />
  );
}

function EventTitleEditor() {
  const meta = useMeta();
  const [value, setValue] = useState(meta?.eventName ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement === inputRef.current) return;
    setValue(meta?.eventName ?? '');
  }, [meta?.eventName]);

  async function save() {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (trimmed === (meta?.eventName ?? '').trim()) return;
    await update(ref(db, 'meta'), { eventName: trimmed }).catch(console.error);
  }

  return (
    <input
      ref={inputRef}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      placeholder="Presentasi Akhir Semester"
      className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
    />
  );
}

function SlideJump({ total }: { total: number }) {
  const [value, setValue] = useState('');
  const max = total || 1;

  async function go() {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return;
    const clamped = Math.max(1, Math.min(max, n));
    await setSlidePage(clamped).catch(console.error);
    setValue('');
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') go();
        }}
        placeholder="Jump to slide…"
        className="flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
      />
      <button
        onClick={go}
        disabled={!value}
        className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-40"
      >
        Go
      </button>
    </div>
  );
}