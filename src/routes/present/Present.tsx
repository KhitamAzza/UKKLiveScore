import { Component, Suspense, useEffect, useMemo, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useMeta, usePresenters, useSession, useSlides, useSlidesBase64 } from '../../lib/hooks';
import { bumpPage, setSlidePage, setSlideTotal } from '../../lib/slides';
import { ScoringView } from './ScoringView';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Extra files pdf.js needs for some PDFs:
//  - wasm: decoders for JPEG 2000 / JBIG2 images (without it those images render blank)
//  - cmaps / standard_fonts: CJK and non-embedded fonts
//  - iccs: colour profiles
// Defined once outside the component so react-pdf does not reload the document.
const PDFJS_CDN = `https://unpkg.com/pdfjs-dist@${pdfjs.version}`;
const pdfOptions = {
  wasmUrl: `${PDFJS_CDN}/wasm/`,
  iccUrl: `${PDFJS_CDN}/iccs/`,
  cMapUrl: `${PDFJS_CDN}/cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${PDFJS_CDN}/standard_fonts/`,
};

// Shows the error on screen instead of a blank white page if the viewer crashes
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Present] crashed', error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <Message>Something went wrong: {this.state.error.message}</Message>;
    }
    return this.props.children;
  }
}

function base64ToPdfBlob(base64: string): Blob {
  // Accepts both raw base64 and a "data:application/pdf;base64,..." string
  const raw = base64.slice(base64.indexOf(',') + 1);
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'application/pdf' });
}

export function Present() {
  const session = useSession();

  if (session?.screen === 'slides') {
  return (
    <ErrorBoundary key={session.currentPresenterId}>
      <SlidesViewer />
    </ErrorBoundary>
  );
}

  if (session?.screen === 'standby') {
    return <StandbyScreen />;
  }

  if (session?.screen === 'scoring') {
    return <ScoringView />;
  }

  return <IdleScreen />;
}

function IdleScreen() {
  const meta = useMeta();
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-page text-ink">
      {meta?.eventName && (
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-muted">
          {meta.eventName}
        </p>
      )}
      <p className="mt-6 text-5xl font-bold tracking-tight">Standby</p>
      <p className="mt-2 text-base text-muted">Waiting for next presentation</p>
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
          Now presenting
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
    <div className="flex h-screen w-screen items-center justify-center bg-slate-900 text-xl text-slate-400">
      {children}
    </div>
  );
}

function SlidesViewer() {
  const slides = useSlides();
  const [numPages, setNumPages] = useState(0);
  const [viewportH, setViewportH] = useState(window.innerHeight);
  const [overlayVisible, setOverlayVisible] = useState(true);

  useEffect(() => {
    const onResize = () => setViewportH(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Right / space / page down = next, left / page up = previous, home = first
  // Keyboard + touch swipe controls
useEffect(() => {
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

  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;

  function onTouchStart(e: TouchEvent) {
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchStartTime = Date.now();
  }

  function onTouchEnd(e: TouchEvent) {
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const dt = Date.now() - touchStartTime;

    // Must be a fast-ish, mostly-horizontal swipe
    if (dt > 800) return;
    if (Math.abs(dx) < 60) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.5) return;

    if (dx < 0) {
      bumpPage(1).catch(console.error);   // swipe left = next
    } else {
      bumpPage(-1).catch(console.error);  // swipe right = prev
    }
  }

  window.addEventListener('keydown', onKey);
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
  };
}, []);

  // Show the overlay on each page change, then fade it out
  useEffect(() => {
    setOverlayVisible(true);
    const t = setTimeout(() => setOverlayVisible(false), 3000);
    return () => clearTimeout(t);
  }, [slides?.page]);

  // Reads only this presenter's slides, once (no subscription to every presenter's PDF)
  const { base64, loading } = useSlidesBase64(slides?.presenterId ?? null);

  // Same Blob across renders, so <Document> only loads it once
  const file = useMemo(
    () => (base64 ? base64ToPdfBlob(base64) : null),
    [base64]
  );

  // Logs once per change (not on every render)
  useEffect(() => {
    console.log('[SlidesViewer] data', {
      presenterId: slides?.presenterId,
      loading,
      base64Len: base64?.length ?? 0,
      fileSize: file?.size ?? 0,
    });
  }, [slides?.presenterId, loading, base64, file]);

  if (!slides) {
    return <Message>Slides unavailable</Message>;
  }
  if (loading) {
    return <Message>Loading slides…</Message>;
  }
  if (!file) {
    return <Message>Slides unavailable</Message>;
  }

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
      {/* react-pdf suspends while loading, so the boundary must sit inside SlidesViewer */}
      <Suspense fallback={<div className="text-slate-500">Loading slides…</div>}>
        <Document
          file={file}
          options={pdfOptions}
          loading={<div className="text-slate-500">Loading slides…</div>}
          error={<div className="text-red-400">Failed to load slides</div>}
          onLoadSuccess={(doc) => {
            console.log('[Document] loaded', doc.numPages, 'pages');
            setNumPages(doc.numPages);
            if (slides.total !== doc.numPages) {
              setSlideTotal(doc.numPages).catch(console.error);
            }
          }}
          onLoadError={(err) => console.error('[Document] load error', err)}
        >
          <Suspense fallback={null}>
            {numPages > 0 && (
              <Page
                pageNumber={Math.max(1, Math.min(slides.page, numPages))}
                height={viewportH}
                renderTextLayer={false}
                renderAnnotationLayer={false}
                onRenderSuccess={() => console.log('[Page] rendered')}
                onRenderError={(err) => console.error('[Page] render error', err)}
              />
            )}
          </Suspense>
        </Document>
      </Suspense>

      <div
        className={`pointer-events-none absolute left-6 top-6 rounded-xl bg-black/60 px-4 py-2.5 text-white backdrop-blur-sm transition-opacity duration-500 ${
          overlayVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p className="text-sm font-semibold">{slides.name}</p>
        {slides.members?.length > 0 && (
          <p className="text-xs opacity-80">{slides.members.join(' · ')}</p>
        )}
        <p className="mt-1 text-xs opacity-60">
          Slide {slides.page} / {numPages || slides.total || '—'}
        </p>
      </div>
    </div>
  );
}