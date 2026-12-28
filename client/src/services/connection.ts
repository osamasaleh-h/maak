export type ConnectionState = 'connected' | 'reconnecting' | 'offline';
/** Three missed refreshes. Also longer than a request may take, so a hanging network is noticed. */
export const OFFLINE_AFTER_MS = 10_000;

/**
 * Judged only by answers from our server. navigator.onLine is ignored: it stays true on Wi-Fi that leads
 * nowhere, and false on a hospital network that works without internet.
 */
export function connectionState({ failing, sinceSuccessMs }: { failing: boolean; sinceSuccessMs: number }): ConnectionState {
  const late = sinceSuccessMs >= OFFLINE_AFTER_MS;
  if (failing) return late ? 'offline' : 'reconnecting';
  // Late without a failure: the phone was asleep, or an answer is still on its way.
  return late ? 'reconnecting' : 'connected';
}
