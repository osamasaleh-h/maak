import type { Text } from './i18n.tsx';

export const displayText = {
  title: { ar: 'شاشة الانتظار', en: 'Waiting-room display' },
  proceed: { ar: 'يرجى التوجه الآن', en: 'Please proceed now' },
  unknownTitle: { ar: 'هذه الشاشة غير موجودة', en: 'This display was not found' },
  unknownBody: { ar: 'تأكد من عنوان الصفحة أو اسأل إدارة المستشفى.', en: 'Check the page address or ask the hospital administrator.' },
  noCall: { ar: 'لا يوجد نداء حاليًا', en: 'No current call' },
  recent: { ar: 'نداءات سابقة', en: 'Earlier calls' },
  help: { ar: 'لا يلزمك هاتف. راقب رقمك على الشاشة واستمع لنداء الطاقم.', en: 'No phone needed. Watch for your number and listen for staff.' },
  updated: { ar: 'آخر تحديث {time}', en: 'Updated {time}' },
  offline: { ar: 'انقطع الاتصال. قد تكون الأرقام قديمة، يرجى سؤال الطاقم.', en: 'Connection lost. Numbers may be out of date, please ask staff.' },
  enableAudio: { ar: 'تفعيل النداء الصوتي', en: 'Enable audio announcements' },
  audioOn: { ar: 'النداء الصوتي مفعّل', en: 'Audio is on' },
  audioReady: { ar: 'تم تفعيل النداء الصوتي.', en: 'Audio announcements are on.' },
  noVoice: { ar: 'لا يوجد صوت لهذه اللغات على هذا الجهاز: {languages}. سيُسمع التنبيه فقط.', en: 'This device has no voice for: {languages}. Only the chime will play.' },
  arabic: { ar: 'العربية', en: 'Arabic' },
  english: { ar: 'الإنجليزية', en: 'English' },
  fullscreen: { ar: 'ملء الشاشة', en: 'Full screen' },
} satisfies Record<string, Text>;
