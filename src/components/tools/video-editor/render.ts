import { clamp, getAsset, isActive, transformAt, transitionAt, zoomAt } from "./project.ts";
import type { Box, Clip, FrameSource, Look, Project, TextStyle } from "./types.ts";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface TextLayout {
  lines: string[];
  size: number;
  lineHeight: number;
  padding: number;
  width: number;
  height: number;
}

let measuring: CanvasRenderingContext2D | null = null;

const textFont = (text: TextStyle, size: number): string => `${text.italic ? "italic " : ""}${text.weight} ${size}px "${text.font}", Inter, system-ui, sans-serif`;

function layoutText(project: Project, text: TextStyle): TextLayout {
  measuring ??= document.createElement("canvas").getContext("2d")!;
  const size = (text.size * Math.min(project.width, project.height)) / 1080;
  measuring.font = textFont(text, size);
  const limit = text.width * project.width;
  const lines: string[] = [];
  for (const paragraph of text.content.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && measuring.measureText(next).width > limit) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  const lineHeight = size * 1.2;
  const padding = text.backgroundOpacity > 0 ? size * 0.35 : size * 0.1;
  const width = Math.max(size, ...lines.map((line) => measuring!.measureText(line).width)) + padding * 2;
  return { lines, size, lineHeight, padding, width, height: lines.length * lineHeight + padding * 2 };
}

/** Where a clip sits on the canvas, in project pixels. */
export function clipBox(project: Project, clip: Clip, time: number): Box | null {
  if (clip.kind === "audio" || clip.kind === "zoom") return null;
  const transform = transformAt(clip, time);
  let width: number;
  let height: number;
  if (clip.text) {
    ({ width, height } = layoutText(project, clip.text));
  } else {
    const asset = getAsset(project, clip.assetId);
    if (!asset) return null;
    const sourceWidth = Math.max(1, asset.width * (1 - clip.crop.left - clip.crop.right));
    const sourceHeight = Math.max(1, asset.height * (1 - clip.crop.top - clip.crop.bottom));
    const fit = Math.min(project.width / sourceWidth, project.height / sourceHeight);
    width = sourceWidth * fit;
    height = sourceHeight * fit;
  }
  const zoom = clip.text ? { scale: 1, x: 0.5, y: 0.5 } : zoomAt(project, time);
  const focusX = zoom.x * project.width;
  const focusY = zoom.y * project.height;
  return {
    x: (transform.x * project.width - focusX) * zoom.scale + focusX,
    y: (transform.y * project.height - focusY) * zoom.scale + focusY,
    width: width * transform.scale * zoom.scale,
    height: height * transform.scale * zoom.scale,
    rotation: transform.rotation,
    opacity: transform.opacity,
    zoom: zoom.scale,
  };
}

function lookFilter(look: Look, pixelScale: number): string {
  const parts: string[] = [];
  if (look.brightness !== 1) parts.push(`brightness(${look.brightness})`);
  if (look.contrast !== 1) parts.push(`contrast(${look.contrast})`);
  if (look.saturation !== 1) parts.push(`saturate(${look.saturation})`);
  if (look.hue) parts.push(`hue-rotate(${look.hue}deg)`);
  if (look.sepia) parts.push(`sepia(${look.sepia})`);
  if (look.grayscale) parts.push(`grayscale(${look.grayscale})`);
  if (look.blur) parts.push(`blur(${look.blur * pixelScale}px)`);
  return parts.join(" ") || "none";
}

