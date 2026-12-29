import { FLOOR_PLANS, defaultPlaces } from '../../../shared/floor-plans.ts';
import { messages, REPORT_OFF_TEXT } from '../../../shared/messages.ts';
import type { PatientVisit, Place } from '../../../shared/types.ts';
import { a11yText, notificationClip, statusClip, statusSpeech } from './accessibility.ts';
import { feedbackText as f } from './feedback.ts';
import type { Lang, Text } from './i18n.tsx';
import { routeClip, routeText } from './map.ts';
import { patientText as p } from './patient.ts';

/**
 * Every recording and the exact words it says, using the original room names of the first hospital.
 * A recording plays only when these words match the message, so a renamed room is never announced wrongly.
 */
function buildScripts(lang: Lang): Record<string, string> {
  const tr = (text: Text, params?: Record<string, string | number>) => text[lang].replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? ''));
  const message = (m: { messageAr: string; messageEn: string }) => (lang === 'ar' ? m.messageAr : m.messageEn);
  const { rooms, waitingAreas } = defaultPlaces('hayat');
  const place = (p: (typeof rooms)[number]): Place => ({ id: 0, ...p });
  const visit = (change: Partial<PatientVisit>): PatientVisit => ({
    publicVisitNumber: '', status: 'waiting', waitingArea: null, assignedRoom: null, registeredAt: '', updatedAt: '', reportEnabled: true, feedbackGiven: false, serverTime: '', ...change,
  });
  const all: Record<string, string> = {};
  const visits = [
    visit({ status: 'registered' }), visit({ status: 'assessed' }), visit({}), ...waitingAreas.map((area) => visit({ waitingArea: place(area) })),
    ...rooms.map((room) => visit({ status: 'called', assignedRoom: place(room) })),
    visit({ status: 'in_examination' }), visit({ status: 'additional_tests' }), visit({ status: 'completed' }),
  ];
  for (const v of visits) all[statusClip(v, tr)!] = statusSpeech(v, tr);
  for (const { name } of rooms) {
    const words = message(messages.called(name));
    all[notificationClip('called', words)!] = words;
  }
  all['report-question'] = `${tr(p.confirmTitle)} ${tr(p.confirmBody)}`;
  all['report-sent'] = `${tr(p.sentTitle)}. ${tr(p.sentBody)}`;
  all['report-failed'] = `${tr(p.failedTitle)}. ${tr(p.failedBody)}`;
  all['report-acknowledged'] = message(messages.reportAcknowledged());
  all['report-reviewed'] = message(messages.reportReviewed());
  all['report-unconfirmed'] = `${tr(p.unconfirmedTitle)}. ${tr(p.unconfirmedBody)}`;
  all['report-off'] = tr(REPORT_OFF_TEXT);
  all['feedback-question'] = `${tr(f.title)} ${tr(f.note)}`;
  all['feedback-thanks'] = tr(f.thanksTitle);
  for (const area of waitingAreas) for (const room of rooms) all[routeClip(area.mapKey, room.mapKey)!] = routeText(FLOOR_PLANS.hayat, area.mapKey, room.mapKey, tr);
  all.help = tr(a11yText.helpCard);
  return all;
}

const built: Partial<Record<Lang, Record<string, string>>> = {};
export const recordingScripts = (lang: Lang) => (built[lang] ??= buildScripts(lang));
