import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { POLL_INTERVAL_MS } from '../../../shared/constants.ts';
import { api, ApiError } from '../services/api.ts';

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

/** Offline when the last refresh failed, or when data is older than several missed refreshes. */
export function useConnection(queries: UseQueryResult<unknown, ApiError>[]) {
  const now = useNow();
  const loaded = queries.filter((q) => q.dataUpdatedAt > 0);
  const oldest = Math.min(...loaded.map((q) => q.dataUpdatedAt));
  const offline = queries.some((q) => q.isError) || (loaded.length > 0 && now - oldest > 15_000);
  return { offline, lastUpdate: loaded.length ? new Date(oldest).toISOString() : null };
}
