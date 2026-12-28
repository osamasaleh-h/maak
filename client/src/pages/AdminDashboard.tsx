import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StaffShell } from '../components/common/StaffShell.tsx';
import { useToast } from '../components/common/Toast.tsx';
import { Button, Dialog } from '../components/common/ui.tsx';
import { api, ApiError } from '../services/api.ts';
import { common, errorText } from '../translations/common.ts';
import { useI18n } from '../translations/i18n.tsx';
import { staffText } from '../translations/staff.ts';

/** Demo controls only for now. Analytics are planned for Phase 3. */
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
      <main className="mx-auto max-w-2xl p-6">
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
