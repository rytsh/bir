export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"] as const;

export interface Pitch {
  frequency: number;
  /** 0 to 1; higher means a more clearly periodic sound. */
  clarity: number;
}

export interface Note {
  midi: number;
  name: string;
  octave: number;
  /** Difference from the note, from -50 to 50 cents. */
  cents: number;
}

export interface Tuning {
  id: string;
  label: string;
  /** MIDI notes, lowest string first. Empty for chromatic. */
  strings: number[];
}

export const TUNINGS: Tuning[] = [
  { id: "chromatic", label: "Chromatic (any note)", strings: [] },
  { id: "guitar", label: "Guitar (E A D G B E)", strings: [40, 45, 50, 55, 59, 64] },
  { id: "guitar-drop-d", label: "Guitar, drop D (D A D G B E)", strings: [38, 45, 50, 55, 59, 64] },
  { id: "guitar-half-down", label: "Guitar, half step down", strings: [39, 44, 49, 54, 58, 63] },
  { id: "bass", label: "Bass (E A D G)", strings: [28, 33, 38, 43] },
  { id: "bass-5", label: "Bass, 5 strings (B E A D G)", strings: [23, 28, 33, 38, 43] },
  { id: "ukulele", label: "Ukulele (G C E A)", strings: [67, 60, 64, 69] },
  { id: "violin", label: "Violin (G D A E)", strings: [55, 62, 69, 76] },
  { id: "viola", label: "Viola (C G D A)", strings: [48, 55, 62, 69] },
  { id: "cello", label: "Cello (C G D A)", strings: [36, 43, 50, 57] },
];

export const MIN_BPM = 20;
export const MAX_BPM = 300;

export const clampBpm = (bpm: number): number => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(Number(bpm) || 120)));

export const midiToFrequency = (midi: number, a4: number = 440): number => a4 * 2 ** ((midi - 69) / 12);

export const midiName = (midi: number): string => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

export const centsBetween = (frequency: number, target: number): number => 1200 * Math.log2(frequency / target);

export function frequencyToNote(frequency: number, a4: number = 440): Note {
  const exact = 69 + 12 * Math.log2(frequency / a4);
  const midi = Math.round(exact);
  return { midi, name: NOTE_NAMES[((midi % 12) + 12) % 12]!, octave: Math.floor(midi / 12) - 1, cents: (exact - midi) * 100 };
}

export function nearestString(frequency: number, strings: number[], a4: number = 440): number {
  return strings.reduce((best, midi) =>
    Math.abs(centsBetween(frequency, midiToFrequency(midi, a4))) < Math.abs(centsBetween(frequency, midiToFrequency(best, a4))) ? midi : best,
  );
}

/** Fundamental frequency with the YIN algorithm, or null for silence and noise. */
export function detectPitch(samples: Float32Array, sampleRate: number, minFrequency: number = 28, maxFrequency: number = 2000): Pitch | null {
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  if (Math.sqrt(energy / samples.length) < 0.005) return null;

  const maxLag = Math.min(Math.floor(sampleRate / minFrequency), Math.floor(samples.length / 2));
  const minLag = Math.max(2, Math.floor(sampleRate / maxFrequency));
  const window = samples.length - maxLag;
  const difference = new Float32Array(maxLag + 1);
  difference[0] = 1;
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let total = 0;
    for (let index = 0; index < window; index++) {
      const delta = samples[index]! - samples[index + lag]!;
      total += delta * delta;
    }
    sum += total;
    difference[lag] = sum > 0 ? (total * lag) / sum : 1;
  }

  let lag = -1;
  for (let candidate = minLag; candidate < maxLag; candidate++) {
    if (difference[candidate]! < 0.15) {
      while (candidate + 1 < maxLag && difference[candidate + 1]! < difference[candidate]!) candidate++;
      lag = candidate;
      break;
    }
  }
  if (lag < 1) return null;

  // Parabolic interpolation gives accuracy below one sample
  const [left, center, right] = [difference[lag - 1]!, difference[lag]!, difference[lag + 1]!];
  const curve = left + right - 2 * center;
  const offset = curve > 0 ? (left - right) / (2 * curve) : 0;
  return { frequency: sampleRate / (lag + offset), clarity: 1 - center };
}

/** Tempo from tap times in milliseconds. A pause of over two seconds starts again. */
export function tapTempo(taps: number[]): number | null {
  let start = taps.length - 1;
  while (start > 0 && taps[start]! - taps[start - 1]! <= 2000) start--;
  const recent = taps.slice(start).slice(-8);
  if (recent.length < 2) return null;
  return clampBpm(60000 / ((recent.at(-1)! - recent[0]!) / (recent.length - 1)));
}

export function tempoName(bpm: number): string {
  const names: [number, string][] = [[40, "Grave"], [60, "Largo"], [76, "Adagio"], [108, "Andante"], [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"]];
  return names.find(([limit]) => bpm < limit)?.[1] ?? "Prestissimo";
}
