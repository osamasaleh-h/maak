import type { AlertStatus, VisitStatus } from '../../../shared/constants.ts';
import type { ErrorCode } from '../../../shared/types.ts';
import { REPORT_OFF_TEXT } from '../../../shared/messages.ts';
import type { Text } from './i18n.tsx';

export const common = {
  brand: { ar: 'معك', en: "Ma'ak" },
  tagline: { ar: 'لأن كل مريض يستحق أن يعرف ما يحدث.', en: 'Clarity. Communication. Care for Everyone.' },
  demoNotice: { ar: 'نموذج تجريبي ببيانات خيالية', en: 'Demonstration prototype with fictional data' },
  loading: { ar: 'جارٍ التحميل…', en: 'Loading…' },
  retry: { ar: 'إعادة المحاولة', en: 'Try again' },
  cancel: { ar: 'إلغاء', en: 'Cancel' },
  close: { ar: 'إغلاق', en: 'Close' },
  save: { ar: 'حفظ', en: 'Save' },
  staffLogin: { ar: 'دخول الطاقم', en: 'Staff sign in' },
  logout: { ar: 'خروج', en: 'Sign out' },
  live: { ar: 'متصل', en: 'Live' },
  offline: { ar: 'انقطع الاتصال. قد تكون المعلومات أدناه قديمة.', en: 'Connection lost. The information below may be out of date.' },
  offlineSince: { ar: 'آخر تحديث ناجح: {time}', en: 'Last successful update: {time}' },
  /** Only for old history entries, from before places had names of their own. */
  area: { ar: 'منطقة الانتظار {area}', en: 'Waiting Area {area}' },
  room: { ar: 'غرفة الفحص {room}', en: 'Examination Room {room}' },
  notFound: { ar: 'الصفحة غير موجودة', en: 'Page not found' },
  home: { ar: 'الصفحة الرئيسية', en: 'Home page' },
} satisfies Record<string, Text>;

export const statusLabels: Record<VisitStatus, Text> = {
  registered: { ar: 'تم التسجيل', en: 'Registered' },
  assessed: { ar: 'تم التقييم الأولي', en: 'Initial assessment done' },
  waiting: { ar: 'في انتظار الطاقم', en: 'Waiting for staff' },
  called: { ar: 'تم النداء', en: 'Called' },
  in_examination: { ar: 'قيد الفحص', en: 'Under examination' },
  additional_tests: { ar: 'فحوصات إضافية', en: 'Additional tests' },
  completed: { ar: 'اكتملت الزيارة', en: 'Visit completed' },
};

export const alertLabels: Record<AlertStatus, Text> = {
  submitted: { ar: 'تم إرسال البلاغ', en: 'Submitted' },
  acknowledged: { ar: 'تم تأكيد الاستلام', en: 'Acknowledged' },
  under_review: { ar: 'قيد المراجعة', en: 'Under Review' },
  reviewed: { ar: 'تمت المراجعة', en: 'Reviewed' },
};

export const errorText: Record<ErrorCode | 'NETWORK', Text> = {
  NETWORK: { ar: 'تعذّر الاتصال بالخادم. تحقق من الشبكة ثم حاول مرة أخرى.', en: 'Could not reach the server. Check the network and try again.' },
  VALIDATION: { ar: 'البيانات المدخلة غير صحيحة.', en: 'Some of the information entered is not valid.' },
  UNAUTHENTICATED: { ar: 'انتهت الجلسة. سجّل الدخول مرة أخرى.', en: 'Your session ended. Sign in again.' },
  INVALID_CREDENTIALS: { ar: 'اسم المستخدم أو كلمة المرور غير صحيحة.', en: 'Wrong username or password.' },
  FORBIDDEN: { ar: 'حسابك لا يملك صلاحية هذا الإجراء.', en: 'Your account cannot do this.' },
  CSRF: { ar: 'رُفض الطلب. حدّث الصفحة ثم حاول مرة أخرى.', en: 'The request was refused. Reload the page and try again.' },
  NOT_FOUND: { ar: 'العنصر المطلوب غير موجود.', en: 'That item no longer exists.' },
  RATE_LIMITED: { ar: 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.', en: 'Too many attempts. Wait a little and try again.' },
  TOKEN_INVALID: { ar: 'رمز الزيارة غير صالح.', en: 'This visit code is not valid.' },
  TOKEN_EXPIRED: { ar: 'انتهت صلاحية رمز الزيارة.', en: 'This visit code has expired.' },
  VISIT_COMPLETED: { ar: 'هذه الزيارة مكتملة ولا يمكن تعديلها.', en: 'This visit is completed and can no longer change.' },
  NOT_CALLED: { ar: 'هذا المريض ليس في حالة نداء الآن.', en: 'This patient is not currently called.' },
  VISIT_NOT_COMPLETED: { ar: 'يمكنك التقييم بعد انتهاء الزيارة.', en: 'You can rate the visit once it is completed.' },
  FEEDBACK_EXISTS: { ar: 'وصل تقييم هذه الزيارة من قبل.', en: 'This visit was already rated.' },
  OPEN_REPORTS: { ar: 'راجع بلاغات تغيّر الحالة المفتوحة قبل إنهاء الزيارة.', en: 'Review the open condition reports before completing this visit.' },
  REPORT_COOLDOWN: { ar: 'وصل بلاغك السابق إلى الطاقم قبل لحظات.', en: 'Staff received your previous report moments ago.' },
  REPORT_DISABLED: REPORT_OFF_TEXT,
  INVALID_TRANSITION: { ar: 'حدّث زميل هذا البلاغ قبلك. ظهرت الحالة الأحدث الآن.', en: 'A colleague already updated this report. The latest status is now shown.' },
  DEMO_DISABLED: { ar: 'إعادة ضبط العرض التجريبي غير مفعّلة.', en: 'Demo reset is turned off.' },
  PLACE_INACTIVE: { ar: 'هذا المكان لم يعد مستخدمًا. اختر مكانًا آخر.', en: 'This place is no longer in use. Choose another one.' },
  PLACE_IN_USE: { ar: 'لا يمكن الإيقاف: زيارة مفتوحة تستخدم هذا المكان الآن.', en: 'This place cannot be closed: an open visit is using it.' },
  NAME_TAKEN: { ar: 'هذا الاسم مستخدم لمكان آخر في المستشفى.', en: 'Another place in this hospital already has this name.' },
  CODE_TAKEN: { ar: 'هذا الرمز مستخدم لمستشفى آخر.', en: 'Another hospital already uses this code.' },
  USERNAME_TAKEN: { ar: 'أحد اسمي المستخدم مستخدم من قبل.', en: 'One of the usernames is already in use.' },
  HOSPITAL_INACTIVE: { ar: 'المستشفى موقوف، ولا يمكن تسجيل زيارات جديدة.', en: 'This hospital is inactive and cannot register new visits.' },
  INTERNAL: { ar: 'حدث خطأ في الخادم. حاول مرة أخرى.', en: 'The server had a problem. Try again.' },
};
