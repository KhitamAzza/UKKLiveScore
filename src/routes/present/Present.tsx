import { Component, useEffect, useMemo, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import {
  useMeta,
  usePresenters,
  useSession,
  useSlides,
} from '../../lib/hooks';
import { bumpPage, setSlidePage, setSlideTotal } from '../../lib/slides';
import { parseProductLinks } from '../../lib/productLinks';
import type { ProductItem } from '../../lib/productLinks';
import { ScoringView } from './ScoringView';
import { PresentTimer } from './PresentTimer';
import { QRCodeSVG } from 'qrcode.react';
import { ProductModal } from '../../components/ProductModal';
import { NextUp } from './NextUp';

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Present] crashed', error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <Message>Terjadi kesalahan: {this.state.error.message}</Message>;
    }
    return this.props.children;
  }
}

export function Present() {
  const session = useSession();

  if (session?.screen === 'scoring') return <ScoringView />;
  if (session?.screen !== 'slides' && session?.screen !== 'standby') {
    return <IdleScreen />;
  }

  return (
    <>
      {session.screen === 'slides' ? (
        <ErrorBoundary key={session.currentPresenterId}>
          <PresentationViewer />
        </ErrorBoundary>
      ) : (
        <StandbyScreen />
      )}
      <PresentTimer />
      {/* key: closes the popup when the next student starts */}
      <ProductButton key={session.currentPresenterId} />
    </>
  );
}

// Final product (video / photos), opened on top of the present screen
function ProductButton() {
  const session = useSession();
  const presenters = usePresenters();
  const [open, setOpen] = useState(false);

  const pid = session?.currentPresenterId ?? null;
  const items = parseProductLinks(pid ? presenters[pid]?.productLinks : undefined);
  if (items.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white shadow-lg hover:bg-primary-hover"
      >
        ▶ Hasil Akhir Karya
      </button>
      {open && <ProductModal items={items} onClose={() => setOpen(false)} />}
    </>
  );
}

function IdleScreen() {
  const meta = useMeta();
  // e.g. http://your-host/UKKLiveScore/judge
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const judgeUrl = `${window.location.origin}${base}/judge`;

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-page p-6 text-center text-ink">
      {meta?.eventName && (
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-muted">
          {meta.eventName}
        </p>
      )}
      <p className="mt-4 text-4xl font-bold tracking-tight">Standby</p>
      <NextUp />

      <div className="mt-6 rounded-2xl bg-white p-5">
        <QRCodeSVG value={judgeUrl} size={512} className="h-[45vh] w-[45vh]" />
      </div>

      <p className="mt-4 text-lg font-medium">Penguji : scan untuk bergabung</p>
      <p className="mt-1 break-all text-sm text-muted">{judgeUrl}</p>
    </div>
  );
}
function StandbyScreen() {
  const session = useSession();
  const meta = useMeta();
  const presenters = usePresenters();
  const pid = session?.currentPresenterId ?? null;
  const presenter = pid ? presenters[pid] : undefined;

  const name = presenter?.name ?? session?.currentPresenterName ?? '';
  const title = presenter?.title;
  const members = presenter?.members ?? [];

  return (
    <div className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden bg-page text-ink">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 40%, rgba(29,78,216,0.10), transparent 60%)',
        }}
      />
      <div className="relative z-10 px-6 text-center">
        {meta?.eventName && (
          <p className="mb-6 text-sm font-medium uppercase tracking-[0.3em] text-muted">
            {meta.eventName}
          </p>
        )}
        <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-success/15 px-3 py-1 text-xs font-medium text-success">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
          Presentasi dari
          </div>
        <h1 className="break-words text-6xl font-bold tracking-tight">{name}</h1>
        {title && <p className="mt-3 break-words text-2xl text-muted">{title}</p>}
        {members.length > 0 && (
          <p className="mt-2 break-words text-lg text-faint">{members.join(' · ')}</p>
        )}
      </div>
    </div>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-page text-xl text-muted">
      {children}
    </div>
  );
}

