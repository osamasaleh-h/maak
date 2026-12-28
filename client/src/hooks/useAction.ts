import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../services/api.ts';
import { errorText } from '../translations/common.ts';
import { useToast } from '../components/common/Toast.tsx';
import { useI18n } from '../translations/i18n.tsx';

type Action<T> = { run: () => Promise<T>; success?: string; onDone?: (result: T) => void };

/** Runs a staff action, refreshes every dashboard query, and reports the outcome. */
export function useAction() {
  const client = useQueryClient();
  const toast = useToast();
  const { tr } = useI18n();
  const mutation = useMutation({
    mutationFn: async (action: Action<any>) => ({ action, result: await action.run() }),
    onSuccess: ({ action, result }) => {
      if (action.success) toast(action.success);
      action.onDone?.(result);
    },
    onError: (error) => toast(tr(errorText[error instanceof ApiError ? error.code : 'INTERNAL']), 'error'),
    onSettled: () => client.invalidateQueries({ predicate: ({ queryKey }) => ['nurse', 'admin', 'super-admin'].includes(String(queryKey[0])) }),
  });
  return { act: <T,>(action: Action<T>) => mutation.mutate(action), busy: mutation.isPending };
}
