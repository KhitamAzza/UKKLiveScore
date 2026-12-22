import { type ReactNode } from 'react';
import { useAuthUser, isAdmin } from '../lib/auth';
import { AdminLogin } from '../routes/admin/login';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuthUser();

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-slate-400">
        Loading…
      </div>
    );
  }

  if (!isAdmin(user)) {
    return <AdminLogin />;
  }

  return <>{children}</>;
}