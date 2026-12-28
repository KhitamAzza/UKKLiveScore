import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { useSession, usePresenters, useExaminers, useMeta } from '../../lib/hooks';
import { averageFor } from '../../lib/scoring';
import { revealScores } from '../../lib/session'
import { playSound, stopSounds } from '../../lib/Sound';




/* ------------------------------------------------------------------ */
/* Tunables                                                            */
/* ------------------------------------------------------------------ */
const JUROR_MS = 2000; // each juror counts 0 -> real score in this time
const AVG_MS = 3000; // radial average fill time
const MAX_SCORE = 100;
// true  = reveal button shows once every active juror has submitted
// false = button shows as soon as at least one score is in
const REVEAL_NEEDS_ALL = true;
const INK = '#f3efe6'; // the one light color
const BASE_BG = 'rgb(13,13,15)'; // the one dark color

type RGB = [number, number, number];
const RED: RGB = [198, 40, 40];
const ORANGE: RGB = [224, 108, 0];
const GREEN: RGB = [31, 138, 76];
const BLUE: RGB = [29, 78, 216];

// Continuous gradient used while the radial fills (anchored mid-band)
const STOPS: [number, RGB][] = [
  [0, RED],
  [20, RED],
  [55, ORANGE],
  [78, GREEN],
  [93, BLUE],
  [100, BLUE],
];

const rgb = (c: RGB) => `rgb(${c[0]},${c[1]},${c[2]})`;



function bgAt(score: number): string {
  const v = Math.max(0, Math.min(100, (score / MAX_SCORE) * 100));
  for (let i = 1; i < STOPS.length; i++) {
    const [v1, c1] = STOPS[i];
    const [v0, c0] = STOPS[i - 1];
    if (v <= v1) {
      const t = v1 === v0 ? 1 : (v - v0) / (v1 - v0);
      return rgb(c0.map((x, k) => Math.round(x + (c1[k] - x) * t)) as RGB);
    }
  }
  return rgb(BLUE);
}

// Final lock: 0-40 red, 40-70 orange, 70-85 green, 85-100 blue
function lockAt(score: number): string {
  const v = (score / MAX_SCORE) * 100;
  return rgb(v < 40 ? RED : v < 70 ? ORANGE : v < 85 ? GREEN : BLUE);
}

// Same zones as the final background color
const fanfare = (score: number) =>
  score < 40 ? 'low' : score < 70 ? 'okay' : score < 85 ? 'good' : 'best';

