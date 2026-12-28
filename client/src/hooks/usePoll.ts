import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { POLL_INTERVAL_MS } from '../../../shared/constants.ts';
import { api, ApiError } from '../services/api.ts';
import { connectionState } from '../services/connection.ts';

type PollOptions = { enabled?: boolean; background?: boolean };

/** Refreshes every three seconds while the tab is visible, or always with `background`. */
export function usePoll<T>(key: readonly unknown[], path: string, { enabled = true, background = false }: PollOptions = {}) {
  return useQuery<T, ApiError>({
    queryKey: key,
    queryFn: () => api.get<T>(path),
    enabled,
    refetchInterval: POLL_INTERVAL_MS,
    refetchIntervalInBackground: background,
    placeholderData: keepPreviousData,
  });
}

/** Current time, refreshed often enough for "x minutes ago" labels. */
export function useNow(intervalMs = 5_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** How fresh the page is, judged by the query that has waited longest for an answer. */
export function useConnection(queries: UseQueryResult<unknown, ApiError>[]) {
  const now = useNow(1_000);
  const loaded = queries.filter((q) => q.dataUpdatedAt > 0);
  const oldest = Math.min(...loaded.map((q) => q.dataUpdatedAt));
  const state = connectionState({ failing: queries.some((q) => q.isError), sinceSuccessMs: loaded.length ? now - oldest : 0 });
  return { state, lastUpdate: loaded.length ? new Date(oldest).toISOString() : null };
}
