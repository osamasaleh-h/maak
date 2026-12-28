import type { Text } from './i18n.tsx';

export const settingsText = {
  title: { ar: 'إعدادات المستشفى', en: 'Hospital settings' },
  note: { ar: 'تظهر التغييرات خلال ثوانٍ عند التمريض والمرضى وعلى شاشة الانتظار.', en: 'Changes appear within seconds for nurses, patients and the waiting display.' },
  rooms: { ar: 'غرف الفحص', en: 'Rooms' },
  areas: { ar: 'مناطق الانتظار', en: 'Waiting areas' },
  nameAr: { ar: 'الاسم بالعربية', en: 'Arabic name' },
  nameEn: { ar: 'الاسم بالإنجليزية', en: 'English name' },
  rename: { ar: 'تغيير الاسم', en: 'Rename' },
  add: { ar: 'إضافة', en: 'Add' },
  addRoom: { ar: 'غرفة جديدة', en: 'New room' },
  addArea: { ar: 'منطقة انتظار جديدة', en: 'New waiting area' },
  deactivate: { ar: 'إيقاف', en: 'Close' },
  activate: { ar: 'تفعيل', en: 'Open again' },
  closed: { ar: 'متوقف', en: 'Closed' },
  notOnMap: { ar: 'ليس على الخريطة. سيُطلب من المريض سؤال الطاقم عن الطريق.', en: 'Not on the map. Patients are told to ask staff for the way.' },
  contact: { ar: 'كيف يتواصل المريض مع الطاقم', en: 'How patients reach staff' },
  contactNote: { ar: 'يظهر هذا النص في المساعد عند سؤال «كيف أتحدث مع الطاقم؟».', en: 'Shown by the assistant when a patient asks how to contact staff.' },
  contactAr: { ar: 'النص بالعربية', en: 'Arabic text' },
  contactEn: { ar: 'النص بالإنجليزية', en: 'English text' },
  saved: { ar: 'تم الحفظ', en: 'Saved' },
} satisfies Record<string, Text>;