// Fast at low numbers, slower and slower near the top
const ease = (p: number) => 1 - Math.pow(1 - p, 4);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function animate(
  to: number,
  dur: number,
  onFrame: (v: number) => void,
  isCancelled: () => boolean
) {
  return new Promise<void>((resolve) => {
    const t0 = performance.now();
    const step = (t: number) => {
      if (isCancelled()) return resolve();
      const p = Math.min(1, (t - t0) / dur);
      onFrame(to * ease(p));
      if (p < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

type Phase = 'idle' | 'revealing' | 'docked' | 'avg' | 'final';
type Slot = { code: string; name: string; score?: number };

/* ------------------------------------------------------------------ */
/* Main view                                                           */
/* ------------------------------------------------------------------ */
export function ScoringView({
  onRevealRequest = revealScores,
}: { onRevealRequest?: () => void } = {}) {
  const session = useSession();
  const presenters = usePresenters();
  const examiners = useExaminers();
  const meta = useMeta();
  const soundOn = useRef(true);
  soundOn.current =
    (meta as { sound?: { enabled?: boolean } } | null | undefined)?.sound?.enabled !== false;

  const pid = session?.currentPresenterId ?? null;
  const presenter = pid ? presenters[pid] : undefined;
  const revealed = session?.scoringPhase === 'revealed';
  // Local reveal from the on-screen button. The admin trigger
  // (scoringPhase === 'revealed') keeps working on its own.
  const [localReveal, setLocalReveal] = useState(false);
  const go = revealed || localReveal;

  const activeExaminers = useMemo(
    () =>
      Object.entries(examiners)
        .filter(([, e]) => e.active)
        .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0)),
    [examiners]
  );

  const slots: Slot[] = useMemo(
    () =>
      activeExaminers.map(([code, e]) => {
        const s = presenter?.scores?.[code]?.total;
        return { code, name: e.name, score: typeof s === 'number' ? s : undefined };
      }),
    [activeExaminers, presenter]
  );

  const stats = useMemo(
    () => (presenter ? averageFor(presenter, examiners) : null),
    [presenter, examiners]
  );

  // The reveal waits until the presenter and at least one score have loaded
  const ready = !!presenter && slots.some((s) => typeof s.score === 'number');

  const [phase, setPhase] = useState<Phase>('idle');
  const [activeIdx, setActiveIdx] = useState(-1);
  const [doneCount, setDoneCount] = useState(0);
  const [value, setValue] = useState(0); // juror currently counting
  const [avgValue, setAvgValue] = useState(0);
  const [bg, setBg] = useState(BASE_BG);
  const [bgT, setBgT] = useState(0.8);

  // Latest data for the animation run (read once when the reveal starts)
  const dataRef = useRef({ slots, avg: 0 });
  dataRef.current = { slots, avg: stats?.average ?? 0 };

  // A local reveal only lasts for the current presenter / scoring phase
  useEffect(() => {
    setLocalReveal(false);
  }, [pid, session?.scoringPhase]);

  useEffect(() => {
    // reset whenever the presenter changes or the reveal is switched off
    setPhase('idle');
    setActiveIdx(-1);
    setDoneCount(0);
    setValue(0);
    setAvgValue(0);
    setBgT(0.8);
    setBg(BASE_BG);
    if (!go || !ready) return;

    let cancelled = false;
    const isCancelled = () => cancelled;
    const wait = async (ms: number) => {
      await sleep(ms);
      return cancelled;
    };

    const run = async () => {
      // Scores are read fresh at each step so late-arriving data is not missed
      const list = dataRef.current.slots;
      setPhase('revealing');
      if (await wait(500)) return;

      for (let i = 0; i < list.length; i++) {
        const score = dataRef.current.slots[i]?.score;
        setActiveIdx(i);
        setValue(0);
        if (await wait(350)) return;
        if (typeof score === 'number') {
          if (soundOn.current) playSound('rise', JUROR_MS, score);
          await animate(score, JUROR_MS, setValue, isCancelled);
          if (cancelled) return;
          setValue(score);
          if (await wait(150)) return;
        }
        setDoneCount(i + 1);
        setActiveIdx(-1);
        if (await wait(150)) return;
      }

      if (await wait(500)) return;
      setPhase('docked'); // bars move to the bottom
      if (await wait(1100)) return;

      setBgT(1);
      setBg(bgAt(0)); // background starts at red
      if (await wait(1200)) return;

      const avg = dataRef.current.avg;
      setBgT(0);
      setPhase('avg');
      if (soundOn.current) playSound('rise', AVG_MS, avg);
      await animate(
        avg,
        AVG_MS,
        (v) => {
          setAvgValue(v);
          setBg(bgAt(v));
        },
        isCancelled
      );
      if (cancelled) return;
      if (await wait(300)) return;

      setAvgValue(avg);
      setBgT(1.4);
      setBg(lockAt(avg)); // stays until the admin resets
      setPhase('final');
      if (soundOn.current) playSound(fanfare(avg));
    };

    run();
    return () => {
      cancelled = true;
      stopSounds();
    };
  }, [go, pid, ready]);

  if (!session || !pid || !presenter) {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center text-2xl"
        style={{ background: BASE_BG, color: 'rgba(243,239,230,.45)' }}
      >
        Waiting…
      </div>
    );
  }

  const n = Math.max(1, slots.length);
  const docked = phase === 'docked' || phase === 'avg' || phase === 'final';
  // More than 5 jurors -> two columns (also before the reveal) so up to 10 always fit
  const twoCols = n > 5;
  const rowsPerCol = twoCols ? Math.ceil(n / 2) : n;
  // Row height scales with the juror count (1.32 = row + the gap between rows)
  const rowH = docked
    ? `min(34px, calc(22vh / (${rowsPerCol} * 1.3)))`
    : `min(72px, calc(48vh / (${rowsPerCol} * 1.32)))`;

  const submittedCount = slots.filter((s) => typeof s.score === 'number').length;
  const totalCount = slots.length;
  const allIn = totalCount > 0 && submittedCount >= totalCount;
  const canReveal = REVEAL_NEEDS_ALL ? allIn : submittedCount > 0;
  const showReveal = canReveal && phase === 'idle' && !go;
  const handleReveal = () => {
    setLocalReveal(true); // starts the reveal on this screen
    onRevealRequest?.(); // optional: let the host app also set scoringPhase = 'revealed'
  };

  const energy =
    phase === 'idle'
      ? 1
      : phase === 'revealing'
        ? 1.8 + (activeIdx >= 0 ? (value / MAX_SCORE) * 1.6 : 0)
        : phase === 'docked'
          ? 2
          : phase === 'avg'
            ? 2 + (avgValue / MAX_SCORE) * 2.5
            : 1;

  const C = 565.49; // ring circumference (r = 90)

  return (
    <div
      className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden px-8 py-6"
      style={{
        backgroundColor: bg,
        color: INK,
        transition: `background-color ${bgT}s ease`,
      }}
    >
      <BackgroundShapes energy={energy} />
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'radial-gradient(120% 90% at 50% 40%, transparent 40%, rgba(0,0,0,.32))',
        }}
      />
{meta?.eventName && (
  <motion.p
    initial={{ opacity: 0, y: -10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.6 }}
    className="relative z-10 mb-3 text-sm font-medium uppercase tracking-[0.25em]"
    style={{ color: 'rgba(243,239,230,.4)' }}
  >
    {meta.eventName}
  </motion.p>
)}
      {/* Presenter header */}
      <motion.div
  initial={{ opacity: 0, y: -20 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.5 }}
  className="relative z-10 rounded-[1.75rem] bg-black/[.35] px-8 py-4 text-center"
>
  <h1 className="text-4xl font-bold tracking-tight">{presenter.name}</h1>
  {presenter.title && (
    <p
      className="mt-2 text-xl font-medium"
      style={{ color: 'rgba(243,239,230,.78)' }}
    >
      {presenter.title}
    </p>
  )}
  {(presenter.members?.length ?? 0) > 0 && (
    <p className="mt-1 text-lg" style={{ color: 'rgba(243,239,230,.55)' }}>
      {presenter.members.join(' · ')}
    </p>
  )}
</motion.div>

      {/* Caption (idle only) */}
      <div
        className="relative z-10 text-center text-base"
        style={{
          color: 'rgba(243,239,230,.55)',
          height: phase === 'idle' ? '2.2em' : 0,
          opacity: phase === 'idle' ? 1 : 0,
          marginTop: phase === 'idle' ? '2vh' : 0,
          overflow: 'hidden',
          transition: 'opacity .5s, height .6s',
        }}
      >
        {allIn
          ? 'Semua nilai dikirim'
          : `${submittedCount} dari ${totalCount} Nilai diterima`}
      </div>

      {/* Radial average */}
      <div
        className="relative z-10 flex min-h-0 items-center justify-center overflow-hidden"
        style={{
          flex: `${docked ? 1 : 0} 1 0px`,
          opacity: docked ? 1 : 0,
          transition: 'flex-grow 1s cubic-bezier(.2,.8,.2,1), opacity .8s ease .4s',
        }}
      >
        <div
          className="rounded-[2rem] bg-black/[.35] p-6"
          style={{
            transform: phase === 'final' ? 'scale(1.15)' : 'scale(1)',
            transition: 'transform .9s cubic-bezier(.2,.8,.2,1)',
          }}
        >
        <div
          className="relative grid place-items-center text-center"
          style={{ width: 'min(40vh, 80vw)', aspectRatio: '1' }}
        >
          <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full -rotate-90">
            <circle
              cx="100"
              cy="100"
              r="90"
              fill="none"
              stroke="rgba(243,239,230,.2)"
              strokeWidth="4"
            />
            <circle
              cx="100"
              cy="100"
              r="90"
              fill="none"
              stroke={INK}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - avgValue / MAX_SCORE)} // 0 -> 360 degrees
            />
          </svg>
          <div>
            <p
              className="mb-1 text-base font-medium"
              style={{ color: phase === 'final' ? INK : 'rgba(243,239,230,.55)' }}
            >
              {phase === 'final' ? 'NIlai akhir' : 'Nilai rata-rata'}
            </p>
            <p
              className="font-bold leading-none tabular-nums"
              style={{ fontSize: 'min(13vh, 18vw)', letterSpacing: '-0.03em' }}
            >
              {avgValue.toFixed(1)}
            </p>
            {phase === 'final' && stats && stats.submitted < stats.total && (
              <p className="mt-2 text-sm" style={{ color: 'rgba(243,239,230,.55)' }}>
                based on {stats.submitted} of {stats.total} examiners
              </p>
            )}
          </div>
        </div>
        </div>
      </div>

      {/* Examiner bars (nudged up when the reveal button appears) */}
      <div
        className="relative z-10 flex w-full justify-center"
        style={{
          transform: showReveal ? 'translateY(-6vh)' : 'translateY(0)',
          transition: 'transform .7s cubic-bezier(.2,.8,.2,1)',
        }}
      >
      <motion.div
        layout
        className={`relative z-10 w-full rounded-[1.75rem] bg-black/[.35] px-6 py-5 ${twoCols ? 'grid grid-cols-2 gap-x-10' : 'flex flex-col'}`}
        style={
          {
            '--h': rowH,
            maxWidth: twoCols ? (docked ? 820 : 980) : docked ? 560 : 760,
            marginTop: docked ? 0 : '3vh',
            gap: `calc(var(--h) * ${docked ? 0.3 : 0.32})`,
          } as CSSProperties
        }
      >
        {slots.map((s, i) => {
          const mode: RowMode =
            phase === 'idle'
              ? 'idle'
              : docked
                ? 'done'
                : i === activeIdx
                  ? 'spot'
                  : i < doneCount
                    ? 'done'
                    : 'dim';
          return (
            <ScoreRow
              key={s.code}
              name={s.name}
              score={s.score}
              mode={mode}
              value={value}
              docked={docked}
            />
          );
        })}
      </motion.div>
      </div>

      {/* Reveal button, pinned to the bottom so it is always on screen (smartscreen touch) */}
      <div
        className="fixed left-0 right-0 z-20 flex justify-center"
        style={{
          bottom: 'max(5vh, env(safe-area-inset-bottom))',
          opacity: showReveal ? 1 : 0,
          transform: showReveal ? 'translateY(0) scale(1)' : 'translateY(24px) scale(.9)',
          pointerEvents: showReveal ? 'auto' : 'none',
          transition: 'opacity .5s ease .25s, transform .6s cubic-bezier(.2,1.4,.4,1) .25s',
        }}
      >
        <motion.button
          type="button"
          onClick={handleReveal}
          tabIndex={showReveal ? 0 : -1}
          whileTap={{ scale: 0.96 }}
          className="min-h-[64px] touch-manipulation rounded-full px-14 py-4 text-2xl font-bold"
          style={{ background: INK, color: '#0d0d0f' }}
        >
          Tampilkan Nilai
        </motion.button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* One juror row                                                       */
