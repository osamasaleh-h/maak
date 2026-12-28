import type { HospitalStatus } from '../../../shared/constants.ts';
import type { FloorPlanId } from '../../../shared/floor-plans.ts';
import type { Text } from './i18n.tsx';

export const superText = {
  title: { ar: 'إدارة المستشفيات', en: 'Hospitals' },
  note: { ar: 'أعداد فقط. لا تعرض هذه الصفحة زيارات المرضى أو بلاغاتهم.', en: 'Totals only. This page never shows patient visits or reports.' },
  register: { ar: 'تسجيل مستشفى', en: 'Register a hospital' },
  status: { ar: 'الحالة', en: 'Status' },
  statusNote: { ar: 'تغيير الحالة لا يوقف الزيارات المفتوحة. المستشفى الموقوف لا يسجّل زيارات جديدة.', en: 'Changing the status never interrupts open visits. An inactive hospital cannot register new ones.' },
  visits: { ar: 'كل الزيارات', en: 'All visits' },
  openVisits: { ar: 'زيارات مفتوحة', en: 'Open visits' },
  staff: { ar: 'حسابات الطاقم', en: 'Staff accounts' },
  rooms: { ar: 'غرف مفعّلة', en: 'Open rooms' },
  display: { ar: 'شاشة الانتظار', en: 'Waiting display' },
  nameAr: { ar: 'اسم المستشفى بالعربية', en: 'Arabic name' },
  nameEn: { ar: 'اسم المستشفى بالإنجليزية', en: 'English name' },
  code: { ar: 'الرمز', en: 'Code' },
  codeHint: { ar: 'أحرف إنجليزية صغيرة وأرقام، مثل amal. يظهر في عنوان شاشة الانتظار ولا يتغير.', en: 'Small letters and numbers, such as amal. Used in the display address and cannot change.' },
  floorPlan: { ar: 'مخطط الطابق', en: 'Floor plan' },
  admin: { ar: 'حساب المدير', en: 'Administrator account' },
  nurse: { ar: 'حساب أول ممرض', en: 'First nurse account' },
  username: { ar: 'اسم المستخدم', en: 'Username' },
  usernameHint: { ar: '3 أحرف على الأقل: أحرف إنجليزية صغيرة أو أرقام.', en: 'At least 3 small letters or numbers.' },
  password: { ar: 'كلمة المرور', en: 'Password' },
  passwordHint: { ar: '10 أحرف على الأقل. احفظها الآن، فلن تظهر مرة أخرى.', en: 'At least 10 characters. Save it now; it is never shown again.' },
  fictional: { ar: 'مستشفيات خيالية فقط.', en: 'Fictional hospitals only.' },
  registered: { ar: 'تم تسجيل المستشفى، وحساباته جاهزة للدخول.', en: 'The hospital is registered and its accounts can sign in.' },
  saved: { ar: 'تم الحفظ', en: 'Saved' },
} satisfies Record<string, Text>;

export const hospitalStatusLabels: Record<HospitalStatus, Text> = {
  trial: { ar: 'تجريبي', en: 'Trial' },
  active: { ar: 'فعّال', en: 'Active' },
  inactive: { ar: 'موقوف', en: 'Inactive' },
};

export const floorPlanLabels: Record<FloorPlanId, Text> = {
  hayat: { ar: 'منطقتا انتظار و3 غرف فحص', en: 'Two waiting areas and 3 examination rooms' },
  noor: { ar: 'صالة انتظار واحدة و3 غرف فحص', en: 'One waiting hall and 3 examination rooms' },
};
