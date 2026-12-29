import { inSentence, type Name } from './naming.ts';

type Message = { messageAr: string; messageEn: string };
/** What a patient is told to do when called. Also built again from the current name while the call is active. */
export const callText = (room: Name): Name => ({
  ar: `يرجى التوجه إلى ${inSentence(room).ar}.`,
  en: `Please proceed to ${inSentence(room).en}.`,
});

/** Shown in place of the report button when a nurse turned it off, and when the server refuses a report for that reason. */
export const REPORT_OFF_TEXT: Name = {
  ar: 'إذا تغيّرت حالتك، تحدّث مع أقرب موظف فورًا',
  en: 'If your condition changes, speak to the nearest staff member immediately',
};

/** Notification wording. Stored as written, so later renaming does not change what the patient was told. */
export const messages = {
  called: (room: Name): Message => ({ messageAr: callText(room).ar, messageEn: callText(room).en }),
  areaChanged: (area: Name): Message => ({
    messageAr: `تم تغيير مكان انتظارك إلى ${area.ar}.`,
    messageEn: `Your waiting place is now ${area.en}.`,
  }),
  reportAcknowledged: (): Message => ({
    messageAr: 'أكّد الطاقم استلام بلاغك. هذا التأكيد ليس تقييمًا طبيًا.',
    messageEn: 'Staff confirmed they received your report. This is not a medical assessment.',
  }),
  reportReviewed: (): Message => ({
    messageAr: 'سجّل أحد أفراد الطاقم أن بلاغك تمت مراجعته.',
    messageEn: 'A staff member marked your report as reviewed.',
  }),
};