function drawBackground(ctx: Context, project: Project, pixelScale: number, getSource: (assetId: string) => FrameSource | null): void {
  const { width, height, background } = project;
  ctx.fillStyle = background.color;
  if (background.kind === "gradient") {
    // Same geometry as a CSS linear-gradient, where 0deg points up.
    const angle = (background.angle * Math.PI) / 180;
    const half = (Math.abs(width * Math.sin(angle)) + Math.abs(height * Math.cos(angle))) / 2;
    const x = Math.sin(angle) * half;
    const y = -Math.cos(angle) * half;
    const gradient = ctx.createLinearGradient(width / 2 - x, height / 2 - y, width / 2 + x, height / 2 + y);
    gradient.addColorStop(0, background.color);
    gradient.addColorStop(1, background.color2);
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);
  const source = background.kind === "image" && background.assetId ? getSource(background.assetId) : null;
  if (!source) return;
  const scale = Math.max(width / source.width, height / source.height) * (background.blur ? 1.1 : 1);
  ctx.save();
  if (background.blur) ctx.filter = `blur(${background.blur * pixelScale}px)`;
  ctx.drawImage(source.image, (width - source.width * scale) / 2, (height - source.height * scale) / 2, source.width * scale, source.height * scale);
  ctx.restore();
}

function roundRect(ctx: Context, x: number, y: number, width: number, height: number, radius: number | number[]): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawMedia(ctx: Context, clip: Clip, box: Box, source: FrameSource, pixelScale: number): void {
  const { width, height } = box;
  const radius = (Math.min(width, height) * clip.radius) / 100;
  const bar = clip.frame === "browser" || clip.frame === "window" ? Math.max(12, width * 0.04) : 0;
  const bezel = clip.frame === "phone" ? Math.min(width, height) * 0.045 : 0;
  const outer = { x: -width / 2 - bezel, y: -height / 2 - bar - bezel, width: width + bezel * 2, height: height + bar + bezel * 2 };
  const outerRadius = bezel ? Math.max(radius, bezel * 2) + bezel : bar ? Math.max(radius, bar * 0.35) : radius;

  if (clip.shadow || clip.frame !== "none") {
    ctx.save();
    if (clip.shadow) {
      ctx.shadowColor = `rgb(0 0 0 / ${0.25 + clip.shadow / 250})`;
      ctx.shadowBlur = clip.shadow * 0.8 * pixelScale;
      ctx.shadowOffsetY = clip.shadow * 0.25 * pixelScale;
    }
    ctx.fillStyle = clip.frame === "browser" ? "#e5e7eb" : clip.frame === "none" ? "#000000" : "#111318";
    roundRect(ctx, outer.x, outer.y, outer.width, outer.height, outerRadius);
    ctx.fill();
    ctx.restore();
  }
  if (bar) {
    const middle = outer.y + bar / 2;
    ["#ff5f57", "#febc2e", "#28c840"].forEach((color, index) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(outer.x + bar * (0.6 + index * 0.5), middle, bar * 0.15, 0, Math.PI * 2);
      ctx.fill();
    });
    if (clip.frame === "browser") {
      ctx.fillStyle = "#ffffff";
      roundRect(ctx, -width * 0.3, middle - bar * 0.28, width * 0.6, bar * 0.56, bar * 0.28);
      ctx.fill();
    }
  }

  ctx.save();
  const corners = bar ? [0, 0, outerRadius, outerRadius] : bezel ? Math.max(radius, bezel * 2) : radius;
  if (corners) {
    roundRect(ctx, -width / 2, -height / 2, width, height, corners);
    ctx.clip();
  }
  if (clip.flipX) ctx.scale(-1, 1);
  ctx.filter = lookFilter(clip.look, pixelScale);
  const { crop } = clip;
  ctx.drawImage(
    source.image,
    crop.left * source.width,
    crop.top * source.height,
    Math.max(1, source.width * (1 - crop.left - crop.right)),
    Math.max(1, source.height * (1 - crop.top - crop.bottom)),
    -width / 2,
    -height / 2,
    width,
    height,
  );
  ctx.restore();
}

