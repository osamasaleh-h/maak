import type { Lang } from '../translations/i18n.tsx';
import { recordingScripts } from '../translations/recordings.ts';

/** `clip` names an optional recording in public/audio/<lang>/. It plays instead of the device voice, but only when it says exactly `text`. */
export type Utterance = { text: string; lang: Lang; clip?: string };
export type SpeechOutcome = 'done' | 'stopped' | 'no-voice' | 'unsupported' | 'failed';
type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'name'>;

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
// Some browsers only start loading voices when first asked.
synth?.getVoices();

/** Android writes "ar_EG", others "ar-EG". Prefers voices stored on the device, which work without internet. */
export function pickVoice<V extends Voice>(voices: readonly V[], lang: Lang): V | undefined {
  const matching = voices.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang);
  return matching.find((v) => v.localService) ?? matching[0];
}

/** Arabic voices stumble over Latin letters, so they are spelled the way people say them. */
export function toSpoken(text: string, lang: Lang): string {
  if (lang === 'en') return text.replace(/\bER-(\d+)/g, 'E R $1');
  return text.replace(/ER-(\d+)/g, 'إي آر $1').replace(/\bA\b/g, 'إيه').replace(/\bB\b/g, 'بي').replace(/\bC\b/g, 'سي');
}

declare const __RECORDINGS__: string[] | undefined;
/**
 * Known in advance so that a missing recording costs no time. Safari only allows speech that starts
 * directly inside a tap, and waiting for a "not found" answer would lose that.
 */
const recordings = new Set(typeof __RECORDINGS__ === 'undefined' ? [] : __RECORDINGS__);
/** A recording that has not started by now is skipped in favour of the device voice. */
const CLIP_START_MS = 3_000;

let run = 0;
// One shared player: phones that allow it to play once after a tap also allow later recordings.
let player: HTMLAudioElement | null = null;
/** Lets go of the shared player, so late events from an old recording cannot stop the next one. */
let releasePlayer: (() => void) | null = null;
const listeners = new Set<() => void>();
let speaking = false;
function setSpeaking(value: boolean) {
  speaking = value;
  listeners.forEach((listener) => listener());
}
export const subscribeSpeaking = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const isSpeaking = () => speaking;

/** The recording for this message, if one was present when the site was built and it says exactly these words. */
function recordingFor({ text, lang, clip }: Utterance): string | null {
  const file = `${lang}/${clip}.mp3`;
  return clip && recordings.has(file) && recordingScripts(lang)[clip] === text ? `/audio/${file}` : null;
}

function playClip(source: string): Promise<boolean> {
  const audio = (player ??= new Audio());
  return new Promise((resolve) => {
    let active = true;
    const finish = (played: boolean) => {
      if (!active) return;
      active = false;
      clearTimeout(late);
      audio.pause();
      resolve(played);
    };
    const giveUp = () => finish(false);
    const late = setTimeout(giveUp, CLIP_START_MS);
    releasePlayer = () => finish(true);
    audio.onplaying = () => clearTimeout(late);
    audio.onended = () => finish(true);
    // Paused by the phone, for example for an incoming call. An old pause event finds the new recording playing.
    audio.onpause = () => { if (audio.paused) finish(true); };
    audio.onerror = giveUp;
    audio.src = source;
    audio.play().catch(giveUp);
  });
}

function synthesize({ text, lang }: Utterance): Promise<SpeechOutcome> {
  if (!synth) return Promise.resolve('unsupported');
  const voices = synth.getVoices();
  const voice = pickVoice(voices, lang);
  // Never read Arabic with an English voice. An empty list means "not known yet", so try anyway.
  if (!voice && voices.length > 0) return Promise.resolve('no-voice');
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(toSpoken(text, lang));
    utterance.lang = voice?.lang ?? (lang === 'ar' ? 'ar-EG' : 'en-US');
    if (voice) utterance.voice = voice;
    utterance.rate = 0.9;
    // Some devices accept the request and then stay silent.
    const silent = setTimeout(() => {
      synth.cancel();
      resolve(voice ? 'failed' : 'no-voice');
    }, 5_000);
    utterance.onstart = () => clearTimeout(silent);
    utterance.onend = () => { clearTimeout(silent); resolve('done'); };
    utterance.onerror = (event) => {
      clearTimeout(silent);
      resolve(event.error === 'canceled' || event.error === 'interrupted' ? 'stopped' : event.error === 'language-unavailable' || event.error === 'voice-unavailable' ? 'no-voice' : 'failed');
    };
    synth.resume();
    synth.speak(utterance);
  });
}

export function stopSpeaking() {
  run++;
  synth?.cancel();
  releasePlayer?.();
  releasePlayer = null;
  if (speaking) setSpeaking(false);
}

/** Reads the parts in order, replacing anything already playing. Call it directly from a tap where possible. */
export async function speak(parts: Utterance | Utterance[]): Promise<SpeechOutcome> {
  stopSpeaking();
  const mine = run;
  setSpeaking(true);
  let worst: SpeechOutcome = 'done';
  for (const part of [parts].flat()) {
    const recording = recordingFor(part);
    const recorded = recording !== null && (await playClip(recording));
    if (mine !== run) return 'stopped';
    const outcome = recorded ? 'done' : await synthesize(part);
    if (mine !== run) return 'stopped';
    if (outcome !== 'done') worst = outcome;
  }
  setSpeaking(false);
  return worst;
}

/** Runs the action now, or after the current message ends, so important messages do not cut each other off. */
export function whenQuiet(action: () => void): () => void {
  if (!speaking) {
    action();
    return () => {};
  }
  let waiting = true;
  const cancel = () => {
    waiting = false;
    unsubscribe();
  };
  const unsubscribe = subscribeSpeaking(() => {
    // One message replacing another is briefly "quiet", so check again after a moment.
    setTimeout(() => {
      if (speaking || !waiting) return;
      cancel();
      action();
    }, 300);
  });
  return cancel;
}

let pendingCall: symbol | null = null;
/** Chimes, then reads the call. Between the two, `cancelCallAnnouncement` can still stop it. */
export async function announceCall(parts: Utterance[]): Promise<void> {
  const mine = Symbol();
  pendingCall = mine;
  await chime();
  if (pendingCall !== mine) return;
  pendingCall = null;
  if (parts.length > 0) await speak(parts);
}
/** The patient already opened the route, so its directions must not be cut off by the call. */
export function cancelCallAnnouncement() {
  pendingCall = null;
}

let context: AudioContext | null = null;
/** Two soft notes before an announcement. Also marks a call when no voice is available. */
export async function chime(): Promise<void> {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  // Without a tap first this never resolves, so it must not hold up the caller.
  void context.resume();
  if (context.state !== 'running') await new Promise((resolve) => setTimeout(resolve, 150));
  if (context.state !== 'running') return;
  [660, 880].forEach((frequency, i) => {
    const start = context!.currentTime + i * 0.28;
    const oscillator = context!.createOscillator();
    const gain = context!.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    oscillator.connect(gain).connect(context!.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.55);
  });
  await new Promise((resolve) => setTimeout(resolve, 900));
}
