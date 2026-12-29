import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientVisit } from '../shared/types.ts';
import { statusClip } from '../client/src/translations/accessibility.ts';
import type { Lang, Text } from '../client/src/translations/i18n.tsx';
import { routeClip } from '../client/src/translations/map.ts';
import { recordingScripts as scripts } from '../client/src/translations/recordings.ts';
import { area, room } from './hospital-fixture.ts';

const trFor = (lang: Lang) => (text: Text, params?: Record<string, string | number>) => text[lang].replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k]));
const visit = (change: Partial<PatientVisit>): PatientVisit => ({
  publicVisitNumber: 'ER-101', status: 'waiting', waitingArea: null, assignedRoom: null, registeredAt: '', updatedAt: '', reportEnabled: true, feedbackGiven: false, serverTime: '', ...change,
});

describe('recording scripts', () => {
  it('has a recording name for every requested status', () => {
    expect(Object.keys(scripts('ar')).filter((k) => k.startsWith('status-')).sort()).toEqual([
      'status-additional-tests', 'status-assessed', 'status-called-1', 'status-called-2', 'status-called-3', 'status-completed',
      'status-in-examination', 'status-registered', 'status-waiting', 'status-waiting-A', 'status-waiting-B',
    ]);
  });

  it('uses no recording when the screen names a place the recording does not', () => {
    const tr = trFor('ar');
    expect(statusClip(visit({ status: 'in_examination', assignedRoom: room(2) }), tr)).toBeUndefined();
    expect(statusClip(visit({ status: 'registered', waitingArea: area(1) }), tr)).toBeUndefined();
    expect(statusClip(visit({ status: 'called', waitingArea: area(1) }), tr)).toBeUndefined();
    expect(statusClip(visit({ status: 'called' }), tr)).toBeUndefined();
  });

  it('has a recording name for the six called routes only', () => {
    expect(Object.keys(scripts('en')).filter((k) => k.startsWith('route-'))).toEqual(['route-A-1', 'route-A-2', 'route-A-3', 'route-B-1', 'route-B-2', 'route-B-3']);
    expect(routeClip('entrance', 'room-1')).toBeUndefined();
    expect(routeClip('waiting-a', 'laboratory')).toBeUndefined();
    expect(routeClip('room-1', 'waiting-a')).toBeUndefined();
  });

  it('lists the exact words for each file in public/audio/README.md', () => {
    const readme = readFileSync('public/audio/README.md', 'utf8');
    for (const lang of ['ar', 'en'] as const) {
      for (const [name, text] of Object.entries(scripts(lang))) expect(readme).toContain(`| \`${lang}/${name}.mp3\` | ${text} |`);
    }
  });
});

describe('playing recordings', () => {
  const HELP = scripts('ar').help!;
  const spoken: string[] = [];
  const played: string[] = [];
  let recordingWorks = true;
  let paused = 0;
  class FakeAudio {
    src = '';
    onplaying?: () => void;
    onended?: () => void;
    onpause?: () => void;
    onerror?: () => void;
    paused = true;
    pause() {
      if (this.paused) return;
      this.paused = true;
      paused++;
      // Real browsers deliver this event later.
      setTimeout(() => this.onpause?.());
    }
    async play() {
      played.push(this.src);
      this.paused = false;
      if (!recordingWorks) throw new Error('blocked');
      setTimeout(() => this.onplaying?.(), 5);
      setTimeout(() => this.onended?.(), 30);
    }
  }
  class FakeUtterance {
    lang = '';
    onstart?: () => void;
    onend?: () => void;
    constructor(readonly text: string) {}
  }
  const loadSpeech = async () => {
    vi.resetModules();
    const speechSynthesis = {
      getVoices: () => [{ lang: 'ar-EG', localService: true, name: 'test' }],
      cancel() {}, resume() {},
      speak(u: FakeUtterance) { spoken.push(u.text); setTimeout(() => { u.onstart?.(); u.onend?.(); }); },
    };
    vi.stubGlobal('window', { speechSynthesis });
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('__RECORDINGS__', ['ar/help.mp3']);
    return import('../client/src/services/speech.ts');
  };
  beforeEach(() => {
    spoken.length = 0;
    played.length = 0;
    paused = 0;
    recordingWorks = true;
  });

  it('plays the recording first and does not also use the device voice', async () => {
    const { speak } = await loadSpeech();
    expect(await speak({ text: HELP, lang: 'ar', clip: 'help' })).toBe('done');
    expect({ played, spoken }).toEqual({ played: ['/audio/ar/help.mp3'], spoken: [] });
  });

  it('uses the device voice at once when the recording is missing', async () => {
    const { speak } = await loadSpeech();
    const result = speak({ text: 'words', lang: 'ar', clip: 'room-1' });
    // Already requested before anything is awaited, as Safari requires.
    expect(spoken).toEqual(['words']);
    expect(await result).toBe('done');
    expect(played).toEqual([]);
  });

  it('lets a second recording replace the first without being stopped by it', async () => {
    const { speak } = await loadSpeech();
    const first = speak({ text: HELP, lang: 'ar', clip: 'help' });
    const second = speak({ text: HELP, lang: 'ar', clip: 'help' });
    let finished = false;
    void second.then(() => { finished = true; });
    expect(await first).toBe('stopped');
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect({ finished, paused }).toEqual({ finished: false, paused: 1 });
    expect(await second).toBe('done');
    expect(spoken).toEqual([]);
  });

  it('lets directions opened during the chime win over the call announcement', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { announceCall, cancelCallAnnouncement, speak } = await loadSpeech();
    const call = announceCall([{ text: 'call', lang: 'ar' }]);
    cancelCallAnnouncement();
    const directions = speak({ text: 'directions', lang: 'ar' });
    await call;
    expect(await directions).toBe('done');
    expect(spoken).toEqual(['directions']);
    await announceCall([{ text: 'next call', lang: 'ar' }]);
    expect(spoken).toEqual(['directions', 'next call']);
  });

  it('falls back to the device voice when the recording fails', async () => {
    recordingWorks = false;
    const { speak } = await loadSpeech();
    expect(await speak({ text: HELP, lang: 'ar', clip: 'help' })).toBe('done');
    expect({ played, spoken }).toEqual({ played: ['/audio/ar/help.mp3'], spoken: [HELP] });
  });

  it('uses the device voice when the words differ from the recording, as after a rename', async () => {
    const { speak } = await loadSpeech();
    expect(await speak({ text: `${HELP} 1`, lang: 'ar', clip: 'help' })).toBe('done');
    expect({ played, spoken }).toEqual({ played: [], spoken: [`${HELP} 1`] });
  });
});
