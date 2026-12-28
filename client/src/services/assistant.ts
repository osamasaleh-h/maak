import { HOSPITAL_LOCATIONS, type LocationId } from '../../../shared/hospital.ts';

export type Topic = 'stage' | 'place' | 'called' | 'locations' | 'contact' | 'order' | 'medical';
export type Match = { topic: Topic | 'unknown' } | { topic: 'location'; id: LocationId };

/** Ready questions, shown before the text box. */
export const TOPICS: readonly Topic[] = ['stage', 'place', 'called', 'locations', 'contact', 'order', 'medical'];

/** One spelling for the ways people type the same Arabic word, and western digits. */
const normalise = (text: string) =>
  text.toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Anything that may be about health goes to staff, even when it also names a place or a stage. The list is wide
 * on purpose: sending an ordinary question to staff is harmless, answering a medical one is not.
 */
const MEDICAL = [
  /وجع|يولم|تولم|مولم|دوا|ادويه|حبوب|حبه|مسكن|بنادول|نزيف|نزف|دوخ|دايخ|غثيان|استفراغ|تقيو|حراره|سخون|تنفس|اختنا|صدر|قلب|بطن|معده|تشخيص|مرض|علاج|خطير|خطر|حالتي|اعراض|حامل|حساسيه|سكري|نتيج|نتايج|تحليل|تحاليل|تعبان|اسوا|اغم|جرح|كسر|حرق|التهاب|اموت|اكل|اشرب|طبيعي|ورم|سعال|جلطه/,
  /(^| )(و|ف|ب|ل)?(ال|لل)?(الم|الام|دم|دمي|راس|راسي|نفسي|حمي|ضغط|ضغطي|كحه)( |$)/,
  /\b(pain|hurt|ache|sore|medicines?|medications?|medicate|drugs?|pills?|dose|bleed|blood|dizz|nause|vomit|fever|temperature|breath|chest|heart|stomach|head|headache|diagnos|disease|sick|ill|illness|treat|danger|serious|symptom|pregnan|allerg|diabet|pressure|results?|worse|wound|broken|burn|infect|eat|drink|die|dying|safe|normal|faint|swollen|rash|cough|urgent|cancer|stroke|unwell|feel|weak|numb|should i (?!wait|go|sit)|my condition)/,
];

const WHERE = /(^| )(وين|اين|فين|كيف|طريق|مكان|موقع)( |$)|\b(where|way|directions?|find|get to|go to|location)\b/;
const NAMES: Record<LocationId, RegExp> = {
  entrance: /مدخل|\bentrance\b/,
  reception: /استقبال|\breception\b/,
  assessment: /تقييم|\bassessment\b/,
  'waiting-a': /انتظار (a|ا|ايه)( |$)|\b(waiting )?area a\b/,
  'waiting-b': /انتظار (b|ب|بي)( |$)|\b(waiting )?area b\b/,
  'room-1': /غرفه (ال)?(فحص )?(رقم )?1( |$)|\broom (number )?1\b/,
  'room-2': /غرفه (ال)?(فحص )?(رقم )?2( |$)|\broom (number )?2\b/,
  'room-3': /غرفه (ال)?(فحص )?(رقم )?3( |$)|\broom (number )?3\b/,
  radiology: /اشعه|\b(radiology|x ?ray)\b/,
  laboratory: /مختبر|\blab(oratory)?\b/,
  restrooms: /حمام|دورات المياه|دوره المياه|تواليت|\b(restrooms?|toilets?|bathrooms?|washroom)\b/,
  exit: /مخرج|\bexit\b/,
};

/** First match wins, so the more specific questions come first. */
const PATTERNS: readonly [Topic, RegExp][] = [
  ['order', /قبلي|دوري|متي|كم (من )?(الوقت|وقت)|قديش|كم دقيقه|اولويه|ترتيب|\b(before me|when (is|will|do|does|can|are)|how long|my turn|order|priority|first|queue)\b/],
  ['called', /نادو|ينادو|مناداتي|ندايي|نداء|النداء|\bcalled\b/],
  ['contact', /موظف|ممرض|تمريض|طاقم|مساعده|احكي|اتواصل|اتكلم|\b(staff|nurse|help|contact|talk|speak)\b/],
  ['locations', /خريطه|اماكن|مكان في المستشفي|\b(map|places|locations|place in the hospital)\b/],
  ['place', /مكاني|(وين|اين) (انتظر|استني|اقعد|اجلس|مكان الانتظار|منطقه الانتظار)|\b(where (do|should|can) i (wait|sit)|my place|waiting (place|area))\b/],
  ['stage', /مرحل|وصلت|زيارتي|الخطوه|\b(stage|step|status|my visit)\b/],
];

/** Runs on the phone only. The text is compared with word lists and then forgotten: never sent, stored or logged. */
export function matchQuestion(question: string): Match {
  const text = normalise(question);
  if (!text) return { topic: 'unknown' };
  // Nurses are staff, but their Arabic name contains the word for illness.
  const withoutNurses = text.replace(/ممرض|تمريض/g, ' ');
  if (MEDICAL.some((pattern) => pattern.test(withoutNurses))) return { topic: 'medical' };

  const named = HOSPITAL_LOCATIONS.filter(({ id }) => NAMES[id].test(text));
  // "Do I need radiology?" names a place without asking the way, so it is left to staff.
  if (named.length === 1 && (WHERE.test(text) || text.split(' ').length <= 1 + Number(/\d|(^| )[ab]$/.test(text)) * 2)) return { topic: 'location', id: named[0]!.id };
  if (named.length > 0 && !WHERE.test(text) && !PATTERNS[0]![1].test(text)) return { topic: 'unknown' };
  return { topic: PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'unknown' };
}
