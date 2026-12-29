/** Seconds in one round: four beeps, then a short gap. */
const ROUND = 1.5;
const BEEP = 0.17;
const TONES = [1_050, 1_400, 1_050, 1_400];

/** Harsher than the chime and close to full volume, in the range small phone speakers play best. */
export function alarmSamples(rate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(ROUND * rate));
  TONES.forEach((frequency, i) => {
    const start = Math.round(i * 0.23 * rate);
    const length = Math.round(BEEP * rate);
    for (let n = 0; n < length; n++) {
      // Short fades avoid clicks at both ends.
      const fade = Math.min(1, n / (0.005 * rate), (length - n) / (0.005 * rate));
      samples[start + n] = 0.95 * fade * Math.tanh(4 * Math.sin((2 * Math.PI * frequency * n) / rate));
    }
  });
  return samples;
}

let context: AudioContext | null = null;
let alarm: AudioBufferSourceNode | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export type SoundState = 'on' | 'blocked' | 'unsupported';
export const soundState = (): SoundState => (typeof AudioContext === 'undefined' ? 'unsupported' : context?.state === 'running' ? 'on' : 'blocked');

function getContext(): AudioContext | null {
  if (!context && typeof AudioContext !== 'undefined') {
    context = new AudioContext();
    context.onstatechange = changed;
  }
  return context;
}

export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  getContext();
  // Phones pause sound during a call or while the screen is off.
  const wake = () => { if (document.visibilityState === 'visible') void context?.resume().catch(() => {}); };
  document.addEventListener('visibilitychange', wake);
  return () => {
    listeners.delete(listener);
    document.removeEventListener('visibilitychange', wake);
  };
}

function play(loop: boolean) {
  const ctx = getContext();
  if (!ctx) return null;
  const samples = alarmSamples(ctx.sampleRate);
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  source.connect(ctx.destination);
  source.start();
  return source;
}

/** Repeats until `stopAlarm`, without timers, which browsers slow down in the background. If sound is blocked it starts once allowed. */
export function startAlarm() {
  alarm ??= play(true);
}
export function stopAlarm() {
  alarm?.stop();
  alarm = null;
}

/** Call it directly from a tap: that is what browsers require before a page may make sound. */
export function enableSound() {
  void getContext()?.resume().catch(() => {});
}

/** One round, so the nurse knows what to listen for. */
export function testAlarm() {
  enableSound();
  if (!alarm) play(false);
  vibrate();
}

/** Only on phones that support it. iPhones do not. */
export const vibrate = () => void navigator.vibrate?.([400, 150, 400]);
export const stopVibration = () => void navigator.vibrate?.(0);
