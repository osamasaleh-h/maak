import type { LocationId } from '../../../shared/hospital.ts';
import { splitName } from '../../../shared/naming.ts';
import type { Guide, KnownPlace } from './hospital.ts';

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
/** Other words for the fixed places. Rooms and waiting areas are recognised by the names staff gave them. */
const NAMES: Partial<Record<LocationId, RegExp>> = {
  entrance: /مدخل|\bentrance\b/,
  reception: /استقبال|\breception\b/,
  assessment: /تقييم|\bassessment\b/,
  radiology: /اشعه|\b(radiology|x ?ray)\b/,
  laboratory: /مختبر|\blab(oratory)?\b/,
  restrooms: /حمام|دورات المياه|دوره المياه|تواليت|\b(restrooms?|toilets?|bathrooms?|washroom)\b/,
  exit: /مخرج|\bexit\b/,
};

/** How people write the letter at the end of a room or area name. */
const LETTERS: Record<string, string> = { a: 'a|ا|ايه', b: 'b|ب|بي', c: 'c|ج|سي' };

/** 2 when the question contains the whole name, 1 for a shorter way of saying it, 0 for no match. */
function nameMatch(text: string, { id, kind, name }: KnownPlace, onlyOfKind: boolean): 0 | 1 | 2 {
  if ([name.ar, name.en].some((n) => ` ${text} `.includes(` ${normalise(n)} `))) return 2;
  if (kind === 'other') return NAMES[id]?.test(text) ? 1 : 0;
  const mark = splitName(name)?.mark.toLowerCase();
  if (mark) {
    const said = LETTERS[mark] ?? mark;
    const short = kind === 'room' ? `غرفه (ال)?(فحص )?(رقم )?(${said})( |$)|\\broom (number )?${mark}\\b` : `انتظار (${said})( |$)|\\b(waiting )?area ${mark}\\b`;
    return new RegExp(short).test(text) ? 1 : 0;
  }
  return kind === 'area' && onlyOfKind && /(صاله|منطقه|غرفه) الانتظار|\bwaiting (hall|area|room)\b/.test(text) ? 1 : 0;
}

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
export function matchQuestion(question: string, { places }: Pick<Guide, 'places'>): Match {
  const text = normalise(question);
  if (!text) return { topic: 'unknown' };
  // Nurses are staff, but their Arabic name contains the word for illness.
  const withoutNurses = text.replace(/ممرض|تمريض/g, ' ');
  if (MEDICAL.some((pattern) => pattern.test(withoutNurses))) return { topic: 'medical' };

  const oneArea = places.filter((p) => p.kind === 'area').length === 1;
  const scored = places.map((place) => ({ place, score: nameMatch(text, place, oneArea) })).filter(({ score }) => score > 0);
  // A whole name beats a short one: "Trauma Room 1" is not "Examination Room 1".
  const best = Math.max(0, ...scored.map(({ score }) => score));
  const named = scored.filter(({ score }) => score === best).map(({ place }) => place);
  const onlyTheName = named.some(({ name }) => [name.ar, name.en].some((n) => normalise(n) === text));
  // "Do I need radiology?" names a place without asking the way, so it is left to staff.
  if (named.length === 1 && (WHERE.test(text) || onlyTheName || text.split(' ').length <= 1 + Number(/\d|(^| )[abc]$/.test(text)) * 2)) return { topic: 'location', id: named[0]!.id };
  if (named.length > 0 && !WHERE.test(text) && !PATTERNS[0]![1].test(text)) return { topic: 'unknown' };
  return { topic: PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'unknown' };
}
