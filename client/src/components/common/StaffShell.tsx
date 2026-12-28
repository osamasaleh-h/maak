import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router';
import type { UserRole } from '../../../../shared/constants.ts';
import type { StaffUser } from '../../../../shared/types.ts';
import { api, ApiError } from '../../services/api.ts';
import { common, errorText } from '../../translations/common.ts';
import { useI18n, type Text } from '../../translations/i18n.tsx';
import { Brand, Button, LanguageToggle, Loading } from './ui.tsx';

export const STAFF_HOME: Record<UserRole, string> = { nurse: '/nurse', admin: '/admin', super_admin: '/super-admin' };

/** Signed-in frame for staff pages. The server enforces the role; this only picks the right screen. */
export function StaffShell({ role, title, children }: { role: UserRole; title: Text; children: ReactNode }) {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const client = useQueryClient();
  const me = useQuery<StaffUser, ApiError>({ queryKey: ['staff', 'me'], queryFn: () => api.get('/auth/me'), refetchInterval: 60_000 });

  if (me.error?.code === 'UNAUTHENTICATED') return <Navigate to="/login" replace />;
  if (!me.data) {
    if (!me.isError) return <Loading />;
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
        <p>{tr(errorText[me.error.code])}</p>
        <Button onClick={() => void me.refetch()}>{tr(common.retry)}</Button>
      </main>
    );
  }
  if (me.data.role !== role) return <Navigate to={STAFF_HOME[me.data.role]} replace />;

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    client.clear();
    void navigate('/login', { replace: true });
  };
  return (
    <div className="min-h-dvh">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 bg-navy px-4 py-2 text-white lg:px-6">
        <Brand light />
        <h1 className="hidden border-s border-white/25 ps-6 font-medium text-white/90 sm:block">{tr(title)}</h1>
        {me.data.hospital && <p className="font-semibold">{tr(me.data.hospital.name)}</p>}
        <div className="ms-auto flex items-center gap-1">
          <span className="hidden px-2 text-white/80 md:block">{me.data.username}</span>
          <LanguageToggle light />
          <button type="button" onClick={() => void logout()} className="inline-flex h-11 items-center gap-2 rounded-lg px-3 font-medium hover:bg-white/10">
            <LogOut aria-hidden size={18} className="rtl:-scale-x-100" />
            <span className="sr-only sm:not-sr-only">{tr(common.logout)}</span>
          </button>
        </div>
      </header>
      {children}
    </div>
  );
}
