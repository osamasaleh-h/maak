import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PatientNotification } from '../../../shared/types.ts';
import { announceCall, isSpeaking, speak, stopSpeaking, subscribeSpeaking, type SpeechOutcome } from '../services/speech.ts';
import { notificationClip } from '../translations/accessibility.ts';
import { useI18n } from '../translations/i18n.tsx';

/** Speaks in the current language and remembers why it could not, so the page can say so. */
export function useSpeech() {
  const { lang } = useI18n();
  const speaking = useSyncExternalStore(subscribeSpeaking, isSpeaking);
  const [problem, setProblem] = useState<SpeechOutcome | null>(null);
  const say = useCallback(async (text: string, clip?: string) => {
    setProblem(null);
    const outcome = await speak({ text, lang, clip });
    setProblem(outcome === 'done' || outcome === 'stopped' ? null : outcome);
  }, [lang]);
  return { say, stop: stopSpeaking, speaking, problem };
}

/** Reads each new notification once. Those already there when the page opened stay silent. */
export function useNotificationVoice(notifications: PatientNotification[] | undefined, enabled: boolean) {
  const { lang } = useI18n();
  const lastId = useRef<number | null>(null);
  useEffect(() => {
    if (!notifications) return;
    const newest = Math.max(0, ...notifications.map((n) => n.id));
    const previous = lastId.current;
    lastId.current = newest;
    if (previous === null) return;
    const fresh = notifications.filter((n) => n.id > previous).sort((a, b) => a.id - b.id);
    if (fresh.length === 0) return;
    const parts = fresh.map((n) => {
      const text = lang === 'ar' ? n.messageAr : n.messageEn;
      return { text, lang, clip: notificationClip(n.type, text) };
    });
    // The chime marks a call even when voice is off.
    if (fresh.some((n) => n.type === 'called')) void announceCall(enabled ? parts : []);
    else if (enabled) void speak(parts);
  }, [notifications, enabled, lang]);
}
