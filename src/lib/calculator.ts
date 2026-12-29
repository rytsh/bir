import { evaluate } from "mathjs/number";

/** Evaluates a calculator expression. `log` is base 10, `ln` is base e, and `%` between numbers is the remainder. */
export function evaluateExpression(input: string, angle: "deg" | "rad" = "rad"): number {
  if (!input.trim()) return 0;
  const scale = angle === "deg" ? Math.PI / 180 : 1;
  const result: unknown = evaluate(input.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-"), {
    sin: (x: number) => Math.sin(x * scale),
    cos: (x: number) => Math.cos(x * scale),
    tan: (x: number) => Math.tan(x * scale),
    asin: (x: number) => Math.asin(x) / scale,
    acos: (x: number) => Math.acos(x) / scale,
    atan: (x: number) => Math.atan(x) / scale,
    log: Math.log10,
    ln: Math.log,
  });
  if (typeof result !== "number" || !Number.isFinite(result)) throw new Error("Math error");
  return result;
}

/** Text after pressing a key. A leading 0 is replaced by numbers, names, and brackets. */
export function appendInput(display: string, key: string): string {
  if (display === "Error") display = "0";
  if (display !== "0") return display + key;
  if (/^0+$/.test(key)) return "0";
  return /^[\d.(a-z-]/i.test(key) ? key : display + key;
}
