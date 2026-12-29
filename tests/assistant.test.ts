import { describe, expect, it } from 'vitest';
import { VISIT_STATUSES } from '../shared/constants.ts';
import type { PatientVisit } from '../shared/types.ts';
import { matchQuestion, TOPICS, type Match } from '../client/src/services/assistant.ts';
import { answerFor, questions } from '../client/src/translations/assistant.ts';
import { guideOf } from '../client/src/services/hospital.ts';
import { area, guide, hospitalInfo, room } from './hospital-fixture.ts';
import type { Lang, Text } from '../client/src/translations/i18n.tsx';

const trFor = (lang: Lang) => (text: Text, params?: Record<string, string | number>) => text[lang].replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k]));
const visit = (change: Partial<PatientVisit>): PatientVisit => ({
  publicVisitNumber: 'ER-101', status: 'waiting', waitingArea: null, assignedRoom: null, registeredAt: '', updatedAt: '', reportEnabled: true, feedbackGiven: false, serverTime: '', ...change,
});
const topicOf = (question: string) => {
  const match = matchQuestion(question, guide);
  return match.topic === 'location' ? match.id : match.topic;
};
const expectAll = (topic: string, list: string[]) => {
  for (const question of list) expect([question, topicOf(question)]).toEqual([question, topic]);
};

describe('matching typed questions', () => {
  it('understands its own suggested questions in both languages', () => {
    for (const topic of TOPICS) expectAll(topic, topic === 'medical' ? ['لدي سؤال عن وجع'] : [questions[topic].ar, questions[topic].en]);
  });

  it('understands everyday wording', () => {
    expectAll('order', ['متى دوري؟', 'كم من الوقت باقي', 'ليش ناس دخلوا قبلي', 'how long do I wait?', 'when is my turn']);
    expectAll('stage', ['شو مرحلتي', 'وين وصلت', 'what is my visit status']);
    expectAll('place', ['وين أستنى', 'where should I wait?']);
    expectAll('contact', ['بدي أحكي مع ممرضة', 'أين التمريض', 'I want to talk to a nurse']);
  });

  it('finds places, with Arabic digits and spelling variants', () => {
    expectAll('laboratory', ['وين المختبر؟', 'المختبر', 'where is the lab']);
    expectAll('room-2', ['أين غرفة الفحص ٢', 'وين غرفه 2', 'where is room 2']);
    expectAll('waiting-b', ['وين منطقة الانتظار B', 'where is waiting area b']);
    expectAll('restrooms', ['وين الحمام', 'where is the toilet?']);
    expectAll('radiology', ['كيف أصل إلى قسم الأشعة']);
  });

  it('sends medical questions to staff, even when they also name a place, stage or time', () => {
    expectAll('medical', [
      'عندي ألم في صدري', 'راسي بوجعني متى دوري', 'هل آخذ مسكن؟', 'هل حالتي خطيرة', 'وين المختبر بدي نتيجة التحليل', 'هل أقدر آكل أو أشرب؟',
      'أنا تعبان وين أستنى', 'في دم', 'الألم زاد', 'هل هذا طبيعي', 'ممرضة أعطتني دواء',
      'my chest hurts', 'where is the lab for my results', 'should I take medicine?', 'is it serious', 'can I eat', 'I feel dizzy when is my turn', 'am I safe',
    ]);
  });

  it('sends anything else to staff instead of guessing', () => {
    expectAll('unknown', ['', '   ', '؟؟؟', 'xyz', 'هل أحتاج إلى أشعة', 'do I need radiology', 'كم سعر الموقف', 'can I leave', '<script>']);
  });
});