/* ------------------------------------------------------------------ */
type RowMode = 'idle' | 'dim' | 'spot' | 'done';

function ScoreRow({
  name,
  score,
  mode,
  value,
  docked,
}: {
  name: string;
  score: number | undefined;
  mode: RowMode;
  value: number;
  docked: boolean;
}) {
  const submitted = typeof score === 'number';
  const [decoy, setDecoy] = useState(() => Math.floor(Math.random() * 90) + 10);

  useEffect(() => {
    if (mode !== 'idle' || submitted) return;
    const id = setInterval(() => setDecoy(Math.floor(Math.random() * 90) + 10), 80);
    return () => clearInterval(id);
  }, [mode, submitted]);

  const shown =
    mode === 'spot'
      ? String(Math.round(value))
      : mode === 'done'
        ? submitted
          ? String(score)
          : '–'
        : submitted
          ? '•••'
          : mode === 'idle'
            ? String(decoy)
            : '–';

  const fill =
    mode === 'spot' ? value / MAX_SCORE : mode === 'done' && submitted ? score! / MAX_SCORE : 0;

  const lit = mode === 'spot' || mode === 'done' || (mode === 'idle' && submitted);
  const textColor = lit ? INK : 'rgba(243,239,230,.45)';

  const trackH = docked ? 0.2 : mode === 'spot' ? 0.4 : 0.22;
  const opacity = mode === 'dim' ? 0.3 : docked ? 0.85 : mode === 'done' ? 0.75 : 1;

  return (
    <motion.div layout="position" style={{ opacity, transition: 'opacity .5s' }}>
      <div
        className="grid items-center"
        style={{
          gridTemplateColumns: docked ? '30% 1fr 14%' : '24% 1fr 14%',
          columnGap: 'calc(var(--h) * 0.3)',
          transform: mode === 'spot' ? 'scale(1.07)' : 'scale(1)',
          transformOrigin: 'left center',
          transition: 'transform .6s cubic-bezier(.2,.8,.2,1)',
        }}
      >
        <p
          className="truncate font-semibold"
          style={{ fontSize: `calc(var(--h) * 0.32)`, color: textColor, transition: 'color .4s' }}
        >
          {name}
        </p>
        <div
          className="relative overflow-hidden rounded-full"
          style={{
            height: `calc(var(--h) * ${trackH})`,
            border: `1.5px solid ${
              docked ? 'transparent' : lit ? INK : 'rgba(243,239,230,.28)'
            }`,
            backgroundColor: docked
              ? 'rgba(243,239,230,.2)'
              : mode === 'idle' && submitted
                ? 'rgba(243,239,230,.14)'
                : 'transparent',
            transition: 'height .6s cubic-bezier(.2,.8,.2,1), border-color .4s, background-color .4s',
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              background: INK,
              transform: `scaleX(${fill})`,
              transformOrigin: 'left',
            }}
          />
        </div>
        <p
          className="text-right font-bold tabular-nums"
          style={{
            fontSize: `calc(var(--h) * ${docked ? 0.42 : 0.5})`,
            color: textColor,
            letterSpacing: shown === '•••' ? '0.1em' : 0,
            transition: 'color .4s',
          }}
        >
          {shown}
        </p>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Background: simple squares and circles bobbing / drifting upward.   */
/* Calm when idle, faster with the build-up, calm again at the end.    */
/* ------------------------------------------------------------------ */
function BackgroundShapes({ energy }: { energy: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef(energy);
  targetRef.current = energy;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let W = 0;
    let H = 0;
    let now = 1;
    let T = 0;
    let raf = 0;

    const fit = () => {
      const d = window.devicePixelRatio || 1;
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * d;
      canvas.height = H * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    window.addEventListener('resize', fit);

    const shapes = Array.from({ length: 16 }, (_, i) => ({
      sq: i % 2 === 0,
      x: Math.random(),
      y: Math.random(),
      s: 14 + Math.random() * 46,
      a: 20 + Math.random() * 50,
      sp: 0.4 + Math.random() * 0.9,
      ph: Math.random() * 6.28,
      rise: i % 4 === 1,
      fill: i % 5 === 0,
      rot: Math.random() * 6.28,
      rv: (Math.random() - 0.5) * 0.6,
    }));

    const loop = () => {
      now += (targetRef.current - now) * 0.03;
      T += 0.016 * now;
      ctx.clearRect(0, 0, W, H);
      for (const o of shapes) {
        let y: number;
        if (o.rise) {
          o.y -= 0.0006 * o.sp * now;
          if (o.y < -0.1) o.y = 1.1;
          y = o.y * H;
        } else {
          y = o.y * H + Math.sin(T * o.sp + o.ph) * o.a * (0.6 + now * 0.5);
        }
        const x = o.x * W + Math.cos(T * o.sp * 0.5 + o.ph) * 10;
        o.rot += o.rv * 0.01 * now;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(o.rot);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(243,239,230,.22)';
        ctx.fillStyle = 'rgba(243,239,230,.06)';
        ctx.beginPath();
        if (o.sq) ctx.rect(-o.s / 2, -o.s / 2, o.s, o.s);
        else ctx.arc(0, 0, o.s / 2, 0, Math.PI * 2);
        if (o.fill) ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, []);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0" />;
}