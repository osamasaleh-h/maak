import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import type { Analytics } from '../../../shared/types.ts';
import { BarList, HourChart } from '../components/admin/charts.tsx';
import { HospitalSettings } from '../components/admin/HospitalSettings.tsx';
import { StaffShell } from '../components/common/StaffShell.tsx';
import { useToast } from '../components/common/Toast.tsx';
import { Button, ConnectionBanner, Dialog, Loading } from '../components/common/ui.tsx';
import { usePoll } from '../hooks/usePoll.ts';
import { api, ApiError } from '../services/api.ts';
import { adminText as a } from '../translations/admin.ts';
import { alertLabels, common, errorText, statusLabels } from '../translations/common.ts';
import { useI18n } from '../translations/i18n.tsx';
import { staffText } from '../translations/staff.ts';

function Tile({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="card flex flex-col p-4 sm:p-5">
      <dt className="font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
      {note && <dd className="mt-1 text-sm text-muted">{note}</dd>}
    </div>
  );
}

function Overview() {
  const { tr, lang, duration } = useI18n();
  const query = usePoll<Analytics>(['admin', 'analytics'], '/admin/analytics');
  const data = query.data;
  if (!data) return query.isError ? <p role="alert" className="card p-5 text-danger">{tr(errorText[query.error.code])}</p> : <Loading />;
  const none = tr(a.noData);
  const day = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { dateStyle: 'long' });
  const precise = (seconds: number) => tr(a.minutes, { m: Math.floor(Math.round(seconds) / 60), s: Math.round(seconds) % 60 });
  const { waitSeconds: wait, acknowledgmentSeconds: ack, satisfaction } = data;
  return (
    <>
      <ConnectionBanner queries={[query]} />
      <p className="flex items-start gap-3 rounded-xl bg-amber-wash p-4 font-medium text-amber-deep">
        <FlaskConical aria-hidden size={22} className="mt-0.5 shrink-0" /> {tr(a.synthetic)}
      </p>
      <div>
        <h2 className="text-2xl font-bold">{tr(a.heading)}</h2>
        <p className="text-muted">{data.period.from ? tr(a.period, { from: day.format(new Date(data.period.from)) }) : tr(a.noVisits)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <Tile label={tr(a.totalVisits)} value={data.totalVisits} />
        <Tile label={tr(a.waitingNow)} value={data.waitingNow} />
        <Tile label={tr(a.pendingReports)} value={data.pendingReports} />
        <Tile label={tr(a.averageWait)} value={wait.average === null ? none : duration(Math.round(wait.average / 60) * 60_000)} note={tr(a.waitNote, { n: wait.count })} />
        <Tile label={tr(a.averageAck)} value={ack.average === null ? none : precise(ack.average)} note={tr(a.ackNote, { n: ack.count })} />
        <Tile label={tr(a.satisfaction)} value={satisfaction.average === null ? none : satisfaction.average.toFixed(1)} note={tr(a.ratingNote, { n: satisfaction.count })} />
      </dl>
      <HourChart counts={data.visitsByHour} />
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList title={tr(a.visitStatus)} rows={data.visitStatuses.map(({ status, count }) => ({ label: tr(statusLabels[status]), count }))} />
        <BarList title={tr(a.reportStatus)} rows={data.reportStatuses.map(({ status, count }) => ({ label: tr(alertLabels[status]), count }))} />
      </div>
    </>
  );
}

export function AdminDashboard() {
  const { tr } = useI18n();
  const toast = useToast();
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const reset = useMutation({
    mutationFn: () => api.post('/admin/demo-reset'),
    onSuccess: () => {
      toast(tr(staffText.resetDone));
      setConfirming(false);
      void client.invalidateQueries();
    },
    onError: (error) => toast(tr(errorText[error instanceof ApiError ? error.code : 'INTERNAL']), 'error'),
  });
  return (
    <StaffShell role="admin" title={staffText.adminTitle}>
      <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        <Overview />
        <HospitalSettings />
        <section className="card p-6">
          <h2 className="text-lg font-bold">{tr(staffText.resetTitle)}</h2>
          <p className="mt-1 mb-5 text-muted">{tr(staffText.resetBody)}</p>
          <Button variant="dangerOutline" onClick={() => setConfirming(true)}>{tr(staffText.resetButton)}</Button>
        </section>
      </main>
      {confirming && (
        <Dialog title={tr(staffText.resetConfirm)} onClose={() => setConfirming(false)}>
          <p className="mb-6">{tr(staffText.resetBody)}</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="danger" disabled={reset.isPending} onClick={() => reset.mutate()}>{tr(staffText.resetButton)}</Button>
            <Button variant="outline" onClick={() => setConfirming(false)}>{tr(common.cancel)}</Button>
          </div>
        </Dialog>
      )}
    </StaffShell>
  );
}
