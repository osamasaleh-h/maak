import type { Text } from './i18n.tsx';

export const staffText = {
  loginTitle: { ar: 'دخول الطاقم المصرح له', en: 'Authorized staff sign in' },
  username: { ar: 'اسم المستخدم', en: 'Username' },
  password: { ar: 'كلمة المرور', en: 'Password' },
  signIn: { ar: 'دخول', en: 'Sign in' },
  signingIn: { ar: 'جارٍ الدخول…', en: 'Signing in…' },
  intro: {
    ar: 'منصة تواصل بين المرضى والطاقم في قسم الطوارئ. تعرض للمريض مرحلة زيارته ومكانه، وتوصل بلاغاته إلى الطاقم.',
    en: 'A communication platform for emergency departments. Patients see their visit stage and place, and their reports reach staff.',
  },
  patientHint: { ar: 'مريض؟ امسح الرمز الذي أعطاك إياه الطاقم بكاميرا هاتفك.', en: 'Patient? Scan the code staff gave you with your phone camera.' },
  adminTitle: { ar: 'الإدارة', en: 'Administration' },
  resetTitle: { ar: 'إعادة ضبط العرض التجريبي', en: 'Reset the demonstration' },
  resetBody: { ar: 'يحذف زيارات هذا المستشفى وبلاغاته، ويعيد بياناته الخيالية وأسماء غرفه الأصلية، ويوقف الغرف المضافة. لا يمكن التراجع.', en: 'Deletes the visits and reports of this hospital, restores its fictional data and original room names, and closes rooms you added. This cannot be undone.' },
  resetButton: { ar: 'حذف وإعادة الضبط', en: 'Delete and reset' },
  resetConfirm: { ar: 'حذف كل الزيارات الحالية؟', en: 'Delete all current visits?' },
  resetDone: { ar: 'عادت البيانات الأصلية.', en: 'The original data is restored.' },
} satisfies Record<string, Text>;
