/**
 * Small, repeatable browser benchmarks. Each CPU test runs a fixed workload
 * and reports operations per second; scores are only comparable between runs
 * in the same browser.
 */

export interface CpuTestResult {
  id: string;
  label: string;
  opsPerSecond: number;
  unit: string;
}

/** Workload source; also run inside Web Workers for the multi-thread test. */
export const CPU_WORKLOAD_SOURCE = String.raw`
function integerWork(ms) {
  const end = performance.now() + ms;
  let ops = 0, x = 2463534242;
  while (performance.now() < end) {
    for (let i = 0; i < 20000; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; }
    ops += 20000;
  }
  return { ops, check: x };
}
function floatWork(ms) {
  const end = performance.now() + ms;
  let ops = 0, sum = 0;
  while (performance.now() < end) {
    for (let i = 1; i <= 20000; i++) sum += Math.sqrt(i) * Math.sin(i) / (1 + Math.cos(i * 0.5));
    ops += 20000;
  }
  return { ops, check: sum };
}
function memoryWork(ms) {
  const size = 1 << 22;
  const data = new Float64Array(size);
  for (let i = 0; i < size; i++) data[i] = i;
  const end = performance.now() + ms;
  let ops = 0, sum = 0, index = 0;
  while (performance.now() < end) {
    for (let i = 0; i < 65536; i++) { index = (index + 4099) & (size - 1); sum += data[index]; }
    ops += 65536;
  }
  return { ops, check: sum };
}
function sortWork(ms) {
  const end = performance.now() + ms;
  let ops = 0, seed = 1;
  while (performance.now() < end) {
    const items = new Array(10000);
    for (let i = 0; i < items.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; items[i] = seed; }
    items.sort((a, b) => a - b);
    ops += items.length;
  }
  return { ops, check: seed };
}
function jsonWork(ms) {
  const sample = { id: 1, name: "benchmark", tags: ["a", "b", "c"], nested: { values: [1, 2, 3, 4, 5], ok: true, text: "lorem ipsum dolor sit amet" } };
  const end = performance.now() + ms;
  let ops = 0, length = 0;
  while (performance.now() < end) {
    for (let i = 0; i < 200; i++) { const text = JSON.stringify(sample); length += JSON.parse(text).name.length + text.length; }
    ops += 200;
  }
  return { ops, check: length };
}
const WORKLOADS = { integer: integerWork, float: floatWork, memory: memoryWork, sort: sortWork, json: jsonWork };
function runWorkload(id, ms) {
  const started = performance.now();
  const result = WORKLOADS[id](ms);
  return { ops: result.ops, seconds: (performance.now() - started) / 1000, check: result.check };
}
`;

export const CPU_TESTS: { id: string; label: string; unit: string }[] = [
  { id: "integer", label: "Integer math", unit: "M ops/s" },
  { id: "float", label: "Floating point", unit: "M ops/s" },
  { id: "memory", label: "Memory access", unit: "M reads/s" },
  { id: "sort", label: "Array sort", unit: "M items/s" },
  { id: "json", label: "JSON parse/stringify", unit: "K ops/s" },
];

/** Reference results from a 2023 mid-range laptop in Chrome, used to scale scores to ~1000. */
export const REFERENCE: Record<string, number> = {
  integer: 900e6,
  float: 60e6,
  memory: 400e6,
  sort: 9e6,
  json: 800e3,
};

export function scaleOps(id: string, opsPerSecond: number): number {
  return id === "json" ? opsPerSecond / 1e3 : opsPerSecond / 1e6;
}

/** Geometric mean of the per-test ratios against the reference, scaled to 1000. */
export function overallScore(results: { id: string; opsPerSecond: number }[]): number {
  const ratios = results.filter((result) => REFERENCE[result.id] && result.opsPerSecond > 0).map((result) => result.opsPerSecond / REFERENCE[result.id]!);
  if (!ratios.length) return 0;
  return Math.round(1000 * Math.exp(ratios.reduce((sum, ratio) => sum + Math.log(ratio), 0) / ratios.length));
}

export interface ReactionStats {
  count: number;
  average: number;
  median: number;
  best: number;
  worst: number;
  standardDeviation: number;
}

export function reactionStats(times: number[]): ReactionStats | null {
  if (!times.length) return null;
  const sorted = [...times].sort((a, b) => a - b);
  const average = times.reduce((sum, time) => sum + time, 0) / times.length;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  const variance = times.reduce((sum, time) => sum + (time - average) ** 2, 0) / times.length;
  return { count: times.length, average, median, best: sorted[0]!, worst: sorted.at(-1)!, standardDeviation: Math.sqrt(variance) };
}

/** Rough percentile labels for simple visual reaction time in adults (median ~ 250 ms on a typical display). */
export function reactionRating(ms: number): string {
  if (ms < 180) return "Exceptional";
  if (ms < 220) return "Very fast";
  if (ms < 260) return "Above average";
  if (ms < 310) return "Average";
  if (ms < 380) return "Below average";
  return "Slow";
}
