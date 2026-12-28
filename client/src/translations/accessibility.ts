import type { NotificationType, WaitingArea } from '../../../shared/constants.ts';
import type { PatientVisit } from '../../../shared/types.ts';
import type { Utterance } from '../services/speech.ts';
import { common } from './common.ts';
import type { Lang, Text } from './i18n.tsx';
import { patientText, statusGuide } from './patient.ts';

export const a11yText = {
  turnOn: { ar: 'شاشة أكبر وأسهل مع صوت', en: 'Bigger, simpler screen with voice' },
  turnOff: { ar: 'العودة إلى العرض العادي', en: 'Back to the normal screen' },
  settings: { ar: 'إعدادات العرض والصوت', en: 'Display and voice settings' },
  simpleMode: { ar: 'العرض المبسّط', en: 'Simple screen' },
  textSize: { ar: 'حجم الخط', en: 'Text size' },
  sizeNormal: { ar: 'عادي', en: 'Normal' },
  sizeLarge: { ar: 'كبير', en: 'Large' },
  sizeHuge: { ar: 'كبير جدًا', en: 'Very large' },
  contrast: { ar: 'تباين عالٍ', en: 'High contrast' },
  voice: { ar: 'قراءة التحديثات بصوت', en: 'Read updates aloud' },
  on: { ar: 'مفعّل', en: 'On' },
  off: { ar: 'متوقف', en: 'Off' },
  listen: { ar: 'اسمع', en: 'Listen' },
  stop: { ar: 'إيقاف الصوت', en: 'Stop' },
  whatNow: { ar: 'ماذا أفعل الآن؟', en: 'What do I do now?' },
  noVoice: {
    ar: 'الصوت العربي غير متوفر على هذا الجهاز. اطلب من أي موظف أن يقرأ لك.',
    en: 'This device has no English voice. Ask any staff member to read it to you.',
  },
  voiceFailed: {
    ar: 'تعذّر تشغيل الصوت. ارفع صوت الجهاز وحاول مرة أخرى، أو اسأل أي موظف.',
    en: 'The voice could not play. Turn up the volume and try again, or ask any staff member.',
  },
  needHelp: { ar: 'أحتاج مساعدة', en: 'I need help' },
  needHelpHint: { ar: 'اعرض الشاشة على موظف', en: 'Show the screen to staff' },
  helpCard: { ar: 'أحتاج مساعدة من فضلك', en: 'I need help, please' },
  helpInstruction: { ar: 'اعرض هذه الشاشة على أقرب موظف. لا تُرسل هذه الشاشة أي رسالة.', en: 'Show this screen to the nearest staff member. It does not send a message.' },
  visitHint: { ar: 'أين وصلت؟', en: 'Where am I now?' },
} satisfies Record<string, Text>;

type Tr = (text: Text, params?: Record<string, string | number>) => string;

export function placeText(visit: PatientVisit, tr: Tr): string | null {
  if (visit.assignedRoom && (visit.status === 'called' || visit.status === 'in_examination')) return tr(common.room, { room: visit.assignedRoom });
  if (visit.waitingArea && !['additional_tests', 'completed'].includes(visit.status)) return tr(common.area, { area: visit.waitingArea satisfies WaitingArea });
  return null;
}

/** Everything the main screen says, in the order a person would explain it. */
export function statusSpeech(visit: PatientVisit, tr: Tr): string {
  const guide = statusGuide[visit.status];
  const place = placeText(visit, tr);
  return [tr(guide.title), place && `${tr(patientText.yourPlace)}: ${place}`, tr(guide.next)].filter(Boolean).join('. ');
}

/**
 * Recording that says exactly what `statusSpeech` says, or undefined when none does.
 * For example, "under examination" normally names a room, which no recording covers.
 */
export function statusClip(visit: PatientVisit, tr: Tr): string | undefined {
  if (placeText(visit, tr) === null) return visit.status === 'called' ? undefined : `status-${visit.status.replaceAll('_', '-')}`;
  if (visit.status === 'waiting') return `status-waiting-${visit.waitingArea}`;
  if (visit.status === 'called' && visit.assignedRoom) return `status-called-${visit.assignedRoom}`;
  return undefined;
}

/** Recording that says exactly what a notification says. */
export function notificationClip(type: NotificationType, message: string): string | undefined {
  if (type === 'report_acknowledged') return 'report-acknowledged';
  if (type === 'report_reviewed') return 'report-reviewed';
  const room = type === 'called' && /\d+/.exec(message)?.[0];
  return room ? `room-${room}` : undefined;
}

/** Said in both languages on the waiting-room screen. Without a voice, only the chime plays. */
export const callAnnouncement = (visitNumber: string, room: number): Record<Lang, Utterance> => ({
  ar: { lang: 'ar', text: `الزيارة رقم ${visitNumber}. يرجى التوجه إلى غرفة الفحص رقم ${room}.` },
  en: { lang: 'en', text: `Visit number ${visitNumber}. Please proceed to examination room ${room}.` },
});
