import { Monitor, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { HOSPITAL_STATUSES } from '../../../shared/constants.ts';
import { FLOOR_PLAN_IDS } from '../../../shared/floor-plans.ts';
import type { HospitalSummary } from '../../../shared/types.ts';
import { StaffShell } from '../components/common/StaffShell.tsx';
import { Button, ConnectionBanner, Dialog, Loading } from '../components/common/ui.tsx';
import { useAction } from '../hooks/useAction.ts';
import { usePoll } from '../hooks/usePoll.ts';
import { api } from '../services/api.ts';
import { common } from '../translations/common.ts';
import { useI18n } from '../translations/i18n.tsx';
import { floorPlanLabels, hospitalStatusLabels, superText as s } from '../translations/super-admin.ts';

export function SuperAdmin() {
  return (
    <StaffShell role="super_admin" title={s.title}>
      <Hospitals />
    </StaffShell>
  );
}

function Hospitals() {
  const { tr } = useI18n();
  const [registering, setRegistering] = useState(false);
  const query = usePoll<HospitalSummary[]>(['super-admin', 'hospitals'], '/super-admin/hospitals');
  return (
    <>
      <ConnectionBanner queries={[query]} />
      <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">{tr(s.title)}</h2>
            <p className="text-muted">{tr(s.note)}</p>
          </div>
          <Button size="lg" onClick={() => setRegistering(true)}><Plus aria-hidden size={20} /> {tr(s.register)}</Button>
        </div>
        {!query.data ? <Loading /> : (
          <ul className="space-y-4">{query.data.map((hospital) => <HospitalCard key={hospital.id} hospital={hospital} />)}</ul>
        )}
        <p className="text-muted">{tr(s.statusNote)}</p>
        <p className="text-center text-sm text-muted">{tr(common.demoNotice)}</p>
      </main>
      {registering && <RegisterDialog onClose={() => setRegistering(false)} />}
    </>
  );
}

function HospitalCard({ hospital }: { hospital: HospitalSummary }) {
  const { tr, lang } = useI18n();
  const { act, busy } = useAction();
  const { id, code, name, status, totals } = hospital;
  const other = lang === 'ar' ? 'en' : 'ar';
  const numbers = [[s.visits, totals.visits], [s.openVisits, totals.openVisits], [s.staff, totals.staff], [s.rooms, totals.rooms]] as const;
  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-lg font-bold break-words">{tr(name)}</h3>
          <p className="text-muted"><bdi lang={other}>{name[other]}</bdi> · <bdi dir="ltr">{code}</bdi></p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <a href={`/display/${code}`} target="_blank" className="inline-flex h-11 items-center gap-2 rounded-lg border border-line px-4 font-semibold hover:bg-surface">
            <Monitor aria-hidden size={18} /> {tr(s.display)}
          </a>
          <label>
            <span className="label">{tr(s.status)}</span>
            <select className="field" value={status} disabled={busy} onChange={(e) => act({ run: () => api.patch(`/super-admin/hospitals/${id}/status`, { status: e.target.value }), success: tr(s.saved) })}>
              {HOSPITAL_STATUSES.map((option) => <option key={option} value={option}>{tr(hospitalStatusLabels[option])}</option>)}
            </select>
          </label>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
        {numbers.map(([label, value]) => (
          <div key={label.en}><dt className="text-sm text-muted">{tr(label)}</dt><dd className="text-2xl font-bold tabular-nums">{value}</dd></div>
        ))}
      </dl>
    </li>
  );
}

function RegisterDialog({ onClose }: { onClose: () => void }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name));
    const account = (role: 'admin' | 'nurse') => ({ username: text(`${role}Username`), password: text(`${role}Password`) });
    const body = { nameAr: text('nameAr'), nameEn: text('nameEn'), code: text('code'), floorPlan: text('floorPlan'), admin: account('admin'), nurse: account('nurse') };
    act({ run: () => api.post('/super-admin/hospitals', body), success: tr(s.registered), onDone: onClose });
  };
  return (
    <Dialog title={tr(s.register)} onClose={onClose}>
      <form onSubmit={submit} autoComplete="off" className="space-y-4">
        <p className="font-medium text-amber-deep">{tr(s.fictional)}</p>
        <label className="block"><span className="label">{tr(s.nameAr)}</span><input name="nameAr" lang="ar" dir="rtl" required minLength={3} maxLength={60} className="field" /></label>
        <label className="block"><span className="label">{tr(s.nameEn)}</span><input name="nameEn" lang="en" dir="ltr" required minLength={3} maxLength={60} className="field" /></label>
        <label className="block">
          <span className="label">{tr(s.code)}</span>
          <input name="code" dir="ltr" required pattern="[a-z0-9\-]{2,20}" title={tr(s.codeHint)} autoCapitalize="none" spellCheck={false} className="field" />
          <span className="mt-1 block text-sm text-muted">{tr(s.codeHint)}</span>
        </label>
        <label className="block">
          <span className="label">{tr(s.floorPlan)}</span>
          <select name="floorPlan" className="field">{FLOOR_PLAN_IDS.map((plan) => <option key={plan} value={plan}>{tr(floorPlanLabels[plan])}</option>)}</select>
        </label>
        {(['admin', 'nurse'] as const).map((role) => (
          <fieldset key={role} className="space-y-3 rounded-xl border border-line p-4">
            <legend className="px-1 font-bold">{tr(s[role])}</legend>
            <label className="block"><span className="label">{tr(s.username)}</span><input name={`${role}Username`} dir="ltr" required pattern="[a-z0-9][a-z0-9._\-]{2,29}" title={tr(s.usernameHint)} autoCapitalize="none" autoComplete="off" spellCheck={false} className="field" /></label>
            <label className="block">
              <span className="label">{tr(s.password)}</span>
              <input name={`${role}Password`} type="password" dir="ltr" required minLength={10} maxLength={100} autoComplete="new-password" className="field" />
              <span className="mt-1 block text-sm text-muted">{tr(s.passwordHint)}</span>
            </label>
          </fieldset>
        ))}
        <Button type="submit" size="lg" disabled={busy} className="w-full">{tr(s.register)}</Button>
      </form>
    </Dialog>
  );
}
