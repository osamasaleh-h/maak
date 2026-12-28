import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { StaffUser } from '../../../shared/types.ts';
import { STAFF_HOME } from '../components/common/StaffShell.tsx';
import { Brand, Button, LanguageToggle } from '../components/common/ui.tsx';
import { api, ApiError } from '../services/api.ts';
import { common, errorText } from '../translations/common.ts';
import { useI18n } from '../translations/i18n.tsx';
import { staffText } from '../translations/staff.ts';

export function Login() {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const client = useQueryClient();
  const login = useMutation({
    mutationFn: (body: { username: string; password: string }) => api.post<StaffUser>('/auth/login', body),
    onSuccess: (user) => {
      // Nothing from the previous account may stay on screen, which may belong to another hospital.
      client.clear();
      client.setQueryData(['staff', 'me'], user);
      void navigate(STAFF_HOME[user.role], { replace: true });
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    login.mutate({ username: String(form.get('username')), password: String(form.get('password')) });
  };
  const code = login.error instanceof ApiError ? login.error.code : 'INTERNAL';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between p-4 sm:px-8">
        <Link to="/"><Brand className="h-14" /></Link>
        <LanguageToggle />
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="mb-6 text-2xl font-bold">{tr(staffText.loginTitle)}</h1>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="label">{tr(staffText.username)}</span>
            <input name="username" required autoComplete="username" autoCapitalize="none" dir="ltr" className="field" />
          </label>
          <label className="block">
            <span className="label">{tr(staffText.password)}</span>
            <input name="password" type="password" required autoComplete="current-password" dir="ltr" className="field" />
          </label>
          <div role="alert">
            {login.isError && <p className="rounded-lg bg-danger-wash px-4 py-3 font-medium text-danger">{tr(errorText[code])}</p>}
          </div>
          <Button type="submit" disabled={login.isPending} className="w-full">
            {tr(login.isPending ? staffText.signingIn : staffText.signIn)}
          </Button>
        </form>
        <p className="mt-8 text-sm text-muted">{tr(common.demoNotice)}</p>
      </main>
    </div>
  );
}
