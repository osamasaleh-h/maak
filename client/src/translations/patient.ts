import type { VisitStatus } from '../../../shared/constants.ts';
import type { Text } from './i18n.tsx';

export const patientText = {
  visitNumber: { ar: 'رقم زيارتك', en: 'Your visit number' },
  home: { ar: 'الرئيسية', en: 'Home' },
  myVisit: { ar: 'زيارتي', en: 'My Visit' },
  opening: { ar: 'جارٍ فتح زيارتك…', en: 'Opening your visit…' },
  yourPlace: { ar: 'مكانك الآن', en: 'Your place now' },
  noPlace: { ar: 'لم يُحدَّد مكان بعد. اسأل أقرب موظف.', en: 'No place assigned yet. Ask the nearest staff member.' },
  nextStep: { ar: 'الخطوة التالية', en: 'Next step' },
  connected: { ar: 'متصل', en: 'Connected' },
  reconnecting: { ar: 'جارٍ إعادة الاتصال…', en: 'Reconnecting…' },
  offline: { ar: 'لا يوجد اتصال بالمستشفى', en: 'Not connected to the hospital' },
  lastSync: { ar: 'آخر تحديث ناجح: {time}', en: 'Last successful update: {time}' },
  maybeOldShort: { ar: 'قد تكون قديمة', en: 'May be out of date' },
  maybeOld: { ar: 'قد تكون معلومات زيارتك قديمة.', en: 'Your visit information may be out of date.' },
  offlineAdvice: { ar: 'قد تكون معلومات زيارتك قديمة. تحدّث مع أقرب موظف الآن.', en: 'Your visit information may be out of date. Speak to the nearest staff member now.' },
  callNone: { ar: 'لا يوجد نداء لك الآن', en: 'You are not being called now' },
  callNow: { ar: 'نداء إلى غرفة الفحص {room}', en: 'Called to Examination Room {room}' },
  callDone: { ar: 'تم نداؤك الساعة {time}', en: 'You were called at {time}' },
  orderTitle: { ar: 'لماذا قد يُنادى غيري قبلي؟', en: 'Why might someone be called before me?' },
  orderBody: {
    ar: 'يعتمد ترتيب النداء على التقييم الطبي الذي يجريه الطاقم، وليس على وقت الوصول. لذلك لا يمكننا تحديد موعد للنداء.',
    en: 'The calling order depends on medical assessment by healthcare staff, not on arrival time. That is why we cannot give you a calling time.',
  },
  conditionChanged: { ar: 'حالتي تغيّرت', en: 'My condition has changed' },
  conditionHint: { ar: 'اضغط لإبلاغ الطاقم', en: 'Press to tell the staff' },
  immediateHelp: {
    ar: 'تحتاج مساعدة فورية؟ لا تنتظر الهاتف. نادِ أقرب موظف الآن.',
    en: 'Need help immediately? Do not wait for the phone. Call out to the nearest staff member now.',
  },
  confirmTitle: { ar: 'هل تريد إبلاغ الطاقم أن حالتك تغيّرت؟', en: 'Tell the staff that your condition has changed?' },
  confirmBody: { ar: 'سيظهر بلاغك للطاقم مع رقم زيارتك. لا تحتاج إلى كتابة أي شيء.', en: 'Staff will see your report with your visit number. You do not need to write anything.' },
  confirmYes: { ar: 'نعم، أبلغ الطاقم', en: 'Yes, tell the staff' },
  sending: { ar: 'جارٍ الإرسال…', en: 'Sending…' },
  sentTitle: { ar: 'وصل بلاغك إلى النظام', en: 'Your report was received' },
  sentBody: {
    ar: 'سيظهر لك هنا عندما يؤكد الطاقم استلامه. إرسال البلاغ لا يعني أنك خضعت لتقييم طبي.',
    en: 'You will see here when staff confirm they received it. Sending a report is not a medical assessment.',
  },
  failedTitle: { ar: 'لم يتأكد إرسال بلاغك', en: 'Your report was not confirmed' },
  failedBody: { ar: 'توجّه إلى أقرب موظف الآن، أو حاول الإرسال مرة أخرى.', en: 'Speak to the nearest staff member now, or try sending again.' },
  alreadyTitle: { ar: 'بلاغك السابق وصل بالفعل', en: 'Your previous report was already received' },
  understood: { ar: 'حسنًا', en: 'OK' },
  unconfirmedTitle: { ar: 'لم يؤكد الطاقم استلام بلاغك بعد', en: 'Staff have not confirmed your report yet' },
  unconfirmedBody: { ar: 'توجّه إلى أقرب موظف الآن.', en: 'Go to the nearest staff member now.' },
  latestReport: { ar: 'آخر بلاغ أرسلته', en: 'Your latest report' },
  reports: { ar: 'بلاغاتي', en: 'My reports' },
  reportNote: { ar: 'البلاغ ليس تقييمًا طبيًا.', en: 'A report is not a medical assessment.' },
  journey: { ar: 'مراحل زيارتك', en: 'Your visit stages' },
  journeyNote: { ar: 'قد تختلف المراحل من مريض إلى آخر، ويحددها الطاقم.', en: 'Stages differ between patients and are decided by staff.' },
  notifications: { ar: 'الإشعارات', en: 'Notifications' },
  unreadCount: { ar: '{n} إشعارات غير مقروءة', en: '{n} unread notifications' },
  isNew: { ar: 'جديد', en: 'New' },
  noNotifications: { ar: 'لا توجد إشعارات بعد. ستظهر هنا أثناء فتح هذه الصفحة.', en: 'No notifications yet. They appear here while this page is open.' },
  calledTitle: { ar: 'حان دورك', en: 'You have been called' },
  onMyWay: { ar: 'فهمت، سأتوجه الآن', en: 'Understood, going now' },
  noAccessTitle: { ar: 'امسح رمز زيارتك', en: 'Scan your visit code' },
  noAccessBody: { ar: 'افتح كاميرا هاتفك وامسح الرمز الذي أعطاك إياه الطاقم.', en: 'Open your phone camera and scan the code staff gave you.' },
  badCodeTitle: { ar: 'لا يمكن فتح هذه الزيارة', en: 'This visit cannot be opened' },
  badCodeBody: { ar: 'اطلب من الاستقبال أو التمريض رمزًا جديدًا. ستظل خدمتك مستمرة ويمكن مناداتك صوتيًا.', en: 'Ask reception or a nurse for a new code. Your visit continues, and staff can still call you aloud.' },
  stateCompleted: { ar: 'تمت', en: 'Done' },
  stateCurrent: { ar: 'أنت هنا الآن', en: 'You are here now' },
  stateUpcoming: { ar: 'قد تأتي لاحقًا', en: 'May come later' },
  stateIfNeeded: { ar: 'عند الحاجة فقط', en: 'Only if needed' },
  stateSkipped: { ar: 'لم تشملها زيارتك', en: 'Not part of your visit' },
} satisfies Record<string, Text>;

