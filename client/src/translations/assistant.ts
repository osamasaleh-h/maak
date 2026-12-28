import { roomLocation, waitingAreaLocation, locationById, type LocationId } from '../../../shared/hospital.ts';
import type { PatientVisit } from '../../../shared/types.ts';
import type { Match, Topic } from '../services/assistant.ts';
import { statusClip, statusSpeech } from './accessibility.ts';
import type { Text } from './i18n.tsx';
import { patientText as p, statusGuide } from './patient.ts';

export const assistantText = {
  tab: { ar: 'المساعد', en: 'Questions' },
  title: { ar: 'المساعد الإداري', en: 'Visit questions' },
  tileHint: { ar: 'أسئلة عن زيارتك', en: 'Questions about your visit' },
  notAi: {
    ar: 'إجابات جاهزة، وليست ذكاءً اصطناعيًا. لا يجيب عن أسئلة طبية، ولا يحفظ سؤالك أو يرسله.',
    en: 'Ready-made answers, not AI. It does not answer medical questions, and does not save or send what you ask.',
  },
  choose: { ar: 'اضغط على سؤال', en: 'Tap a question' },
  other: { ar: 'سؤال آخر', en: 'Another question' },
  typeHere: { ar: 'اكتب سؤالك (اختياري)', en: 'Type your question (optional)' },
  ask: { ar: 'اسأل', en: 'Ask' },
  showOnMap: { ar: 'أرني الطريق على الخريطة', en: 'Show me the way on the map' },
  pickPlace: { ar: 'اختر المكان لترى الطريق على الخريطة.', en: 'Choose a place to see the way on the map.' },
  notCalled: {
    ar: 'لم يتم نداؤك الآن. عند ندائك سيظهر رقم الغرفة على هذا الهاتف، ويمكنك فتح الطريق إليها. انتبه أيضًا لنداء الطاقم.',
    en: 'You are not being called now. When you are, the room number appears on this phone and you can open the way to it. Listen for staff calling too.',
  },
  goToRoom: { ar: 'تم نداؤك. توجّه الآن إلى غرفة الفحص {room}.', en: 'You have been called. Go to Examination Room {room} now.' },
  waitIn: { ar: 'مكان انتظارك: منطقة الانتظار {area}.', en: 'Your waiting place: Waiting Area {area}.' },
  contact: {
    ar: 'نادِ أقرب موظف، أو توجّه إلى الاستقبال. إذا تغيّرت حالتك، تحدّث مع أقرب موظف فورًا.',
    en: 'Call out to the nearest staff member, or go to reception. If your condition has changed, speak to the nearest staff member immediately.',
  },
  medical: {
    ar: 'هذا السؤال يجيب عنه الطاقم الطبي فقط. تحدّث مع أقرب موظف الآن.',
    en: 'Only medical staff can answer this. Speak to the nearest staff member now.',
  },
  unknown: {
    ar: 'لا توجد إجابة جاهزة لهذا السؤال. اسأل أقرب موظف، أو اختر سؤالًا من القائمة.',
    en: 'There is no ready answer to this question. Ask the nearest staff member, or choose a question from the list.',
  },
} satisfies Record<string, Text>;

export const questions: Record<Topic, Text> = {
  stage: { ar: 'أين وصلت في زيارتي؟', en: 'What stage is my visit at?' },
  place: { ar: 'أين أنتظر؟', en: 'Where do I wait?' },
  called: { ar: 'أين أذهب عند ندائي؟', en: 'Where do I go when I am called?' },
  locations: { ar: 'كيف أصل إلى مكان في المستشفى؟', en: 'How do I find a place in the hospital?' },
  contact: { ar: 'كيف أتحدث مع الطاقم؟', en: 'How do I contact staff?' },
  order: p.orderTitle,
  medical: { ar: 'لدي سؤال عن صحتي', en: 'I have a question about my health' },
};

type Tr = (text: Text, params?: Record<string, string | number>) => string;
/** `usesVisit` marks answers that go out of date with the connection. `report` offers the report button. */
export type Answer = { text: string; clip?: string; goTo?: LocationId; places?: boolean; report?: boolean; usesVisit?: boolean };

/** Every answer is fixed wording plus the patient's own visit data. */
export function answerFor(match: Match, visit: PatientVisit, tr: Tr): Answer {
  const { status, assignedRoom, waitingArea } = visit;
  const guide = `${tr(statusGuide[status].title)}. ${tr(statusGuide[status].next)}`;
  const calledTo = status === 'called' && assignedRoom ? { text: tr(assistantText.goToRoom, { room: assignedRoom }), goTo: roomLocation(assignedRoom), usesVisit: true } : null;
  const report = status !== 'completed';
  switch (match.topic) {
    case 'stage': return { text: statusSpeech(visit, tr), clip: statusClip(visit, tr), usesVisit: true };
    case 'place':
      if (calledTo) return calledTo;
      if (!['registered', 'assessed', 'waiting'].includes(status)) return { text: guide, usesVisit: true };
      return waitingArea
        ? { text: tr(assistantText.waitIn, { area: waitingArea }), goTo: waitingAreaLocation(waitingArea), usesVisit: true }
        : { text: tr(p.noPlace), usesVisit: true };
    case 'called':
      if (calledTo) return calledTo;
      return { text: ['registered', 'assessed', 'waiting'].includes(status) ? tr(assistantText.notCalled) : guide, usesVisit: true };
    case 'locations': return { text: tr(assistantText.pickPlace), places: true };
    case 'location': return { text: `${tr(locationById(match.id).name)}.`, goTo: match.id };
    case 'contact': return { text: tr(assistantText.contact), goTo: 'reception', report };
    case 'order': return { text: tr(p.orderBody) };
    case 'medical': return { text: tr(assistantText.medical), report };
    case 'unknown': return { text: tr(assistantText.unknown) };
  }
}
