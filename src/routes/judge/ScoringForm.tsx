import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  useCriteria,
  useSession,
  useMyScore,
  useRoster,
  useMeta,
} from '../../lib/hooks';
import { submitScore } from '../../lib/scoring';
import { criteriaTotal } from '../../lib/Criteria';
import { parseProductLinks } from '../../lib/productLinks';
import { ProductModal } from '../../components/ProductModal';

export function ScoringForm({ code, name }: { code: string; name: string }) {
  const session = useSession();
  const criteria = useCriteria();
  const roster = useRoster();
  const meta = useMeta() as { minScore?: { enabled?: boolean; value?: number } } | null | undefined;
  const minScore = meta?.minScore?.enabled ? meta.minScore.value ?? 0 : 0;
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showProduct, setShowProduct] = useState(false);

  const activePid = session?.currentPresenterId ?? null;
  const scoringPid = session?.screen === 'scoring' ? activePid : null;
  const rosterEntry = activePid ? roster[activePid] : undefined;

  const presenterName =
    rosterEntry?.name ?? session?.currentPresenterName ?? 'Presenter';
  const presenterTitle = rosterEntry?.title;
  const presenterMembers = rosterEntry?.members ?? [];

  const productUrls = useMemo(
    () => parseProductLinks(rosterEntry?.productLinks),
    [rosterEntry?.productLinks]
  );

  const myScore = useMyScore(scoringPid, code);
  const revealed = session?.scoringPhase === 'revealed';
  const submitted = !!myScore;
  const canEdit = !revealed && (submitted ? !!session?.allowScoreEdits : true);

  const criteriaList = useMemo(
    () =>
      Object.entries(criteria)
        .map(([id, c]) => ({ id, ...c }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [criteria]
  );

  useEffect(() => {
    setError(null);
    if (submitted && canEdit && myScore?.values) {
      const next: Record<string, string> = {};
      for (const c of criteriaList) {
        const v = myScore.values[c.id];
        next[c.id] = v == null ? '' : String(Math.round(v));
      }
      setInputs(next);
    } else if (!submitted) {
      setInputs({});
    }
  }, [scoringPid, submitted, canEdit, criteriaList.length]);

  const productButton =
    productUrls.length > 0 ? (
      <button
        type="button"
        onClick={() => setShowProduct(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/15 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-primary/25"
      >
        ▶ Liat hasil karya
        {productUrls.length > 1 && (
          <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] text-white">
            {productUrls.length}
          </span>
        )}
      </button>
    ) : null;

  if (!session || session.screen !== 'scoring' || !scoringPid) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 text-center">
        <p className="text-2xl font-semibold text-ink">{name}</p>
        <p className="mt-1 text-xs text-faint">Code {code}</p>

        {activePid && (
          <div className="mt-8 w-full max-w-sm space-y-3 rounded-xl border border-line bg-surface-2 p-4">
            <p className="text-xs uppercase tracking-wide text-faint">
              Presentasi saat ini
            </p>
            <p className="text-lg font-semibold text-ink">{presenterName}</p>
            {presenterTitle && (
              <p className="text-sm text-muted">{presenterTitle}</p>
            )}
            {productButton && <div className="pt-2">{productButton}</div>}
          </div>
        )}

        <p className="mt-6 text-sm text-muted">
          Menunggu presentasi berikutnya…
        </p>

        {showProduct && productUrls.length > 0 && (
          <ProductModal
            items={productUrls}
            onClose={() => setShowProduct(false)}
          />
        )}
      </div>
    );
  }

  const criteriaSum = criteriaTotal(criteria);
  const criteriaInvalid = criteriaList.length === 0 || criteriaSum !== 100;
  const complete = criteriaList.every((c) => (inputs[c.id] ?? '') !== '');
  const total = criteriaList.reduce(
    (sum, c) => sum + Number(inputs[c.id] || 0),
    0
  );

  const belowMin = complete && total < minScore;

  function setScore(id: string, raw: string, max: number) {
    const digits = raw.replace(/\D/g, '');
    const next = digits === '' ? '' : String(Math.min(Number(digits), max));
    setInputs((prev) => ({ ...prev, [id]: next }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!complete || belowMin) return;
    setError(null);

    const parsed: Record<string, number> = {};
    for (const c of criteriaList) parsed[c.id] = Number(inputs[c.id]);

    setBusy(true);
    try {
      await submitScore(scoringPid!, code, parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setBusy(false);
    }
  }

  const header: ReactNode = (
    <header className="text-center">
      <p className="text-xs text-faint">Penguji {name}</p>
      <h1 className="mt-3 break-words text-2xl font-bold text-ink">
        {presenterName}
      </h1>
      {presenterTitle && (
        <p className="mt-1 break-words text-sm text-muted">{presenterTitle}</p>
      )}
      {presenterMembers.length > 0 && (
        <p className="mt-1 break-words text-xs text-faint">
          {presenterMembers.join(', ')}
        </p>
      )}
      {productButton && <div className="mt-3 flex justify-center">{productButton}</div>}
    </header>
  );

  if (revealed || (submitted && !canEdit)) {
    return (
      <div className="min-h-screen bg-surface p-6">
        <div className="mx-auto max-w-sm">
          {header}
          {myScore ? (
            <>
              <p className="mt-8 text-center text-6xl font-bold tabular-nums text-ink">
                {myScore.total}
              </p>
              <ul className="mt-6 divide-y divide-line text-sm">
                {criteriaList.map((c) => (
                  <li key={c.id} className="flex justify-between gap-4 py-3">
                    <span className="text-muted">{c.label}</span>
                    <span className="tabular-nums text-ink">
                      {myScore.values?.[c.id] ?? '–'} / {c.max}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-8 text-center text-sm text-muted">
              Tidak ada nilai yang dikirim.
            </p>
          )}
          <p className="mt-6 text-center text-xs text-faint">
            {revealed
              ? 'Nilai telah dikirim'
              : 'Nilai dikirim. Menunggu hasil akhir…'}
          </p>
        </div>

        {showProduct && productUrls.length > 0 && (
          <ProductModal
            items={productUrls}
            onClose={() => setShowProduct(false)}
          />
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-screen flex-col bg-surface"
    >
      <div className="mx-auto w-full max-w-sm flex-1 p-6">
        {header}

        {criteriaInvalid ? (
          <p className="mt-8 rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">
            Criteria must add up to 100 (currently {criteriaSum}). Wait for the
            admin.
          </p>
        ) : (
          <div className="mt-8 space-y-6">
            {criteriaList.map((c) => {
              const value = inputs[c.id] ?? '';
              const percent =
                c.max > 0 ? (Number(value || 0) / c.max) * 100 : 0;
              return (
                <div key={c.id}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label
                      htmlFor={`score-${c.id}`}
                      className="text-sm font-medium text-ink"
                    >
                      {c.label}
                    </label>
                    <div className="flex shrink-0 items-center gap-1.5 text-sm text-faint">
                      <input
                        id={`score-${c.id}`}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        value={value}
                        placeholder="–"
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setScore(c.id, e.target.value, c.max)}
                        className="w-16 rounded-lg bg-surface-2 py-1.5 text-center text-lg font-semibold tabular-nums text-ink outline-none focus:ring-2 focus:ring-primary"
                      />
                      <span className="w-10 tabular-nums">/ {c.max}</span>
                    </div>
                  </div>

                  <div className="relative h-11">
                    <input
                      type="range"
                      min={0}
                      max={c.max}
                      step={1}
                      value={value || 0}
                      aria-label={`${c.label} slider`}
                      onChange={(e) => setScore(c.id, e.target.value, c.max)}
                      onPointerUp={(e) =>
                        setScore(c.id, e.currentTarget.value, c.max)
                      }
                      className="peer absolute inset-0 z-10 h-full w-full cursor-pointer touch-pan-y appearance-none opacity-0 [&::-moz-range-thumb]:w-1 [&::-webkit-slider-thumb]:h-11 [&::-webkit-slider-thumb]:w-1 [&::-webkit-slider-thumb]:appearance-none"
                    />
                    <div className="h-full overflow-hidden rounded-2xl bg-surface-2 peer-focus-visible:ring-2 peer-focus-visible:ring-primary">
                      <div
                        className="h-full bg-primary"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {!criteriaInvalid && (
        <div className="sticky bottom-0 border-t border-line bg-surface px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-sm">
            {error && <p className="mb-2 text-sm text-danger">{error}</p>}
            {minScore > 0 && (
              <p className={`mb-2 text-xs ${belowMin ? 'text-danger' : 'text-faint'}`}>
                Nilai total minimal {minScore}
                {belowMin && ` (kurang ${minScore - total})`}
              </p>
            )}
            <div className="flex items-center justify-between gap-4">
              <p className="text-3xl font-bold tabular-nums text-ink">
                {total}
                <span className="text-sm font-normal text-faint"> / 100</span>
              </p>
              <button
                type="submit"
                disabled={busy || !complete || belowMin}
                className="flex-1 rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-40"
              >
                {busy ? 'Submitting…' : submitted ? 'Update score' : 'Submit score'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showProduct && productUrls.length > 0 && (
        <ProductModal
          items={productUrls}
          onClose={() => setShowProduct(false)}
        />
      )}
    </form>
  );
}