/** One word each, to fit seven in a row on a phone. */
export const stageNames: Record<VisitStatus, Text> = {
  registered: { ar: 'التسجيل', en: 'Arrival' },
  assessed: { ar: 'التقييم', en: 'Assess' },
  waiting: { ar: 'الانتظار', en: 'Wait' },
  called: { ar: 'النداء', en: 'Call' },
  in_examination: { ar: 'الفحص', en: 'Exam' },
  additional_tests: { ar: 'فحوصات', en: 'Tests' },
  completed: { ar: 'الانتهاء', en: 'Finish' },
};

/** What is happening, and the next administrative step. Never suggests that waiting is medically safe. */
export const statusGuide: Record<VisitStatus, { title: Text; next: Text }> = {
  registered: {
    title: { ar: 'تم تسجيل زيارتك', en: 'Your visit is registered' },
    next: { ar: 'سيرشدك الطاقم إلى التقييم الأولي.', en: 'Staff will guide you to the initial assessment.' },
  },
  assessed: {
    title: { ar: 'تم تقييمك الأولي', en: 'Your initial assessment is done' },
    next: { ar: 'سيخبرك الطاقم بمكان الانتظار.', en: 'Staff will tell you where to wait.' },
  },
  waiting: {
    title: { ar: 'أنت في قائمة الانتظار', en: 'You are waiting for staff' },
    next: { ar: 'عند مناداتك سيظهر رقم الغرفة هنا. انتبه أيضًا لنداء الطاقم.', en: 'When you are called, the room number appears here. Listen for staff calling too.' },
  },
  called: {
    title: { ar: 'تم نداؤك', en: 'You have been called' },
    next: { ar: 'توجّه إلى الغرفة الآن. اطلب المساعدة من أي موظف إذا لم تجدها.', en: 'Go to the room now. Ask any staff member if you cannot find it.' },
  },
  in_examination: {
    title: { ar: 'أنت مع الطاقم الطبي', en: 'You are with the medical staff' },
    next: { ar: 'سيخبرك الطاقم بما سيحدث بعد ذلك.', en: 'Staff will tell you what happens next.' },
  },
  additional_tests: {
    title: { ar: 'لديك فحوصات إضافية', en: 'You have additional tests' },
    next: { ar: 'اتبع توجيهات الطاقم إلى مكان الفحص.', en: 'Follow staff directions to the test location.' },
  },
  completed: {
    title: { ar: 'اكتملت زيارتك', en: 'Your visit is complete' },
    next: { ar: 'اسأل الطاقم قبل المغادرة إذا كان لديك أي استفسار.', en: 'Ask staff before leaving if you have any questions.' },
  },
};
