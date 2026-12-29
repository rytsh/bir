export type PatternType = "stripes" | "checkerboard" | "grid" | "dots" | "zigzag" | "noise" | "isometric" | "pixel-art";

export interface PatternOptions {
  type: PatternType;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  size: number;
  thickness: number;
  angle: number;
  opacity: number;
  pixelGrid: boolean[][];
}

export interface PatternAnimation {
  enabled: boolean;
  direction: "horizontal" | "vertical" | "diagonal";
  speed: number;
}

interface PatternImage {
  image: string;
  x: number;
  y: number;
  /** Tile size in pixels, or null when the image fills the element. */
  size: [number, number] | null;
}

function withAlpha(color: string, alpha: number): string {
  if (alpha >= 1 || !/^#[0-9a-f]{6}$/i.test(color)) return color;
  return color + Math.round(alpha * 255).toString(16).padStart(2, "0");
}

const svgUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/>\s+</g, "><"))}")`;

export function patternImages(options: PatternOptions): PatternImage[] {
  const { type, size, thickness, angle, pixelGrid } = options;
  const alpha = options.opacity / 100;
  const primary = withAlpha(options.primaryColor, alpha);
  const background = withAlpha(options.backgroundColor, alpha);
  const tile = (image: string, width = size, height = size, x = 0, y = 0): PatternImage => ({ image, x, y, size: [width, height] });
  // Only the last CSS background may be a plain color, so colors are written as gradients.
  const solid: PatternImage = { image: `linear-gradient(${background}, ${background})`, x: 0, y: 0, size: null };

  switch (type) {
    case "stripes":
      return [{ image: `repeating-linear-gradient(${angle}deg, ${primary} 0px, ${primary} ${thickness}px, ${background} ${thickness}px, ${background} ${size}px)`, x: 0, y: 0, size: null }];
    case "checkerboard":
      return [tile(`repeating-conic-gradient(${primary} 0% 25%, ${background} 0% 50%)`)];
    case "grid":
      return [
        tile(`linear-gradient(${primary} ${thickness}px, transparent ${thickness}px)`),
        tile(`linear-gradient(90deg, ${primary} ${thickness}px, ${background} ${thickness}px)`),
      ];
    case "dots":
      return [tile(`radial-gradient(circle, ${primary} ${thickness}px, ${background} ${thickness}px)`)];
    case "zigzag":
      return [
        ...[135, 225].map((degrees) => tile(`linear-gradient(${degrees}deg, ${primary} 25%, transparent 25%)`, size, size, -size / 2)),
        ...[315, 45].map((degrees) => tile(`linear-gradient(${degrees}deg, ${primary} 25%, transparent 25%)`)),
        solid,
      ];
    case "noise":
      return [
        tile(
          svgUrl(`<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><filter id="noise"><feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#noise)" opacity="${alpha}"/></svg>`),
          size * 5,
          size * 5,
        ),
        solid,
      ];
    case "isometric": {
      const line = (degrees: number): string => `linear-gradient(${degrees}deg, ${primary} 12%, transparent 12.5%, transparent 87%, ${primary} 87.5%, ${primary})`;
      const face = withAlpha(options.secondaryColor, alpha * 0.5);
      const base = withAlpha(options.backgroundColor, alpha * 0.5);
      const fill = `linear-gradient(60deg, ${face} 25%, ${base} 25.5%, ${base} 75%, ${face} 75%, ${face})`;
      const width = size * 2;
      const height = Math.round(size * 346) / 100;
      const shifted = (image: string): PatternImage => tile(image, width, height, size, height / 2);
      return [tile(line(30), width, height), tile(line(150), width, height), shifted(line(30)), shifted(line(150)), tile(fill, width, height), shifted(fill)];
    }
    case "pixel-art": {
      const pixels = pixelGrid.flatMap((row, y) => row.flatMap((on, x) => (on ? [`<rect x="${x}" y="${y}" width="1" height="1"/>`] : []))).join("");
      const count = pixelGrid.length;
      return [
        tile(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" opacity="${alpha}" shape-rendering="crispEdges"><rect width="${count}" height="${count}" fill="${options.backgroundColor}"/><g fill="${options.primaryColor}">${pixels}</g></svg>`)),
      ];
    }
  }
}

const position = ({ x, y }: PatternImage, moveX = 0, moveY = 0): string => `${x + moveX}px ${y + moveY}px`;
const sizeOf = ({ size }: PatternImage): string => (size ? `${size[0]}px ${size[1]}px` : "auto");

/** `background` value for a style attribute. */
export const patternBackground = (options: PatternOptions): string =>
  patternImages(options).map((item) => `${item.image} ${position(item)} / ${sizeOf(item)}`).join(", ");

export function patternCss(layers: PatternOptions[], animation: PatternAnimation): string {
  // CSS paints the first image on top, and the newest layer belongs there.
  const images = [...layers].reverse().flatMap((layer) => patternImages(layer).map((item) => ({ ...item, step: layer.size })));
  const lines = [
    `background-image:\n    ${images.map((item) => item.image).join(",\n    ")};`,
    `background-position: ${images.map((item) => position(item)).join(", ")};`,
    `background-size: ${images.map(sizeOf).join(", ")};`,
  ];
  if (!animation.enabled) return `.container {\n  ${lines.join("\n  ")}\n}`;

  // Moving by whole tiles makes the loop seamless.
  const moved = images.map((item) => {
    const [width, height] = item.size ?? [item.step, item.step];
    return position(item, animation.direction === "vertical" ? 0 : width * 2, animation.direction === "horizontal" ? 0 : height * 2);
  });
  lines.push(`animation: patternScroll ${animation.speed}s linear infinite;`);
  return `@keyframes patternScroll {\n  to { background-position: ${moved.join(", ")}; }\n}\n\n.container {\n  ${lines.join("\n  ")}\n}`;
}
