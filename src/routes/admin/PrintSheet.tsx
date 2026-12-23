import { QRCodeSVG } from 'qrcode.react';
import { useExaminers } from '../../lib/hooks';
import type { Examiner } from '../../lib/types';

export function PrintSheet({ onClose }: { onClose: () => void }) {
  const examiners = useExaminers();
  const list = Object.entries(examiners).sort(
    ([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0)
  ) as Array<[string, Examiner]>;

  const pages: Array<Array<[string, Examiner]>> = [];
  for (let i = 0; i < list.length; i += 4) {
    pages.push(list.slice(i, i + 4));
  }

  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  function qrPx(count: number): number {
    if (count === 1) return 550; // ≈145mm
    if (count === 2) return 380; // ≈100mm
    return 300; // ≈79mm
  }

  return (
    <div className="print-root fixed inset-0 z-50 overflow-auto bg-slate-900">
      <style>{sheetStyles}</style>

      <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-slate-700 bg-slate-800 px-4 py-3 text-white">
        <div>
          <h2 className="text-sm font-semibold">Print QR sheet</h2>
          <p className="text-xs text-slate-400">
            {list.length} examiner{list.length === 1 ? '' : 's'} ·{' '}
            {pages.length} A4 page{pages.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            disabled={list.length === 0}
            className="rounded-lg bg-white px-4 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
          >
            Print
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-500 px-4 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>

      {isLocalhost && list.length > 0 && (
        <div className="no-print bg-red-600 px-4 py-2 text-center text-xs text-white">
          ⚠️ You're printing QR codes that point to <code>{window.location.origin}</code>.
          Phones can't reach this. Deploy first, then re-print.
        </div>
      )}

      <div className="print-container py-8">
        {list.length === 0 && (
          <p className="py-16 text-center text-slate-400">No examiners to print.</p>
        )}

        {pages.map((pageItems, pageIdx) => (
          <div key={pageIdx} className="a4-page">
            <div className={`qr-grid count-${pageItems.length}`}>
              {pageItems.map(([code, examiner]) => (
                <QrCard
                  key={code}
                  code={code}
                  name={examiner.name}
                  qrPx={qrPx(pageItems.length)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function QrCard({ code, name, qrPx }: { code: string; name: string; qrPx: number }) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const joinUrl = `${window.location.origin}${base}/judge?code=${code}`;
  return (
    <div className="qr-item">
      <p className="qr-name">{name}</p>
      <div className="qr-box">
        <QRCodeSVG value={joinUrl} size={qrPx} level="M" />
      </div>
      <p className="qr-code">Code: {code}</p>
    </div>
  );
}

const sheetStyles = `
  .a4-page {
    width: 210mm;
    height: 297mm;
    margin: 0 auto 20px;
    background: white;
    box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    page-break-after: always;
    page-break-inside: avoid;
    overflow: hidden;
  }
  .a4-page:last-child { page-break-after: auto; }

  .qr-grid {
    display: grid;
    width: 100%;
    height: 100%;
    padding: 15mm;
    gap: 10mm;
    place-items: center;
    box-sizing: border-box;
  }
  .qr-grid.count-1 { grid-template: 1fr / 1fr; }
  .qr-grid.count-2 { grid-template: 1fr 1fr / 1fr; }
  .qr-grid.count-3 { grid-template: 1fr 1fr / 1fr 1fr; }
  .qr-grid.count-3 > .qr-item:nth-child(3) { grid-column: 1 / 3; }
  .qr-grid.count-4 { grid-template: 1fr 1fr / 1fr 1fr; }

  .qr-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 4mm;
    padding: 4mm;
    border: 0.5mm dashed #cbd5e1;
    border-radius: 3mm;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
  }
  .qr-name {
    font-size: 4mm;
    font-weight: 700;
    color: #1e293b;
    line-height: 1.2;
    margin: 0;
  }
  .qr-box { padding: 2mm; background: white; display: flex; }
  .qr-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 3mm;
    color: #64748b;
    letter-spacing: 0.5mm;
    margin: 0;
  }

  @media print {
    @page { size: A4; margin: 0; }
    html, body { margin: 0 !important; padding: 0 !important; }
    body * { visibility: hidden; }
    .print-root, .print-root * { visibility: visible; }
    .print-root {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      width: 210mm !important;
      overflow: visible !important;
      background: white !important;
    }
    .no-print { display: none !important; }
    .a4-page {
      box-shadow: none !important;
      margin: 0 !important;
    }
  }
`;