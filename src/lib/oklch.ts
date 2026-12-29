export interface OklabColor {
  l: number;
  a: number;
  b: number;
}

export interface OklchColor {
  l: number;
  c: number;
  h: number;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const toLinear = (channel: number): number => {
  const value = channel / 255;
  return value > 0.04045 ? ((value + 0.055) / 1.055) ** 2.4 : value / 12.92;
};
const fromLinear = (value: number): number => (value > 0.0031308 ? 1.055 * value ** (1 / 2.4) - 0.055 : value * 12.92);

export const rgbToOklab = ({ r, g, b }: RgbColor): OklabColor => {
  const [red, green, blue] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
};

export const rgbToOklch = (rgb: RgbColor): OklchColor => {
  const { l, a, b } = rgbToOklab(rgb);
  const c = Math.hypot(a, b);
  // Hue is noise for greys.
  return { l, c, h: c < 0.0002 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
};

const oklchToLinear = ({ l, c, h }: OklchColor): number[] => {
  const angle = (h * Math.PI) / 180;
  const a = c * Math.cos(angle);
  const b = c * Math.sin(angle);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
};

const inGamut = (color: OklchColor): boolean => oklchToLinear(color).every((value) => value >= -0.0005 && value <= 1.0005);

export const oklchToRgb = (color: OklchColor): { rgb: RgbColor; clipped: boolean } => {
  const clipped = !inGamut(color);
  let chroma = color.c;
  if (clipped) {
    let low = 0;
    let high = color.c;
    for (let step = 0; step < 24; step++) {
      chroma = (low + high) / 2;
      if (inGamut({ ...color, c: chroma })) low = chroma;
      else high = chroma;
    }
    chroma = low;
  }
  const [r, g, b] = oklchToLinear({ ...color, c: chroma }).map((value) => Math.round(Math.min(1, Math.max(0, fromLinear(value))) * 255));
  return { rgb: { r, g, b }, clipped };
};

const round = (value: number, digits: number): number => Number(value.toFixed(digits)) || 0;

export const formatOklch = ({ l, c, h }: OklchColor, alpha = 100): string =>
  `oklch(${round(l * 100, 2)}% ${round(c, 4)} ${round(h, 2)}${alpha < 100 ? ` / ${alpha}%` : ""})`;

export const formatOklab = ({ l, a, b }: OklabColor, alpha = 100): string =>
  `oklab(${round(l * 100, 2)}% ${round(a, 4)} ${round(b, 4)}${alpha < 100 ? ` / ${alpha}%` : ""})`;

export const parseOklch = (text: string): { color: OklchColor; alpha: number } | null => {
  const number = "([+-]?(?:\\d+\\.?\\d*|\\.\\d+))";
  const match = new RegExp(`^oklch\\(\\s*${number}(%?)\\s+${number}(%?)\\s+${number}(?:deg)?\\s*(?:/\\s*${number}(%?)\\s*)?\\)$`, "i").exec(text.trim());
  if (!match) return null;
  const l = Number(match[1]) / (match[2] ? 100 : 1);
  const c = Number(match[3]) * (match[4] ? 0.004 : 1);
  const alpha = match[6] === undefined ? 100 : Number(match[6]) * (match[7] ? 1 : 100);
  return {
    color: { l: Math.min(1, Math.max(0, l)), c: Math.max(0, c), h: ((Number(match[5]) % 360) + 360) % 360 },
    alpha: Math.round(Math.min(100, Math.max(0, alpha))),
  };
};
