let context: AudioContext | undefined;

/** Browsers only let a page make a sound after somebody has pressed something on it. */
export function prepareBell(): void {
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    // Without sound, the page and the notification still say that it is time.
  }
}

/** Down for a break, and up for work. In hertz. */
const TUNES = { rest: [784, 659, 523], focus: [523, 659, 784] };

export type Tune = keyof typeof TUNES;

/** Three soft notes, played twice, so that nobody misses them and nobody jumps. */
export function ringBell(tune: Tune): void {
  if (context?.state !== "running") return;
  const notes = [...TUNES[tune], ...TUNES[tune]];
  notes.forEach((frequency, index) => {
    const at = context!.currentTime + index * 0.28 + (index >= 3 ? 0.5 : 0);
    const tone = context!.createOscillator();
    const volume = context!.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    tone.connect(volume).connect(context!.destination);
    tone.start(at);
    tone.stop(at + 1);
  });
}
