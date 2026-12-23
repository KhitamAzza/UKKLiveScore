import { useEffect, useState } from 'react';
import { signOutAll } from '../../lib/auth';
import {
  useMeta, useResults, useRoster, useSession, usePresenters, useExaminers,
} from '../../lib/hooks';
import { exportResultsToCSV } from '../../lib/export';
import { startScoring, revealScores, advanceToIdle } from '../../lib/session';
import { averageFor } from '../../lib/scoring';
import { PresenterList } from './PresenterList';
import { ExaminerList } from './ExaminerList';
import { CriteriaList } from './CriteriaList';
import { LiveControl } from './LiveControl';
import { bumpPage, setSlidePage } from '../../lib/slides';

type Tab = 'presenters' | 'examiners' | 'criteria' | 'control';

export function Admin() {
  const [tab, setTab] = useState<Tab>('presenters');
  const meta = useMeta();
  const results = useResults();
  const roster = useRoster();
  const session = useSession();
  const presenters = usePresenters();
  const examiners = useExaminers();

  function handleExport() {
    if (Object.keys(results).length === 0) {
      alert('No revealed results to export yet.');
      return;
    }
    exportResultsToCSV(meta?.eventName ?? 'event', results, roster);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      const key = e.key.toLowerCase();

      if (['1', '2', '3', '4'].includes(key)) {
        e.preventDefault();
        const tabs: Tab[] = ['presenters', 'examiners', 'criteria', 'control'];
        setTab(tabs[parseInt(key, 10) - 1]);
        return;
      }

      const screen = session?.screen ?? 'idle';
      const phase = session?.scoringPhase;
      const pid = session?.currentPresenterId ?? null;
      const presenter = pid ? presenters[pid] : undefined;
      const stats = averageFor(presenter, examiners);
      const canReveal = screen === 'scoring' && phase === 'presenting' && stats.total > 0 && stats.submitted === stats.total;
// Slide navigation — only during slides
if (screen === 'slides') {
  if (e.key === 'ArrowRight' || e.key === 'PageDown') {
    e.preventDefault();
    bumpPage(1).catch(console.error);
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault();
    bumpPage(-1).catch(console.error);
    return;
  }
  if (e.key === 'Home') {
    e.preventDefault();
    setSlidePage(1).catch(console.error);
    return;
  }
}
      if (e.key === ' ') {
  if (screen === 'slides' || screen === 'standby') {
    e.preventDefault();
    startScoring().catch(console.error);
    return;
  }
        if (canReveal) { e.preventDefault(); revealScores().catch(console.error); return; }
        if (screen === 'scoring' && phase === 'revealed') { e.preventDefault(); advanceToIdle().catch(console.error); return; }
      }
      if (key === 'r' && canReveal) { e.preventDefault(); revealScores().catch(console.error); return; }
      if (key === 'n' && screen === 'scoring' && phase === 'revealed') { e.preventDefault(); advanceToIdle().catch(console.error); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, presenters, examiners]);

  return (
    <div className="flex h-full flex-col bg-page text-ink">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6 sm:py-4">
  <div className="min-w-0">
    <h1 className="text-base font-semibold text-ink sm:text-lg break-words">
      {meta?.eventName ?? 'Live Score'}
    </h1>
    <p className="mt-0.5 hidden text-xs text-faint sm:block">
      <Kbd>Space</Kbd> advance · <Kbd>R</Kbd> reveal · <Kbd>N</Kbd> next · <Kbd>1</Kbd>–<Kbd>4</Kbd> tabs
    </p>
  </div>
  <div className="flex shrink-0 items-center gap-2">
    <button
      onClick={handleExport}
      className="whitespace-nowrap rounded-lg border border-line-strong px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink sm:px-3"
    >
      Export CSV
    </button>
    <button
      onClick={signOutAll}
      className="whitespace-nowrap rounded-lg border border-line-strong px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink sm:px-3"
    >
      Sign out
    </button>
  </div>
</header>

      <nav className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-2 sm:px-6">
        <TabButton active={tab === 'presenters'} onClick={() => setTab('presenters')}>Presenters</TabButton>
        <TabButton active={tab === 'examiners'} onClick={() => setTab('examiners')}>Examiners</TabButton>
        <TabButton active={tab === 'criteria'} onClick={() => setTab('criteria')}>Criteria</TabButton>
        <TabButton active={tab === 'control'} onClick={() => setTab('control')}>Live Control</TabButton>
      </nav>

      <main className="flex-1 overflow-auto p-4 sm:p-6">
        {tab === 'presenters' && <PresenterList />}
        {tab === 'examiners' && <ExaminerList />}
        {tab === 'criteria' && <CriteriaList />}
        {tab === 'control' && <LiveControl />}
      </main>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors sm:px-4 ${
  active ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
}`}
    >
      {children}
    </button>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-line-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
      {children}
    </kbd>
  );
}