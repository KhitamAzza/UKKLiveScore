import { useEffect, useState } from 'react';
import { useAuthUser, ensureExaminerAuth } from '../../lib/auth';
import { useExaminers } from '../../lib/hooks';
import { JoinForm } from './JoinForm';
import { ScoringForm } from './ScoringForm';
import type { User } from 'firebase/auth';

export function Judge() {
  const { user, loading } = useAuthUser();
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (user?.email) return;
    if (user) return;
    setSigningIn(true);
    ensureExaminerAuth()
      .catch(console.error)
      .finally(() => setSigningIn(false));
  }, [loading, user]);

  if (loading || signingIn) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-400">
        Loading…
      </div>
    );
  }

  if (user?.email) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-center text-sm text-slate-500">
        This page is for examiners. Open it in an incognito window or another browser.
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-400">
        Preparing…
      </div>
    );
  }

  return <JudgeInner user={user} />;
}

function JudgeInner({ user }: { user: User }) {
  const examiners = useExaminers();

  const mySlot = Object.entries(examiners).find(([, e]) => e.joinedBy === user.uid);

  if (!mySlot) {
  const params = new URLSearchParams(window.location.search);
  const rawUrlCode = params.get('code');
  const paddedCode = rawUrlCode && /^[0-9]{1,4}$/.test(rawUrlCode)
    ? rawUrlCode.padStart(4, '0')
    : null;
  const potential = paddedCode ? examiners[paddedCode] : undefined;
  return <JoinForm potentialName={potential?.name} potentialCode={paddedCode} />;
}

  const [myCode, slot] = mySlot;
  return <ScoringForm code={myCode} name={slot.name} />;
}