function PresentationViewer() {
  const slides = useSlides();
  const presenters = usePresenters();
  const [overlayVisible, setOverlayVisible] = useState(true);

  const pid = slides?.presenterId ?? null;
  const presenter = pid ? presenters[pid] : undefined;

  const items = useMemo(
    () => parseProductLinks(presenter?.presentationLink),
    [presenter?.presentationLink]
  );
  const total = items.length;
  const page = Math.max(1, Math.min(total || 1, slides?.page ?? 1));

  // Keep the admin slide-control total in sync
  useEffect(() => {
    if (total > 0 && slides && slides.total !== total) {
      setSlideTotal(total).catch(console.error);
    }
  }, [total, slides?.total, slides?.presenterId]);

  // Overlay fade
  useEffect(() => {
    setOverlayVisible(true);
    const t = setTimeout(() => setOverlayVisible(false), 3000);
    return () => clearTimeout(t);
  }, [slides?.page]);

  // Keyboard + touch swipe for multi-item presentations (images/lists)
  useEffect(() => {
    if (total <= 1) return;

    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        bumpPage(1).catch(console.error);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        bumpPage(-1).catch(console.error);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSlidePage(1).catch(console.error);
      }
    }

    let startX = 0;
    let startY = 0;
    let startT = 0;

    function onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      startT = Date.now();
    }

    function onTouchEnd(e: TouchEvent) {
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const dt = Date.now() - startT;
      if (dt > 800) return;
      if (Math.abs(dx) < 60) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.5) return;
      bumpPage(dx < 0 ? 1 : -1).catch(console.error);
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [total]);

  if (!slides) return <Message>Slides unavailable</Message>;
  if (!presenter) return <Message>Presenter unavailable</Message>;

  const item: ProductItem | undefined = total > 0 ? items[page - 1] : undefined;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      {item ? (
        <PresentationItem item={item} />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xl text-muted">
          No presentation link submitted yet
        </div>
      )}

      <div
        className={`pointer-events-none absolute left-6 top-6 rounded-xl bg-black/60 px-4 py-2.5 text-white backdrop-blur-sm transition-opacity duration-500 ${
          overlayVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p className="text-sm font-semibold">{presenter.name}</p>
        {presenter.title && (
          <p className="text-xs opacity-80">{presenter.title}</p>
        )}
        {(presenter.members?.length ?? 0) > 0 && (
          <p className="text-xs opacity-70">{presenter.members.join(' · ')}</p>
        )}
        {total > 1 && (
          <p className="mt-1 text-xs opacity-60">
            Slide {page} / {total}
          </p>
        )}
      </div>
    </div>
  );
}

function PresentationItem({ item }: { item: ProductItem }) {
  if (item.kind === 'image') {
    return <img src={item.embedUrl} alt="" className="h-full w-full object-contain" />;
  }

  if (item.kind === 'youtube') {
    return (
      <iframe
        src={`${item.embedUrl}?rel=0`}
        title="Presentation video"
        className="h-full w-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    );
  }

  if (item.kind === 'video') {
    return (
      <video
        src={item.embedUrl}
        controls
        playsInline
        className="h-full w-full bg-black object-contain"
      />
    );
  }

  // Canva homepage / Drive folder / other known non-embeddable links
  if (!item.embeddable) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-page p-6 text-center text-ink">
        <p className="text-lg font-medium">Presetasi ini tidak bisa dibuka di page ini</p>
        <p className="max-w-md text-sm text-muted">
          gunakan Canva design link (canva.com/design/…), Google Slides, Google Drive
          file, YouTube, or direct image URLs.
        </p>
        <a
          href={item.raw}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
        >
          Buka presetasi di tab baru ↗
        </a>
      </div>
    );
  }

  return (
    <iframe
      src={item.embedUrl}
      title="Presentation"
      onLoad={(e) => e.currentTarget.focus()}
      className="h-full w-full border-0 bg-white"
      allowFullScreen
    />
  );
}