function drawText(ctx: Context, project: Project, clip: Clip, box: Box, time: number, pixelScale: number): void {
  const text = clip.text!;
  const layout = layoutText(project, text);
  const scale = box.width / layout.width;
  ctx.scale(scale, scale);
  const left = -layout.width / 2;
  const top = -layout.height / 2;
  if (text.backgroundOpacity > 0) {
    ctx.save();
    ctx.globalAlpha *= text.backgroundOpacity;
    ctx.fillStyle = text.background;
    roundRect(ctx, left, top, layout.width, layout.height, layout.size * 0.2);
    ctx.fill();
    ctx.restore();
  }

  let visible = Infinity;
  if (text.animation !== "none") {
    const total = layout.lines.join("").length;
    const progress = clamp((time - clip.start) / Math.min(total * 0.05, clip.duration * 0.6), 0, 1);
    visible = Math.ceil(total * progress);
  }
  ctx.font = textFont(text, layout.size);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  if (text.shadow) {
    ctx.shadowColor = "rgb(0 0 0 / .55)";
    ctx.shadowBlur = layout.size * 0.12 * scale * pixelScale;
    ctx.shadowOffsetY = layout.size * 0.04 * scale * pixelScale;
  }
  layout.lines.forEach((line, index) => {
    let shown = line;
    if (visible < line.length) {
      shown = line.slice(0, visible);
      if (text.animation === "words") shown = line[visible] === " " ? shown : shown.slice(0, shown.lastIndexOf(" ") + 1);
    }
    visible -= line.length;
    if (!shown) return;
    // The full line sets the position so animated text does not shift.
    const space = layout.width - layout.padding * 2 - ctx.measureText(line).width;
    const x = left + layout.padding + (text.align === "center" ? space / 2 : text.align === "right" ? space : 0);
    const y = top + layout.padding + layout.lineHeight * index + layout.size * 0.93;
    if (text.strokeWidth > 0) {
      ctx.lineWidth = (text.strokeWidth * layout.size) / 40;
      ctx.strokeStyle = text.stroke;
      ctx.strokeText(shown, x, y);
      ctx.shadowColor = "transparent";
    }
    ctx.fillStyle = text.color;
    ctx.fillText(shown, x, y);
  });
}

/** Clips visible at a time, from back to front. */
export function visibleClips(project: Project, time: number): Clip[] {
  return project.tracks
    .filter((track) => track.kind === "visual" && !track.hidden)
    .toReversed()
    .flatMap((track) => project.clips.filter((clip) => clip.trackId === track.id && isActive(clip, time)));
}

/** Draws one frame. The preview and every export format use this same function. */
export function drawProject(
  ctx: Context,
  project: Project,
  time: number,
  sources: { clip: (clip: Clip) => FrameSource | null; asset: (assetId: string) => FrameSource | null },
): void {
  const pixelScale = ctx.canvas.width / project.width;
  ctx.setTransform(pixelScale, 0, 0, ctx.canvas.height / project.height, 0, 0);
  drawBackground(ctx, project, pixelScale, sources.asset);
  for (const clip of visibleClips(project, time)) {
    const box = clipBox(project, clip, time);
    if (!box) continue;
    const source = clip.text ? null : sources.clip(clip);
    if (!clip.text && !source) continue;
    const transition = transitionAt(clip, time);
    ctx.save();
    ctx.globalAlpha = clamp(box.opacity * transition.opacity, 0, 1);
    ctx.globalCompositeOperation = clip.blend;
    ctx.translate(box.x + transition.x * project.width, box.y + transition.y * project.height);
    ctx.rotate((box.rotation * Math.PI) / 180);
    ctx.scale(transition.scale, transition.scale);
    if (transition.reveal < 1) {
      ctx.beginPath();
      ctx.rect(-box.width, -box.height, box.width * (0.5 + transition.reveal), box.height * 2);
      ctx.clip();
    }
    if (source) drawMedia(ctx, clip, box, source, pixelScale);
    else drawText(ctx, project, clip, box, time, pixelScale);
    ctx.restore();
  }
}
