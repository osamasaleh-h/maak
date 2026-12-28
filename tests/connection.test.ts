import { describe, expect, it } from 'vitest';
import { connectionState, OFFLINE_AFTER_MS } from '../client/src/services/connection.ts';

describe('connection state', () => {
  const after = (sinceSuccessMs: number, failing: boolean) => connectionState({ failing, sinceSuccessMs });

  it('goes from connected to reconnecting to offline as refreshes keep failing', () => {
    expect([after(3_000, false), after(3_000, true), after(9_000, true), after(OFFLINE_AFTER_MS, true)]).toEqual(['connected', 'reconnecting', 'reconnecting', 'offline']);
  });

  it('returns to connected with the first successful answer', () => {
    expect(after(0, false)).toBe('connected');
  });

  it('does not claim to be offline when the phone was only asleep', () => {
    expect(after(600_000, false)).toBe('reconnecting');
  });
});
