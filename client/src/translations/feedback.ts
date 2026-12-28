import type { FEEDBACK_CATEGORIES } from '../../../shared/constants.ts';
import type { Text } from './i18n.tsx';

export const feedbackText = {
  title: { ar: 'كيف كانت تجربتك اليوم؟', en: 'How was your experience today?' },
  note: { ar: 'التقييم اختياري، ولا نطلب أي معلومات طبية.', en: 'Rating is optional, and we do not ask for medical information.' },
  about: { ar: 'عن ماذا تقييمك؟ (اختياري)', en: 'What is your rating about? (optional)' },
  send: { ar: 'إرسال التقييم', en: 'Send rating' },
  sending: { ar: 'جارٍ الإرسال…', en: 'Sending…' },
  thanksTitle: { ar: 'وصل تقييمك. شكرًا لك', en: 'Your rating was received. Thank you' },
} satisfies Record<string, Text>;

/** Index 0 is one star. */
export const ratingLabels: Text[] = [
  { ar: 'سيئة جدًا', en: 'Very poor' },
  { ar: 'سيئة', en: 'Poor' },
  { ar: 'مقبولة', en: 'Fair' },
  { ar: 'جيدة', en: 'Good' },
  { ar: 'ممتازة', en: 'Excellent' },
];

export const categoryLabels: Record<(typeof FEEDBACK_CATEGORIES)[number], Text> = {
  communication: { ar: 'تواصل الطاقم', en: 'Staff communication' },
  clarity: { ar: 'وضوح المعلومات', en: 'Clear information' },
  accessibility: { ar: 'سهولة الاستخدام', en: 'Ease of use' },
  navigation: { ar: 'إيجاد الأماكن', en: 'Finding places' },
  overall: { ar: 'التجربة كلها', en: 'Overall visit' },
};
