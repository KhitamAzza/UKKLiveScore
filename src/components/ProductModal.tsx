import { useEffect, useRef, useState } from 'react';
import type { ProductItem } from '../lib/productlinks';

export function ProductModal({
  items,
  initialIndex = 0,
  onClose,
}: {
  items: ProductItem[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [iframeBlocked, setIframeBlocked] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const item = items[index];
  const multiple = items.length > 1;

  // Reset zoom / iframe warning when switching item
  useEffect(() => {
    setZoom(1);
    setIframeBlocked(false);
  }, [index]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (!multiple) return;
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(items.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [multiple, items.length, onClose]);

  async function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      /* ignore */
    }
  }

  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="rounded bg-surface-3 px-2 py-0.5 font-medium uppercase text-ink">
              {item.kind}
            </span>
            {multiple && (
              <span className="font-mono">
                {index + 1} / {items.length}
              </span>
            )}
            {item.kind === 'image' && (
              <div className="ml-2 flex items-center gap-1">
                <button
                  onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
                  disabled={zoom <= 1}
                  className="rounded border border-line-strong px-2 py-0.5 text-ink hover:bg-ink/10 disabled:opacity-40"
                >
                  −
                </button>
                <span className="w-12 text-center font-mono text-ink">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
                  disabled={zoom >= 4}
                  className="rounded border border-line-strong px-2 py-0.5 text-ink hover:bg-ink/10 disabled:opacity-40"
                >
                  +
                </button>
                {zoom !== 1 && (
                  <button
                    onClick={() => setZoom(1)}
                    className="ml-1 rounded border border-line-strong px-2 py-0.5 text-xs text-muted hover:text-ink"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {multiple && (
              <>
                <button
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  disabled={index === 0}
                  className="rounded-lg border border-line-strong px-2.5 py-1 text-xs text-ink hover:bg-ink/10 disabled:opacity-40"
                >
                  ← Prev
                </button>
                <button
                  onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
                  disabled={index === items.length - 1}
                  className="rounded-lg border border-line-strong px-2.5 py-1 text-xs text-ink hover:bg-ink/10 disabled:opacity-40"
                >
                  Next →
                </button>
              </>
            )}

            {(item.kind === 'youtube' || item.kind === 'video' || item.kind === 'iframe' || item.kind === 'link') && (
              <button
                onClick={toggleFullscreen}
                className="rounded-lg border border-line-strong px-2.5 py-1 text-xs text-ink hover:bg-ink/10"
              >
                Fullscreen
              </button>
            )}

            <a
              href={item.raw}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-line-strong px-2.5 py-1 text-xs text-muted hover:text-ink"
            >
              Open ↗
            </a>

            <button
              onClick={onClose}
              className="rounded-lg bg-danger/20 px-3 py-1 text-xs font-medium text-danger hover:bg-danger/30"
            >
              Close
            </button>
          </div>
        </div>

        {/* Viewer body */}
        <div
          ref={containerRef}
          className="relative flex flex-1 items-center justify-center overflow-auto bg-black"
        >
          {item.kind === 'image' && (
            <img
              src={item.embedUrl}
              alt={`Product ${index + 1}`}
              style={{ transform: `scale(${zoom})`, transition: 'transform .15s ease' }}
              className="max-h-full max-w-full origin-center object-contain"
            />
          )}

          {item.kind === 'youtube' && (
            <iframe
              src={`${item.embedUrl}?rel=0`}
              title={`YouTube ${index + 1}`}
              className="h-full w-full max-w-5xl"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          )}

          {item.kind === 'video' && (
            <video
              src={item.embedUrl}
              controls
              autoPlay
              playsInline
              className="max-h-full max-w-full"
            />
          )}

          {(item.kind === 'iframe' || item.kind === 'link') && (
            <div className="relative h-full w-full">
              <iframe
                src={item.embedUrl}
                title={`Product ${index + 1}`}
                className="h-full w-full bg-white"
                allowFullScreen
                onError={() => setIframeBlocked(true)}
              />
              {iframeBlocked && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface p-6 text-center">
                  <p className="text-sm text-muted">
                    This link cannot be embedded directly.
                  </p>
                  <a
                    href={item.raw}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
                  >
                    Open in new tab ↗
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom hint for multiple items */}
        {multiple && (
          <div className="border-t border-line bg-surface-2 px-4 py-1.5 text-center text-[11px] text-faint">
            Use ← / → keys or the buttons above to switch items · Esc to close
          </div>
        )}
      </div>
    </div>
  );
}