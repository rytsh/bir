export type Bezier = [x1: number, y1: number, x2: number, y2: number];

export interface Spring {
  mass: number;
  stiffness: number;
  damping: number;
  velocity: number;
}

export const BEZIER_PRESETS: { name: string; value: Bezier }[] = [
  { name: "ease", value: [0.25, 0.1, 0.25, 1] },
  { name: "ease-in", value: [0.42, 0, 1, 1] },
  { name: "ease-out", value: [0, 0, 0.58, 1] },
  { name: "ease-in-out", value: [0.42, 0, 0.58, 1] },
  { name: "linear", value: [0, 0, 1, 1] },
  { name: "Sine in-out", value: [0.37, 0, 0.63, 1] },
  { name: "Quad out", value: [0.5, 1, 0.89, 1] },
  { name: "Cubic out", value: [0.33, 1, 0.68, 1] },
  { name: "Cubic in-out", value: [0.65, 0, 0.35, 1] },
  { name: "Quart out", value: [0.25, 1, 0.5, 1] },
  { name: "Quint out", value: [0.22, 1, 0.36, 1] },
  { name: "Expo out", value: [0.16, 1, 0.3, 1] },
  { name: "Expo in-out", value: [0.87, 0, 0.13, 1] },
  { name: "Circ out", value: [0, 0.55, 0.45, 1] },
  { name: "Back in", value: [0.36, 0, 0.66, -0.56] },
  { name: "Back out", value: [0.34, 1.56, 0.64, 1] },
  { name: "Back in-out", value: [0.68, -0.6, 0.32, 1.6] },
];

export const SPRING_PRESETS: { name: string; value: Spring }[] = [
  { name: "Gentle", value: { mass: 1, stiffness: 120, damping: 14, velocity: 0 } },
  { name: "Snappy", value: { mass: 1, stiffness: 400, damping: 30, velocity: 0 } },
  { name: "Bouncy", value: { mass: 1, stiffness: 300, damping: 10, velocity: 0 } },
  { name: "Stiff", value: { mass: 1, stiffness: 210, damping: 20, velocity: 0 } },
  { name: "Slow", value: { mass: 1, stiffness: 80, damping: 20, velocity: 0 } },
  { name: "No bounce", value: { mass: 1, stiffness: 170, damping: 26.1, velocity: 0 } },
];

const NAMED: Record<string, Bezier> = Object.fromEntries(BEZIER_PRESETS.slice(0, 5).map(({ name, value }) => [name, value]));

export const round = (value: number, digits: number = 3): number => Number(value.toFixed(digits)) || 0;

export function bezierAt([x1, y1, x2, y2]: Bezier, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const curve = (t: number, a: number, b: number): number => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  // x(t) only rises when x1 and x2 are within 0 and 1, so bisection is safe
  let low = 0;
  let high = 1;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    if (curve(middle, x1, x2) < x) low = middle;
    else high = middle;
  }
  return curve((low + high) / 2, y1, y2);
}

export const bezierToCss = (bezier: Bezier): string => `cubic-bezier(${bezier.map((value) => round(value)).join(", ")})`;

export function parseBezier(text: string): Bezier | null {
  const clean = text.trim().toLowerCase().replace(/;$/, "");
  if (Object.hasOwn(NAMED, clean)) return [...NAMED[clean]!];
  const match = /cubic-bezier\(([^)]*)\)/.exec(clean);
  const values = (match ? match[1]! : clean).split(/[\s,]+/).filter(Boolean).map(Number);
  if (values.length !== 4 || values.some((value) => !Number.isFinite(value))) return null;
  if (values[0]! < 0 || values[0]! > 1 || values[2]! < 0 || values[2]! > 1) return null;
  return values as Bezier;
}

/** Spring position from 0 to 1 after `time` seconds. */
export function springAt({ mass, stiffness, damping, velocity }: Spring, time: number): number {
  const frequency = Math.sqrt(stiffness / mass);
  const ratio = damping / (2 * Math.sqrt(stiffness * mass));
  if (Math.abs(ratio - 1) < 1e-4) return 1 - Math.exp(-frequency * time) * (1 + (frequency - velocity) * time);
  if (ratio < 1) {
    const damped = frequency * Math.sqrt(1 - ratio * ratio);
    return 1 - Math.exp(-ratio * frequency * time) * (Math.cos(damped * time) + ((ratio * frequency - velocity) / damped) * Math.sin(damped * time));
  }
  const root = frequency * Math.sqrt(ratio * ratio - 1);
  const slow = -ratio * frequency + root;
  const fast = -ratio * frequency - root;
  const a = (fast + velocity) / (fast - slow);
  return 1 - (a * Math.exp(slow * time) + (1 - a) * Math.exp(fast * time));
}

/** Seconds until the spring stays within 0.2% of its target, up to 10 seconds. */
export function springDuration(spring: Spring): number {
  const step = 1 / 240;
  let last = 0;
  for (let time = 0; time <= 10; time += step) if (Math.abs(springAt(spring, time) - 1) > 0.002) last = time;
  return Math.max(0.05, Math.min(10, Math.ceil((last + step) * 100) / 100));
}

/** CSS linear() with as few points as the tolerance allows. */
export function springToCss(spring: Spring, duration: number = springDuration(spring), tolerance: number = 0.002): string {
  const count = 400;
  const points = Array.from({ length: count + 1 }, (_, index): [number, number] => [index / count, index === count ? 1 : springAt(spring, (index / count) * duration)]);
  const keep = new Set([0, count]);
  const simplify = (from: number, to: number): void => {
    let worst = tolerance;
    let split = -1;
    for (let index = from + 1; index < to; index++) {
      const progress = (index - from) / (to - from);
      const error = Math.abs(points[index]![1] - (points[from]![1] + (points[to]![1] - points[from]![1]) * progress));
      if (error > worst) {
        worst = error;
        split = index;
      }
    }
    if (split < 0) return;
    keep.add(split);
    simplify(from, split);
    simplify(split, to);
  };
  simplify(0, count);
  return `linear(${[...keep].sort((a, b) => a - b).map((index) => (index === 0 || index === count ? String(round(points[index]![1])) : `${round(points[index]![1])} ${round(points[index]![0] * 100, 1)}%`)).join(", ")})`;
}