describe('names from the hospital settings', () => {
  const info = hospitalInfo();
  const custom = guideOf({
    ...info,
    contact: { ar: 'اضغط الجرس بجانبك.', en: 'Press the bell beside you.' },
    rooms: [
      { ...info.rooms[0]!, name: { ar: 'غرفة الجبيرة', en: 'Plaster Room' } },
      { ...info.rooms[1]!, active: false },
      info.rooms[2]!,
      { id: 9, mapKey: null, active: true, name: { ar: 'غرفة الملاحظة 1', en: 'Observation Room 1' } },
    ],
  });
  const ask = (question: string) => {
    const match = matchQuestion(question, custom);
    return { match, answer: answerFor(match, visit({}), custom, trFor('en')) };
  };

  it('finds a renamed room by its new name and forgets the old one', () => {
    expect(ask('where is the plaster room?').answer).toEqual({ text: 'Plaster Room.', goTo: 'room-1' });
    expect(ask('وين غرفة الجبيرة').match).toEqual({ topic: 'location', id: 'room-1' });
    expect(ask('where is examination room 2').match.topic).not.toBe('location');
  });

  it('sends patients to staff for a room that is not on the map', () => {
    for (const question of ['where is Observation Room 1?', 'Observation Room 1', 'وين غرفة الملاحظة ١']) {
      const { answer } = ask(question);
      expect(answer.text).toContain('Observation Room 1 is not on the map. Ask the nearest staff member');
      expect(answer.goTo).toBeUndefined();
    }
    const called = answerFor({ topic: 'called' }, visit({ status: 'called', assignedRoom: { id: 9, mapKey: null, name: { ar: 'غرفة الملاحظة 1', en: 'Observation Room 1' } } }), custom, trFor('en'));
    expect(called.text).toBe('You have been called. Go to Observation Room 1 now. Observation Room 1 is not on the map. Ask the nearest staff member to show you the way.');
    expect(called.goTo).toBeUndefined();
  });

  it('answers with the hospital\'s own contact text', () => {
    expect(ask('how do I contact staff?').answer.text).toBe('Press the bell beside you.');
  });

  it('knows the second hospital by its own places only', () => {
    const noor = guideOf(hospitalInfo('noor'));
    const id = (question: string) => { const m = matchQuestion(question, noor); return m.topic === 'location' ? m.id : m.topic; };
    expect(['where is room B', 'وين غرفة الفحص C', 'وين صالة الانتظار', 'Main Waiting Hall', 'where is the lab'].map(id)).toEqual(['room-b', 'room-c', 'waiting-main', 'waiting-main', 'laboratory']);
    expect(['where is room 2', 'where is radiology', 'where is waiting area b'].map(id)).not.toContain('location');
    expect(id('where is radiology')).toBe('unknown');
  });
});

describe('answers', () => {
  const all: Match[] = [...TOPICS.map((topic) => ({ topic })), { topic: 'unknown' }, ...guide.places.map(({ id }) => ({ topic: 'location' as const, id }))];

  it('uses the patient\'s own place and room, and links them to the map', () => {
    const tr = trFor('en');
    expect(answerFor({ topic: 'place' }, visit({ waitingArea: area(2) }), guide, tr)).toMatchObject({ text: 'Your waiting place: Waiting Area B.', goTo: 'waiting-b' });
    const called = visit({ status: 'called', waitingArea: area(1), assignedRoom: room(3) });
    for (const topic of ['place', 'called'] as const) expect(answerFor({ topic }, called, guide, tr)).toMatchObject({ text: 'You have been called. Go to Examination Room 3 now.', goTo: 'room-3' });
    expect(answerFor({ topic: 'called' }, visit({}), guide, tr).goTo).toBeUndefined();
    expect(answerFor({ topic: 'stage' }, visit({ waitingArea: area(1) }), guide, tr)).toMatchObject({ clip: 'status-waiting-A' });
  });

  it('answers every topic in every stage, without a time, a queue position or reassurance', () => {
    const forbidden = /\d+\s*(min|hour|دقيق|ساع)|queue position|people ahead|don't worry|you are fine|you are safe|لا تقلق|حالتك (جيدة|مستقرة)|undefined|\{/i;
    for (const lang of ['ar', 'en'] as const) for (const status of VISIT_STATUSES) for (const place of [{}, { waitingArea: area(1), assignedRoom: room(1) }]) for (const match of all) {
      const { text } = answerFor(match, visit({ status, ...place }), guide, trFor(lang));
      expect(text.length).toBeGreaterThan(3);
      expect(text).not.toMatch(forbidden);
    }
  });

  it('points medical and unknown questions to staff, and offers the report only while the visit is open', () => {
    for (const topic of ['medical', 'unknown'] as const) {
      expect(answerFor({ topic }, visit({}), guide, trFor('ar')).text).toContain('أقرب موظف');
      expect(answerFor({ topic }, visit({}), guide, trFor('en')).text).toContain('nearest staff member');
    }
    expect(answerFor({ topic: 'medical' }, visit({}), guide, trFor('en')).report).toBe(true);
    expect(answerFor({ topic: 'medical' }, visit({ status: 'completed' }), guide, trFor('en')).report).toBe(false);
  });
});
