import { DEFAULT_LOOK } from "./project.ts";
import type { Background, FrameStyle, Look, TextStyle, Transform, Transition } from "./types.ts";

export const SIZES: { label: string; width: number; height: number }[] = [
  { label: "Landscape 16:9", width: 1920, height: 1080 },
  { label: "Vertical 9:16", width: 1080, height: 1920 },
  { label: "Square 1:1", width: 1080, height: 1080 },
  { label: "Portrait 4:5", width: 1080, height: 1350 },
  { label: "4K 16:9", width: 3840, height: 2160 },
];

export const LOOKS: { label: string; look: Look }[] = [
  { label: "Original", look: DEFAULT_LOOK },
  { label: "Punchy", look: { ...DEFAULT_LOOK, contrast: 1.2, saturation: 1.3 } },
  { label: "Warm", look: { ...DEFAULT_LOOK, sepia: 0.25, saturation: 1.2, brightness: 1.03 } },
  { label: "Cool", look: { ...DEFAULT_LOOK, hue: 12, saturation: 0.9, contrast: 1.05 } },
  { label: "Faded", look: { ...DEFAULT_LOOK, contrast: 0.82, saturation: 0.75, brightness: 1.1 } },
  { label: "Noir", look: { ...DEFAULT_LOOK, grayscale: 1, contrast: 1.35 } },
];

export const TRANSITIONS: { id: Transition; label: string }[] = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade" },
  { id: "slide-left", label: "Slide left" },
  { id: "slide-right", label: "Slide right" },
  { id: "slide-up", label: "Slide up" },
  { id: "slide-down", label: "Slide down" },
  { id: "zoom", label: "Zoom" },
  { id: "wipe", label: "Wipe" },
];

export const FRAMES: { id: FrameStyle; label: string }[] = [
  { id: "none", label: "None" },
  { id: "browser", label: "Browser" },
  { id: "window", label: "Dark window" },
  { id: "phone", label: "Phone" },
];

export const BLENDS: { id: GlobalCompositeOperation; label: string }[] = [
  { id: "source-over", label: "Normal" },
  { id: "multiply", label: "Multiply" },
  { id: "screen", label: "Screen" },
  { id: "overlay", label: "Overlay" },
  { id: "lighter", label: "Add" },
  { id: "difference", label: "Difference" },
];

export const FONTS: string[] = ["Inter", "IBM Plex Mono", "Arial", "Georgia", "Impact", "Verdana", "Courier New", "Comic Sans MS"];

export const TEXTS: { label: string; style: Partial<TextStyle>; transform?: Partial<Transform> }[] = [
  { label: "Title", style: { content: "Big title", size: 140, weight: 800 } },
  { label: "Subtitle", style: { content: "Subtitle text", size: 56, weight: 600, backgroundOpacity: 0.6, shadow: false }, transform: { y: 0.88 } },
  { label: "Lower third", style: { content: "Name\nRole or detail", size: 52, align: "left", backgroundOpacity: 0.8, shadow: false }, transform: { x: 0.2, y: 0.82 } },
  { label: "Outline", style: { content: "WATCH THIS", size: 120, weight: 800, color: "#facc15", strokeWidth: 6, shadow: false } },
  { label: "Typewriter", style: { content: "Typed out letter by letter", size: 72, font: "IBM Plex Mono", weight: 500, animation: "typewriter" } },
];

export const BACKGROUNDS: { label: string; value: Partial<Background> }[] = [
  { label: "Black", value: { kind: "solid", color: "#000000" } },
  { label: "White", value: { kind: "solid", color: "#ffffff" } },
  { label: "Ink", value: { kind: "gradient", color: "#0f172a", color2: "#38bdf8", angle: 135 } },
  { label: "Sunset", value: { kind: "gradient", color: "#7c2d12", color2: "#f97316", angle: 125 } },
  { label: "Aurora", value: { kind: "gradient", color: "#111827", color2: "#a855f7", angle: 145 } },
];

export const SHAPES = [
  {
    label: "Arrow",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480" viewBox="0 0 240 120">
  <path d="M28 62h128" fill="none" stroke="#f97316" stroke-width="18" stroke-linecap="round"/>
  <path d="M146 28l62 34-62 34" fill="none" stroke="#f97316" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,
  },
  {
    label: "Circle",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" viewBox="0 0 240 160">
  <ellipse cx="120" cy="80" rx="88" ry="52" fill="none" stroke="#ef4444" stroke-width="14" stroke-linecap="round" stroke-dasharray="8 12"/>
</svg>`,
  },
  {
    label: "Highlight",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="360" viewBox="0 0 260 90">
  <path d="M22 54c38-20 74-30 120-28 38 2 67 11 96 24" fill="none" stroke="#facc15" stroke-width="22" stroke-linecap="round" opacity="0.82"/>
</svg>`,
  },
  {
    label: "Pointer",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 180 180">
  <path d="M34 18l100 92-52 10-22 46z" fill="#ffffff" stroke="#111827" stroke-width="10" stroke-linejoin="round"/>
</svg>`,
  },
  {
    label: "Color Bars",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 320 180">
  <rect width="320" height="180" fill="#111827"/>
  <rect x="0" y="0" width="45.8" height="120" fill="#f8fafc"/>
  <rect x="45.8" y="0" width="45.8" height="120" fill="#facc15"/>
  <rect x="91.6" y="0" width="45.8" height="120" fill="#22d3ee"/>
  <rect x="137.4" y="0" width="45.8" height="120" fill="#22c55e"/>
  <rect x="183.2" y="0" width="45.8" height="120" fill="#f472b6"/>
  <rect x="229" y="0" width="45.8" height="120" fill="#ef4444"/>
  <rect x="274.8" y="0" width="45.2" height="120" fill="#2563eb"/>
  <rect x="0" y="120" width="53.3" height="30" fill="#1e3a8a"/>
  <rect x="53.3" y="120" width="53.3" height="30" fill="#111827"/>
  <rect x="106.6" y="120" width="53.3" height="30" fill="#7c3aed"/>
  <rect x="159.9" y="120" width="53.3" height="30" fill="#111827"/>
  <rect x="213.2" y="120" width="53.3" height="30" fill="#06b6d4"/>
  <rect x="266.5" y="120" width="53.5" height="30" fill="#111827"/>
  <rect x="0" y="150" width="80" height="30" fill="#020617"/>
  <rect x="80" y="150" width="80" height="30" fill="#334155"/>
  <rect x="160" y="150" width="80" height="30" fill="#94a3b8"/>
  <rect x="240" y="150" width="80" height="30" fill="#020617"/>
  <text x="160" y="171" text-anchor="middle" font-family="Inter, Arial" font-size="14" font-weight="800" fill="#f8fafc">TEST</text>
</svg>`,
  },
];
